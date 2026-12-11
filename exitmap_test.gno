package exitmap

import "testing"

func TestValidAddressShape(t *testing.T) {
	if !validAddress("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5") {
		t.Fatal("expected a plausible public Gno address to pass basic shape validation")
	}
	if validAddress("not-an-address") {
		t.Fatal("non-address string must be rejected")
	}
	if validAddress("g1short") {
		t.Fatal("short address must be rejected")
	}
	if validAddress("g1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA") {
		t.Fatal("uppercase characters must be rejected by basic shape validation")
	}
}

func TestSunsetClassification(t *testing.T) {
	if sunsetClassification(sunsetEarliestUTC-1) != "Before the earliest possible cutoff boundary" {
		t.Fatal("maturity before the uncertainty window must be classified before")
	}
	if sunsetClassification(sunsetEarliestUTC) != "Inside the uncertain cutoff window — confirm with GnoSwap" {
		t.Fatal("the earliest boundary itself must remain uncertain")
	}
	if sunsetClassification(sunsetLatestUTC) != "Inside the uncertain cutoff window — confirm with GnoSwap" {
		t.Fatal("the latest boundary itself must remain uncertain")
	}
	if sunsetClassification(sunsetLatestUTC+1) != "After the widest possible cutoff window — high attention" {
		t.Fatal("maturity after the uncertainty window must be high attention")
	}
}

func TestParsePositiveInt(t *testing.T) {
	value, ok := parsePositiveInt("26")
	if !ok || value != 26 {
		t.Fatal("expected positive page start to parse")
	}
	if _, ok := parsePositiveInt("0"); ok {
		t.Fatal("zero is not a valid page start")
	}
	if _, ok := parsePositiveInt("-1"); ok {
		t.Fatal("negative page start must be rejected")
	}
	if _, ok := parsePositiveInt("1x"); ok {
		t.Fatal("non-numeric page start must be rejected")
	}
}

func TestGNSFormatting(t *testing.T) {
	if formatGNS(1000000) != "1.000000 GNS" {
		t.Fatal("GNS must be rendered with six decimal places")
	}
	if formatGNS(1250000) != "1.250000 GNS" {
		t.Fatal("fractional GNS formatting is incorrect")
	}
}

func TestLatestUndelegationBoundaryMath(t *testing.T) {
	lockup := int64(7 * 86400)
	buffer := int64(86400)
	expected := sunsetEarliestUTC - lockup - buffer
	if expected != 1797933600 {
		t.Fatal("conservative deadline arithmetic changed unexpectedly")
	}
}
