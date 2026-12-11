# GnoSwap contract audit

**Source snapshot:** gnolang/tx-exports commit 1455bd0cbea4b6c0da65365b0a61c50e12be6953.

The source snapshot contains both Onyx and mainnet exports. The public proxy API names used by ExitMap are present on both networks. ExitMap reads the contract state on the same chain where its realm is deployed.

This is a focused integration audit, not an audit of the entire GnoSwap protocol.

## Launchpad

Sources:
- [Onyx Launchpad proxy](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/onyx.gno.land/extracted/r/gnoswap/launchpad/proxy.gno)
- [Onyx Launchpad getters](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/onyx.gno.land/extracted/r/gnoswap/launchpad/getter.gno)
- [Onyx deposit value/accessors](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/onyx.gno.land/extracted/r/gnoswap/launchpad/deposit.gno)
- [Mainnet Launchpad getters](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/mainnet.gno.land/extracted/r/gnoswap/launchpad/getter.gno)
- [Mainnet Launchpad proxy](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/mainnet.gno.land/extracted/r/gnoswap/launchpad/proxy.gno)

Verified API facts:
- GetCurrentDepositId() returns the allocated deposit counter.
- GetDeposit(string) returns a Deposit value and an error.
- The depositor is checked with Deposit.IsDepositor(address) or read with Deposit.Depositor(). There is no GetDepositDepositor proxy getter.
- Deposit accessors include ID(), ProjectID(), Tier(), DepositAmount(), EndTime(), and IsWithdrawn().
- Project names are resolved with GetProjectName(projectID).
- CollectDepositGns checks the original depositor and requires the tier to have ended. The reviewed public proxy has no deposit-owner transfer method.
- GNS uses six decimal places on both networks.

Important limitation:
- The legacy RewardState.AccumulatedRewardAmount field is not a reliable current accrued-reward balance. ExitMap does not calculate or display a fabricated pending Launchpad reward.

## Governance Staker

Sources:
- [Onyx Gov Staker proxy](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/onyx.gno.land/extracted/r/gnoswap/gov/staker/proxy.gno)
- [Onyx getters](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/onyx.gno.land/extracted/r/gnoswap/gov/staker/getters.gno)
- [Mainnet Gov Staker proxy](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/mainnet.gno.land/extracted/r/gnoswap/gov/staker/proxy.gno)
- [Mainnet getters](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/mainnet.gno.land/extracted/r/gnoswap/gov/staker/getters.gno)
- [Delegation type](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/onyx.gno.land/extracted/r/gnoswap/gov/staker/delegation.gno)
- [Withdrawal type](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/onyx.gno.land/extracted/r/gnoswap/gov/staker/delegation_withdraw.gno)

Verified API facts:
- GetUnDelegationLockupPeriod() reads the live lockup in seconds.
- GetDelegatorDelegations(address) returns a read-only tree keyed by delegatee; each value contains delegation IDs.
- GetDelegations() returns a read-only tree keyed by decimal delegation ID. Read records from this tree; do not call a nonexistent GetDelegation(id) proxy getter.
- GetDelegationWithdrawCount(id), GetDelegationWithdraws(id, offset, count), and GetCollectableWithdrawAmount(id) expose withdrawal history and collectable totals.
- GetClaimableRewardByAddress(address) exposes claimable GNS emission and protocol-fee token amounts.

## LP staker exit checkpoint

Sources:
- [Onyx staker proxy](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/onyx.gno.land/extracted/r/gnoswap/staker/proxy.gno)
- [Onyx staker implementation](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/onyx.gno.land/extracted/r/gnoswap/staker/v1/staker.gno)
- [Mainnet staker proxy](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/mainnet.gno.land/extracted/r/gnoswap/staker/proxy.gno)

Verified behavior:
- UnStakeToken returns the LP NFT to its original owner and records an exit checkpoint. It does not settle rewards during the unstake call.
- CollectReward, CollectEmissionReward and CollectExternalIncentiveReward allow permissionless collection for an exit checkpoint and pay the owner pinned in that checkpoint.
- The NFT can be transferred after unstaking, but the checkpoint's reward recipient remains the original owner. The old address must therefore retain access long enough to move any rewards paid there.
- ExitMap links to the existing [gsdash position dashboard](https://gno.land/r/moul/x/gsdash/v0) instead of implementing another LP scanner.

## Cutoff handling

The public notices specify 31 December 2026 but do not state the exact hour or timezone. ExitMap therefore treats 30 December 2026 10:00 UTC through 1 January 2027 12:00 UTC as an uncertainty window. Maturities strictly before the earliest boundary are classified before; maturities strictly after the latest boundary are classified after; all values inside or on the boundaries require confirmation.

The governance planning date is earliest possible cutoff minus the live undelegation lockup minus 24 hours. It is labelled as a planning estimate, not a guarantee.

## Network safety

- Onyx testnet uses chain ID onyx-1.
- Gno.land mainnet uses chain ID gnoland-1.
- The realm detects its runtime chain ID and labels all reports accordingly.
- Unsupported chain IDs are refused. Testnet state is never presented as mainnet state.
