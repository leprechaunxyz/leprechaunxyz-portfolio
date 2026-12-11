# ExitMap — hackathon submission brief

## One-line pitch

ExitMap is a read-only Gno account exit planner that shows Social Login users which GnoSwap positions can be moved, which require waiting, and which remain tied to the original address.

## DoraHacks short description

ExitMap reads a public Gno address and turns GnoSwap Launchpad deposits, governance lockups and LP exit checkpoints into a read-only, deadline-aware migration plan. It shows what can be collected, what is still locked, and what remains tied to the original account—without requesting keys or submitting transactions.

## Submission assets

- **Project name:** ExitMap (no Gno prefix or implied official affiliation).
- **Public repository:** https://github.com/leprechaunxyz/leprechaunxyz-portfolio/tree/exitmap-hackathon
- **README:** https://github.com/leprechaunxyz/leprechaunxyz-portfolio/blob/exitmap-hackathon/README.md
- **Onyx / Test17 deployment:** pending deployer namespace and local signer.
- **Demo video:** script prepared in [docs/demo-video-script.md](demo-video-script.md); recording is pending the live deployment and a permissioned demo address.
- **Demo video target:** under three minutes.

## Problem

Adena and GnoSwap announced that Social Login support will end by 31 December 2026. Moving liquid tokens is straightforward through GnoSwap Portfolio → Send, but that does not explain app-specific positions with maturity dates, caller-bound withdrawal rights, governance cooldowns or LP reward checkpoints.

Users need a position-by-position exit plan before their old account access changes.

## Solution

A Gno-native Render realm that accepts a public address and reads GnoSwap contracts on the same chain where the realm is deployed. It produces:

- Launchpad deposit inventory with principal, tier, maturity and sunset-risk classification.
- Governance delegations, live undelegation lockup, withdrawal records and collectable amounts.
- LP exit-checkpoint guidance that distinguishes the returned NFT from rewards pinned to the original owner.
- Links to existing wallet tools and chain-specific gsdash deployments rather than duplicating their full LP inventory; the Onyx copy is address-namespaced and marked experimental.
- A copyable support summary based only on public chain state.

## Why Gno

The product runs as a Gno realm and reads GnoSwap's deployed realm APIs directly. It is not a generic off-chain dashboard pretending to be Gno-native. Runtime chain ID detection distinguishes Onyx / Test17 testnet from Gno.land mainnet.

## Differentiation

Wallet scanners and explorers expose holdings and history. Gsdash exposes LP positions. GnoSwap Portfolio moves liquid tokens. ExitMap focuses on the missing workflow between those tools: position-specific exitability, deadlines, original-owner constraints and support evidence.

## Safety model

- Public address only.
- No wallet connection, signing, seed phrase, private key, email or social-login credential.
- No transaction submission.
- No claims of account recovery or contract bypass.
- No estimated Launchpad reward amount where the public getter is not a reliable claimable balance.
- Explicit scan coverage and cutoff uncertainty.

## Technical architecture

- Gno Render realm.
- On-chain imports: GnoSwap Launchpad and Gov Staker public proxies.
- Bounded 50-ID Launchpad pagination.
- Read-only delegation and withdrawal tree inspection.
- Chain-aware output for Onyx / Test17 (onyx-1) and mainnet (gnoland-1).
- Gno CLI formatter, linter and unit tests in GitHub Actions.

## Known limitations

- Mainnet LP inventory links to `r/moul/x/gsdash/v0`; Onyx links to its address-namespaced gsdash copy. Both are community dashboards marked experimental and unaudited.
- The cutoff hour and timezone are unpublished.
- The initial product is scoped to GnoSwap and the Social Login sunset, not every Gno protocol.
- Mainnet deployment and live address verification must be completed before the tool is presented as production-ready.
