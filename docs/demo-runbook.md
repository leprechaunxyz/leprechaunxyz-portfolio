# Demo runbook

Target duration: 2–3 minutes.

## Before recording

- Deploy the realm to Onyx / Test17.
- Use two public test addresses: one with known Launchpad or governance activity, and one with no matching positions.
- Confirm the report header says Onyx / Test17 testnet (onyx-1).
- Do not use a seed phrase or private key in the demo.
- If showing mainnet, use the separate mainnet deployment and confirm the header says Gno.land mainnet (gnoland-1).

## Demo flow

1. Open the realm's empty route. Explain that the tool is read-only and needs only a public address.
2. Open the address with a Launchpad deposit. Show the deposit owner check, principal, tier, maturity and sunset classification.
3. If there are more than 50 allocated deposit IDs, show the explicit page coverage and next-page route. Explain that an empty page is not proof that the whole history is empty.
4. Show governance delegation amounts, live lockup, withdrawal dates and collectable-now amounts.
5. Show the chain-specific gsdash link. Explain that the dashboard is experimental and unaudited, and that the Onyx copy is address-namespaced with a potentially stale internal pagination path. Then explain that unstaking returns the NFT while the exit checkpoint remains payable to the original owner.
6. Show the support packet and safety boundary.
7. Open the no-activity address and show the clean empty state.

## Judge questions to anticipate

**Does this move funds?** No. It is intentionally read-only. Users execute transfers and withdrawals in official GnoSwap / wallet interfaces.

**Why not use a wallet scanner?** A scanner reports holdings. ExitMap reports position-specific exit constraints, maturity, caller ownership and lockup timing.

**Does it scan every token and NFT?** No. Existing wallet scanners already do that. ExitMap links to them.

**Can it recover a social-login account?** No. It cannot recover credentials or bypass a contract's owner checks. It helps users understand which positions need attention and prepare evidence for official support.

**Why show an uncertainty window?** The public sunset notice gives 31 December 2026 but not an exact hour or timezone. Positions inside the boundary window are marked uncertain rather than guessed safe.

**Why two networks?** Onyx / Test17 is the hackathon testnet. Mainnet is where real user positions live. The realm detects and labels the network from the chain runtime and never treats testnet state as mainnet state.
