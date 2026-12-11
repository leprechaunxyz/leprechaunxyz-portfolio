# Competitive landscape — ExitMap

**Reviewed:** 11 December 2026  
**Scope:** Gno.land wallet visibility, GnoSwap positions, developer tools, and the Social Login sunset.

## The problem we are targeting

Adena announced that Social Login support would end by year-end 2026. GnoSwap's public notice gives 31 December 2026 as its sunset date and directs users to move liquid assets through Portfolio → Send.

That is a necessary instruction, but it does not answer the position-specific questions a user needs to resolve before losing access to the old account:

- Which Launchpad deposits are still active, and when does each mature?
- Which deposits require the original depositor to collect?
- What governance amount is still delegated or inside a live undelegation cooldown?
- Which withdrawal records are collectable now versus still locked?
- What happens to an LP NFT and its outstanding reward checkpoint after unstaking?
- What public on-chain evidence should the user provide to support?

## On-chain evidence of the workflow

Public snapshots show hundreds of stored Launchpad deposit IDs. A third-party mainnet indexer reported 342 stored records, while an older crawl of the official realm page showed 330; the discrepancy is a reminder that indexed snapshots can lag or differ. These records include withdrawn deposits and are not a count of unique users or affected Social Login accounts. They do show that the Launchpad has substantial historical position data that a migration planner must inspect. See the [official Launchpad realm](https://gno.land/r/gnoswap/launchpad) and [public indexer snapshot](https://delve.ibs.team/realms/gno.land/r/gnoswap/launchpad).

## Existing products

| Product | Verified public capability | ExitMap boundary |
|---|---|---|
| [gno.tools Wallet Scanner](https://gno.tools/wallet-scanner/) | Read-only address scan for native GNOT, registered GRC20 tokens and detected NFT collections; supports scanning someone else's address. | Do not rebuild generic token/NFT discovery. |
| [GnoScan](https://gnoscan.io/) | Official Gno.land explorer for addresses, transactions, blocks and contracts. | Do not rebuild an explorer or transaction indexer. |
| [Gno.Observer](https://gno.observer/?tab=wallet) | Read-only wallet holdings, token/NFT inventory and address history. Its own page says live history is testnet-only because the Betanet indexer does not allow direct browser requests. | Adjacent wallet visibility, but not a reliable mainnet Social Login exit workflow. |
| [GnoSwap gsdash](https://gno.land/r/moul/x/gsdash/v0) | Live GnoSwap address dashboard for GNS/xGNS balances, LP positions, current underlying assets, accrued fees and emission rewards. | Link to the established LP inventory instead of cloning it. |
| [GnoSwap](https://gnoswap.io) Portfolio → Send | Official route for moving liquid tokens from the old account. | Explain where liquid tokens should be sent; do not create a competing transfer flow. |
| [GnoSwap Launchpad](https://gno.land/r/gnoswap/launchpad) | Holds time-locked GNS deposits in 30 / 90 / 180 day tiers and exposes the deposit owner and maturity state. | Inspect the caller-bound exit condition and maturity relative to the sunset. |
| [GnoSwap Gov Staker](https://gno.land/r/gnoswap/gov/staker) | Exposes live undelegation lockup, delegations, withdrawal records and claimable rewards. | Calculate the user's exit timeline from live contract values. |
| [GPAS](https://gpas.onyx.testnets.gno.land/) | Package-approval service with automatic checks, verdicts and review-queue status. | Not a wallet or position-exit product; no overlap with the Social Login workflow. |

## Differentiation

ExitMap is not differentiated by inventing new RPC calls. It packages existing public contract reads into a cross-position migration decision:

1. **Position inventory with exit constraints:** not merely what the address holds, but who can collect it and when.
2. **Deadline-aware classification:** maturity dates are compared against a documented uncertainty window because the sunset's exact hour and timezone are unpublished.
3. **Live governance timing:** the lockup is read from the deployed Gov Staker contract, not hard-coded.
4. **Original-owner checkpoint explanation:** the LP NFT returns to its owner at unstake, while the exit checkpoint's reward recipient remains pinned to that original owner.
5. **Support evidence:** one public-data summary of the unresolved positions.
6. **Network correctness:** the realm reads its own chain, labels Onyx versus mainnet from the runtime chain ID, and rejects unsupported networks.

## Why this is not a wallet scanner

A generic scanner answers “what is at this address?” ExitMap answers “what must I do, by when, and which parts cannot be transferred like ordinary tokens?” It links out for the capabilities that already exist.

## Risks and honest limits

- The product's initial urgency is tied to a time-limited sunset. After the cutoff, the longer-term direction would be a general Gno account migration and position-exit planner, but that expansion is not part of the initial release.
- A user can have positions in protocols that ExitMap does not yet inspect. The report must not imply it is a complete account inventory.
- The sunset notice has no exact shutdown hour/timezone. Boundary-day positions remain uncertain and are never labelled safe.
- The product cannot recover a social-login account, transfer a locked deposit, or replace official GnoSwap support.
- Demand and adoption are not yet measured. The public notice proves a real event, not product-market fit.

## Verdict

There is a defensible gap between wallet visibility and app-specific exit readiness. ExitMap can compete if it ships as a working Gno realm with correct mainnet data, a concise user flow, and evidence that the report matches actual contract state. A static mockup or testnet-only screenshot is not sufficient proof for users with mainnet assets.## Gnome Tavern overlap check

The December 5 Notion directory snapshot lists a dense developer/security group: RealmCheck, RealmGuard, Bastion, Gembok, Ironclad, gno-sentinel, VeriRealm, Assayer, GasScope, RealmFlow, RealmProof, tm2-conformance, Smelt, Cellar and FirstFind. The snapshot groups these under auditing, security, testing/profiling, migration and developer workbenches. It also lists Ward in the agent-permissions category. These are directory descriptions, not proof that every entry has a working repository or deployment.

The closest named adjacency is **RealmCheck**, described in the directory as a realm auditor. That is a security/source-inspection workflow; ExitMap is an account-level position exit and deadline workflow. **GasScope**, **RealmProof** and **tm2-conformance** are also developer diagnostics, not a substitute for reading a user's Launchpad and Gov Staker positions.

The [Gnome Tavern listing](https://dorahacks.io/hackathon/gnome-tavern/detail) is dynamic. Recheck it before submission. I could not establish a verified public repository and live deployment for every similarly named entry, so this report does not claim code-level comparison for all of them.

## Differentiation

ExitMap is not differentiated by inventing new RPC calls. It packages existing public contract reads into a cross-position migration decision:

1. **Position inventory with exit constraints:** not merely what the address holds, but who can collect it and when.
2. **Deadline-aware classification:** maturity dates are compared against a documented uncertainty window because the sunset's exact hour and timezone are unpublished.
3. **Live governance timing:** the lockup is read from the deployed Gov Staker contract, not hard-coded.
4. **Original-owner checkpoint explanation:** the LP NFT returns to its owner at unstake, while the exit checkpoint's reward recipient remains pinned to that original owner.
5. **Support evidence:** one public-data summary of the unresolved positions.
6. **Network correctness:** the realm reads its own chain, labels Onyx versus mainnet from the runtime chain ID, and rejects unsupported networks.

## Why this is not a wallet scanner

A generic scanner answers “what is at this address?” ExitMap answers “what must I do, by when, and which parts cannot be transferred like ordinary tokens?” It links out for the capabilities that already exist.

## Risks and honest limits

- The product's initial urgency is tied to a time-limited sunset. After the cutoff, the longer-term direction would be a general Gno account migration and position-exit planner, but that expansion is not part of the initial release.
- A user can have positions in protocols that ExitMap does not yet inspect. The report must not imply it is a complete account inventory.
- The sunset notice has no exact shutdown hour/timezone. Boundary-day positions remain uncertain and are never labelled safe.
- The product cannot recover a social-login account, transfer a locked deposit, or replace official GnoSwap support.
- Demand and adoption are not yet measured. The public notice proves a real event, not product-market fit.

## Verdict

There is a defensible gap between wallet visibility and app-specific exit readiness. ExitMap can compete if it ships as a working Gno realm with correct mainnet data, a concise user flow, and evidence that the report matches actual contract state. A static mockup or testnet-only screenshot is not sufficient proof for users with mainnet assets.
