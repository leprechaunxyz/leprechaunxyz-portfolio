const NETWORKS = {
  mainnet: {
    label: 'Gno Mainnet',
    rpc: ['https://rpc.gno.land:443'],
    explorer: 'https://gno.land'
  },
  onyx: {
    label: 'Onyx Testnet',
    rpc: ['https://rpc.onyx.testnets.gno.land:443', 'https://rpc.latest.testnets.gno.land:443'],
    explorer: 'https://latest.testnets.gno.land'
  }
};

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
  } catch {
    return null;
  }
}


function validatePackagePath(value) {
  const path = String(value || '').trim().replace(/\/+$/, '');
  if (path.length > 256) throw new Error('Gno package paths cannot exceed 256 characters.');
  const parts = path.split('/');
  if (parts.length < 4 || parts[0] !== 'gno.land' || !['r', 'p'].includes(parts[1]) || !parts[2] || parts.slice(2).some(part => !/^[A-Za-z0-9._-]+$/.test(part))) {
    throw new Error('Enter a valid gno.land/r/... or gno.land/p/... package path.');
  }
  const tail = parts.slice(3);
  const hasVersion = /^v[0-9]+$/.test(tail[tail.length - 1]);
  const packageName = tail[hasVersion ? tail.length - 2 : tail.length - 1];
  if (!packageName || !/^[a-z][a-z0-9_]+$/.test(packageName) || (hasVersion && /^v[0-9]+$/.test(tail[tail.length - 2]))) {
    throw new Error('The final Gno package name must be a lowercase Go identifier (at least two characters); a single trailing version suffix such as /v1 is optional.');
  }
  return path;
}

function normalizeSmokeExpression(value, packagePath) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (raw.length > 512 || /[\r\n;]/.test(raw) || !raw.startsWith(packagePath + '.')) {
    throw new Error('Read-only function check must be a single expression for the selected package, 512 characters or fewer.');
  }
  const call = raw.slice(packagePath.length + 1);
  if (!/^([A-Z][A-Za-z0-9_]*)\(\)$/.test(call)) {
    throw new Error('Use a zero-argument exported function call for this exact package, for example ' + packagePath + '.Health().');
  }
  return raw;
}

async function rpcGet(base, path, params, fetchImpl, timeoutMs) {');
  const primitive = '(?:"(?:[^"\\\\\\\\]|\\\\\\\\.)*"|-?(?:\\\\d+(?:\\\\.\\\\d+)?)|true|false)';
  const pattern = new RegExp('^' + escapedPath + '\\\\.[A-Z][A-Za-z0-9_]*\\\\(\\\\s*(?:' + primitive + '(?:\\\\s*,\\\\s*' + primitive + ')*)?\\\\s*\\\\)
  const url = new URL(path, base);
  for (const [key, value] of Object.entries(params || {})) url.searchParams.set(key, value);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, {
      signal: controller.signal,
      cache: 'no-store',
      headers: { accept: 'application/json' }
    });
    if (!response.ok) throw new Error('RPC HTTP ' + response.status);
    return await response.json();
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error('RPC timed out');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function query(base, route, data, fetchImpl, timeoutMs) {
  const result = await rpcGet(base, '/abci_query', {
    path: '"vm/' + route + '"',
    data: hex(data),
    prove: 'false'
  }, fetchImpl, timeoutMs);
  const response = result?.result?.response?.ResponseBase;
  const error = response?.Error || result?.error?.message || null;
  const log = response?.Log || '';
  let decoded = '';
  if (response?.Data) {
    try { decoded = atob(response.Data); } catch { decoded = ''; }
  }
  return {
    ok: !error && !/package not found|invalid package|not available/i.test(log),
    error,
    log,
    decoded
  };
}

async function inspectEndpoint(rpc, packagePath, transactionHash, renderCheck, smokeExpression, fetchImpl, timeoutMs) {
  const [chain, metaQuery] = await Promise.all([
    rpcGet(rpc, '/status', {}, fetchImpl, timeoutMs),
    query(rpc, 'qpkgmeta_json', packagePath, fetchImpl, timeoutMs)
  ]);
  const sync = chain?.result?.sync_info;
  if (!sync?.latest_block_height) throw new Error('RPC status response did not include a block height.');
  let packageMeta = null;
  try { packageMeta = metaQuery.decoded ? JSON.parse(metaQuery.decoded) : null; } catch {}
  const metaStatus = ['live', 'inert', 'absent'].includes(String(packageMeta?.status || '').toLowerCase())
    ? String(packageMeta.status).toLowerCase() : null;
  const pkg = await query(rpc, 'qfuncs', packagePath, fetchImpl, timeoutMs);
  const packageStatus = metaStatus === 'live'
    ? packageMeta?.pending
      ? (pkg.ok ? 'live-pending' : 'live-pending-unqueryable')
      : (pkg.ok ? 'live' : 'live-unqueryable')
    : metaStatus || (pkg.ok ? 'live' : /package not found/i.test(pkg.log) ? 'absent' : 'unknown');
  const packageVisible = ['live', 'live-pending'].includes(packageStatus) && pkg.ok;
  const packageReady = packageStatus === 'live' && pkg.ok;
  const tx = transactionHash
    ? await rpcGet(rpc, '/tx', { hash: '0x' + transactionHash, prove: 'false' }, fetchImpl, timeoutMs)
      .then(result => {
        if (result?.error || !result?.result) return { found: false };
        const txResult = result.result.tx_result || {};
        return {
          found: true,
          code: Number(txResult.code || 0),
          height: result.result.height || null,
          log: txResult.log || ''
        };
      })
      .catch(error => ({ found: false, error: error.message }))
    : null;
  const render = renderCheck && packagePath.includes('/r/') && packageReady
    ? await query(rpc, 'qrender', packagePath + ':', fetchImpl, timeoutMs)
      .catch(error => ({ ok: false, log: error.message }))
    : null;
  const smoke = smokeExpression && packageReady
    ? await query(rpc, 'qeval', smokeExpression, fetchImpl, timeoutMs)
      .catch(error => ({ ok: false, log: error.message }))
    : null;
  return {
    rpc,
    chain: {
      height: sync.latest_block_height,
      catchingUp: sync.catching_up ?? null
    },
    packageMeta,
    packageStatus,
    packageVisible,
    packageReady,
    pkg,
    tx,
    render,
    smoke,
    error: null
  };
}

function check(status, title, detail) {
  return { status, title, detail };
}

export async function checkRpcReadiness({
  packagePath,
  network = 'onyx',
  transactionHash = '',
  renderCheck = true,
  smokeExpression = '',
  fetchImpl = globalThis.fetch,
  timeoutMs = 10000
}) {
  const normalizedPath = String(packagePath || '').trim().replace(/\/+$/, '');
  const config = NETWORKS[network];
  if (!config) throw new Error('Choose a supported network.');
    validatePackagePath(normalizedPath);
  const rawHash = String(transactionHash || '').trim();
  const normalizedHash = rawHash ? normalizeTxHash(rawHash) : null;
  if (rawHash && !normalizedHash) throw new Error('Transaction hash must be 32-byte Base64 or 64-character hexadecimal.');
  const normalizedSmoke = normalizeSmokeExpression(smokeExpression, normalizedPath);

  const endpoints = await Promise.all(config.rpc.map(async rpc => {
    try {
      return await inspectEndpoint(rpc, normalizedPath, normalizedHash, renderCheck, normalizedSmoke, fetchImpl, timeoutMs);
    } catch (error) {
      return {
        rpc,
        chain: null,
        packageMeta: null,
        packageStatus: 'unknown',
        packageVisible: false,
        packageReady: false,
        pkg: null,
        tx: null,
        render: null,
        smoke: null,
        error: error.message || 'RPC request failed.'
      };
    }
  }));

  const usable = endpoints.filter(x => x.chain);
  if (!usable.length) {
    return {
      available: false,
      endpoints: endpoints.map(x => ({ rpc: x.rpc, error: x.error || 'No chain status returned.' }))
    };
  }

  const visibleCount = usable.filter(x => x.packageVisible).length;
  const readyCount = usable.filter(x => x.packageReady).length;
  const packageVisible = visibleCount > 0;
  const allEndpointsReady = readyCount === usable.length && usable.length === config.rpc.length;
  const renderable = normalizedPath.includes('/r/') && usable.some(x => x.packageReady && x.render?.ok);
  const heights = usable.map(x => Number(x.chain.height || 0));
  const minHeight = Math.min(...heights);
  const maxHeight = Math.max(...heights);
  const heightSpread = maxHeight - minHeight;
  const height = maxHeight.toLocaleString('en-US');
  const allSynced = usable.every(x => x.chain.catchingUp === false);
  const packageAgreement = usable.every(x => x.packageStatus === usable[0].packageStatus);
  const endpointCount = config.rpc.length;
  const allConfiguredResponded = usable.length === endpointCount;
  const rpcAgreement = endpointCount === 1 || (
    allConfiguredResponded && packageAgreement && heightSpread <= 10
  );
  const foundTransactions = usable.filter(x => x.tx?.found);
  const txFoundSuccess = !normalizedHash || (
    foundTransactions.length > 0 && foundTransactions.every(x => x.tx.code === 0)
  );
  const txFoundAny = foundTransactions.length > 0;
  const txFoundFailure = foundTransactions.some(x => x.tx.code !== 0);
  const smokeSuccess = !normalizedSmoke || (usable.length === config.rpc.length && usable.every(x => x.smoke?.ok));
  const inertReason = usable.find(x => ['inert', 'live-pending'].includes(x.packageStatus) && x.packageMeta?.reason)?.packageMeta?.reason;
  const packageDetail = allEndpointsReady
    ? 'vm/qpkgmeta_json reports the latest submission live and vm/qfuncs resolves the package on every configured RPC endpoint.'
    : usable.every(x => x.packageStatus === 'live-pending')
      ? 'The existing package remains queryable, but the chain reports a newer submission is pending and is not active yet.' + (inertReason ? ' Reason: ' + String(inertReason).slice(0, 180) : '')
      : usable.every(x => x.packageStatus === 'inert')
        ? 'The chain reports this package as inert (submitted but not enabled).' + (inertReason ? ' Reason: ' + String(inertReason).slice(0, 180) : '')
        : usable.every(x => x.packageStatus === 'absent')
          ? 'The chain reports this package as absent. No submission is recorded at this path.'
          : usable.every(x => x.packageStatus === 'live-unqueryable')
            ? 'Package metadata reports live, but vm/qfuncs could not resolve it on the responding RPC endpoints.'
            : packageVisible
              ? visibleCount + ' of ' + usable.length + ' responding RPC endpoint(s) report the package as live.'
              : 'The package was not resolved by vm/qpkgmeta_json or vm/qfuncs. It may be pending activation, or this RPC may be behind.';
  const consistencyDetail = endpointCount === 1
    ? 'Only one RPC endpoint is configured for this network; independent cross-node agreement cannot be established.'
    : !allConfiguredResponded
      ? usable.length + ' of ' + endpointCount + ' configured RPC endpoints responded.'
      : !packageAgreement
        ? 'Configured RPC endpoints disagree about package status. This can indicate propagation lag or node inconsistency.'
        : heightSpread > 10
          ? 'RPC nodes differ by ' + heightSpread + ' blocks, exceeding the 10-block tolerance.'
          : 'Configured RPC endpoints agree on package status and are within ' + heightSpread + ' blocks of one another.';

  const checks = [
    check(allConfiguredResponded ? 'pass' : 'warn', 'RPC endpoint reachability', usable.length + ' of ' + endpointCount + ' configured endpoint(s) responded. Latest observed height: ' + height + '.'),
    check(allSynced ? 'pass' : 'warn', 'Node synchronization', allSynced ? 'Every responding node reports that it is not catching up.' : 'At least one responding node may still be catching up or did not expose sync status.'),
    ...(normalizedHash ? [
      check(txFoundSuccess ? 'pass' : txFoundFailure ? 'fail' : 'warn', 'Deployment transaction',
        txFoundSuccess ? 'Included successfully at height ' + foundTransactions[0].tx.height + '.'
          : txFoundFailure ? (foundTransactions.find(x => x.tx.code !== 0).tx.log || 'At least one RPC reports a non-zero execution code.')
            : 'No responding RPC found the hash. It may be pending, rejected, or not indexed; absence is not proof of failure.')
    ] : []),
    check(allEndpointsReady ? 'pass' : packageVisible ? 'warn' : 'fail', 'Package activation state', packageDetail),
    check(!normalizedPath.includes('/r/') ? 'na' : !packageVisible || !usable.some(x => x.packageReady) ? 'pending' : renderable ? 'pass' : 'warn',
      'Read-only realm smoke test',
      !normalizedPath.includes('/r/') ? 'Not applicable: this is a pure package path, not a realm.'
        : !packageVisible ? 'Not run because no responding endpoint can resolve the package yet.'
          : !usable.some(x => x.packageReady) ? 'Not run: a newer submission is pending; Render() would only test the previous live version.'
            : renderable ? 'vm/qrender completed without submitting a transaction.'
              : 'Render() is optional in Gno. The realm may still be ready; add a custom read-only function check if your realm does not implement Render().'),
    ...(normalizedSmoke ? [check(!allEndpointsReady ? 'pending' : smokeSuccess ? 'pass' : 'fail', 'Read-only function smoke test', !allEndpointsReady ? 'Not run on every node because the latest package version is not confirmed live everywhere.' : smokeSuccess ? 'vm/qeval successfully executed the configured exported function on every responding RPC endpoint.' : 'The configured function call failed on at least one RPC endpoint. Inspect the per-node output and function signature.') ] : []),
    check(endpointCount === 1 ? 'na' : usable.length < 2 ? 'warn' : rpcAgreement ? 'pass' : 'warn', 'Independent RPC agreement', consistencyDetail)
  ];

  const overall = !packageVisible ? 'blocked'
    : allConfiguredResponded && allEndpointsReady && allSynced && rpcAgreement && txFoundSuccess && smokeSuccess ? 'ready'
      : 'partial';
  const passedChecks = checks.filter(x => x.status === 'pass').length;
  const applicableChecks = checks.filter(x => !['na', 'pending'].includes(x.status)).length;
  const note = 'Read-only diagnostics only. “Ready” means the latest package submission is live (not parked), queryable on every configured RPC endpoint, those nodes report synchronized status, and any supplied deployment transaction is confirmed successful. A transaction missing from an RPC response may be pending, rejected, or not indexed; absence is not proof of failure. Gno realms are not required to implement Render(). An optional custom function smoke test uses vm/qeval in read-only mode and supports primitive arguments only. This tool does not submit transactions or inspect private wallet state.';
  return {
    available: true,
    data: {
      packagePath: normalizedPath,
      network,
      networkLabel: config.label,
      height,
      checkedAt: new Date().toISOString(),
      overall,
      passedChecks,
      applicableChecks,
      checks,
      note,
      explorerUrl: config.explorer + '/' + normalizedPath.replace('gno.land/', ''),
      transactionHash: normalizedHash,
      smokeExpression: normalizedSmoke || null,
      endpoints: endpoints.map(x => ({
        rpc: x.rpc,
        height: x.chain?.height || null,
        catchingUp: x.chain?.catchingUp ?? null,
        packageStatus: x.packageStatus,
        packageReason: x.packageMeta?.reason || null,
        packageVisible: x.packageVisible ?? null,
        packageReady: x.packageReady ?? null,
        transactionFound: x.tx?.found ?? null,
        smokeOk: x.smoke?.ok ?? null,
        smokeOutput: x.smoke?.decoded ? String(x.smoke.decoded).slice(0, 240) : null,
        smokeError: x.smoke?.log || x.smoke?.error || null,
        error: x.error
      }))
    }
  };
}
);
  if (!pattern.test(raw)) {
    throw new Error('Use a read-only exported function call for this exact package, with primitive arguments only (string, number, or boolean). Example: ' + packagePath + '.Health().');
  }
  return raw;
}

async function rpcGet(base, path, params, fetchImpl, timeoutMs) {
  const url = new URL(path, base);
  for (const [key, value] of Object.entries(params || {})) url.searchParams.set(key, value);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, {
      signal: controller.signal,
      cache: 'no-store',
      headers: { accept: 'application/json' }
    });
    if (!response.ok) throw new Error('RPC HTTP ' + response.status);
    return await response.json();
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error('RPC timed out');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function query(base, route, data, fetchImpl, timeoutMs) {
  const result = await rpcGet(base, '/abci_query', {
    path: '"vm/' + route + '"',
    data: hex(data),
    prove: 'false'
  }, fetchImpl, timeoutMs);
  const response = result?.result?.response?.ResponseBase;
  const error = response?.Error || result?.error?.message || null;
  const log = response?.Log || '';
  let decoded = '';
  if (response?.Data) {
    try { decoded = atob(response.Data); } catch { decoded = ''; }
  }
  return {
    ok: !error && !/package not found|invalid package|not available/i.test(log),
    error,
    log,
    decoded
  };
}

async function inspectEndpoint(rpc, packagePath, transactionHash, renderCheck, fetchImpl, timeoutMs) {
  const [chain, metaQuery] = await Promise.all([
    rpcGet(rpc, '/status', {}, fetchImpl, timeoutMs),
    query(rpc, 'qpkgmeta_json', packagePath, fetchImpl, timeoutMs)
  ]);
  const sync = chain?.result?.sync_info;
  if (!sync?.latest_block_height) throw new Error('RPC status response did not include a block height.');
  let packageMeta = null;
  try { packageMeta = metaQuery.decoded ? JSON.parse(metaQuery.decoded) : null; } catch {}
  const metaStatus = ['live', 'inert', 'absent'].includes(String(packageMeta?.status || '').toLowerCase())
    ? String(packageMeta.status).toLowerCase() : null;
  const pkg = await query(rpc, 'qfuncs', packagePath, fetchImpl, timeoutMs);
  const packageStatus = metaStatus === 'live'
    ? packageMeta?.pending
      ? (pkg.ok ? 'live-pending' : 'live-pending-unqueryable')
      : (pkg.ok ? 'live' : 'live-unqueryable')
    : metaStatus || (pkg.ok ? 'live' : /package not found/i.test(pkg.log) ? 'absent' : 'unknown');
  const packageVisible = ['live', 'live-pending'].includes(packageStatus) && pkg.ok;
  const packageReady = packageStatus === 'live' && pkg.ok;
  const tx = transactionHash
    ? await rpcGet(rpc, '/tx', { hash: '0x' + transactionHash, prove: 'false' }, fetchImpl, timeoutMs)
      .then(result => {
        if (result?.error || !result?.result) return { found: false };
        const txResult = result.result.tx_result || {};
        return {
          found: true,
          code: Number(txResult.code || 0),
          height: result.result.height || null,
          log: txResult.log || ''
        };
      })
      .catch(error => ({ found: false, error: error.message }))
    : null;
  const render = renderCheck && packagePath.includes('/r/') && packageReady
    ? await query(rpc, 'qrender', packagePath + ':', fetchImpl, timeoutMs)
      .catch(error => ({ ok: false, log: error.message }))
    : null;
  return {
    rpc,
    chain: {
      height: sync.latest_block_height,
      catchingUp: sync.catching_up ?? null
    },
    packageMeta,
    packageStatus,
    packageVisible,
    packageReady,
    pkg,
    tx,
    render,
    error: null
  };
}

function check(status, title, detail) {
  return { status, title, detail };
}

export async function checkRpcReadiness({
  packagePath,
  network = 'onyx',
  transactionHash = '',
  renderCheck = true,
  fetchImpl = globalThis.fetch,
  timeoutMs = 10000
}) {
  const normalizedPath = String(packagePath || '').trim().replace(/\/+$/, '');
  const config = NETWORKS[network];
  if (!config) throw new Error('Choose a supported network.');
  if (!/^gno\.land\/(r|p)\/[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)+$/.test(normalizedPath)) {
    throw new Error('Enter a valid gno.land/r/... or gno.land/p/... package path.');
  }
  const rawHash = String(transactionHash || '').trim();
  const normalizedHash = rawHash ? normalizeTxHash(rawHash) : null;
  if (rawHash && !normalizedHash) throw new Error('Transaction hash must be 32-byte Base64 or 64-character hexadecimal.');

  const endpoints = await Promise.all(config.rpc.map(async rpc => {
    try {
      return await inspectEndpoint(rpc, normalizedPath, normalizedHash, renderCheck, fetchImpl, timeoutMs);
    } catch (error) {
      return {
        rpc,
        chain: null,
        packageMeta: null,
        packageStatus: 'unknown',
        packageVisible: false,
        packageReady: false,
        pkg: null,
        tx: null,
        render: null,
        error: error.message || 'RPC request failed.'
      };
    }
  }));

  const usable = endpoints.filter(x => x.chain);
  if (!usable.length) {
    return {
      available: false,
      endpoints: endpoints.map(x => ({ rpc: x.rpc, error: x.error || 'No chain status returned.' }))
    };
  }

  const visibleCount = usable.filter(x => x.packageVisible).length;
  const readyCount = usable.filter(x => x.packageReady).length;
  const packageVisible = visibleCount > 0;
  const allEndpointsReady = readyCount === usable.length && usable.length === config.rpc.length;
  const renderable = normalizedPath.includes('/r/') && usable.some(x => x.packageReady && x.render?.ok);
  const heights = usable.map(x => Number(x.chain.height || 0));
  const minHeight = Math.min(...heights);
  const maxHeight = Math.max(...heights);
  const heightSpread = maxHeight - minHeight;
  const height = maxHeight.toLocaleString('en-US');
  const allSynced = usable.every(x => x.chain.catchingUp === false);
  const packageAgreement = usable.every(x => x.packageStatus === usable[0].packageStatus);
  const endpointCount = config.rpc.length;
  const allConfiguredResponded = usable.length === endpointCount;
  const rpcAgreement = endpointCount === 1 || (
    allConfiguredResponded && packageAgreement && heightSpread <= 10
  );
  const foundTransactions = usable.filter(x => x.tx?.found);
  const txFoundSuccess = !normalizedHash || (
    foundTransactions.length > 0 && foundTransactions.every(x => x.tx.code === 0)
  );
  const txFoundAny = foundTransactions.length > 0;
  const txFoundFailure = foundTransactions.some(x => x.tx.code !== 0);
  const inertReason = usable.find(x => ['inert', 'live-pending'].includes(x.packageStatus) && x.packageMeta?.reason)?.packageMeta?.reason;
  const packageDetail = allEndpointsReady
    ? 'vm/qpkgmeta_json reports the latest submission live and vm/qfuncs resolves the package on every configured RPC endpoint.'
    : usable.every(x => x.packageStatus === 'live-pending')
      ? 'The existing package remains queryable, but the chain reports a newer submission is pending and is not active yet.' + (inertReason ? ' Reason: ' + String(inertReason).slice(0, 180) : '')
      : usable.every(x => x.packageStatus === 'inert')
        ? 'The chain reports this package as inert (submitted but not enabled).' + (inertReason ? ' Reason: ' + String(inertReason).slice(0, 180) : '')
        : usable.every(x => x.packageStatus === 'absent')
          ? 'The chain reports this package as absent. No submission is recorded at this path.'
          : usable.every(x => x.packageStatus === 'live-unqueryable')
            ? 'Package metadata reports live, but vm/qfuncs could not resolve it on the responding RPC endpoints.'
            : packageVisible
              ? visibleCount + ' of ' + usable.length + ' responding RPC endpoint(s) report the package as live.'
              : 'The package was not resolved by vm/qpkgmeta_json or vm/qfuncs. It may be pending activation, or this RPC may be behind.';
  const consistencyDetail = endpointCount === 1
    ? 'Only one RPC endpoint is configured for this network; independent cross-node agreement cannot be established.'
    : !allConfiguredResponded
      ? usable.length + ' of ' + endpointCount + ' configured RPC endpoints responded.'
      : !packageAgreement
        ? 'Configured RPC endpoints disagree about package status. This can indicate propagation lag or node inconsistency.'
        : heightSpread > 10
          ? 'RPC nodes differ by ' + heightSpread + ' blocks, exceeding the 10-block tolerance.'
          : 'Configured RPC endpoints agree on package status and are within ' + heightSpread + ' blocks of one another.';

  const checks = [
    check(allConfiguredResponded ? 'pass' : 'warn', 'RPC endpoint reachability', usable.length + ' of ' + endpointCount + ' configured endpoint(s) responded. Latest observed height: ' + height + '.'),
    check(allSynced ? 'pass' : 'warn', 'Node synchronization', allSynced ? 'Every responding node reports that it is not catching up.' : 'At least one responding node may still be catching up or did not expose sync status.'),
    ...(normalizedHash ? [
      check(txFoundSuccess ? 'pass' : txFoundFailure ? 'fail' : 'warn', 'Deployment transaction',
        txFoundSuccess ? 'Included successfully at height ' + foundTransactions[0].tx.height + '.'
          : txFoundFailure ? (foundTransactions.find(x => x.tx.code !== 0).tx.log || 'At least one RPC reports a non-zero execution code.')
            : 'No responding RPC found the hash. It may be pending, rejected, or not indexed; absence is not proof of failure.')
    ] : []),
    check(allEndpointsReady ? 'pass' : packageVisible ? 'warn' : 'fail', 'Package activation state', packageDetail),
    check(!normalizedPath.includes('/r/') ? 'na' : !packageVisible || !usable.some(x => x.packageReady) ? 'pending' : renderable ? 'pass' : 'warn',
      'Read-only realm smoke test',
      !normalizedPath.includes('/r/') ? 'Not applicable: this is a pure package path, not a realm.'
        : !packageVisible ? 'Not run because no responding endpoint can resolve the package yet.'
          : !usable.some(x => x.packageReady) ? 'Not run: a newer submission is pending; Render() would only test the previous live version.'
            : renderable ? 'vm/qrender completed without submitting a transaction.'
              : 'Render() is optional in Gno. The realm may still be ready; add a custom read-only function check if your realm does not implement Render().'),
    check(endpointCount === 1 ? 'na' : usable.length < 2 ? 'warn' : rpcAgreement ? 'pass' : 'warn', 'Independent RPC agreement', consistencyDetail)
  ];

  const overall = !packageVisible ? 'blocked'
    : allConfiguredResponded && allEndpointsReady && allSynced && rpcAgreement && txFoundSuccess ? 'ready'
      : 'partial';
  const passedChecks = checks.filter(x => x.status === 'pass').length;
  const applicableChecks = checks.filter(x => !['na', 'pending'].includes(x.status)).length;
  const note = 'Read-only diagnostics only. “Ready” means the latest package submission is live (not parked), queryable on every configured RPC endpoint, those nodes report synchronized status, and any supplied deployment transaction is confirmed successful. A transaction missing from an RPC response may be pending, rejected, or not indexed; absence is not proof of failure. Gno realms are not required to implement Render(). This tool does not submit transactions or inspect private wallet state.';
  return {
    available: true,
    data: {
      packagePath: normalizedPath,
      network,
      networkLabel: config.label,
      height,
      checkedAt: new Date().toISOString(),
      overall,
      passedChecks,
      applicableChecks,
      checks,
      note,
      explorerUrl: config.explorer + '/' + normalizedPath.replace('gno.land/', ''),
      transactionHash: normalizedHash,
      endpoints: endpoints.map(x => ({
        rpc: x.rpc,
        height: x.chain?.height || null,
        catchingUp: x.chain?.catchingUp ?? null,
        packageStatus: x.packageStatus,
        packageReason: x.packageMeta?.reason || null,
        packageVisible: x.packageVisible ?? null,
        packageReady: x.packageReady ?? null,
        transactionFound: x.tx?.found ?? null,
        error: x.error
      }))
    }
  };
}
