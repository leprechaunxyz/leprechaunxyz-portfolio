GNO ?= gno

.PHONY: fmt lint test verify
fmt:
	bash ./scripts/test-on-onyx-export.sh fmt
lint:
	./scripts/test-on-onyx-export.sh lint
test:
	./scripts/test-on-onyx-export.sh test
verify:
	./scripts/test-on-onyx-export.sh all
