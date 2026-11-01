# Standalone stereo audio card for the Minimal 64x4 R2

**Status: alternative, not chosen (2026-11-01).** The machine's audio card is A2 (`audio-a2.md`). This FIFO
card is kept as the low-chip-count fallback, and as the bench for open item 3 below. It plugs into either R2
slot (`mainboard-r2.md` §2) and uses only the main bus, so it works without the video card. It replaced the A1
design that borrowed C2's VRAM fetch.
`⚠` marks an assumption that has not been checked yet.

## 0. Summary

| | |
|---|---|
| Output | Stereo, 8-bit unsigned, **31.25 kHz** or **15.625 kHz** (jumper), crystal-timed from the bus `F16` |
| Buffer | A **1 K × 9 FIFO** (IDT7202): 512 stereo pairs = 16 ms at 31.25 kHz, 33 ms at 15.625 kHz |
| CPU interface | **Write the left sample to `$FE80` and the right one to `$FE81`.** Read `$FE80` for half-full / empty / full |
| ICs | **11**: FIFO, '4040, 2 × '377, '688, '125, '04, '20, 2 × '32, MCP6002. Plus 2 R-2R networks |

The audio is MOD playback by software mixing: the hardware is a DAC with a buffer deep enough that the CPU
refills once per frame. The mixer's cost is in §4.

## 1. Why a FIFO

A standalone card needs a buffer and a play clock that do not depend on the CPU. Two options were costed:

| | ICs | CPU side |
|---|---|---|
| A ring SRAM with a posted write port, a play counter and a read-back pointer (the old A1b) | ~12–13 | The CPU keeps a write pointer, and the ring needs a 2 KB address window |
| **A FIFO chip** | **11** | Two fixed addresses. One status bit says "room for 256 more pairs" |

The FIFO chip contains the SRAM, both pointers and the flags.
- ⚠ **Availability.** The IDT7202 (Renesas 7202LA, PDIP-28) is an old part. Check the source before layout.
  CY7C421/425 and the 7203/7204 (2 K/4 K) are pin-compatible alternatives.
- If none can be had in DIP, the ring design is the fallback.

## 2. CPU side

A '688 compares `A15–A8` with `$FE`, with `/G = !A7`. `/sel = OR(/P=Q, A6)` gives **`$FE80–$FEBF`**
(`mainboard-r2.md` §2 allocates the page).

| Access | Function |
|---|---|
| Write, A0 = 0 (`$FE80`) | Push the left sample: FIFO D0–D7 = `BUS`, **D8 = A0 = 0** |
| Write, A0 = 1 (`$FE81`) | Push the right sample: D8 = 1 |
| Read (any) | Returns `{/HF, /EF, /FF, x, x, x, x, x}` on BUS7–5 through a '125 |

- **Write strobe:** `FIFO /W = OR(/sel, /WE)`, using the bus `/WE` pin. That is the stock RAM's own write
  pulse, which ends before the step edge, so data and A0 are held through it.
  - ⚠ The pulse is about as wide as `/CLK_PLS`, which has not been measured. The IDT7202LA-15 needs 15 ns, and
    the -25 grade needs 25 ns.
  - Fallback: `/W = OR(/sel, /RI, CLK_MAR)` gives at least 40 ns, but then relies on the MAR's hold past the
    edge.
- **INH:** `INH = !/sel`, driven push-pull on this slot's INH pin. So `$FE80–$FEBF` never reaches RAM, and
  status reads do not fight it.
- **Reset:** `FIFO /RS = /RESET`. Software stops playback by letting the FIFO run dry (§3).

**Refill loop.** Poll `$FE80` bit 7 in the main loop. While `/HF` = 1 (less than half full), there is room for
at least 256 pairs:
1. Mix 256 pairs.
2. Store each one as `$FE80` (L), `$FE81` (R), two absolute stores per pair.

At 15.625 kHz, 256 pairs is 16.4 ms. That is one frame, so a game that mixes once a frame never underruns. At
31.25 kHz it needs two chunks a frame.

## 3. Play side

**Timebase.** A '4040 (12-stage) divides the bus `F16`:
- Q8 = 62.5 kHz is the **read rate**: two reads, L then R, per 31.25 kHz stereo sample.
- The jumper block JP1 (2 × 4) moves every tap up one stage for 15.625 kHz.

**Read.**
- `FIFO /R = NAND(Q8, Q7)`: a 4 µs read pulse every 16 µs.
- `w = Q8·Q7·!Q6·Q5` ('20 section) is a 1 µs window from 1 µs to 2 µs into the read pulse. That is far from
  both ends, so the FIFO's data and bit 8 are settled.

**Steering by bit 8.** The two DAC latches are **74HC377**s clocked by `CLK_MAR`, with:
- `/E_L = OR(!w, Q8_fifo)`;
- `/E_R = OR(!w, !Q8_fifo)`.

Each one therefore captures the same word on the eight `CLK_MAR` edges in the window. No gated clock, and no
ripple decode, reaches a clock pin: the '4040 outputs drive only enables. The window's edges are ripple-delayed
from `F16`, so one can land near a `CLK_MAR` edge. Then the latch takes the word on 7 or 9 edges instead of 8,
and it is the same word each time. The decode cannot glitch either: at the window's start only Q5 changes, and
at its end Q5 falls before Q6 rises.

Because the channel travels with each byte, **left and right can never swap**, even after an underrun or a
write landing between the two reads.

**Underrun.**
- An empty FIFO inhibits the read. ⚠ The IDT datasheet is needed to confirm what its outputs show then.
- With 10 kΩ pull-ups on Q0–Q8, an empty read captures `$1FF` into R, a click at full scale.
- Software should not underrun. If a clean underrun matters, a '74 latching `/EF` just before `/R` falls,
  ANDed into both enables, holds the last sample instead. That is +1 IC, and not in this revision.

**Output.**
- Each '377 drives a 10 kΩ R-2R network (Bourns 4610X-R2R-103 or equivalent).
- Each network feeds half of an **MCP6002** (single 5 V, rail to rail) wired as a 2-pole Sallen-Key low-pass:
  about 12 kHz for 31.25 kHz, or about 6 kHz for 15.625 kHz (the capacitors are on the same jumper).
- The outputs are AC-coupled and divided to about 1 Vpp line level, on a 3.5 mm jack.
- ⚠ An HC output's resistance varies by tens of ohms against 10 kΩ. That is ±½ LSB-class linearity, fine for
  8-bit MOD playback.

**Format.** The bytes are unsigned, with $80 as silence. A MOD's signed samples are converted when they are
loaded into banked RAM, or inside the volume table.

## 4. The software mixer: the real cost

The samples live in the R2 banked window (`mainboard-r2.md` §5), 912 KB of free banks. The 4-channel Amiga
layout is ch 0 + 3 → left and ch 1 + 2 → right.

For each output sample and each channel:
1. Add the 8.8 pitch step to the position.
2. Read the sample through the `$C000` window.
3. Look up the volume (16 levels × 256 = 4 KB of table; 64 levels would be 16 KB).
4. Add to the accumulator.

Then store two bytes.

⚠ **Unmeasured estimate:** about 50–60 CPU steps a channel and about 6 a store, so about 210–250 steps
(26–31 µs) a stereo sample.

| Rate | Budget per sample | CPU share (estimate) |
|---|---|---|
| 15.625 kHz, 4 channels | 64 µs | **~45 %** |
| 15.625 kHz, unrolled, self-modifying, 8-bit fraction | 64 µs | ~25–30 % |
| 31.25 kHz | 32 µs | Not practical for 4 channels; use it for 2 channels or one pre-mixed stream |

Two techniques cut the cost:
- **Chunked mixing.** Mix one channel at a time into a RAM buffer of 256 samples, switching the bank once per
  chunk rather than once per sample.
- **Bank-crossing check per chunk.** At up to 3× pitch a chunk spans at most 768 bytes, so it crosses an 8 KB
  bank boundary at most once. Clamp the chunk there and finish the rest in a second pass.

## 5. Chip list

| # | Part | Job |
|---|---|---|
| 1 | IDT7202 (1 K × 9) | Sample FIFO |
| 1 | 74HC4040 | `F16` timebase |
| 2 | 74HC377 | L and R DAC latches |
| 1 | 74HC688 | `$FE` decode |
| 1 | 74HC125 | Status to BUS7–5 |
| 1 | 74HC04 | `!A7`, INH, `!Q6`, `!Q8_fifo`, `!w` |
| 1 | 74HC20 | `w`, `/R` |
| 2 | 74HC32 | `/sel`, `/W`, status `/OE`, `/E_L`, `/E_R` |
| 1 | MCP6002 | Two filters / buffers |
| **11** | | Plus 2 R-2R networks, filter Rs/Cs, JP1, a 3.5 mm jack |

## 6. Open items

1. Find a DIP FIFO source (§1), or fall back to the ring design.
2. Measure the bus `/WE` pulse width on a real board (§2). The same number matters for the R2 RAM.
3. Count the mixer's steps in the emulator. That decides whether the default is 15.625 kHz × 4 channels.
4. Optional: the `/EF` latch for clean underruns (+1 IC), and an LM386 headphone amp per channel.
