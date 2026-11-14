# video6 — video3 in one FPGA

## One FPGA, one synchronous SRAM, two bus switches

⚠ **A paper card.** video6 has no board file, no HDL and no bench. It has a
budget, [`../logic/budget.ts`](../logic/budget.ts), which reads video3's own term
lists and card model and checks the logic, memory, pins and timing arithmetic
below. This document explains what the budget means.

## 0. The requirement

video6 does everything [`video3`](../../video3/docs/plan.md) does, **the sprite
walker included**, with as few ICs as modern parts allow. The modes, timing,
framebuffer, span writer, copyrect with its colour key, mouse sprite, sprite
walker, palette, scrolling, VBL interrupt and register map are all video3's,
unchanged. The card is still clock-slaved to the backplane's `CLK25` and has no
oscillator (video3 `plan.md` §13.2).

video6 is **4 ICs**, plus a 3.3 V regulator, which is listed beside the count
and not in it, as on the storage card (`sdcard.md` §7):

| | part | replaces |
|---|---|---|
| U1 | **`GW1N-UV9LQ144`** — Gowin LittleBee FPGA, 144-pin LQFP, single 3.3 V supply, configuration flash on chip | five `ATF1508AS`, the `GAL22V10`, the register file, and 28 discrete logic packages |
| U2 | **`IS61NLF25636B-7.5TQLI`** — 256K × 36 synchronous flow-through "no wait" SRAM, 100-pin TQFP | both `AS6C8016` (the framebuffer) and the `IS61C6416` (the palette) |
| U3 | **`SN74CBTD16210`** — 20-bit FET bus switch with a diode level shift | the backplane's 5 V side, 20 signals |
| U4 | **`SN74CBTD3384`** — 10-bit FET bus switch with a diode level shift | the other 7 |

The R-2R ladders and their three buffers stay, and are not ICs (video3 §13.1).
⚠ They are re-scaled for 3.3 V drive (§6 item 6).

| | ICs |
|---|---|
| video3 | 38 |
| video4 | 136 |
| video5 | 368 |
| **video6** | **4**, plus a regulator |

## 1. What goes where

**The FPGA holds every cell.** All 549 cells of video3's six programmable parts
become RTL, together with the 28 discrete packages that are logic rather than
memory: the fetch rank, the `'153`s, the index, `PIDX` and `PDAT` latches, the
output register, the posted-write and `vread` latches, the sprite `'165`s, the
lane `'245`s, the read-back `'245` and the `'244`s. Every tri-state bus in
video3 (`FBA`, the internal data bus `IDB`, the lanes, the LUT address, the
register broadcast) becomes a mux. The FPGA cannot tri-state internally, and
`video3_card.v` already resolves each of those buses from explicit drivers, so
a mux is what the model means.

**The register file is block RAM.** It is 32K × 8 in video3 with `RFA14` tied
low, so 16K bytes are live: 8 of the FPGA's 26 blocks, configured as 2K × 8.

**The framebuffer and the palette share the SSRAM.** The palette is 64K × 16,
1 Mbit, which is twice the FPGA's block RAM, so it has to be external. One
synchronous SRAM clocked twice a dot does both jobs (§3).

**The bus switches are the only 5 V parts.** The FPGA's banks are 3.3 V
LVCMOS and are not 5 V tolerant. A `CBTD` switch passes a signal in either
direction with a few ohms in series, and its diode-dropped gate clamps a 5 V
high to about 3.3 V on the card side. So `D0`–`D7` stay bidirectional with no
direction pin, and `/WAIT` and `/IRQ` stay open drain: the FPGA pulls low
through the switch and never drives high. `HSYNC` and `VSYNC` reach their
backplane consumers (the raster timer, `machine.md`:135) as 3.3 V highs, which
TTL-threshold inputs read correctly.

## 2. The SSRAM map

The SSRAM is 256K words of 36 bits. 32 data bits are used; the four parity
bits are left unconnected. 192K of the 256K words are used.

| words | contents | data | byte writes |
|---|---|---|---|
| `$00000`–`$1FFFF` | the framebuffer: video3's 512K bytes as 128K words of four lanes. Word = `FBA18..FBA2` | `DQ31..DQ0` = lanes 3..0 | `BWd..BWa`, one per lane: video3's `UB1 LB1 UB0 LB0` |
| `$20000`–`$2FFFF` | the palette: 64K entries of 16 bits. Word = `$20000 + lut_a` | `DQ15..DQ0` | `BWb`, `BWa` |
| `$30000`–`$3FFFF` | unused | | |

## 3. The schedule: two SSRAM cycles a dot

The SSRAM is clocked at 50.35 MHz, twice `CLK25`, from the FPGA's PLL. Each dot
has two SSRAM edges: **E** at the start of the dot and **M** at the middle.

| edge | operation | address | data |
|---|---|---|---|
| **E** | the palette: a read of `lut_a`, or the write when `LUTWE` fires | `lut_a`'s next state: the SSRAM's address register *is* video3's index `'574` | read: on `DQ` from E + 7.5 ns, captured at M. Write: driven at M, from `PDATH`/`PDATL` |
| **M** | the framebuffer: a read of `FBA` for a fetch or a lane latch, or the write when `VWE` fires | `FBA18..FBA2` | read: on `DQ` from M + 7.5 ns, captured at the dot's end. Write: driven at the next E, the internal data bus on every lane, with the byte writes from the lane enables |

**This keeps video3's edge semantics.** In `video3_card.v`, a VRAM read is
combinational and is sampled at a `CLK25` edge, and a write takes effect at
the edge that ends `VWE`'s dot. Here the read is issued at M and captured at
that same dot-end edge, and the write is committed at M with its data at the
following E. The palette is the same: video3 latches `lut_a` in the index
`'574` at the dot's start and `rgb_q` takes the LUT's output at the next
edge. Here the SSRAM latches the address at E, the word is captured at M, and
`rgb_q` takes it at the next edge.

**The arithmetic** (`budget.ts` §4). The datasheet figures are ASSUMED (§6
item 1):

| path | budget | slack |
|---|---|---|
| palette read: E to its capture at M | 19.86 − 7.5 tKQ − 2.0 setup | **10.4 ns** (video3's LUT has 11.7) |
| framebuffer read: M to its capture at the dot's end | the same | **10.4 ns** |
| `FBA` logic: the dot edge to the address pins, ready tAS before M | 19.86 − 1.5 tAS − 6.0 clock-to-pad | **12.4 ns** for logic and routing |
| palette word: the capture at M to `rgb_q` at the next edge | half a dot of fabric | **17.9 ns** |

**`FBA`'s path is the tight one.** It is a mux over the grants, whose selects
are registers, and video5's census (§4) puts the deep chains elsewhere: in the
copy engine's step and the span writer's column increment, which have a whole
slot.

**The register file is read at mid-dot.** Block RAM is synchronous, but video3's
`rf_out` is only sampled at `CLK25` edges. So the block RAM is clocked at M on
the address the dot's start produced, and its output is stable from M + tCO
to the next edge, where the model samples it. Writes take effect at the
dot-end edge on `WSTB`, as in the model.

## 4. Logic and pins

**Logic** (`budget.ts` §1). A naive LUT4 mapping of video3's 549 cells needs
at most **3,062 LUT4s and 341 flip-flops**. It builds an AND tree for each
product and an OR tree over the products, with nothing shared, so it is an
upper bound. The discrete datapath adds an itemised **254 LUT4s and 256
flip-flops**: the muxes that replace the tri-state buses, the SSRAM controller,
and a synchroniser on every backplane input. The total, **3,316 LUT4s and 597
flip-flops**, is 38% of the GW1N-9's LUTs. A synthesiser will do better.

**Pins** (`budget.ts` §3). The backplane signals are parsed out of
`video3_card.v`: `CLK25`, `RESET`, `E`, `RW`, `IOSEL`, `IOPGH`, `PA0`–`PA6`,
`PA19`, `PA20`, `D0`–`D7`, `/WAIT`, `/IRQ`, `HSYNC` and `VSYNC`. That is 27, all
of them through the two switches' 30 bits.

| | pins |
|---|---|
| backplane | 27 |
| SSRAM: `A17..A0`, `DQ31..DQ0`, `BWa..BWd`, `/WE`, `CLK`, `/OE` | 57 |
| RGB565 to the ladders | 16 |
| JTAG, kept as JTAG | 4 |
| **total** | **104** of 120 |

The SSRAM's other controls are tied: `/CE1`, `CE2`, `/CE2`, `ADV/LD` (always
load), `/CEN` (always clocked), `MODE` and `ZZ`.

## 5. Variants

| | ICs |
|---|---|
| **video6** | **4**, plus a regulator |
| `LCMXO2-7000HC-4TG144` in place of the GW1N-9: 6,864 LUTs, 240 Kbit of block RAM, 114 I/O | 4, plus a regulator |
| the fallback if the half-dot schedule does not close (§6 item 2): an asynchronous 32-bit framebuffer and a separate palette SRAM, about 132–136 pins, so a BGA FPGA | 6, plus a regulator |
| the walker dropped | 4: it is about 480 LUT4s here, not a package |

**The walker is free.** In video5 it is a quarter of the card. Here it is
about 6% of the FPGA. video3's question, whether to keep it, is no longer a
question of parts.

**Why not one asynchronous SRAM.** A single 1M × 16 asynchronous part holding
both the framebuffer and the palette needs three accesses a dot, 13.24 ns each,
or a double-pumped bus with combinational addresses. Neither closes at a
10 ns part's access time plus the FPGA's pad delays. The synchronous part
registers its own address, which is what gives each half-dot 10 ns of slack.

## 6. Open items

1. **Datasheet figures.** The GW1N-9's LUT, flip-flop, block RAM and I/O counts,
   the SSRAM's tKQ, tKQX, tAS and minimum cycle, the FPGA's pad setup and
   clock-to-pad, and the `SN74CBTD3384` are from memory. `budget.ts` marks each
   one ASSUMED. Put the datasheets in `video6/reference/`.
2. **`FBA` in 12.4 ns.** It needs place and route, not arithmetic. If it does not
   close, the address can be registered at E for the M access a half-dot
   early, if every `FBA` source is settled a half-dot before video3 uses it.
   Otherwise, fall back to §5's six ICs.
3. **Bus turnaround on `DQ`.** E's palette read drives `DQ` from E + tKQX until
   M + tKQX, while M's write data is driven from M. The SSRAM is designed for
   that (no-wait: no dead cycle), but the FPGA's output enable has to meet it.
   `/OE` is a pin so the turnaround can be phased by a quarter cycle.
4. **Backplane inputs are synchronous to `CLK25`.** video3's CPLDs take `E`, `RW`,
   `IOSEL` and `PA` combinationally. Here they pass through a synchroniser,
   which is safe only if they change near `CLK25` edges. `E` comes from `clkdec`
   on the same clock tree, so it should. A half-dot of extra latency on the host
   path has to fit inside video3's host cycle.
5. **No dot both writes VRAM and latches a lane.** The schedule has one framebuffer
   operation a dot. video3 never needs two, but nothing asserts it. An
   assertion in `v3card_tb`, that `VWE` and a lane-sampling latch are never in
   the same dot, would.
6. **The ladders.** The R-2R resistors assume 5 V `AHCT` highs. LVCMOS33 drive
   needs them re-scaled for 0.7 V at full scale.
7. **`CLK25` through a FET switch.** The `CBTD` parts are specified at a
   parametric bandwidth around 20 MHz into their rated load. A 25 MHz clock into
   one FPGA pin is lighter than that, but it is not on the datasheet. It could
   bypass the switch through a series resistor and a clamp instead.
8. **Power.** Not estimated. A 0.5 A LDO is assumed.
9. **The GW1N's configuration pins.** On the LQ144 some of them share user I/O.
   The 16 spare pins should cover them, but the pinout has not been checked.
10. **No HDL.** The route is video3's generated Verilog for the six parts, with
    `video3_card.v` as the top: the `vram`, `lut` and `rf` arrays become the
    SSRAM controller and the block RAM. `v3card_tb` then runs against it
    unchanged.
