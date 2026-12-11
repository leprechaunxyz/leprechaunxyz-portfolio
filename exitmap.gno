package exitmap

import (
	"chain/runtime"
	runtimeunsafe "chain/runtime/unsafe"
	"strconv"
	"strings"
	"time"

	launchpad "gno.land/r/gnoswap/launchpad"
	staker "gno.land/r/gnoswap/gov/staker"
)

const (
	pageSize            = 50
	maxGovernanceRecords = 100
	gnsScale            = 1000000
	sunsetEarliestUTC   = 1798624800 // 2026-12-30 10:00 UTC.
	sunsetLatestUTC     = 1798804800 // 2027-01-01 12:00 UTC.
	safetyBufferSeconds = 86400
	launchpadSource     = "r/gnoswap/launchpad"
	governanceSource    = "r/gnoswap/gov/staker"
	gsdashSource        = "r/moul/x/gsdash/v0:"
	onyxGsdashSource    = "r/g1magld5ptgzaktqcexxq0pgq5lmdf0kz6re8hlv/x/gsdash/v0:"
	walletScannerSource = "https://gno.tools/wallet-scanner/"
	gnoswapSource       = "https://gnoswap.io"
)

type DepositStats struct {
	Total        int64
	Start        int64
	End          int64
	Matches      int
	Active       int
	HighAttention int
	Uncertain    int
	Matured      int
	ReadErrors   int
}

type GovernanceStats struct {
	Delegations          int
	ActiveDelegations   int
	PendingWithdrawals  int
	CollectableWithdrawals int
	CollectableDelegations int
	CollectableAmount   int64
	ClaimableEmission   int64
	ProtocolFeeTokens   int
	HasClaimableRewards     bool
	RewardDataAvailable     bool
	GovernanceDataIncomplete bool
	Urgent                  bool
}

// Render accepts a public address as the first route segment.
// Routes: /g1... ; /g1.../deposits/from/51 ; /g1.../governance.
// This realm is read-only and never requests credentials or submits transactions.
func Render(path string) string {
	if !supportedNetwork() {
		return "# Unsupported network\n\nExitMap supports Onyx / Test17 (onyx-1) and Gno.land mainnet (gnoland-1). This instance is connected to " + runtime.ChainID() + ".\n"
	}
	clean := strings.Trim(strings.TrimSpace(path), "/")
	if clean == "" {
		return renderLanding()
	}
	if clean == "report" || strings.HasPrefix(clean, "report?") {
		input := queryValue(clean, "address")
		if !validAddress(input) {
			return renderInvalidAddress()
		}
		return renderAccountReport(address(input), time.Now().Unix())
	}
	parts := strings.Split(clean, "/")
	if len(parts) == 0 || !validAddress(parts[0]) {
		return renderInvalidAddress()
	}
	owner := address(parts[0])
	now := time.Now().Unix()

	if len(parts) > 1 && parts[1] == "deposits" {
		start := int64(1)
		if len(parts) >= 4 && parts[2] == "from" {
			parsed, ok := parsePositiveInt(parts[3])
			if !ok {
				return renderInvalidPage()
			}
			start = parsed
		}
		report, _, _ := renderDeposits(owner, start)
		return pageHeader(owner, now) + report + safetyFooter()
	}
	if len(parts) > 1 && parts[1] == "governance" {
		report, _, _ := renderGovernance(owner, now)
		return pageHeader(owner, now) + report + safetyFooter()
	}

	return renderAccountReport(owner, now)
}

func renderAccountReport(owner address, now int64) string {
	deposits, depositPacket, depositStats := renderDeposits(owner, 1)
	governance, governancePacket, governanceStats := renderGovernance(owner, now)
	out := pageHeader(owner, now)
	out += renderReadinessSummary(owner, depositStats, governanceStats)
	out += "This report reads the GnoSwap contracts on the connected chain. It is a migration checklist, not a wallet recovery service.\n\n"
	out += deposits + governance + renderLPHandoff(owner) + renderLiquidHandoff()
	out += "## Support packet\n\n"
	out += "Copy the report text below into a GnoSwap support ticket if needed. It contains public on-chain data only. It is not an official ticket and does not guarantee recovery.\n\n"
	out += "~~~text\nEXITMAP SUPPORT SUMMARY\n"
	out += "Network: " + networkLabel() + "\n"
	out += "Public address: " + owner.String() + "\n"
	out += "Snapshot time: " + formatTime(now) + "\n"
	out += depositPacket + governancePacket + "~~~\n\n"
	return out + safetyFooter()
}

func renderLanding() string {
	out := "# ExitMap\n\n"
	out += "### Know what must move before Social Login ends.\n\n"
	out += "Inspect Launchpad deposits and governance withdrawals for any public Gno address. Paste it below to generate a read-only exit report.\n\n"
	out += "<gno-form path=\"report\">\n"
	out += "<gno-input name=\"address\" type=\"text\" placeholder=\"Public Gno address (g1...)\" required=\"true\" description=\"Public address only. Never enter a seed phrase or private key.\" />\n"
	out += "</gno-form>\n\n"
	out += "Connected network: " + networkLabel() + ". No wallet connection, private key, email, or social-login credential is required.\n\n"
	if runtime.ChainID() == "onyx-1" {
		out += "**Testnet notice:** this report reads Onyx testnet state. Use the mainnet instance for real Social Login holdings.\n\n"
	}
	out += "### What it checks\n\n"
	out += "- Launchpad deposits, owner, principal, tier and maturity date.\n"
	out += "- Governance delegations, undelegation lockups and pending withdrawal dates.\n"
	out += "- LP handoff guidance, including the original-owner reward checkpoint.\n"
	out += "- Links to existing tools for LP inventory and liquid token transfers.\n\n"
	out += "**Important:** the announced Social Login sunset is 31 December 2026, but the exact shutdown hour and timezone have not been published. Cutoff-day positions are therefore classified as uncertain.\n\n"
	return out + safetyFooter()
}

func renderInvalidAddress() string {
	return "# Address not recognised\n\nEnter a valid public Gno bech32 address beginning with g1. ExitMap checks its address checksum; this does not prove that the address has activity.\n\nNever enter a seed phrase, private key, password, or social-login credential.\n"
}

func renderInvalidPage() string {
	return "# Invalid page\n\nUse a positive deposit ID in the route /g1.../deposits/from/1.\n"
}

func pageHeader(owner address, now int64) string {
	out := "# ExitMap · Account report\n\n"
	out += "**Network:** " + networkLabel() + "  \n"
	out += "**Public address:** " + owner.String() + "  \n"
	out += "**Read at:** " + formatTime(now) + "\n\n"
	out += "> Read-only inspection. No transaction has been sent. All dates and balances are network-specific.\n\n"
	out += "[Account summary](" + routeURL(owner.String()) + ") · [Launchpad deposits](" + routeURL(owner.String()+"/deposits/from/1") + ") · [Governance](" + routeURL(owner.String()+"/governance") + ")\n\n"
	return out
}

func renderDeposits(owner address, start int64) (string, string, DepositStats) {
	total := launchpad.GetCurrentDepositId()
	if start < 1 {
		start = 1
	}
	out := "## 1. Launchpad deposits\n\n"
	out += "Source: [GnoSwap Launchpad proxy](" + chainURL(launchpadSource) + "). Each deposit is checked against its recorded depositor. The scan is bounded to 50 IDs per page; unreadable IDs are counted and surfaced.\n\n"
	packet := "Launchpad deposits requiring attention:\n"
	if total <= 0 {
		return out + "No Launchpad deposits have been allocated on this network yet.\n\n", packet + "None found.\n", DepositStats{Total: total}
	}
	if start > total {
		out += "This page starts after the current deposit counter. Current allocated ID: " + formatInt64(int64(total)) + ".\n\n"
		return out, packet + "No records in requested page.\n", DepositStats{Total: total, Start: start, End: total}
	}

	end := start + pageSize - 1
	if end > total {
		end = total
	}
	stats := DepositStats{Total: total, Start: start, End: end}
	matches := 0
	active := 0
	for id := start; id <= end; id++ {
		deposit, err := launchpad.GetDeposit(formatInt64(int64(id)))
		if err != nil {
			stats.ReadErrors++
			continue
		}
		if !deposit.IsDepositor(owner) {
			continue
		}
		matches++
		stats.Matches++
		projectName := deposit.ProjectID()
		name, nameErr := launchpad.GetProjectName(deposit.ProjectID())
		if nameErr == nil && name != "" {
			projectName = safeText(name)
		}
		state := "ACTIVE — not withdrawn"
		maturity := sunsetClassification(deposit.EndTime())
		if deposit.IsWithdrawn() {
			state = "WITHDRAWN"
			maturity = "Historical record"
		} else {
			active++
			if deposit.EndTime() <= time.Now().Unix() {
				state = "MATURED — original depositor should verify withdrawal"
				stats.Matured++
			}
			stats.Active++
			if deposit.EndTime() > sunsetLatestUTC {
				stats.HighAttention++
			} else if deposit.EndTime() >= sunsetEarliestUTC {
				stats.Uncertain++
			}
			packet += "- Deposit #" + deposit.ID() + " | " + projectName
			packet += " | tier " + formatInt64(int64(deposit.Tier())) + " days"
			packet += " | " + formatGNS(deposit.DepositAmount())
			packet += " | maturity " + formatTime(deposit.EndTime())
			packet += " | " + maturity + "\n"
		}
		out += "### Deposit #" + deposit.ID() + " · " + projectName + "\n\n"
		out += "- **Principal:** " + formatGNS(deposit.DepositAmount()) + "\n"
		out += "- **Tier:** " + formatInt64(int64(deposit.Tier())) + " days\n"
		out += "- **Maturity:** " + formatTime(deposit.EndTime()) + "\n"
		out += "- **Sunset comparison:** " + maturity + "\n"
		out += "- **State:** " + state + "\n\n"
		if !deposit.IsWithdrawn() && deposit.EndTime() <= time.Now().Unix() {
			out += "> **Action required:** this deposit is mature and has not been withdrawn. Only the recorded depositor can collect it. Use the official GnoSwap Launchpad flow while the original account remains accessible.\n\n"
		}
		if !deposit.IsWithdrawn() && deposit.EndTime() > sunsetLatestUTC {
			out += "> **High attention:** this deposit matures after the widest possible interpretation of the announced sunset window. The public Launchpad contract requires the original depositor to collect it and exposes no deposit-owner transfer method. Preserve access to the original account and contact GnoSwap support. ExitMap cannot move this deposit.\n\n"
		} else if !deposit.IsWithdrawn() && deposit.EndTime() >= sunsetEarliestUTC {
			out += "> **Timing uncertain:** this maturity falls inside the possible global-timezone cutoff window. Confirm the exact shutdown time with GnoSwap support.\n\n"
		}
	}
	if matches == 0 && stats.ReadErrors > 0 {
		out += "No matching deposits were readable in this ID range; unreadable IDs remain unverified.\n\n"
	} else if matches == 0 {
		out += "No deposits owned by this address were found in IDs " + formatInt64(int64(start)) + "–" + formatInt64(int64(end)) + ". This is only this page's scan window, not proof that the address has no deposits elsewhere in the full range.\n\n"
	}
	out += "**Scan coverage:** IDs " + formatInt64(int64(start)) + "–" + formatInt64(int64(end)) + " of " + formatInt64(int64(total)) + ". Matching records: " + formatInt64(int64(matches)) + "; active: " + formatInt64(int64(active)) + ".\n\n"
	if stats.ReadErrors > 0 {
		out += "> **Incomplete deposit reads:** " + formatInt64(int64(stats.ReadErrors)) + " deposit IDs could not be read. Verify the address directly in GnoSwap before treating this page as complete.\n\n"
		packet += "Warning: " + formatInt64(int64(stats.ReadErrors)) + " deposit IDs could not be read.\n"
	}
	if end < total {
		nextRoute := owner.String() + "/deposits/from/" + formatInt64(int64(end+1))
		out += "[Continue scanning the next 50 deposit IDs](" + routeURL(nextRoute) + ")\n\n"
	}
	out += "No Launchpad accrued-reward amount is estimated here. The legacy accumulated-reward field is not a reliable live claimable balance. Verify project-token amounts in GnoSwap itself.\n\n"
	if active == 0 && matches == 0 {
		packet += "No matching active deposits found in this scanned ID window. Coverage: " + formatInt64(int64(start)) + "–" + formatInt64(int64(end)) + " of " + formatInt64(int64(total)) + ".\n"
	} else if active == 0 {
		packet += "No active deposits in this scanned window.\n"
	}
	return out, packet, stats
}

func renderGovernance(owner address, now int64) (string, string, GovernanceStats) {
	out := "## 2. Governance exit plan\n\n"
	out += "Source: [GnoSwap Gov Staker proxy](" + chainURL(governanceSource) + "). The lockup is read live from the contract; it is not hard-coded.\n\n"
	packet := "Governance delegations and withdrawals:\n"
	stats := GovernanceStats{}
	latestSafe := int64(0)
	lockup := staker.GetUnDelegationLockupPeriod()
	out += "- **Current undelegation lockup:** " + formatDuration(lockup) + " (" + formatInt64(int64(lockup)) + " seconds).\n"
	if lockup > 0 {
		latestSafe = sunsetEarliestUTC - lockup - safetyBufferSeconds
		out += "- **Conservative latest undelegation date:** " + formatTime(latestSafe) + ". This uses the earliest possible sunset boundary and a 24-hour buffer; it is a planning estimate, not a guarantee.\n"
		if now > latestSafe {
			out += "- **Timing:** this conservative planning date has passed. Contact GnoSwap support immediately; ExitMap cannot accelerate a lockup.\n"
		} else {
			out += "- **Timing:** " + formatDuration(latestSafe-now) + " remain before the conservative planning date.\n"
		}
	} else {
		out += "- **Planning date:** unavailable because the live lockup value is not positive.\n"
	}
	out += "\n"

	delegatorTree := staker.GetDelegatorDelegations(owner)
	if delegatorTree == nil || delegatorTree.Size() == 0 {
		out += "No governance delegations were returned for this address.\n\n"
		packet += "No delegations returned.\n"
	} else {
		allDelegations := staker.GetDelegations()
		found := 0
		if allDelegations == nil {
			stats.GovernanceDataIncomplete = true
			out += "Delegation records could not be loaded from the contract index.\n\n"
			packet += "Warning: delegation records could not be loaded.\n"
		} else {
		treeSize := delegatorTree.Size()
		if treeSize > maxGovernanceRecords {
			treeSize = maxGovernanceRecords
			stats.GovernanceDataIncomplete = true
		}
		// ReadOnlyTree stops only when the callback returns true; false visits the next delegatee.
		processedDelegations := 0
		processedWithdrawals := 0
		delegatorTree.IterateByOffset(0, treeSize, func(delegatee string, rawIDs any) bool {
			ids, ok := rawIDs.([]int64)
			if !ok {
				stats.GovernanceDataIncomplete = true
				return false
			}
			if len(ids) > maxGovernanceRecords {
				ids = ids[:maxGovernanceRecords]
				stats.GovernanceDataIncomplete = true
			}
			for _, id := range ids {
				if processedDelegations >= maxGovernanceRecords {
					stats.GovernanceDataIncomplete = true
					return true
				}
				processedDelegations++
				raw := allDelegations.Get(formatInt64(int64(id)))
				if raw == nil {
					stats.GovernanceDataIncomplete = true
					continue
				}
				delegation, ok := raw.(*staker.Delegation)
				if !ok || delegation.DelegateFrom().String() != owner.String() {
					stats.GovernanceDataIncomplete = true
					continue
				}
				found++
				stats.Delegations++
				if delegation.TotalDelegatedAmount() > 0 {
					stats.ActiveDelegations++
				}
				out += "### Delegation #" + formatInt64(int64(id)) + "\n\n"
				out += "- **Delegatee:** " + safeText(delegatee) + "\n"
				out += "- **Active delegated:** " + formatGNS(delegation.TotalDelegatedAmount()) + "\n"
				out += "- **Undelegated, not yet fully collected:** " + formatGNS(delegation.UnDelegatedAmount()-delegation.CollectedAmount()) + "\n"
				out += "- **Already collected:** " + formatGNS(delegation.CollectedAmount()) + "\n"
				collectable := staker.GetCollectableWithdrawAmount(id)
				stats.CollectableAmount += collectable
				if collectable > 0 {
					stats.CollectableDelegations++
				}
				out += "- **Collectable now:** " + formatGNS(collectable) + "\n\n"
				packet += "- Delegation #" + formatInt64(int64(id)) + " to " + safeText(delegatee)
				packet += " | active " + formatGNS(delegation.TotalDelegatedAmount())
				packet += " | collectable now " + formatGNS(collectable) + "\n"

				withdrawCount := staker.GetDelegationWithdrawCount(id)
				remainingWithdrawals := maxGovernanceRecords - processedWithdrawals
				if withdrawCount > remainingWithdrawals {
					withdrawCount = remainingWithdrawals
					stats.GovernanceDataIncomplete = true
				}
				if withdrawCount > 0 {
					processedWithdrawals += withdrawCount
					withdrawals, err := staker.GetDelegationWithdraws(id, 0, withdrawCount)
					if err == nil {
						for _, withdrawal := range withdrawals {
							if !withdrawal.IsCollected() {
								if now >= withdrawal.CollectableTime() {
									stats.CollectableWithdrawals++
								} else {
									stats.PendingWithdrawals++
								}
							}
							withdrawState := "locked until " + formatTime(withdrawal.CollectableTime())
							if withdrawal.IsCollected() {
								withdrawState = "collected"
							} else if now >= withdrawal.CollectableTime() {
								withdrawState = "collectable now"
							}
							out += "- **Withdrawal:** " + formatGNS(withdrawal.UnDelegateAmount()) + " · " + withdrawState + "\n"
							if !withdrawal.IsCollected() {
								packet += "  - Withdrawal " + formatGNS(withdrawal.UnDelegateAmount())
								packet += " | collectable " + formatTime(withdrawal.CollectableTime())
								packet += " | " + withdrawState + "\n"
							}
						}
						out += "\n"
					} else {
						stats.GovernanceDataIncomplete = true
						out += "- Withdrawal history could not be read for this delegation.\n\n"
						packet += "Warning: withdrawal history read failed for delegation #" + formatInt64(int64(id)) + ".\n"
					}
				} else if staker.GetDelegationWithdrawCount(id) > 0 {
					stats.GovernanceDataIncomplete = true
				}
			}
			return false
		})
		if found == 0 {
			if stats.GovernanceDataIncomplete {
				out += "No readable delegation records were returned; the governance scan is incomplete.\n\n"
				packet += "Warning: governance index data was incomplete.\n"
			} else {
				out += "No readable delegation records were returned for this address.\n\n"
				packet += "No readable delegation records.\n"
			}
		}
		}
		if stats.GovernanceDataIncomplete {
			out += "> **Partial governance scan:** a bounded record cap was reached or one or more contract reads failed. Do not treat missing rows as proof that no positions exist.\n\n"
			packet += "Warning: governance scan incomplete; some records may be omitted.\n"
		}
	}

	emissionReward, protocolFees, rewardErr := staker.GetClaimableRewardByAddress(owner)
	stats.RewardDataAvailable = rewardErr == nil
	stats.ClaimableEmission = emissionReward
	stats.ProtocolFeeTokens = 0
	for _, amount := range protocolFees {
		if amount > 0 {
			stats.ProtocolFeeTokens++
		}
	}
	stats.HasClaimableRewards = rewardErr == nil && (emissionReward > 0 || stats.ProtocolFeeTokens > 0)
	out += "### Claimable governance rewards\n\n"
	if rewardErr != nil {
		stats.GovernanceDataIncomplete = true
		out += "Reward data could not be read. Verify directly in GnoSwap before acting.\n\n"
		packet += "Claimable reward data unavailable.\n"
	} else {
		out += "- **GNS emission reward:** " + formatGNS(emissionReward) + "\n"
		for tokenPath, amount := range protocolFees {
			if amount > 0 {
				out += "- **Protocol-fee token:** " + safeText(tokenPath) + " — " + formatInt64(int64(amount)) + " raw base units (token decimals not inferred).\n"
			}
		}
		out += "\n"
		packet += "Claimable GNS emission reward: " + formatGNS(emissionReward) + "\n"
		for tokenPath, amount := range protocolFees {
			if amount > 0 {
				packet += "Protocol-fee token " + safeText(tokenPath) + ": " + formatInt64(int64(amount)) + " raw base units.\n"
			}
		}
	}
	if latestSafe > 0 && now > latestSafe && stats.ActiveDelegations > 0 {
		stats.Urgent = true
	}
	return out, packet, stats
}

func renderReadinessSummary(owner address, deposits DepositStats, governance GovernanceStats) string {
	status := "POSITIONS FOUND — REVIEW BEFORE EXIT"
	if deposits.HighAttention > 0 || deposits.Matured > 0 || governance.Urgent || governance.CollectableWithdrawals > 0 || governance.CollectableAmount > 0 || governance.HasClaimableRewards {
		status = "ACTION REQUIRED"
	} else if deposits.ReadErrors > 0 || governance.GovernanceDataIncomplete || !governance.RewardDataAvailable {
		status = "REVIEW — INCOMPLETE DATA"
	} else if deposits.Uncertain > 0 || governance.PendingWithdrawals > 0 {
		status = "REVIEW TIMING"
	} else if deposits.Active == 0 && governance.ActiveDelegations == 0 && governance.PendingWithdrawals == 0 && governance.CollectableWithdrawals == 0 && governance.CollectableAmount == 0 && !governance.HasClaimableRewards && deposits.End < deposits.Total {
		status = "SCAN INCOMPLETE"
	} else if deposits.End < deposits.Total {
		status = "POSITIONS FOUND — MORE TO SCAN"
	} else if deposits.Active == 0 && governance.ActiveDelegations == 0 && governance.PendingWithdrawals == 0 && governance.CollectableWithdrawals == 0 && governance.CollectableAmount == 0 && !governance.HasClaimableRewards && deposits.ReadErrors == 0 && !governance.GovernanceDataIncomplete && governance.RewardDataAvailable {
		status = "NO ACTIVE LAUNCHPAD / GOVERNANCE POSITIONS IN SCANNED RANGE"
	}
	out := "## Exit readiness\n\n"
	out += "**" + status + "**\n\n"
	out += "| Area | Result |\n|---|---|\n"
	if deposits.Total <= 0 {
		out += "| Launchpad | No deposit IDs allocated on this network |\n"
	} else {
		out += "| Launchpad | " + formatInt64(int64(deposits.Active)) + " not withdrawn; " + formatInt64(int64(deposits.Matured)) + " matured; " + formatInt64(int64(deposits.HighAttention)) + " after cutoff; " + formatInt64(int64(deposits.Uncertain)) + " timing-uncertain |\n"
		coverage := "IDs " + formatInt64(int64(deposits.Start)) + "–" + formatInt64(int64(deposits.End)) + " of " + formatInt64(int64(deposits.Total))
		if deposits.ReadErrors > 0 {
			coverage += "; unreadable IDs: " + formatInt64(int64(deposits.ReadErrors))
		}
		out += "| Deposit coverage | " + coverage + " |\n"
	}
	governanceResult := formatInt64(int64(governance.ActiveDelegations)) + " active delegations; " + formatInt64(int64(governance.PendingWithdrawals)) + " locked withdrawals; " + formatInt64(int64(governance.CollectableWithdrawals)) + " collectable withdrawals"
	if governance.GovernanceDataIncomplete {
		governanceResult += "; some records could not be read"
	}
	out += "| Governance | " + governanceResult + " |\n"
	if !governance.RewardDataAvailable {
		out += "| Claimable governance rewards | Could not be read; verify directly in GnoSwap |\n"
	} else if governance.HasClaimableRewards {
		out += "| Claimable governance rewards | " + formatGNS(governance.ClaimableEmission) + " GNS emission; " + formatInt64(int64(governance.ProtocolFeeTokens)) + " protocol-fee token entries |\n"
	} else {
		out += "| Claimable governance rewards | No claimable rewards returned by the contract |\n"
	}
	if runtime.ChainID() == "onyx-1" {
		out += "| LP inventory | [Onyx gsdash community dashboard — experimental](" + gsdashURL(owner) + ") |\n"
	} else {
		out += "| LP inventory | [GnoSwap gsdash community dashboard — experimental](" + gsdashURL(owner) + ") |\n"
	}
	out += "| Liquid tokens | Not scanned here — use [GnoSwap Portfolio → Send](" + gnoswapSource + ") and [wallet scanner](" + walletScannerSource + ") |\n"
	if governance.CollectableAmount > 0 {
		out += "| Collectable governance amount | " + formatGNS(governance.CollectableAmount) + " |\n"
	}
	out += "\n"
	if deposits.Total > deposits.End {
		out += "The Launchpad scan is partial. A clean first page does not mean the address has no deposits; continue through the remaining deposit IDs.\n\n"
	}
	if deposits.ReadErrors > 0 {
		out += "Some Launchpad deposit IDs could not be read. The report does not treat those records as empty; verify directly in GnoSwap.\n\n"
	}
	if governance.GovernanceDataIncomplete {
		out += "Governance data is incomplete. Do not treat missing records as proof that no positions exist; verify the address directly in GnoSwap.\n\n"
	}
	out += "[Open governance detail](" + routeURL(owner.String() + "/governance") + ") · [Open first Launchpad page](" + routeURL(owner.String() + "/deposits/from/1") + ")\n\n"
	return out
}

func routeURL(route string) string {
	pkgPath := runtimeunsafe.CurrentRealm().PkgPath()
	pkgPath = strings.TrimPrefix(pkgPath, "gno.land/")
	return chainURL(pkgPath + ":" + route)
}

func renderLPHandoff(owner address) string {
	out := "## 3. Liquidity-position handoff\n\n"
	out += "ExitMap links to the existing GnoSwap LP dashboard instead of duplicating its full position inventory. The dashboard is a community project marked experimental and unaudited; use it as a reference, not as the sole source for a financial decision.\n\n"
	if runtime.ChainID() == "onyx-1" {
		out += "[Open the Onyx gsdash copy for this address](" + gsdashURL(owner) + "). It is deployed under an address-based package path. Its current source still emits a mainnet-style pagination prefix, so verify any next-page link; do not treat one page as a complete LP inventory.\n\n"
	} else {
		out += "[Open mainnet gsdash for this address](" + gsdashURL(owner) + ").\n\n"
	}
	out += "1. Review each position in the existing dashboard.\n"
	out += "2. Only the recorded depositor can unstake the position NFT. Unstaking returns the NFT and creates an exit-reward checkpoint; it does not pay that reward immediately.\n"
	out += "3. The NFT can be transferred after unstaking. The checkpoint reward remains payable to the original owner recorded at unstake, even if another account triggers collection. Move any resulting reward tokens from the original address.\n"
	out += "4. Confirm the NFT and all resulting tokens are visible in the destination account.\n\n"
	out += "This is contract-derived guidance, not a transaction instruction. Verify the current GnoSwap UI and contract state before signing.\n\n"
	return out
}

func renderLiquidHandoff() string {
	out := "## 4. Liquid token handoff\n\n"
	if runtime.ChainID() == "onyx-1" {
		out += "This Onyx report is testnet data. For real Social Login holdings, use the mainnet ExitMap instance and [GnoSwap mainnet](" + gnoswapSource + ").\n"
	}
	out += "- Use [GnoSwap](" + gnoswapSource + ") → Portfolio → Send to move liquid tokens to the new seed-phrase or Ledger account.\n"
	out += "- Use the [gno.tools wallet scanner](" + walletScannerSource + ") to inspect token and NFT holdings.\n"
	out += "- A token transfer does not migrate Launchpad deposits, governance lockups, or app-specific position checkpoints.\n\n"
	return out
}

func safetyFooter() string {
	out := "---\n\n"
	out += "**Safety boundary:** public address only. Never enter a seed phrase, private key, password, email, or social-login credential. ExitMap cannot unlock, transfer, sign for, or recover assets. It is not affiliated with Adena or GnoSwap.\n\n"
	out += "**Cutoff caveat:** GnoSwap announced 31 December 2026 but did not publish an exact shutdown hour or timezone. ExitMap treats 30 December 10:00 UTC through 1 January 12:00 UTC as an uncertainty window; maturities inside it require confirmation.\n"
	return out
}

func supportedNetwork() bool {
	chainID := runtime.ChainID()
	return chainID == "onyx-1" || chainID == "gnoland-1"
}

func networkLabel() string {
	chainID := runtime.ChainID()
	if chainID == "gnoland-1" {
		return "Gno.land mainnet (gnoland-1)"
	}
	if chainID == "onyx-1" {
		return "Onyx / Test17 testnet (onyx-1)"
	}
	return "Unsupported network (" + chainID + ")"
}

func networkHost() string {
	if runtime.ChainID() == "onyx-1" {
		return "https://onyx.testnets.gno.land"
	}
	return "https://gno.land"
}

func chainURL(path string) string {
	return networkHost() + "/" + path
}

func gsdashURL(owner address) string {
	if runtime.ChainID() == "onyx-1" {
		return chainURL(onyxGsdashSource + owner.String())
	}
	return chainURL(gsdashSource + owner.String())
}

func queryValue(path string, key string) string {
	if !strings.Contains(path, "?") {
		return ""
	}
	query := strings.SplitN(path, "?", 2)[1]
	for _, part := range strings.Split(query, "&") {
		pair := strings.SplitN(part, "=", 2)
		if len(pair) == 2 && pair[0] == key {
			return pair[1]
		}
	}
	return ""
}

func formatInt64(value int64) string {
	return strconv.FormatInt(value, 10)
}

func validAddress(value string) bool {
	if !strings.HasPrefix(value, "g1") {
		return false
	}
	return address(value).IsValid()
}

func parsePositiveInt(value string) (int64, bool) {
	if value == "" {
		return 0, false
	}
	var result int64
	for _, ch := range value {
		if ch < '0' || ch > '9' {
			return 0, false
		}
		result = result*10 + int64(ch-'0')
		if result > 1000000000 {
			return 0, false
		}
	}
	return result, result > 0
}

func sunsetClassification(maturity int64) string {
	if maturity < sunsetEarliestUTC {
		return "Before the earliest possible cutoff boundary"
	}
	if maturity > sunsetLatestUTC {
		return "After the widest possible cutoff window — high attention"
	}
	return "Inside the uncertain cutoff window — confirm with GnoSwap"
}

func formatGNS(amount int64) string {
	sign := ""
	if amount < 0 {
		sign = "-"
		amount = -amount
	}
	return sign + formatInt64(amount/gnsScale) + "." + sixDigits(amount%gnsScale) + " GNS"
}

func sixDigits(value int64) string {
	result := strconv.FormatInt(value, 10)
	for len(result) < 6 {
		result = "0" + result
	}
	return result
}

func formatTime(timestamp int64) string {
	if timestamp <= 0 {
		return "not available"
	}
	return time.Unix(timestamp, 0).UTC().Format("2006-01-02 15:04 UTC")
}

func formatDuration(seconds int64) string {
	if seconds < 0 {
		return "unknown"
	}
	if seconds < 60 {
		return formatInt64(seconds) + " seconds"
	}
	if seconds < 3600 {
		return formatInt64((seconds+59)/60) + " minutes"
	}
	if seconds < 86400 {
		return formatInt64((seconds+3599)/3600) + " hours"
	}
	days := seconds / 86400
	hours := int64(0)
	if seconds%86400 > 0 {
		hours = (seconds%86400 + 3599) / 3600
	}
	if hours == 24 {
		days++
		hours = 0
	}
	return formatInt64(days) + " days " + formatInt64(hours) + " hours"
}

func safeText(value string) string {
	value = strings.ReplaceAll(value, "\\", "")
	value = strings.ReplaceAll(value, "\n", " ")
	value = strings.ReplaceAll(value, "\r", " ")
	value = strings.ReplaceAll(value, string(rune(96)), "'")
	value = strings.ReplaceAll(value, "*", "")
	value = strings.ReplaceAll(value, "_", "-")
	value = strings.ReplaceAll(value, "[", "(")
	value = strings.ReplaceAll(value, "]", ")")
	value = strings.ReplaceAll(value, "&", "&amp;")
	value = strings.ReplaceAll(value, "<", "&lt;")
	value = strings.ReplaceAll(value, ">", "&gt;")
	value = strings.ReplaceAll(value, "|", "/")
	value = strings.ReplaceAll(value, "#", "")
	return value
}
