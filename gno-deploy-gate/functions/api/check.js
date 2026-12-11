const NETWORKS = {
  mainnet: { label: 'Gno Mainnet', rpc: ['https://rpc.gno.land:443'], explorer: 'https://gno.land' },
  onyx: { label: 'Onyx Testnet', rpc: ['https://rpc.onyx.testnets.gno.land:443', 'https://rpc.latest.testnets.gno.land:443'], explorer: 'https://latest.testnets.gno.land' }
};

const hex = (value) => '0x' + Array.from(new TextEncoder().encode(value), b => b.toString(16).padStart(2, '0')).join('');

async function rpcGet(base, path, params = {}) {
  const url = new URL(path, base);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, { signal: controller.signal, cache: 'no-store', headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error('RPC HTTP ' + response.status);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function status(base) {
  const result = await rpcGet(base, '/status');
  return {
    height: result?.result?.sync_info?.latest_block_height || null,
    catchingUp: result?.result?.sync_info?.catching_up ?? null,
    node: result?.result?.node_info?.id || null
  };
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

async function txStatus(base, hash) {
  const result = await rpcGet(base, '/tx', { hash: '0x' + hash, prove: 'false' });
  if (result?.error || !result?.result) return { found: false, error: result?.error?.message || 'Transaction hash not found by this RPC.' };
  const txResult = result.result.tx_result || {};
  return { found: true, code: Number(txResult.code || 0), height: result.result.height || null, log: txResult.log || '' };
}

async function query(base, route, data) {
  const result = await rpcGet(base, '/abci_query', { path: '"vm/' + route + '"', data: hex(data), prove: 'false' });
  const response = result?.result?.response?.ResponseBase;
  const error = response?.Error;
  const log = response?.Log || '';
  let decoded = '';
  if (response?.Data) {
    try { decoded = atob(response.Data); } catch { decoded = ''; }
  }
  return { ok: !error && !/package not found|invalid package|not available/i.test(log), error, log, decoded };
}

function parsePackageMeta(decoded) {
  if (!decoded) return null;
  try {
    const value = JSON.parse(decoded);
    return value && typeof value === 'object' ? value : null;
  } catch { return null; }
}

function check(status, title, detail) { return { status, title, detail }; }

async function checkGnowebFallback(config, packagePath) {
  const url = config.explorer + '/' + packagePath.replace('gno.land/', '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { accept: 'text/html' }
    });
    const html = await response.text();
    const titleOpen = html.toLowerCase().indexOf('<title');
    const titleStart = titleOpen >= 0 ? html.indexOf('>', titleOpen) + 1 : -1;
    const titleEnd = titleStart > 0 ? html.toLowerCase().indexOf('</title>', titleStart) : -1;
    const title = titleStart > 0 && titleEnd > titleStart
      ? html.slice(titleStart, titleEnd).replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
      : '';
    const notFound = response.status === 404 || /page not found|realm not found|package not found/i.test(title);
    return {
      url,
      status: response.status,
      title: title.slice(0, 180),
      rendered: response.ok && !notFound && Boolean(title),
      notFound
    };
  } catch (error) {
    return {
      url,
      status: null,
      title: '',
      rendered: false,
      notFound: false,
      error: error.name === 'AbortError' ? 'Gno web fallback timed out.' : error.message
    };
  } finally {
    clearTimeout(timer);
  }
}

async function gnowebFallbackResponse(config, networkKey, packagePath, transactionHash, smokeExpression, endpointResults) {
  const fallback = await checkGnowebFallback(config, packagePath);
  const fallbackDetail = fallback.rendered
    ? 'The network web interface rendered this package page: ' + fallback.title + '. This is an advisory fallback, not direct RPC or multi-node verification.'
    : fallback.notFound
      ? 'The network web interface returned a not-found page for this package path.'
      : 'The network web interface could not confirm this package page. ' + (fallback.error || 'HTTP status: ' + (fallback.status ?? 'unavailable') + '.');
  const checks = [
    check('warn', 'RPC endpoint reachability', '0 of ' + config.rpc.length + ' configured endpoint(s) returned chain status. ' + endpointResults.map(x => x.error || 'unknown RPC error').join('; ')),
    check('warn', 'Node synchronization', 'Sync state is unavailable because direct RPC queries were unavailable.'),
    ...(transactionHash ? [check('warn', 'Deployment transaction', 'The transaction could not be checked because direct RPC endpoints are unavailable.')] : []),
    check(fallback.rendered ? 'pass' : fallback.notFound ? 'fail' : 'warn', 'Gno web fallback', fallbackDetail),
    check('warn', 'Package activation state', 'Package metadata and callable query visibility could not be checked directly. A rendered gnoweb page does not establish the status of a newer pending submission.'),
    ...(smokeExpression ? [check('warn', 'Read-only function smoke test', 'Not run: vm/qeval requires direct RPC access, which was unavailable. The gnoweb fallback cannot verify exported function behavior.')] : []),
    check('warn', 'Independent RPC agreement', 'No direct RPC endpoints responded, so cross-node agreement cannot be established.')
  ];
  const passedChecks = checks.filter(x => x.status === 'pass').length;
  const applicableChecks = checks.filter(x => !['na', 'pending'].includes(x.status)).length;
  const note = 'Fallback mode: the Gno web interface was checked because direct RPC queries were unavailable from the browser or app edge. A rendered package page is an advisory availability signal only; it does not prove latest-submission activation, transaction success, node synchronization, or independent RPC agreement. The GitHub Actions gate performs direct RPC checks from the CI runner.';
  return Response.json({
    packagePath, network: networkKey, networkLabel: config.label,
    height: null, checkedAt: new Date().toISOString(),
    overall: fallback.rendered ? 'partial' : 'blocked',
    passedChecks, applicableChecks, checks, note,
    explorerUrl: fallback.url,
    transactionHash: transactionHash || null,
    smokeExpression: smokeExpression || null,
    fallbackMode: true,
    endpoints: endpointResults.map(x => ({
      rpc: x.rpc, height: null, catchingUp: null,
      packageStatus: 'unknown', packageReason: null,
      packageVisible: null, packageReady: false, transactionFound: null,
      error: x.error || 'No chain status returned.'
    }))
  }, { headers: { 'cache-control': 'no-store' } });
}

export async function onRequestPost({ request }) {
  try {
    const contentLength = Number(request.headers.get('content-length') || 0);
    if (contentLength > 4096) return Response.json({ error: 'Request body is too large.' }, { status: 413 });
    let body;
    try { body = await request.json(); } catch { return Response.json({ error: 'Send a valid JSON request body.' }, { status: 400 }); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return Response.json({ error: 'Request body must be a JSON object.' }, { status: 400 });
    const rawPackagePath = String(body.packagePath || '').trim();
    if (rawPackagePath.length > 220) return Response.json({ error: 'Package path is too long.' }, { status: 400 });
    const packagePath = rawPackagePath.replace(/\/+$/, '');
    const networkKey = body.network === 'onyx' ? 'onyx' : body.network === 'mainnet' ? 'mainnet' : null;
    const rawTransactionHash = typeof body.transactionHash === 'string' ? body.transactionHash.trim() : body.transactionHash ? String(body.transactionHash) : '';
    if (rawTransactionHash.length > 100) return Response.json({ error: 'Transaction hash is too long.' }, { status: 400 });
    const transactionHash = rawTransactionHash ? normalizeTxHash(rawTransactionHash) : null;
    if (!networkKey) return Response.json({ error: 'Choose a supported network.' }, { status: 400 });
    if (body.transactionHash && !transactionHash) return Response.json({ error: 'Transaction hash must be a 32-byte Base64 or 64-character hexadecimal hash.' }, { status: 400 });
        try { validatePackagePath(packagePath); } catch (error) { return Response.json({ error: error.message }, { status: 400 }); }
    const config = NETWORKS[networkKey];
    if (body.fallbackOnly === true) {
      return gnowebFallbackResponse(config, networkKey, packagePath, transactionHash, String(body.smokeExpression || '').trim(), config.rpc.map(rpc => ({ rpc, error: 'Direct RPC was unavailable from the browser.' })));
    }
    const endpointResults = await Promise.all(config.rpc.map(async (rpc) => {
      try {
        const chain = await status(rpc);
        const metaQuery = await query(rpc, 'qpkgmeta_json', packagePath);
        const packageMeta = parsePackageMeta(metaQuery.decoded);
        const metaStatus = ['live', 'inert', 'absent'].includes(String(packageMeta?.status || '').toLowerCase())
          ? String(packageMeta.status).toLowerCase() : null;
        const pkg = await query(rpc, 'qfuncs', packagePath);
        const packageStatus = metaStatus === 'live'
          ? packageMeta?.pending ? (pkg.ok ? 'live-pending' : 'live-pending-unqueryable') : (pkg.ok ? 'live' : 'live-unqueryable')
          : metaStatus || (pkg.ok ? 'live' : /package not found/i.test(pkg.log) ? 'absent' : 'unknown');
        const packageVisible = ['live', 'live-pending'].includes(packageStatus) && pkg.ok;
        const packageReady = packageStatus === 'live' && pkg.ok;
        const tx = transactionHash ? await txStatus(rpc, transactionHash).catch(error => ({ found: false, error: error.message })) : null;
        let render = null;
        if (packagePath.includes('/r/') && packageReady) render = await query(rpc, 'qrender', packagePath + ':');
        return { rpc, chain, metaQuery, packageMeta, packageStatus, packageVisible, packageReady, pkg, tx, render, error: null };
      } catch (error) {
        return { rpc, chain: null, metaQuery: null, packageMeta: null, packageStatus: 'unknown', packageVisible: false, packageReady: false, pkg: null, tx: null, render: null, error: error.name === 'AbortError' ? 'RPC timed out' : error.message };
      }
    }));

    const usable = endpointResults.filter(x => x.chain);
    if (!usable.length) return gnowebFallbackResponse(config, networkKey, packagePath, transactionHash, String(body.smokeExpression || '').trim(), endpointResults);

    const primary = usable[0];
    const visibleCount = usable.filter(x => x.packageVisible).length;
    const readyCount = usable.filter(x => x.packageReady).length;
    const pkgVisible = visibleCount > 0;
    const allEndpointsVisible = visibleCount === usable.length;
    const allEndpointsReady = readyCount === usable.length;
    const renderable = packagePath.includes('/r/') && usable.some(x => x.packageReady && x.render?.ok);
    const heights = usable.map(x => Number(x.chain.height || 0));
    const minHeight = Math.min(...heights);
    const maxHeight = Math.max(...heights);
    const heightSpread = maxHeight - minHeight;
    const height = maxHeight.toLocaleString('en-US');
    const allSynced = usable.every(x => x.chain.catchingUp === false);
    const pkgAgreement = usable.every(x => x.packageStatus === usable[0].packageStatus);
    const rpcAgreement = usable.length > 1 && pkgAgreement && heightSpread <= 10;
    const pkgError = primary.packageMeta?.reason || primary.pkg?.log || primary.pkg?.error?.message || 'The package was not resolved by vm/qpkgmeta_json or vm/qfuncs. It may be pending activation, or this RPC may be behind.';
    const concisePkgError = String(pkgError).slice(0, 220);
    const endpointCount = config.rpc.length;
    const allConfiguredResponded = usable.length === endpointCount;
    const foundTransactions = usable.filter(x => x.tx?.found);
    const txFoundSuccess = foundTransactions.length > 0 && foundTransactions.every(x => x.tx.code === 0);
    const txFoundAny = foundTransactions.length > 0;
    const txFoundFailure = foundTransactions.some(x => x.tx.code !== 0);
    const inertReason = usable.find(x => ['inert', 'live-pending'].includes(x.packageStatus) && x.packageMeta?.reason)?.packageMeta?.reason;
    const packageDetail = allEndpointsReady
      ? 'vm/qpkgmeta_json reports live and vm/qfuncs resolves the package on every responding RPC endpoint.'
      : usable.every(x => x.packageStatus === 'live-pending')
        ? 'The existing package remains queryable, but the chain reports a newer submission is pending and is not active yet.' + (inertReason ? ' Reason: ' + String(inertReason).slice(0, 180) : '')
      : usable.every(x => x.packageStatus === 'inert')
        ? 'The chain reports this package as inert (submitted but not enabled).' + (inertReason ? ' Reason: ' + String(inertReason).slice(0, 180) : '')
        : usable.every(x => x.packageStatus === 'absent')
          ? 'The chain reports this package as absent. No submission is recorded at this path.'
          : usable.every(x => x.packageStatus === 'live-unqueryable')
            ? 'Package metadata reports live, but vm/qfuncs could not resolve it on the responding RPC endpoints.'
            : pkgVisible ? visibleCount + ' of ' + usable.length + ' responding RPC endpoints report the package as live.'
            : concisePkgError;
    const consistencyDetail = usable.length === 1
      ? 'Only one RPC endpoint is configured for this network; independent cross-node agreement cannot be established.'
      : !pkgAgreement
        ? 'Configured RPC endpoints disagree about package visibility. This can indicate propagation lag or node inconsistency.'
        : heightSpread > 10
          ? 'RPC nodes differ by ' + heightSpread + ' blocks, exceeding the 10-block tolerance.'
          : 'Configured RPC endpoints agree on package visibility and are within ' + heightSpread + ' blocks of one another.';

    const checks = [
      check(allConfiguredResponded ? 'pass' : 'warn', 'RPC endpoint reachability', usable.length + ' of ' + endpointCount + ' configured endpoint(s) responded. Latest observed height: ' + height + '.'),
      check(allSynced ? 'pass' : 'warn', 'Node synchronization', allSynced ? 'Every responding node reports that it is not catching up.' : 'At least one responding node may still be catching up or did not expose sync status.'),
      ...(transactionHash ? [check(txFoundSuccess ? 'pass' : txFoundAny ? 'fail' : 'warn', 'Deployment transaction', txFoundSuccess ? 'Included successfully at height ' + foundTransactions[0].tx.height + '.' : txFoundFailure ? (foundTransactions.find(x => x.tx.code !== 0).tx.log || 'At least one RPC reports a non-zero execution code.') : 'This RPC did not find the hash. It may be pending, rejected, or not indexed here; absence is not proof of failure.')] : []),
      check(allEndpointsReady ? 'pass' : pkgVisible ? 'warn' : 'fail', 'Package activation state', packageDetail),
      check(!packagePath.includes('/r/') ? 'na' : !pkgVisible || !usable.some(x => x.packageReady) ? 'pending' : renderable ? 'pass' : 'warn', 'Read-only realm smoke test', !packagePath.includes('/r/') ? 'Not applicable: this is a pure package path, not a realm.' : !pkgVisible ? 'Not run because no responding endpoint can resolve the package yet.' : !usable.some(x => x.packageReady) ? 'Not run: a newer submission is pending; Render() would only test the previous live version.' : renderable ? 'vm/qrender completed without submitting a transaction.' : 'Render() is optional in Gno. The realm may still be ready; add a custom read-only function check if your realm does not implement Render().'),
      check(endpointCount === 1 ? 'na' : usable.length < 2 ? 'warn' : rpcAgreement ? 'pass' : 'warn', 'Independent RPC agreement', consistencyDetail)
    ];

    const overall = !pkgVisible ? 'blocked' : allConfiguredResponded && allEndpointsReady && allSynced && (endpointCount === 1 || rpcAgreement) && (!transactionHash || txFoundSuccess) ? 'ready' : 'partial';
    const passedChecks = checks.filter(x => x.status === 'pass').length;
    const applicableChecks = checks.filter(x => !['na', 'pending'].includes(x.status)).length;
    const note = 'Read-only diagnostics only. “Ready” means the latest package submission is live (not parked), queryable on every configured responding endpoint, those nodes report synchronized status, and any supplied deployment transaction is confirmed successful. A transaction missing from an RPC response may be pending, rejected, or not indexed; absence is not proof of failure. Gno realms are not required to implement Render(). This tool does not submit transactions or inspect private wallet state.';
    return Response.json({
      packagePath, network: networkKey, networkLabel: config.label, height, checkedAt: new Date().toISOString(),
      overall, passedChecks, applicableChecks, checks, note,
      explorerUrl: config.explorer + '/' + packagePath.replace('gno.land/', ''),
      transactionHash: transactionHash || null,
      endpoints: endpointResults.map(x => ({
        rpc: x.rpc, height: x.chain?.height || null, catchingUp: x.chain?.catchingUp ?? null,
        packageStatus: x.packageStatus, packageReason: x.packageMeta?.reason || null,
        packageVisible: x.packageVisible ?? null, packageReady: x.packageReady ?? null, transactionFound: x.tx?.found ?? null, error: x.error
      }))
    }, { headers: { 'cache-control': 'no-store' } });
  } catch (error) {
    return Response.json({ error: error.message || 'Unexpected diagnostic error.' }, { status: 500 });
  }
}
