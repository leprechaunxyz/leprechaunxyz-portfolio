# Onyx GnoSwap contract audit

**Snapshot source:** gnolang/tx-exports commit 1455bd0cbea4b6c0da65365b0a61c50e12be6953.

This records the API boundary used by ExitMap. It is not an audit of the whole GnoSwap protocol.

## Launchpad

Sources:
- [Launchpad proxy](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/onyx.gno.land/extracted/r/gnoswap/launchpad/proxy.gno)
- [Launchpad getters](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/onyx.gno.land/extracted/r/gnoswap/launchpad/getter.gno)
- [Deposit value/accessors](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/onyx.gno.land/extracted/r/gnoswap/launchpad/deposit.gno)
- [Withdrawal implementation](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/onyx.gno.land/extracted/r/gnoswap/launchpad/v2/launchpad_withdraw.gno)

Verified API facts:
- GetCurrentDepositId() returns the allocated deposit counter.
- GetDeposit(string) returns a Deposit value and an error.
- The depositor is checked with Deposit.IsDepositor(address) or read with Deposit.Depositor(). There is no GetDepositDepositor proxy getter.
- Deposit accessors include ID(), ProjectID(), Tier(), DepositAmount(), EndTime(), and IsWithdrawn().
- Project names are resolved with GetProjectName(projectID).
- CollectDepositGns checks the original depositor and requires the tier to have ended. The reviewed public proxy has no deposit-owner transfer method.

Important limitation:
- The legacy RewardState.AccumulatedRewardAmount field is not a reliable current accrued-reward balance. ExitMap does not calculate or display a fabricated pending Launchpad reward.

## Governance Staker

Sources:
- [Gov Staker proxy](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/onyx.gno.land/extracted/r/gnoswap/gov/staker/proxy.gno)
- [Getters](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/onyx.gno.land/extracted/r/gnoswap/gov/staker/getters.gno)
- [Delegation type](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/onyx.gno.land/extracted/r/gnoswap/gov/staker/delegation.gno)
- [Withdrawal type](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/onyx.gno.land/extracted/r/gnoswap/gov/staker/delegation_withdraw.gno)

Verified API facts:
- GetUnDelegationLockupPeriod() reads the live lockup in seconds.
- GetDelegatorDelegations(address) returns a read-only tree keyed by delegatee; each value contains delegation IDs.
- GetDelegations() returns a read-only tree keyed by decimal delegation ID. Read records from this tree; do not call a nonexistent GetDelegation(id) proxy getter.
- GetDelegationWithdrawCount(id), GetDelegationWithdraws(id, offset, count), and GetCollectableWithdrawAmount(id) expose withdrawal history and collectable totals.
- GetClaimableRewardByAddress(address) exposes claimable GNS emission and protocol-fee token amounts.

## LP staker

The Onyx proxy's UnStakeToken returns the position NFT and records an exit checkpoint; it does not pay the checkpoint reward immediately. Checkpoint collection is permissionless, but the payout is pinned to the original owner captured at unstake. The NFT can be transferred after unstaking; rewards paid to the old address still need to be moved from that address.

ExitMap links to the existing [gsdash position dashboard](https://gno.land/r/moul/x/gsdash/v0) instead of implementing another LP scanner.

## Cutoff handling

The public notices specify 31 December 2026 but do not state the exact hour or timezone. ExitMap therefore treats 30 December 2026 10:00 UTC through 1 January 2027 12:00 UTC as an uncertainty window. Maturities strictly before the earliest boundary are classified before; maturities strictly after the latest boundary are classified after; all values inside or on the boundaries require confirmation.

The governance planning date is earliest possible cutoff minus the live undelegation lockup minus 24 hours. It is labelled as a planning estimate, not a guarantee.
