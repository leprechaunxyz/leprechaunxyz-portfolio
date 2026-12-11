# SafeExit demo runbook

## 3-minute judging demo

1. Open the static SafeExit entry page. Point out the Onyx Testnet and read-only label.
2. Enter a public Onyx address with a known Launchpad deposit or governance delegation.
3. Show the account summary: GNS/xGNS balances, live undelegation lockup, and conservative deadline.
4. Open the latest Launchpad page. Show deposit ID, recorded owner match, project, tier, principal, maturity and withdrawal state.
5. Open governance. Show the delegation records, live lockup, pending withdrawals and claimable reward query.
6. Explain same-address continuity: a new address cannot automatically control a locked deposit or receive rewards already assigned to the old address.
7. Show the safety boundary: no seed phrase, private key, wallet connection, signing or asset movement.
8. Show the source and the Gno test workflow. Demonstrate that the Gno realm is the primary application, not merely a JavaScript RPC wrapper.

## Demo account selection

Use a public Onyx address with real test positions, obtained through a documented GnoSwap testnet action or supplied by the owner. Do not invent sample balances or present mainnet data as Onyx data. If no non-empty test address is available, use an empty address only to demonstrate the empty-state and clearly label the limitation; do not claim the position scanner has been validated.

## Judge questions

- Why not just use a wallet scanner? Generic scanners show balances; SafeExit explains time-locked Launchpad deposits, governance cooldowns, and original-address reward ownership.
- Can it move funds? No. It is read-only and deliberately avoids custody and signing.
- What happens to deposits that mature after the cutoff? The tool does not claim they can be transferred. The user must preserve access to the original address and confirm wallet export support.
- Is the shutdown time exact? No. The official notice says 31 December without a timezone; the tool marks the boundary as uncertain.
- Does it scan LP NFTs? No. It links to the existing gsdash dashboard and explains original-owner checkpoint rewards rather than duplicating the scanner.
