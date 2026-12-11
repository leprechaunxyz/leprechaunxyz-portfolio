# Gno Deploy Gate

A read-only deployment readiness checker for Gno.land packages.

## What it checks
- RPC reachability and current block height.
- Whether `vm/qfuncs` can resolve a package.
- Whether a realm's `Render` can be executed through `vm/qrender` without submitting a transaction.
- Whether the configured public RPC endpoints agree on package visibility.

A package missing from a query response is not treated as proof that its deployment transaction failed. The app reports the observed state and the uncertainty separately.

## Run locally
```sh
npm install
npm run dev
```

The `functions/api/check.js` endpoint is a Cloudflare Pages Function. Deploy with Pages Functions enabled.

## Scope
No wallet connection, signing, transaction submission, private key handling, or paid action. Network support starts with Gno mainnet and Onyx testnet.


Deployment target: Cloudflare Pages (`gno-deploy-gate.pages.dev`).
