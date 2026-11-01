# hardware/video4 - video3 without programmable logic: a paper card.
ROOT := ../..
include $(ROOT)/mk/common.mk
RUN   = cd $(HW) && $(BUN) run
.PHONY: check census

check: $(BUN) ## the per-signal census against video3's term lists, and plan.md's total
	$(RUN) video4/logic/census.ts
census: $(BUN) ## rewrite docs/census.md from video3's term lists
	$(RUN) video4/logic/census.ts --write
