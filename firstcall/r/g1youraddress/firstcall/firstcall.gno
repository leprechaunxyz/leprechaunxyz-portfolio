package firstcall

import "gno.land/p/nt/ufmt/v0"

var firstCallers []string

func hasCalled(address string) bool {
	for _, existing := range firstCallers {
		if existing == address {
			return true
		}
	}
	return false
}

func markFirstCall(address string) bool {
	if address == "" || hasCalled(address) {
		return false
	}
	firstCallers = append(firstCallers, address)
	return true
}

// Ping records the caller's first successful interaction with Gno.
// It never transfers tokens or asks the caller to approve an arbitrary action.
func Ping(cur realm) bool {
	return markFirstCall(cur.Previous().Address().String())
}

// HasCalled is a read-only lookup used by the FirstCall onboarding flow.
func HasCalled(address string) bool {
	return hasCalled(address)
}

// TotalFirstCalls returns the number of distinct addresses that completed Ping.
func TotalFirstCalls() int {
	return len(firstCallers)
}

func Render(path string) string {
	out := "# FirstCall\n\n"
	out += "A tiny on-chain first-run check for Gno.land. Calling **Ping** records the caller's first successful interaction. It does not transfer tokens or grant permissions.\n\n"
	out += ufmt.Sprintf("**First calls completed:** %d\n\n", len(firstCallers))
	out += "Use the FirstCall onboarding app to check your wallet, confirm Onyx, verify test GNOT, and complete your first call.\n"
	return out
}
