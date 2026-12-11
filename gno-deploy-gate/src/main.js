import './style.css';
import { checkRpcReadiness } from './rpc-check.js';

const $ = (s) => document.querySelector(s);
const form = $('#check-form');
const input = $('#package-path');
const network = $('#network');
const button = $('#run-check');
const output = $('#results');
const demo = $('#demo-path');
const timestamp = $('#updated-at');
const copyAction = $('#copy-action');
const actionSnippet = [
  '- name: Verify Gno deployment',
  '  uses: leprechaunxyz/leprechaunxyz-portfolio/gno-deploy-gate@gno-deploy-gate-live',
  '  with:',
  '    package-path: ${{ vars.GNO_PACKAGE_PATH }}',
  '    network: onyx',
  '    timeout-seconds: 180'
].join('\n');

copyAction?.addEventListener('click', async () => {
  await navigator.clipboard.writeText(actionSnippet);
  copyAction.textContent = 'COPIED';
});

const stateLabels = {
  pass: ['PASS', 'ok'],
  fail: ['FAIL', 'bad'],
  warn: ['CHECK', 'warn'],
  pending: ['WAIT', 'muted'],
  na: ['N/A', 'muted']
};

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function render(data) {
  const overall = data.overall;
  const title = overall === 'ready' ? 'Deployment is ready to share' : overall === 'partial' ? 'Readiness is not yet confirmed' : 'Package is not yet queryable';
  const sub = overall === 'ready'
    ? 'The latest package submission is active and queryable across every configured responding RPC endpoint, and those nodes report synchronized status.'
    : overall === 'partial'
      ? 'The package may be visible, but one or more readiness checks are degraded. Review the node-by-node results before sharing.'
      : 'No responding RPC endpoint could confirm that the latest package submission is active and queryable. This is not proof that the deployment transaction failed.';
  output.innerHTML = `
    <section class="result-head ${overall}">
      <div><span class="eyebrow">READINESS RESULT</span><h2>${title}</h2><p>${escapeHtml(sub)}</p></div>
      <div class="score-ring ${overall}"><strong>${data.passedChecks}/${data.applicableChecks}</strong><span>CHECKS PASS</span></div>
    </section>
    <div class="result-meta"><span><i class="dot live"></i>${escapeHtml(data.networkLabel)}</span><span>RPC height <b>${escapeHtml(data.height || '—')}</b></span><span>Checked <b>${new Date(data.checkedAt).toLocaleTimeString()}</b></span></div>
    <div class="checks">${data.checks.map((check, i) => {
      const [label, cls] = stateLabels[check.status] || stateLabels.pending;
      return `<article class="check-row"><div class="check-index">0${i+1}</div><div class="check-copy"><h3>${escapeHtml(check.title)}</h3><p>${escapeHtml(check.detail)}</p></div><span class="pill ${cls}">${label}</span></article>`;
    }).join('')}</div>
    <div class="endpoint-list"><div class="endpoint-heading"><span>RPC NODE DETAIL</span><span>${data.endpoints.length} CONFIGURED</span></div>${data.endpoints.map((node, i) => `<div class="endpoint-row"><div><b>0${i+1} · ${escapeHtml(new URL(node.rpc).hostname)}</b><small>${node.error ? escapeHtml(node.error) : 'HEIGHT ' + escapeHtml(node.height || '—') + ' · ' + (node.catchingUp === false ? 'SYNCED' : node.catchingUp === true ? 'CATCHING UP' : 'SYNC UNKNOWN')}</small></div><span class="pill ${node.error || node.packageStatus === 'absent' ? 'bad' : node.packageStatus === 'live' ? 'ok' : 'warn'}">${node.error ? 'OFFLINE' : String(node.packageStatus || 'unknown').toUpperCase()}</span></div>`).join('')}</div>
    <div class="diagnostic-note"><span class="note-mark">i</span><p>${escapeHtml(data.note || 'All checks are read-only. No wallet connection or transaction signing is required.')}</p></div>
    <div class="raw-links"><a href="${escapeHtml(data.explorerUrl)}" target="_blank" rel="noreferrer">Open package in gnoweb ↗</a><button id="copy-report" class="text-button">Copy diagnostic JSON</button></div>
  `;
  $('#copy-report').addEventListener('click', async () => {
    await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
    $('#copy-report').textContent = 'Copied';
  });
  timestamp.textContent = new Date(data.checkedAt).toLocaleString();
}

function showError(message) {
  output.innerHTML = `<div class="empty-state error-state"><span class="eyebrow">CHECK COULD NOT COMPLETE</span><h2>RPC diagnostic interrupted</h2><p>${escapeHtml(message)}</p><p class="muted">Try again in a moment, or switch network. No transaction was sent.</p></div>`;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const rawPkg = input.value.trim();
  if (!rawPkg) return;
  const pkg = rawPkg.startsWith('gno.land/') ? rawPkg : 'gno.land/' + rawPkg.split('/').filter(Boolean).join('/');
  button.disabled = true;
  button.innerHTML = '<span class="spinner"></span> Checking network…';
  output.innerHTML = '<div class="loading-state"><div class="loader"></div><p>Querying Gno RPC directly from your browser. Checking package activation and callable visibility.</p></div>';
  try {
    const request = {
      packagePath: pkg,
      network: network.value,
      transactionHash: $('#tx-hash').value.trim()
    };
    const direct = await checkRpcReadiness({ ...request, timeoutMs: 7000 });
    if (direct.available) {
      render(direct.data);
    } else {
      output.innerHTML = '<div class="loading-state"><div class="loader"></div><p>Direct RPC is unreachable from this browser network. Checking the network web interface for an advisory fallback.</p></div>';
      const response = await fetch('/api/check', {
        method: 'POST',
        headers: {'content-type':'application/json'},
        body: JSON.stringify({ ...request, fallbackOnly: true })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'The diagnostic request failed.');
      render(data);
    }
  } catch (error) {
    showError(error.message || 'Network request failed.');
  } finally {
    button.disabled = false;
    button.textContent = 'Run readiness check';
  }
});

demo.addEventListener('click', () => {
  input.value = 'gno.land/r/gnoland/wugnot';
  network.value = 'onyx';
  form.requestSubmit();
});

output.innerHTML = '<div class="empty-state"><div class="empty-icon">⌁</div><span class="eyebrow">AWAITING PACKAGE PATH</span><h2>Know before you share.</h2><p>Enter a deployed Gno package path to verify what the network can actually see — not just what a transaction explorer says was submitted.</p><div class="empty-steps"><span>01 · Chain health</span><span>02 · Package visibility</span><span>03 · Read-only execution</span></div></div>';
