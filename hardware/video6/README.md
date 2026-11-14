# video6 — video3 in one FPGA

⚠ **A paper card.** Nothing here is drawn, written as HDL or built. video6 asks
how few ICs [`video3`](../video3/) can be with modern parts. Its logic goes into
one FPGA, its framebuffer and palette into one synchronous SRAM clocked twice a
dot, and its register file into the FPGA's block RAM. The sprite walker is kept.

The answer is **4 ICs, plus a 3.3 V regulator**: a `GW1N-UV9LQ144`, an
`IS61NLF25636B`, and two `CBTD` bus switches for the 5 V backplane.
[`docs/plan.md`](docs/plan.md) is the design.

| | |
|---|---|
| `make -C hardware/video6 check` | the budget: video3's 549 cells as an upper bound on LUT4s and flip-flops, the block RAM, the SSRAM's word map, the pins (parsed from `video3_card.v`), the half-dot timing arithmetic, and `plan.md`'s total. ~1 s |

| | |
|---|---|
| [`docs/plan.md`](docs/plan.md) | the design, the schedule, the open items |
| [`docs/history.md`](docs/history.md) | superseded claims |
| [`logic/budget.ts`](logic/budget.ts) | the budget |
