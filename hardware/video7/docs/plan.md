# video7 — video3's registers on a microcontroller

## One STM32H7B0RB and one GAL

⚠ **A paper card.** video7 has no board file, no firmware and no bench. It has
a budget, [`../logic/budget.ts`](../logic/budget.ts), which checks the pin
assignment against the microcontroller's datasheet, the address decode against
video3's own, and the memory, clock and power arithmetic. This document
explains the design and what the budget means.

## 0. The requirement

video7 presents **video3's programming interface**: the 32 registers at
`$FF60`–`$FF7F` (video3 `plan.md` §10), the VRAM window, the VBL interrupt, all
three modes, the 64K-entry palette, the span writer, copyrect with its colour
key, the sprite walker and the mouse sprite. Software written for video3 runs
on it.

**video7 is not dot-exact.** video3's logic does each thing in a particular
dot of a particular slot. video7's firmware does the same things in its own
time, usually much sooner, and shows the result on a display that its own
controller scans. What a program can see through the registers is the same.
What it can time with a cycle counter is not (§7 item 4). The behaviour to
match is the host emulator's video3 model, `software/emu/machine.c`
(`VIDEO3=1`), which is also register-level and which every software bench
already runs.

video7 is **2 ICs**, plus a 3.3 V regulator, which is listed beside the count
and not in it, as on the storage card (`sdcard.md` §7):

| | part | does |
|---|---|---|
| U1 | **`STM32H7B0RBT6`**: Cortex-M7 at 280 MHz, 1.4 MB of SRAM, LCD-TFT controller (LTDC), Chrom-ART (DMA2D), LQFP64, 49 GPIOs, no SMPS | everything: the registers, the engines, VRAM, the palette, the renderers and the display |
| U2 | **`ATF22V10C`**: 5 V GAL, 24 pins | decodes the card and holds `/WAIT` until the firmware has answered (§2) |

The R-2R ladders and their three buffers stay, and are not ICs (video3 §13.1).
⚠ They are re-scaled for 3.3 V drive (§7 item 7). The datasheet is
`reference/datasheets/DS_stm32h7b0rb.pdf` (DS13196 Rev 7).

| | ICs | dot-exact |
|---|---|---|
| video3 | 38 | yes |
| video4 | 136 | yes |
| video5 | 368 | yes |
| video6 | 4, plus a regulator | yes |
| **video7** | **2**, plus a regulator | no |

## 1. What goes where

**The firmware is video3's logic.** Each register write lands in a handler
(§2). The span writer, copyrect and the sprite walker are firmware jobs on the
VRAM array. The busy bits in `VSTAT` (`SPANBUSY`, `CBUSY`, `WALK`, `PBUSY`)
are set while a job runs, exactly as video3 sets them. An access that video3
holds off with `/WAIT` while an engine runs is held off here too: the handler
does not acknowledge it until the job is done.

**The display is the LTDC's.** It scans one RGB565 buffer, 640 × 480, out of
AXI SRAM and drives the ladders and both syncs. The firmware renders that
buffer from VRAM in whichever mode `CTRL` selects (§4). The LTDC's own timing
registers take video3's porches and polarities for each `VMODE`, so the frame
is video3's 70.086 or 59.940 Hz.

**The decode is the GAL's**, because the firmware cannot answer a bus cycle as
fast as the 6809 asks (§2).

## 2. The bus interface

At ÷12 a bus cycle is 476.7 ns. The address is valid about 110 ns after E
falls, E rises at about 238 ns, and read data is wanted by about 437 ns
(`machine.md` §7, item 7). A Cortex-M7 interrupt costs 12 cycles (43 ns)
before the handler's first instruction. The handler then needs GPIO reads and
writes, which cross a bus bridge. So the firmware can usually answer a read in
time, but cannot guarantee it. The GAL makes the difference safe:

| GAL cell | equation | |
|---|---|---|
| `CSE` | `(REGSEL # VRAMSEL) & E` | the card is addressed and E is high. To the MCU, which takes an interrupt on its rising edge |
| `PORT` | `VRAMSEL` | the access is the VRAM window, not a register |
| `AK1`, `AK2`, `AK3` | `ACK` delayed by one, two and three `CLK25` ticks | the firmware's `ACK`, synchronised |
| `DONE` | `E & (DONE # AK2 ⊕ AK3)` | set when `ACK` toggles, cleared when E falls |
| `/WAIT` | open drain, enabled by `CSE & !DONE` | the CPU waits until the firmware has answered |

`REGSEL = IOSEL & A6 & A5` and `VRAMSEL = !IOSEL & !IOPGH & A19 & !A20` are
video3's, read out of `v3host.cpld.ts` by the budget. The GAL is clocked by
`CLK25`, and `/WAIT` changes only on its edges (`E` comes from U6 on the same
clock, and `DONE` is a register). That is `machine.md` §7 item 8's rule:
`/WAIT` is driven synchronously to `CLK25`. 7 of the GAL's 10 macrocells are
used.

**`ACK` toggles rather than pulses**, so a slow firmware that leaves it high
cannot acknowledge the next access by accident.

**The handler**, at the highest interrupt priority, on `CSE`'s rising edge:

1. Read port C. `A0`–`A4` and `RW` are `PC10`–`PC15`, one read.
2. **A write:** read port B for `D0`–`D7` (valid from E's rise), apply it, and
   toggle `ACK`. If an engine holds the register off (video3's `CARDBUSY`),
   queue the access and return *without* toggling. The engine runs at a lower
   priority on the same core, so it must not be blocked waiting. It toggles
   `ACK` when the queued access is done.
3. **A read:** drive port B with the register's value, toggle `ACK`, wait for
   E to fall, and return port B to input. A `VDATA` read is answered from a
   prefetched byte, as on video3 (`RDVALID`).

If the handler answers before E rises, `DONE` is already set and the CPU never
waits. Otherwise the cycle stretches by whole `CLK25` ticks until it does.
⚠ How often that happens is a firmware measurement (§7 item 1).

**Firmware releases the data bus.** On a read the MCU drives `D0`–`D7` itself
and must let go within the next cycle's address phase, about 110 ns after E
falls. The handler polls E for that. ⚠ No hardware enforces it (§7 item 3).

## 3. Pins

All 18 LTDC outputs (RGB565 and both syncs) fit beside the bus. **Every pin
that can see 5 V is a plain `FT` pin**: 5 V tolerant, and not one of the `_a`
pins with an analog switch, because the GPIOs come out of reset in analog mode
(DS13196 §3.8) and the datasheet does not say an `_a` pin is 5 V tolerant
there (§7 item 6). The three `TT` pins, which tolerate only 3.6 V, carry
outputs whose other end never drives. The budget reads this table and checks
it against the datasheet's pin table.

| pin | LQFP64 | signal | |
|---|---|---|---|
| `PB0` | 26 | `R3` | LTDC |
| `PA5` | 21 | `R4` | LTDC, `TT` |
| `PC0` | 8 | `R5` | LTDC |
| `PB1` | 27 | `R6` | LTDC |
| `PC4` | 24 | `R7` | LTDC |
| `PA6` | 22 | `G2` | LTDC, `TT` |
| `PC9` | 39 | `G3` | LTDC |
| `PB10` | 29 | `G4` | LTDC |
| `PC1` | 9 | `G5` | LTDC |
| `PC7` | 38 | `G6` | LTDC |
| `PB15` | 36 | `G7` | LTDC |
| `PA8` | 40 | `B3` | LTDC |
| `PA10` | 42 | `B4` | LTDC |
| `PA3` | 17 | `B5` | LTDC |
| `PA15` | 50 | `B6` | LTDC |
| `PD2` | 54 | `B7` | LTDC |
| `PC6` | 37 | `HSYNC` | LTDC, to the VGA connector and the backplane |
| `PA7` | 23 | `VSYNC` | LTDC, to the VGA connector and the backplane |
| `PB3` | 55 | `D0` | backplane, 5 V |
| `PB4` | 56 | `D1` | backplane, 5 V |
| `PB5` | 57 | `D2` | backplane, 5 V |
| `PB6` | 58 | `D3` | backplane, 5 V |
| `PB8` | 61 | `D4` | backplane, 5 V |
| `PB9` | 62 | `D5` | backplane, 5 V |
| `PB12` | 33 | `D6` | backplane, 5 V |
| `PB13` | 34 | `D7` | backplane, 5 V |
| `PC10` | 51 | `A0` | backplane, 5 V |
| `PC11` | 52 | `A1` | backplane, 5 V |
| `PC12` | 53 | `A2` | backplane, 5 V |
| `PC13` | 2 | `A3` | backplane, 5 V |
| `PC14` | 3 | `A4` | backplane, 5 V |
| `PC15` | 4 | `RW` | backplane, 5 V |
| `PA12` | 44 | `E` | backplane, 5 V |
| `PA9` | 41 | `RESET` | backplane, 5 V |
| `PB14` | 35 | `CSE` | from the GAL, 5 V |
| `PA11` | 43 | `PORT` | from the GAL, 5 V |
| `PA4` | 20 | `ACK` | to the GAL, `TT` |
| `PH1` | 6 | `/IRQ` | open drain onto the backplane |
| `PH0` | 5 | `CLK25` | the HSE input, bypass mode |
| `PA13` | 45 | `SWDIO` | programming header |
| `PA14` | 49 | `SWCLK` | programming header |

**41 of 49 GPIOs.** Spare: `PA0`, `PA1`, `PA2`, `PB2`, `PB7`, `PC2`, `PC3`,
`PC5`.

`D0`–`D7` are not contiguous on port B, because `PB0`, `PB1`, `PB10` and `PB15`
are the only pins for four of the LTDC's colour bits. The handler gathers the
byte with three shifts and masks, and scatters it through a 256-entry table
into `BSRR`. **The GAL needs** `CLK25` (pin 1), `IOSEL`, `IOPGH`, `A5`, `A6`,
`A19`, `A20`, `E` and `ACK`, and drives `CSE`, `PORT` and `/WAIT`.

## 4. Rendering

**Memory** (`budget.ts`, DS13196 Table 1). Each item sits where every master
that needs it can reach it:

| region | size | holds | read by |
|---|---|---|---|
| AXI SRAM | 1,024 KB | the RGB565 scan buffer (600 KB), and VRAM rows 0–423 (424 KB) | LTDC, DMA2D, core |
| AHB SRAM | 128 KB | VRAM rows 424–511 (88 KB), the register file (16 KB) | DMA2D, core |
| DTCM | 128 KB | the palette: 64K entries of RGB565 | core |
| ITCM, SRD SRAM | 64 + 32 KB | firmware, stack | core |

VRAM keeps video3's layout: 512 rows of 1,024 bytes. The split falls on a row
boundary, so a renderer or an engine finds a row through a 512-entry table and
never crosses the gap inside one.

**Each mode is a renderer into the scan buffer**, and every renderer reads the
palette the way video3's LUT is addressed (video3 §3):

| mode | palette index | renderer |
|---|---|---|
| bitmap | `{sprite code, pixel}`: entries 0–1023 | the DMA2D converts each 8-bit row to RGB565 through its 256-entry CLUT (entries 0–255), from the scroll position and wrapping at column 1,024 and row 512. The core then draws the 16 × 16 mouse sprite over it from entries 256–1023 |
| tile | `pixel`: entries 0–255 | the core walks the map at `MAPBASE` and the DMA2D converts each 8 × 8 tile through the same CLUT |
| character | `{attribute, glyph pixel}`: all 64K | the core, cell by cell, since each attribute selects its own 256 entries. Cells are cached and redrawn only when the cell, its glyph or its palette changes |

**The scan buffer is chased, not double-buffered.** There is room for only
one. The renderer starts at the top of each frame and runs ahead of the LTDC,
which reads 1,280 bytes every 31.78 µs line. A palette write (`PDATH`) is
applied at the next line the renderer starts, which is the nearest thing to
video3's "commit at the next `HLOAD`". It lands a few lines earlier than on
video3, because the renderer is ahead of the beam.

**`VSTAT`'s `VBLANK` and `HBLANK`** are read from the LTDC's current-position
register. The VBL interrupt is the LTDC's line interrupt at the first blank
line, and the firmware pulls `/IRQ` low until `VSTAT` is written.

## 5. Clocks and power

`CLK25` from the backplane is the MCU's HSE clock, in bypass mode (DS13196
Table 45 allows 4–50 MHz), so the display stays locked to the machine's dot
clock, as video3 is:

| PLL | settings | output |
|---|---|---|
| PLL3 (pixel clock) | 25.175 / 5 × 100 / 20 | **25.175 MHz exactly**; VCO 503.5 MHz |
| PLL1 (core) | 25.175 / 5 × 111 / 2 | 279.44 MHz; VCO 558.9 MHz |

Both are inside Table 53: a 2–16 MHz reference, a 128–560 MHz VCO, and at
most 280 MHz out. The firmware boots on the internal HSI and switches to
`CLK25` once it is running.

**Power.** The MCU draws at most 173 mA at 280 MHz with every peripheral on
(Table 32, LDO, 85 °C). With 60 mA allowed for the I/O, that is 233 mA on 3.3 V against a 500 mA regulator. The GAL is on 5 V, and its 90 mA is assumed (§7 item 9).

## 6. Variants

| | ICs | |
|---|---|---|
| **video7** | **2**, plus a regulator | |
| the bus on the H7B0's parallel slave interface (PSSI) instead of GPIOs | 2 | **rejected.** It would capture writes in hardware with no wait. But on the LQFP64, `PSSI_D3` is only on `PC9`, which is also the only `LCD_G3`, and `PSSI_D1` and `PSSI_D4` take both pins `LCD_B4` can use. So the display loses two colour bits. And it captures only data, so the address still needs GPIOs |
| no GAL | 1 | **not possible.** Nothing in firmware can assert `/WAIT` inside a bus cycle, and video3's semantics need it whenever an engine is busy |
| a 100-pin part (`STM32U599`, `STM32H750`) | 2 | more pins and RAM, the same design |
| video6 | 4, plus a regulator | the dot-exact one |

## 7. Open items

1. **The handler's latency.** How often the firmware answers before E rises, so
   that the cycle is not stretched at all, depends on interrupt latency, the
   GPIO bridge, and contention on the bus matrix with the LTDC and DMA2D. Only
   firmware on the part can measure it.
2. **The longest stretch.** video3 bounds `/WAIT` at 40.7 µs (`machine.md` §7
   item 10). Here the bound is the longest firmware job that can hold an access
   off, plus the handler. It should be much shorter, but it has to be shown.
   That includes the MCU's boot: an access before the firmware is up waits for
   it, so the MCU has to be answering before the 6809 leaves reset.
3. **Releasing `D0`–`D7`.** Only firmware stops the MCU driving the bus after a
   read. A crash mid-read leaves the bus driven. A `'245` controlled by the GAL
   would make it hardware's job, as a third IC.
4. **Timing-dependent software.** Engines finish sooner, busy bits clear sooner,
   and palette writes land a few lines earlier against the beam. Software that
   only polls `VSTAT` is unaffected. Software that counts cycles is not. The
   benches that run the emulator are the place to find out which programs care.
5. **The DMA2D's 8-bit conversion and wrapping.** §4 assumes the DMA2D converts
   8-bit indexed rows through its CLUT into RGB565 at well over the beam's
   20 MB/s. DS13196 §3.11 promises indirect formats and CLUT conversion. The
   rates and the per-transfer setup cost are in RM0455, which is not in
   `reference/`.
6. **5 V on pins before the firmware configures them.** `FT` pins tolerate
   VDD + 4 V (Table 17), but only while VDD is up, and the GPIOs come out of
   reset in analog mode. The assignment keeps 5 V off the `_a` pins
   conservatively. Series resistors on the backplane lines would bound the
   injection current at power-up (Table 62).
7. **The ladders.** The R-2R values assume 5 V `AHCT` highs. 3.3 V LVCMOS drive
   needs them re-scaled for 0.7 V at full scale.
8. **`PB3` and `PB4` are JTAG pins at reset.** `PB3` is `JTDO`, which IEEE 1149.1
   keeps high-impedance outside a shift. So it should not drive `D0` before the
   firmware reclaims it, but that is the standard's promise, not the
   datasheet's.
9. **The GAL's supply current** is assumed, not read off a datasheet.
10. **No firmware.** The route is the emulator's video3 model, ported from
    `machine.c` to the M7 behind the handler of §2, and checked against the same
    software benches.
