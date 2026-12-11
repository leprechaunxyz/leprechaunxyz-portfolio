# Hackathon demo runbook (90 seconds)

## Before recording

- Open the production app: https://gno-deploy-gate.pages.dev
- Keep the network selector on **Onyx Testnet**.
- Use the known-good realm: `gno.land/r/gnoland/wugnot`.
- Open the GitHub Actions workflow: https://github.com/leprechaunxyz/leprechaunxyz-portfolio/actions/workflows/gno-deploy-gate-ci.yml
- A successful live Onyx integration run was recorded at https://github.com/leprechaunxyz/leprechaunxyz-portfolio/actions/runs/48814521438. Public RPC availability can fluctuate; manually dispatch the smoke workflow on the release branch before recording if possible.
- Never present a fallback or cached result as a direct RPC success.

## Walkthrough

**0:00–0:15 — The problem**

“On Gno, a successful package submission doesn't automatically mean the latest version is active and callable. A package can be parked for approval, RPC nodes can disagree, and a transaction receipt alone doesn't tell a developer whether the realm is ready to share.”

**0:15–0:35 — Browser checker and honest fallback**

“Gno Deploy Gate first tries the configured RPC endpoints directly from the visitor's browser. If that network cannot reach them, the app falls back through its Pages Function to the network's gnoweb page. In the Cloudflare test environment, that fallback returns a partial result, not a green ready state. A rendered page is useful evidence of availability, but it cannot prove pending-submission state, transaction success, node sync, or independent RPC agreement.”

Enter `gno.land/r/gnoland/wugnot` on Onyx and run the check. If direct browser RPC succeeds, show the endpoint results. If it does not, show the RPC timeout rows, the gnoweb fallback pass, and the explicit limitation note.

**0:35–1:05 — Direct-RPC CI gate**

“The GitHub Action runs from the CI runner, where direct RPC access is available. It queries `vm/qpkgmeta_json`, confirms `vm/qfuncs` queryability, checks node sync and agreement, and optionally checks a supplied transaction and `vm/qrender`. It polls and blocks the job until the latest submission is ready.”

Show the workflow file and the successful live Onyx run linked above. The job asserted `ready=true` and `package-status=live`.

**1:05–1:30 — Why Gno / roadmap**

“This is built around Gno's package lifecycle and native VM query surface, not another transaction explorer. Next we want a reliable RPC path from the browser edge, more independently operated RPC providers, and realm-specific read-only smoke checks.”

## Claims to keep precise

- The GitHub Action has a successful live Onyx run against both configured RPC endpoints. Public network availability is intermittent; do not imply every run succeeds.
- The browser checker currently uses an advisory gnoweb fallback when the Cloudflare edge cannot reach raw RPC. It never reports ready in fallback mode.
- Mainnet is supported by the app, but the live CI smoke target is Onyx.
- Mainnet currently has one configured RPC endpoint, so it cannot provide multi-provider agreement.
- A successful `Render()` call is a smoke test, not a full functional or security audit.
- Do not claim the tool deploys packages, submits transactions, guarantees consensus, or replaces a full application test suite.
