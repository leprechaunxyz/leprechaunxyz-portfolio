# Proofline

**Proofline verifies what actually happened after a Gno.land deployment.**

A successful broadcast is not the same as a live, queryable package. Proofline checks the deployment transaction, Gno package lifecycle metadata, and source visibility, then produces a concise evidence report.

## Current status

- Browser verifier: implemented in `index.html`.
- Live RPC reads: implemented against Gno JSON-RPC / ABCI query endpoints.
- Historical case study: based on the public Onyx activation report in [gnolang/gno#6597](https://github.com/gnolang/gno/issues/6597).
- Gno receipt registry: implemented as a Gno realm; it stores the report digest, package/transaction identifiers, status, observed height, and the authenticated recording address. Deployment requires a Gno address and a local Adena wallet signature.
- Wallet-assisted receipt anchoring: implemented in the UI but remains unavailable until the registry realm is deployed under its final address.
- No wallet connection or transaction signing is required for read-only verification.

## What it checks

1. **Transaction inclusion** — exact transaction hash lookup.
2. **Package lifecycle** — `vm/qpkgmeta_json` status: `absent`, `inert`, or `live`.
3. **Source visibility** — `vm/qfile` returns the package file listing.
4. **Chain context** — latest RPC height and transaction height where available.

It deliberately distinguishes an RPC/query failure from a deployment failure. A missing query result is not treated as proof that a transaction failed. A live package plus readable source is a point-in-time verification, not a security audit.

## Run locally

Run `npx wrangler pages dev .` from this directory to serve the Pages Function RPC proxy locally. A plain static server can display the interface, but live verification requires the `/api/rpc` function.

## Network endpoints

- Onyx: `https://rpc.onyx.testnets.gno.land:443` (`onyx-1`)
- Mainnet: `https://rpc.gno.land:443` (`gnoland-1`)

The browser talks to a same-origin Pages Function. The proxy allowlists only `tx`, `status`, and the two read-only package queries; it cannot broadcast transactions. Anchoring a report is an optional, separate action that asks Adena to sign a single realm call; Proofline never sees or requests private keys or seed phrases.

## Why this exists

Recent firsthand reports describe:
- An `addpkg` transaction that reported success and charged gas while the package was not stored because it imported a private realm ([#6594](https://github.com/gnolang/gno/issues/6594)).
- Newly deployed packages temporarily returning “package not found” from `vm/qfile` and `vm/qeval` while calls to those packages still succeeded ([#6595](https://github.com/gnolang/gno/issues/6595)).
- A hackathon builder waiting for a submitted package to become enabled before running smoke tests ([#6597](https://github.com/gnolang/gno/issues/6597)).

Gno's own documentation exposes the package lifecycle states and recommends checking `vm/qpkgmeta_json` after deployment. Proofline makes the separate checks legible in one report ([deployment guide](https://docs.gno.land/builders/getting-started/), [gnokey query reference](https://docs.gno.land/users/interact-with-gnokey/)).

## Non-goals

- Not a pre-deployment linter or security scanner.
- Not an RPC uptime dashboard or failover service.
- Not a guarantee that package code is safe.
- Not affiliated with Gno.land, the Gno core team, or DoraHacks.

## Hackathon

Built for the Gnome Tavern Hackathon. The final submission requires a deployed Gno realm/package on Onyx, a public repository, README, and demo video. The Gno receipt registry will be connected once its namespace can be deployed by the wallet owner.
