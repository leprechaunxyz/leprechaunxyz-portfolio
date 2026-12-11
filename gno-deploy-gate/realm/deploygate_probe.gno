package deploygate_probe

// Health returns a stable, read-only health signal for Deploy Gate smoke tests.
func Health() string {
	return "ok"
}

// Version returns the version of this reference probe realm.
func Version() string {
	return "0.1.0"
}

// Render exposes a human-readable status page in gnoweb.
func Render(path string) string {
	return "# Deploy Gate Probe\n\nStatus: " + Health() + "\n\nVersion: " + Version() + "\n\nThis reference realm exposes read-only functions for package and functional readiness checks."
}
