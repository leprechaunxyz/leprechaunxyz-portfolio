# Deploy Gate

A read-only deployment readiness checker for Gno.land packages.

**Live app:** https://gno-deploy-gate.pages.dev · **Judge quickstart:** [docs/judge-quickstart.md](docs/judge-quickstart.md)


## Checks
- RPC reachability and current block height.
- Optional deployment transaction inclusion and execution result.
- Authoritative package activation state through `vm/qpkgmeta_json` (`live`, `inert`, `absent`) with `vm/qfuncs` fallback for older RPCs.
- Optional realm render smoke test through `vm/qrender`.
- Optional custom read-only exported-function smoke test through `vm/qeval` on every configured RPC endpoint. This checks actual callable behavior, not just package metadata; zero-argument exported functions only.
- Agreement across configured RPC endpoints, including package status and block-height drift.

A package reported as `inert` has been submitted but is not yet enabled; the checker displays the chain-provided reason. `absent` means the chain has no package at that path. A missing transaction response may mean pending, rejected, or not indexed. Gno realms are not required to implement `Render()`.

## Gno-native probe realm

The `realm/` directory contains a real Gno reference realm with exported `Health()` and `Version()` functions plus `Render(path)`. It is the reference target for the optional `vm/qeval` functional smoke check. The CI workflow installs the pinned Gno toolchain and runs format, lint, and Gno unit tests.

Before a shared-network demo, replace the local `demo` module path with the deployer's own address-based namespace and publish the realm to Onyx. See [realm deployment instructions](realm/README.md). The checked-in source is not yet proof of a live Onyx deployment.

## Run locally
```sh
npm install
npm test
npm run build
npm run dev
```

The `functions/api/check.js` endpoint runs as a Cloudflare Pages Function. The app is deployed from GitHub to Cloudflare Pages.

## Scope
No wallet connection, signing, transaction submission, private key handling, or paid action. Supports Gno mainnet and Onyx testnet.

## Network access and fallback

The browser checker first queries the public RPC endpoints directly from the visitor's browser. If those requests are unreachable, it calls a fast gnoweb-only fallback on the Cloudflare Pages Function, which checks whether the network's frontend can render the package page. In this deployment, the Pages edge timed out against the raw RPC hosts while gnoweb remained reachable, so the tested fallback returns an advisory **partial** result, never **ready**. A rendered page does not prove pending-submission state, transaction success, node synchronization, or independent RPC agreement.

Use the GitHub Actions gate for direct-RPC release verification from the CI runner. Its live Onyx smoke is available through manual workflow dispatch because public RPC availability can fluctuate: open **Actions → Deploy Gate CI → Run workflow**, then select `gno-deploy-gate-live` as the source branch.

## Readiness semantics

- **Ready**: every configured RPC responded, every node reports synchronized status, all nodes report the latest submission as `live` with no pending redeploy, independent RPCs agree (when more than one is configured), and any supplied deployment transaction is confirmed successful.
- **Partial**: one or more checks are degraded, or the gnoweb fallback rendered the page without direct RPC verification.
- **Blocked**: neither direct RPC checks nor the gnoweb fallback can confirm package availability.

A `live` package with `pending: true` is reported as `live-pending`: the existing version may still be queryable, but the latest redeployment is parked and is not treated as ready. The score is a count of passed applicable checks, not a probability or guarantee. `Render()` is optional in Gno and does not block readiness.

## Protocol references

- [Gno deployment guide](https://docs.gno.land/builders/getting-started/)
- [gnokey deployment and package metadata query](https://docs.gno.land/users/interact-with-gnokey/)

## GitHub Actions deployment gate

Add a verification step immediately after your `gnokey maketx addpkg` step. The action waits for the package to become live, checks every configured RPC endpoint, confirms synchronization, and (if supplied) confirms the deployment transaction. It fails the workflow if readiness is not reached before the timeout.

```yaml
- name: Verify Gno deployment
  uses: leprechaunxyz/leprechaunxyz-portfolio/gno-deploy-gate@gno-deploy-gate-live
  with:
    package-path: ${{ vars.GNO_PACKAGE_PATH }}
    network: onyx
    transaction-hash: ${{ steps.deploy.outputs.tx_hash }}
    timeout-seconds: 180
    poll-interval-seconds: 5
```


Action outputs: `ready`, `package-status`, `block-height`, and `report-json`. Package status can include `live-pending`, `live-unqueryable`, or `mixed` when the newest submission is parked or RPCs disagree. It performs read-only RPC queries only; it does not deploy, sign, or need a wallet.

The example uses the release branch for convenience. For production workflows, pin the action to a reviewed full commit SHA so updates cannot silently change the code your pipeline executes.

See [the ecosystem/competitor assessment](docs/landscape.md) for the product boundary and known adjacent tools.
