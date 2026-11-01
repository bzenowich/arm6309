# A2: the microcoded audio card for the R2 slot

**Status: chosen, block-level design (2026-11-01).** A2 is the machine's audio card. It is the brainstorm's
microcoded mixing engine, built from 74-series logic, flash and SRAM, costed here for an R2 slot
(`mainboard-r2.md` §2). The FIFO card (`audio-fifo.md`) is the alternative it was compared with.
**The mainboard keeps its 1 MB banking** (§5): A2 does not need it, but programs and data do. It is a block-level design: the microcode has not been written, and
`⚠` marks the claims that would decide whether it works.

## 0. Answer

| | FIFO card (`audio-fifo.md`) | **A2 on a slot** |
|---|---|---|
| Audio-card ICs | 11 | **≈ 30** (26 lean; 31 with 1 MB of sample RAM) |
| Mixing | The CPU, ~45 % at 15.625 kHz × 4 channels (⚠ estimated) | **The card**: 4 channels at 31.25 kHz, or about 8 at 15.625 kHz |
| CPU load | Mixer plus replayer | **Replayer only**, ~2–5 % |
| Sample storage | Mainboard banked RAM (`mainboard-r2.md` §5) | **On the card**: a 512 KB SRAM |

The brainstorm put A2 at 18–22 ICs. That figure assumed the engine could borrow the video card's horizontal
counter as its program counter, and the video card's bus port. On its own slot it has to supply both, which
costs about 8 more.

## 1. Architecture

**Engine clock.** Every register is clocked by `CLK_MAR`, 8 MHz, from the bus.
- The netlist shows `CLK_MAR` = U6A `NOR(RC clock, GND)`, a free-running clock that never stops. So
  256 steps make one 31.25 kHz sample period, exactly.
- The CPU's posted writes are in the same clock domain.

**Sequencer.**
- A step counter addresses microcode flash.
- A pipeline register holds each 16-bit control word for a whole step.
- The word holds:
  - a 6-bit state-RAM address;
  - a 4-bit destination, decoded by a '154;
  - a 3-bit source, decoded by a '138;
  - a 2-bit table operation;
  - 1 bit that hands the state-RAM address to the CPU's posted-write latch.
- The microcode has no branches. Every period runs the same 256 steps.

**The ALU is a lookup table**, in the 64x4's own style.
- A 512 KB SST39SF040 is addressed by `{op[1:0], carry, A[7:0], B[7:0]}`. That is exactly 19 bits.
- The four operations are:
  1. `A+B+c`;
  2. the carry out of `A+B+c`;
  3. sample × volume, which is the volume table;
  4. `A xor $80`, the unsigned output bias.
- One chip therefore replaces two '283s, the gating to pass operands through, and a separate volume ROM.
- A and B are '377 latches that drive the flash's address pins all the time.

**Sample address.** Three '377s hold a 19-bit position, loaded from the position update as it passes on the
internal bus. They drive the sample SRAM's address pins directly, so no address mux is needed.

**Channel state** (position 24 bits, step 16, volume, loop delta) lives in a small state SRAM. The microcode
addresses it.

**Loops without branches.**
- The CPU writes a 24-bit loop delta and then a `valid` byte (0 or 64).
- Every period the engine adds `delta × valid / 64`, using the multiply table, and clears `valid`.
- A torn 3-byte write is never applied, because `valid` is written last.

## 2. Step budget per 256-step period (31.25 kHz)

| Work | Steps |
|---|---|
| Position += step: 3 bytes (sum → state, sum → position latch, carry) | 13 |
| Loop delta × valid, added to the position, `valid` cleared | ~20 |
| Sample → A, volume → B, product → B, accumulator → A, sum → accumulator | 5 |
| **Per channel** | **~38** |
| 4 channels | 152 |
| Clear the two accumulators, bias them, latch the L/R DACs, increment the tick counter into the mailbox | ~10 |
| CPU transfers: state writes (2 steps), sample uploads (~16 steps each, with a pointer increment) | ~90 spare |

- That leaves room for 4–5 uploads a period, ~150 KB/s, so a 100 KB MOD's samples load in under a second.
- At 15.625 kHz a period has 512 steps, which is room for about 8 channels.

**Timing.** All of these are inside the 125 ns step:

| Path | Calculation | Total |
|---|---|---|
| Table | '377 t<sub>CO</sub> 15 + flash 55–70 + setup 10 | ≤ 95 ns |
| Sample | '377 15 + SRAM 55 | 70 ns |
| Microcode | '161 15 + flash 70 + '574 setup 10 | 95 ns |

⚠ The table path needs the -55 or -70 grade with a real margin.

## 3. CPU interface (`$FE80–$FEBF`)

- **Writes are posted.** Data goes into a '574 and the address (6 bits) into another '574. Both are clocked by
  `OR(/sel, /WE)`, as `audio-fifo.md` §2 does, and the same strobe sets `pend`.
- The microcode's transfer slots write the posted byte into state RAM. A slot's write enable is gated by
  `pend` in hardware. So an idle slot cannot replay a stale write over a position the engine has since moved.
- **Sample upload:**
  1. The CPU writes a 19-bit pointer once into state.
  2. It then writes each byte to the data register.
  3. In an upload slot, the microcode writes the byte to `sample[pointer]` and adds `pend` (0 or 1) to the
     pointer. A spare '125 gate puts `pend` onto the internal bus, which is what makes the increment
     branchless.
  4. The CPU polls `pend` before each byte.
- **Reads:**
  - a '125 returns `pend`;
  - a mailbox '574 returns the period counter, which the microcode writes. That is the replayer's timebase,
    since the machine has no interrupts.
  - `INH` = the select, as on the FIFO card (`audio-fifo.md` §2).

## 4. Chip list

| Block | Parts | ICs |
|---|---|---|
| Bus interface | '688; '574 posted data; '574 posted address; '74 (`pend`, carry); '125 (status, `pend` → internal bus); '574 mailbox | 6 |
| Sequencer | 3 × '161 (9-bit step and rate jumper); 2 × SST39SF010 microcode; 2 × '574 pipeline; '154 destinations; '138 sources | 9 |
| Datapath | SST39SF040 table; 2 × '377 A/B; 3 × '377 sample address; state SRAM (6116 or 62256); AS6C4008 samples | 8 |
| Output | 2 × '377 DAC latches; MCP6002 | 3 |
| Glue | '04, '00, 2 × '32: the select, INH, SRAM `/WE` phase gating, `pend` gating, the address hand-over | 4 |
| **Total** | | **30** |

Adding a second AS6C4008 gives 1 MB of samples: **31**.

**Lean variant: 26.**
- Fix the rate at 31.25 kHz, so 2 × '161 do: −1.
- Time the replayer off the video card's VSYNC status instead of the mailbox: −1.
- Use the step counter itself as the state-RAM address, which drops the second microcode flash and its pipeline
  register: −2.
  - ⚠ A variable written at a different step from the one that reads it then needs two addresses. That only
    works with a read-then-write inside one step on a 15 ns state SRAM, and it makes the microcode much harder
    to write.

## 5. System level: what A2 changes elsewhere (decided: keep banking)

With the samples on the audio card, **the mainboard's 1 MB banking no longer has an audio job**. Samples were
its stated purpose.

R2 without banking keeps:
- the four-page VRAM shadow (one AS6C4008 with A16/A17 from the '11);
- `/CE` straight from U7A.

It drops 9 ICs: the second RAM, 2 × '161, 2 × AC157, the '688, '00, '20 and '139.

| Machine | Mainboard vs. stock | Audio | Audio total | CPU spent on audio |
|---|---|---|---|---|
| R2 + FIFO card | ±0 (with 1 MB banking) | 11 | **+11** | ~45 % (est.) |
| R2 without banking + A2 | −9 | 30 | **+21** | ~2–5 % |
| **R2 + A2 (banking kept for programs and data): chosen** | ±0 | 30 | **+30** | ~2–5 % |

**Decision (2026-11-01): keep banking.** It is the CPU's only way past 64 KB, for programs, MOD pattern data
and file buffers. The FIFO card needed banking for its samples, and A2 does not. A MOD loader can still stage a
file in banked RAM before uploading its samples to the card.

## 6. Verdict

- **A2 costs about 19 ICs more than the FIFO card.** If the mainboard drops banking, the net is about 10 more.
- What those chips buy:
  - roughly half the CPU back;
  - 31.25 kHz instead of 15.625 kHz for 4 channels;
  - headroom for 8 channels.
- It is the only route to Paula-class playback that leaves the 64x4 free to run a game.

Costs that are not chips:
- **The microcode** needs an assembler and a cycle-accurate model before the board is laid out.
- **Three flash chips to program.**
- **The table-flash timing**, in §2.

**Decision (2026-11-01): build A2.** Next steps:
1. A microcode assembler and a cycle-accurate model of the engine.
2. Write the 256-step period, and check the step budget in §2.
3. Check the table-flash timing (§2) against the chosen grade.

The FIFO card stays as the fallback if the microcode or the timing does not close.
