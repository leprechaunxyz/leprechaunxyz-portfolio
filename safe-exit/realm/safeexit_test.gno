package safeexit

import "testing"

func TestValidateAddressRejectsInvalidInput(t *testing.T) {
	if ValidateAddress("") {
		t.Fatal("empty address must be rejected")
	}
	if ValidateAddress("not-a-gno-address") {
		t.Fatal("malformed address must be rejected")
	}
}

func TestClampPageSize(t *testing.T) {
	if clampPageSize(0) != 1 {
		t.Fatal("page size must have a lower bound of one")
	}
	if clampPageSize(10) != 10 {
		t.Fatal("valid page size must be preserved")
	}
	if clampPageSize(1000) != 25 {
		t.Fatal("page size must be capped at 25")
	}
}
