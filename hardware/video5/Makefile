# hardware/video5 - video3 in gates - no programmable logic, no lookup tables: a paper card.
ROOT := ../..
include $(ROOT)/mk/common.mk
RUN   = cd $(HW) && $(BUN) run
.PHONY: check census

check: $(BUN) ## every cell rebuilt in gates and simulated against video3's term lists, and plan.md's total
	$(RUN) video5/logic/census.ts
census: $(BUN) ## rewrite docs/census.md from video3's term lists
	$(RUN) video5/logic/census.ts --write
