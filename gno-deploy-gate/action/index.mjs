import fs from 'node:fs';

const NETWORKS = {
  mainnet: { label: 'Gno Mainnet', rpc: ['https://rpc.gno.land:443'] },
  onyx: { label: 'Onyx Testnet', rpc: ['https://rpc.onyx.testnets.gno.land:443', 'https://rpc.latest.testnets.gno.land:443'] }
};

const safe = (value) => String(value ?? '').replace(/[\r\n]/g, ' ').replace(/::/g, ': :').slice(0, 240);
const hex = (value) => '0x' + Array.from(new TextEncoder().encode(value), b => b.toString(16).padStart(2, '0')).join('');

function normalizeTxHash(value) {
  const raw = String(value || '').trim();
  if (/^(0x)?[0-9a-fA-F]{64}$/.test(raw)) return raw.replace(/^0x/i, '').toLowerCase();
  try {
    const normalized = raw.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4);
    const binary = atob(padded);
    if (binary.length !== 32) return null;
    return Array.from(binary, c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
  } catch { return null; }
}

function normalizeSmokeExpression(value, packagePath) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (raw.length > 512 || /[\r\n;]/.test(raw) || !raw.startsWith(packagePath + '.')) {
    throw new Error('Read-only function check must be a single expression for the selected package, 512 characters or fewer.');
  }
  const call = raw.slice(packagePath.length + 1);
  const match = call.match(/^([A-Z][A-Za-z0-9_]*)\((.*)\)$/);
  const primitive = '"(?:[^"\\\\]|\\\\.)*"|-?\\d+(?:\\.\\d+)?|true|false';
  const argsValid = new RegExp('^(?:' + primitive + '(?:\\s*,\\s*' + primitive + ')*)?
  const url = new URL(path, base);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error('RPC HTTP ' + response.status);
    return await response.json();
  } finally { clearTimeout(timer); }
}

async function query(base, route, data) {
  const result = await rpcGet(base, '/abci_query', {
    path: '"vm/' + route + '"', data: hex(data), prove: 'false'
  });
  const response = result?.result?.response?.ResponseBase;
  const error = response?.Error;
  const log = response?.Log || '';
  let decoded = '';
  if (response?.Data) { try { decoded = atob(response.Data); } catch { decoded = ''; } }
  return { ok: !error && !/package not found|invalid package|not available/i.test(log), error, log, decoded };
}

async function inspectEndpoint(rpc, packagePath, transactionHash, renderCheck, smokeExpression) {
  const [status, metaQuery] = await Promise.all([
    rpcGet(rpc, '/status'),
    query(rpc, 'qpkgmeta_json', packagePath)
  ]);
  let meta = null;
  try { meta = metaQuery.decoded ? JSON.parse(metaQuery.decoded) : null; } catch {}
  const metaStatus = ['live', 'inert', 'absent'].includes(String(meta?.status || '').toLowerCase())
    ? String(meta.status).toLowerCase() : null;
  const pkg = await query(rpc, 'qfuncs', packagePath);
  const packageStatus = metaStatus === 'live'
    ? meta?.pending ? (pkg.ok ? 'live-pending' : 'live-pending-unqueryable') : (pkg.ok ? 'live' : 'live-unqueryable')
    : metaStatus || (pkg.ok ? 'live' : /package not found/i.test(pkg.log) ? 'absent' : 'unknown');
  const packageVisible = ['live', 'live-pending'].includes(packageStatus) && pkg.ok;
  const packageReady = packageStatus === 'live' && pkg.ok;
  const tx = transactionHash ? await rpcGet(rpc, '/tx', { hash: '0x' + transactionHash, prove: 'false' }).then(result => {
    if (result?.error || !result?.result) return { found: false };
    const txResult = result.result.tx_result || {};
    return { found: true, code: Number(txResult.code || 0), height: result.result.height || null, log: txResult.log || '' };
  }).catch(error => ({ found: false, error: safe(error.message) })) : null;
  const render = renderCheck && packagePath.includes('/r/') && packageReady
    ? await query(rpc, 'qrender', packagePath + ':').catch(error => ({ ok: false, log: safe(error.message) }))
    : null;
  const smoke = smokeExpression && packageReady
    ? await query(rpc, 'qeval', smokeExpression).catch(error => ({ ok: false, log: safe(error.message) }))
    : null;
  return {
    rpc, height: status?.result?.sync_info?.latest_block_height || null,
    catchingUp: status?.result?.sync_info?.catching_up ?? null,
    packageStatus, packageReason: safe(meta?.reason), packageQueryError: safe(pkg.log || pkg.error?.message), packageVisible, packageReady,
    transaction: tx, render, smoke, nodeId: status?.result?.node_info?.id || null
  };
}

function appendOutput(name, value) {
  const file = process.env.GITHUB_OUTPUT;
  if (file) fs.appendFileSync(file, name + '=' + String(value).replace(/[\r\n]/g, ' ') + '\n');
}

function appendSummary(report, ready, elapsedSeconds) {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (!file) return;
  const rows = report.endpoints.map(node =>
    '| ' + new URL(node.rpc).hostname + ' | ' + safe(node.packageStatus).toUpperCase() +
    ' | ' + (node.height || '—') + ' | ' + (node.catchingUp === false ? 'Synced' : 'Not synced') + ' |'
  ).join('\n');
  const summary = [
    '## Deploy Gate',
    '',
    ready ? '### Deployment ready' : '### Deployment not confirmed',
    '',
    '- **Package:** `' + report.packagePath + '`',
    '- **Network:** ' + report.networkLabel,
    '- **Status:** ' + report.packageStatus,
    '- **Highest block:** ' + (report.height || '—'),
    '- **Elapsed:** ' + elapsedSeconds + 's',
    report.transactionStatus ? '- **Transaction:** ' + report.transactionStatus : '',
    report.smokeExpression ? '- **Function smoke:** ' + safe(report.smokeStatus) + ' (`' + safe(report.smokeExpression) + '`)' : '',
    '',
    '| RPC endpoint | Package | Height | Sync | Function smoke |',
    '|---|---|---:|---|---|',
    rows,
    '',
    report.reason ? '**Chain reason:** ' + safe(report.reason) : '',
    '',
    'Read-only verification. No wallet, signing key, or transaction submission is used.'
  ].filter(Boolean).join('\n');
  fs.appendFileSync(file, summary + '\n');
}

async function main() {
  const packagePath = String(process.env.GNO_PACKAGE_PATH || '').trim().replace(/\/+$/, '');
  const networkKey = String(process.env.GNO_NETWORK || 'onyx').toLowerCase();
  const config = NETWORKS[networkKey];
  const rawTxHash = String(process.env.GNO_TRANSACTION_HASH || '').trim();
  const transactionHash = rawTxHash ? normalizeTxHash(rawTxHash) : null;
  const timeoutSeconds = Math.max(30, Math.min(900, Number(process.env.GNO_TIMEOUT_SECONDS || 180)));
  const pollSeconds = Math.max(2, Math.min(30, Number(process.env.GNO_POLL_INTERVAL_SECONDS || 5)));
  const renderCheck = String(process.env.GNO_RENDER_CHECK || 'true').toLowerCase() !== 'false';
  const smokeExpression = normalizeSmokeExpression(process.env.GNO_SMOKE_EXPRESSION || '', packagePath);

  if (!config) throw new Error('Unsupported network. Choose onyx or mainnet.');
  if (!/^gno\.land\/(r|p)\/[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)+$/.test(packagePath)) {
    throw new Error('Enter a valid gno.land/r/... or gno.land/p/... package path.');
  }
  if (rawTxHash && !transactionHash) throw new Error('Transaction hash must be 32-byte Base64 or 64-character hexadecimal.');

  const started = Date.now();
  const deadline = started + timeoutSeconds * 1000;
  let lastReport = null;

  while (Date.now() < deadline) {
    const endpoints = await Promise.all(config.rpc.map(async rpc => {
      try { return await inspectEndpoint(rpc, packagePath, transactionHash, renderCheck, smokeExpression); }
      catch (error) { return { rpc, error: safe(error.message), packageStatus: 'unknown', packageVisible: false, height: null, catchingUp: null }; }
    }));
    const usable = endpoints.filter(x => !x.error && x.height);
    const visible = usable.filter(x => x.packageVisible).length;
    const readyCount = usable.filter(x => x.packageReady).length;
    const allVisible = usable.length === config.rpc.length && visible === config.rpc.length;
    const allReady = usable.length === config.rpc.length && readyCount === config.rpc.length;
    const allSynced = usable.length === config.rpc.length && usable.every(x => x.catchingUp === false);
    const heights = usable.map(x => Number(x.height || 0));
    const heightSpread = heights.length ? Math.max(...heights) - Math.min(...heights) : Infinity;
    const agreement = config.rpc.length === 1 || (usable.length === config.rpc.length &&
      usable.every(x => x.packageStatus === usable[0].packageStatus) && heightSpread <= 10);
    const foundTransactions = usable.filter(x => x.transaction?.found);
    const txSuccess = !transactionHash || (foundTransactions.length > 0 && foundTransactions.every(x => x.transaction.code === 0));
    const txFailure = Boolean(transactionHash && foundTransactions.some(x => x.transaction.code !== 0));
    const smokeSuccess = !smokeExpression || (usable.length === config.rpc.length && usable.every(x => x.smoke?.ok));
    const smokeStatus = !smokeExpression ? 'not-configured' : smokeSuccess ? 'passed' : allReady ? 'failed' : 'pending';
    const packageStatuses = [...new Set(usable.map(x => x.packageStatus))];
    const packageStatus = packageStatuses.length === 1 ? packageStatuses[0] : packageStatuses.length > 1 ? 'mixed' : 'unknown';
    const reason = usable.find(x => x.packageReason)?.packageReason || usable.find(x => x.packageQueryError)?.packageQueryError || '';
    const height = heights.length ? Math.max(...heights).toLocaleString('en-US') : null;
    const transactionStatus = !transactionHash ? null : txSuccess ? 'confirmed successful'
      : txFailure ? 'included with non-zero execution code'
        : 'not yet found by a responding RPC';
    lastReport = {
      packagePath, network: networkKey, networkLabel: config.label, packageStatus, height,
      transactionStatus, smokeExpression: smokeExpression || null, smokeStatus, reason, endpoints, checkedAt: new Date().toISOString()
    };
    if (txFailure) break;
    if (allReady && allSynced && agreement && txSuccess && smokeSuccess) {
      const elapsed = Math.round((Date.now() - started) / 1000);
      appendOutput('ready', 'true');
      appendOutput('package-status', packageStatus);
      appendOutput('block-height', height);
      appendOutput('report-json', JSON.stringify(lastReport));
      appendOutput('smoke-status', smokeStatus);
      appendSummary(lastReport, true, elapsed);
      console.log('Deploy Gate: package is live and queryable on all configured RPC endpoints.');
      return;
    }
    const inert = endpoints.find(x => x.packageStatus === 'inert' && x.packageReason)?.packageReason;
    console.log('Gno Deploy Gate: ' + packageStatus + ' · ' + visible + '/' + config.rpc.length + ' RPCs live · height ' + (height || 'unavailable') + (inert ? ' · ' + safe(inert) : ''));
    await new Promise(resolve => setTimeout(resolve, pollSeconds * 1000));
  }

  const elapsed = Math.round((Date.now() - started) / 1000);
  const finalReport = lastReport || {
    packagePath, network: networkKey, networkLabel: config.label, packageStatus: 'unknown',
    endpoints: [], checkedAt: new Date().toISOString()
  };
  appendOutput('ready', 'false');
  appendOutput('package-status', finalReport.packageStatus || 'unknown');
  appendOutput('block-height', finalReport.height || '');
  appendOutput('report-json', JSON.stringify(finalReport));
  appendOutput('smoke-status', finalReport.smokeStatus || 'not-configured');
  appendSummary(finalReport, false, elapsed);
  if (finalReport.transactionStatus === 'included with non-zero execution code') {
    throw new Error('Deployment transaction was included but failed. Inspect the job summary for the transaction result.');
  }
  throw new Error('Package did not reach a verified ready state within ' + timeoutSeconds + ' seconds. Last observed status: ' + finalReport.packageStatus + '. Inspect the job summary.');
}

main().catch(error => {
  console.error('Deploy Gate failed: ' + safe(error.message));
  process.exitCode = 1;
});
);
  if (!match || !argsValid.test(match[2].trim())) {
    throw new Error('Use an exported function call for this exact package with primitive arguments only (string, number, or boolean). Example: ' + packagePath + '.Health().');
  }
  return raw;
}

async function rpcGet(base, path, params = {}) {
  const url = new URL(path, base);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error('RPC HTTP ' + response.status);
    return await response.json();
  } finally { clearTimeout(timer); }
}

async function query(base, route, data) {
  const result = await rpcGet(base, '/abci_query', {
    path: '"vm/' + route + '"', data: hex(data), prove: 'false'
  });
  const response = result?.result?.response?.ResponseBase;
  const error = response?.Error;
  const log = response?.Log || '';
  let decoded = '';
  if (response?.Data) { try { decoded = atob(response.Data); } catch { decoded = ''; } }
  return { ok: !error && !/package not found|invalid package|not available/i.test(log), error, log, decoded };
}

async function inspectEndpoint(rpc, packagePath, transactionHash, renderCheck) {
  const [status, metaQuery] = await Promise.all([
    rpcGet(rpc, '/status'),
    query(rpc, 'qpkgmeta_json', packagePath)
  ]);
  let meta = null;
  try { meta = metaQuery.decoded ? JSON.parse(metaQuery.decoded) : null; } catch {}
  const metaStatus = ['live', 'inert', 'absent'].includes(String(meta?.status || '').toLowerCase())
    ? String(meta.status).toLowerCase() : null;
  const pkg = await query(rpc, 'qfuncs', packagePath);
  const packageStatus = metaStatus === 'live'
    ? meta?.pending ? (pkg.ok ? 'live-pending' : 'live-pending-unqueryable') : (pkg.ok ? 'live' : 'live-unqueryable')
    : metaStatus || (pkg.ok ? 'live' : /package not found/i.test(pkg.log) ? 'absent' : 'unknown');
  const packageVisible = ['live', 'live-pending'].includes(packageStatus) && pkg.ok;
  const packageReady = packageStatus === 'live' && pkg.ok;
  const tx = transactionHash ? await rpcGet(rpc, '/tx', { hash: '0x' + transactionHash, prove: 'false' }).then(result => {
    if (result?.error || !result?.result) return { found: false };
    const txResult = result.result.tx_result || {};
    return { found: true, code: Number(txResult.code || 0), height: result.result.height || null, log: txResult.log || '' };
  }).catch(error => ({ found: false, error: safe(error.message) })) : null;
  const render = renderCheck && packagePath.includes('/r/') && packageReady
    ? await query(rpc, 'qrender', packagePath + ':').catch(error => ({ ok: false, log: safe(error.message) }))
    : null;
  return {
    rpc, height: status?.result?.sync_info?.latest_block_height || null,
    catchingUp: status?.result?.sync_info?.catching_up ?? null,
    packageStatus, packageReason: safe(meta?.reason), packageQueryError: safe(pkg.log || pkg.error?.message), packageVisible, packageReady,
    transaction: tx, render, nodeId: status?.result?.node_info?.id || null
  };
}

function appendOutput(name, value) {
  const file = process.env.GITHUB_OUTPUT;
  if (file) fs.appendFileSync(file, name + '=' + String(value).replace(/[\r\n]/g, ' ') + '\n');
}

function appendSummary(report, ready, elapsedSeconds) {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (!file) return;
  const rows = report.endpoints.map(node =>
    '| ' + new URL(node.rpc).hostname + ' | ' + safe(node.packageStatus).toUpperCase() +
    ' | ' + (node.height || '—') + ' | ' + (node.catchingUp === false ? 'Synced' : 'Not synced') + ' |'
  ).join('\n');
  const summary = [
    '## Gno Deploy Gate',
    '',
    ready ? '### Deployment ready' : '### Deployment not confirmed',
    '',
    '- **Package:** `' + report.packagePath + '`',
    '- **Network:** ' + report.networkLabel,
    '- **Status:** ' + report.packageStatus,
    '- **Highest block:** ' + (report.height || '—'),
    '- **Elapsed:** ' + elapsedSeconds + 's',
    report.transactionStatus ? '- **Transaction:** ' + report.transactionStatus : '',
    '',
    '| RPC endpoint | Package | Height | Sync |',
    '|---|---|---:|---|',
    rows,
    '',
    report.reason ? '**Chain reason:** ' + safe(report.reason) : '',
    '',
    'Read-only verification. No wallet, signing key, or transaction submission is used.'
  ].filter(Boolean).join('\n');
  fs.appendFileSync(file, summary + '\n');
}

async function main() {
  const packagePath = String(process.env.GNO_PACKAGE_PATH || '').trim().replace(/\/+$/, '');
  const networkKey = String(process.env.GNO_NETWORK || 'onyx').toLowerCase();
  const config = NETWORKS[networkKey];
  const rawTxHash = String(process.env.GNO_TRANSACTION_HASH || '').trim();
  const transactionHash = rawTxHash ? normalizeTxHash(rawTxHash) : null;
  const timeoutSeconds = Math.max(30, Math.min(900, Number(process.env.GNO_TIMEOUT_SECONDS || 180)));
  const pollSeconds = Math.max(2, Math.min(30, Number(process.env.GNO_POLL_INTERVAL_SECONDS || 5)));
  const renderCheck = String(process.env.GNO_RENDER_CHECK || 'true').toLowerCase() !== 'false';

  if (!config) throw new Error('Unsupported network. Choose onyx or mainnet.');
  if (!/^gno\.land\/(r|p)\/[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)+$/.test(packagePath)) {
    throw new Error('Enter a valid gno.land/r/... or gno.land/p/... package path.');
  }
  if (rawTxHash && !transactionHash) throw new Error('Transaction hash must be 32-byte Base64 or 64-character hexadecimal.');

  const started = Date.now();
  const deadline = started + timeoutSeconds * 1000;
  let lastReport = null;

  while (Date.now() < deadline) {
    const endpoints = await Promise.all(config.rpc.map(async rpc => {
      try { return await inspectEndpoint(rpc, packagePath, transactionHash, renderCheck); }
      catch (error) { return { rpc, error: safe(error.message), packageStatus: 'unknown', packageVisible: false, height: null, catchingUp: null }; }
    }));
    const usable = endpoints.filter(x => !x.error && x.height);
    const visible = usable.filter(x => x.packageVisible).length;
    const readyCount = usable.filter(x => x.packageReady).length;
    const allVisible = usable.length === config.rpc.length && visible === config.rpc.length;
    const allReady = usable.length === config.rpc.length && readyCount === config.rpc.length;
    const allSynced = usable.length === config.rpc.length && usable.every(x => x.catchingUp === false);
    const heights = usable.map(x => Number(x.height || 0));
    const heightSpread = heights.length ? Math.max(...heights) - Math.min(...heights) : Infinity;
    const agreement = config.rpc.length === 1 || (usable.length === config.rpc.length &&
      usable.every(x => x.packageStatus === usable[0].packageStatus) && heightSpread <= 10);
    const foundTransactions = usable.filter(x => x.transaction?.found);
    const txSuccess = !transactionHash || (foundTransactions.length > 0 && foundTransactions.every(x => x.transaction.code === 0));
    const txFailure = Boolean(transactionHash && foundTransactions.some(x => x.transaction.code !== 0));
    const packageStatuses = [...new Set(usable.map(x => x.packageStatus))];
    const packageStatus = packageStatuses.length === 1 ? packageStatuses[0] : packageStatuses.length > 1 ? 'mixed' : 'unknown';
    const reason = usable.find(x => x.packageReason)?.packageReason || usable.find(x => x.packageQueryError)?.packageQueryError || '';
    const height = heights.length ? Math.max(...heights).toLocaleString('en-US') : null;
    const transactionStatus = !transactionHash ? null : txSuccess ? 'confirmed successful'
      : txFailure ? 'included with non-zero execution code'
        : 'not yet found by a responding RPC';
    lastReport = {
      packagePath, network: networkKey, networkLabel: config.label, packageStatus, height,
      transactionStatus, reason, endpoints, checkedAt: new Date().toISOString()
    };
    if (txFailure) break;
    if (allReady && allSynced && agreement && txSuccess) {
      const elapsed = Math.round((Date.now() - started) / 1000);
      appendOutput('ready', 'true');
      appendOutput('package-status', packageStatus);
      appendOutput('block-height', height);
      appendOutput('report-json', JSON.stringify(lastReport));
      appendSummary(lastReport, true, elapsed);
      console.log('Gno Deploy Gate: package is live and queryable on all configured RPC endpoints.');
      return;
    }
    const inert = endpoints.find(x => x.packageStatus === 'inert' && x.packageReason)?.packageReason;
    console.log('Gno Deploy Gate: ' + packageStatus + ' · ' + visible + '/' + config.rpc.length + ' RPCs live · height ' + (height || 'unavailable') + (inert ? ' · ' + safe(inert) : ''));
    await new Promise(resolve => setTimeout(resolve, pollSeconds * 1000));
  }

  const elapsed = Math.round((Date.now() - started) / 1000);
  const finalReport = lastReport || {
    packagePath, network: networkKey, networkLabel: config.label, packageStatus: 'unknown',
    endpoints: [], checkedAt: new Date().toISOString()
  };
  appendOutput('ready', 'false');
  appendOutput('package-status', finalReport.packageStatus || 'unknown');
  appendOutput('block-height', finalReport.height || '');
  appendOutput('report-json', JSON.stringify(finalReport));
  appendSummary(finalReport, false, elapsed);
  if (finalReport.transactionStatus === 'included with non-zero execution code') {
    throw new Error('Deployment transaction was included but failed. Inspect the job summary for the transaction result.');
  }
  throw new Error('Package did not reach a verified ready state within ' + timeoutSeconds + ' seconds. Last observed status: ' + finalReport.packageStatus + '. Inspect the job summary.');
}

main().catch(error => {
  console.error('Gno Deploy Gate failed: ' + safe(error.message));
  process.exitCode = 1;
});
