import './style.css';
import { checkRpcReadiness } from './rpc-check.js';

const $ = (s) => document.querySelector(s);
const form = $('#check-form');
const input = $('#package-path');
const network = $('#network');
const button = $('#run-check');
const output = $('#results');
const demo = $('#demo-path');
const copyAction = $('#copy-action');

function showTab(name) {
  document.querySelectorAll('[data-page]').forEach((page) => page.classList.toggle('active', page.dataset.page === name));
  document.querySelectorAll('[data-tab]').forEach((button) => {
    const active = button.dataset.tab === name;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.querySelectorAll('[data-tab]').forEach((button) => button.addEventListener('click', () => showTab(button.dataset.tab)));
document.querySelectorAll('[data-go]').forEach((button) => button.addEventListener('click', () => showTab(button.dataset.go)));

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
  warn: ['REVIEW', 'warn'],
  pending: ['WAIT', 'muted'],
  na: ['N/A', 'muted']
};

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function verdict(overall) {
  if (overall === 'ready') return { label: 'READY TO SHARE', title: 'Your package is ready.', description: 'The checks confirm that the package is live and queryable across the configured responding RPC endpoints.', symbol: '✓' };
  if (overall === 'partial') return { label: 'NOT CONFIRMED', title: 'We could not confirm readiness.', description: 'Some evidence is available, but at least one important check is incomplete or degraded. Review the details before sharing.', symbol: '!' };
  return { label: 'NOT READY', title: 'Your package is not confirmed live.', description: 'The network could not confirm that this package is active and queryable. This does not prove that the submission transaction failed.', symbol: '×' };
}

function render(data) {
  try { localStorage.setItem('deploy-gate:last-result', JSON.stringify(data)); } catch {}
  $('#result-indicator')?.classList.add('has-result');
  $('#mobile-result-indicator')?.classList.add('has-result');
  const result = verdict(data.overall);
  const checks = (data.checks || []).map((check, i) => {
    const [label, cls] = stateLabels[check.status] || stateLabels.pending;
    return `<article class="check-row"><span class="check-index">${String(i+1).padStart(2,'0')}</span><div class="check-copy"><h3>${escapeHtml(check.title)}</h3><p>${escapeHtml(check.detail)}</p></div><span class="pill ${cls}">${label}</span></article>`;
  }).join('');
  const endpoints = (data.endpoints || []).map((node, i) => `<div class="endpoint-row"><div><b>${String(i+1).padStart(2,'0')} · ${escapeHtml(safeHostname(node.rpc))}</b><small>${node.error ? escapeHtml(node.error) : 'HEIGHT ' + escapeHtml(node.height || '—') + ' · ' + (node.catchingUp === false ? 'SYNCED' : node.catchingUp === true ? 'CATCHING UP' : 'SYNC UNKNOWN') + (node.smokeOk === true ? ' · FUNCTION PASS' : node.smokeOk === false ? ' · FUNCTION FAIL' : '') + (node.smokeOutput ? ' · ' + escapeHtml(node.smokeOutput) : '')}</small></div><span class="pill ${node.error || node.packageStatus === 'absent' || node.smokeOk === false ? 'bad' : node.packageStatus === 'live' && (!data.smokeExpression || node.smokeOk === true) ? 'ok' : 'warn'}">${node.error ? 'OFFLINE' : escapeHtml(String(node.packageStatus || 'UNKNOWN').toUpperCase())}</span></div>`).join('');
  output.innerHTML = `
    <div class="result-section-heading"><span class="step-label">02 / RESULT</span><span class="checked-at">CHECKED ${escapeHtml(new Date(data.checkedAt).toLocaleTimeString())}</span></div>
    <section class="verdict-card ${escapeHtml(data.overall)}">
      <div class="verdict-symbol">${result.symbol}</div>
      <div class="verdict-copy"><span class="verdict-label">${result.label}</span><h2>${result.title}</h2><p>${result.description}</p></div>
      <div class="score"><strong>${Number(data.passedChecks) || 0}<small>/${Number(data.applicableChecks) || 0}</small></strong><span>CHECKS PASSED</span></div>
    </section>
    <div class="result-context"><span><i class="dot"></i>${escapeHtml(data.networkLabel)}</span><span>PACKAGE <b>${escapeHtml(data.packagePath || input.value.trim())}</b></span>${data.smokeExpression ? `<span>FUNCTION <b>${escapeHtml(data.smokeExpression)}</b></span>` : ''}<span>BLOCK <b>${escapeHtml(data.height || '—')}</b></span></div>
    <section class="next-step"><strong>What should I do?</strong><p>${data.overall === 'ready' ? 'You can proceed to test your app against this realm. Keep the diagnostic report with your release notes.' : data.overall === 'partial' ? 'Do not treat this as a successful deployment yet. Retry shortly, then inspect which check could not be verified.' : 'Wait and retry. If it remains blocked, inspect the package approval status and confirm that you selected the network you deployed to.'}</p></section>
    <details class="diagnostics">
      <summary><span>View technical diagnostics</span><span class="details-count">${(data.checks || []).length} checks · ${(data.endpoints || []).length} RPC endpoints</span></summary>
      <div class="checks">${checks || '<p class="no-data">No individual checks were returned.</p>'}</div>
      <div class="endpoint-list"><div class="endpoint-heading"><span>RPC NODE DETAIL</span><span>${(data.endpoints || []).length} CONFIGURED</span></div>${endpoints || '<p class="no-data">No endpoint details returned.</p>'}</div>
      <div class="diagnostic-note"><span>i</span><p>${escapeHtml(data.note || 'All checks are read-only. No wallet connection or transaction signing is required.')}</p></div>
      <div class="raw-links"><a href="${escapeHtml(data.explorerUrl || '#')}" target="_blank" rel="noreferrer">Open package in gnoweb ↗</a><button id="copy-report" class="text-button">Copy diagnostic JSON</button><button id="download-report" class="text-button">Download report</button></div>
    </details>`;
  $('#copy-report')?.addEventListener('click', async () => {
    await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
    $('#copy-report').textContent = 'COPIED';
  });
  $('#download-report')?.addEventListener('click', () => {
    const report = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(report);
    const link = document.createElement('a');
    const safePackage = String(data.packagePath || 'gno-package').replace(/[^a-z0-9._-]+/gi, '-');
    link.href = url;
    link.download = `deploy-gate-${safePackage}-${data.network || 'network'}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  });
}

function safeHostname(value) {
  try { return new URL(value).hostname; } catch { return 'RPC endpoint'; }
}

function showError(message) {
  output.innerHTML = `<div class="error-card"><span class="verdict-label">CHECK INTERRUPTED</span><h2>The check couldn't finish.</h2><p>${escapeHtml(message)}</p><p>Try again in a moment. No transaction was sent.</p></div>`;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const rawPkg = input.value.trim();
  if (!rawPkg) return;
  const pkg = rawPkg.startsWith('gno.land/') ? rawPkg : 'gno.land/' + rawPkg.split('/').filter(Boolean).join('/');
  button.disabled = true;
  showTab('results');
  button.innerHTML = '<span class="spinner"></span> Checking…';
  output.innerHTML = '<div class="loading-card"><div class="loader"></div><div><strong>Checking package readiness</strong><p>Contacting Gno and verifying package visibility. Your result will appear here.</p></div></div>';
  output.scrollIntoView({ behavior: 'smooth', block: 'start' });
  try {
    const request = { packagePath: pkg, network: network.value, transactionHash: $('#tx-hash').value.trim(), smokeExpression: $('#smoke-expression').value.trim() };
    const direct = await checkRpcReadiness({ ...request, timeoutMs: 7000 });
    if (direct.available) {
      render(direct.data);
    } else {
      output.innerHTML = '<div class="loading-card"><div class="loader"></div><div><strong>Checking the web fallback</strong><p>Direct RPC did not respond from this browser. Looking for advisory package visibility evidence.</p></div></div>';
      const response = await fetch('/api/check', { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify({ ...request, fallbackOnly: true }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'The diagnostic request failed.');
      render(data);
    }
    output.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) {
    showError(error.message || 'Network request failed.');
    output.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } finally {
    button.disabled = false;
    button.textContent = 'Check readiness →';
  }
});

demo.addEventListener('click', () => {
  input.value = 'gno.land/r/gnoland/wugnot';
  network.value = 'onyx';
  form.requestSubmit();
});


try {
  const saved = localStorage.getItem('deploy-gate:last-result');
  if (saved) render(JSON.parse(saved));
} catch {
  localStorage.removeItem('deploy-gate:last-result');
}
