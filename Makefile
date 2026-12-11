GNO ?= gno

.PHONY: fmt lint test check
fmt:
	$(GNO) fmt -w .
lint:
	$(GNO) lint ./...
test:
	$(GNO) test ./...
check: fmt lint test
