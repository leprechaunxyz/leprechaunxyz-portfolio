import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { checkRpcReadiness } from './rpc-check.js';

const ONYX_HOSTS = ['rpc.onyx.testnets.gno.land', 'rpc.latest.testnets.gno.land'];
let scenario;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' }
  });
}

function mockFetch(input) {
  const url = new URL(input);
  const host = url.hostname;
  if (scenario.offlineHosts.includes(host)) return Promise.reject(new Error('network unavailable'));
  if (url.pathname.endsWith('/status')) {
    return Promise.resolve(json({
      result: {
        sync_info: {
          latest_block_height: String(scenario.heights[host] || 1000),
          catching_up: scenario.catchingUp[host] || false
        },
        node_info: { id: host }
      }
    }));
  }
  if (url.pathname.endsWith('/abci_query')) {
    const route = url.searchParams.get('path') || '';
    if (route.includes('qpkgmeta_json')) {
      const status = scenario.pendingHosts.includes(host)
        ? 'live'
        : scenario.inertHosts.includes(host)
          ? 'inert'
          : scenario.visibleHosts.includes(host) ? 'live' : 'absent';
      const pending = scenario.pendingHosts.includes(host) || status === 'inert';
      return Promise.resolve(json({
        result: {
          response: {
            ResponseBase: {
              Error: null,
              Log: '',
              Data: btoa(JSON.stringify({
                status,
                pending,
                reason: pending ? 'waiting for a package approver to enable it' : ''
              }))
            }
          }
        }
      }));
    }
    if (route.includes('qfuncs')) {
      const visible = scenario.visibleHosts.includes(host);
      return Promise.resolve(json({
        result: {
          response: {
            ResponseBase: {
              Error: visible ? null : 'package not found',
              Log: visible ? '' : 'package not found: gno.land/r/gnoland/test',
              Data: ''
            }
          }
        }
      }));
    }
    if (route.includes('qeval')) {
      const failed = scenario.smokeFailsHosts.includes(host);
      return Promise.resolve(json({ result: { response: { ResponseBase: {
        Error: failed ? 'function call failed' : null,
        Log: failed ? 'function call failed' : '',
        Data: btoa('true')
      } } } }));
    }
    if (route.includes('qrender')) {
      return Promise.resolve(json({
        result: {
          response: {
            ResponseBase: {
              Error: scenario.renderFails ? 'Render method is not defined' : null,
              Log: scenario.renderFails ? 'Render method is not defined' : '',
              Data: ''
            }
          }
        }
      }));
    }
  }
  if (url.pathname.endsWith('/tx')) {
    if (scenario.tx === 'not-found') return Promise.resolve(json({ error: { message: 'tx not found' } }));
    const failed = scenario.tx === 'failed' || (scenario.tx === 'mixed' && host === ONYX_HOSTS[1]);
    return Promise.resolve(json({
      result: {
        height: '1001',
        tx_result: { code: failed ? 7 : 0, log: failed ? 'execution failed' : '' }
      }
    }));
  }
  return Promise.resolve(json({}, 404));
}

beforeEach(() => {
  scenario = {
    visibleHosts: [...ONYX_HOSTS],
    inertHosts: [],
    pendingHosts: [],
    offlineHosts: [],
    catchingUp: {},
    heights: {},
    renderFails: false,
    smokeFailsHosts: [],
    tx: 'not-found'
  };
});

const base = {
  packagePath: 'gno.land/r/gnoland/test',
  network: 'onyx',
  fetchImpl: mockFetch,
  timeoutMs: 100
};

test('returns ready only when both Onyx RPCs agree and are synchronized', async () => {
  const result = await checkRpcReadiness(base);
  assert.equal(result.available, true);
  assert.equal(result.data.overall, 'ready');
  assert.equal(result.data.endpoints.length, 2);
  assert.equal(result.data.checks.find(x => x.title === 'Independent RPC agreement').status, 'pass');
});

test('does not treat a live package with a parked redeploy as ready', async () => {
  scenario.pendingHosts = [...ONYX_HOSTS];
  const result = await checkRpcReadiness(base);
  assert.equal(result.data.overall, 'partial');
  assert.equal(result.data.endpoints[0].packageStatus, 'live-pending');
  assert.equal(result.data.checks.find(x => x.title === 'Package activation state').status, 'warn');
  assert.equal(result.data.checks.find(x => x.title === 'Read-only realm smoke test').status, 'pending');
});

test('returns unavailable when no direct RPC endpoint can be reached', async () => {
  scenario.offlineHosts = [...ONYX_HOSTS];
  const result = await checkRpcReadiness(base);
  assert.equal(result.available, false);
  assert.equal(result.endpoints.length, 2);
  assert.ok(result.endpoints.every(x => x.error === 'network unavailable'));
});

test('fails closed when configured RPCs disagree on transaction execution', async () => {
  scenario.tx = 'mixed';
  const result = await checkRpcReadiness({ ...base, transactionHash: '0'.repeat(64) });
  assert.equal(result.data.overall, 'partial');
  assert.equal(result.data.checks.find(x => x.title === 'Deployment transaction').status, 'fail');
});

test('treats Render as optional', async () => {
  scenario.renderFails = true;
  const result = await checkRpcReadiness(base);
  assert.equal(result.data.overall, 'ready');
  assert.equal(result.data.checks.find(x => x.title === 'Read-only realm smoke test').status, 'warn');
});


test('requires an optional exported function smoke check to pass on every configured RPC', async () => {
  const expression = 'gno.land/r/gnoland/test.Health()';
  const result = await checkRpcReadiness({ ...base, smokeExpression: expression });
  assert.equal(result.data.overall, 'ready');
  assert.equal(result.data.smokeExpression, expression);
  assert.equal(result.data.endpoints.every(x => x.smokeOk === true), true);
  assert.equal(result.data.checks.find(x => x.title === 'Read-only function smoke test').status, 'pass');
});

test('fails closed when a read-only function smoke check fails on one RPC', async () => {
  scenario.smokeFailsHosts = [ONYX_HOSTS[1]];
  const result = await checkRpcReadiness({ ...base, smokeExpression: 'gno.land/r/gnoland/test.Health()' });
  assert.equal(result.data.overall, 'partial');
  assert.equal(result.data.endpoints[0].smokeOk, true);
  assert.equal(result.data.endpoints[1].smokeOk, false);
  assert.equal(result.data.checks.find(x => x.title === 'Read-only function smoke test').status, 'fail');
});

test('rejects smoke expressions outside the selected package or with arguments', async () => {
  await assert.rejects(
    checkRpcReadiness({ ...base, smokeExpression: 'gno.land/r/other/realm.Health()' }),
    /exact package/
  );
  await assert.rejects(
    checkRpcReadiness({ ...base, smokeExpression: 'gno.land/r/gnoland/test.Health(1)' }),
    /zero-argument/
  );
});

test('rejects invalid Gno package identifiers before making RPC calls', async () => {
  await assert.rejects(
    checkRpcReadiness({ ...base, packagePath: 'gno.land/r/gnoland/Bad-Name' }),
    /lowercase Go identifier/
  );
});

test('supports a single Mainnet RPC while marking independent agreement not applicable', async () => {
  const result = await checkRpcReadiness({
    ...base,
    network: 'mainnet',
    fetchImpl: async (input) => {
      const url = new URL(input);
      const host = url.hostname;
      if (url.pathname.endsWith('/status')) {
        return json({ result: { sync_info: { latest_block_height: '2000', catching_up: false } } });
      }
      if (url.pathname.endsWith('/abci_query')) {
        const route = url.searchParams.get('path') || '';
        const data = route.includes('qpkgmeta_json')
          ? btoa(JSON.stringify({ status: 'live', pending: false }))
          : '';
        return json({ result: { response: { ResponseBase: { Error: null, Log: '', Data: data } } } });
      }
      return json({}, 404);
    }
  });
  assert.equal(result.data.overall, 'ready');
  assert.equal(result.data.checks.find(x => x.title === 'Independent RPC agreement').status, 'na');
});

test('rejects invalid package paths and transaction hashes', async () => {
  await assert.rejects(
    checkRpcReadiness({ ...base, packagePath: 'https://example.com' }),
    /valid gno.land/
  );
  await assert.rejects(
    checkRpcReadiness({ ...base, transactionHash: 'not-a-hash' }),
    /32-byte Base64/
  );
});
