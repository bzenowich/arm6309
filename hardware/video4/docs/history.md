# video4 — history

Superseded claims about `plan.md`, by section, with the date and what replaced
them.

## Before the card existed

- **2026-10-07, before the census.** An estimate given in conversation, not in
  any document, put an all-discrete video3 at **about 170–195 ICs**, or **about
  110–130** with SRAM LUTs, tri-state muxes and no walker. The census
  (`plan.md` §3) replaced it with 269. The gap is the LUT loader the estimate
  left out, 115 packages (`plan.md` §5), and the counters' control lines.

## §2, §3 — the 128K × 8 SRAM (2026-10-07)

The first census allowed a LUT 17 inputs and bought a 128K × 8 for any table
that used them: **12 × 128K × 8 and 10 × IS61C6416, 22 SRAMs**. No single cell
needed a seventeenth input. The packer grew a table past 16 whenever the
bigger part was allowed, so the 17 came from the packing, not the design. The
only cell that ever needed more than 16 was `MRQ`, at 18, and the `HC` decode
substitution had already brought it to 11.

With the limit at 16: **23 IS61C6416 and no 128K × 8**. That is one more SRAM
and one fewer loader package, so the total stays 237 / 269. What it buys is
one part and one footprint.

The same run corrected §3's table. The shared load counter (`'163` + `'138`,
5 packages) had been counted under "counters", giving **counters 44 and loader
111**. They are **39 and 115**.

## §0, §3–§7 — the ladder: 269 → 136 (2026-10-07)

The census grew a ladder of optimization steps (`plan.md` §2), each kept only
if it lowers the total. Its starting point, the bare mapping, counts 267 with
the census's revised package rules; the ladder ends at **136**. What it replaced:

> video4 is **269 ICs**: **237 packages replace the six programmable parts**,
> and **32 are video3's discrete parts**, which it keeps as they are.

§3's table at 269: LUT SRAMs (IS61C6416) 23; LUT loader 115; the LUTs'
registered outputs (`'574`) 8; counters (`'163`) 39; counter load muxes
(`'157`) 5; host and fetch registers (`'377`, one 74ABT823) 18; framebuffer
address muxes (`'253`, `'257`, `'244`) 15; register strobe decode (`'138` × 4,
`'04`) 5; span mask, terminal-count gate, `/WAIT` and `/IRQ` 5; `CLK25`
fan-out (`'244`) 4.

The seven domains each had their own tables: `htime` 3, `vtime` 2, `sprite`
2, `fetch` 3, `ptr` 4, `host` 6, `lane` 2. The `global` step packs them as one
pool.

§4 said a registered output was one table (~20 ns) and that two cascades put
two SRAMs in series, about 30 ns, "which fit in 39.7 ns on paper". The census
now measures the longest chain: 5 tables in the bare mapping as well as at 136,
so the "two cascades" text understated the problem from the start.

§5's loader was a `'157` on every LUT input (82 packages), a `'245` on every
output (28) and a shared 16-bit load counter and select (5): 115. `share`,
`wptr` and `fet` made it 25. The two "savings the census does not count" (no
mux where a source has an output enable; small tables as gates) became the
`tristate` step, and the gates cross-check.

§6 said video4 was "seven times the parts", that the cheapest rebuild of the
539 cells was about 237 packages, and that the LUT and gate prices (141 and
226) were close enough that neither clearly won.
