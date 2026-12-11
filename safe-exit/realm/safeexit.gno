package safeexit

import (
	"strconv"
	"strings"

	"gno.land/r/gnoswap/launchpad"
	"gno.land/r/gnoswap/gov/staker"
)

// ValidateAddress accepts only a syntactically valid Gno address.
// It never requests wallet access or signing.
func ValidateAddress(raw string) bool {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return false
	}
	return address(raw).IsValid()
}

// clampPageSize keeps each Launchpad query bounded.
func clampPageSize(limit int64) int64 {
	if limit < 1 {
		return 1
	}
	if limit > 25 {
		return 25
	}
	return limit
}

// LaunchpadReport scans a bounded descending window of numeric deposit IDs.
// cursor=0 starts at the latest allocated ID. The returned next cursor is
// explicit so callers cannot mistake a partial scan for a complete result.
// nowUnix is supplied by the caller and is shown as context, not trusted as
// consensus time.
func LaunchpadReport(rawAddress string, cursor int64, limit int64, nowUnix int64) string {
	if !ValidateAddress(rawAddress) {
		return "ERROR|invalid_gno_address"
	}

	owner := address(strings.TrimSpace(rawAddress))
	latest := launchpad.GetCurrentDepositId()
	total := launchpad.GetDepositCount()
	if cursor <= 0 || cursor > latest {
		cursor = latest
	}
	limit = clampPageSize(limit)
	start := cursor
	end := cursor - limit + 1
	if end < 1 {
		end = 1
	}

	report := "SAFEEXIT_LAUNCHPAD_V1\n"
	report += "network|onyx-1\n"
	report += "address|" + owner.String() + "\n"
	report += "latest_deposit_id|" + strconv.FormatInt(latest, 10) + "\n"
	report += "stored_deposit_count|" + strconv.Itoa(total) + "\n"
	report += "scan_from|" + strconv.FormatInt(start, 10) + "\n"
	report += "scan_to|" + strconv.FormatInt(end, 10) + "\n"
	report += "observed_at_unix|" + strconv.FormatInt(nowUnix, 10) + "\n"
	matches := 0

	for id := start; id >= end; id-- {
		deposit, err := launchpad.GetDeposit(strconv.FormatInt(id, 10))
		if err != nil {
			continue
		}
		if !deposit.IsDepositor(owner) {
			continue
		}

		matches++
		projectName, projectErr := launchpad.GetProjectName(deposit.ProjectID())
		if projectErr != nil || projectName == "" {
			projectName = "unknown"
		}
		status := "locked"
		if deposit.IsWithdrawn() {
			status = "withdrawn"
		} else if deposit.EndTime() <= nowUnix {
			status = "matured_not_confirmed_withdrawn"
		}
		report += "deposit|" + deposit.ID()
		report += "|" + deposit.ProjectID()
		report += "|" + projectName
		report += "|" + strconv.FormatInt(deposit.Tier(), 10)
		report += "|" + strconv.FormatInt(deposit.DepositAmount(), 10)
		report += "|" + strconv.FormatInt(deposit.EndTime(), 10)
		report += "|" + status + "\n"
	}

	next := end - 1
	report += "matches_in_page|" + strconv.Itoa(matches) + "\n"
	report += "next_cursor|" + strconv.FormatInt(next, 10) + "\n"
	if next <= 0 {
		report += "scan_complete|true\n"
	} else {
		report += "scan_complete|false\n"
	}
	report += "NOTE|Amounts are raw token base units. Tier is the contract-recorded value. Verify current UI denomination before display.\n"
	report += "SAFETY|Read-only data. SafeExit cannot unlock, withdraw, or transfer deposits.\n"
	return report
}

// GovernanceReport resolves the supplied address's own delegatee mappings,
// then reads only the corresponding delegation records and withdrawal data.
func GovernanceReport(rawAddress string) string {
	if !ValidateAddress(rawAddress) {
		return "ERROR|invalid_gno_address"
	}
	owner := address(strings.TrimSpace(rawAddress))
	lockup := staker.GetUnDelegationLockupPeriod()
	delegatorTree := staker.GetDelegatorDelegations(owner)
	report := "SAFEEXIT_GOVERNANCE_V1\n"
	report += "network|onyx-1\n"
	report += "address|" + owner.String() + "\n"
	report += "undelegation_lockup_seconds|" + strconv.FormatInt(lockup, 10) + "\n"

	if delegatorTree == nil || delegatorTree.Size() == 0 {
		report += "delegations|none\n"
	} else {
		delegations := staker.GetDelegations()
		count := 0
		delegatorTree.IterateByOffset(0, 30, func(delegatee string, _ any) bool {
			ids := staker.GetUserDelegationIDs(owner, address(delegatee))
			for _, id := range ids {
				if count >= 50 {
					return false
				}
				value, found := delegations.Get(strconv.FormatInt(id, 10))
				if !found {
					continue
				}
				delegation, ok := value.(*staker.Delegation)
				if !ok || delegation == nil {
					continue
				}
				count++
				report += "delegation|" + strconv.FormatInt(delegation.ID(), 10)
				report += "|" + delegation.DelegateTo().String()
				report += "|" + strconv.FormatInt(delegation.TotalDelegatedAmount(), 10)
				report += "|" + strconv.FormatInt(delegation.UnDelegatedAmount(), 10)
				report += "|" + strconv.FormatInt(delegation.CollectedAmount(), 10)
				report += "|" + strconv.FormatInt(staker.GetCollectableWithdrawAmount(id), 10) + "\n"

				withdraws := delegation.Withdraws()
				for _, withdrawal := range withdraws {
					report += "withdrawal|" + strconv.FormatInt(id, 10)
					report += "|" + strconv.FormatInt(withdrawal.UnDelegateAmount(), 10)
					report += "|" + strconv.FormatInt(withdrawal.CollectableTime(), 10)
					report += "|" + strconv.FormatInt(withdrawal.CollectedAmount(), 10)
					report += "|" + strconv.FormatBool(withdrawal.IsCollected()) + "\n"
				}
			}
			return true
		})
		report += "delegation_records|" + strconv.Itoa(count) + "\n"
		report += "delegation_scan_cap|50\n"
	}

	emission, protocolFees, err := staker.GetClaimableRewardByAddress(owner)
	if err == nil {
		report += "claimable_emission_raw|" + strconv.FormatInt(emission, 10) + "\n"
		report += "claimable_protocol_fee_token_count|" + strconv.Itoa(len(protocolFees)) + "\n"
	} else {
		report += "claimable_rewards|temporarily_unavailable\n"
	}
	report += "SAFETY|Read-only data. SafeExit never undelegates or collects funds.\n"
	return report
}

// Render is the package's public gnoweb entry point.
func Render(path string) string {
	return "# SafeExit\n\nRead-only GnoSwap migration readiness data.\n\n"
		+ "Enter a public Gno address in the SafeExit web app to inspect Launchpad deposits and governance state.\n\n"
		+ "This realm never requests private keys, never signs transactions, and never moves funds.\n\n"
		+ "Network: Onyx (onyx-1).\n"
}
