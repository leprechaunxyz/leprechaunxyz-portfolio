package safeexit

import (
	"gno.land/p/nt/ufmt/v0"
	"strconv"
	"strings"
	"time"

	"gno.land/r/gnoswap/gns"
	"gno.land/r/gnoswap/gov/staker"
	"gno.land/r/gnoswap/gov/xgns"
	"gno.land/r/gnoswap/launchpad"
)

const (
	realmPath = "gno.land/r/g1youraddress/safeexit"
	sunsetEarliestUTC int64 = 1798624800
	sunsetLatestUTC int64 = 1798804800
	governanceBufferSeconds int64 = 86400
	depositPageSize int64 = 25
	maxWithdrawalsPerDelegation = 25
)

func formatAmount(amount int64) string {
	sign := ""
	if amount < 0 {
		sign = "-"
		amount = -amount
	}
	fraction := strconv.FormatInt(amount%1000000, 10)
	for len(fraction) < 6 {
		fraction = "0" + fraction
	}
	return sign + strconv.FormatInt(amount/1000000, 10) + "." + fraction
}

func formatDate(timestamp int64) string {
	if timestamp <= 0 {
		return "Not available"
	}
	return time.Unix(timestamp, 0).UTC().Format("2006-01-02 15:04 UTC")
}

func formatDuration(seconds int64) string {
	if seconds < 0 {
		seconds = 0
	}
	days := seconds / 86400
	hours := (seconds % 86400) / 3600
	minutes := (seconds % 3600) / 60
	if days > 0 {
		return ufmt.Sprintf("%d days, %d hours", days, hours)
	}
	if hours > 0 {
		return ufmt.Sprintf("%d hours, %d minutes", hours, minutes)
	}
	return ufmt.Sprintf("%d minutes", minutes)
}

func safeUndelegationDeadline(lockupSeconds int64) int64 {
	return sunsetEarliestUTC - lockupSeconds - governanceBufferSeconds
}

func classifyDeposit(endTime, withdrawnTime int64) string {
	if withdrawnTime > 0 {
		return "WITHDRAWN"
	}
	if endTime <= 0 {
		return "MATURITY UNAVAILABLE — verify in GnoSwap"
	}
	if endTime < sunsetEarliestUTC {
		return "MATURITY BEFORE THE EARLIEST PLAUSIBLE CUTOFF"
	}
	if endTime <= sunsetLatestUTC {
		return "CUTOFF-TIME UNCERTAINTY — confirm with GnoSwap"
	}
	return "LOCKED BEYOND THE SUNSET WINDOW — preserve original-address access"
}

func parsePublicAddress(raw string) (address, bool) {
	addr := address(strings.TrimSpace(raw))
	if !addr.IsValid() {
		return address(""), false
	}
	return addr, true
}

func realmURL(path string) string {
	return ufmt.Sprintf("https://%s/%s", realmPath, strings.Trim(path, "/"))
}

func latestDepositPageStart(currentID int64) int64 {
	start := currentID - depositPageSize + 1
	if start < 1 {
		return 1
	}
	return start
}

func renderHome() string {
	return "# SafeExit\n\n" +
		"## Know what can move, what must mature, and what must stay.\n\n" +
		"A read-only GnoSwap migration-readiness report for accounts affected by the announced Social Login sunset on **31 December 2026**.\n\n" +
		"Enter a public Gno address in the SafeExit web app. SafeExit reads live Onyx GnoSwap contract state and reports:\n\n" +
		"- Launchpad deposits, principal, maturity dates and withdrawal state.\n" +
		"- Governance delegations, undelegation cooldowns and pending withdrawals.\n" +
		"- GNS and xGNS balances and claimable reward information.\n" +
		"- The conservative latest date to initiate an undelegation if you intend to collect before the earliest plausible sunset boundary.\n" +
		"- Positions that may remain locked to the original address beyond the announced sunset window.\n\n" +
		"## Important safety boundary\n\n" +
		"**Public address only. Never enter a seed phrase, private key, email, or social-login credential.** SafeExit cannot recover accounts, move assets, unlock deposits, or sign transactions.\n\n" +
		"For locked positions, preserving access to the **same original address** is critical. Do not assume a different wallet address can control an existing Launchpad deposit or receive rewards already assigned to the original owner.\n\n" +
		"## Cutoff handling\n\n" +
		"GnoSwap announced 31 December 2026 but did not publish an exact shutdown hour or timezone. SafeExit therefore treats **30 December 2026 10:00 UTC through 1 January 2027 12:00 UTC** as an uncertainty window. This is a conservative planning envelope, not an official shutdown schedule.\n\n" +
		"## What SafeExit does not replace\n\n" +
		"- [GnoSwap Portfolio](https://gnoswap.io/portfolio) for the official account and send flow.\n" +
		"- [Gno Tools](https://gno.tools/) for generic wallet/token inventory.\n" +
		"- [GnoSwap LP dashboard](https://gno.land/r/moul/x/gsdash) for LP-position details.\n\n" +
		"SafeExit focuses on the GnoSwap Launchpad and governance lockups that a generic token balance screen cannot explain."
}

func renderInvalidAddress(raw string) string {
	return ufmt.Sprintf("# SafeExit\n\n## Address not valid\n\nThe route segment %q is not a valid Gno address.\n\nReturn to the SafeExit entry page and enter a public address beginning with g1. The address is only used for read-only contract queries; no wallet connection is required.", raw)
}

func renderAccount(addr address) string {
	gnsBalance := gns.BalanceOf(addr)
	xgnsBalance := xgns.BalanceOf(addr)
	lockup := staker.GetUnDelegationLockupPeriod()
	safeDate := formatDate(safeUndelegationDeadline(lockup))
	currentDepositID := launchpad.GetCurrentDepositId()
	latestStart := latestDepositPageStart(currentDepositID)

	delegateeCount := 0
	userDelegations := staker.GetDelegatorDelegations(addr)
	if userDelegations != nil {
		delegateeCount = userDelegations.Size()
	}

	depositURL := realmURL(ufmt.Sprintf("%s/deposits/from/%d", addr.String(), latestStart))
	governanceURL := realmURL(ufmt.Sprintf("%s/governance", addr.String()))

	return ufmt.Sprintf("# SafeExit — Account readiness\n\n"+
		"**Network:** Onyx Testnet (onyx-1)\n"+
		"**Account:** %s\n\n"+
		"## Token balance snapshot\n\n"+
		"| Asset | On-chain balance |\n|---|---:|\n"+
		"| GNS | %s |\n"+
		"| xGNS | %s |\n\n"+
		"Balances are live contract reads in six-decimal base-unit formatting. GNS is a transferable token balance. xGNS is a governance accounting balance minted and burned by Gov Staker; the public xGNS proxy exposes no user transfer method, so do not count xGNS as movable funds. SafeExit does not transfer anything. Use the official GnoSwap account flow only for supported transferable assets after securing access to the original account.\n\n"+
		"## Time-critical governance plan\n\n"+
		"- **Live undelegation lockup:** %s\n"+
		"- **Conservative latest undelegation start:** **%s**\n"+
		"- The deadline uses the earliest plausible global-timezone cutoff and an additional 24-hour buffer. It applies only if you plan to undelegate and move principal to another address.\n"+
		"- This is a planning estimate, not the official shutdown time. Preserving access to the original address remains the priority.\n\n"+
		"## Your on-chain positions\n\n"+
		"- Launchpad deposit counter: %d. Open the latest bounded scan to identify deposits owned by this address.\n"+
		"- Governance delegatee entries: %d. Open the governance report for delegation IDs, pending withdrawals and reward reads.\n\n"+
		"[Open Launchpad deposit report](%s)\n\n"+
		"[Open governance and withdrawal report](%s)\n\n"+
		"## LP positions and exit checkpoints\n\n"+
		"SafeExit does not duplicate the existing LP dashboard. Review [GnoSwap LP positions](https://gno.land/r/moul/x/gsdash).\n\n"+
		"GnoSwap's staking flow returns the LP NFT when unstaking and creates an exit checkpoint. Checkpoint rewards are paid to the original owner address. The NFT may be transferable after unstaking, but rewards already assigned to the old address still need to be moved from that address. Preserve access to the original address until those rewards are settled.\n\n"+
		"## Migration sequence\n\n"+
		"1. Use the official wallet export flow to preserve control of the **same original Gno address** in a seed-phrase or Ledger-backed wallet. Confirm the resulting address before relying on it for locked positions.\n"+
		"2. Review each Launchpad maturity below. Deposits cannot be withdrawn before their tier ends.\n"+
		"3. If you intend to exit governance, initiate undelegation early enough to cover the live lockup plus the safety buffer.\n"+
		"4. Move liquid balances and collected rewards only after verifying the destination address and the wallet's official instructions.\n"+
		"5. Keep the original address accessible for any deposit, LP checkpoint, or reward that cannot be moved before the sunset window.\n\n"+
		"**Read-only report:** SafeExit never asks for credentials, signs transactions, or submits contract calls.",
		addr.String(), formatAmount(gnsBalance), formatAmount(xgnsBalance), formatDuration(lockup), safeDate,
		currentDepositID, delegateeCount, depositURL, governanceURL)
}

func renderDepositPage(addr address, requestedStart int64) string {
	currentID := launchpad.GetCurrentDepositId()
	if currentID <= 0 {
		return "# Launchpad deposits\n\nNo Launchpad deposit IDs are currently recorded by the Onyx proxy."
	}

	startID := requestedStart
	if startID <= 0 {
		startID = latestDepositPageStart(currentID)
	}
	if startID > currentID {
		startID = latestDepositPageStart(currentID)
	}
	endID := startID + depositPageSize - 1
	if endID > currentID {
		endID = currentID
	}

	report := ufmt.Sprintf("# Launchpad deposits\n\n"+
		"**Account:** %s  \n"+
		"**Network:** Onyx Testnet  \n"+
		"**Scan window:** deposit IDs %d–%d of %d\n\n"+
		"Each page scans at most 25 deposit IDs. Only deposits whose recorded depositor matches the supplied address are displayed. Missing IDs are skipped; this is not an indexer-based balance estimate.\n\n",
		addr.String(), startID, endID, currentID)
	matched := 0
	skipped := 0
	for id := startID; id <= endID; id++ {
		deposit, err := launchpad.GetDeposit(strconv.FormatInt(id, 10))
		if err != nil {
			skipped++
			continue
		}
		if !deposit.IsDepositor(addr) {
			continue
		}

		matched++
		projectID := deposit.ProjectID()
		projectName, projectErr := launchpad.GetProjectName(projectID)
		if projectErr != nil || projectName == "" {
			projectName = projectID
		}
		endTime := deposit.EndTime()
		withdrawnTime := deposit.WithdrawnTime()
		status := classifyDeposit(endTime, withdrawnTime)

		report += ufmt.Sprintf("### Deposit #%s — %s\n\n"+
			"- **Project:** %s (%s)\n"+
			"- **Tier:** %d days\n"+
			"- **GNS principal:** %s\n"+
			"- **Maturity:** %s\n"+
			"- **Withdrawal:** %s\n"+
			"- **Classification:** **%s**\n\n",
			deposit.ID(), projectName, projectID, deposit.Tier(), formatAmount(deposit.DepositAmount()),
			formatDate(endTime), formatDate(withdrawnTime), status)
	}

	if matched == 0 {
		report += "No deposits owned by this address were found in this 25-ID window. This does **not** prove the account has no deposits; use the older/newer page links to cover the remaining ID range.\n\n"
	}
	if skipped > 0 {
		report += ufmt.Sprintf("**Coverage warning:** %d deposit IDs returned read errors and were skipped. Treat this page as partial and retry before acting.\n\n", skipped)
	}
	if startID > 1 {
		previous := startID - depositPageSize
		if previous < 1 {
			previous = 1
		}
		report += ufmt.Sprintf("[← Older deposits](%s)  \n", realmURL(ufmt.Sprintf("%s/deposits/from/%d", addr.String(), previous)))
	}
	if endID < currentID {
		next := endID + 1
		report += ufmt.Sprintf("[Newer deposits →](%s)  \n", realmURL(ufmt.Sprintf("%s/deposits/from/%d", addr.String(), next)))
	}
	report += ufmt.Sprintf("\n[Back to account summary](%s)\n\n", realmURL(addr.String()))
	report += "## What the classifications mean\n\n" +
		"- **Maturity before the earliest plausible cutoff:** the tier ends before the conservative cutoff window. Verify that withdrawal is available in GnoSwap and complete it before the cutoff if you intend to move the principal.\n" +
		"- **Cutoff-time uncertainty:** maturity falls inside the range created by the unspecified shutdown timezone. Confirm the actual schedule with GnoSwap support.\n" +
		"- **Locked beyond the sunset window:** the contract does not expose an early-withdrawal or deposit-owner transfer path. Preserve access to the original address; do not assume the deposit can be moved.\n" +
		"- **Withdrawn:** the deposit record reports a withdrawal timestamp.\n\n" +
		"SafeExit reports contract state; it cannot withdraw deposits or transfer principal."
	return report
}

func renderGovernance(addr address) string {
	lockup := staker.GetUnDelegationLockupPeriod()
	safeDate := formatDate(safeUndelegationDeadline(lockup))
	userDelegations := staker.GetDelegatorDelegations(addr)
	allDelegations := staker.GetDelegations()

	report := ufmt.Sprintf("# Governance and undelegation report\n\n"+
		"**Account:** %s  \n"+
		"**Live undelegation lockup:** %s  \n"+
		"**Conservative latest undelegation start:** **%s**\n\n"+
		"The latest start date is calculated from the earliest plausible shutdown boundary, the current on-chain lockup period, and a 24-hour safety buffer. It is a planning estimate, not a protocol guarantee. If you preserve access to the same original address, you may not need to undelegate at all; this date matters only if you intend to move governance principal to a different address.\n\n",
		addr.String(), formatDuration(lockup), safeDate)

	delegationCount := 0
	withdrawalErrors := 0
	if userDelegations == nil || userDelegations.Size() == 0 {
		report += "No active delegatee-to-delegation index entries were found for this address. The rewards query below is still performed. If you recently undelegated, verify any pending withdrawal directly in GnoSwap.\n\n"
	} else {
		userDelegations.IterateByOffset(0, userDelegations.Size(), func(delegatee string, value any) bool {
			ids, ok := value.([]int64)
			if !ok {
				withdrawalErrors++
				return false
			}
			for _, id := range ids {
				entry := allDelegations.Get(strconv.FormatInt(id, 10))
				if entry == nil {
					withdrawalErrors++
					continue
				}
				delegation, ok := entry.(*staker.Delegation)
				if !ok || delegation == nil {
					withdrawalErrors++
					continue
				}
				if delegation.DelegateFrom().String() != addr.String() {
					continue
				}

				delegationCount++
				report += ufmt.Sprintf("## Delegation #%d\n\n"+
					"- **Delegatee:** %s\n"+
					"- **Active delegated amount:** %s token units\n"+
					"- **Amount in undelegation:** %s token units\n"+
					"- **Already collected:** %s token units\n"+
					"- **Currently collectable:** %s token units\n\n",
					delegation.ID(), delegation.DelegateTo().String(), formatAmount(delegation.TotalDelegatedAmount()),
					formatAmount(delegation.UnDelegatedAmount()), formatAmount(delegation.CollectedAmount()),
					formatAmount(staker.GetCollectableWithdrawAmount(id)))

				withdrawalCount := staker.GetDelegationWithdrawCount(id)
				if withdrawalCount == 0 {
					report += "No withdrawal records are attached to this delegation yet. If you choose to exit, an on-chain undelegation transaction must be initiated from the original account; SafeExit does not submit it.\n\n"
					continue
				}
				shown := withdrawalCount
				if shown > maxWithdrawalsPerDelegation {
					shown = maxWithdrawalsPerDelegation
				}
				withdrawals, err := staker.GetDelegationWithdraws(id, 0, shown)
				if err != nil {
					withdrawalErrors++
					report += "Withdrawal history could not be read for this delegation. Retry before acting.\n\n"
					continue
				}
				report += ufmt.Sprintf("### Withdrawal records (%d of %d)\n\n", len(withdrawals), withdrawalCount)
				for _, withdrawal := range withdrawals {
					status := "PENDING — confirm collectability in GnoSwap"
					if withdrawal.IsCollected() {
						status = "COLLECTED"
					} else if withdrawal.CollectableTime() > 0 && withdrawal.CollectableTime() < sunsetEarliestUTC {
						status = "EXPECTED TO BECOME COLLECTABLE BEFORE THE EARLIEST PLAUSIBLE CUTOFF"
					} else if withdrawal.CollectableTime() >= sunsetEarliestUTC && withdrawal.CollectableTime() <= sunsetLatestUTC {
						status = "CUTOFF-TIME UNCERTAINTY — confirm with GnoSwap"
					} else if withdrawal.CollectableTime() > sunsetLatestUTC {
						status = "MAY REMAIN LOCKED BEYOND THE SUNSET WINDOW"
					}
					report += ufmt.Sprintf("- **%s** — amount %s token units; created %s; collectable %s; collected %s token units.\n",
						status, formatAmount(withdrawal.UnDelegateAmount()), formatDate(withdrawal.UnDelegatedAt()),
						formatDate(withdrawal.CollectableTime()), formatAmount(withdrawal.CollectedAmount()))
				}
				report += "\n"
				if withdrawalCount > shown {
					report += ufmt.Sprintf("Only the first %d withdrawal records are shown. %d additional records require another page or direct GnoSwap review.\n\n", shown, withdrawalCount-shown)
				}
			}
			return false
		})
	}

	if delegationCount == 0 && userDelegations != nil && userDelegations.Size() > 0 {
		report += "No readable delegation records were resolved from the address index. The report is partial; do not treat this as proof that no governance position exists.\n\n"
	}
	if withdrawalErrors > 0 {
		report += ufmt.Sprintf("**Coverage warning:** %d governance entries or withdrawal histories could not be fully read. Retry and verify directly before acting.\n\n", withdrawalErrors)
	}

	emissionReward, protocolFees, rewardErr := staker.GetClaimableRewardByAddress(addr)
	report += "## Claimable rewards\n\n"
	if rewardErr != nil {
		report += "The claimable reward query returned an error. SafeExit will not estimate or fabricate a reward amount; verify in GnoSwap.\n\n"
	} else {
		report += ufmt.Sprintf("- **Claimable GNS emission:** %s GNS\n", formatAmount(emissionReward))
		if len(protocolFees) == 0 {
			report += "- **Protocol-fee rewards:** none reported by the live query.\n\n"
		} else {
			report += "- **Protocol-fee rewards:** amounts below are raw token base units; decimals vary by token path.\n"
			for tokenPath, amount := range protocolFees {
				report += ufmt.Sprintf("  - %s: %d base units\n", tokenPath, amount)
			}
			report += "\n"
		}
	}

	report += "## Safe governance exit sequence\n\n" +
		"1. Confirm the original account is backed up through the official wallet export flow.\n" +
		"2. If you intend to move governance principal, initiate undelegation from the original address early enough to cover the live lockup plus the safety buffer.\n" +
		"3. After the on-chain collectable time, use GnoSwap to collect the undelegated GNS to the original address.\n" +
		"4. Move liquid GNS only after confirming the destination and wallet instructions.\n" +
		"5. Keep the original address accessible until all withdrawals and rewards have been collected.\n\n" +
		"SafeExit is read-only. It does not call Undelegate, CollectUndelegatedGns, or any token-transfer method.\n\n"
	report += ufmt.Sprintf("[Back to account summary](https://gno.land/r/g1youraddress/safeexit/%s)\n", addr.String())
	return report
}

// Render is the public, read-only entry point for the SafeExit realm.
func Render(path string) string {
	route := strings.Trim(path, "/")
	if route == "" {
		return renderHome()
	}
	parts := strings.Split(route, "/")
	addr, ok := parsePublicAddress(parts[0])
	if !ok {
		return renderInvalidAddress(parts[0])
	}
	if len(parts) == 1 {
		return renderAccount(addr)
	}
	switch parts[1] {
	case "deposits":
		startID := int64(0)
		if len(parts) >= 4 && parts[2] == "from" {
			parsed, err := strconv.ParseInt(parts[3], 10, 64)
			if err != nil || parsed < 1 {
				return "Invalid deposit page. The start ID must be a positive integer."
			}
			startID = parsed
		}
		return renderDepositPage(addr, startID)
	case "governance":
		return renderGovernance(addr)
	default:
		return renderAccount(addr)
	}
}
