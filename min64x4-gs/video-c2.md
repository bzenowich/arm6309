# C2 — the colour video card for the Minimal 64x4 R2

**Status: design draft, nothing built or simulated.** This card is **the machine's only display**: the R2
mainboard carries no video (`mainboard-r2.md`). It plugs into J3 (or J5). Its bus is defined in
`mainboard-r2.md` §2. `⚠` marks an assumption that has not been checked yet.

## 0. Summary

| | |
|---|---|
| Modes | **400 × 240 × 16** (4 bpp, RGBI) and **200 × 240 × 256** (8 bpp, RGB332 in a permuted bit order). Both modes run the same fetch; only the output stage differs |
| Timing | The stock raster: 31.25 kHz × 520 lines, 60.1 Hz. The card is clocked by `CLK_MAR`, and its phases come from the bus `F16` |
| VRAM | 64 KB in two 32 K × 8 byte lanes, read as one 16-bit word every 250 ns |
| CPU view | The stock `$4000–$7FFF` window. A 2-bit PAGE register selects one of four 16 KB quarters, and **reads come from the mainboard's RAM shadow of the selected page** (`mainboard-r2.md` §4). Row stride is 256 bytes: the high byte of the address is the row |
| Writes | Posted. The card accepts one on **every** 125 ns CPU step, including the back-to-back `RI` steps of `MIV`/`MVV`/`MWV`/`CLV`/`CLQ` |
| Registers | `$FE00–$FE7F`: one write register; reads return the raster row |
| Chips | **23 ICs**: 2 SRAMs and 21 × 74HC/AC, no programmable parts. These replace the stock board's 10 video ICs |

## 1. Bus signals used

All of these are on the main bus (`mainboard-r2.md` §2).

| Signal | Use |
|---|---|
| `CLK_MAR` | The step clock and the card's only clock edge |
| `F16` | Phase reference for the write and read slots (§4). Replaces the RC delay of the earlier draft |
| `A0–A15`, `BUS0–7`, `/RI`, `/RO` | Window writes, register writes, status reads |
| `INH` (own slot) | Driven push-pull, high while `$FE00–$FE7F` is addressed |
| `VP0`, `VP1` | Outputs: PAGE, so the RAM shadow follows the card |

## 2. Raster

| Counter | Bits | Chip |
|---|---|---|
| `h0` | Lane phase: 125 ns, one `CLK_MAR` | U3 '590 Q0 |
| `h1–h7` | Word column, 0–127 (250 ns a word, 32 µs a line) | U3 Q1–Q7 |
| `l0` | Line within a row (each row is shown twice) | U4 Q0 |
| `r0–r8` | Row, 0–259 | U4 Q1–Q7, U5 Q0–Q1 |

The three '590s are cascaded synchronously (RCO → CCKEN) on `CLK_MAR`, with RCK tied to CCLK as on the stock
card. The vertical counters clear when `r8 & r2` (row 260).

| | Words / rows | Hardware |
|---|---|---|
| HSYNC (low) | Words 0–15 = 4 µs | `HSYNC = OR(h5,h6,h7)` |
| Active, horizontal | Words 24–123 = bytes 48–247 (the stock card's columns 12–61) | None: border bytes must be 0, as on the stock card |
| VSYNC (low) | Rows 258–259 = 4 lines | `VSYNC = NAND(r8, r1)` |
| Active, vertical | Rows 12–251 = 480 lines | None: border rows must be 0 |
| Blank | During HSYNC | The '157 strobes (§5) force the RGB lines low |

- The hardware blanks only the sync interval, because nothing else needs blanking: border bytes are zero, as on the stock card.
- ⚠ Software keeps the porch bytes (words 16–23, 124–127) and rows 0–11 and 252–255 at zero, as
  `OS_ClearVRAM` already does for the stock card.
- Rows 256–259 alias rows 0–3, which are border.

## 3. VRAM and the CPU's view

- **Two 32 K × 8 SRAMs**, one per lane, sharing one address bus:
  `SRAM A0–A6 = word column`, `SRAM A7–A14 = row`.
- **The CPU address within the window** is `A13–A8 = row bits 5–0`, `A7–A1 = word`, `A0 = lane`.
  PAGE[1:0] supplies row bits 7–6.
- **Pixel (x, y) in 8 bpp is at `$4000 + (y & 63)·256 + 48 + x`** with PAGE = y >> 6. In 4 bpp it is at
  `… + 48 + x/2`, with the left pixel in the low nibble.
- **Reads.** The card never drives BUS in the window. A read returns the mainboard's RAM shadow of the page
  `VP0/VP1` select, which holds every byte written there with `BANK7` = 1.
- `WEN` = 0 makes the card ignore window writes, while the shadow still takes them. That gives an invisible
  drawing page for free, which can then be copied in.

**VRAM part.** The write slot is about 31 ns (§4), so the SRAMs must be ≤ 20 ns 5 V parts in 300-mil DIP-28:
**CY7C199-15PC / -20PC**, or **AS7C256B-15PCN**. ⚠ Check stock and price before committing. The stock 55 ns
AS6C62256 cannot meet the write window.

## 4. The cycle: one write slot and one read slot per CPU step

The card fetches every 250 ns, and the microcode can write on consecutive steps. So **every** `CLK_MAR` period
gets a write slot and a read slot. Both are cut from `F16`:

```
CLK_MAR   ‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾\______________/‾‾‾
F16x      ___/‾‾‾‾‾‾\_______/‾‾‾‾‾‾\_______    (F16, or !F16 by jumper JP1; 31 ns high)
address   [posted '574 ][ counters via 470 Ω  ]
/WEx         \______/                          Q1 = CLK_MAR & F16x & pend & lane
data '574  [ drives lane]
SRAM /OE                     \______/          Q3 = !CLK_MAR & F16x
fetch '574                               ↑ captures both lanes on every rising edge
```

**Phase.**
- `CLK_MAR` is U19's 8 MHz after U6C, the R26/C33 RC and U6A/B. So it lags the 16 MHz edge that made it by
  roughly 25–45 ns, and the `F16` pulses sit at a fixed but unmeasured offset inside each half.
- JP1 picks the polarity that puts one 31 ns pulse well inside each half.
- ⚠ Measure the lag on the first board. If neither polarity is clean, the fallback is the earlier draft's RC
  delay off `CLK_MAR` (1 kΩ + 33 pF into the '14).

**Posting.** On every `CLK_MAR` rising edge, unconditionally:
- Two **74AC574** capture `A1–A13` and PAGE[1:0].
- Two **74AC574** capture `BUS` (one per lane).
- A 74HC74 captures `pend = A14 & !A15 & RI` and `lane = A0`.

So the registers hold step N's address and data for step N+1, which commits them. No clock is gated, and a
one-deep post suffices because a slot comes round every step.

**Address mux.** The counters reach the SRAM through 470 Ω, as on the stock card. The posted address '574s
(`/OE = !CLK_MAR`) override them for the high half.

**Write.** `/WEx = NAND(CLK_MAR, F16x, pend, lane / !lane)`.
- The AC574 address is valid about 10 ns after the edge, before `F16x` rises.
- The lane's data '574 is enabled for the whole high half (`/OE = NAND(CLK_MAR, pend, lane)`).
- `/WE` ends before the address or data moves.

**Read.** The counters own the address over the low half. SRAM `/OE = NAND(!CLK_MAR, F16x)` gives a 31 ns
window that ends before the next edge. The two fetch '574s capture both lanes on the rising edge.
- ⚠ The hold time at that edge relies on the lane bus keeping its charge after the SRAM releases. Draw it with
  real numbers before layout.

## 5. Output stage: 4 chips for both modes and blanking

**Byte select by output enable.** The two fetch '574s share an 8-bit pixel bus P:
- lane 0 `/OE = !h0`;
- lane 1 `/OE = h0`.

Each byte is shown for 125 ns = 2 dots (200 px across the active area). Use AC574s, because the two OEs swap on
the same edge.

**Nibble select and mode.** There are two '157s.

| '157 | Inputs | Select | Outputs |
|---|---|---|---|
| A | A = P[3:0], B = P[7:4] | `NAND(CLK_MAR, MODE4)` | O[7:4] |
| B | A = P[3:0], B = {O4, O4, O7, O6} | `MODE4` | O[3:0] |

- **8 bpp** (MODE4 = 0): O = P.
- **4 bpp**: '157 A alternates the low and high nibble on the `CLK_MAR` level: 400 px. '157 B copies the
  intensity and colour bits.

**Blanking.** Both strobes `/E = NOR(h5,h6,h7)` force the outputs low during HSYNC.

**Bit assignment.** The permutation puts a 4 bpp nibble on the right DAC weights without a LUT.

| O | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| DAC weight | R2 | G2 | B1 | R1 | G1 | B0 | R0 | G0 |
| 8 bpp byte | R2 | G2 | B1 | R1 | G1 | B0 | R0 | G0 |
| 4 bpp nibble `n3..n0 = R G B I` | R | G | B | I | I | I | R | G |

In 4 bpp:
- red = {R, I, R}, giving 0, 2/7, 5/7, 1;
- green is the same;
- blue = {B, I}, giving 0, 1/3, 2/3, 1.

That is the 16 CGA colours, without CGA's brown.

**DAC** (into 75 Ω, 0.7 V full scale, allowing about 30 Ω of driver resistance):

| | R2/G2 | R1/G1 | R0/G0 | B1 | B0 |
|---|---|---|---|---|---|
| Ω | 768 | 1.58 k | 3.16 k | 665 | 1.33 k |

⚠ In 4 bpp, O[3:0] lag O[7:4] by one '157 delay, and a 74AC157 halves it. HSYNC and VSYNC go to the DE-15
through 68 Ω, as R7/R8 did on the stock board.

## 6. Registers

A '688 compares `A15–A8` with `$FE` and has `/G = A7`, so it decodes **`$FE00–$FE7F`**.

**Write, a 74HC377** with `/E = OR(/sel, /RI)`, clocked by `CLK_MAR`:

| Bit | Name | |
|---|---|---|
| 0–1 | `PAGE` | The VRAM quarter the window shows. **It also drives the bus `VP0`/`VP1`**, so the shadow follows |
| 2 | `MODE4` | 1 = 400 × 240 × 16, 0 = 200 × 240 × 256 |
| 3 | `WEN` | 1 = window writes reach the card. It is wired to the pend flop's `/CLR` |
| 4–7 | — | Spare |

**Read, a 74HC244**: `/G = OR(/sel, /RO)` returns `{r8 … r1}`, the row / 2 (0–129).
- A value ≥ 126 means vertical blanking.
- This is the machine's only time reference: there are still no interrupts or timers.

**INH.** `INH = sel`, driven push-pull onto this slot's own INH pin. On R2 each slot has a separate INH into the
mainboard's OR gate, so the slow-release problem of the old shared line and the master/slave jumper are both
gone.

**Reset.** None. The '377 powers up with random contents and software writes it. A random PAGE only affects
which shadow page reads return, and MinOS initialises it first. `pend` is held clear while `WEN` = 0.

## 7. Chip list

| # | Part | Job |
|---|---|---|
| 2 | CY7C199-15 / AS7C256B-15 | VRAM lanes |
| 3 | 74HC590 | `h`, `l0`, `r` counters |
| 4 | **74AC574** | Posted address (2), posted data (2) |
| 2 | 74AC574 | Fetch / pixel-bus byte mux |
| 2 | 74HC157 (AC preferred) | Nibble/mode select, blanking |
| 1 | 74HC377 | Control register |
| 1 | 74HC244 | Raster read-back |
| 1 | 74HC688 | `$FE00–$FE7F` decode |
| 1 | 74HC74 | `pend`, `lane` |
| 1 | 74HC14 | `/A14`, `!CLK_MAR`, `F16` polarity, HSYNC, `!h0`, one spare |
| 1 | 74HC10 | Data '574 output enables |
| 1 | 74HC20 | `/WE0`, `/WE1` |
| 1 | 74HC27 | `pendD`, blank, INH |
| 1 | 74HC00 | VSYNC, V reset, '157 A select, SRAM `/OE` |
| 1 | 74HC32 | '377 `/E`, '244 `/G` |
| **23** | | Plus 2 × 470 Ω isolated networks (address), 8 DAC and 2 sync resistors, the DE-15, JP1 |

**Machine total.** The R2 mainboard is level with stock: 10 video ICs out, and 10 in for 1 MB of banking, the
shadow and the second slot. So the machine is **+23 ICs over stock** for 16/256 colours, 64 KB of VRAM, posted
writes on every step and a raster register, and the 1 MB comes free of that count.

## 8. (Removed 2026-11-01)

This section held the audio slot strobe and the sideband. Audio is now a standalone card (`audio-a2.md`).

## 9. Open items

1. Measure `CLK_MAR`'s lag behind `F16` and set JP1. Then draw §4 with real min/max numbers for the chosen SRAM
   and the AC574s.
2. Port MinOS's screen routines and the VRAM-writing programs (`mainboard-r2.md` §5). Most of the software work
   is here.
3. **Option: a hardware row offset** (8-bit register + 2 × '283 between the row counter and its resistors,
   +3 ICs). It makes a 48 KB console scroll one register write instead of about 60 ms of copying. Recommended
   if the console is to stay usable in 4 bpp.
4. Write a PNG → permuted-RGB332 converter, and a 4 bpp font routine. The 8 × 8 glyphs are 4 bytes a row at
   256-byte stride.
