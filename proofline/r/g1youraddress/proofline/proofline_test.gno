package proofline

import "testing"

func TestValidReceipt(t *testing.T) {
	if !isValidReceipt("gno.land/r/g1example/hello", "1234567890123456789012345678901234567890==", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", "onyx-1", "VERIFIED") {
		t.Fatal("expected a valid receipt")
	}
}

func TestRejectInvalidReceipt(t *testing.T) {
	if isValidReceipt("not-a-package", "1234567890123456789012345678901234567890==", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", "onyx-1", "VERIFIED") {
		t.Fatal("expected invalid package path to be rejected")
	}
	if isValidReceipt("gno.land/r/g1example/hello", "short", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", "onyx-1", "VERIFIED") {
		t.Fatal("expected short transaction hash to be rejected")
	}
	if isValidReceipt("gno.land/r/g1example/hello", "1234567890123456789012345678901234567890==", "short", "onyx-1", "VERIFIED") {
		t.Fatal("expected short report hash to be rejected")
	}
	if isValidReceipt("gno.land/r/g1example/hello", "1234567890123456789012345678901234567890==", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", "other-chain", "VERIFIED") {
		t.Fatal("expected unknown network to be rejected")
	}
	if isValidReceipt("gno.land/r/g1example/hello", "1234567890123456789012345678901234567890==", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", "onyx-1", "SUCCESS") {
		t.Fatal("expected unknown status to be rejected")
	}
}
