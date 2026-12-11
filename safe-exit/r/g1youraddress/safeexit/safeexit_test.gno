package safeexit

import "testing"

func TestFormatAmount(t *testing.T) {
	if got := formatAmount(1234567); got != "1.234567" {
		t.Fatalf("formatAmount() = %q, want %q", got, "1.234567")
	}
	if got := formatAmount(0); got != "0.000000" {
		t.Fatalf("formatAmount(0) = %q, want %q", got, "0.000000")
	}
	if got := formatAmount(-1000001); got != "-1.000001" {
		t.Fatalf("formatAmount(-) = %q, want %q", got, "-1.000001")
	}
}

func TestClassifyDeposit(t *testing.T) {
	if got := classifyDeposit(sunsetEarliestUTC-1, 100); got != "WITHDRAWN" {
		t.Fatalf("withdrawn classification = %q", got)
	}
	if got := classifyDeposit(sunsetEarliestUTC-1, 0); got != "MATURITY BEFORE THE EARLIEST PLAUSIBLE CUTOFF" {
		t.Fatalf("early maturity classification = %q", got)
	}
	if got := classifyDeposit(sunsetEarliestUTC+1, 0); got != "CUTOFF-TIME UNCERTAINTY — confirm with GnoSwap" {
		t.Fatalf("uncertain classification = %q", got)
	}
	if got := classifyDeposit(sunsetLatestUTC+1, 0); got != "LOCKED BEYOND THE SUNSET WINDOW — preserve original-address access" {
		t.Fatalf("late maturity classification = %q", got)
	}
}

func TestSafeUndelegationDeadline(t *testing.T) {
	got := safeUndelegationDeadline(7 * 86400)
	want := sunsetEarliestUTC - (7 * 86400) - governanceBufferSeconds
	if got != want {
		t.Fatalf("safe deadline = %d, want %d", got, want)
	}
}

func TestLatestDepositPageStart(t *testing.T) {
	if got := latestDepositPageStart(0); got != 1 {
		t.Fatalf("empty latest page start = %d, want 1", got)
	}
	if got := latestDepositPageStart(10); got != 1 {
		t.Fatalf("short latest page start = %d, want 1", got)
	}
	if got := latestDepositPageStart(30); got != 6 {
		t.Fatalf("latest page start = %d, want 6", got)
	}
}

func TestParsePublicAddress(t *testing.T) {
	valid := "g1sctzhncxenhypj6lhcfa7t9a9np94lj4ctl9w0"
	if _, ok := parsePublicAddress(valid); !ok {
		t.Fatalf("expected %q to be a valid Gno address", valid)
	}
	if _, ok := parsePublicAddress("not-an-address"); ok {
		t.Fatal("expected malformed address to be rejected")
	}
}
