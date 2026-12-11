# SafeExit

**A read-only GnoSwap migration-readiness planner for the 31 December 2026 Social Login sunset.**

SafeExit reads public GnoSwap contract state on Onyx and explains which Launchpad deposits, governance delegations, withdrawal cooldowns and rewards may remain tied to an account's original address.

## Safety model

- Public Gno address only.
- No wallet connection, seed phrase, private key, email, social-login credential, signing or custody.
- Does not unlock, withdraw or transfer any asset.
- Never claims that a locked Launchpad deposit can be transferred to another address.
- The primary migration objective is preserving access to the same original address through the official wallet export flow.
- Reports are network-specific and read directly from GnoSwap proxy realms; a failed query is shown as incomplete, not silently replaced by an indexer estimate.

## Features

1. Launchpad deposit scan by recorded depositor, paginated in 25-ID windows.
2. Deposit project, tier, GNS principal, maturity timestamp and withdrawal state.
3. A conservative sunset uncertainty window because the official announcement does not specify an exact hour or timezone.
4. Live governance undelegation lockup period and a conservative latest undelegation-start estimate with a 24-hour buffer.
5. User-specific delegation records, pending withdrawal history, collectable amounts and claimable reward reads.
6. GNS and xGNS balance snapshot (six decimals on Onyx); xGNS is shown as governance accounting state, not movable funds.
7. LP dashboard handoff to the existing gsdash tool rather than duplicating its position scanner.
8. Copyable, support-ready report text containing only public on-chain facts.

## Repository layout

- r/g1youraddress/safeexit/ — Gno-native read-only realm and unit tests.
- web/ — responsive public-address entry page; no wallet SDK.
- docs/contracts.md — verified Onyx proxy API surface and limitations.
- scripts/test-on-onyx-export.sh — pinned dependency workspace for Gno lint/tests.
- .github/workflows/safe-exit-ci.yml — pinned Gno toolchain checks.

## Build and test

The module path in r/g1youraddress/safeexit/gnomod.toml is a placeholder. Before deployment, replace it with your own address-based namespace using the instructions in docs/deployment.md. The root gnowork.toml makes local Onyx dependency packages resolvable in the test workspace.

The CI workflow installs a pinned Gno toolchain, formats/lints/tests the realm and runs the Onyx-export compatibility script. A successful JavaScript build is not a substitute for a successful Gno compile.

## Network

- Onyx chain ID: onyx-1
- RPC: https://rpc.onyx.testnets.gno.land:443
- GnoSwap proxy imports: gno.land/r/gnoswap/launchpad, gno.land/r/gnoswap/gov/staker, gno.land/r/gnoswap/gns, gno.land/r/gnoswap/gov/xgns.

## Contract-derived limitations

- Launchpad exposes a numeric deposit counter and GetDeposit(id), not an enumerable deposit-owner index. SafeExit scans bounded ID windows and filters with Deposit.IsDepositor(address).
- Launchpad deposits cannot be withdrawn before maturity; the proxy does not expose a deposit-owner transfer method.
- Gov Staker has no GetDelegation(id) getter. SafeExit uses the user delegation index and resolves cloned records from the read-only global delegation tree.
- RewardState.AccumulatedRewardAmount is a legacy field and is not used to invent a current claimable reward amount.
- LP exit checkpoints pay rewards to the original owner. SafeExit links to the existing LP dashboard and explains same-address continuity instead of rebuilding LP scanning.

## Live entry point

Public site: https://safe-exit.pages.dev (deployment pending first verified Gno build).

## Development status

This branch is the SafeExit implementation track. Do not describe the realm as deployed until it has passed the Gno toolchain checks, been published to Onyx under the team's address-based namespace, and been verified through its public Render route.
