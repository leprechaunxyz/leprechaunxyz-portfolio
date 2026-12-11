# ExitMap

**A read-only GnoSwap account exit planner for the Adena / GnoSwap Social Login sunset.**

Enter a public Gno address in the deployed realm to see Launchpad deposits, governance lockups and withdrawals, LP handoff guidance, and a copyable support summary.

> ExitMap never asks for a seed phrase or private key. It cannot sign, transfer, unlock, or recover assets.

## Why this exists

Adena announced that Social Login support would be discontinued by the end of 2026. GnoSwap's notice specifies 31 December 2026 and tells users to move liquid tokens through Portfolio → Send. That instruction does not, by itself, explain every app-specific position and caller-bound withdrawal.

ExitMap focuses on the parts that a generic wallet scanner does not resolve:

- Launchpad deposits whose original depositor must collect after maturity.
- Governance delegations and live undelegation lockup / withdrawal windows.
- LP exit checkpoints whose rewards remain payable to the original owner.
- A support-ready summary of unresolved public on-chain positions.

## Current implementation

- Gno-native Render realm importing the deployed Onyx GnoSwap Launchpad and Gov Staker proxy packages.
- Public-address-only route. No wallet connection or credentials.
- Launchpad deposit scan paginated in 25-ID windows; missing IDs are skipped.
- Live Gov Staker undelegation lockup and per-delegation withdrawal records.
- Conservative sunset uncertainty window: 2026-12-30 10:00 UTC through 2027-01-01 12:00 UTC.
- Existing LP and wallet tools are linked rather than duplicated.
- Claimable governance rewards are shown only when the on-chain getter returns them. Launchpad accrued reward amounts are intentionally not estimated because the legacy accumulated-reward field is not a reliable current claimable amount.

## Deployment

The module path in gnomod.toml is a build namespace. Before deployment, replace the namespace segment with the deployer's public Onyx namespace.

~~~sh
gno fmt -w .
gno lint ./...
gno test ./...
~~~

Deploy the package to Onyx with the owner's local Gno signer. The signer must never be shared with this project or pasted into ChatGPT.

After deployment, open the realm's empty route for instructions, then use:

- /g1... — account overview
- /g1.../deposits/from/26 — next 25 Launchpad deposit IDs
- /g1.../governance — governance detail

## Contract evidence

The integration was audited against the Onyx chain export at commit:

gnolang/tx-exports@1455bd0cbea4b6c0da65365b0a61c50e12be6953

See docs/contract-audit.md.

## Competitive boundary

ExitMap is not another generic wallet scanner or LP dashboard:

- gno.tools Wallet Scanner covers native tokens, GRC20s and supported NFT collections.
- Gno.Observer exposes wallet holdings and transaction history.
- GnoSwap gsdash provides LP-position inventory.
- GnoSwap Portfolio → Send is the official liquid-token migration route.

ExitMap owns the missing cross-position exit decision: Launchpad maturity, caller-bound governance cooldowns, LP exit-reward ownership and support escalation in one report.

## Limitations

- The hackathon deployment target is Onyx. Do not mix Onyx state with mainnet data.
- The cutoff's exact hour and timezone are unpublished. Dates in the uncertainty window are not treated as definitely before or after the sunset.
- Launchpad scan coverage is explicit and bounded. A page with no matches is not proof that no deposits exist outside that page.
- LP inventory is delegated to gsdash; ExitMap does not duplicate it.
- Static analysis of contract behavior is not a guarantee of recovery or asset safety.
- The Gno realm must be compiled, tested and deployed by the owner before this is a working public product. A source commit alone is not a live deployment.

## Hackathon checklist

- [ ] Replace the module namespace with the deployer's public Onyx namespace.
- [ ] Run pinned Gno formatter, linter and tests.
- [ ] Verify a non-empty account and an empty account against Onyx.
- [ ] Deploy the realm to Onyx.
- [ ] Record the deployed realm URL.
- [ ] Capture a short demo showing both account states and the safety boundary.
