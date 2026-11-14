# video7 — video3's registers on a microcontroller

⚠ **A paper card.** Nothing here is drawn, written as firmware or built.
video7 asks what [`video3`](../video3/) costs if it only has to look like
video3 to software rather than behave like it dot for dot. An `STM32H7B0RB`
(64-pin LQFP) holds VRAM, the 64K palette and the register file, does the
engines in firmware, and puts the picture out through its LCD-TFT controller.
One `ATF22V10C` decodes the card and holds `/WAIT` until the firmware has
answered.

The answer is **2 ICs, plus a 3.3 V regulator**. [`docs/plan.md`](docs/plan.md)
is the design, and its §7 lists what only firmware on the part can settle.

| | |
|---|---|
| `make -C hardware/video7 check` | the budget: the pin assignment against the datasheet's LQFP64 table, the decode against `v3host`, the GAL, memory, clocks, power, and `plan.md`'s total and pin table. ~1 s |
| `make -C hardware/video7 pins` | re-extract `logic/lqfp64.json` from `reference/datasheets/DS_stm32h7b0rb.pdf` (needs `pdftotext`) |

| | |
|---|---|
| [`docs/plan.md`](docs/plan.md) | the design, the pins, the open items |
| [`docs/history.md`](docs/history.md) | superseded claims |
| [`logic/budget.ts`](logic/budget.ts) | the budget |
| [`logic/extract-pins.py`](logic/extract-pins.py), [`logic/lqfp64.json`](logic/lqfp64.json) | the datasheet's pin table, extracted |
