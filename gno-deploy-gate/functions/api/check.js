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
    const response = await fetch(url, { signal: controller.signal, headers: { accept: 'application/json' } });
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

function check(status, title, detail) { return { status, title, detail }; }

export async function onRequestPost({ request }) {
  try {
    const body = await request.json();
    const packagePath = String(body.packagePath || '').trim().replace(/\/+$/, '');
    const networkKey = body.network === 'onyx' ? 'onyx' : body.network === 'mainnet' ? 'mainnet' : null;
    const transactionHash = body.transactionHash ? normalizeTxHash(body.transactionHash) : null;
    if (!networkKey) return Response.json({ error: 'Choose a supported network.' }, { status: 400 });
    if (body.transactionHash && !transactionHash) return Response.json({ error: 'Transaction hash must be a 32-byte Base64 or 64-character hexadecimal hash.' }, { status: 400 });
    if (!/^gno\.land\/(r|p)\/[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)+$/.test(packagePath)) {
      return Response.json({ error: 'Enter a valid gno.land/r/... or gno.land/p/... package path.' }, { status: 400 });
    }

    const config = NETWORKS[networkKey];
    const endpointResults = await Promise.all(config.rpc.map(async (rpc) => {
      try {
        const chain = await status(rpc);
        const pkg = await query(rpc, 'qfuncs', packagePath);
        const tx = transactionHash ? await txStatus(rpc, transactionHash).catch(error => ({ found: false, error: error.message })) : null;
        let render = null;
        if (packagePath.includes('/r/')) render = await query(rpc, 'qrender', packagePath + ':');
        return { rpc, chain, pkg, tx, render, error: null };
      } catch (error) {
        return { rpc, chain: null, pkg: null, tx: null, render: null, error: error.name === 'AbortError' ? 'RPC timed out' : error.message };
      }
    }));

    const usable = endpointResults.filter(x => x.chain);
    if (!usable.length) return Response.json({ error: 'Could not reach the selected Gno RPC endpoint. Try again or switch network.' }, { status: 502 });

    const primary = endpointResults[0];
    const pkgVisible = usable.some(x => x.pkg?.ok);
    const renderable = packagePath.includes('/p/') || usable.some(x => x.render?.ok);
    const heights = usable.map(x => Number(x.chain.height || 0));
    const height = Math.max(...heights).toLocaleString('en-US');
    const allSynced = usable.every(x => x.chain.catchingUp === false);
    const pkgError = primary.pkg?.log || primary.pkg?.error?.message || 'The package was not resolved by vm/qfuncs. It may be pending activation, or this RPC may be behind.';
    const concisePkgError = (pkgError.match(/package not found: .+/i) || [pkgError.split(String.fromCharCode(10))[0]])[0].slice(0, 220);
    const consistency = usable.length > 1
      ? (usable.every(x => x.pkg?.ok === usable[0].pkg?.ok) ? 'Configured RPC endpoints agree on package visibility.' : 'Configured RPC endpoints disagree. This can indicate node or query propagation lag; wait and check again.')
      : 'One public RPC endpoint was checked for this network.';

    const checks = [
      check('pass', 'RPC endpoint reachable', usable.length + ' of ' + config.rpc.length + ' configured endpoint(s) responded. Latest observed height: ' + height + '.'),
      check(allSynced ? 'pass' : 'warn', 'Node synchronization', allSynced ? 'The responding node reports that it is not catching up.' : 'The node may still be catching up or did not expose sync status.'),
      ...(transactionHash ? [check(usable.some(x => x.tx?.found && x.tx.code === 0) ? 'pass' : usable.some(x => x.tx?.found) ? 'fail' : 'warn', 'Deployment transaction', usable.some(x => x.tx?.found && x.tx.code === 0) ? 'Included successfully at height ' + usable.find(x => x.tx?.found && x.tx.code === 0).tx.height + '.' : usable.some(x => x.tx?.found) ? (usable.find(x => x.tx?.found).tx.log || 'Transaction was included but returned a non-zero execution code.') : 'This RPC did not find the hash. It may be pending, rejected, or not indexed here; absence is not proof of failure.')] : []),
      check(pkgVisible ? 'pass' : 'fail', 'Package visible to application queries', pkgVisible ? 'vm/qfuncs resolved the package on at least one responding endpoint.' : concisePkgError),
      check(!pkgVisible ? 'pending' : packagePath.includes('/p/') || renderable ? 'pass' : 'warn', packagePath.includes('/r/') ? 'Realm read-only execution' : 'Pure package query', packagePath.includes('/r/') ? (!pkgVisible ? 'Not run: the package is not yet visible to vm/qfuncs.' : renderable ? 'vm/qrender completed without submitting a transaction.' : 'Render() is optional in Gno. The package can still be ready; add a custom read-only function check if your realm does not implement Render().') : 'Pure packages do not expose a realm Render method; package visibility is checked through vm/qfuncs.'),
      check(usable.length > 1 && endpointResults.some(x => x.error) ? 'warn' : 'pass', 'RPC consistency', consistency)
    ];

    const passed = checks.filter(x => x.status === 'pass').length;
    const score = Math.round((passed / checks.length) * 100);
    const overall = pkgVisible && allSynced ? 'ready' : pkgVisible ? 'partial' : 'blocked';
    const note = 'Read-only diagnostics only. Gno realms are not required to implement Render(). A transaction missing from an RPC response may be pending, rejected, or not indexed; a missing package response is not proof that addpkg failed. This tool does not submit transactions or inspect private wallet state.';
    return Response.json({
      packagePath, network: networkKey, networkLabel: config.label, height, checkedAt: new Date().toISOString(),
      overall, score, checks, note, explorerUrl: config.explorer + '/' + packagePath.replace('gno.land/', ''),
      transactionHash: transactionHash || null,
      endpoints: endpointResults.map(x => ({ rpc: x.rpc, height: x.chain?.height || null, error: x.error }))
    }, { headers: { 'cache-control': 'no-store' } });
  } catch (error) {
    return Response.json({ error: error.message || 'Unexpected diagnostic error.' }, { status: 500 });
  }
}
