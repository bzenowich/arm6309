# video5 — video3 in gates

⚠ **A paper card.** Nothing here is drawn, simulated as a board or built.
video5 asks what [`video3`](../video3/) costs when its five `ATF1508AS` and its
`GAL22V10` are rebuilt out of catalogue 74-series counters, registers, muxes
and gates. No lookup tables are allowed (that was [`video4`](../video4/)), and
the sprite walker is kept.

The answer is **368 ICs**: [`docs/census.md`](docs/census.md), generated from
video3's fitted term lists cell by cell, with every implementation simulated
against the cell it replaces. [`docs/plan.md`](docs/plan.md) says what the
number means.

| | |
|---|---|
| `make -C hardware/video5 check` | the census against video3's term lists: every cell assigned once, every counter's derived controls, every register, mux and gate network simulated against its cell, and `plan.md`'s total equal to the census's. ~75 s |
| `make -C hardware/video5 census` | rewrite `docs/census.md` after a video3 change |

| | |
|---|---|
| [`docs/plan.md`](docs/plan.md) | the design and the numbers |
| [`docs/census.md`](docs/census.md) | the generated census: every package, every counter's derived control pins, gate depth |
| [`docs/history.md`](docs/history.md) | superseded claims |
| [`logic/census.ts`](logic/census.ts) | the census |
