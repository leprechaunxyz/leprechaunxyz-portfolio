package deploygate_probe

import "testing"

func TestHealth(cur realm, t *testing.T) {
	if got := Health(); got != "ok" {
		t.Fatalf("Health() = %q, want %q", got, "ok")
	}
}

func TestVersion(cur realm, t *testing.T) {
	if got := Version(); got != "0.1.0" {
		t.Fatalf("Version() = %q, want %q", got, "0.1.0")
	}
}

func TestRender(cur realm, t *testing.T) {
	if got := Render(""); got != "# Deploy Gate Probe\n\nStatus: ok\n\nVersion: 0.1.0\n\nThis reference realm exposes read-only functions for package and functional readiness checks." {
		t.Fatalf("Render() returned unexpected content: %q", got)
	}
}
