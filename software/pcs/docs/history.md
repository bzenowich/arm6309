# `pcs` — history

Superseded claims from [`pcs.md`](pcs.md), with the date each moved and what replaced
it. `CLAUDE.md`'s rule: **specs describe only the present design**. Entries before
2026-09-24 were written in `hardware/video3/docs/history.md`, when `pcs.md` lived under
`video3/docs/`, and moved here with it.

## `pcs.md` §5 — "the `pcs` module must stay under 32 KB" (2026-09-24)

Superseded the same day it was written, by the core-and-libraries layout (§5,
`pcscore.inc`). The paragraph said:

> ⚠ **The `pcs` module must stay under 32 KB.** With 21 KB of data, one byte over is five
> 8 KB blocks plus three, `F$Fork` answers `Error #207`, and nothing runs. The kit bitmap is
> stored at world resolution and cropped to the bin for exactly this reason; it is 31.1 KB
> today.

The limit it describes was real: the redrawn tool icons had put the one module 268 bytes
over four blocks, and `F$Fork` answered `Error #207`. The user's direction was not to be
bound by a 32 KB chunk at all, so the editor, its screen and the file layer became
libraries paged through one window slot, and the core is 22.8 KB.

⚠ **One gate number moved with it, for a reason that had nothing to do with `pcs`.**
`f0` had reported *"416 of 153600 card pixels differ, all of them part animation"* on
every run. All 416 were the screen's top-left 64 × 8, in colour 27: the leg stopped on the
shell's echo, after `pcs` had exited, and the window driver's repaint of that corner was
in the dump. `checkpbt.py`'s part-art tolerance let it through because it happened to be
colour 27. `LibFini` made the exit slower, the dump landed before the repaint, and the
count went to 0. `f0` now stops on `PCS-RAN`, as `run` always has.

## `pcs.md` §8 — "the 6809 side does not yet agree" (2026-09-24)

The bullet said:

> - ⚠⚠ **The editor's database operations are modelled and gated but the 6809 side does not
>   yet agree.** `pcsedit.py` and its self-tests are the specification and are green; the
>   bench's `m6` leg runs the same twelve-edit session on the machine and compares what each
>   step came to, every byte of the object area and the whole span database — and it is
>   **asked for by name** (`RUNS=m6`) until it passes, so the default bench stays honest.
>   What is established by measurement: the record each operation builds is byte-identical to
>   the model's, and the object area comes back with the original object count, so something
>   between the rebuild and the commit is undoing the session.

**What was really wrong.** The measurement it quotes had not been made: the session
**hung in its first edit**, the progress port stuck at `$20` until the 90 s budget ran
out, and the "machine took" column was VRAM nothing had written. Six defects lay behind
it, each hiding the next:

1. **`PEAdd` stored the template index after `lda #$FF`**, so every add asked for
   template 255, `PETPtr` walked off the end of `PCTmpl`, and the converter was handed a
   record with no vertices. It spun in `PKVtx`'s horizontal-edge walk (a trace's PC
   histogram named it in one run).
2. **`PKAlign` reset its rotation counter every time round** (`clrb` before looping, and
   B used as scratch by the copy), so a polygon whose every Y was equal rotated for ever.
   The refusal the routine exists to make could never be made.
3. **The editor started from a played table.** `PBPlay` runs for every mode and borrows
   `L[8]`; the port had no `CLOSEOBJS`. Mode 6 now restores a snapshot, and `PBClose`
   exists for the play-to-edit path.
4. **`template_record` kept Budge's `(HDIV8, HMOD8)` in `L[3]`/`L[4]`**, where every
   loaded table's record holds one pixel column (`pcsfile.rekey`). `PEAdd` translated a
   byte column by a pixel displacement; a rollover placed at x = 96 put its art at 198.
5. **`PEClmp` compared a room of 0..253 as a signed byte**, reading 238 − 13 = 225 as
   −31, so a bumper dragged up 5 went up 31. It clamps in 16 bits now.
6. **`PEDel` never set `perep`**, so it inherited the previous edit's. After a cut of
   object 1, the next delete "replaced" object 1 with the bytes at address 0.

`PCS_EDIT_UPTO=n` (`mkpcs.py`) truncates the session for bisecting; items 3–6 were found
with it, one run each.

## `pcs.md` §9 — "two of the four shipped tables do not paint correctly" (2026-09-23)

Both were fixed on 2026-09-23. The entry is kept because the two defects shared
one symptom — a table painted 20 % shut — and had nothing else in common, and
because of how they were told apart.

> - ⛔ **Two of the four shipped tables do not paint correctly**, and the span
>   databases are **byte-identical to the model's** on all four — so it is in the
>   painting, not the converter. `DEMO1` and `DEMO3` are within 0.26 % of the
>   model; `DEMO2` is 20 % out and the cause is known — its backdrop has **more
>   than one span on 73 of its rows**, and `PCRow`'s complement is written for a
>   single-span backdrop (§2). `DEMO4` is 21 % out with no multi-span rows and no
>   second B-polygon, and that one is not yet explained.

⭐⭐ **The method, which is the part worth keeping.** `PCRow` was transliterated
back into Python — twenty lines — and diffed against `pcspak.render` over all
**29** shipped tables. That is a second's work per table and it separated the two
faults immediately:

| | |
|---|---|
| `DEMO2`, `META PIN`, `LEECH`, `INSTANT EXERTION`, `BONUS BALL` | the model **reproduced** the error, to the pixel — so it is the algorithm |
| `DEMO4` | the model was **exact** — so it is *not* the algorithm, and the machine and the model must be reading different data |

⚠ **"The databases are byte-identical" was the claim that had to be wrong**, and
it was: re-read record by record, `DEMO4` differed on **34 of 200 scanlines**, in
one object and in nothing else.

### 1. `PCRow`'s complement was per-record, not per-run (`DEMO2`)

`DOSCN5` packs a concave backdrop's four or six crossings as two or three
**consecutive records of object 0**. The complement of the *run* is
`[0, xl₁] [xr₁, xl₂] [xr₂, 159]`; the complement of each record taken alone
re-paints `[0, xl₂]` over the open area the first record just opened. 73 rows of
`DEMO2`, 55 of `LEECH`, 16 of `INSTANT EXERTION`. `PCRow` now walks the run
(`rw5@`–`rw7@`), which is what `pcspak.render` had always done.

### 2. ⛔ `PKIns` compared a slope made of two different edges (`DEMO4`)

`ADDSTARTS6` breaks an x tie between two edges by their **8.8 slopes**, signed.
The 6809 read each slope as a word:

```
                    ldd       adxcoeff,y
                    cmpd      adxcoeff,x
```

with a comment asserting *"adxcoeff and adxfract are adjacent and big-endian"*.
⛔ **They are two PARALLEL ARRAYS indexed by edge** (`pcsdata.inc`), so
`adxcoeff,y` is this edge's integer part followed by **the next edge's**. It
assembles, it is a plausible 16-bit compare, and it decides the tie with a number
belonging to a third edge.

`DEMO4`'s object 10 is a triangle `(4,66) (18,89) (4,100)` — a **vertical** left
edge and a sloping one leaving the same vertex, so the tie-break is the whole
answer. It went the wrong way, the two crossings came out in the opposite order,
and the record read `(9, 10, 4)` instead of `(4, 10, 9)` for 34 scanlines.

⚠ **`blt` is right and needs no help**: on overflow the 6502 falls back to the
sign of `ADXCOEFF,X`, and X and Y have opposite signs exactly when the subtraction
overflows, so `N ⊕ V` and the `BVC` fallback agree on every input. Only the
operands were wrong. ⚠ And `pcspak.py` had the *other* half of it — `_s16(X - Y) < 0`
is the wrapped sign, not a signed compare; it is now `_s16(X) < _s16(Y)`.

### 3. ⛔ …and a reversed span then underflowed the painter

A reversed record is **legal 6502 output**: the active list is sorted when an edge
is *inserted* and never re-sorted as its x steps, so two edges that cross while
they run together emit `(xr, obj, xl)`, and `DOBAR` draws from A to X whichever
way round they are. Five of the 29 tables carry one — `FIREBALL` has 55 — and
`pcspak.render` swapped. `PCRow` did not: `2*xr + 2 - 2*xl` went negative, `PCFill`
read it as 65,528 and painted 256 columns at a time until it walked out of the
row. The new `PCSpn` swaps, and both arms of `PCRow` go through it.

⚠ So fix 2 removed *this* table's reversed span, and fix 3 is what stops the next
one — they are separate, and only fix 3 covers `FIREBALL`.

## `pcs.md` §2, §4 and §8 — the whole-table repaint, and a drag with no preview (2026-09-24)

Superseded by the live drag and the margin-composed row repaint (§8, `pcsui.inc`'s `Pv*`
and `RpRows`). §8 said:

> After an edit that took, `EdDone` re-keys and repaints the whole table; a paint only
> re-fills, which `PEPaint` does itself. ⚠ **A press and release that both fall inside
> a repaint are lost** — about a second — because the loop does not sample the mouse
> while it draws.

§2's XOR table gave the drag preview as *"repaint the object's damaged rows from the DB"*,
which was never built: until this entry nothing moved on the screen between the press and
the release, and the whole table was wiped to black and repainted after every edit. §4
reserved the margin for *"the part-art bank and the magnifier's backing store"*; the
art is blitted straight out of the module and the margin now holds the repaint's bands
and the dragged part.

⭐ `e0`'s final 153,600-byte picture comparison is what gates the change from a
whole-table repaint to one that covers only the damage: a row the damage range missed
would keep the old picture and fail it. It passed on the first run.

## `pcs.md` §8 — "the damage is a whole row range", and PLAY "not yet built" (2026-09-24)

Superseded by two damage bands with the art clipped to them (`pcsobj.inc`'s `PBDmR`,
`PBRep`), `EdPlay`, and mode 24. §8 said:

> ⚠ **The damage is a whole row range across the table**, which is honest but coarse; a
> column range would be the obvious next economy, and nothing measures the cost yet.

and of the tool bar, *"the other eight are recorded and not yet built"* (PLAY was one).

⭐ **It was measured when PLAY first ran from a table built in the editor**: 7 frames a
second. A dots-weighted PC histogram (`TRACE_AT`/`TRACE`, CLAUDE.md's `pchist.py` method)
put `PCBlit` at 31 %, and the band told why: every fourth frame it ran from the ball's row
to row 230, because a flipper sweep is legitimate damage and one range has to span
everything between. Three changes, each needed:

- **the art is clipped to the band** — before this every picture that crossed a damaged
  row was blitted whole;
- **two bands**, so the flippers and the ball are two short ranges and not one long one;
- **the ball damages its own seven rows**, not the 23 every other part gets (`PBDmg`'s
  2 above to 20 below).

20–30 frames a second after. ⚠ `m4`'s final-picture comparison is what gates a band that
misses a row.

Two more from the same work, both of which presented as "the ball does not launch":

- ⛔ **A table built in the module played at `wset` = 0.** Only a file carried sliders, so
  `pcs 22`/`23`/`24` ran with `GRAVTBL`'s `$FF` — gravity once in 256 frames. The defaults
  are now set before `Build`.
- ⛔ **`LAUNCHHIT` needs the button held on a frame the ball touches the plunger**, and a
  ball dropped onto it bounces for a second or two. A scripted half-second click missed
  every contact. `mkpcsbuild.py` holds it for 3.5 s.

And a scripting trap: `mkpcsbuild.py`'s clock followed only its `at` lines, but `at` is
absolute and `+` relative, so the next `at` landed inside the gesture before it — a tool
click fired in the middle of a 2.2 s vertex drag, which the machine rightly took as its
release. `e1` caught it as a record whose release was at the tool bar.

⛔ **And the exit died with `PCS-NOLIB` after a game played from the editor.** `LibFini`
unlinked each library through the window with `F$UnLink`, which needs the module mapped
and leaves the caller's map to the kernel's per-process block link counts. It now empties
the window once and `F$UnLoad`s each library by name.

## `pcs.md` §8 — the editor's UI "not written", and "nothing rebuilds the run chain" (2026-09-24)

Superseded by `pcs 23`, `pcsui.inc`'s `EdLoop` (§8, gated by `e0`). §8 said:

> ⚠ **Nothing rebuilds the run chain after an edit yet**: `vlo`/`rcn` point into the
> object area, which `PERbld` rewrites, so the editor UI has to re-key (`PBPlay`'s first
> half) before it draws parts again.

and

> ⚠ **Not written**: the editor's UI (tools, bin, drag, magnifier, World panel), the wiring
> kit's UI, load and save, and `desk` integration.

`PBKey` is that first half, and `EdDone` runs it after every edit. Four defects fell out
of the first `e0` runs, each in code older than the loop:

- ⛔ **`pcs` forced 120 frames whenever no table file was named.** `pcs.asm` tested
  `bne` on **`PFArg`'s flags** to decide whether a frame count had been given, not on
  `frames`; the loop ended after the first gesture. It now tests `frames` and falls back
  to `DEFFRM` when it is 0, so `m0`'s hold went from 120 frames to the 30 it asks for.
- ⛔ **`EditO` was row 505, inside `PCDump`'s rows 500..508** for a table the size of
  `PCDemo`. It is 510. And mode 23 dumps 2,048 bytes of it, not mode 6's 512: the demo
  table is 610 bytes before a part is added, and the first full run compared 512 and
  called byte 512 a difference.
- ⛔ **`PEPaint`'s toggle to 0 left the old colour on screen.** It re-filled without
  erasing, and `PCFill` refuses colour 0, so an object cleared to "unfilled" kept its
  paint. It wipes the rows first now.
- ⛔ **In the editor the ball was drawn at its last game's `X1`/`Y1`**, so a dragged ball
  stayed behind. `PBArtI` draws it from its header when `pbedk` is set, as the model's
  `render_table` always did.
- ⚠ And a PS/2 script's `origin` has to be where the pointer really is. The first script
  said `320 240`, and every press landed 320 left and 240 up of where it was meant.

## `pcs.md` §5, §6 and §8 — three libraries, "no free-hand layer", the magnifier "not written" (2026-09-24)

The magnifier became library 4 (`pcsmg`) and the free-hand layer a paged bitmap
(§5). What the spec said before:

> ⭐ **`pcs` is a resident core and three libraries** (`pcscore.inc`, 2026-09-24).

> `LibFini` unlinks all three on every exit. … a card must carry all four modules

> ⚠ **Still open**: `pcs` cannot **save**, and the container carries no free-hand
> magnifier layer. The format has the room, and the loader refuses a payload longer
> than the object area, so a longer one is a version it does not know rather than a
> buffer it overruns.

> - ⚠ **Not written**: the magnifier, the World panel, the tool bar's other seven tools, …

> **on a tool**: the first five (hand, pointer, scissors, hammer, brush) become the
> tool; **PLAY** plays the table (below); the other seven are recorded and not yet built.

§6 listed `pcsedit.inc` as "EDIT.s — tools, bin, magnifier, World (step 4)"; the
magnifier is `pcsmag.inc` and the tools, bin and event loop are `pcsui.inc`.

⚠ **The layer's first design was capped, and wrong twice over.** It kept a fixed number
of `(y, x, colour)` triples in the data area, sized by the bytes left there, and
refused a plot past the cap. The user's direction: *"we have literally 8 MB of RAM, a
paging MMU, and relocatable code. Why are you worried about memory space?"* — so the
layer is a whole bitmap in eight `F$AllRAM` blocks. ⛔ Its first paged version then gave
the layer **a window slot of its own**, and `pcs` has none free (§5: seven slots, three
data, three core, one library window): `F$MapBlk` would have answered with an address
other than the one wanted, or failed, and the layer would silently not exist. It pages
through the **library window** instead, by core code that puts the caller's library back.

## `pcs.md` §8 — "`pcs` cannot save" (2026-09-24)

Superseded by the DISK panel (`pcsdisk.inc`, §8) and the `d0` leg. The paragraph
said:

> ⚠ **Still open**: `pcs` cannot **save** — `PFSave` is written, trailer and
> all, and nothing in the editor calls it.

⛔ **And `PFSave` had never run correctly.** Its payload length was summed with
`lda ,x+ / clrb / addd`, which adds each record's length **times 256**, so the
first SAVE the panel made asked `I$Write` for tens of kilobytes out of the data
area and was refused with `PF.EWrt` — after the file had been created and its
header written, so the card then held a `mytbl.pbt` whose header claimed a payload
longer than the object area, and loading it was refused with `PF.EBig`. The first
`d0` run caught both, one record each, on the first SAVE and on the LOAD of what it
had written. Nothing had called `PFSave` before, so nothing had seen it.

⛔ **And under it, a second one**, which the first had hidden. With the length
right, the SAVE still said `PF.EWrt`, and the card held the header, the payload
and a trailer whose count said 1,220 pixels and which carried none. After a
pixel was buffered, `psY@` pulled X and branched on carry — and when the buffer
was not yet full, the carry was the one `cmpa #LY.Buf` had just left, set
whenever `lyk` < `LY.Buf`. So the first pixel of every layer was a write error.
A table with no layer saved correctly throughout, which is the only kind anything
had tried.

## `pcs.md` §4, §5 and §8 — "a click can be missed", "the margin is shared", and a gesture "still lost" during a repaint (2026-09-24)

Superseded by the mouse queue (`pcsin.inc`'s `UISamp`/`UIPop`), the kit cache
(`KitBin`) and the `c0`/`c2`/`cX` legs. §4 said:

> | ⚠ **A click can be missed** | a polled loop that repaints samples the button once a pass, so the mouse is sampled **inside** the repaint loop |
> | ⚠ **The margin is shared** | the ROM toolbox's glyph strike sits at column 640, rows 320–472. Our stores stay above row 320 |

The first row described a remedy that had not been built: nothing sampled the mouse
inside any loop. The second was a precaution written on 2026-09-23. The strike is
per screen and is dropped whenever `CG.SGen` changes (`ca_scr.asm`), and `pcs` owns
its screen and draws no window text through the toolbox, so the rows below 320 were
free all along. The kit cache is the first thing to use them.

§5 listed `pcsui`'s exports as `KitDraw`, `IconDraw`, `PickDraw`, and the core as
22.8 KB. The picker moved to `pcsmg` when `pcsui` reached 7,988 bytes.

§8 said:

> ⚠ **A press and release that both fall inside a repaint are still lost**, because
> the loop does not sample the mouse while it draws; the repaint is now a band of rows
> rather than the table, so the window is shorter, and nothing measures it.

⛔ **The first queue sampled only in `PCWait`, and `c0` lost a click anyway.** The
lost press lasted 0.30 s, from 41.758 s to 42.061 s of machine time, while the
editor rebuilt the span database after a refused vertex drag. That is ~0.4 s of
`PKEd6`/`PKMerge`/`PKSw3`/`PKAppend` with no VRAM access, so it never reached
`PCWait`. A PC trace answered this in one run. `PKSweep` now samples once per
scanline.

⛔ **And the core crossed into a fourth slot on the same change.** At 24,594 bytes
`pcs` needed a fourth 8 KB slot, `LibInit`'s `F$Load` found no room to map a
library, and every leg printed `PCS-NOLIB` and exited `$E9`, which is also
`PKDispX`'s progress code and so pointed at the scan converter. `TxTest` moved to
`pcsmg`, and `pcs.asm` now refuses to assemble past three slots. ⚠ **The libraries'
own `ifgt *-8192` guards had never worked**: each emitted an `fcc` string, which is
bytes and not an error. They use `error` now.

## `pcs.md` §8 — "the World panel not written"; `status.md` — "`wset` … is not editable" (2026-09-24)

Superseded by the WORLD panel (`pcsworld.inc`, in `pcsmg`), gated by `w0`. §8's
open-items bullet said:

> - ⚠ **Not written**: the World panel, the tool bar's other five tools, the
>   wiring kit's UI, and `desk` integration.

and `status.md`'s table row:

> | The World panel — four sliders | part of `EDIT.s` | `wset` already loads and drives the physics; it is not editable |

`w0`'s first run was green.

## `pcs.md` §5 and §8 — "`CMDMENU`'s rectangles unchanged", and "`desk` integration not written" (2026-09-24)

Superseded when the three paint pots left the tool column and `pcs` went on the
desktop. §5 said:

> ⛔ **Each is centred in its tool's `CMDMENU` rectangle, which
> is unchanged**, so the hit test is the original's and only the picture is finer.

The pots' rectangles (WHITE, GREEN, VIOLET: world rows 64–93) had never been drawn —
the picker replaced them — but they were still hit rectangles and tools 5–7, so a
press in the gap between BRUSH and PLAY was recorded as a tool that did nothing. They
are gone; PLAY, MAGN, WORLD, WIRE and DISK moved up 30 world rows (60 card rows) and
became tools 5–9 (`ED.Play` 8 → 5, `ED.Magn` 9 → 6, `ED.Wrld` 10 → 7, `ED.Disk`
12 → 9), and every script's clicks on them moved with them.

§8's open-items bullet said:

> - ⚠ **Not written**: the tool bar's other four tools, the
>   wiring kit's UI, and `desk` integration.

and `status.md`'s rows:

> | The tool bar's other tools | part of `EDIT.s` | the wiring kit and the rest are recorded when clicked and do nothing yet. …

> | `desk` integration | — | no icon, no `IcTab` entry, no Applications item |

## `pcs.md` §4 and §8 — "a library part cannot be painted" (2026-09-24)

Superseded when the brush started colouring a library part's art, so that
Astro Blast's flippers could be painted light blue and a new bumper yellow. §8's
brush bullet ended at *"painting a colour an object already has clears it to 0"*.
`PEPaint`'s header and `pcsedit.paint`'s docstring said:

> ⛔ A LIBRARY PART CANNOT BE PAINTED - `CMP #<LIBOBJ / BEQ PAINTO4` returns
> without touching it, because its picture is its art and its polygon is the
> invisible collision shape.

That was the 6502's rule and the port kept it. The original's art was 1bpp,
so there was nothing to colour. `WM.Sprite` draws the art in any palette
entry, so the port now keeps the part's colour in `FILLCOLOR` and gives it to
the art (`artcolr`, `PBArt`) and never to the polygon (`objcolr` stays 0). Every
shipped table's library parts carry Apple `FILLCOLOR` 16, which `FROM_APPLE`
maps to 0, so every existing table still looks the way it did.

## pcs.md §8 - the damage bands, as they stood until 2026-09-24

Replaced by four bands composed in the margin, a reach taken from the part's own
template, and a column-wise `PCBlit` with an early cull (`pcs.md` §8). The repaint on
the screen showed as a flash of wiped rows in 93 of the Astro Blast demo's play frames;
after the change, 1 or 2. Frame rate went from ~9 to 35-40 frames a second over the same
traced window (flipper frames ~450 ms to 90-130 ms).

  ⭐ **The damage is two bands of rows, and the art is clipped to them.** A frame's
  damage merges into whichever band it touches (within 4 rows), or into the empty one,
  or else into the nearer; the two merge if they come to touch. The ball damages only
  its own seven rows; any other part, its rows from 2 above to 20 below its top. So a
  flipper sweeping at the bottom and a ball at the top repaint two short bands and not
  the table between them. Each band is wiped, painted, and has **only its own rows** of
  every picture blitted back (`pcclo`/`pcchi`). ⭐ That took a game on a table built in
  the editor from ~7 to 20–30 frames a second; `PCBlit` of whole pictures had been a
  third of the time.
  ⚠ **The repaint is on the screen**, so a wiped band can show for part of a frame (a
  thin dark line, now and then, on the demo's sheet). The editor's margin composition
  (`RpRows`) is the fix if it matters.

## pcs.md §8 - `Bye` did not restore the card (until 2026-09-24)

`Bye` released `SS.Excl` and sent `DWEnd` with the card's `WADV` and WMODE as the last
drawing left them. Harmless while `PCBlit` ran along rows; once it ran down columns
under `WADV` 01, quitting from PLAY handed `desk` a card that drew its repaint as
columns - found on the Astro Blast demo's contact sheet, not by any bench. The pin leg
quit from the editor, which ends on `WADV` 00, and passed with the defect in; it plays
first now, and a mutant `Bye` fails it on two claims.

## `pcs.md` §1, §5a, §5b and §8 — one tick a frame, and a plunger set by the pointer (2026-09-25)

Replaced by the tick rate paced off the VBL counter and the held plunger (`pcs.md` §5b).
The game ran one `PBStep` a VBL-locked frame at 35–40 frames a second, where the original
ran ~300 ticks a second, so gravity (a per-tick mask) was about **8x too weak in ticks and
~70x in rows/s²**, and every animation rate and the launch with it. Found by the user
("the gravity should accelerate the ball significantly more"), who suspected a factor
of 2 from the 1 MHz / 2 MHz clocks; the gravity table and `RNMove` were exact, and the
factor was the tick rate. The plunger's pull had been the pointer's Y and it fired on the
press, so holding the button did nothing.

§1's table said:

> `TIMETBL HEX 302018100C080401     speed   — the sub-steps a frame`

§5a said `BDX`/`BDY` were in "1/32 px per frame". §5b ended:

> ⚠ **And the frame rate.** The original is a busy-wait (`WAIT`, `TIMETBL`), not VBL-locked,
> and gravity, flipper sweep, animation rates and the drain delay are all counted in *frames*.
> We lock to the card's 59.94 Hz VBL and `wtime` is recorded rather than spun.

§8 carried:

> - ⚠ **`TIMETBL` re-derivation is an unmeasured number** until the program runs at frame rate.


## `pcs.md` §5b and §8 — damage taken every tick, and bands the table's width (2026-09-25)

Replaced the same day by `PBDiff` (the damage is what changed since the last repaint)
and a column window on every band (`pcxl`..`pcxr`). Once a game ran ~300 ticks a second
and repainted ~10 times, damage taken per tick was the union of every place the ball had
been between two repaints — bands up to 77 rows — and each band was repainted across all
160 columns for a ball ten wide. §5b said:

> ⚠ **Measured on the host emulator in mode 20 on `demo2`** (2026-09-25): 300–313 ticks a
> second with the ball on the plunger, 185–240 through the launch, and **113–150 while the
> flippers work** — a flipper's repaint is 90–130 ms, so the game runs slow in exactly the
> moments that are busiest. The object walk is six instructions a part that does not run
> (`PBTick`); the rest is the repaint.

and §8's open item:

> - ⚠ **A game reaches its 300 ticks a second only while the repaint is cheap** (§5b): 113–150
>   with the flippers working. The flipper frame's repaint is what is left to buy.

§8's description of the repaint said:

> - ⭐ **The animation's repaint is built.** A part whose state byte or whose art's top row
> changed damages a row range; at the end of the frame those rows are **erased**, repainted
> from the span database and every picture over them put back. ⛔ The erase is not optional
> and not obvious: a library part's polygon is unfilled, `PCFill` refuses colour 0, and the
> backdrop paints its *complement* — so a repaint never writes the open playfield at all,
> and the previous frame stays underneath.
> ⭐ **The damage is four bands of rows, and each is composed in the margin.** A
> frame's damage widens a band it touches, else takes an empty one, else widens the
> last (`PBDmR`). The ball damages only its own seven rows; any other part, from 2 rows
> above its top to the height of **the tallest frame of its own template** below it
> (`PBDmg`, off `PCPIdx`/`PCFrm`), so a flipper's band is its sweep and not a fixed 20
> rows. Each band is composed off-screen at columns 640..1023 in chunks of at most 160
> world rows (`PBRepB`: wipe, paint, and only that band's rows of every picture), then
> copied onto the table by the copy engine in one rectangle - so a repaint never shows a
> wiped band.
> ⭐ **`PCBlit` works down the columns**: it culls a picture wholly outside
> `pcclo`/`pcchi` before touching the card, clips the top and bottom by arithmetic, and
> sends each byte-column as one pointer and `bh` `VDATA` stores under `WADV` 01 (next
> row, same column). ⭐ `PCIsB` reads the part's kind out of `objkind`, a table
> `PKColrs` fills when a table is keyed, instead of walking the object area per picture.
> ⭐ Together: a ball-only frame ~30 ms and a flipper frame 90-130 ms, 35-40 frames a
> second over a traced window of Astro Blast (2026-09-24).

Measured between the two changes (damage by diff, bands still full width): 188–300
ticks/s, flipper repaints 150–240 ms, ball bands 7–27 rows. With the window: 229–341,
118–142 ms.

## `pcs.md` §8 — "the four `DEMO*.PB`", and Astro Blast taken for DEMO1 (2026-09-29)

Replaced by five tables on the card, `DEMO5` being Astro Blast (`status.md`, 2026-09-29).
The spec said *"the four `DEMO*.PB` are there today"*, and `pcsfile.py`, `mkpcs.py`'s
generated header and `pcsfl.asm` said:

> DEMO1 is Astro Blast, the one PCS boots with.

That was never read off a disk. Commit `1dfe9c7` ended *"Point it at a GAME disk and it
will find Astro Blast"*, a prediction; `9818ff0` wrote it down as fact. Neither the Asimov
image nor `pinball2.dsk` carries a table of that name, and the 2026-09-24 Astro Blast demo
(`pcs-astro.mp4`, `run-astro.sh`) recoloured and played `DEMO1`. The real table is
`DEMO5.PB`, on the FASTDSK rip added 2026-09-29.

## `pcs.md` §5 — the shipped tables' saved screens were not read (until 2026-09-29)

Until 2026-09-29 `pcsfile.py` read a shipped `.PB` as its LOGIC, WSET and object
records and stopped there, and every table reached the card with no free-hand layer.
The bytes after the object records — the Apple II's compressed hi-res screen, which
`SAVE` writes after drawing the display with `SCANMODE=$80` — were never decoded, so
Astro Blast played without its balls-and-arrows art and every title (ASTRO BLAST,
Billy MASTER BLASTER, META-PIN) was missing. Found when the user noticed the table
had no FATBITS art and asked whether the files were being decoded correctly.

Two things were tried on the way and dropped. Reading `80 80` as a literal `$80` gave
short pages for SOUNDTRAK and BUMPER PYRAMID; the Asimov disk's own loader at `$D619`
then settled it — `80 N` is a skip of N whatever N is, and a literal `$80` cannot be
written at all. The four `pinball2.dsk` tables that still do not decode (FASTER short
at 7,276 bytes; ILL SECRETS, THE HOOK and HIT AND ROOM long) share no sectors with
any other file, and are left without art.

`PGPanel` moved from the core (`pcsgame.inc`) to `pcsfl` (`pcsdump.inc`) the same day,
called from `PGZero`: the core was at 24,572 of 24,573 bytes and `LyRaw`, which the
title needs, had to be core code because it maps the library window.

The first cut split the screen at Apple x 160, the kit panel's edge (`TITLE_X = 160`,
`TI.W equ 120`, "x 160–279 is the title"). Astro Blast's title starts at x 156, so its
first four columns went into the free-hand layer and were drawn on the table's right
edge, with a gap between them and the rest of the title in the panel. Replaced the same
day by a split at x 154, which is past every shipped table's art (DEMO4's ends at 153).

## `pcs.md` §5b and §8 — a fixed tick rate a speed level (until 2026-09-29)

Replaced by the Apple II's clock (`pcs.md` §5b, `pcsclock.inc`). The rates came from the
Apple's `WAIT` cost plus one fitted per-tick constant, and the constant was set so speed 3
made 300 ticks a second, off `reference/pcs.mp4`. A 6502 trace of `pinball2.dsk`'s own
play loop found no such constant: the loop costs what the table does. DEMO1 gives 297,
DEMO4 240 and THE BLACK HOLE 146, and each slows for a fast ball and for working flippers.
Found when the user could not tune speed, kick and elasticity to a playable game. The
game also lost 6 % of its VBLs, because `PGPace` shared `lastf` with `Frame`.

§5b said:

> So a game (`PGTurn`, `pcsgame.inc`) is **paced off the card's VBL counter**:
> `PCTICKTBL` (`mkpcs.py`'s `tick_rates`, from the Apple's `WAIT` cost
> `(26+27A+5A²)/2` at 1.0227 MHz plus a ~2,540-cycle pass fitted to put speed 3 on 300)
> gives each speed's ticks per VBL in 8.8 — 114, 184, 237, **300**, 333, 363, 386 and 398
> ticks a second — and each pass runs `PBTick` as many times as the VBLs gone owe, then
> repaints once over the damage all of them left (`PBPnt`). A pass may claim at most
> `PG.MaxV` = 8 VBLs, so a machine that falls further behind slows the game rather than
> jumping it.

> ⚠ **Measured on the host emulator in mode 20 on `demo2`** (2026-09-25): 300–313 ticks a
> second with the ball on the plunger, and **229–341 through the launch and while the
> flippers work**, mostly ~290. A flipper repaint is 118–142 ms and the median repaint
> 27 ms. The object walk is six instructions a part that does not run (`PBTick`); the rest
> is the repaint.

§8 (and `status.md`) carried:

> - ⚠ **A game dips below its 300 ticks a second while the flippers work** (§5b): ~290 on
>   average, 229 at the worst.

The same day `PBTick` ran `WIRING` only when `SOUND`'s every-8th-tick test had also
passed, so it was every 8th tick where RUN.s and the Apple run it every 4th.

## `pcs.md` §5b — "the picture is still not the Apple's" (2026-10-01)

Superseded when the ball moved to the card's sprite, queued a VBL at a time (§5b, "The
ball is the card's sprite"). The paragraph said:

> ⚠ **The picture is still not the Apple's.** The Apple drew the ball every tick. The port
> repaints ~15 times a second, so a fast ball (47/32 px a tick, ~280 ticks a second) moves
> ~27 world pixels, 54 on the screen, between two pictures. The clock makes that the Apple's
> distance in the Apple's time. It does not make it continuous.

And §8 said:

> - ⚠ **A fast ball jumps ~54 screen pixels between pictures** (§5b): the tick rate is the
>   Apple's and the repaint is ~15 a second where the Apple drew every tick. Only a faster
>   repaint closes it.

Two consumers were measured and rejected before the stamped queue. Both ran on the same
script as the final queue: `demo2`, mode 20, both flippers mashed, 22 s.

- **One entry a frame, held when the queue was empty:** 32.8 distinct positions a
  second. Each pass's ticks played out in slow motion behind the simulation, so the lag
  grew until the queue overflowed and dropped its oldest.
- **One entry a frame plus a debt of missed frames, paid two a frame:** 17.9 a second,
  with 1-frame gaps ×488 and 6–8-frame gaps ×75. The catch-up emptied the queue, and the
  sprite oscillated between racing and stalling.


## `pcs.md` §4, §5b and §8 — each band wiped and painted, and the ball 8 frames behind (2026-10-02)

Replaced by the plate (`pcsplate.inc`): the table without its parts is painted once a
game into the margin, and a damaged band is two copies of the copy engine and the
pictures. The user asked for "significantly better frame rates for the paddles and the
ball … taking advantage of our unique homebrew pc's architecture". A profile of PLAY had
the repaint at ~40 % of the time, and a flipper repaint at 118–142 ms, most of it the span
walk that rewrote the same unchanging table every pass. After the change a repaint is a
median 31 ms (11–64) with both flippers mashed. The first version resolved every part for
every 64-column chunk, which was 22 % of the game, and the band list and pre-cull
(`PLCand`) brought that to ~10 %.

`SQ.Lat` went from 8 to 6 with it, since a pass is now 3–9 frames, not 8–14.

⚠ The score strip moved from (640, 0) to (640, 482), and `PGNums` opens the blit's row
clip past 480 to draw it. The first build drew the labels and no digits, because the
glyphs go through `PCBlit`, which clips to the picture.

The §4 row said:

> | ⭐ **The margin is 196 KB of free VRAM** | columns 640–1023 × 512 rows. The editor composes its repaints there, and a dragged part and what is under it (§8) |

§5b said:

> The Apple drew the ball every tick. The port repaints the table ~15 times a second, and a
> fast ball

>   after each queued position. It shows the newest entry that is **`SQ.Lat` = 8 VBLs** old.
> - The ticks arrive a pass at a time, all at once, and are wanted one a frame. So the
>   sprite runs 8 frames (133 ms) behind the simulation. A pass shorter than that never
>   stalls the ball, and a longer one makes it jump rather than lag further.

> ⚠ **Measured on the host emulator** (2026-10-01, `demo2`, mode 20, a script that mashes
> both flippers): the sprite is written ~45 times a second, and 88 % of the intervals are
> one frame. The rest are mostly 2–4 frames, with a few of 12–14 when a flipper repaint
> outlasts the 8. Before the queue, the ball moved ~11 times a second. With `SQ.Lat` = 6 the
> 1-frame share was 83 %, and with 12 it was 87 %.
> With the ball in play and the flippers left alone, 99 % of the intervals are one frame.

> ⚠ **The ball runs 8 frames behind the flippers.**

§8 said:

>   ⭐ **The damage is four rectangles, and each is composed in the margin.** A part's
>   rectangle is its top row down the height of **the tallest frame of its own template**,
>   and its left column across **the widest**, plus a column either side (`PBDmP`, off
>   `PCPIdx`/`PCFrm`) — the ball's is seven rows by ten columns. A rectangle widens a band
>   whose rows it touches, else takes an empty one, else widens the last (`PBDmR`). Each band
>   is composed off-screen at columns 640..1023 in chunks of at most 160 world rows
>   (`PBRepB`), then copied onto the table by the copy engine in one rectangle, so a
>   repaint never shows a wiped band. ⭐ **Only the band's columns** (`pcxl`..`pcxr`): the
>   wipe, the spans (`PCSpn` clips), the pictures (`PBArt` skips one outside) and the copy
>   back all stop at the window. A picture half in it is blitted whole, and what lands
>   outside is margin that is never copied.

>   ⭐ Together (2026-09-25, `demo2`): a ball-only repaint ~8–27 ms and a flipper repaint
>   118–142 ms. After a whole ball of play the table is bit-identical to the table at rest,
>   but for the mouse pointer.

> - ⚠ **The flippers still move ~15 times a second** (§5b): the ball is the sprite and
>   moves every VBL, but a flipper is a repaint. Only a faster repaint closes it, and that
>   would also shorten the ball's 8-frame lag. A flipper repaint is 118–142 ms, of which the span walk
>   (`PCRow`, `PCSpn`, `PCIsB`, `PCFill`) is ~30 % — it walks every record on a row whatever
>   the window — and resolving every part's picture per band before rejecting it (`PBArtI`,
>   `PBCur`, `PBArt`) ~20 %.


## `pcs.md` §4, §5b and §8 — flippers blitted by the CPU, and `SQ.Lat` 6 (2026-10-02, later the same day)

Replaced by the flipper cache (`PLCache`, `PLHit` in `pcsplate.inc`): every frame of the
four flipper templates is drawn once a game at 8 bpp into columns 960–1023, rows 0–399,
and a flipper is one keyed copy of the engine. The user asked for it ("cache every
flipper picture in VRAM"). To make room, the strip shrank from 64 × 480 on the band's own
rows to 64 × 80 at row 400, and `PLBand` composes a tall band in row chunks. With both
flippers mashed a repaint went from 11–64 ms (median 31) to 3–36 ms (median 23), and a
pass from every 3–9 frames to every 2–5. `SQ.Lat` came down to 5 with it: 4 gave 88 %
one-frame sprite intervals while mashing, 5 gave 96 %, and 6 gave 97 %.

The same day the game's sound was switched off (`pcs.md` §5): the player heard static
that followed the game, seconds late.

The §4 row said:

> (the *plate*, columns 640–959) and the strip a band is composed in (960–1023) — `pcsplate.inc`, §8. The score strip is at row 482 |

§5b said:

>   after each queued position. It shows the newest entry that is **`SQ.Lat` = 6 VBLs** old.
> - The ticks arrive a pass at a time, all at once, and are wanted one a frame. So the
>   sprite runs 6 frames (100 ms) behind the simulation.

> ⚠ **Measured on the host emulator** (2026-10-02, `demo2`, mode 20, a script that mashes
> both flippers, with the plate repaint of §8): 95 % of the sprite's intervals are one
> frame, and the rest are mostly 2–3. With the flippers left alone it is 99 %.

> ⚠ **The ball runs 6 frames behind the flippers.**

> The Apple drew the ball every tick. The port repaints the table once a pass, every 3–9
> frames while the flippers are mashed (§8)

§8 said:

>   copied into the strip, every picture that reaches it blitted over it, and the strip
>   copied onto the table — two copies of the engine and the pictures, and never a wiped
>   band on the screen.

>   ⭐ **Measured** (2026-10-02, `demo2`, mode 20, both flippers mashed): a repaint is
>   11–64 ms, median 31, and a pass runs every 3–9 frames. The pictures (`PLBlit`) are
>   ~7 % of the game's time and finding them (`PLCand`, `PBCur`, `PBArtI`) ~10 %; the
>   simulation is about half of the rest.

> - ⚠ **A flipper still moves once a pass, every 3–9 frames while both are mashed** (§5b):
>   the ball is the sprite and moves every VBL, but a flipper is a repaint. What is left is
>   the simulation (about half the time) and the pictures, which are still CPU stores. ⚠
>   **The next step is a frame cache**: every frame of the table's parts drawn once at 8 bpp
>   in VRAM, so a picture is one keyed copy of the engine. All 98 frames are 56,480 bytes
>   at 8 bpp, and the margin has no room for them while the plate is there.
