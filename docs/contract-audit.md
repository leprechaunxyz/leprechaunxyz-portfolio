# GnoSwap contract audit

**Source snapshot:** gnolang/tx-exports commit 6082a8408c45aed9a62c97fb599b778bb96b722f (updated 11 December 2026).

The Onyx / Test17 and mainnet exports expose the same GnoSwap Launchpad, Gov Staker and LP-staker APIs used by ExitMap. The repository therefore maintains one source file and validates it against both chain export snapshots.

This is a focused integration audit, not an audit of the entire GnoSwap protocol.

## Launchpad

Sources:
- [Onyx Launchpad proxy](https://github.com/gnolang/tx-exports/blob/6082a8408c45aed9a62c97fb599b778bb96b722f/onyx.gno.land/extracted/r/gnoswap/launchpad/getter.gno)
- [Onyx Launchpad v2 getter](https://github.com/gnolang/tx-exports/blob/6082a8408c45aed9a62c97fb599b778bb96b722f/onyx.gno.land/extracted/r/gnoswap/launchpad/v2/getter.gno)
- [Onyx deposit type](https://github.com/gnolang/tx-exports/blob/6082a8408c45aed9a62c97fb599b778bb96b722f/onyx.gno.land/extracted/r/gnoswap/launchpad/deposit.gno)
- [Mainnet Launchpad proxy](https://github.com/gnolang/tx-exports/blob/6082a8408c45aed9a62c97fb599b778bb96b722f/mainnet.gno.land/extracted/r/gnoswap/launchpad/getter.gno)
- [Mainnet Launchpad v2 getter](https://github.com/gnolang/tx-exports/blob/6082a8408c45aed9a62c97fb599b778bb96b722f/mainnet.gno.land/extracted/r/gnoswap/launchpad/v2/getter.gno)

Verified API facts:
- GetCurrentDepositId() returns the allocated deposit counter.
- GetDeposit(string) returns a Deposit value and an error on both networks.
- The depositor is checked with Deposit.IsDepositor(address). There is no deposit-owner transfer method in the reviewed public proxy.
- Deposit accessors include ID(), ProjectID(), Tier(), DepositAmount(), EndTime(), and IsWithdrawn().
- Project names are resolved with GetProjectName(projectID).
- CollectDepositGns checks the original depositor and requires the tier to have ended.
- GNS uses six decimal places in the audited package version.

Important limitation:
- The legacy RewardState.AccumulatedRewardAmount field is not a reliable current accrued-reward balance. ExitMap does not calculate or display a fabricated pending Launchpad reward.

## Governance Staker

Sources:
- [Onyx Gov Staker getters](https://github.com/gnolang/tx-exports/blob/6082a8408c45aed9a62c97fb599b778bb96b722f/onyx.gno.land/extracted/r/gnoswap/gov/staker/getters.gno)
- [Onyx Gov Staker proxy](https://github.com/gnolang/tx-exports/blob/6082a8408c45aed9a62c97fb599b778bb96b722f/onyx.gno.land/extracted/r/gnoswap/gov/staker/proxy.gno)
- [Mainnet Gov Staker getters](https://github.com/gnolang/tx-exports/blob/6082a8408c45aed9a62c97fb599b778bb96b722f/mainnet.gno.land/extracted/r/gnoswap/gov/staker/getters.gno)
- [Mainnet Gov Staker proxy](https://github.com/gnolang/tx-exports/blob/6082a8408c45aed9a62c97fb599b778bb96b722f/mainnet.gno.land/extracted/r/gnoswap/gov/staker/proxy.gno)

Verified API facts on both networks:
- GetUnDelegationLockupPeriod() reads the live lockup in seconds.
- GetDelegatorDelegations(address) returns a read-only tree keyed by delegatee; each value contains delegation IDs.
- GetDelegations() returns a read-only tree keyed by decimal delegation ID. ExitMap reads these trees; it does not call a nonexistent GetDelegation(id) getter.
- GetDelegationWithdrawCount(id), GetDelegationWithdraws(id, offset, count), and GetCollectableWithdrawAmount(id) expose withdrawal history and collectable totals.
- GetClaimableRewardByAddress(address) exposes claimable GNS emission and protocol-fee token amounts.

## LP staker exit checkpoint

Sources:
- [Onyx staker proxy](https://github.com/gnolang/tx-exports/blob/6082a8408c45aed9a62c97fb599b778bb96b722f/onyx.gno.land/extracted/r/gnoswap/staker/proxy.gno)
- [Onyx staker implementation](https://github.com/gnolang/tx-exports/blob/6082a8408c45aed9a62c97fb599b778bb96b722f/onyx.gno.land/extracted/r/gnoswap/staker/v1/staker.gno)
- [Mainnet staker proxy](https://github.com/gnolang/tx-exports/blob/6082a8408c45aed9a62c97fb599b778bb96b722f/mainnet.gno.land/extracted/r/gnoswap/staker/proxy.gno)
- [Mainnet staker implementation](https://github.com/gnolang/tx-exports/blob/6082a8408c45aed9a62c97fb599b778bb96b722f/mainnet.gno.land/extracted/r/gnoswap/staker/v1/staker.gno)

Verified behavior on both networks:
- Only the recorded depositor can call UnStakeToken.
- UnStakeToken returns the LP NFT to its original owner and records an exit checkpoint; it does not settle the checkpoint reward during the unstake call.
- CollectReward, CollectEmissionReward and CollectExternalIncentiveReward can collect checkpoint rewards permissionlessly.
- The checkpoint's reward recipient remains the original owner recorded at unstake. The NFT can be transferred after unstaking, but rewards paid to the old address still need to be moved from that address.
- Mainnet gsdash is at [gno.land/r/moul/x/gsdash/v0](https://gno.land/r/moul/x/gsdash/v0). The Onyx export contains an address-namespaced copy at [onyx.testnets.gno.land/r/g1magld5ptgzaktqcexxq0pgq5lmdf0kz6re8hlv/x/gsdash/v0](https://onyx.testnets.gno.land/r/g1magld5ptgzaktqcexxq0pgq5lmdf0kz6re8hlv/x/gsdash/v0). Both are community dashboards whose source README marks them experimental and unaudited. ExitMap links to them rather than duplicating the full LP inventory. The Onyx copy's source still uses the mainnet `moul` path in its pagination constant, so verify its next-page route before relying on a multi-page scan.

## Cutoff handling

The public notices specify 31 December 2026 but do not state the exact hour or timezone. ExitMap therefore treats 30 December 2026 10:00 UTC through 1 January 2027 12:00 UTC as an uncertainty window. Maturities strictly before the earliest boundary are classified before; maturities strictly after the latest boundary are classified after; all values inside or on the boundaries require confirmation.

The governance planning date is earliest possible cutoff minus the live undelegation lockup minus 24 hours. It is labelled as a planning estimate, not a guarantee.

## Network safety

- Onyx / Test17 uses chain ID onyx-1.
- Gno.land mainnet uses chain ID gnoland-1.
- The realm detects its runtime chain ID, labels reports accordingly and rejects unsupported networks.
- Testnet state is never presented as mainnet state.
