# Gno Deploy Gate

A read-only deployment readiness checker for Gno.land packages.

## Checks
- RPC reachability and current block height.
- Optional deployment transaction inclusion and execution result.
- Authoritative package activation state through `vm/qpkgmeta_json` (`live`, `inert`, `absent`) with `vm/qfuncs` fallback for older RPCs.
- Optional realm render smoke test through `vm/qrender`.
- Agreement across configured RPC endpoints, including package status and block-height drift.

A package reported as `inert` has been submitted but is not yet enabled; the checker displays the chain-provided reason. `absent` means the chain has no package at that path. A missing transaction response may mean pending, rejected, or not indexed. Gno realms are not required to implement `Render()`.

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

## Readiness semantics

- **Ready**: every configured RPC responded, every node reports synchronized status, all nodes report the package as `live`, independent RPCs agree (when more than one is configured), and any supplied deployment transaction is confirmed successful.
- **Partial**: the package is visible on at least one node, but a supplied transaction is unconfirmed/failed or a configured RPC/node is degraded or inconsistent.
- **Blocked**: no responding RPC can confirm the package is live.

The score is a count of passed applicable checks, not a probability or guarantee. `Render()` is optional in Gno and does not block readiness.

## Protocol references

- [Gno deployment guide](https://docs.gno.land/builders/getting-started/)
- [gnokey deployment and package metadata query](https://docs.gno.land/users/interact-with-gnokey/)
