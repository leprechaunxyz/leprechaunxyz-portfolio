import test, { afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from './check.js';

const originalFetch = globalThis.fetch;
let scenario;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
}

function rpcStatus(host) {
  const height = scenario.heights?.[host] ?? 1000;
  return {
    result: {
      sync_info: { latest_block_height: String(height), catching_up: scenario.catchingUp?.[host] ?? false },
      node_info: { id: host }
    }
  };
}

function rpcAbci(url, host) {
  const route = url.searchParams.get('path') || '';
  if (route.includes('qpkgmeta_json')) {
    if (scenario.metaUnsupportedHosts.includes(host)) {
      return { result: { response: { ResponseBase: { Error: 'unknown query', Log: 'query not found', Data: '' } } } };
    }
    const status = scenario.inertHosts.includes(host) ? 'inert' : scenario.visibleHosts.includes(host) ? 'live' : 'absent';
    const pending = status === 'inert' || scenario.pendingHosts.includes(host);
    const reason = pending ? 'waiting for a package approver to enable it' : '';
    return { result: { response: { ResponseBase: { Error: null, Log: '', Data: btoa(JSON.stringify({ status, reason, pending })) } } } };
  }
  if (route.includes('qfuncs')) {
    const visible = scenario.visibleHosts.includes(host) && !scenario.qfuncsFailHosts.includes(host);
    return {
      result: { response: { ResponseBase: {
        Error: null,
        Log: visible ? '' : 'package not found: gno.land/r/gnoland/test',
        Data: ''
      } } }
    };
  }
  if (route.includes('qrender')) {
    return {
      result: { response: { ResponseBase: {
        Error: scenario.renderFails ? 'Render method is not defined' : null,
        Log: scenario.renderFails ? 'Render method is not defined' : '',
        Data: ''
      } } }
    };
  }
  return { result: { response: { ResponseBase: { Error: null, Log: '', Data: '' } } } };
}

beforeEach(() => {
  scenario = {
    visibleHosts: ['rpc.onyx.testnets.gno.land', 'rpc.latest.testnets.gno.land'],
    inertHosts: [],
    pendingHosts: [],
    metaUnsupportedHosts: [],
    qfuncsFailHosts: [],
    catchingUp: {},
    heights: {},
    offlineHosts: [],
    renderFails: false,
    gnowebStatus: 200,
    tx: 'not-found'
  };

  globalThis.fetch = async (input) => {
    const url = new URL(input);
    const host = url.hostname;
    if (scenario.offlineHosts.includes(host)) return new Response('offline', { status: 503 });
    if (host === 'latest.testnets.gno.land') return new Response(scenario.gnowebStatus === 404 ? '<html><title>Page not found - Gno</title></html>' : '<html><title>wrapped GNOT - Gno</title></html>', { status: scenario.gnowebStatus, headers: { 'content-type': 'text/html' } });
    if (url.pathname.endsWith('/status')) return json(rpcStatus(host));
    if (url.pathname.endsWith('/abci_query')) return json(rpcAbci(url, host));
    if (url.pathname.endsWith('/tx')) {
      if (scenario.tx === 'not-found') return json({ error: { message: 'tx not found' } });
      if (scenario.tx === 'mixed' && host === 'rpc.latest.testnets.gno.land') return json({ result: { height: '999', tx_result: { code: 7, log: 'execution failed' } } });
      if (scenario.tx === 'failed') return json({ result: { height: '999', tx_result: { code: 7, log: 'execution failed' } } });
      return json({ result: { height: '1001', tx_result: { code: 0, log: '' } } });
    }
    return json({}, 404);
  };
});

afterEach(() => { globalThis.fetch = originalFetch; });

async function check(body) {
  const request = new Request('https://app.example/api/check', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  });
  const response = await onRequestPost({ request });
  return { status: response.status, data: await response.json() };
}

const realm = 'gno.land/r/gnoland/test';
const base = { packagePath: realm, network: 'onyx' };

test('rejects invalid package paths before making RPC calls', async () => {
  const result = await check({ packagePath: 'https://example.com', network: 'onyx' });
  assert.equal(result.status, 400);
  assert.match(result.data.error, /valid gno.land/);
});

test('supports a fast gnoweb-only fallback after browser RPC failure', async () => {
  const result = await check({ ...base, fallbackOnly: true });
  assert.equal(result.status, 200);
  assert.equal(result.data.overall, 'partial');
  assert.equal(result.data.fallbackMode, true);
  assert.equal(result.data.checks.find(x => x.title === 'Gno web fallback').status, 'pass');
});

test('returns a cautious gnoweb fallback when RPCs are unreachable but the realm page renders', async () => {
  scenario.offlineHosts = ['rpc.onyx.testnets.gno.land', 'rpc.latest.testnets.gno.land'];
  const result = await check(base);
  assert.equal(result.status, 200);
  assert.equal(result.data.overall, 'partial');
  assert.equal(result.data.fallbackMode, true);
  assert.equal(result.data.checks.find(x => x.title === 'Gno web fallback').status, 'pass');
  assert.match(result.data.note, /does not prove latest-submission activation/);
  assert.ok(result.data.endpoints.every(x => x.packageStatus === 'unknown'));
});

test('blocks the gnoweb fallback when the realm page is not found', async () => {
  scenario.offlineHosts = ['rpc.onyx.testnets.gno.land', 'rpc.latest.testnets.gno.land'];
  scenario.gnowebStatus = 404;
  const result = await check(base);
  assert.equal(result.status, 200);
  assert.equal(result.data.overall, 'blocked');
  assert.equal(result.data.checks.find(x => x.title === 'Gno web fallback').status, 'fail');
});

test('reports ready only when both configured Onyx RPCs agree and are synced', async () => {
  const result = await check(base);
  assert.equal(result.status, 200);
  assert.equal(result.data.overall, 'ready');
  assert.equal(result.data.endpoints.length, 2);
  assert.equal(result.data.checks.find(x => x.title === 'Independent RPC agreement').status, 'pass');
});

test('does not report a live package ready while a newer redeploy is parked', async () => {
  scenario.pendingHosts = ['rpc.onyx.testnets.gno.land', 'rpc.latest.testnets.gno.land'];
  const result = await check(base);
  assert.equal(result.data.overall, 'partial');
  assert.equal(result.data.endpoints[0].packageStatus, 'live-pending');
  assert.equal(result.data.checks.find(x => x.title === 'Package activation state').status, 'warn');
  assert.equal(result.data.checks.find(x => x.title === 'Read-only realm smoke test').status, 'pending');
});

test('distinguishes an inert package waiting for approval from an absent package', async () => {
  scenario.inertHosts = ['rpc.onyx.testnets.gno.land', 'rpc.latest.testnets.gno.land'];
  const result = await check(base);
  assert.equal(result.data.overall, 'blocked');
  assert.match(result.data.checks.find(x => x.title === 'Package activation state').detail, /inert/);
  assert.match(result.data.checks.find(x => x.title === 'Package activation state').detail, /approver/);
});

test('does not call a metadata-live package ready when qfuncs cannot resolve it', async () => {
  scenario.qfuncsFailHosts = ['rpc.onyx.testnets.gno.land', 'rpc.latest.testnets.gno.land'];
  const result = await check(base);
  assert.equal(result.data.overall, 'blocked');
  assert.equal(result.data.endpoints[0].packageStatus, 'live-unqueryable');
});

test('falls back to qfuncs when qpkgmeta_json is unsupported', async () => {
  scenario.metaUnsupportedHosts = ['rpc.onyx.testnets.gno.land', 'rpc.latest.testnets.gno.land'];
  const result = await check(base);
  assert.equal(result.data.overall, 'ready');
  assert.equal(result.data.endpoints[0].packageStatus, 'live');
});

test('blocks a package that is not visible to any responding RPC', async () => {
  scenario.visibleHosts = [];
  const result = await check(base);
  assert.equal(result.data.overall, 'blocked');
  assert.equal(result.data.checks.find(x => x.title === 'Package activation state').status, 'fail');
  assert.equal(result.data.checks.find(x => x.title === 'Read-only realm smoke test').status, 'pending');
});

test('reports partial when RPC nodes disagree on package visibility', async () => {
  scenario.visibleHosts = ['rpc.onyx.testnets.gno.land'];
  const result = await check(base);
  assert.equal(result.data.overall, 'partial');
  assert.equal(result.data.checks.find(x => x.title === 'Package activation state').status, 'warn');
  assert.equal(result.data.checks.find(x => x.title === 'Independent RPC agreement').status, 'warn');
});

test('warns when configured RPC heights diverge beyond tolerance', async () => {
  scenario.heights = {
    'rpc.onyx.testnets.gno.land': 1000,
    'rpc.latest.testnets.gno.land': 1015
  };
  const result = await check(base);
  assert.equal(result.data.overall, 'partial');
  assert.equal(result.data.checks.find(x => x.title === 'Independent RPC agreement').status, 'warn');
});

test('does not report ready while a node is catching up', async () => {
  scenario.catchingUp = { 'rpc.latest.testnets.gno.land': true };
  const result = await check(base);
  assert.equal(result.data.overall, 'partial');
  assert.equal(result.data.checks.find(x => x.title === 'Node synchronization').status, 'warn');
});

test('does not report ready when one configured RPC is unavailable', async () => {
  scenario.offlineHosts = ['rpc.latest.testnets.gno.land'];
  const result = await check(base);
  assert.equal(result.data.overall, 'partial');
  assert.equal(result.data.checks.find(x => x.title === 'RPC endpoint reachability').status, 'warn');
});

test('reports partial while a supplied transaction hash is not found', async () => {
  const result = await check({ ...base, transactionHash: '0'.repeat(64) });
  assert.equal(result.data.overall, 'partial');
  assert.equal(result.data.checks.find(x => x.title === 'Deployment transaction').status, 'warn');
});

test('reports ready when the supplied transaction is included successfully', async () => {
  scenario.tx = 'success';
  const result = await check({ ...base, transactionHash: '0'.repeat(64) });
  assert.equal(result.data.overall, 'ready');
  assert.equal(result.data.checks.find(x => x.title === 'Deployment transaction').status, 'pass');
});

test('fails closed when RPCs disagree on a supplied transaction result', async () => {
  scenario.tx = 'mixed';
  const result = await check({ ...base, transactionHash: '0'.repeat(64) });
  assert.equal(result.data.overall, 'partial');
  assert.equal(result.data.checks.find(x => x.title === 'Deployment transaction').status, 'fail');
});

test('does not report ready when a supplied transaction execution failed', async () => {
  scenario.tx = 'failed';
  const result = await check({ ...base, transactionHash: '0'.repeat(64) });
  assert.equal(result.data.overall, 'partial');
  assert.equal(result.data.checks.find(x => x.title === 'Deployment transaction').status, 'fail');
});

test('treats Render as optional and excludes it from readiness', async () => {
  scenario.renderFails = true;
  const result = await check(base);
  assert.equal(result.data.overall, 'ready');
  assert.equal(result.data.checks.find(x => x.title === 'Read-only realm smoke test').status, 'warn');
});

test('marks Render not applicable for pure packages', async () => {
  const result = await check({ packagePath: 'gno.land/p/gnoland/stdlibs', network: 'onyx' });
  assert.equal(result.data.overall, 'ready');
  assert.equal(result.data.checks.find(x => x.title === 'Read-only realm smoke test').status, 'na');
});

test('rejects malformed JSON with a client error', async () => {
  const request = new Request('https://app.example/api/check', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{broken' });
  const response = await onRequestPost({ request });
  assert.equal(response.status, 400);
});

test('accepts a valid Base64 transaction hash format', async () => {
  const result = await check({ ...base, transactionHash: '37tmp7LKR0QIpfmmwLXkM3n86E9Sc46E1gq33JLlu8g=' });
  assert.equal(result.status, 200);
  assert.equal(result.data.checks.find(x => x.title === 'Deployment transaction').status, 'warn');
});

test('rejects malformed transaction hashes', async () => {
  const result = await check({ ...base, transactionHash: 'not-a-hash' });
  assert.equal(result.status, 400);
});
