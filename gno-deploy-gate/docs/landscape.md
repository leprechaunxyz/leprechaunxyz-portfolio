# Ecosystem fit and competitive landscape

Research snapshot: 11 December 2026. This is a focused product-boundary audit, not a claim that no other implementation exists.

## The workflow gap

Gno's official deployment guide describes an explicit `addpkg` transaction followed by a separate activation period. On the current testnet, a newly submitted package is enabled after a short delay; if it remains unknown/inert after roughly a minute, the documented recovery path is to ask in Discord. The docs provide `vm/qpkgmeta_json` as the way to distinguish:

- `live`: deployed and callable
- `inert`: submitted but parked, awaiting an approver
- `absent`: no package at that path

That distinction matters: transaction broadcast success is not equivalent to an application-ready deployment. Gno Deploy Gate makes that lifecycle visible, compares multiple RPC endpoints, and can hold a GitHub Actions job until readiness is confirmed.

Primary protocol references:
- [Gno getting started / deploy to a shared network](https://docs.gno.land/builders/getting-started/)
- [gnokey deployment guide and qpkgmeta_json](https://docs.gno.land/users/interact-with-gnokey/)

## Evidence from the documented operator workflow

This is a documented workflow gap, not a quantified market-size claim:

- The official getting-started guide says a fresh package may need a short activation delay; if a call fails immediately after `addpkg`, wait and retry. If the package is still unknown after about a minute, the documented recovery path is to ask in Discord. It also points to the Gno Package Approval Service for refusal reasons.
- The `gnokey` guide separately documents `vm/qpkgmeta_json` as the status check for `live`, `inert`, and `absent`, including the approver-waiting message.
- A public operator guide for `r/moul/home` describes mainnet's inert code-submission policy: an `addpkg` can return success while the package is parked and not callable; the operator notes that a refusal can be easy to miss and advises checking rather than assuming.

These sources establish the state transition and manual recovery work. They do not establish how often developers hit it or the size of demand; that still needs interviews and usage data.

## Existing products and adjacent tools

| Existing tool | What it already does | Gno Deploy Gate's boundary |
|---|---|---|
| [Gno Playground](https://play.gno.land/) | Browser-based code writing, testing, deployment, and function execution. | Playground is a build/deploy environment; this project is a post-deployment verification gate that can run independently of the deploy UI. |
| [Gnoscan](https://gnoscan.io/) | Official explorer for transactions, blocks, addresses, tokens, realms, and contracts; supports Mainnet and Onyx. | An explorer helps inspect chain records; this tool checks package activation and queryability across RPC nodes and can fail a CI job. |
| [GNO/SCOPE](https://gnoland.app/) | Explorer and network observability: execution feed, validator pulse, independent RPC probes, indexer lag, and uptime. | This is a meaningful overlap on RPC observability. Deploy Gate narrows the job to package lifecycle and callable readiness, then exposes that policy as a CI gate. |
| [GnoLens](https://gnolens.ruangnode.com/) | Independent explorer with live blocks, transactions, failed calls, realms, network and indexer views. | Useful for investigating chain activity after the fact; Deploy Gate checks a specific package's release readiness before it is shared. |
| [gnoweb](https://gno.land/) | Official web interface for browsing realms/packages, source, and realm rendering. | gnoweb is the public browsing surface; this tool checks the deployment before a team shares the gnoweb URL. |
| [gnoverse/gno-mcp](https://github.com/gnoverse/gno-mcp) | MCP server and agent workflows for chain reads/writes, deployment, debugging, indexer history, and parked-package handling. Its `PackageMeta` abstraction is backed by `vm/qpkgmeta_json`. | This is the strongest adjacent developer tool. It is an agent/MCP workflow; this project provides a no-install public browser check plus a reusable GitHub Actions gate and cross-RPC readiness policy. It does overlap at the package-status primitive, so we do not claim that primitive as novel. |

Official ecosystem listings: [gno.land ecosystem](https://gno.land/ecosystem).

## Differentiation

The product is not another explorer and does not claim to invent package metadata queries. Its specific value proposition is the deployment handoff:

1. Accept a package path and optional `addpkg` transaction hash.
2. Poll authoritative package metadata (`vm/qpkgmeta_json`) and confirm callable package visibility (`vm/qfuncs`).
3. Compare configured RPC endpoints and node sync state rather than trusting one node.
4. Run an optional, read-only `vm/qrender` smoke test for realms; `Render()` is optional and never blocks readiness by itself.
5. Expose the same readiness policy in a GitHub Actions step, so CI does not publish/share a realm until the chain reports it live.

## Limitations and open risks

- Mainnet currently has one configured public RPC endpoint in this app, so cross-node agreement cannot be established there. Onyx is configured with two RPC endpoints.
- Cloudflare Pages edge requests to both configured Onyx RPC hosts timed out during browser-level testing, while the gnoweb frontend was reachable. The browser UI now attempts direct RPC from the visitor's browser first, then uses a clearly labeled advisory gnoweb page check through the Pages Function if direct access fails; it never reports `ready` from that fallback. The GitHub Action, tested from a GitHub Actions runner, is the direct-RPC release gate.
- A transaction not found by an RPC is ambiguous: pending, rejected, or not indexed. The UI reports that uncertainty rather than calling it a failure.
- A successful `Render()` call is a smoke test, not a full functional or security audit.
- The GitHub Action currently lives in a subdirectory of the owner's portfolio repository because the connected GitHub integration did not expose repository-creation capability. Cloudflare Pages is scoped to this subdirectory and its dedicated production branch. This should be moved to a dedicated repository before broad public adoption.
- gno-mcp is actively evolving and may add a hosted UI or equivalent gate. Re-audit before claiming market exclusivity.

## Product claim

**A post-deploy readiness gate for Gno.land packages.** It verifies activation and queryability, explains inert/absent states, compares RPC nodes, and blocks downstream CI until the package is actually ready.
