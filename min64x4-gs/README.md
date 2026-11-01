# Minimal 64x4 colour, sound and memory: design drafts (2026-11-01)

No CPLDs, no GALs and no microcontroller. Every number is checked against the Rev 1.4 Redux KiCad netlist.

| Doc | What | ICs |
|---|---|---|
| `mainboard-r2.md` | The stock VGA section removed; two identical 40-pin slots (J3, J5) with per-slot INH; **1 MB of RAM**: the base 64 KB, a four-page VRAM shadow, and an 8 KB banked window at `$C000` | ±0 against stock (−10, +10). Banking is kept for programs and data |
| `video-c2.md` | 400×240×16 / 200×240×256, posted writes on every CPU step, 64 KB VRAM, reads from the mainboard shadow | 23 |
| `audio-a2.md` | **The audio card.** A microcoded mixing engine: 4 channels at 31.25 kHz from 512 KB of on-card sample RAM, with a lookup-table ALU; the CPU runs only the replayer | ≈ 30 (26 lean) |
| `audio-fifo.md` | Alternative, not chosen: a 1 K × 9 FIFO DAC card with the mixing done in software from banked RAM. Kept as the fallback | 11 |
| `banking.md` | The banking exploration (B0/B1a/B1b/B2). **Decided:** banking is on the mainboard (`mainboard-r2.md` §5) | Record only |

Address page `$FE00–$FEFF`: video `$FE00–$FE7F`, audio `$FE80–$FEBF`, bank register `$FEC0–$FEFF`.

Also here: the stock Rev 1.4 Redux netlist export (`m64.net`, `nets.txt`, `comps.txt`), the scripts that read it (`nets.py`, `m4.py`), and the parrot renders at 200×240×256 (`parrots-*.png`).
