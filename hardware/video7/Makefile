# hardware/video7 - video3's registers on an STM32H7B0RB: a paper card.
ROOT := ../..
include $(ROOT)/mk/common.mk
RUN   = cd $(HW) && $(BUN) run
DS   ?= $(ROOT)/reference/datasheets/DS_stm32h7b0rb.pdf
.PHONY: check pins

check: $(BUN) ## the pin assignment against the datasheet, the decode against v3host, memory, clocks, power and plan.md
	$(RUN) video7/logic/budget.ts
pins: ## re-extract logic/lqfp64.json from the datasheet (needs pdftotext)
	python3 logic/extract-pins.py $(DS) > logic/lqfp64.json
