# ExitMap

[![Gno checks](https://github.com/leprechaunxyz/leprechaunxyz-portfolio/actions/workflows/exitmap-ci.yml/badge.svg?branch=exitmap-hackathon)](https://github.com/leprechaunxyz/leprechaunxyz-portfolio/actions/workflows/exitmap-ci.yml?query=branch%3Aexitmap-hackathon)

**A read-only GnoSwap account exit planner for the Adena / GnoSwap Social Login sunset.**

Enter a public Gno address in the deployed realm to see Launchpad deposits, governance lockups and withdrawals, LP handoff guidance, and a copyable support summary.

> ExitMap never asks for a seed phrase or private key. It cannot sign, transfer, unlock, or recover assets. It is an independent community tool, not an official Gno.land, GnoSwap or Adena product.

## Why this exists

Adena announced that Social Login support would be discontinued by the end of 2026. GnoSwap's notice specifies 31 December 2026 and tells users to move liquid tokens through Portfolio → Send. That instruction does not, by itself, explain every app-specific position and caller-bound withdrawal.

ExitMap focuses on the parts that a generic wallet scanner does not resolve:

- Launchpad deposits whose original depositor must collect after maturity.
- Governance delegations and live undelegation lockup / withdrawal windows.
- LP exit checkpoints whose rewards remain payable to the original owner.
- A support-ready summary of unresolved public on-chain positions.

## Current implementation

- Gno-native Render realm importing the deployed GnoSwap Launchpad and Gov Staker proxy packages.
- Native GnoWeb address form and public-address-only route. No wallet connection or credentials.
- Launchpad deposit scan paginated in 50-ID windows; unreadable IDs are counted and flagged rather than treated as empty.
- Live Gov Staker undelegation lockup and per-delegation withdrawal records, with bounded scans and incomplete-read warnings.
- Conservative sunset uncertainty window: 2026-12-30 10:00 UTC through 2027-01-01 12:00 UTC.
- Links to existing LP and wallet tools rather than duplicating them. Onyx uses an address-namespaced gsdash copy; both dashboard deployments are marked experimental and unaudited.
- Claimable governance rewards are shown only when the on-chain getter returns them. Launchpad accrued-reward amounts are intentionally not estimated because the legacy accumulated-reward field is not a reliable current claimable amount.
- Runtime chain-ID detection distinguishes Onyx from Gno.land mainnet and refuses unsupported networks.
- One Gno source supports both current Onyx/Test17 and mainnet; the pinned GnoSwap exports expose the same Launchpad, Gov Staker and LP-staker APIs on both.

## Networks and deployment

The same source supports both networks because the current GnoSwap APIs used by ExitMap are compatible:

| Purpose | Chain ID | RPC |
|---|---|---|
| Hackathon demo / test | onyx-1 (Onyx / Test17) | https://rpc.onyx.testnets.gno.land:443 |
| Real user holdings | gnoland-1 (Gno.land mainnet) | https://rpc.gno.land:443 |

The realm reads contracts on the chain where it is deployed. An Onyx report is testnet data; it must never be presented as a user's mainnet position report.

The package path must use the deployer's public address namespace, for example gno.land/r/<your-g1-address>/exitmap. Update gnomod.toml to exactly match that path before deployment. Address-based namespaces do not need a separate name registration.

See [docs/deployment.md](docs/deployment.md) for commands. The mainnet has no faucet; do not deploy to mainnet merely to test the code.

## Use

After deployment, open the realm's empty route and submit a public address in the built-in form. Direct routes are also supported:

- /g1... — account overview
- report?address=g1... — form submission route
- /g1.../deposits/from/51 — next 50 Launchpad deposit IDs
- /g1.../governance — governance detail

## Contract evidence

The integration was audited against the Onyx and mainnet exports at commit:

gnolang/tx-exports@6082a8408c45aed9a62c97fb599b778bb96b722f

See [docs/contract-audit.md](docs/contract-audit.md).

## Competitive boundary

ExitMap is not another generic wallet scanner or LP dashboard:

- [gno.tools Wallet Scanner](https://gno.tools/wallet-scanner/) covers native tokens, GRC20s and supported NFT collections.
- [Gno.Observer](https://gno.observer/) exposes wallet holdings and history, but its own page notes that live history is testnet-only.
- [GnoSwap gsdash](https://gno.land/r/moul/x/gsdash/v0) provides LP-position inventory.
- [GnoSwap Portfolio → Send](https://gnoswap.io) is the official liquid-token migration route.

ExitMap owns the missing cross-position exit decision: Launchpad maturity, caller-bound governance cooldowns, LP exit-reward ownership and support escalation in one report.

See [docs/competitive-landscape.md](docs/competitive-landscape.md) and the [under-three-minute demo script](docs/demo-video-script.md).

## Limitations

- The Onyx instance is for demo and test; use the mainnet instance to inspect real mainnet holdings.
- The cutoff's exact hour and timezone are unpublished. Dates in the uncertainty window are not treated as definitely before or after the sunset.
- Launchpad scan coverage is explicit and bounded. A page with no matches is not proof that no deposits exist outside that page.
- Mainnet links to `r/moul/x/gsdash/v0`; Onyx links to its address-namespaced gsdash deployment. Both are community dashboards marked experimental and unaudited.
- Static analysis of contract behavior is not a guarantee of recovery or asset safety.
- A source commit is not a live deployment. The realm must be compiled, tested and deployed before it is usable.

## Hackathon checklist

- [ ] Set the package module path in gnomod.toml to the deployer's public address namespace.
- [ ] Run the pinned Gno formatter, linter and tests against both Onyx and mainnet exports.
- [ ] Deploy the Onyx / Test17 demo and verify empty and non-empty addresses.
- [ ] Record the Onyx realm URL and capture the demo.
- [ ] Deploy the same source separately to mainnet only after Onyx validation, and label it as mainnet.
