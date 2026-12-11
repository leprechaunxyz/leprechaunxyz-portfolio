# Onyx contract evidence and API boundary

**Network:** Onyx testnet, chain ID onyx-1  
**Pinned export source:** gnolang/tx-exports commit 6082a8408c45aed9a62c97fb599b778bb96b722f  
**RPC:** https://rpc.onyx.testnets.gno.land:443

This document records the public proxy API used by SafeExit. Recheck the pinned commit against the current Onyx export before submission.

## Imports

- gno.land/r/gnoswap/launchpad
- gno.land/r/gnoswap/gov/staker
- gno.land/r/gnoswap/gns
- gno.land/r/gnoswap/gov/xgns

## Launchpad

- GetCurrentDepositId() returns the current numeric deposit ID.
- GetDeposit(depositID string) returns a Deposit value and error.
- Deposit.IsDepositor(address) and Deposit.Depositor() identify the recorded owner.
- Deposit.ProjectID(), Tier(), DepositAmount(), EndTime(), WithdrawnTime() expose the relevant fields.
- GetProjectName(projectID string) resolves the project name.
- The proxy does not expose an enumerable deposit-owner tree. SafeExit scans bounded numeric ID pages and filters by IsDepositor.
- There is no early-withdrawal or deposit-owner transfer method exposed by the proxy. A deposit whose maturity is beyond the sunset window must be treated as tied to the original address.

## Governance staker

- GetUnDelegationLockupPeriod() returns the live lockup duration in seconds.
- GetDelegatorDelegations(address) returns a read-only tree keyed by delegatee; values are delegation ID slices.
- GetDelegations() returns a read-only global tree keyed by decimal delegation ID. The cloned values are *staker.Delegation.
- Delegation accessors include ID(), DelegateFrom(), DelegateTo(), TotalDelegatedAmount(), UnDelegatedAmount(), CollectedAmount().
- GetDelegationWithdrawCount(id) and GetDelegationWithdraws(id, offset, limit) read withdrawal history.
- GetCollectableWithdrawAmount(id) reads the amount currently collectable.
- GetClaimableRewardByAddress(address) returns GNS emission rewards, protocol-fee amounts and an error.
- There is no GetDelegation(id) proxy getter. SafeExit resolves records through the read-only tree.

## Token balances

- gns.BalanceOf(address) returns GNS base units.
- xgns.BalanceOf(address) returns xGNS base units.
- Both use six decimals on Onyx. The xGNS proxy exposes `BalanceOf`, `TotalSupply`, `Mint` and `Burn`; mint/burn are restricted to Gov Staker, and there is no public user transfer method. SafeExit displays xGNS as governance accounting state, not liquid/movable funds.

## Reward and LP limitations

- Launchpad RewardState.AccumulatedRewardAmount is a legacy field. SafeExit does not derive a current claimable amount from it.
- LP UnStakeToken returns the NFT and creates an exit checkpoint without paying rewards. CollectReward, CollectEmissionReward and CollectExternalIncentiveReward can collect the checkpoint permissionlessly, but the payout remains pinned to the original owner.
- SafeExit links to the existing gsdash LP inventory instead of duplicating it.

## Cutoff uncertainty

The Social Login announcement specifies 31 December 2026 without an hour or timezone. The conservative uncertainty envelope is 30 December 2026 10:00 UTC through 1 January 2027 12:00 UTC. Governance's latest safe undelegation start is computed from the earliest boundary, the live lockup period, and a 24-hour buffer. This is a planning estimate, not an official shutdown schedule.
