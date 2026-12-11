# Judge quickstart — Deploy Gate

## 30-second overview

**Deploy Gate is a read-only deployment-readiness gate for Gno.land.** It checks whether a submitted package is actually active and callable, rather than treating a successful submission transaction as proof that a release is ready.

It can be used interactively in a browser or automatically in GitHub Actions.

- **Live app:** https://gno-deploy-gate.pages.dev
- **Source:** https://github.com/leprechaunxyz/leprechaunxyz-portfolio/tree/gno-deploy-gate-live/gno-deploy-gate
- **CI workflow:** https://github.com/leprechaunxyz/leprechaunxyz-portfolio/actions/workflows/gno-deploy-gate-ci.yml
- **Successful Onyx live smoke:** https://github.com/leprechaunxyz/leprechaunxyz-portfolio/actions/runs/48814521438

## The problem

A successful `addpkg` submission does not necessarily mean the latest package version is active. Gno exposes package lifecycle states such as `live`, `inert`, and `absent`; a package can be submitted but remain inert or have a newer redeployment pending. Developers need to distinguish “transaction submitted” from “package ready to use.”

The official developer guidance describes checking package metadata, waiting/retrying when activation is delayed, and seeking help if the state remains unresolved. This establishes a real workflow gap, but does **not** quantify how often developers encounter it or prove market demand.

## What the product does

1. Accepts a package/realm path and selected network.
2. Queries Gno RPC for node status and package metadata (`vm/qpkgmeta_json`).
3. Checks callable function visibility (`vm/qfuncs`).
4. Optionally checks a supplied deployment transaction.
5. Optionally runs a read-only realm render smoke test (`vm/qrender`).
6. Compares configured RPC endpoints and synchronization state.
7. Returns a structured verdict: **Ready**, **Not confirmed**, or **Not ready**.
8. Exposes the same readiness policy as a polling GitHub Action.

The checker is read-only: no wallet, private key, signing, or transaction submission.

## 90-second demo

1. Open the live app and choose **Onyx Testnet**.
2. Click **Use example package** (or enter `gno.land/r/gnoland/wugnot`).
3. Run the check and show the readiness verdict before expanding diagnostics.
4. Expand technical diagnostics to show the individual checks and endpoint evidence.
5. Use **Download report** to export the complete JSON evidence for a release record or bug report.
6. Open the CI workflow and show the successful Onyx live smoke run.

For a stronger functional demo, enter an optional read-only function expression such as `gno.land/r/gnoland/wugnot.Health()`. Deploy Gate runs it through `vm/qeval` on every configured RPC. The function must be exported and accept only zero-argument exported functions (strings, numbers, booleans).

If the browser cannot reach direct RPC, the UI may return an advisory gnoweb fallback. That result is explicitly **Partial**, never **Ready**. Do not present fallback visibility as direct RPC verification.

## Why this is Gno-native

The readiness policy is based on Gno's package lifecycle and VM query surface, not merely transaction indexing or explorer page availability. The core checks use `vm/qpkgmeta_json`, `vm/qfuncs`, optional `vm/qrender`, node `/status`, and optional `/tx`.

The repository also includes a Gno-native reference realm in [`realm/`](../realm/README.md), exposing `Health()`, `Version()`, and `Render(path)`. CI formats, lints, and tests that realm. Before submission, the team must publish it under its own Onyx address namespace and run a live functional check; source code alone is not presented as a deployed component.

## Competitive boundary

Gno explorers, gnoweb, Playground, `gnokey`, RPC endpoints, and custom CI scripts are adjacent alternatives or underlying primitives. The product does not claim that package metadata queries are novel. Its intended differentiation is a packaged, no-install readiness decision and a reusable CI gate that applies a consistent fail-closed policy across configured endpoints.

## Verified release evidence

- The latest UI redesign is deployed to Cloudflare Pages.
- The latest branch push passed the GitHub Actions test-and-build workflow.
- A prior live Onyx smoke successfully checked `gno.land/r/gnoland/wugnot` against both configured Onyx RPC endpoints.
- Regression tests cover positive, absent, pending/redeployment, and fallback behavior.

Live public RPC availability can fluctuate. The live smoke is therefore manually dispatched instead of being a required check on every push.

## Known limitations (disclose these)

- The Cloudflare Pages edge could not reliably reach raw RPC endpoints during verification. Browser direct RPC is attempted first; when unavailable, the advisory gnoweb fallback cannot prove readiness.
- The GitHub Action is the verified direct-RPC release gate and runs from the GitHub Actions runner.
- Mainnet is configured with one RPC endpoint, so independent multi-provider agreement is not available there.
- A successful `Render()` call is only a smoke test, not a complete application test or security audit.
- Demand frequency and willingness to adopt a dedicated gate have not been quantitatively validated.
- The source is in a dedicated branch and subdirectory of the developer's portfolio repository, not yet a standalone repository.

## Architecture

- Frontend: Vite + vanilla JavaScript.
- API fallback: Cloudflare Pages Function.
- Hosting: Cloudflare Pages.
- CI integration: GitHub composite action.
- Tests: Node's built-in test runner.

See [architecture](architecture.md), [demo runbook](demo-runbook.md), [ecosystem landscape](landscape.md), and [full hackathon brief](hackathon-submission.md).
