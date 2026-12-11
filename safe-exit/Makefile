GNO ?= gno

.PHONY: fmt lint test verify
fmt:
	bash bash ./scripts/test-on-onyx-export.sh fmt
lint:
	bash ./scripts/test-on-onyx-export.sh lint
test:
	bash ./scripts/test-on-onyx-export.sh test
verify:
	bash ./scripts/test-on-onyx-export.sh all
