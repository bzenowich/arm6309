# video7 — history

Superseded claims about `plan.md`, by section, with the date and what replaced
them.

## §2 — "a 318 ns bus cycle" (2026-11-13, before the card was written up)

The conversation that led to video7 gave the 6809's bus cycle as 318 ns. That
is ÷8, fast-E mode, which is experimental. The machine is specified at ÷12
(`machine.md` §1.1): **476.7 ns**, with read data wanted by about 437 ns.

## §0, §3 — the bus switches and the U5 parts (2026-11-13, before the card was written up)

The first sketch put the card on an `STM32U599` or `U5A9` (LQFP100) behind
"a small bus front end of 2–4 logic chips". The `STM32H7B0RB` is the only part
found with an LTDC, a DMA2D and enough RAM in fewer than 100 pins. Its `FT`
pins tolerate the backplane's 5 V (DS13196 Table 17) and read TTL levels
(Table 63), so the front end is one GAL.
