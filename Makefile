GNO ?= gno

.PHONY: fmt lint test check
fmt:
	$(GNO) fmt -w .
	(cd mainnet && $(GNO) fmt -w .)
lint:
	$(GNO) lint .
	(cd mainnet && $(GNO) lint .)
test:
	$(GNO) test .
	(cd mainnet && $(GNO) test .)
check: fmt lint test
