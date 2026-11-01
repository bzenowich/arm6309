# Banked RAM for the Minimal 64x4: at least 1 MB, mainly for samples

**Status: exploration with a recommendation.** It is built on the same J3 facts as `video-c2.md` §1.

> ⚠ **Decided 2026-11-01: banking is on the R2 mainboard (`mainboard-r2.md` §5), not on a card.** This
> document is kept as the exploration record.
> - R2 puts `/WE` and `BANK7` on the bus and gives each slot its own INH. That removes §0's two constraints,
>   §2.2's marginal write pulse and §5's master/slave scheme.
> - The mainboard version keeps B1a's shape: an 8 KB window at `$C000`, a 7-bit register on two '161s. But it
>   extends the AS6C4008 that R2 fits for the VRAM shadow with a second one, so the megabyte costs no card.
> - The bank register is at **`$FEC0–$FEFF`**, not `$FE80`. Audio is now the standalone A2 card
>   (`audio-a2.md`) at `$FE80–$FEBF`. It keeps its samples on the card, so banking's job is now programs and
>   data rather than samples. The `audio-a1.md` this document cites has been removed.

## 0. Constraints from the stock board (netlist)

- **U34 AS6C1008 has A16 tied to GND**, so 64 KB of its 128 KB is used.
- **The BANK register (U26/U28 '161s, loaded by `/NI`) is not on J3**: neither the `/NI` strobe nor BANK7. A
  card cannot tell whether a low address (A15 = 0) is going to flash or to RAM. So **a card can only safely
  take over addresses with A15 = 1**, where `RAM_ACTIVE = BANK7 | A15` is unconditionally true and INH
  unconditionally wins.
- **The user map** (manual §2): programs and editor text start at `$8000`, the OS is at `$F000`, cards get
  `$FE00–$FEFF`, and the stack is at `$FF00`. So the window should not sit at `$8000`. The best placement is
  **`$C000–$DFFF`** (8 KB), which is above typical programs and below the OS.
- **Write strobe.** The stock RAM writes with `/WE = OR(/RI, /CLK_PLS)`, a pulse that ends *before* the step
  edge. `/CLK_PLS` is not on J3. A card must make its `/WE` from `/RI` and `CLK_MAR` (§2.2).

## 1. Options

| | What | Capacity | ICs | Mainboard change | Verdict |
|---|---|---|---|---|---|
| **B0** | Lift U34 A16 (pin 2) off GND and drive it from a register bit | +64 KB (128 KB total) | 1 | Cut a trace or bend a pin | Cheap, but nowhere near 1 MB |
| **B1a** | Expansion card: **one 8 KB window at `$C000`, 7-bit bank register** | **1 MB** (128 × 8 KB) | **8** | None | ⭐ **Recommended** |
| B1b | Expansion card: 4 × 4 KB windows over `$C000–$FFFF`'s lower half, through 2 × 74HC670 | 1 MB (256 × 4 KB) | 9 | None | One window per MOD channel, but '670 timing (§3) needs fast SRAM, which only comes in SOJ |
| B2 | Piggyback in the U34 socket: SRAM plus a '670 MMU, snooping its own register writes off the socket | 1–4 MB | 5–6 | Needs `/RESET` by a flying wire, because the socket has none | Most elegant electrically (it inherits the clean stock `/WE`), but fiddly mechanically |

## 2. B1a — recommended

### 2.1 Blocks

| # | Part | Job |
|---|---|---|
| 2 | **AS6C4008-55PCN** (512 K × 8, DIP-32, 5 V) | 1 MB. Bank bit 6 selects the chip |
| 2 | 74HC161 | Bank register: 7 bits plus `EN`. Synchronous load on `CLK_MAR`, asynchronous clear from `/RESET`. These are the same parts the stock BANK register uses, for the same reasons: a clock enable with no gated clock, and a clear |
| 1 | 74HC688 | `A15–A8 = $FE`, `/G = !A7` → register select `$FE80–$FEFF` |
| 1 | 74HC138 | Window hit: `A15–A13` in, `G1 = EN`, `Y6` = `/hit` for `$C000–$DFFF` |
| 1 | 74HC32 | `/WE`, register `/LD`, the two chip selects |
| 1 | 74HC04 | `!CLK_MAR`, `!b6`, the INH driver |
| **8** | | Plus a master/slave jumper (a '125 open-drain driver replaces one '04 section in slave mode) |

### 2.2 Signals

- **Window hit:** `/hit` = '138 `Y6` (`A15 A14 !A13`, enabled by `EN`). INH = `!/hit`, driven push-pull (§5).
- **SRAM address:** `A0–A12` straight from J3; SRAM `A13–A18` = bank bits 0–5; bank bit 6 selects which of the
  two SRAMs.
- **SRAM data pins sit directly on BUS.** BUS already has 470 Ω pull-ups.
- `/OE = /RO`. This is the stock RAM's own read path, so it has the stock RAM's own timing margin.
- `/WE = OR(/hit, /RI, CLK_MAR)` (two '32 sections). It goes low when `/RI` arrives (about 85 ns worst case, about 60 typ) and
  rises one gate after the step edge.
  - ⚠ **This is the one marginal path.** The worst-case pulse is about 45 ns, and the AS6C4008's tWP is
    45 ns.
  - At the end, the address must hold for one gate delay (about 5 ns) past the edge, until the MAR changes.
    The MAR's clock-to-out is typically more than 10 ns, and data hold is easy. If the prototype shows any
    flakiness, the fix is one flying wire bringing `/CLK_PLS` (U4D pin 11) to J3 pin 4, after which the card
    writes exactly as U34 does.
- **Register write:** `/LD = OR(/sel, /RI)` into both '161s, clocked by `CLK_MAR`. This is identical to how
  `/NI` loads BANK.
- **Register:** bits 0–6 BANK, bit 7 `EN`. `/RESET` clears it, so MinOS boots with the window off and stock RAM
  at `$C000`.
- Write-only, like the stock BANK register. Software keeps a copy.

### 2.3 Software model

- Writing `$80 | bank` to `$FE80` maps 8 KB bank n at `$C000–$DFFF`.
- Writing `$00` restores the stock RAM there. The 8 KB of stock RAM is hidden only while `EN` = 1.
- A MOD loader converts samples to unsigned and packs them from bank 0 upwards. The 31 sample headers and the
  pattern data (about 1 KB a pattern) can live in banked RAM as well, or in main RAM.
- The mixer switches banks once per chunk per channel (`audio-a1.md` §2).
- **The window size matters.** A channel reading 8 KB at a time crosses a bank boundary at most once per chunk
  in normal playback. A chunk of 260 samples at up to 3× pitch is about 780 bytes.

## 3. Why not '670 windows (B1b) as the default

`74HC670` read-address-to-output is typically about 30 ns and up to 50 ns at 5 V. Add the MAR (about 15 ns)
and the AS6C4008's 55 ns tAA, and data is valid at about 100–120 ns, against a 125 ns step that must also meet
the destination register's setup time. Only a 10–25 ns 512 K × 8 part (IS61C5128 / CY7C1049) closes it, and
those are SOJ-36. The gain, a window per channel, saves about 4 register writes per chunk. That is not worth a
non-DIP part.

## 4. B2 — piggyback, for the record

A daughterboard in U34's DIP-32 socket carries:
- 2 × AS6C4008;
- 2 × '670 mapping `A14–A13` (four 8 KB slots of `$8000–$FFFF`) to 8 bank bits;
- a '688 that snoops writes to `$FE8x` straight off the socket (A0–A15, D0–D7, the stock `/WE`).

Advantages:
- It inherits the stock RAM's clean write pulse and its timing.
- It needs no INH, because it *is* the RAM.
- It can reach 2–4 MB.

Costs:
- The socket has no `/RESET`. The power-up contents of the '670s would remap the OS and the stack, so B2 needs
  a flying wire, or a power-on RC that holds the map at identity until the first register write.
- The slot holding `$E000–$FFFF` must be frozen.
- It is the right answer only if a stacked card is mechanically impossible.

## 5. INH and more than one card (applies to C2, A1b and B1a)

INH has only R5 (4.7 kΩ) pulling it down. A card that drives it through a diode leaves U34 deselected for about
150 ns after its own access (§6.2 of `video-c2.md`). So:
- **Exactly one card is the INH master.** It drives INH push-pull = its own hit OR `/INHREQ`.
- `/INHREQ` is **J3 pin 4**, NC on the mainboard, so it is free for cards to bus among themselves. It has a 1 kΩ
  pull-up on the master, for a 30 ns rise.
- Every other card pulls `/INHREQ` low through an open-drain gate while its decode is active.
- Each card has a master/slave jumper.
- Address ranges never overlap:
  - C2 `$FE00–$FE7F`;
  - B1a `$C000–$DFFF` + `$FE80–$FEFF`;
  - A1b `$FE80–$FEBF` if it is fitted together with B1a, which then takes `$FEC0–$FEFF`. That needs a one-gate
    change to both decodes.

## 6. Recommendation

**Build B1a: 8 ICs, no mainboard change, 1 MB.** Keep B0 in mind as a free +64 KB for code. The two risks are:
- the `/WE` pulse width against tWP (§2.2), which one flying wire closes if it bites;
- J3 being a single header, so C2 and B1a need a stacking connector or a small 2-slot riser carrying the 32
  bussed pins plus pin 4.
