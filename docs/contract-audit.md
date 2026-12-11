# GnoSwap contract audit

**Source snapshot:** gnolang/tx-exports commit 1455bd0cbea4b6c0da65365b0a61c50e12be6953.

This records the API boundary used by ExitMap. It is not an audit of the whole GnoSwap protocol. The Test13 and mainnet proxy packages are not API-identical, so the repository maintains separate Gno source variants.

## Launchpad

Sources:
- [Test13 Launchpad proxy](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/test13.gno.land/extracted/r/gnoswap/launchpad/proxy.gno)
- [Test13 Launchpad getters](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/test13.gno.land/extracted/r/gnoswap/launchpad/getter.gno)
- [Test13 deposit type](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/test13.gno.land/extracted/r/gnoswap/launchpad/deposit.gno)
- [Mainnet Launchpad proxy](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/mainnet.gno.land/extracted/r/gnoswap/launchpad/proxy.gno)
- [Mainnet Launchpad getters](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/mainnet.gno.land/extracted/r/gnoswap/launchpad/getter.gno)

Verified API facts:
- GetCurrentDepositId() returns the allocated deposit counter.
- GetDeposit(string) returns a Deposit value on mainnet and a pointer on Test13; both expose the accessors used by ExitMap.
- The depositor is checked with Deposit.IsDepositor(address). Missing Test13 records can return a nil deposit, so the Test13 variant explicitly skips nil records.
- Deposit accessors include ID(), ProjectID(), Tier(), DepositAmount(), EndTime(), and IsWithdrawn().
- Project names are resolved with GetProjectName(projectID).
- CollectDepositGns checks the original depositor and requires the tier to have ended. The reviewed public proxy has no deposit-owner transfer method.
- GNS uses six decimal places in the audited package version.

Important limitation:
- The legacy RewardState.AccumulatedRewardAmount field is not a reliable current accrued-reward balance. ExitMap does not calculate or display a fabricated pending Launchpad reward.

## Governance Staker

### Test13 API

Sources:
- [Test13 Gov Staker proxy](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/test13.gno.land/extracted/r/gnoswap/gov/staker/proxy.gno)
- [Test13 getters](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/test13.gno.land/extracted/r/gnoswap/gov/staker/getters.gno)
- [Test13 delegation type](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/test13.gno.land/extracted/r/gnoswap/gov/staker/delegation.gno)
- [Test13 withdrawal type](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/test13.gno.land/extracted/r/gnoswap/gov/staker/delegation_withdraw.gno)

Test13 exposes GetDelegatorDelegateeCount(address), GetDelegatorDelegateeAddresses(address, offset, count), GetUserDelegationIDs(delegator, delegatee), and GetDelegation(id). The Test13 source uses these methods and applies bounded caps to delegatees, delegation IDs and withdrawal records.

### Mainnet API

Sources:
- [Mainnet Gov Staker proxy](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/mainnet.gno.land/extracted/r/gnoswap/gov/staker/proxy.gno)
- [Mainnet getters](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/mainnet.gno.land/extracted/r/gnoswap/gov/staker/getters.gno)

Mainnet exposes GetDelegatorDelegations(address) and GetDelegations() read-only trees. The mainnet source iterates those trees; it does not call the Test13-only GetDelegation(id) getter.

### Shared governance behavior

Both variants read GetUnDelegationLockupPeriod(), GetDelegationWithdrawCount(id), GetDelegationWithdraws(id, offset, count), GetCollectableWithdrawAmount(id), and GetClaimableRewardByAddress(address). The lockup is read live, never hard-coded.

## LP staker exit behavior differs by network

Sources:
- [Test13 staker proxy](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/test13.gno.land/extracted/r/gnoswap/staker/proxy.gno)
- [Test13 staker implementation](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/test13.gno.land/extracted/r/gnoswap/staker/v1/staker.gno)
- [Mainnet staker proxy](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/mainnet.gno.land/extracted/r/gnoswap/staker/proxy.gno)
- [Mainnet staker implementation](https://github.com/gnolang/tx-exports/blob/1455bd0cbea4b6c0da65365b0a61c50e12be6953/mainnet.gno.land/extracted/r/gnoswap/staker/v1/staker.gno)

- **Test13:** only the recorded depositor can call UnStakeToken. It invokes reward collection for pending internal GNS and external rewards before unstaking, then returns the LP NFT to the original owner. The user must inspect the transaction result and move any reward tokens paid to the original address separately. This Test13 demo does not claim to inventory LP positions.
- **Mainnet:** only the recorded depositor can call UnStakeToken. It records an exit checkpoint and returns the NFT to the original owner. CollectReward, CollectEmissionReward and CollectExternalIncentiveReward can collect checkpoint rewards; the payout remains pinned to the original owner captured at unstake. The NFT can be transferred after unstaking, but rewards paid to the old address still need to be moved from that address. The mainnet version links to [gsdash](https://gno.land/r/moul/x/gsdash/v0) instead of duplicating its LP inventory.

These differences are why the two network variants are kept separate.

## Cutoff handling

The public notices specify 31 December 2026 but do not state the exact hour or timezone. ExitMap therefore treats 30 December 2026 10:00 UTC through 1 January 2027 12:00 UTC as an uncertainty window. Maturities strictly before the earliest boundary are classified before; maturities strictly after the latest boundary are classified after; all values inside or on the boundaries require confirmation.

The governance planning date is earliest possible cutoff minus the live undelegation lockup minus 24 hours. It is labelled as a planning estimate, not a guarantee.

## Network safety

- Test13 uses chain ID test-13.
- Gno.land mainnet / Betanet uses chain ID gnoland1.
- The Test13 source only accepts test-13; the mainnet source only accepts gnoland1.
- Each deployment reads its own chain state. Testnet data is never presented as mainnet data.
