# Minimal 64x4 mainboard, revision "R2": no on-board video, two slots, 1 MB banked RAM

**Status: design draft (2026-11-01).** Every part reference and net below comes from the Rev 1.4 Redux KiCad
schematic, re-exported with `kicad-cli`. `⚠` marks a timing claim or assumption that still has to be checked.

## 0. Summary

| | Stock Rev 1.4 | R2 |
|---|---|---|
| Video | 1 bpp, 10 ICs, 17 resistors and the VGA connector on the mainboard | **None.** The C2 card (`video-c2.md`) goes in a slot |
| Expansion | J3: 32 pins, one shared INH with a 4.7 kΩ pull-down | **J3 and J5**, identical 40-pin slots (pins 1–32 as before), with a separate INH each |
| RAM | AS6C1008 with A16 tied to GND: 64 KB used | **2 × AS6C4008 = 1 MB**: the 64 KB base, a 64 KB VRAM shadow (§4), and **an 8 KB banked window at `$C000`** over the whole megabyte (§5) |
| IC count | | **−10 + 10 = ±0** (video out; banking, the shadow and the second slot in) |

## 1. Removed

All of these are on the VGA sheet or drive only VGA nets (verified net by net):

| Ref | Part | Job |
|---|---|---|
| U35 | 74HC166 | 1 bpp shifter |
| U36 | AS6C62256 | VRAM |
| U37, U39 | 74HC590 | H/V counters |
| U38, U40, U41 | 74HC574 | Posted data and address |
| U1 | 74HC02 | `VREG_CP`, the write-window SR latch |
| U2 | 74HC00 | SR latch, `/win` |
| U8 | 74HC00 | VSYNC, frame reset |
| R6–R22, J4 | | RGB/sync resistors, address isolation resistors, the DE-15 |

Gates freed in shared packages, all reused in §4:
- **U3A** and **U3B** (HSYNC);
- **U4C** (`/VGA_GET`);
- **U6D** (`/VREG_OE`);
- **U7A** (`/VGA_WIN`).

U19's 4 MHz and 2 MHz outputs become unused.

## 2. The expansion slots: J3 and J5, 1 × 40, bussed

Pins 1–32 keep their old positions, so an old 32-pin card still plugs into the first 32 positions.

| Pin | Signal | Dir. | Notes |
|---|---|---|---|
| 1 | GND | | |
| 2 | +5 V | | |
| 3 | `INH` | card → board | **Per slot, not bussed.** Each card drives it push-pull, and each slot has its own 10 kΩ pull-down. **It inhibits the flash as well as the RAM** (§4), so a card can answer any address |
| 4 | `F16` | board → card | **New** (was NC). X1's 16 MHz, through 33 Ω at the source |
| 5 | `/RESET` | | |
| 6 | `CLK_MAR` | | The step clock. The rising edge is the step boundary |
| 7–14 | `BUS0–7` | | 470 Ω pull-ups (RN1) |
| 15–30 | `A0–A15` | | From the MAR |
| 31, 32 | `/RO`, `/RI` | | Microcode |
| 33 | `/WE` | board → card | **New.** U3C's output, `OR(/RI, /CLK_PLS)`: the stock RAM's own write pulse, ending before the step edge |
| 34 | `BANK7` | board → card | **New.** U28 Q0. 1 = `$0000–$7FFF` is RAM, 0 = it is flash |
| 35, 36 | `VP0`, `VP1` | card → board | **New.** The video card's page bits, for the RAM shadow (§4). They have 10 kΩ pull-downs, so with no card the shadow is page 0, as on the stock board |
| 37, 38 | reserved | | Bussed, no connection on the board. Kept for a future `/IRQ` or timer |
| 39 | +5 V | | |
| 40 | GND | | |

**The `$FE00–$FEFF` page**, the manual's "reserved for expansion cards", is allocated like this:

| Range | Owner | Decode |
|---|---|---|
| `$FE00–$FE7F` | Video card (`video-c2.md` §6) | `$FE`, A7 = 0 |
| `$FE80–$FEBF` | Audio card (`audio-a2.md` §3) | `$FE`, A7 = 1, A6 = 0 |
| `$FEC0–$FEFF` | **Mainboard bank register** (§5), write-only, no INH | `$FE`, A7 = 1, A6 = 1 |

## 3. Why INH became per slot

The stock INH had only R5 (4.7 kΩ) to pull it down. With the pin and connector capacitance, it takes about
150 ns to fall. So a card that pulled INH up through a diode left U34 deselected into the next step.
- On R2, each slot's INH is a separate push-pull line into an OR gate (U3A).
- The pull-downs only serve empty slots.
- No card needs a master/slave jumper.

## 4. Memory decode and the VRAM shadow

MinOS reads back what it has drawn: `OS_ScrollUp` and `OS_ScrollDn` copy VRAM to VRAM. The stock VRAM has no
CPU read path, so those reads hit U34:
- With `BANK7` = 1, which is how MinOS normally runs, `$4000–$7FFF` is RAM.
- Every VRAM write lands in that RAM too.

C2 has four 16 KB pages behind that window, so R2 keeps four shadow pages, selected by `VP0`/`VP1`. Reads of
`$4000–$7FFF` return the page the card shows, and the card needs no read-back hardware.
- ⚠ The shadow is only coherent for writes made with `BANK7` = 1.
- `OS_Logo` copies flash → VRAM with the flash banked in, so its pixels reach the card but not the shadow. The
  stock board has the same quirk.

**Selects** (freed gates):

| Gate | Was | Now |
|---|---|---|
| U3D (unchanged) | `RAM_ACTIVE = OR(BANK7, A15)` | Same |
| **U6D** | `/VREG_OE` | `/RAM_ACTIVE = NOR(BANK7, A15)` |
| **U3A** | HSYNC | `INH_ANY = OR(INH_J3, INH_J5)` |
| **U7A** | `/VGA_WIN` | `/RAMSEL = OR(/RAM_ACTIVE, INH_ANY)` → '139 (§5). The AS6C4008 has no CE2 |
| **U3B** | HSYNC | **U31 flash `/CE`** `= OR(RAM_ACTIVE, INH_ANY)`. This is new: INH now covers the flash |
| **U4C** | `/VGA_GET` | `/A15 = NAND(A15, A15)` |

## 5. Banked RAM: 1 MB through an 8 KB window

**Placement.** The window is `$C000–$DFFF`:
- Programs and editor text start at `$8000`, so the window sits above them.
- It is below the OS (`$F000`), the card page (`$FE00`) and the stack (`$FF00`).
- A15 = 1 makes it RAM whatever `BANK7` says. So the window keeps working while MinOS has the flash banked in,
  which a file load into `$C000` needs.

**Register:** `$FEC0–$FEFF`, write-only.
- Bits 0–6 are BANK and bit 7 is `EN`.
- It is built from two 74HC161s, like the stock BANK register: synchronous load on `CLK_MAR`
  (`/LD = OR(/regsel, /RI)`) and an asynchronous clear from `/RESET`. So MinOS boots with the window off.
- RAM at `$FEC0` is written as well, which is harmless. Software keeps a copy of the register.

**Physical address.** `/W = NAND(EN, A15, A14, /A13)` is the window hit. Two '157s select, for the seven upper
physical address bits, between the stock address and the bank:

| Phys | Window (`/W` = 0) | Otherwise |
|---|---|---|
| A0–A12 | CPU A0–A12 | Same |
| A13, A14, A15 | BANK0, BANK1, BANK2 | CPU A13, A14, A15 |
| A16, A17 | BANK3, BANK4 | `A14·/A15·VP0`, `A14·/A15·VP1` (the shadow page, '11) |
| A18 | BANK5 | 0 |
| A19 | BANK6 | 0 → the '139 picks the chip from A19 |

Bank n is physical `n × 8 KB`, so **the window can reach every byte of the megabyte**.

| Banks | Physical | Holds |
|---|---|---|
| 0–7 | `$00000–$0FFFF` | The base 64 KB. Bank 6 is the `$C000` RAM the window covers, and bank 2 is shadow page 0 |
| 10–11, 18–19, 26–27 | `$x4000–$x7FFF` of blocks 1–3 | Shadow pages 1–3 |
| **The other 114** | | **912 KB free**: programs, data, MOD patterns, files being loaded. A2 keeps its samples on the card |

**Parts:**

| # | Part | Job |
|---|---|---|
| 1 | AS6C4008 (second chip) | Physical `$80000–$FFFFF` |
| 2 | 74HC161 | BANK[6:0] + `EN` |
| 2 | **74AC157** | Address mux. AC, because it sits in the RAM read path |
| 1 | 74HC688 | `A15–A8 = $FE`, `/G = NAND(A7, A6)` |
| 1 | 74HC00 | That NAND, and `/LD` from `/regsel` and `/RI` |
| 1 | 74HC20 | `/W`; and `/A13` (one input) |
| 1 | 74HC139 (half) | `/CE` of the two RAMs from `/RAMSEL` and phys A19 |
| 1 | 74HC11 | Shadow page gating (two gates); one gate spare |
| **10** | | |

⚠ **Read timing is the risk.**
- Address path: MAR (about 15 ns) + `/W` (about 12) + AC157 (about 7) + tAA 55 ≈ 90 ns.
- `/CE` path: about 2 gates + '139 + tACE 55 ≈ 100 ns.
- Data has to be on BUS before the destination register captures at 125 ns. That is tighter than stock but
  inside the step. Draw it with real numbers for the chosen parts.
- The flash `/CE` gains one gate (+10 ns) on a 70 ns part.

## 6. What R2 breaks, and what has to be ported

- **There is no picture without the C2 card.** The machine still boots, and the UART and PS/2 work.
- **The MinOS screen routines must be rewritten** for C2's layout (4 bpp, 256-byte row stride, PAGE switching):
  `OS_ClearVRAM`, `OS_Clear`, `OS_Char`, `OS_Print`, `OS_ScrollUp/Dn`, `OS_SetPixel/ClearPixel`, `OS_Line`,
  `OS_Rect`, `OS_Logo`, and edit's `ClearRow`. Programs that write VRAM directly (`invaders`, `mandel`,
  `blocks`, `stars`, `birds`) also need porting.
- **Scrolling gets slower**: 48 KB against the stock 12 KB, roughly 60 ms a line. C2's optional row-offset
  register (`video-c2.md` §9) fixes it.
- **Nothing else moves.** RAM below `$C000` and above `$DFFF` is where it was, and with `EN` = 0 so is
  `$C000–$DFFF`.

## 7. Bill of changes

| | |
|---|---|
| Remove | U1, U2, U8, U35, U36, U37, U38, U39, U40, U41; R6–R22; J4 |
| Replace | U34 AS6C1008 → AS6C4008 (pins 1, 2, 30 = A18, A16, A17 from the '157s; pin 22 `/CE` from the '139) |
| Add | The second AS6C4008 and the nine logic ICs of §5; J5; 10 kΩ pull-downs on INH_J5 (R5 stays on INH_J3), VP0 and VP1 |
| Rewire | U3A, U3B, U4C, U6D, U7A as in §4; `/WE` and `BANK7` to pins 33 and 34; `F16` to pin 4 |
