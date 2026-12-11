# Hackathon demo runbook (90 seconds)

## Before recording

- Open the production app: https://gno-deploy-gate.pages.dev
- Confirm the network selector is **Onyx Testnet**.
- Use the known-good realm: `gno.land/r/gnoland/wugnot`.
- Keep the GitHub Actions live-smoke run open in another tab: https://github.com/leprechaunxyz/leprechaunxyz-portfolio/actions/workflows/gno-deploy-gate-ci.yml
- Do not present a simulated or cached result as a live network response.

## Walkthrough

**0:00–0:15 — The problem**

“On Gno, a successful package submission doesn't automatically mean the latest version is active and callable. A package can be parked for approval, RPC nodes can disagree, and a transaction receipt alone doesn't tell a developer whether the realm is ready to share.”

**0:15–0:35 — Live readiness check**

“Gno Deploy Gate checks the chain's package lifecycle metadata, verifies that the package resolves through the query interface, checks node sync and RPC agreement, and can inspect a supplied transaction hash. It is read-only: no wallet connection, signing key, or transaction submission.”

Enter `gno.land/r/gnoland/wugnot` on Onyx and run the check. Show the endpoint-by-endpoint status and the diagnostic report.

**0:35–0:55 — Fail-closed behavior**

“Ready is deliberately strict. If the latest submission is inert or pending, if a node is behind, if the package cannot be queried, or if configured RPCs disagree, the tool does not return a green ready state. Render is an optional smoke test because not every realm implements Render().”

If showing the negative control, use `gno.land/r/gnoland/not-a-real-realm-2026` and label it clearly as an expected absent-package test. Do not imply that a failed lookup proves a transaction failed.

**0:55–1:15 — CI integration**

“Teams can make the same check a release gate. The composite GitHub Action polls until the latest package submission is live and queryable across the configured RPC endpoints, then exposes outputs and a job summary. A deployment pipeline can stop before publishing a broken realm.”

Show `action.yml`, the workflow step, and the successful live Onyx integration job.

**1:15–1:30 — Why Gno / next step**

“This is built around Gno's package lifecycle and native VM query surface, not a generic transaction explorer. The first release focuses on dependable post-deploy verification; next we can add independently operated RPC providers and realm-specific read-only smoke checks.”

## Claims to keep precise

- The live GitHub Actions smoke test is verified against both configured Onyx RPC endpoints.
- Mainnet is supported by the app, but the CI live-smoke target is Onyx.
- Mainnet currently has one configured RPC endpoint, so it cannot provide multi-provider agreement.
- A successful `Render()` is a useful optional signal, not proof that every application-specific workflow works.
- Do not claim the tool deploys packages, submits transactions, guarantees consensus, or replaces a full application test suite.
