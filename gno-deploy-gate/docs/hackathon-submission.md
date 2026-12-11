# Deploy Gate — Hackathon brief

## One-line pitch

A post-deployment readiness gate for Gno.land: verify that a package is truly live and callable across RPC nodes before a team shares it or lets its CI pipeline continue.

## Problem

A successful `addpkg` transaction is not the same as an application-ready package. Gno's official deployment guidance separates upload from activation and documents three package states through `vm/qpkgmeta_json`: `live`, `inert`, and `absent`. An inert package has been submitted but is still parked awaiting approval. The docs tell developers to wait and, if it remains inert after about a minute, ask in Discord.

This leaves a handoff gap between "the deploy transaction returned" and "the realm is ready for users". The official guide's recovery path is to wait/retry and, if the package remains unknown after about a minute, ask in Discord; it also points developers to a separate approval-status service for refusal reasons. Developers otherwise have to inspect transaction output, query package metadata, retry application queries, and compare RPC behavior manually. This is documented workflow evidence, not a claim of quantified market demand.

## Solution

Deploy Gate turns that sequence into one check:

1. Accept a Gno package path and optional deployment transaction hash.
2. Read the chain's authoritative `vm/qpkgmeta_json` package state.
3. Confirm package queryability through `vm/qfuncs`.
4. Compare all configured RPC endpoints and their sync state.
5. Optionally run a read-only `vm/qrender` realm smoke test.
6. Optionally execute a developer-selected exported function through `vm/qeval` on every configured RPC endpoint. This is a functional smoke test in read-only mode; only zero-argument exported functions are supported. A supplied function check must pass on every configured node before the result is marked ready.
6. Return a structured diagnostic report, or keep polling through a GitHub Actions step until the package is ready.

## Why it is Gno-native

The readiness model is built around Gno's own package lifecycle and query surface: `qpkgmeta_json`, `qfuncs`, `qrender`, Tendermint-compatible `/status`, and `/tx`. It does not pretend a generic transaction explorer can establish that a realm is callable.

## Gno-native component

The repository includes a Gno-native reference realm at [`realm/`](../realm/README.md). It exposes `Health()`, `Version()`, and `Render(path)`; the browser checker and CI action can execute `Health()` through the read-only `vm/qeval` path. The CI workflow runs Gno formatting, linting, and unit tests with a pinned Gno toolchain.

**Deployment status:** source and local tests are included, but the realm still needs to be published under the team's address-based namespace on Onyx before we claim a live Gno deployment. The demo must show the actual realm path and a successful Deploy Gate functional check.

## Demo

Open the live checker: https://gno-deploy-gate.pages.dev

- Mainnet manual check: `gno.land/r/gnoland/wugnot` (configured; not the CI smoke-test target)
- Onyx known-good realm: `gno.land/r/gnoland/wugnot`
- Negative control: `gno.land/r/gnoland/not-a-real-realm-2026` (expected absent/blocked)

The GitHub Actions live integration job has successfully checked the known-good realm `gno.land/r/gnoland/wugnot` against both configured Onyx RPC endpoints and asserted `ready=true` with package status `live` (run: https://github.com/leprechaunxyz/leprechaunxyz-portfolio/actions/runs/48814521438). Public RPC availability can fluctuate, so the live smoke is manual rather than blocking every push. The app also supports Mainnet, but this release's automated live smoke test targets Onyx. The negative-control absent-package behavior and pending redeploy edge cases are covered by the regression suite. Read-only realm rendering is exercised when available, but is not a readiness requirement.

## Edge-network fallback

The browser checker first attempts direct RPC queries from the visitor's browser. If those requests fail, the Cloudflare Pages Function uses a fast gnoweb-only fallback. In this deployment, the Pages edge timed out against raw RPC hosts but could reach gnoweb, so the fallback returns an advisory partial result only; it never marks the deployment ready from a rendered page alone. The GitHub Actions integration performs direct RPC checks from the CI runner and is the verified release gate.

## Build

- Frontend: Vite + vanilla JavaScript.
- Backend: Cloudflare Pages Function.
- Chain integration: live Gno RPC queries.
- Hosting: Cloudflare Pages.
- Source and CI: GitHub.
- CI integration: reusable composite GitHub Action that polls package activation and emits outputs plus a job summary.

No Vercel. No wallet connection, signing key, transaction submission, or private-key handling.

## Differentiation and honest competition note

Gno Playground already supports browser-based coding, testing, and deployment. Gnoscan and gnoweb provide chain exploration and package browsing. The gnoverse/gno-mcp project exposes chain reads, deployment/debugging workflows, and a PackageMeta abstraction backed by `qpkgmeta_json`. We do not claim package metadata queries are novel.

The distinction is a public no-install readiness checker plus a CI gate that applies one explicit policy across configured RPC nodes. See [the architecture diagrams](architecture.md) and [the ecosystem landscape audit](landscape.md).

## Release status

- Production app deployed to Cloudflare Pages.
- Live RPC smoke: Onyx, via the GitHub Actions runner; Mainnet is configured but not part of the verified smoke run.
- Negative-package absent/blocked behavior: regression-tested with mocked RPC responses.
- Automated regression suite and production build: GitHub Actions.
- GitHub Action source: `action.yml` and `action/index.mjs`.
- Known limitation: Mainnet currently has one configured RPC endpoint; cross-node agreement is only possible on Onyx with the two configured endpoints. In this deployment, Cloudflare Pages edge requests to the raw RPC hosts timed out during browser-level verification, while gnoweb was reachable. The browser app therefore has a fail-closed advisory gnoweb fallback; the direct-RPC GitHub Action is the verified release gate.
- Known packaging limitation: source currently lives in a dedicated branch and subdirectory of the owner's portfolio repository. A standalone repository should be created before wider adoption.

## Roadmap

1. Publish a dedicated repository and immutable action release tag.
2. Add more independently operated RPC endpoints where reliable public endpoints are available.
3. Add custom read-only function smoke tests for realms that do not implement `Render()`.
4. Add optional persistent deployment history and notifications.
