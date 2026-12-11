# SafeExit architecture

## Request flow

1. The static web entry page accepts a public Gno address only.
2. The page redirects to the SafeExit realm's Render route on Onyx.
3. The realm validates the address and performs read-only cross-realm calls to the deployed GnoSwap proxies.
4. The account page reads GNS/xGNS balances, the current Launchpad deposit counter and live governance lockup configuration.
5. Launchpad detail is scanned in bounded windows of 25 numeric deposit IDs and filtered by Deposit.IsDepositor(address).
6. Governance detail resolves the address-specific delegatee-to-ID index through the read-only global delegation tree, then reads bounded withdrawal histories.
7. The realm renders a Markdown report with classifications, evidence gaps, external handoffs and safety instructions.

## Trust boundaries

- No browser wallet SDK, wallet connection, account login, database, backend proxy, key storage, or signing.
- The only user input is a public Gno address.
- All position data is read from Onyx GnoSwap contract proxies; the generic wallet indexer is not used as a substitute for contract state.
- A failed query is surfaced as a coverage warning. Missing deposit IDs are skipped; non-not-found query errors are counted.
- The static page is a route launcher only. The Gno realm is the primary application and source of truth.
- The realm exposes only Render; it has no transaction-submission entry points.

## Data model

### Launchpad

- Current deposit counter from GetCurrentDepositId.
- Bounded page of IDs.
- GetDeposit(id) returns Deposit.
- Filter with Deposit.IsDepositor(address).
- Read project ID/name, tier days, principal, maturity timestamp and withdrawal timestamp.
- The proxy does not expose an enumerable depositor tree or early transfer path.

### Governance

- Read GetUnDelegationLockupPeriod dynamically.
- Read GetDelegatorDelegations(address), keyed by delegatee.
- Resolve IDs against GetDelegations(), keyed by decimal delegation ID.
- Read delegated/undelegated/collected totals and up to 25 withdrawal records per delegation.
- Read currently collectable amount and GetClaimableRewardByAddress.
- No guessed GetDelegation(id) proxy call.

## Cutoff model

The notice states 31 December 2026 but not an hour or timezone. The uncertainty envelope is the earliest and latest possible UTC boundary across global timezones:

- Earliest: 30 December 2026 10:00 UTC.
- Latest: 1 January 2027 12:00 UTC.

Any deposit maturity or withdrawal collection time within this interval is labeled uncertain. The latest conservative governance undelegation-start date is earliest cutoff minus the live lockup period minus 24 hours. It applies only if the user intends to move governance principal to another address; preserving access to the same original address may avoid the need to exit at all.

## Gas and response bounds

- Launchpad scans at most 25 deposit IDs per Render route.
- Governance withdrawal history is capped at 25 records per delegation.
- Governance is scoped to the requested address index, not the global delegation tree.
- No global deposit scan or full chain index is performed in one Render call.
- Measure actual Render gas and response size on Onyx before submission. Reduce page limits if needed.
