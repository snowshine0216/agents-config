# Native check targets for ~/.agents. trust-loop.mjs resolves adapter commands to these targets.
NODE ?= node
TL := scripts/trust-loop
UNIT_TESTS := $(filter-out tests/trust-loop/portability.test.mjs,$(wildcard tests/trust-loop/*.test.mjs)) $(wildcard tests/repo/*.test.mjs) $(wildcard tests/diagnosis/evals/test/*.test.mjs)
BASE ?= origin/main
TASK ?= agents-config
RUN_ID ?= local-$(shell date +%Y%m%d%H%M%S)
OUT ?= $(shell mktemp -d "$${TMPDIR:-/tmp}/trust-loop-agents.XXXXXX")
# Expand the defaults once so run and verify share them.
RUN_ID := $(RUN_ID)
OUT := $(OUT)

.PHONY: unit static integration test plan gate parity catalog

unit:
	$(NODE) $(TL)/node-check.mjs unit $(UNIT_TESTS)

static:
	$(NODE) $(TL)/static-check.mjs $$(git ls-files 'scripts/*' 'tests/*' 'skills/*' '.trust-loop/*' .skill-lock.json)

integration:
	$(NODE) $(TL)/node-check.mjs integration tests/trust-loop/portability.test.mjs

test:
	$(NODE) --test tests/trust-loop/*.test.mjs tests/repo/*.test.mjs tests/diagnosis/evals/test/*.test.mjs

# Machine check (skills are untracked, so not in CI): managed skills equal their pins and route only to installed skills.
parity:
	$(NODE) $(TL)/skill-parity.mjs

plan:
	$(NODE) $(TL)/trust-loop.mjs plan --repo . --base $(BASE)

# Blocking gate: exit 0 proved, 1 FAIL, 2 UNPROVEN. Requires a clean committed tree.
# verify always runs and re-evaluates the run's receipt; its exit code is the gate's.
gate:
	-$(NODE) $(TL)/trust-loop.mjs run --repo . --base $(BASE) --task $(TASK) --run-id $(RUN_ID) --out $(OUT)
	$(NODE) $(TL)/trust-loop.mjs verify --repo . --base $(BASE) --task $(TASK) --run-id $(RUN_ID) --out $(OUT)

# Live client catalog against docs/agents/skill-catalog.json (reads $$HOME; not part of test or gate).
catalog:
	$(NODE) $(TL)/skill-catalog.mjs --check
