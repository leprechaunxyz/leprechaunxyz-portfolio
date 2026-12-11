# Gno Deploy Gate

A read-only deployment readiness checker for Gno.land packages.

## Checks
- RPC reachability and current block height.
- Optional deployment transaction inclusion and execution result.
- Package visibility through `vm/qfuncs`.
- Optional realm render smoke test through `vm/qrender`.
- Agreement across configured RPC endpoints.

A missing transaction response may mean pending, rejected, or not indexed. A missing package response is not proof that `addpkg` failed. Gno realms are not required to implement `Render()`.

## Run locally
```sh
npm install
npm install
npm test
npm run build
npm run dev
```

The `functions/api/check.js` endpoint runs as a Cloudflare Pages Function. The app is deployed from GitHub to Cloudflare Pages.

## Scope
No wallet connection, signing, transaction submission, private key handling, or paid action. Supports Gno mainnet and Onyx testnet.
