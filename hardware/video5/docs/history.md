# video5 — history

Superseded claims about `plan.md`, by section, with the date and what replaced
them.

## §1, §2 — the counters' control pins (2026-11-11, before the card was written up)

The census went through three ways of deriving a counter's controls on the
day it was written. None of them reached `plan.md`. They are recorded because
each one gave a believable total:

- **Each package derived alone: 424 ICs.** An upper package of a chain
  re-derived the terminal count from the lower bits, so `VCNT`'s top `'163`
  had a 12-product `CLR`. Every product was checked and correct, and every one
  was a waste.
- **The chain derived whole, one op picked per input vector by fixed priority:
  593, then 851.** A vector where both "clear" and "count" fit (all ones
  counting over to zero) was forced to "count", so `CLR` became "every value
  but all ones". Then `LD` came out as `1` everywhere, because a load of a
  constant reproduces any single vector exactly. Its data pins carried the
  whole increment.
- **The pins minimised one at a time with the earlier pins as don't-cares,
  `LD` off wherever hold or count fits, and every grouping of packages tried:
  368.** `VCNT` is `CLR = LINETICK & VTC`; `HCNT` is one 6-input decode.
