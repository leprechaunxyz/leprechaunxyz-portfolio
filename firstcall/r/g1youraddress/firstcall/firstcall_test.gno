package firstcall

import "testing"

func TestMarkFirstCallOnce(t *testing.T) {
	firstCallers = nil
	if !markFirstCall("g1exampleaddress000000000000000000000000000000") {
		t.Fatal("expected first call to be recorded")
	}
	if markFirstCall("g1exampleaddress000000000000000000000000000000") {
		t.Fatal("expected duplicate first call to be rejected")
	}
	if !hasCalled("g1exampleaddress000000000000000000000000000000") {
		t.Fatal("expected address to be recorded")
	}
	if TotalFirstCalls() != 1 {
		t.Fatalf("expected one first caller, got %d", TotalFirstCalls())
	}
}

func TestMarkFirstCallRejectsEmptyAddress(t *testing.T) {
	firstCallers = nil
	if markFirstCall("") {
		t.Fatal("expected empty address to be rejected")
	}
	if TotalFirstCalls() != 0 {
		t.Fatal("empty address must not be stored")
	}
}
