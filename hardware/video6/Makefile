# hardware/video6 - video3 in one FPGA and one synchronous SRAM: a paper card.
ROOT := ../..
include $(ROOT)/mk/common.mk
RUN   = cd $(HW) && $(BUN) run
.PHONY: check

check: $(BUN) ## video3's cells against the FPGA's LUTs, the pins, the SSRAM map and schedule, and plan.md's total
	$(RUN) video6/logic/budget.ts
