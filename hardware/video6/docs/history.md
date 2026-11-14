# video6 — history

Superseded claims about `plan.md`, by section, with the date and what replaced
them.

## §0, §5 — five ICs on one asynchronous SRAM (2026-11-12, before the card was written up)

Asked for the minimum chip count with modern parts, the first answer was
**about 5 ICs**: an FPGA, one asynchronous 1M × 16 SRAM holding the framebuffer
and the palette, bus switches and a regulator. Working the schedule out for
this card showed that it does not close. One asynchronous part has to serve a
palette read every dot and a framebuffer access every dot. That is three
accesses a dot at 13.24 ns, or a double-pumped bus whose addresses come
straight from logic, and neither fits a 10 ns access plus the FPGA's pad
delays. A synchronous flow-through SRAM registers its own address and gives
each half-dot about 10 ns of slack: **4 ICs**, plus a regulator.

## §3 — "about 30 ns of margin" on the palette (2026-11-12, before the card was written up)

The schedule was first drafted with the palette word going straight from the
SSRAM to `rgb_q` at the next dot edge, which would give about 30 ns. But `DQ` is
shared: M's framebuffer read takes the bus over from M + tKQX. So the palette
word has to be captured at M, which gives **10.4 ns**, against video3's 11.7.
