package proofline

import (
	"strings"

	"gno.land/p/nt/ufmt/v0"
)

type Receipt struct {
	ID             int
	PackagePath    string
	TxHash         string
	ReportHash     string
	Network        string
	Status         string
	VerifiedHeight int64
	Reporter       string
}

var receipts []Receipt

func isValidReceipt(packagePath, txHash, reportHash, network, status string) bool {
	if !strings.HasPrefix(packagePath, "gno.land/") {
		return false
	}
	if len(txHash) < 40 || len(txHash) > 48 {
		return false
	}
	if len(reportHash) != 64 {
		return false
	}
	if network != "onyx-1" && network != "gnoland-1" {
		return false
	}
	if status != "VERIFIED" && status != "PENDING" && status != "MISMATCH" && status != "INCOMPLETE" {
		return false
	}
	return true
}

// Record anchors a report digest and its public deployment identifiers.
// The record is a publisher attestation; clients must independently verify
// the referenced transaction and package state against the chain.
func Record(cur realm, packagePath, txHash, reportHash, network, status string, verifiedHeight int64) int {
	if !isValidReceipt(packagePath, txHash, reportHash, network, status) {
		panic("invalid deployment receipt")
	}
	for _, existing := range receipts {
		if existing.TxHash == txHash && existing.PackagePath == packagePath {
			panic("receipt already recorded")
		}
	}
	id := len(receipts) + 1
	receipts = append(receipts, Receipt{
		ID:             id,
		PackagePath:    packagePath,
		TxHash:         txHash,
		ReportHash:     reportHash,
		Network:        network,
		Status:         status,
		VerifiedHeight: verifiedHeight,
		Reporter:       cur.Previous().Address().String(),
	})
	return id
}

func Count() int {
	return len(receipts)
}

func ReceiptAt(id int) Receipt {
	if id < 1 || id > len(receipts) {
		panic("receipt not found")
	}
	return receipts[id-1]
}

func Render(path string) string {
	out := "# Proofline deployment receipts\n\n"
	out += "A public, append-only index of deployment report digests. Each entry is a publisher attestation, not an oracle verdict. Re-check the transaction and package state independently.\n\n"
	out += ufmt.Sprintf("**Recorded receipts:** %d\n\n", len(receipts))
	start := len(receipts) - 20
	if start < 0 {
		start = 0
	}
	for i := len(receipts) - 1; i >= start; i-- {
		r := receipts[i]
		out += ufmt.Sprintf("## Receipt #%d — %s\n\n- **Package:** %s\n- **Transaction:** %s\n- **Report SHA-256:** %s\n- **Network:** %s\n- **Publisher status:** %s\n- **Observed height:** %d\n- **Recorded by:** %s\n\n", r.ID, r.Status, r.PackagePath, r.TxHash, r.ReportHash, r.Network, r.Status, r.VerifiedHeight, r.Reporter)
	}
	return out
}
