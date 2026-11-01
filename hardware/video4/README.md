# video4 — video3 with no programmable logic

⚠ **A paper card.** Nothing here is drawn, simulated or built. video4 asks
what [`video3`](../video3/) costs when its five `ATF1508AS` and its
`GAL22V10` are rebuilt out of SRAM lookup tables, tri-state muxes and
catalogue 74-series parts, with the sprite walker dropped.

The answer is **[`docs/census.md`](docs/census.md)**, which is generated from
video3's fitted term lists cell by cell, and [`docs/plan.md`](docs/plan.md),
which says what it means.

| | |
|---|---|
| `make -C hardware/video4 check` | the census, run against video3's term lists: every cell assigned once, every assignment checked against its equation, every LUT inside its SRAM, and `plan.md`'s total equal to the census's |
| `make -C hardware/video4 census` | rewrite `docs/census.md` after a video3 change |

| | |
|---|---|
| [`docs/plan.md`](docs/plan.md) | the design and the numbers |
| [`docs/census.md`](docs/census.md) | the generated census — every package, every LUT's inputs and outputs |
| [`docs/history.md`](docs/history.md) | superseded claims |
| [`logic/census.ts`](logic/census.ts) | the census |
