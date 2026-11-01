# The machine — archived history

Superseded material removed from [`machine.md`](machine.md) and
[`video-comparison.md`](video-comparison.md) when those documents were cleaned to
present-design-only (2026-09-08). Entries are organized by spec section; each records
the text or value chain that was removed and what replaced it. Dates are preserved as
the documents recorded them. [`coco3_c64.md`](coco3_c64.md) contributed nothing here —
its ⚠ marks are live confidence caveats, not revision history.

The review that produced most of the 2026-09-04 amendments is
[`design-review.md`](design-review.md), itself now an archived record.

---


## `machine.md` §0, §8 — `video3` is 38 ICs on 240 mm (2026-10-05)

`video3` lost eight packages over 2026-10-05 — the colour key's comparator into `v3walk`,
`PIDX`'s counters and bus drivers to two `'574`s, and the second fetch rank to the window
shift (`hardware/video3/docs/history.md`) — and places on 240 mm again. The machine went
from 134 ICs (115 on cards) to **126 (107)**. ⚠ `machine.md` had not followed the card
since it was 46. The superseded text: *"**46 ICs on a 300 mm board**"*; *"| **Total silicon** | **134 ICs** — **115 on cards** (video3 46,"*; *"| 5 V | **video card** (`video3`) | **46** — 5 CPLDs, a GAL, 3 SRAMs |"*; *"`video3` is thirteen packages larger with a fourth and a fifth CPLD"*; *"`video` on 2026-09-20 with twelve more packages (thirteen since the sprite walker) and no estimate at all"*; *"| **46** | **35** | 11 | 3 | **8** | **12** | **115** | **19** | **134** |"*.

## machine.md §0, §5 item 5 and §8 — video3 gained a fifth CPLD, and the card became 30 cm (2026-09-28)

`video3` gained `v3walk`, a fifth `ATF1508AS` that runs a frame's actor copies from
tables in the register file (`hardware/video3/docs/plan.md` §6.4,
`hardware/video3/optimizations.md` §12.5). The card went from 45 to 46 ICs, and the fifth
PLCC-84 does not place on 240 mm — five packages fall off — so 300 mm joined the card
lengths for it (`hardware/tools/place/parts.ts`, `hardware/tools/lib/Card.tsx`). The
video card's own record is `hardware/video3/docs/history.md`, 2026-09-28.

**machine.md §0 — the Video3 row — said:**

> **45 ICs on a 240 mm board**, the programmable logic being **4 × `ATF1508AS` PLCC-84 and
> a `GAL22V10`, all five fitted**

**machine.md §0 — the Total silicon row — said:**

> **133 ICs** — **114 on cards** (video3 45, audio 35, I/O 14, storage 8, net 12, …)

**machine.md §5 item 5 — the card format row — said:**

> | **Card format** | **100 mm high × 120, 180 or 240 mm long**, per card — …

**machine.md §8 — the power table — said:**

> | 5 V | **video card** (`video3`) | **45** — 4 CPLDs, a GAL, 3 SRAMs | … `video3` is twelve
> packages larger with a fourth CPLD, so that number is a **floor** …

> … at 45 packages and four CPLDs it will not be smaller …

> | **45** | **35** | 11 | 3 | **8** | **12** | **114** | **19** | **133** |

Now 46 ICs on 300 mm with five `ATF1508AS`; 134 ICs, 115 on cards. The root `README.md`'s
card row moved the same way ("**45 ICs** on a 24 cm board — 4 `ATF1508AS` and a
`GAL22V10`, all five fitted").

---

## boot-and-desktop.md §3.5 and §3.7 — milestone 4's window move was unbuilt, and then built twice (2026-09-22)

§3.7 is the present design. This records both what §3.5 said while the move did not
exist, and the **first** built version of it, which was replaced the same day.

### §3.5 item 4, as it stood until 2026-09-22

> 4. **Windows that move and close** — `v3drag` already moves one with the copy engine. A
>    second manager window needs that first: two windows with no clipping is whichever was
>    drawn last (`v3show.py`'s `stream_cmds` says so), so the move has to come before the
>    second window does. Rename, copy and delete after.

And §3's table of pieces carried, against `v3drag`:

> | `v3drag` | **still unused by the shell** — it is milestone 4's window move |

### The first build: a flat fill, and a travel box chosen to make it true

The move was first built with **no backing store at all**. The reasoning was arithmetic
and correct as far as it went: `v3drag` keeps `SW` (its own pixels) and `SB` (the
background around them) in the off-screen scroll margin at columns 640–1023, which is
**384 columns**, and the manager's window was **420** wide — so neither rectangle fitted,
at any origin.

What that version did instead was make the background *knowable* rather than saved:

> ⛔ **AND THE TRAVEL BOX IS A CONSTRAINT, NOT A PREFERENCE.** Restoring what the window
> uncovers needs either a saved copy of the background or the knowledge that it is
> uniform. There is no room for the first … So the second is what this uses, and the box
> is exactly the region in which the desktop behind the window is flat `C.Desk`:
> x ≥ 96 clears `IcTab`'s three left-column icons, all at x < 96; y ≥ 100 clears its three
> top-row icons, none of which reach row 100; and the far edges keep the whole window on
> screen.

`FM.MNX` 96, `FM.MXX` 220, `FM.MNY` 100, `FM.MXY` 201 — a travel box of **124 × 101**, and
`DVac` filled what the window uncovered with `C.Desk` rather than restoring it. The
invariant that no `IcTab` cell reached the swept region was asserted by the bench, which
is also what retired a `DrawIcons` in `DragEnd`: it had been there as insurance and cost
**1.4 s of dead screen at the end of every drag** for damage the travel box made
impossible.

**That version passed its bench — 13 claims and a 7-claim control, 2026-09-22.** What was
wrong with it was not correctness but reach: the window could only be dragged over ground
that was already blank.

### What replaced it, and the number that did it

⭐ **`FM.W` went from 420 to 344** and the backing store became possible. Three things had
been missed in the arithmetic above — and the first attempt at the fix missed the third,
sizing the window at **284** with `Marg` = 50 before the glyph strike was noticed:

- **`SW` does not fit either, at any width.** `SW` + `SB` stacked need
  `H + (H + 2·Marg)` = 279 + 379 = **658 rows**, and the usable margin is rows 0–479
  (480–510 are `vidcpy3.asm`'s overlap staging, row 511 holds the pointer's shape).
- **It does not need to exist.** `SW` is in `v3drag` only because that program *redraws*
  its window from off-screen every step. A screen-to-screen move never takes the pixels
  off the card, so only `SB` is needed.
- ⛔ **AND THE MARGIN IS NOT EMPTY.** `tbox.asm`'s glyph strike — added 2026-09-22, the
  commit before this one — lives at `SK.Col` 640, `SK.Row` 320, three slots of 51 rows.
  A `Marg` of 50 makes the region 379 rows and **overlaps the strike by 59**. The symptom
  was that every name in the listing came out as a **solid bar**: it reads as a font bug,
  the drag itself looked perfect, and nothing in the bench pointed at memory. So the real
  cap is `FM.H + FM.TABH + 2·Marg ≤ 320`, which fixes `Marg` at **20** — and *that* is
  what leaves the width at 344 rather than 284. `checkmove.py` now asserts the clearance
  against `tbox.asm`'s own `SK.Row`.

The height never had to move, so the list kept all 12 rows. The travel box became the
whole screen, and the bench's claim inverted with it: from *"no desktop icon is inside
the swept region"* to *"the window is dragged straight over three of them and every pixel
outside it is the one it was before the grab"*.

### And the notch, which the flat fill had hidden

The flat-fill version copied the window's whole bounding box as one rectangle and said so:

> ⛔ **ONE COPY OF THE BOUNDING BOX, NOT `v3drag`'s TWO.** … here it is free, because
> inside the travel box below that desktop is a single flat colour and the blue it stamps
> is the blue that was already there.

⚠ **That is only true on a uniform background**, which the travel box guaranteed and the
new one does not. `tbox.asm`'s `TWin` makes the tab `TextW(title, bold) + 52` wide, so the
window is an L with a ~152 × 19 notch of background at its top right, and one copy carries
that background to the new place — where `DVac` cannot reach it, because the notch at the
new position is inside the new box. `v3drag` restores it as a third rectangle; `desk`
cannot, because nothing returns the tab's width. ⭐ So `DrawFiles` **paints** the notch
(one `Rect` of `C.ITab` across the whole tab band, under the `Window` call) and the
bounding box becomes genuinely all window. The cost is the look: a full-width grey strip
where Haiku shows desktop beside a narrow tab.

## boot-and-desktop.md §5 item 8 — the per-glyph blit was ruled out against the wrong baseline (2026-09-21)

Item 8 is the present design. This records the two paragraphs that said a per-glyph
blit could not pay, and the reason each was withdrawn the day after it was written.
[`proportional-font.md`](../software/toolbox/docs/proportional-font.md) §2 is the argument; the numbers that
retired these are `demo-report.md` §16 (a 40-character line, **218.64 ms**) and item
8's own measured table (a seven-character name, **71.4 ms** opaque).

**It said, of the copy engine:**

> ⛔ **And the arithmetic still says a per-glyph blit would be SLOWER than `F.Opaq`.** A
> copy costs ~87 µs of setup whatever its size (`monster`'s measurement), so a
> 40-character title as 40 glyph copies is ~3.5 ms — against one opaque line. **The
> engine wins on big rectangles and loses on small ones**; a 12 px glyph is the wrong
> shape for it. A 16 × 16 icon at one copy each is 12 × 87 µs = ~1 ms a repaint against
> 565 ms, which is the case for doing the icons and not the type.

⛔ **The arithmetic is right and the baseline is not.** "One opaque line" is neither
3.5 ms nor 87 µs — it is 218.64 ms for forty characters, which the same document
measures four paragraphs earlier at 71.4 ms for seven. The comparison was against a
*string* cache (one copy of a pre-composed line, `keyed-copy.md` §3.2), which does
beat a glyph cache; as written it reads as "glyph copies lose to software text", and
that is wrong by about eighty times. The icon half of the paragraph was correct and
is kept.

**And, of the Mac's strike:**

> ⛔ **THE CACHE-OF-EXPANDED-GLYPHS IDEA IS DEAD, AND `TB.NTab` IS WHY.** The obvious
> borrow — "pre-expand each glyph to destination bytes for its ramp, so drawing is a
> copy" — assumes the expansion is the cost. It is not: a nibble is one table index and
> one `std`, which is **two pixels an instruction**, and a `memcpy` of pre-expanded
> bytes is also two pixels an instruction. The bank would cost ~275 KB across three
> ramps, or a VRAM upload at start-up, **to run the same speed**. The 32-byte table in
> RAM already bought the win; it is dated in `tbox.asm` at *"~45 cycles a pixel"* saved.

⛔ **It compares CPU-expanding against CPU-copying, and a strike in VRAM is neither.**
The engine moves it at 0.247 µs a byte and the CPU's part is six register stores; and
a strike deletes `TB.Buf`, and with it the seventeen `BlitRow`s and seventeen
`FontAgain`s that the very next paragraph identifies as **~60 ms of the 71**. The
residual the section finds is what the design it rejects removes. The `TB.NTab`
argument survives for a glyph bank **in main memory**, which is what it was aimed at.

**And its order of work said:**

> 3. Leave the text to `F.Opaq`. It is already the cheaper mechanism.
> 4. ⭐ **Then the three-way `TextAt` measurement above**, before any of the Mac ideas is
>    built. The only one it could vindicate is `BlitBox`; the glyph bank is already ruled
>    out on arithmetic.

⚠ **This entry is the third prediction in two days that measurement or arithmetic
overturned**, after item 8's own "the text is the bill" (the icon turned out to be
27 %) and `keyed-copy.md` §3.2's 5.81 ms (a forked command's wall clock). All three
were subtractions or borrowed constants. `proportional-font.md` §9 and §10 carry the
same warning forward, because it is a longer subtraction than either.

---

## boot-and-desktop.md §5 items 7 and 8, and §3.6 — the repaint was unmeasured and `F.Opaq` was a prediction (2026-09-21)

[`boot-and-desktop.md`](../software/desk/docs/boot-and-desktop.md) §5 items 7 and 8 are the present design and
are written in present tense. This records what they said while the file manager's repaint
had never been timed and the `F.Opaq` finding was an untested hypothesis.

**Item 7 said:**

> 7. ⚠ **A click that arrives while the shell is drawing is lost** (§3.6). The event loop
>    polls the button's level once a pass; nothing latches the edge. A sticky bit in
>    `ca_ptr.asm`'s packet is one fix, and it is not written — but see item 8, which may be
>    the better one: the click is only lost because the draw is *slow*.

**Item 8's closing three paragraphs and its order of work said:**

> ⭐ **The prize is item 7's repaint.** The file manager's twelve rows are opaque
> rectangles of known content, and redrawing them run-by-run through the CPU is what
> makes a pass seconds long and a click inside it disappear. That is the copy engine's
> own shape. ⚠ **Unmeasured**: the current repaint has not been timed, and the claim that
> the engine would fix item 7 rather than merely improve it rests on that number. Measure
> before building — `monster`'s bench already has the instrument (a store to `$FF2E`,
> timestamped in picoseconds).
>
> ⭐⭐ **AND THE FIRST STEP IS NOT THE COPY ENGINE AT ALL — found 2026-09-21.**
> `desk.asm` never sets **`F.Opaq`**. Its `ad` field is `1` (bold) at every call site, so
> every list row and every title takes `tbox`'s **transparent** path: the `KEY` fill, the
> run scan, and one `RowPut` per run. That *is* the ~395-calls-per-40-character-line
> figure, and `run-v3text.sh` measured it at **41 % of the bill**.
>
> `F.Opaq` is the toolbox's own answer and it has been there all along: the glyph writes
> the ramp's own paper, so **a row becomes ONE run**. That is "pre-render the text
> against the background it will sit on", done in software — with no glyph bank, no VRAM
> upload, no palette renumbering and no engine. It applies exactly where the file manager
> draws: the white list body (`R_WHITE`), the grey panel and the yellow tab. ⚠ It does
> **not** apply over the desktop wallpaper or over an icon, because opaque text paints
> its own background and would square off whatever is behind it.
>
> **Order, if it is taken:**
> 1. ⭐ Set `F.Opaq` where the background is uniform and known, and **measure the repaint
>    before and after** with `monster`'s instrument (a store to `$FF2E`). This is one
>    flag and may close open item 7 on its own.
> 2. Only then ask whether the icons are worth a keyed blit — and if they are, decide the
>    palette question (renumber to key on 0, or give the engine its own blobs).
> 3. Leave the text to `F.Opaq`. It is already the cheaper mechanism.

**§3.6 said** "a pass that repaints twelve rows is seconds long".

**Three of those statements did not survive being measured:**

- **"its `ad` field is `1` (bold) at every call site"** is not what the file said. Every
  `Text`/`TextC` call site in `desk.asm` cleared `ad` — the regular font, not bold — and
  the `1`s in the file were a `Bevel`'s style byte and an `Icon`'s variant. The finding
  itself held: no call site set bit 2.
- **"the white list body, the grey panel and the yellow tab"** is not where it applies.
  The yellow tab's ramp `R.Tab` has **no flat paper** — it is a step of the tab's
  gradient, and `tbox.asm`'s `RPaper` already answers `255` for it and refuses the opaque
  path. The grey panel's two uses in the manager, the column header and the status strip,
  are **17-row bevels** and the font is 17 rows, so an opaque line box would take the
  bevel's own bottom shadow; the menu bar's titles would take `GEO.RULEY`. Only the list's
  rows (18 rows) and a pull-down's items (20 rows) have room, and those are the two that
  were changed.
- ⛔ **"may close open item 7 on its own"** is the one the measurement was for, and the
  answer is no. `DrawList` went from 2,565.7 ms to 2,085.4 ms, −18.7 %, and the shortest
  interval at which six clicks on a scroll arrow all arrive went from 2.6 s to 2.2 s. The
  threshold *is* the repaint; a click is 120 ms and a human clicks three times a second.
  The sticky button bit in `ca_ptr.asm` remains the fix for item 7.

What replaced them: `desk.asm` marks its own drawing at `$FF2E` (`$50`–`$55`), sets
`F.Opaq` at the two call sites where the background is that ramp's paper, and carries a
`⛔` at each of the four that stay transparent saying which pixel it would have taken.
Item 8's next step is the **icons**, which the same measurement puts at 47.2 ms a row —
565 ms, 27 % of a repaint — and which are the keyed copy's own shape.

---

## boot-and-desktop.md §2 and §0 — the machine had no SD reader, and *found* meant a switch (2026-09-21)

[`boot-and-desktop.md`](../software/desk/docs/boot-and-desktop.md) §2 is the design and is written in present
tense; [`../storage/docs/sdcard.md`](../hardware/storage/docs/sdcard.md) §9.5 carries the rule.
This records what §2, §0 and §1 said while the reader was specified and not built, and
what changed when it was.

**§2 was a plan, and said:**

> Today the OS comes out of the ROM disk (`boot_romdisk.asm`, `rbromdisk.asm`). The card is
> mounted *afterwards*, by a driver the OS loaded. To boot **from** the card the ROM needs to
> read it before there is an OS, which means a second, minimal SD reader:
>
> - **In the boot ROM**: §9.0's initialisation and §9.1's `CMD17` read, no filesystem — enough
>   to pull `OS9Boot` off a known place on the card. `rbsd`'s init is ~400 bytes of the 983 it
>   takes altogether, and the boot copy needs neither the write path nor the 512-byte cache.
>   ⚠ It also needs `sdcard.md` §9.0's 74-clock power-up rule and the `SDMOSI` write that
>   precedes it, or the card never enters SPI mode.
> - **A NitrOS-9 `boot_sd` module** beside `boot_romdisk`, so the loaded kernel's own `Boot`
>   reads from the same place.
> - **Where `OS9Boot` lives on the card.** Simplest is an RBF filesystem and a fixed path, which
>   costs the ROM a directory walk. Cheaper and more period-correct: a **fixed block range**
>   recorded in a small header in block 0, which is what a Mac's boot blocks are.
>
> ⭐ **And §1's `bootchk` is the hook.** It is a label in `boot.asm` between the
> card-detect test and the *found* picture, with both pictures already drawn either side
> of it: §9.0's power-up, §9.1's `CMD17`, `CMD58`'s `CCS` and block 0's signature go
> there, and the branch each answer takes is already written. Until then *found* means
> only "`SDSTAT` b1 says a card is in the socket" and the ROM disk is still the boot
> device either way.

**Both options were open; the fixed block range was taken**, and it turned out to need no
new structure at all — `RBF`'s own `DD.BT`/`DD.BSZ` in LSN 0, written by `os9 gen` and read
by NitrOS-9's `boot_common.asm` since 2005. The signature went at LSN 0 `+$F0`, above every
field `RBF` defines.

**§1's *found* row said** `` | **found** | `SDSTAT` b1 says a card is in the socket | `$61` | ``
and **§0's row for "loads the OS from the disk"** said

> | loads the OS from the disk | `rbsd` reads the card **under NitrOS-9**; the ROM has no SD reader of its own, and the OS still boots from the ROM disk | ⛔ §2 |

**§5's open items 2 and 3 said:**

> 2. **Where `OS9Boot` lives on the card** — filesystem path or fixed blocks (§2).
> 3. **Whether the ROM disk stays bootable** once the card is. It should, and the question-mark
>    state is why.

**`boot.asm`'s §10a header said**, where §10b now is:

> ⭐ AND THE MACHINE HAS NO SD READER YET.  software/desk/docs/boot-and-desktop.md 2
> specifies one and it is a separate job, so "found" is driven by the one thing
> the machine already knows: SDSTAT's card-detect bit.  `bootchk` below is the
> hook where "...and it is bootable" goes.

and, beside the `SDSTAT` read:

> ⚠ ON A MACHINE WITH NO STORAGE CARD nothing drives $FF59 and the answer is
> whatever the bus was holding, so "found" is possible with no socket at all.
> That is harmless - the ROM disk is still the boot device either way - and it
> is the honest reading of a machine that cannot tell.

That last is no longer true in the direction it worried about: a socket that answers card
detect and then cannot answer `CMD0` is now the question mark.

### machine3.v — the storage stub, and why it went

`machine3.v` answered `$FF59` and nothing else, and argued for it:

> ⭐ AND ONE BIT OF A THIRD, added 2026-09-20 with software/boot/boot.asm's
> §10a: `sd_cd`, the storage card's CARD DETECT, answered at $FF59 and
> nowhere else. It is a STUB and not storage_card.v, and the comment beside
> it says exactly what it does not model and why that matters.

> ⚠ A STUB, AND IT IS SAID HERE RATHER THAN IMPLIED. storage_card.v IS the
> card and storage_tb.sv is what runs it, sd_model.v in the socket. What
> software/boot/boot.asm's §10a needs from THIS machine is one bit -
> SDSTAT b1, "a card is in the socket" (sdcard.md §6.3) - to choose which of
> the boot dialog's three pictures it draws, and instantiating the whole
> card to answer it would put a second clock domain in every one of this
> bench's runs.

**§10b took the argument away.** *Found* now requires real commands and real bytes, so a
stub could only ever answer "not bootable" and `machine_tb`'s `disk` scenario would have
become a second copy of `nodisk`. The whole card and `sd_model.v` went in behind a
`STORAGE` parameter (`machine_tb` sets it; `v3machine_tb` leaves the slot empty and keeps
the stub), the card gained an `OBS_DOE` observation pin so the machine need not restate its
decode, and `sd_model.v` gained `+sdimage=` so `run-machine.sh` can put a card the ROM will
actually boot from in the socket.

---

## boot-and-desktop.md §3.5 and §5 item 6 — the file manager was unbuilt and the desktop icons were dead (2026-09-21)

[`boot-and-desktop.md`](../software/desk/docs/boot-and-desktop.md) §3.6 is the design and is written in present
tense; this records what §3.5 and §5 item 6 said before milestone 3 was built.

**§3.5's "What is left" said:**

> 3. **The file manager**: `v3trk`'s directory list in a real window, with open, and a second
>    window. Rename/copy/delete after.
> 4. **Windows that move and close** — `v3drag` already moves one with the copy engine — and
>    the desktop icons, which are drawn and not yet hit-tested.

**§5 item 6 said:**

> 6. **The desktop icons are drawn and are not hit-tested**, so double-clicking `Paint` on
>    the desktop does nothing while the menu item does — milestone 4.

**§0's table said, of the file manager row:** "`v3trk` fills a Tracker window's list **from
a real directory**", state "⚠ §3 milestone 3"; and of the desktop row, "⚠ The icons are
drawn and are not yet clickable: that is milestone 4".

**§3's table said, of `v3trk`:** "**still unused by the shell** — it is milestone 3's list
view".

What replaced them: a Tracker window in `desk.asm` whose model is a 48-entry table, the
directory read moved out of `v3trk.asm` into `modules/v3dir.inc` so there is one reader,
and `IcTab` given an action and an argument per icon. `software/desk/bench/run-v3files.sh` is the
bench; it reads the listing off the pixels, rebuilding each candidate name from the ROM's
own font blob, and compares it with the host's `os9 dir`.

---

## boot-and-desktop.md §3 and §5 item 4 — the desktop was a recording, and the exclusive screen was unexamined (2026-09-20)

[`boot-and-desktop.md`](../software/desk/docs/boot-and-desktop.md) §3 is the design and is written in present
tense; this records what it said before milestones 1 and 2 were built, and the open item
that building them closed.

**§3 said, on the day it was written:**

> ⛔ **What looks like a desktop today is `copy /sd0/data/v3desk /w3`** — a byte stream of
> CoArm escapes that draws icons, a Deskbar and a Tracker window. It is a faithful picture and
> it is not a program: nothing is clickable, and the window that drags does so because
> `v3drag` was told to drag it.
>
> **So what is missing is the shell**: an event loop that reads the mouse and keyboard, a
> front-window notion, hit-testing against a menu bar and a close box, and a launcher that
> forks a program. That is a real program — and the honest estimate is that it is larger than
> any single thing built for this machine so far, larger than the pinball scene.
>
> **Suggested order, smallest useful thing first:**
>
> 1. **An event loop and a menu bar** that can pull down and highlight, over a static desktop.
>    Nothing launches yet. This is where the mouse meets `tbox`'s drawing.
> 2. **The launcher**: menu items fork `pinball`, `monster`, `v3paint` from `/SD0/CMDS`.
>    ⭐ At this point the machine does what the owner asked for, minus the file manager.

**Milestones 1 and 2 were built that same day** as `desk.asm` (990 lines) and `v3paint.asm`,
on the SD card, with `software/desk/bench/run-v3desk.sh` (46 claims) driving them from a
`PS2_SCRIPT`. The estimate was wrong in an interesting direction: the shell is *smaller* than
the pinball scene, because it draws nothing itself — every rectangle, bevel, icon and string
is an `ESC $6A` call into the ROM toolbox, and what is left is escape bytes and hit testing.
Milestones 3 and 4 stand as written.

**§5 item 4 said:**

> 4. **The mouse under an exclusive-screen program.** The demos take `SS.Excl` and the desktop
>    must not; how the two coexist is unexamined.

**What decided it was not `SS.Excl` at all.** `ca_scr.asm`'s `DoDWSet` answers `E$WADef` to a
**second** `DWSet` on a window that is already defined, so a child cannot make itself a screen
on a device whose window the desktop is still holding — the desktop has to `DWEnd` before it
forks whatever the child intends to do with the card. §3.3 is the sequence. The exclusive claim
turned out to need no cooperation at all: `vidxcl.asm`'s `XCheck` releases a screen whose owner
process is gone, and `ScrFree` calls `XRelease` for the screen the desktop's own `DWEnd` frees,
so it comes back twice over whether or not the app released it. ⚠ What §5 item 4 now records
instead is the consequence nobody wants: the desktop is *deaf* for as long as a child runs.

**§5 item 5 said** "`stardew` is unbuilt **and the other two games do not yet launch from
anything**"; the second half is no longer true.

---

## §3.2 and §5 item 5 — `Stardew` was on the menu greyed (2026-09-21)

`desk.asm`'s Applications menu carried a fourth item that did nothing, and §3.2 said why:

> ⛔ `stardew` is specified ([`software/stardew/docs/stardew.md`](../software/stardew/docs/stardew.md)) and
> not built; carrying it greyed is how a person notices it is missing.

and §5 item 5:

> 5. **`stardew` is unbuilt.** It is on the menu, greyed (§3.2). The other two games launch.

The scene was built on 2026-09-21 (`software/stardew/docs/stardew.md`, the port's
`level2/arm6309/cmds/stardew.asm` and `software/stardew/bench/run-v3star.sh`) and the item's action
went from `A.Dis` to `A.Run` — one byte of `MTab`. ⚠ `A.Dis` itself stays: it is the
mechanism, and `software/desk/bench/checkdesk.py` parses the menu table out of the source, so an
item that is greyed again moves the bench's claims with it.

⚠ **`run-v3desk.sh`'s card deliberately does not carry `stardew`.** The module is 23 KB
and its world is another 480, and it owns the screen for twenty seconds; that bench is
about a menu, so what it asserts is that clicking the item *asks* for the launch
(`DESK-RUN Stardew` on the console) and that nothing new was drawn, because `F$Fork`
found no module. The scene itself is `run-v3star.sh`'s business.

---

## §7.2 — the boot ROM puts up a Macintosh-style boot dialog, and the toolbox needed nothing added to it (2026-09-20)

[`boot-and-desktop.md`](../software/desk/docs/boot-and-desktop.md) §1 is the design and is written in present
tense; this records what it said before the section was built, because the thing it
proposed is the thing that turned out not to be needed.

**It said, on the day it was written:**

> **What is in the way is the calling convention, not the drawing.** `tbox`'s entry wants
> `U` = a CoWin window descriptor and `Y` = `VG`, the video globals — CoArm's context. At
> boot there is no CoArm and no `VG`.
>
> **Two ways, and the second is better:**
>
> | | |
> |---|---|
> | fabricate a window and a `VG` in ROM RAM | no change to `tbox`, but it couples the POST to CoArm's structures, and those are the driver's to change |
> | ⭐ **a bare entry on `tbox`** taking an explicit target, clip and origin, with no `VG` | a few dozen bytes on a page that has room. CoArm's entry becomes a thin wrapper that fills those three from the window it was given |
>
> **Cost: one ROM page mapped for the length of the dialog, and no RAM at all.**

**The first way was taken and the second was not written.** `tbox.asm` is byte for byte
what it was. The reason the coupling objection does not bite is that the POST does not
fabricate *a window* at all — it reproduces **CoArm's map**, because `CoG` = `$6000`,
`Co.WinA` = `$A000` and `Co.WinB` = `$C000` are logical addresses and the POST owns the
whole map. What is left of the coupling is eleven `CG.*` offsets and `WT.Parms+1`, and
`software/nitros9/tools/checkcg.py` re-derives all 22 borrowed symbols with lwasm off the
real `armvid.d` on every ROM build, so the copy cannot drift silently.

**Two costs the estimate did not have**, both found while building it:

- **two ROM pages, not one** — the toolbox's data is read through `Co.WinB` and that is
  block 6, which is where `lds #STACK` was descending from. The dialog's stack and its
  variables move to block 0 for its duration. ⛔ And that is why §10a does not call
  `settle`: `settle` counts frames in `nfrm` at `RAMWIN+$16`, which for the length of
  the dialog is a ROM page — the store goes nowhere, the `dec` reads a byte of a font,
  and the loop ends when that byte happens to be 1.
- **the SIMM's map high byte has to be taken before the first toolbox call**, because
  `MapB` writes `MAPHI+6` and §11 recovers the socket by reading that byte back.

**And it is drawn LAST, not first.** The Mac's order is probe, clear, dialog; sections
3–10 paint whole frames that `machine_tb` compares pixel for pixel, so a dialog drawn
before them would have been painted over by every one of them and would have broken
every frame claim on the way past.

**The document's §0 table said `⚠ §1` for both dialog rows** — "the ROM toolbox draws
Haiku windows, bevels, anti-aliased text and icons — and **it already has a `disk`
icon**" — and its status line said *"specified, nothing built. The deliverable is this
document."*

---

## §0 and §8 — `video/` and `video2/` are archived, `video3` is the machine's video card (2026-09-20)

The owner took the decision on 2026-09-20. [`hardware/video3/`](../hardware/video3/) is the machine's video
card; [`video/`](../hardware/archive/video/) and [`video2/`](../hardware/archive/video2/) moved to
[`hardware/archive/`](../hardware/archive/), which is a new directory and has its own
[`README.md`](../hardware/archive/README.md) stating what it is for — including that **an archived
document is still citable as provenance**. `graphics.md` is where this machine's
backplane, slot model, arbitration rule and clock tree were designed, and the card it was
written for being retired does not make those derivations wrong.

**What replaced what.** `video/` was specified, fitted and simulated — 33 ICs, three
`ATF1508AS`, a display list, a span writer, byte-granular scroll — and it cannot do
character mode with per-cell colour, which is what NitrOS-9 and ANSI art need
(`software/nitros9/docs/video-compat.md`). `video3` does, at 45 ICs, four `ATF1508AS`
and a `GAL22V10`, all five fitted, with a keyed copy engine and one 16×16 sprite and
**no display list**. `video2` was a microcoded ANSI card, paper only, never built;
`video3` took the question it was asked to answer.

**The numbers that moved.** `tools/place/parts.ts`'s `CARDS` is the machine's slot population
and `video3` came out of `ALTERNATES` into it, with `video` going the other way (placed,
counted and window-less). `tools/lib/windows.ts` hands `$FF60` to `video3`, which is a
one-line change because `plan.md` §10's register map is at the same base and the same 32
bytes.

**machine.md §0 — the Total silicon row — said:**

> | **Total silicon** | **121 ICs** — **102 on cards** (video 33, audio 35, I/O 14, storage 8, net 12, from `hardware/tools/place/parts.ts`), **19** on the motherboard plus four SIMM sockets (`hardware/mainboard/docs/ram.md` §6.5). See §8.

**machine.md §8 — the power sum — said:**

> **The machine is plausibly **1.8–3.0 A** at 5 V across **121 ICs**, plus a 3.3 V rail.**
>
> | video | audio | PS/2 | serial | storage | net | **cards** | motherboard | **machine** |
> |---|---|---|---|---|---|---|---|---|
> | **33** | **35** | 11 | 3 | **8** | **12** | **102** | **19** | **121** |

**machine.md §8 — the video card's power row — said:**

> | 5 V | **video card** | **33** — 3 CPLDs, 4 SRAMs | **~0.5–0.85 A, 0.65 A nominal**, design to 1 A — `graphics.md` §14.2 |

⛔ **The machine's current is no longer a stated range.** `video3` owes a power budget
(`plan.md` §14 item 13) and is twelve packages and one CPLD larger than the card whose
0.65 A nominal the 1.8–3.0 A was built on. The old range is now a floor, and §8 says so.

**What stopped being checked.** `npm run check` went from **895 claims to 641**. Ten
scripts left the chain — `sync`, `scan`, `access`, `regfile`, `seqph`, `seqctl`, `tile`,
`cadence`, `vlen`, `pxsel` (192 claims) — and three surviving checks shrank: the CUPL
registry lost `arb` and `rfa`'s exhaustive sweeps (−2), `pins.check.ts` lost `vaddr`,
`vctrl` and `vsup` (−58), `reach.check.ts` lost the `video` card and its `+$15 VDATA`
claim (−2). `tools/sim/run.sh`'s default `TBS` lost `vsync`, `vaddr`, `vtile`, `vspan`
and `vpal`.

⚠ **The design sources did not move**, and `hardware/archive/README.md` records why: `gen.ts`
emits the card's Verilog from them and `machine_tb`/`demo_tb` still instantiate it,
because `software/boot/boot.asm` still drives `video`. Retargeting the boot ROM is a
separate job. Until it is done, `video`'s term lists are compiled by `check:machine`
and checked by nothing.

**Two checks were repaired on the way**, both defects the move exposed rather than
caused:

- `tools/lib/decode.check.ts` split term strings on `&` alone. `v3host`'s `WAITN` output
  enable is a sum, so the split yielded the token `CARDBUSY # IOSEL`, which ends in
  `SEL` and is not a literal any part reads — the card was reported as importing a
  pre-decoded select the moment the check was pointed at it. It splits on `&` and `#`
  now.
- `video3`'s own IC total said **44** in `plan.md` §13.1, §13.3, §13.5 and §14 and in
  `partition.md` §9 and `optimizations.md`, against `tools/place/parts.ts`'s 45. The 45th is
  the keyed copy's `74HC4078` (`keyed-copy.md` §0, built 2026-09-19), which
  `keyed-copy.md` counted and the plan never did. `tools/lib/docs.check.ts`'s `OWNER` now
  names `hardware/video3/`, so the next one is caught.

---

## §7.2 — the boot ROM's video POST is retargeted to `video3`, and it probes for the card first (2026-09-20)

Later on the day `video/` was archived. `software/boot/boot.asm` is ROM page 0 of every
build of this machine and its video half still drove the archived card's register map;
[`hardware/archive/README.md`](../hardware/archive/README.md) recorded that as the reason `video/`'s
design sources could not move. This entry is that job.

**What changed and what did not.** Sections 1, 1a, 2, 2a, 2b and 11 — the map, the SIMM
walk, the descriptor, `TASK`, the store-rate blocks and the ROM-page handoff — are
untouched, and so is every `machine_tb` claim about them, including all six population
and fault scenarios. The video half moved to `hardware/video3/docs/plan.md` §10's map: `WADV`
`$14`→`$0B`, `VDATA` `$15`→`$0C`, `VSTAT` `$13`→`$0D` (b4 is `CBUSY`, not `LRUN`),
`PIDX` `$10` → `PIDXL`/`PIDXH` at `$0E`/`$0F`, `PDATL`/`PDATH` `$11`/`$12`→`$10`/`$11`,
`TILEBAS` `$17` → `TBASE` `$18`, `MAPBAS` `$19` unchanged but three bits wide,
`WMODE` from `CTRL` b4–3 to b5–4 with b3–2 becoming `MODE` — so `CT_SOL` `$10`→`$20` and
`CT_MSK` `$08`→`$10`.

**Section 7, the display list, is deleted and replaced rather than dropped.** `video3`
has no display-list engine (`plan.md` §0 and §1): no `BCTRL`, no `BSTAT`, no `LRUN`, no
descriptor decode, no per-scanline palette and no per-scanline scroll. The section used
to build two lists through the span writer and run each for eight frames — list A a
raster bar, list B a per-scanline `HSCROLL` sweep — and report `P_LSTA` `$20` and
`P_LSTB` `$21`. Both codes are retired. `$20` is now the **copy engine** (`plan.md` §6):
sixteen bytes by eight rows built at VRAM row 404, copied to row 420, read back through
`VDATA`, `$E4` on a mismatch. `$21` is the **16×16 sprite** (`plan.md` §7), composed at
scan time over the test pattern, which keeps a connector-level claim where the raster
bar's was.

**Section 8 ported.** `video3`'s cell is four bytes on a 1024-byte stride (`plan.md`
§2.5) where the old card's was one byte on a 128-byte stride, so the map is written two
stores a cell with `WADV` b2 — the pointer's step-by-two — and the tile-address
concatenation, the tile set and the picture expression are all unchanged. The cell row
is six bits rather than five, so the old `⚠ VMODE 00, because the cell row is five bits`
constraint does not carry.

**Section 2c is new, and it is the part that is not optional.** `boot.bin` is page 0 of
builds whose NitrOS-9 drives the archived card, and `software/emu/machine.c` still
models both (`m->v3`). A `VSTAT` poll at `$FF6D` against the other card reads a plain
register-file byte and can spin for ever, which `CLAUDE.md` calls worse than a failure.
The POST therefore writes `$A5` and then `$5A` to `+$13` and reads each back with a ROM
read in between: on `video3` that is `CPTR1`, an ordinary register-file location; on
`hardware/archive/video` it is `VSTAT`, read through §12.1's `'244`, whose b2 and b3 are
hardwired zero — so neither pattern can come back. With no card the bus holds the ROM
byte. On a miss the ROM writes `$06` and jumps straight to section 11.

**And every poll in the video section is bounded now**, which reverses
`software/boot/README.md`'s own section on the subject. It used to argue that a bound
is twelve numbers and a failed bound has nowhere to report; §2c gave it somewhere to
report, and `vwait0`/`vwait1` make it one number — 65,536 reads, about 0.3 s, and `$E5`
on exhaustion.

**`machine_tb` moved from `machine.v` to `machine3.v`** the same day, and `machine3.v`
grew `machine.v`'s two other slots — the audio card at `$FF40` and the TL16C550C at
`$FF38` — so that the `nitros9` and `reboot` scenarios moved with it. `run-machine.sh`
compiles `video3_card.v` and the card's five parts instead of `video_card.v` and its
three. ⛔ **`machine.v`, `video_card.v` and the generated `vaddr.v`/`vctrl.v`/`vsup.v`
stay**, because `demo_tb` still instantiates them: `software/archive/demo/`'s raster bars and
per-scanline palette writes have no `video3` equivalent, and retargeting the demo is a
redesign rather than a port. So the archived card left the last aggregate that executed
it, and what holds its sources in the tree is now the demo alone.

**Two findings on the first run**, both recorded as `plan.md` §14 items 20 and 21: the
`VSYNC`/`HSYNC` polarity XOR that §2.1 and §11 call inherited and required is **not
built** on `video3`, and `/WAIT`'s release is **not slot-aligned**, which
`graphics.md` §19 item 6 had closed for `video/`.

---

## §7.2 — the vectors point at `$FEEE`, and the constant page is the entry that remains (2026-09-14)

`software/nitros9/` booted NitrOS-9 Level 2 to a shell on the host emulator, and in doing so
fixed the vector convention concretely. The boot ROM's six interrupt vectors used to point
at `halt` and at two jumps through RAM words, and now point at `$FEEE`–`$FEFD`. §7.2's
"what it buys back" row claimed more than the port found: the vectors need no patch, but a
constant page is missing, and the kernel needed that.

**machine.md §7.2 — "What it buys back" — said:**

> | ⭐ **Two divergence-ledger entries go away** | §5 item 6's ledger loses the shadow ROM *and* the vector page. `$FFC0`–`$FFFF` in ROM pointing at a fixed RAM jump table **is what a CoCo does**, so NitrOS-9's vector handling stops needing a patch instead of needing a different one |


## §0, §2, §8 and the root README — the video card is 33 ICs, and the totals follow the parts list (2026-09-11)

`graphics.md` §19 item 44 deleted the video card's three unclocked address latches (36 → 33).
Two things went with that. §0's and §8's machine totals were recomputed from
`hardware/tools/place/parts.ts`: they had still carried video at 27–28 and audio at 39, from
before the audio card came back to 35. And the backplane row's reason for carrying physical
`A0`–`A18` stopped naming the video card, which decodes only `A19`/`A20` for VRAM. The
superseded text follows, verbatim.

**README.md — the video row — said:**

> span writer, a display list that writes the palette per scanline. **36 ICs** on a 24 cm board — 3 `ATF1508AS` and no GALs, all three fitted with JTAG. | **Specified; simulated 2026-09-09 and repaired — 36 ICs, two open items** |

**machine.md §0 — the video row — said:**

> a hardware palette path** — **36 ICs on a 240 mm board**,

**machine.md §2 — the backplane's address lines — said:**

> | `A0–A18`, `A19`, `A20` | **physical**, not logical A0–A15 — the video card needs the translated address.

**machine.md §0 — total silicon — said:**

> | **Total silicon** | **126 ICs** — **107 on cards**, **19** on the motherboard plus four SIMM sockets (`hardware/mainboard/docs/ram.md` §6.5). See §8. ⚠ **The motherboard went 18 → 19 on 2026-09-09**: the high map byte had no data path to `D0`–`D7` at all, and two common-I/O SRAMs cannot share one isolation `'245` — `ram.md` §3.1 and §11 item 11. ⚠ **Audio went 32 → 39 the same day**, and its second CPLD is scoped and not fitted. ⚠ **Video is in flight** as its third CPLD lands; `graphics.md` §14.1 is the number of record |

**machine.md §8 — the power table — said:**

> | 5 V | **video card** | **27** — 2 CPLDs, 1 GAL, 4 SRAMs |

> | 5 V | **audio card** | **39** on a 24 cm board — `audio.md` §10.1 |

**machine.md §8 — the sum — said:**

> **The machine is plausibly **1.8–3.0 A** at 5 V across **126 ICs**, plus a 3.3 V
> rail.** The sum, from each card's own document:
>
> | video | audio | PS/2 | serial | storage | net | **cards** | motherboard | **machine** |
> |---|---|---|---|---|---|---|---|---|
> | **28** | **39** | 11 | 3 | **14** | **12** | **107** | **19** | **126** |
>
> ⚠ **Two of those moved on 2026-09-09 and one is still moving.** Audio went 32 → 39 when
> `audio.md` §10's budget was found six packages short of the datapath the same document
> specifies; the motherboard went 18 → 19 for `ram.md` §3.1's second isolation `'245`; and
> **video's is in flight** as its third `ATF1508AS` lands — `graphics.md` §14.1 is the
> number of record and this table follows it.

---

## §1.1 / §5 item 10 — VRAM read-back stopped breaking ÷8 (2026-09-11)

`graphics.md` §11's read path was built prefetched at `WPTR`, with no fetch inside the CPU's own cycle, so the video card left §1.1's list of things that break at ÷8. The same change made VRAM reads wait on a span in flight.

The text it replaced:

> > **Decided 2026-09-04 — [`design-review.md`](design-review.md).** Three independent
> > things break at ÷8, in three different subsystems:
>
> > | **video** | VRAM read-back does not close | `graphics.md` §11 |
>
>     intervals and 51 net framer byte-times. `/WAIT` is also qualified on `R/W`, so
>     **reads never wait at all** (`graphics.md` §7.4).
>

---

## §5 items 13 and 14, and §3 — the day M-1 was declared fixed twice (2026-09-09)

### ⛔ The trap: a model that is more capable than the hardware cannot fail

This is the third of its kind in one week, and it belongs beside the two
[`design-review2.md`](design-review2.md) §10 already records — *"a check that holds an
input constant cannot see a defect in it"* and *"a model that ORs its drivers cannot see
a bus fight"*. All three are the same shape: **the check and the thing checked disagreed
about what the machine is, and the check was the more forgiving of the two.**

M-1 — the high byte of every MMU block register unwritable — was diagnosed as a decode
fault, repaired into `ram.md` §4.3's two windows, checked at the fuse level against
Atmel's own CUPL, run through `mainboard_tb`'s whole boot sequence, and closed as §5 item
11. **The high byte was still unwritable**, because `mainboard.circuit.tsx` wired U1B's
`DQ0`–`DQ3` to physical `A24`–`A21` and to nothing else. There is no wire from `D0`–`D7`
to the high map SRAM on that board at all.

Three things had to line up for that to pass:

| | |
|---|---|
| ⛔ **The simulation had a wire the board does not** | `mainboard.v` wrote `map_hi[…] <= dout` — the CPU's write data, straight into the array. On the board that byte has nowhere to travel. **The model was more capable than the hardware, so the testbench could not fail** |
| **The netlist check asserted everything except the one thing** | `netlist.check.ts` asserted U1B's chip enable, its shared output enable, and all four of its physical address outputs. It never asked whether its data pins went anywhere |
| **And the wrong claim was in a cost table** | `ram.md` §3.1: *"Isolation `'245`: **0** — both SRAMs sit on the same `D0`–`D7`; the address picks which is written"*. Two common-I/O SRAMs cannot: each drives its own `DQ` pins for the whole of every translation |

⚠ **A stub check would not have caught it, and that is worth saying because it is the
obvious check to reach for.** U1B's `DQ` pins were on a net with U9, U10 and a `'157` on
it — they were never dangling. They were connected to the wrong thing. The assertion that
catches it is the one about **reachability**: *every data pin on every memory or register
part reaches `D0`–`D7`, directly or across a buffer*, and `netlist.check.ts` walks the
netlist for it now, finding the buffers by shape rather than by name.

**Cost of the repair: +1 IC (U18) and U3's last pin.** The motherboard is 19.

### §5 item 13 — "nothing sizes memory, and no document says who should"

> 13. **⚠ OPEN 2026-09-09 — nothing sizes memory, and no document says who should.**
>     There is no SIMM presence detection anywhere and none is proposed; a read from an
>     empty socket returns whatever the bus floats to. That is period-normal, and it makes
>     memory sizing a **boot-monitor obligation** that neither §7.2's sequence nor
>     `ram.md` §6.4's carries. ⚠ And `ram.md` §6.3.1 shows only **4M×8** modules work in
>     the `'157` mapping as drawn, so the machine is 4, 8, 12 or 16 MB and never 1, 2
>     or 3.

Closed the same day by `ram.md` §6.4.1: a stackless firmware walk in the boot monitor, at
zero ICs and zero pins. **Hardware detection was refused on a device fact rather than on
cost** — a 30-pin SIMM has no presence-detect pins at all, `PD1`–`PD4` being a 72-pin
feature — so anything calling itself hardware detection is a jumper a human sets.

### §5 item 14 — "physical `A24`–`A21` still float"

> 14. **⚠ OPEN 2026-09-09 — physical `A24`–`A21` still float, and only on the
>     motherboard.** … It is four CMOS inputs held at neither rail. **Four pull-down
>     resistors**, which are passives and not a package.

Closed the same day, by exactly the four pull-downs it proposed: 10 kΩ, and **down** so
the parked physical address is zero top to bottom and agrees with the `'244` that parks
`A20`–`A13`.

---

## §0 / §3 / §7.2 — boot: the CPU module's shadow ROM → a 1 MB ROM on the motherboard (2026-09-08)

§0's boot row read **"the CPU module serves an ~8 KB shadow ROM and the vector page
from its own flash — §7.2. No ROM chip on the motherboard"**, and the two-targets table
below it said this machine boots from *"the CPU module's shadow ROM"*.

§7.2 was headed **"Boot — the CPU module serves the vectors and a shadow ROM"** and read,
in full:

> **The decision.** The CPU module already synthesises every bus cycle in firmware, so it
> can answer a fetch without running one:
>
> | | |
> |---|---|
> | **Shadow ROM** | at reset, logical `$E000`–`$FFFF` is served from ~8 KB of the STM32's 128 KB flash **without a bus cycle** — except `$FF00`–`$FFBF`, which continues to decode normally to cards and the MMU, so I/O works during boot |
> | **Vector page** | `$FFF0`–`$FFFF` is served from a 16-byte **vector RAM inside the CPU module**, writable through the **`$FF90`–`$FF9F`** window (§3 — `$FFA0`–`$FFAF` is sixteen block registers and has no room), so the OS can retarget the vectors. Initialised from flash at reset to point into the shadow ROM. **Vector service is always on** — it is the one thing that must never depend on a configuration bit |
> | **Disable** | a bit **latched inside the module** turns off the `$E000`–`$FEFF` shadow once the OS is up, returning that logical space to RAM. NitrOS-9 Level 2 wants it. It cannot be a motherboard latch — every one of the socket's 40 pins is defined, so there is no wire to carry the bit (§3) |
> | **CoCo 3 drop-in** | the whole mechanism is **off**. That machine has its own ROM, and a drop-in that shadowed it would be a drop-in that broke it |
>
> **Cost:** zero ICs, ~8 KB of a 128 KB flash, and one more line in the divergence ledger
> (§5 item 6). **What it buys:** bring-up needs no ROM chip, no programmer, and no
> carve-out drawn into a physical map that has no room for one.
>
> > **The alternative, recorded because it is genuinely close.** An 8 KB EPROM plus a decode
> > on the motherboard — 2 ICs, no CPU divergence, and a `HD63C09E` could then be dropped
> > into the socket and the machine would still boot. It needs an explicit ROM/vector
> > carve-out cut out of the I/O page, and it puts the boot firmware on a part you have to
> > program. It was not taken because the CPU-side answer costs nothing and this machine's
> > CPU is firmware anyway — but if the "drop a real 6309 in" property is ever wanted back,
> > **this is the switch that returns it.**
> >
> > ⚠ **And that property is what this decision spends.** `graphics.md` §16 item 8 offers
> > "drop a real HD63C09E in" as a standing sanity check on the rest of the machine. Under
> > the shadow-ROM answer it no longer holds: a real 6309 in the socket fetches `$FFFE` from
> > a bus with nothing on it. Marked there too.

**Replaced 2026-09-08 by a 1 MB ROM on the motherboard** — 2 × `SST39SF040` and a
`74HCT541`, at physical 2.0–3.0 MB, with a `BOOT` latch at `$FFB1` and an unconditional
`$FFC0`–`$FFFF` decode. **The alternative the old §7.2 recorded is the one that was
taken**, at three packages rather than two and a megabyte rather than eight kilobytes.

**Three things changed under it, and none of them is that the reasoning was wrong.**

1. **The physical map got room.** The old text's *"nor is there anywhere to put a ROM
   chip: the physical map has no carve-out for one"* was literally true of the 1 MB map
   it was written against. `ram.md` §5.2's 32 MB re-carve (2026-09-08) left 2.0–4.0 MB
   reserved with no claimant.
2. **A megabyte does something eight kilobytes cannot.** The old design's job was to get
   the first instruction executed. The new one holds the whole NitrOS-9 Level 2
   distribution as a read-only ROM disk (~645 KB of `.dsk` images in ~1016 KB), so the
   machine boots to a shell with no SD card, no serial cable and no host — which is what
   dissolves `sdcard.md` §12 step 0's circularity rather than working around it.
3. **The vector RAM's benefit turned out to be a divergence.** A writable vector page
   *"so the OS can retarget the vectors"* is not what a CoCo has; a CoCo has ROM vectors
   pointing at a fixed RAM jump table, and NitrOS-9 is written against that. Putting the
   vectors in ROM removed a ledger entry instead of shrinking one.

**What the old design got right and the new one inherits verbatim** is the `$FF00`–`$FFBF`
exception: I/O and the MMU decode normally while the ROM is serving everything else, so
boot code can write the map. `BOOT` mode carries the same rule with the same boundary.

**`$FF90`–`$FF9F` is free again.** It was the vector RAM's write window and it was never
decoded on the motherboard; §3's note that "nothing in this machine decodes
`$FF80`–`$FF9F`" is now unqualified.

---

## §5 item 5 — "Backplane or single board? Still open." (closed 2026-09-06, recorded 2026-09-08)

The item read:

> **Backplane or single board? Still open.** Every card document assumes slots and a
> `/IOSEL`, but nothing states how many slots, what the connector is, or whether the
> CPU module is a card or the motherboard.
>
> > **And it has a lot to carry.** The motherboard's parts list is not just the MMU and
> > the divider: §7.1's SIMM sockets and DRAM controller, §2.1's reset supervisor and
> > pull-ups, and the master oscillator all live there. The connector question has also
> > acquired an answer it must satisfy — §8's supply is amps-scale, so **how many power
> > and ground pins per slot** is part of this decision, not a detail after it.

**It had been answered for two days and this document had not noticed.**
[`hardware/README.md`](../hardware/README.md) decided all three parts on 2026-09-06 — a
72-pin 0.1″ card edge, a per-card 100 mm × 120/180/240 mm format, and the CPU module in
a 40-pin DIP socket on the motherboard — and `hardware/tools/lib/slot.ts` has carried the
pinout as data since, with `slot.check.ts` re-deriving the claims §2 makes about it.
The power question the item's last sentence raised was answered with the connector:
5 × +5 V and 18 grounds.

**This is the second time a machine-level open item outlived its answer** (the first was
§5 item 1, closed by the same directory), and the cause is the same: the owning document
moved and the index did not. The item is now a closed record with the decisions in it.

---

## §6 / §8 — the video output stage, and "a single Eurocard" (2026-09-08)

**§6's cross-card table carried "Specify the video output stage — the R-2R ladders
cannot drive 75 Ω from `'574` outputs, and blanking has no mechanism", citing
`design-review.md` §Vid-M4.** Both halves had been specified: `graphics.md` §9.1 answers
the drive stage with a 1 kΩ/2 kΩ ladder, three NPN emitter followers on a shared `V_be`
reference and a 75 Ω series source, arithmetic included; §9.2 answers blanking by
specifying the post-LUT latches as `74AHCT273` and driving `/MR` from the existing
`BLANK` term, for zero packages; and §9.3 deletes the `BORDER` register because VGA has
no overscan to paint one into. The row is a closed record now, and the stage is drawn in
`hardware/archive/video/board/video.circuit.tsx`.

**§8's power section ended on "⚠ Whether 29 ICs of audio fit a single Eurocard has to be
measured."** The machine's card format stopped being a Eurocard on 2026-09-08 (§5
item 5 above); the measurement is still owed, and it is owed against a 100 × 180 mm card
and an analogue section that has since grown to twelve converter halves and thirteen
amplifier channels (`audio.md` §11.1).

**§8 also asked "how many power and ground pins per slot connector — which §5 item 5
must answer as part of choosing the connector."** Answered with the connector: 5 × +5 V,
18 grounds, and a ground on both sides of every clock and sync line.

---

# Part I — `machine.md`

## §intro — from pure collation to a document that decides (2026-09-04)

The document's original charter, and the amendment that broke it, read:

> **This document does not get to invent anything.** Where a card spec says "propose"
> rather than "take", it is recorded here as a proposal. Where two documents disagree,
> the disagreement is recorded rather than resolved.
>
> ⚠ **Amended 2026-09-04 by `docs/design-review.md`.** That rule held while this
> document was only a collation. The review found things no card document could have
> found from inside itself — chief among them that **the machine as specified could not
> execute its first instruction** — and a collation cannot fix those by citing somebody.
> So this revision *does* decide, in four places: the boot and vector story (§7), the
> `/IOPAGE` inhibit (§2), system RAM (§7.1), and the E rate (§1). Each is written as a
> decision, with its rationale and the alternative it beat, and each is marked.
> Everything else in this document still only reports.

Replaced by a present-tense charter naming the same four decisions. The opening also
said "the project now has three card specifications" (plan, graphics, audio); six card
specifications exist and the intro now lists all of them plus the CPU plan.

## §0 — value chains in the one-table summary

Kept current values only; the chains were:

| Row | Chain | Notes |
|---|---|---|
| CPU package | LQFP48 → **UFQFPN48** | "not the LQFP48 this table named until 2026-09-04 (§5 item 6)" — `design-review.md` §Cpu-C1: the pinout's pins are not bonded out on the LQFP48 |
| Address space | 1 MB → 2 MB → **32 MB (A0–A24)** | 1 MB was `graphics.md` §6.3's whole map; 2 MB was §5 item 1 option D (physical `A20`, 2026-09-08); 32 MB is `hardware/mainboard/docs/ram.md` §5.2's 16-bit map entries, same day |
| System RAM | 512 KB of SRAM → 2 MB of SRAM → **four 30-pin SIMM sockets, 4–16 MB of DRAM** | the SRAM stages are §7.1's history below |
| Video ICs | 41 → 31 → 28 → **27** | see §8 below for the per-step reasons |
| Storage ICs | 7 → **14** | the block buffer (§5 item 7) |
| Storage rate | 528 → **681 KiB/s** | |
| Storage period status | "The machine's one period exception" → **"the first of two"** | `net.md` §12 declared 10BASE-T-without-a-PHY the second period exception, 2026-09-07 |
| Net ICs | 16 → **12** | the same week's buffer work; the `DP8390`-shaped register-file argument became moot (§3 below) |
| Total silicon | 106 → 124 → **110**; motherboard 9 → 18 → **14** | "re-derived 2026-09-08 by adding the six card documents up, which nothing had done" — see §8 below |

The storage row also carried: "Its block buffer moved into `A20 = 1` on 2026-09-08 and
took the `TFM` hazard with it." The buffer's location and the hazard retirement are
present design (§5 item 7, item 1 D); only the move date is history.

## §1 — the oscillator was budgeted on the video card (fixed 2026-09-04)

> ⚠ **The oscillator is on the motherboard, and `graphics.md` §14 used to budget it on
> the video card.** Both cannot be true, and the motherboard is the right answer: if the
> can sat on the video card, pulling that card would kill E and stop the CPU — fatal for
> exactly the bring-up sequences that run *before* video exists (`sdcard.md` §12 step 0,
> and any serial-first DriveWire boot).

The rationale survives in §1 as a plain statement; the "used to budget it" conflict is
resolved — the motherboard owns the can.

## §1.1 — the ÷12 decision's review trail (2026-09-04)

The decision block opened:

> **Decided 2026-09-04. This was §5 item 4, and the answer is worse than that item
> expected.** The item asked only that a default be *stated* rather than inferred. The
> review priced the alternative and found that **three independent things break at ÷8**,
> in three different subsystems, none of which had checked it.

The serial row of the breakage table noted that `serial.md` §3.3 "had only ever checked
2.0979 MHz"; the CPU row's `t_cyc` finding was the one "nobody had checked".

The **naming** paragraph's origin story:

> Neither is called "stretch": `graphics.md` §3.3 and `machine.md` §1 used that one word
> for those two opposite things, which is how `serial.md` §3.3 came to offer `/WAIT` as
> an escape hatch from a mode `/WAIT` cannot escape.

The terminology rule (fast-E mode vs. wait state) stays in §1.1; the account of how the
confusion arose is archived here.

## §2 — backplane table rows added or corrected in revision (2026-09-04, 2026-09-08)

- `/IOSEL` row read "geographic, per slot" until 2026-09-06 — **four documents said
  it** — then "the `$FF40`–`$FF7F` window strobe" until 2026-09-08's widening. See the
  `/IOSEL` entry below.
- `/HALT` "was missing from this list, which meant it had no owner and would have
  floated" — added 2026-09-04; it was already in the CPU module's pin budget
  (`graphics.md` §6.3.1).
- `HSYNC`, `VSYNC` were "added in this revision" (2026-09-04) — §12.2's raster-compare
  timer counts HSYNC and needed a frame origin.
- Audio `L`, `R` + 2 grounds were "added in this revision" — `graphics.md` §17
  instructed the backplane to carry them and the table omitted them.
- `A20` joined the address rows on 2026-09-08 (§5 item 1 D), on slot position A34,
  "the position that used to be the backplane's one spare".

## §2 — the physical-map carve: `A19` alone → `A20:A19` → `A24..A19` (2026-09-08)

The quadrant table was "re-carved 2026-09-08 by `hardware/mainboard/docs/ram.md` §5.2 so the
motherboard's three reserved SRAM footprints could be populated" — and then the same
day's §6.2 deleted the DIP SRAM entirely, so the footprints the re-carve was for never
shipped. The carve itself (a 32 MB map in 512 KB quadrants) stands. The table's
annotations "unchanged" (VRAM ring, card buffers) and "⚠ no RAM here any more" (the
bottom quadrant, which had been 512 KB of system SRAM) recorded the transition:
**`VRAM` keeps `A20:A19 = 01` and the card regions keep `A20 = 1`, so no card changes
address and the video card is untouched** — that invariant is why the re-carve cost
zero card changes.

## §2 — `/IOSEL`: "geographic, per slot" was never compatible with the base jumper (decided 2026-09-06)

The full account, condensed in the spec to the decision and the collision hazard:

> **Four documents said "geographic, per slot"**, and the phrase cannot mean here what
> it meant where it came from. In colormin it really is geographic.
> `~/code/colormin/docs/backplane.md` §3 gives each of four slots its own **64-byte**
> window — `$3F00`–`$3F3F` through `$3FC0`–`$3FFF` — decoded by slot position on a
> common pin. Four slots, four identical blocks, and which card sits in which slot *is*
> the address decode.
>
> This machine's windows are function-sized, not slot-sized, and no two are alike.
> Decode by position cannot produce them. It would have to nail each slot to a fixed
> window, which means every card has exactly one slot it will work in — and at that
> point the **base-address jumper** that `audio.md` §9.1 and `ps2.md` §3.2 each promise
> *in the very next sentence* selects nothing, because nothing is left for it to select.
>
> **The two sentences were never compatible.** "Geographic, per slot" and "so the base
> is a jumper" are alternatives, and three documents wrote both without noticing.
>
> **`serial.md` §6 is the card that got this right**, and it did so without remarking on
> it: its decode GAL takes `CS0`/`/CS1` "from geographic `/IOSEL` **and `A2`–`A5`**".
> That is the window-strobe model, written down, in the one document that also never
> claimed the geography.

Found while drawing the backplane — `hardware/README.md` finding 2.

## §2 — the window strobe's numbers moved with the widening (2026-09-08)

As decided on 2026-09-06 the strobe was the **`$FF40`–`$FF7F`** window: the `/IOPAGE`
term "further qualified by `A7,A6 = 01` — one more product term", with a card decoding
`A0`–`A5`. The annotation recording the change:

> ⚠ **Both halves of that paragraph moved on 2026-09-08, in opposite directions.** §5
> item 1 option A widened the window to **`$FF00`–`$FF7F`**, so the qualification is
> `A7 = 0` — **one product term *fewer*, not one more** — and **a card decodes
> `A0`–`A6`, seven bits**, because `A6` is no longer supplied by the strobe. A six-bit
> card answers at its base and 64 bytes below it. The mechanism is unchanged; the
> numbers are not.

## §2 — the `/IOSEL` equation was wrong from the day it was written until 2026-09-08

> ⚠ **And the equation that implements it was wrong from the day it was written until
> 2026-09-08.** `mainboard/logic/clkdec.pld` read `/IOPAGE · A7 · /A6` — A7 = 1, A6 = 0, which is
> **`$FF80`–`$FFBF`**: the MMU's own two windows and the CPU module's vector RAM.
> `$FF40`–`$FF7F` is A7 = 0, A6 = 1. **Every card's `/IOSEL` fired on an MMU
> block-register write and never on the card window at all** — six cards driving
> `D0`–`D7` against the MMU, which is the `/IOPAGE` failure mode arriving from a third
> cause.
>
> **Five artefacts carried it and agreed with each other**: `clkdec.pld`, `clkdec.v`,
> `clkdec.jedec.ts`, `clkdec.model.ts` and `hardware/tools/gal/README.md`. What let it survive
> is that `clkdec_tb.sv` **asserted the wrong sense under a message stating the right
> one** — `a7 == 1 && a6 == 0` printed as *"the I/O page with A7,A6 = 01"* — and the
> implementation was written from the assertion. Fifteen passing claims, and the prose
> beside them was correct the whole time.
>
> The lesson is the one `tools/gal/jedec/cupl.check.ts` already draws about a second
> implementation, one step further out: **a check written from the same understanding as
> the design tests the understanding, not the design.** The replacement claim is the one
> that could not have been written wrong in the same direction — sweep A6 and require it
> to have *no effect* — and it is now in the testbench beside the range check.

## §2.1 — the electrical section was new on 2026-09-04

> **New in this revision.** Every item here is a signal or a part that every card's
> document assumed existed and that no document owned. `design-review.md` §Sys-M4.

Individual rows recorded: bus voltage was "only ever inferable before now, from each
card's separate HCT-level argument"; the power-on reset "appeared in no card's budget",
and "`serial.md` §6 already takes `/RESET` as an input; `ps2.md` did not and now must
(`design-review.md` §IO-P3)"; the open-drain pull-ups existed in four cards'
declarations "and no document placed the resistors".

## §3 — the geographic window: `$FF40`–`$FF7F` → `$FF00`–`$FF7F` (2026-09-08)

The widening was §5 item 1 option A. `graphics.md` §17 had asked for exactly this three
times ("it is a decode term today and a board respin later"), and the closing line of
the section read:

> `graphics.md` §17 said *"widen the window now — it is a decode term today and a board
> respin later."* **It was right, it said so three times, and the second widening cost a
> decode term *back*** — `/IOSEL` went from two literals to one.

## §3 — the map-fullness heading, twice amended (2026-09-07, 2026-09-08)

The heading ran: ~~⚠ The map has four bytes left, and that is all.~~ ~~The map has
none.~~ The map has 64.

> **Twice amended, and the second one closes it.**
>
> - **2026-09-07 — `hardware/net/docs/net.md` §5.1 took the last four bytes.** 16 + 4 + 4 + 4 +
>   4 net + 32 = **64 of 64, nothing free.** The heading below had called those four
>   "one small card's worth, once", and net was that card. For one day the answer to
>   "where does the next card go?" was *nowhere* — not "nowhere if it is large",
>   nowhere at all.
> - **2026-09-08 — §5 item 1 option A widened the window to `$FF00`–`$FF7F`.** 64 + 64
>   = **128, of which 64 are free.**

The net window row itself carried "~~free~~ — **the machine's last unallocated I/O, and
this is what spent it**".

The four bytes net spent had come back from storage: the disk-controller reservation
was sized for a WD1773 — **four registers** plus a latch — and `sdcard.md` §6.1 needs
three, so four bytes returned. "That was the only movement this map ever made in the
expanding direction until the window itself moved." A sub-note: the table said "five
registers plus a latch" for the WD1773 until 2026-09-04; it is four (`ps2.md` §3.2 had
it right).

## §3 — what the shortage cost while it lasted (recorded 2026-09-07, moot 2026-09-08)

> ⚠ **What the shortage cost while it lasted is worth keeping visible, because the card
> that paid it is built to the shortage and not to the map.** `net.md` §13.6 specifies
> sixteen ICs and two CPLDs partly because a National `DP8390`'s register file wants 16
> bytes that did not exist. **That argument is now half-void and the card does not
> change**: the `DP8390` is long obsolete and what stock exists is priced as a
> collectable, so it loses on availability whatever the map says. The net card keeps the
> dual-`ATF1508AS` design. **`net.md` §13.6 is corrected rather than deleted** — it was
> a real argument on the day it was written, and the map is why it had to be made at
> all.

## §3 — `$FFA0`–`$FFAF` said "enable, task select, shadow-ROM disable and vector RAM" until 2026-09-06

> ⚠ **This table said `$FFA0`–`$FFAF` held "enable, task select, the shadow-ROM disable
> and the vector RAM" until 2026-09-06.** Writing the MMU's GAL equations
> (`hardware/tools/gal/README.md`) showed that none of the four survives.

The three reasons (sixteen block registers need all sixteen bytes; MMU enable cannot
exist; the shadow-ROM disable cannot reach a motherboard latch) are present design and
stay in §3.

## §3 — the block-register width: bits 6–0 / `A19..A13` → bits 7–0 / `A20..A13` (2026-09-08)

The table said "Bits 6–0 are physical `A19..A13`" until §5 item 1 option D turned the
stored-but-unused bit 7 into physical `A20`. `hardware/tools/gal/README.md` carries the
current 8-bit entry.

## §4 / §4.1 — the polling order's own history (2026-09-04, amended 2026-09-07)

The original decision specified **three** polled sources:
`1. video VSTAT → 2. PS/2 IOSTAT → 3. serial STATUS (last, always)`, then:

> ⚠ **Amended 2026-09-07 — a fifth source, and the order is now `video → net → PS/2 →
> serial`** (`hardware/net/docs/net.md` §6).

The decision block also recorded a corrected claim:

> this document's earlier claim that "NitrOS-9's CoCo 3 IRQ code already expects a
> GIME-compatible interrupt-source block" **was wrong on its own terms** — nothing in
> this machine decodes `$FF92`/`$FF93`, and §5 item 6 lists the interrupt block as a
> GIME divergence in the same breath.

And a remark on what the fifth source exposed: "nobody had to choose between
correctness-driven and frequency-driven ordering before" — the substance of which
(the two orders disagree, correctness wins) stays in §4.1.

## §5 item 1 — the item's own history (opened as "THE I/O WINDOW IS ALL BUT FULL")

> **The item's own history, because it took four documents and two years of project
> time to get here.** `graphics.md` §17 asked for the widening three times and called
> it "a decode term today and a board respin later". `serial.md` §7.1 reported the map
> exactly full. `sdcard.md` §6.1 handed four bytes back and §11.1 showed the shortage
> costing 27 % of a transfer rate. `net.md` §5.1 spent the four bytes and §13.6 showed
> it costing ten packages. **Every one of those was a card noticing from inside itself
> that the machine had a problem, and none of them could fix it.**

The item's closed heading read "The window is 128 bytes and **the physical map is
2 MB**" — true on the morning of 2026-09-08; `ram.md` §5.2 re-carved the map to 32 MB
the same day, and the cleaned item says so.

Option A's text said the widening "freed U6 pin 6, which is where §7.1's `A20` went" —
**wrong within its own item**: the very next table row says U6 pin 6 keeps its `LA6`
trace so `$FF80`–`$FF8F` stays a one-line change, and `mainboard.circuit.tsx` puts
`A20` on U6 **pin 9**. Fixed against the schematic.

The not-taken options B, E, F are condensed in the spec; their full recorded arguments:

> - **B — page the `$FF40` window.** Multiplies the space arbitrarily and costs a page
>   register plus page bits reaching every card. **Rejected on §4.1**: the shared-`/IRQ`
>   handler polls five cards' status registers, `net.md` §3.4 shows dispatch is already
>   the scarce resource, and a page write per poll makes the machine's worst
>   interrupt-latency case worse to solve its least urgent problem.
> - **E — index/data indirection per card.** Video's 32 bytes would become 4. Costs two
>   bus cycles per register access and is hostile to exactly the ISR polling §4.1
>   specifies. A card may choose it; the machine will not require it.
> - **F — declare the machine closed.** Six slots, six cards, an exact fit. Honest, and
>   unnecessary now.

## §5 item 2 — the original open item, whose premise was wrong

> **No interrupt line for an I/O card.** §4 gives `/IRQ` to video and `/FIRQ` to audio
> as sole owner. A PS/2 keyboard wants an interrupt; polling it from the VBL tick is a
> real option at 50–70 Hz and should be *chosen*, not defaulted into. `/NMI` is free and
> is almost certainly the wrong answer.

Resolution: "**Chosen, and the premise of this item was wrong**" — `/IRQ` was never
video's exclusively; it is the machine's shared line and PS/2 joined as a third source
(`ps2.md` §3.1). `/NMI` was "confirmed wrong, for a different reason than expected".

## §5 item 3 — the original open item, and a stale warning it accumulated

Original text:

> **The MMU register set is not written down.** `graphics.md` §6.3 said
> "GIME-register-compatible, `$FFA0`–`$FFAF`, 8 blocks, two task registers, 6-bit block
> numbers" and stopped there. `graphics.md` §18 step 0 lists it as an exit criterion.
> Nothing in `hardware/cpu/` implements it yet — Phase 1 is the timing spike and has no MMU.

Closed 2026-09-06. The closure note briefly carried this warning, superseded within two
days by §3 and §7.2 (the vector RAM moved to `$FF90`–`$FF9F` and the disable into the
CPU module, so nothing extra shares the 16 bytes):

> ⚠ **§7.2 adds two more things to the same 16 bytes**: the shadow-ROM disable bit and
> the 16-byte vector RAM's write port. `$FFA0`–`$FFAF` now carries the map entries, task
> select, MMU enable, shadow-ROM disable and vector-RAM access — **fit it before the GAL
> is fitted**, because it may not fit, and the free bytes at `$FF5C`–`$FF5F` are the
> only relief the machine has.

It also called itself "the most blocking of the CPU-side items", with three things
waiting: the motherboard's write-decode GAL, the NitrOS-9 patch, and the boot path.
The register set is hardware now; the NitrOS-9 patch remains an open cost (§5 item 6).

## §5 item 4 — the original open item

> **The E/Q divider ratio is assumed, not frozen.** Every cost estimate in `audio.md`
> and `modplayer.md` is quoted against 2.098 MHz, i.e. ÷12. `graphics.md` §11 shows VRAM
> read-back closing at ÷12 and *not* at ÷8, so ÷8 is not a free speed switch — it costs
> the read path. The default should be stated here rather than inferred from arithmetic.

Closed 2026-09-04 by §1.1.

## §5 item 5 — the motherboard's parts list as first written

The item's status note said the motherboard carried "§7.1's 512 KB of system RAM" —
superseded by §7.1's DRAM decision; the cleaned item lists the SIMM sockets and DRAM
controller instead.

## §5 item 6 — LQFP48 vs LQFP64, and the package that was named wrong

Original question:

> **LQFP48 vs LQFP64 for the CPU module.** `graphics.md` §6.3 recommends the LQFP64
> part for the homebrew card, because the MMU needs a second store for A16–A19.
> `hardware/cpu/docs/plan.md` §3.2 closes the pin budget on the LQFP48 — but for the *CoCo 3*
> drop-in, which has no MMU of its own to emulate at that width.

The decision (MMU off the CPU) stands; the package correction in full:

> ⚠ **But the package named was wrong, and this is corrected 2026-09-04 —
> `design-review.md` §Cpu-C1.** The pinout puts `BA` on PC4, `BS` on PC6 and the debug
> UART on PC10/PC11. **None of those pins is bonded out on the LQFP48.** DS12589 Table 2
> gives 38 GPIO on LQFP48 against 42 on UFQFPN48; port C on the LQFP48 is PC13/14/15 and
> nothing else. The real LQFP48 budget is 38 − SWD − NRST = **35 usable**, which carries
> the 33 mandatory signals and leaves PF0/PF1 — no `BA`, no `BS`, no debug UART, and
> none of the "5 spare" this document claimed.
>
> **The fix is the package, not the design: `STM32G431CBU6`, UFQFPN48.** Same die, same
> firmware, and the existing pinout works verbatim. The external-MMU decision survives
> untouched — an in-CPU MMU needs ~38 pins and was infeasible on 35 either way.

## §5 item 7 — "nobody owns the megabyte", and a same-day halving

The item opened as "⚠ NEW — nobody owns the megabyte at `A20 = 1`", 2026-09-08, and
was decided the same day. The region count carried:

> ⚠ **Halved to 8 on 2026-09-08 and restored the same day** — the halving paid for a
> system-RAM quadrant that `ram.md` §6.2 then deleted along with all the DIP SRAM.

## §5 item 8 — `/WAIT` had a producer and no consumer (found and fixed 2026-09-08)

The discovery, as the item recorded it:

> `hardware/archive/video/logic/vctrl.pld` line 419 drives it open-drain —
> `WAIT.oe = SPANBUSY & VRAMSEL & !IOPAGE`, the video card holding the CPU off VRAM
> while the span writer runs. **Nothing on the motherboard listens.** §1's E and Q come
> from U6's divider (`hardware/mainboard/logic/clkdec.pld`) and that part has no `/WAIT` input;
> "it holds E" (§2) names an effect with no mechanism.
>
> So the video card's span writer, as drawn, **did not hold anything** — the CPU read
> VRAM through it and got whatever the span engine was mid-way through writing.

The fix (hold terms on all six registered macrocells, E from 7 to 8 of 16 product
terms, `vctrl`'s `WAIT.oe` gaining `& E`, the synchronous-to-`CLK25` rule, four new
testbench claims including "/RESET beats /WAIT") is present design and stays in the
item.

## §5 item 9 — every open-drain output drove its line the wrong way (found and fixed 2026-09-08)

The full account, condensed in the spec:

> Fixing item 8 meant compiling `/WAIT` for a real GAL for the first time, and
> `hardware/tools/gal/jedec/cupl.check.ts` — the falsification check that runs Atmel's own
> compiler against our fuse map — **disagreed on exactly one signal.**
>
> The idiom is a cell with **no product terms**: it drives a constant and the condition
> rides entirely on the output enable, so the pin pulls to one rail or floats. Both
> emitters wrote the constant as `'b'0`. The pin is declared `PIN n = !WAIT`, so **CUPL
> inverts it and the pin drives HIGH whenever the enable is true.**
>
> On a shared open-drain line that is not "no wait". It is a card **fighting the
> motherboard's 3.3 kΩ pull-up and every other card on the wire.**
>
> **Three signals used the idiom and all three were wrong:**
>
> | | line | consequence |
> |---|---|---|
> | video `/WAIT` | shared, 5 cards | the defect of item 8, twice over |
> | **video `/IRQ`** | **shared with PS/2, serial and net** | **a card driving the machine's interrupt line high against four other open-drain drivers.** §4's whole ownership scheme assumes wire-OR |
> | audio `/FIRQ` | audio alone | fights the pull-up; sole owner, so no card-to-card contention |
>
> **Fixed** — `jedec/cupl.ts` and `jedec/galpld.ts` now emit `'b'1` for an active-low
> cell — and **verified the only way it could be**: Atmel's CUPL and our assembler now
> agree over all 512 input combinations of the arbiter. Every affected device was
> refitted.
>
> **This is the second time `cupl.check.ts` has earned its existence**, and the lesson
> is sharper than the first. Its own header records two errors that "178 passing checks
> could not find, because in both cases the assembler and the fuse-map simulator shared
> the mistake and agreed with each other perfectly". **This one was worse**: the
> mistake was in the *emitter*, so it was invisible to the assembler and the simulator
> **and** to every check written against either. Only a second compiler could see it —
> and only once a design using the idiom was compiled as a GAL rather than merged into
> a CPLD.

## §5 item 10 — opened as "a stretched cycle is a hazard", bounded the same day

The item opened as "⚠ NEW — a stretched cycle is a hazard for any card that schedules
against `E`" and was bounded on 2026-09-08 at 40.7 µs (one card's span writer). The
bound, what it settles, and the free-run-on-`CLK25` rule stay in the item.

## §6 — rows closed and archived (the table now lists only open items)

- **"Write the MMU register set"** and **"Fit `$FFA0`–`$FFAF` — map entries, task,
  enable, shadow-ROM disable and vector RAM in 16 bytes"** — both closed by §5 item 3
  and §3: the register set is hardware (`hardware/tools/gal/README.md`, `mmu.pld`), and
  nothing beyond the sixteen block registers shares the window (vector RAM at
  `$FF90`–`$FF9F`, disable inside the module). The "fit it before the GAL is fitted"
  worry dissolved with the sharing.
- **"Divide the megabyte at `A20 = 1` — what is open is the arbitration"** — closed by
  §5 item 7: fixed-phase arbitration, no handshake.
- **"Refit `vctrl`"** — done 2026-09-08: `REGSEL` gained `A6`, `VRAMSEL` gained
  `/A20`, `WAIT.oe` gained `& E`, and the arbiter moved back out to its own `GAL22V10`
  so the part stayed a PLCC-84; then `RA0`–`RA4` and `WSTB` went out to a second GAL
  (`rfa`) and §6.4.3's Variant B came out for the display list, leaving it at 46 of
  64 — at which point the arbiter came back in and deleted its package. **Fit chain:
  64/64 I/O, 112/128 cells → 50/64, 91/128 → 46/64, 87/128 → 62/64, 97/128 → final
  59/64, 97/128** (`hardware/archive/video/logic/video.cpld.ts`, `cpld/vctrl.fit`).
- **"`vctrl` has zero spare pins and therefore no JTAG"** — done 2026-09-08:
  `RA0`–`RA4` and `WSTB` moved to `rfa`, a second `GAL22V10`. The estimate said five
  pins; it was **fourteen**, because nine inputs existed only to feed those outputs.
  JTAG fitted with ten to spare — and was spent again the same day on the display list
  and the arbiter's return. **Then it came back, on both parts**, when `graphics.md`
  §6.4.1's cell address stopped taking its vertical fields from the sync line counter:
  `vctrl` was exporting `V0..V2` to `vaddr` for a field that should never have crossed
  parts, and removing them returned three pins on each. `vaddr` 61/64 and `vctrl`
  59/64 both fit with `TMS`/`TDI`/`TDO`/`TCK` reserved, so the machine's video CPLDs
  are programmed in circuit and `machine.md` §6's JTAG row is struck.
  (`hardware/archive/video/docs/history.md` has the correction.)
- **"Bound `SPANBUSY`"** — done 2026-09-08: **40.7 µs** worst case, **10.2 µs** once
  `graphics.md` §14.2's broadcast write lands; `/WAIT` also qualified on `R/W`, so
  reads never wait (`graphics.md` §7.4). Now §5 item 10.
- **"Decide whether the display list is worth §6.4.3's Variant B"** — **decided and
  built 2026-09-08: the list engine is in, Variant B is out.** It cost no package: the
  engine shares `WPTR` rather than carrying its own 19-bit pointer, and the 1bpp
  character generator's macrocells, product terms and four pins paid for the rest.
  `vaddr` 64/64 I/O and 102/128 cells, `vctrl` down to 46/64 and 87/128 (before the
  arbiter's return). ⭐ Per-scanline `HSCROLL`, palette and mode changes from a
  descriptor list, with no CPU (`graphics.md` §10.1.6.2). The live consequences —
  `WPTR` clobber, no JTAG on `vaddr`, no hardware text mode — remain as §6 rows.
- **"Re-price storage and io against a memory-mapped buffer"** — done 2026-09-08; both
  cards took it (`sdcard.md` §11.1, §4.5; `net.md` §13.3, §7.6). What is left is the
  SD write path, still a §6 row.
- **"Restate or retire the no-CPLD house rule"** — **retired 2026-09-08**, root
  `README.md`: programmable logic is in; FPGAs are unproposed rather than banned. The
  outstanding consequence (storage's `ATF1508AS` consolidation, 8 ICs against 14) is a
  §6 row.
- **"Source an `R6551A` or `G65SC51`"** — struck in favour of deciding
  `serial.md` §5.4's tier first (the `16C550` option); the tier decision is the live
  row.
- The **"Draw the motherboard"** row described it as "Nine ICs, 512 KB of RAM" —
  superseded by §7.1: 14 ICs, four SIMM sockets, no SRAM.

## §7 — the section was new on 2026-09-04

> **New in this revision, and the whole of it answers `design-review.md` §Sys-C1 and
> §Sys-M2.** Both are things that belonged to the machine rather than to any card,
> which is why five internally careful card specifications went to press without them:
> the machine had **no main memory owner and no way to execute its first instruction.**

## §7.1 — system RAM: unowned → 512 KB SRAM → SIMM DRAM (2026-09-04, 2026-09-08)

The 2026-09-04 text, kept then "because its arithmetic is still the argument for one
part rather than four *at 512 KB*":

> This document asserted "`A19 = 0` is 512 KB of system RAM" in §0 and §2 from the
> beginning and never said who provides it. It was in no chip budget — every card
> accounts scrupulously for its own parts, and the motherboard was "3 ICs plus a
> divider GAL". SRAM rather than DRAM because **DRAM needs a refresh owner and this
> machine has none**; at 55 ns it also clears the CPU's ~160 ns `t_AD`-to-data budget
> without a wait state, which DRAM at this vintage would not.

The 2026-09-08 transition:

> ⭐ **Decided 2026-09-08 and then simplified the same day.** Three SRAM footprints were
> reserved and could not be populated, because **four × 512 KB is 2 MB and that was the
> whole physical map** — so the map entry widened to 16 bits. Once there were SIMM
> sockets on the board the four DIP SRAMs had no job left, and they went: **14 ICs, not
> 18.** ⚠ **And this section's reason for rejecting DRAM expired** — *"DRAM needs a
> refresh owner and this machine has none"* was true until §5 item 8 gave the divider a
> `/WAIT` hold, and §5 item 10 then showed refresh and the video card's stall never
> contend.

## §7.2 — struck values in the boot story

- The failure statement cited the decoded page as "~~`$FF40`~~ `$FF00`–`$FF7F`" —
  tracking the §3 widening.
- The vector RAM's write window was "~~`$FFA0`–`$FFAF`~~ `$FF90`–`$FF9F`" — it moved
  on 2026-09-06 when the sixteen block registers claimed the whole `$FFA0` window.
- The disable bit "was a bit on the motherboard's `'574` until 2026-09-06, which could
  never have worked — every one of the socket's 40 pins is defined, so there is no wire
  to carry it and nowhere to add one."
- The original failure text also noted "`graphics.md` §6.3 spends the entire 1 MB
  physical map on 512 KB of RAM and 512 KB of VRAM" — the 1 MB map predates §5 item 1 D
  and `ram.md`.

## §8 — power and IC-count chains

**Video card row:** ICs 40 → 31 → 28 → **27**; estimate ~0.75–1.3 A (0.9 A nominal) →
**~0.5–0.85 A (0.65 A nominal)** — "the seven SRAMs became four and took ~250 mA with
them". Earlier still: "⚠ It quoted 450–650 mA until 2026-09-04 (less than its own GAL
row) and **~1.1–1.7 A until 2026-09-08**, when the ten GALs at 70–90 mA each were
finally replaced in the arithmetic as well as in the design."

**Audio row:** 36 → **29** (`audio.md` §10.1).

**Serial/storage row:** storage 7 → **14** (its block buffer, §5 item 7).

**Motherboard row:** 13 → 9 → **14** (`hardware/mainboard/docs/ram.md` §6.5).

**Machine totals:** "plausibly ~~2–3~~ **1.8–2.8 A** at 5 V across ~~~106~~ ~~108~~
~~113~~ ~~114~~ ~~111~~ **110 ICs**".

The re-derivation notes in full:

> ⚠ **Both halves re-derived 2026-09-08, and the card total had never been added up.**
> This row carried "97 on cards" while the card documents summed to 91, and neither
> number tracked the four counts that changed during the week. Video fell 41 → 30 when
> `graphics.md` §14.1 finally counted the two `ATF1508AS` that replaced its ten GALs
> (2026-09-06's decision, 2026-09-08's arithmetic), rose to **31** with `rfa`
> (§10.1.6.3), fell to **28** when §14.2 consolidated seven SRAMs into four, and to
> **27** when the arbiter merged back into `vctrl`; storage rose 7 → 14 and net fell
> 16 → 12 in the same week's buffer work; the motherboard rose 9 → 14 for the DRAM
> controller. **The current estimate fell** because ten GAL22V10 at 70–90 mA each were
> most of an amp and two CPLDs are not.

> ⚠ **Both halves of that sentence moved on 2026-09-04, and in the same direction.** The
> review estimated "~90 ICs and 1.5–2.5 A" from the counts the card documents then
> carried. Re-tallying those documents put video at 40 rather than ~33, audio at **57
> rather than 35**, and PS/2 at 11 rather than 9 — so the machine is about **45 % more
> silicon than any document claimed**, and the supply grew with it. Audio has since come
> back to **36 — below the 35 it originally claimed, and this time itemised**: the
> four-DAC analogue sum took 3 (`audio.md` §6.2), moving the host-visible counters and
> commit staging into the state file the card already owns took 9 (`audio.md` §9.5),
> and cascading two halves of a dual multiplying DAC so the volume multiply happens in
> the analogue domain took 9 more (`audio.md` §6.1). It is the only count that has moved
> down, and the two lessons generalise: **state living outside a card's own state memory
> is the cheapest thing to find**, and **a table that exists to do arithmetic is worth
> re-examining against the parts catalogue.**

The closing audio note recorded the trail "audio.md §16 item 19 raised it as an open
question at 57; four passes have taken it to 29 — the last of them replacing six
GAL22V10s and three HC packages with one `ATF1508AS` — against the 35 the
single-Eurocard assertion was first made at." The open question (measure the Eurocard
fit) stays in §8.

---

# Part II — `video-comparison.md`

## §intro — the 2026-09-04 re-basing note, and the counts since

The document opened with this note after the review:

> ⚠ **Figures re-based against `graphics.md`'s corrected §14.** This document mirrored
> the card specification faithfully, including its errors: the package count
> (~~36~~ → **40**), the GAL count (~~8~~ → **9**), the card power figure
> (~~450–650 mA~~ → **~1.1–1.7 A**), the spare-bandwidth total (~~34 M accesses/s~~ →
> **32.4 M**), the MMU's package count (~~3 ICs~~ → **5**), and two capability rows —
> "steals CPU cycles: never" and "mid-frame palette writes: yes" — that were true only
> with a qualification the card document had not yet written down. Corrected in place
> below, with the old figures struck rather than deleted.

The counts have moved again since: the card is **27 ICs** (`graphics.md` §14.1), the
nine GALs became **2 × `ATF1508AS` PLCC-84 + 1 × `GAL22V10`**, and the power estimate
fell to **~0.5–0.85 A, 0.65 A nominal** when the CPLDs replaced the GALs in the
arithmetic and §14.2 consolidated seven SRAMs into four (`machine.md` §8's chain,
above). The intro's "40 packages instead of one" framing tracked the 2026-09-04 count.

## §2 — the border register

"Independent border colour: ~~yes (`BORDER`)~~ **no — register deleted**" —
`graphics.md` §9.3: VGA timing has no overscan, and the `'153` pixel mux has no spare
input for a border index. A border is a fill in the off-screen torus instead. (The
current row states the "no" plainly.)

## §4 — spare bandwidth 34 M → 32.4 M accesses/s

"The blanking rows were charged at a raw 72 ns cadence instead of the 158.9 ns
fetch-slot grid" — corrected 2026-09-04; the CPU-consumption ratio moved ~80× → ~77×
with it.

## §9 — VSYNC joined the raster-compare recipe

The cost row read "HSYNC clocks the line counter, ~~and that is all~~ **and VSYNC
resets it**" — counting HSYNC alone gives a line *count* with no origin, and
resynchronising in the VBL handler jitters the frame origin by the `/IRQ` dispatch
latency, 1–6 lines. (The two-signal recipe is the current text.)

## §9 — "inherited `$FF92`/`$FF93`-compatible" interrupt routing

The interrupts table claimed per-source IRQ/FIRQ routing "inherited —
`$FF92`/`$FF93`-compatible". `machine.md` §4.1 (2026-09-04) found the premise wrong —
nothing in the machine decodes `$FF92`/`$FF93`, the interrupt block is a GIME
divergence, and the machine's answer is a specified polling order on shared `/IRQ`
with `/FIRQ` owned by audio alone. The row now says so.

## §10 — the package-count chain

The packages row reconciled three counts that were live at once: **~~41 (37)~~,
~~40 (36)~~, ~~36 (32)~~ → 30 (26)** — and `graphics.md` §14.1 has since taken the
card to **27 ICs (23 if the tri-state pixel bus closes)**. The GAL row's chain was
~~8~~ → 9 ("§5.2.1's arbiter is the ninth"), with "two of the four pairs at zero
macrocell margin" — all superseded by the CPLD consolidation: 2 × `ATF1508AS` +
1 × `GAL22V10`. Power: ~~450–650 mA~~ → ~1.1–1.7 A → **~0.5–0.85 A**. Area:
~~140~~ → ~150 cm² on a 160 cm² Eurocard. The MMU alongside: ~~3~~ → **5 ICs**.

## §8 / §11 — the display list and the text rows

§8's row read "Display list / copper: **reserved, ≈5 ICs + 2 GALs** (§10.3)" — the
list engine was **built** on 2026-09-08 at **no package cost** (`graphics.md`
§10.1.6.2; it shares `WPTR` and absorbed dropped Variant B's resources).

§11 carried two text verdicts: "Text, as specified (Rev A): GIME" and "Text, with
`graphics.md` §6.4: **arm6309 card** — 80×25 at 2 writes/cell, and 256 attribute pairs
from all 65,536 colours", with a qualification block noting §6.4 was "a proposal, not
the specified card" gated on GAL pin fit. §6.4.3's Variant B (the 2-writes/cell 1bpp
character mode) was **dropped 2026-09-08**; text that mixes with graphics or colours
per cell is the span writer in bitmap mode at **13 writes/cell**, and the GIME keeps
the text row. A **one-colour-pair console** is cheaper than either — §6.4.8 spends
Variant A's 256 tile codes on glyphs and pays **1 write/cell** — but it is bounded to
256 (glyph, colour) pairs and a global mode, so it does not move the GIME row. Variant A's 8bpp tilemap — the
mode with no period equivalent — survives and keeps its row.

## machine.md §6 — the video card's two text rows

The hazard table carried **"⚠ `vaddr` has no JTAG — 64 of 64 I/O, so it is programmed
out of circuit like the audio card's `ATF1508AS`. `vctrl` has 18 spare pins, so the
pair can be rebalanced if in-circuit programming matters more than the display list"**.
Struck 2026-09-08: both CPLDs fit with JTAG reserved (`vaddr` 61 of 64, `vctrl` 59 of
64) once `graphics.md` §6.4.1's cell address stopped crossing the wrong line counter
between the parts. No rebalance was needed and none was done.

The text row read **"⚠ No hardware text mode. §6.4.3's Variant B is dropped; text is
the span writer in bitmap mode at 13 writes/cell"** with the 2.5 ms / 3 % / 62 ms
figures. Those figures are unchanged and still the row's, but text is **two modes, not
one**: §6.4.8's cell-mode console is 1 write/cell, 0.19 ms per scrolled line and 4.8 ms
per screen, bounded by 256 (glyph, colour) pairs and 32 cell rows. The row now names
both and keeps "no hardware character generator" as the accurate form of the warning.

## machine.md §6 — the video card's cell-mode row, twice in one day

The hazard table gained **"⚠ Cell mode is addressed but not sequenced"** when
`graphics.md` §19 item 15(c) was widened from "the map fetch has no arbiter
requester" to "the fetch cadence is a placeholder" — it counted a four-cell period
where a cell is two slots, so it fetched half a line's tile bytes and one map byte in
four. The row was replaced the same day: §6.4.9's cadence is built and
`cadence.check.ts` runs a line against the fitted terms.

What replaced it is **narrower and not cell-specific**: `ROWADV` and `VLOAD` are the
vertical half of what `census.ts` calls the sequencer's unfitted decode half, and
until they exist the row counter does not step in *either* mode. §6.4.9 produced
`FETCH` and `HLOAD`, the horizontal half, on its way past. The second new row records
that both video CPLDs are now out of pins and cells.


---

## 2026-09-09 — design-review2.md's correction

### §4.1 — the serial receive interrupt rate

**Was:** *"serial `IIR` | side-effect-free | ~1,030/s at 115,200 with a 14-byte
trigger"*.

**Why it moved:** 115,200 baud 8N1 is 11,520 B/s and 11,520 ÷ 14 is **823**. Copied from
`serial.md` §0, which had the same slip; both are corrected.

### §3 — the MMU block-register window

**Not superseded — the defect is live.** `$FFA0`–`$FFAF`'s description here is
`ram.md` §4's **Layout B** and `hardware/mainboard/logic/u9.jedec.ts` implements **Layout A**, with
`mainboard.circuit.tsx`'s `'157` wired for B. §3 now carries the ⛔ block that says so;
[`design-review2.md`](design-review2.md) §3.3 (M-1) has the simulation and the two
repairs. **This document's text becomes correct if Layout B is taken and must be
rewritten if Layout A is.**


---

## 2026-09-09 — the MMU repair

### §3 — the block-register window

**Was:** one sixteen-byte window at `$FFA0`–`$FFAF`, with `LA3` splitting the two map
SRAMs (`ram.md` §4.1's Layout A) *and* carrying the task index of `{TASK, block}`
through U5's `'157`.

**Why it moved:** one line cannot do both jobs, and doing both put every high byte in
the other task's entry — so no task could have both halves of a block register set and
nothing above physical 2 MB was reachable. `design-review2.md` §3.3 ran the boot
sequence and found it. The two bytes have two windows now, `$FF90`–`$FF9F` and
`$FFA0`–`$FFAF`, out of 32 bytes that decoded nowhere and outside the geographic
window; `ram.md` §4.3 is the decision.

### §2 — the boot buffer's enable

**Was:** *"The '244 drives physical A20-A13 whenever the map SRAMs do not, and the two
conditions are complementary by construction: boot mode, and the vector page."*

**Why it moved:** the first sentence is the rule and the second is a list, and the list
was not the rule. U9 selects a map SRAM for a block-register access **whatever RUN
says**, so in boot mode the buffer and the isolation `'245` drove the same net — all
sixteen map writes of §7.2's boot sequence were a bus fight. And an ordinary I/O cycle
selected neither, so eight backplane lines floated into six cards' inputs. The enable is
now the literal complement of U9's chip enable, three product terms, and the vector page
falls out of it with no term of its own. `design-review2.md` §3.4.

## machine.md §5 item 13 — the walk runs in the boot ROM (2026-09-12)

`software/boot/boot.asm` §1a implements the walk and writes the memory descriptor;
`machine_tb` executes it against every population (workplan 2026-09-12 P2 item 8).

### What item 13 said

    | Evidence | `mainboard_tb` runs the walk for 0, 1, 2, 3 and 4 populated sockets and against a modelled 1M × 8, with an empty socket modelled as a bus **holding the last driven byte** |

    ⚠ **What is still owed is `software/`**: the memory descriptor the monitor leaves for
    NitrOS-9, and the tool that builds the ROM at all — `ram.md` §11 item 10.

## Utilisation figures brought to the fit, after `docs.check` stopped missing them (2026-09-12)

`hardware/tools/lib/docs.check.ts` scanned one line at a time, matched only "N of N", and
exempted a whole line on one past-tense word. Widened to paragraphs, table rows and
clauses (workplan 2026-09-12 P3 item 12), it reported these present-tense figures as
stale against `<card>/logic/cpld/*.fit`. Each was corrected or put visibly in the past; the
text they replaced follows.

### docs/machine.md — §5 open-items table, the vctrl row

| **video** | **⚠ `vctrl` IS FULL — every pin on the package.** §6.4.9's cadence and §8.1's window signals took it to 64 of 64 I/O, and `features.md` §8.4's sprite mode (2026-09-09) spent the **two dedicated input pins nobody had counted**: the fit is **64/64 I/O, 3/4 dedicated, 98 of 128 cells**, JTAG reserved, "Design fits successfully" — the cells came back when `graphics.md` §14.1 encoded the mux selects, the pins did not. ⚠ **`vaddr` is 113 of 128 cells and 62 of 64 I/O**, and ⛔ **the binding limit on that part is neither: it is SWITCH-MATRIX FAN-IN.** An `ATF1508AS` logic block admits 40 signals and `vaddr` sits at **40 of 40 in all eight blocks**, so three separate one-literal changes were refused on 2026-09-09 — two `Grouping fail` and one `INTERNAL ERROR`, each leaving the previous `.fit` in place. **Fan-in is the third thing this family runs out of, after cells and pins**, and it is the one nothing warns you about. A third part, `vsup`, joined the card the same day at 84 of 128 cells and 58 of 64 I/O. **Nothing more can be added to `vctrl` at all** — §14.2's two ×16 framebuffer parts return six output pins by making the arbiter 2 grants instead of 8, and that is now what the card's next feature waits on — **both** CPLDs wait on it now, `graphics.md` §19 item 33 | `cpld/vctrl.fit`, `graphics.md` §19 item 33 |

### README.md — the retirements note

— two cells deleted
> and the fitter still reports 128 of 128, because it packs the array.

## Utilisation figures after graphics.md §19 item 48's refit (2026-09-13)

`vctrl` is 53 of 64 I/O and 93 of 128 cells on the fitter's first pass, and `vaddr` 59 of
64 I/O; `graphics.md` §19 items 46 and 48. The replaced text follows.

### docs/machine.md — §5 open-items table, the vctrl row

**⚠ `vctrl` is the tight part on cells, and `vaddr` on fan-in.** `vctrl` is **123 of 128 cells, 52 of 64 I/O and 2 of 4 dedicated inputs** — pin-full until §11 deleted the CPU chip grant and the four per-chip `FCLK` outputs collapsed into one, so what the next feature on it spends is cells.

### docs/machine.md — §5 open-items table, vaddr's I/O

`vaddr` is **113 of 128 cells and 58 of 64 I/O**, and ⛔

### docs/machine.md — §5 open-items table, the second pass

⚠ `vctrl` and `vsup` both fit only on the fitter's second pass (`graphics.md` §19 item 46)

## The glyph strike: `boot-and-desktop.md` §5 item 8's arithmetic, superseded by the build (2026-09-22)

`proportional-font.md` was written on 2026-09-21 as an argument and §6.1 is what
happened when it was built. Three numbers in it were wrong and the way each was
wrong is worth keeping.

### `proportional-font.md` §6 — "the ceiling on all protocol work is exactly 2×"

> ⛔ **§6 — `/WAIT` forbids overlapping the CPU's set-up with the engine's run**,
> and the two cost the same to within 1 %. So the ceiling on *all* protocol work
> is exactly 2× … | caps §5 at 2×, and prices the one piece of silicon worth
> asking for

**Retracted.** A glyph measures **769 µs** and the copy engine's share of it is
**29 µs**, so the driver and the engine do not cost the same and `/WAIT`'s
serialization is not what binds. The shadowed-`GO` register set §7 item 3 asks
for is worth under 4 %, not 2×. What the section never counted is the **per-copy
call** — toolbox → `TVCALL` → `TbVec` → `RowCopy` — which is 97 % of the bill.

### `proportional-font.md` §6 — the estimate table

> | ⭐ strike, serialized by `/WAIT` (27 + 27) | **2.2 ms** | **99×** |
> | + building the per-string list (~14 µs a glyph) | **2.8 ms** | ⭐ **78×** |

Measured: **33.42 ms, 6.7×** in steady state; 55.68 ms and 4.0× on the run that
also pays for the build. The estimate is **nineteen times** optimistic. Its
*direction* was right, which is the whole of §2's correction to
`boot-and-desktop.md`, and that is what survived.

### `boot-and-desktop.md` §5 item 8 — "a copy costs ~87 µs of setup whatever its size"

`monster`'s figure is for a process that owns the card. Through the toolbox a
glyph copy is **769 µs**, nine times that, and `keyed-copy.md` §7.1 already had
the shape of it (2,143 µs through `SS.Copy`, 344 µs through `SS.CopyN`). A
per-copy cost is a property of the *path*, not of the engine.

### Two things the build taught that no estimate had reached

- ⛔ **One strike is slower than no strike.** `desk` draws a list whose selected
  row is a different ramp from the other eleven, so a single cached face rebuilt
  three times in one repaint at **~556 ms a build**. The toolbox holds **three**,
  one per (font, ramp) — `tbox.asm` `SK.Slots`.
- ⛔ **The strike lives in the margin of whichever screen is up.** `desk` forked
  `v3paint`, whose 640 × 480 screen took that VRAM, and when the desktop came
  back its cache still claimed a face whose pixels were Paint's: the listing
  redrew as unreadable glyphs and every earlier frame of the same run was
  perfect. `CG.Disp` cannot say this — it goes 1 → 2 → 1 — so `armvid.d` gained
  **`CG.SGen`**, a counter `ca_scr.asm` bumps wherever `CG.Disp` is written.
- ⚠ **And the fill is visible.** Laid down lazily, the 556 ms lands between two
  rows of the first listing. `run-v3files.sh`'s negative control caught it as a
  second picture in a rectangle that must hold one. Toolbox call 14 (`SkWarm`)
  is what `desk` uses to pay it before its window is up.

## The ROM disk is removed: NitrOS-9 moves to the SD card (2026-09-22)

The owner's framing: *"our ROM should only contain toolbox code, the reset vector, and
the ability to find the SD card and boot from that disk"*, and, when in doubt, *"mimic
how the Mac 128k handled the boot process"*. ROM pages 3–63 are **499,712 bytes,
verified all zero**; `software/nitros9/mksyscard.sh` builds the card the machine boots
from, out of the port's own recipe.

⚠ **An intermediate design lived for part of the same day and is archived here too**: a
**14-page rescue disk** on ROM pages 3–16 — `format dcheck free copy makdir dir del
deldir rename merge iniz load link devs list mdir`, `shell` and `CoArm` — so that a
blank card could be brought up *with a screen*. It was cut on the owner's instruction
("We can cut the rescue disk feature. Let's just have the boot dialog box and continue
booting to the desktop"), and the text below that describes it never described a ROM
that was built.

### `machine.md` §0 — the Boot row

> **a 1 MB boot ROM on the motherboard** — 2 ICs plus one `'244`, at physical 2.0–3.0 MB,
> holding the boot monitor **and a read-only ROM disk with the whole NitrOS-9
> distribution in it** — §7.2.

…and, for the few hours the rescue disk existed: *"holding the boot monitor, the ROM
toolbox **and a read-only RESCUE disk**"*.

### `machine.md` §7.2 — "What the megabyte is for"

> | **pages 1–63 — ~504 KB** | ⭐ **a read-only ROM disk**, mounted by an `RBF` descriptor: a rescue NitrOS-9 that boots with no card, no serial cable and no host |
>
> **That is why the ROM is 1 MB and not 8 KB.** A machine that boots to a NitrOS-9 shell
> with no SD card, no serial cable and no host is a different machine to bring up than one
> that needs two of those working first, and `sdcard.md` §12 step 0's circularity —
> DriveWire needs a client, the client needs a ROM — disappears rather than being worked
> around.

The circularity was real and is paid for differently now: the card is written on a host,
as a Macintosh's disks were. ⚠ **The 1 MB is still spent** — the toolbox is pages 64–127
and 262,430 of its bytes are non-zero — so no IC count moves.

### `machine.md` §7.2 — "What it costs"

> | ⚠ **A ROM disk is only as current as the last time it was burned** | which is
> `drivewire.md`'s entire job — §1 there |

### `boot-and-desktop.md` §2 — "the ROM disk stays bootable"

> ⛔ **The ROM disk stays bootable, and that is the point.** It is this machine's rescue
> system: `format`, `dcheck`, `copy` and `makdir` are on it so that a blank card can be
> brought up from nothing, and a boot that refused to happen because the card was bad would
> take the tool for fixing the card with it. So the precedence is **card first, rescue disk
> always**. `BOOTMOD=boot_romdisk` builds the ROM that cannot read a card at all.
>
> ⭐ **`/DD` IS THE RESCUE DISK AND `/SD0` IS THE SYSTEM DISK.**
>
> ⛔ **And the difference between the two boots is now visible.** It used to be one
> character on the console; it is *which command set the machine has*. `dir /dd/cmds` after
> a card boot lists a repair kit, `dir /sd0/cmds` lists NitrOS-9.

⭐ **What replaced it is one disk with two names.** `sddesc.asm` is assembled twice —
`dd_sd.dd` and `sd0.dd` — so `/DD` and `/SD0` are the same card, which is what `SysGo`,
`init` and `armio.asm`'s `CoPath` were already naming.

### `boot-and-desktop.md` §2 / `sdcard.md` §9.5 — the precedence and `boot_sd`'s answer

> | ⭐ **and `boot_sd` says which it used** | one character through `D.BtBug` … **`s`** for
> the card, **`r`** for the ROM disk. ⛔ Without it "a shell appeared" is not evidence of
> anything — *the fallback works*, so a machine that silently ignored the card reaches
> the same prompt |
> | **How a bench asks for the ROM disk** | it puts no bootable card in the socket … |

`boot_sd.asm`'s `ROMRead` is deleted and `HWRead` is `SDRead`; `BSRom` became **`BSNone`**,
which emits `n` and returns `E$NotRdy`. ⭐ **The warning it carried is retired by the
change**: with nothing to fall back to, reaching a shell *is* the evidence.

### `sdcard.md` question 15 — the answer given earlier the same day

> 15. ⭐ **SETTLED 2026-09-22, and not the way the question framed it.** The system moved
>     to the card and **`/DD` did not follow it** — the card is `/SD0` and stays `/SD0`, and
>     `/DD` is now the ROM's **rescue** volume. … ROM pages 17–63 are free: **401,408
>     bytes, 47.7 % of the flash, verified all zero**.

### What it cost the benches, and what that taught

- ⛔ **`$(ROMDSK)` was the only dependant of `bootfile`.** Taking the ROM disk out of
  `arm6309.mak` took `bootfile` out of `all` with it, so `mkrom.sh` copied a **stale**
  `OS9Boot` — still carrying `rbromdisk` — onto the card, and the machine booted a
  driver for a disk that no longer existed. `bootfile` is a build output in its own
  right now, and `.bootlist: FORCE` makes a change to the module *list* relink it.
- ⛔ **`ArmIO` left `CT.VIRQ` set when its `Init` failed**, and `IOMan`'s `IRQPoll`
  then spun on a device that was never installed: the banner printed and the machine
  starved. ⚠ **`Init` cannot load `CoArm`** — the only disk is the card, and a module
  cannot open a path from inside another module's `Init` — so the failure is normal and
  the interrupt has to be masked on the way out. `ConDown` does it.
- ⚠ **Every bench that booted "with an empty socket" was booting off the ROM disk**, and
  there were seven of them. `mkrom.sh` writes `system.img` beside the ROM now, and each
  passes it as `SDIMG`; `machine_tb`'s `nitros9` and `reboot` scenarios get the same
  image through `+sdimage=`, with `sd_model.v` grown from 128 blocks to 1,792.

## The `video/` card's benches are retired, and the build becomes V3-only (2026-09-22)

The owner's framing: *"We don't need bench tests for the old video card."* Two things
happened together, and the second is the one that mattered.

### The benches

Moved to [`hardware/archive/video/bench/`](../hardware/archive/video/bench/), which has its own README
saying what each one proved: `run-vid.sh` (the NitrOS-9 video console against
`vtmodel.py`/`vgmodel.py`), `video/run-video.sh` (the progress video), `run-demo.sh`
(~4.5 h, `demo_tb`, the whole machine with both cards), `run-demo-emu.sh`,
`run-replay.sh`, `run-calib.sh`, both `run-vramrate` scripts, and the five testbenches
`vsync_tb`, `vaddr_tb`, `vtile_tb`, `vspan_tb`, `vpal_tb` with `demo_tb.sv`.

⚠ **`software/archive/demo/` itself did not move**, and not out of sentiment:
`software/toolbox/tools/mktbox.py`'s `build_icons()` imports `show` and `mkshow` from
it, so **the ROM toolbox's icon art is generated by the demo's own drawing code**, and
`software/emu/machine.c` is the host emulator every live bench runs. What retired
is the demo's benches, not its code.

⛔ **What that finishes, stated plainly.** `hardware/archive/README.md` §"What did NOT move"
recorded that the card's design sources stayed in `hardware/gal/` because `demo_tb`
still instantiated them. `demo_tb` is in `hardware/archive/` now, so those sources — `vaddr.v`,
`vctrl.v`, `vsup.v`, `rfa.v`, `vlen.v`, `pxsel.v` — are **emitted by `gen.ts`, compiled,
and executed by nothing at all**.

### `-DV3=1` moves into `AFLAGS`

> ```make
> DEMOS = rastbar wave overworld
> # video3's own commands call SS.Copy and the toolbox, which only a -DV3=1 build
> # has; listing them for video/ as well broke that flavour's build
> ifneq ($(findstring -DV3=1,$(AFLAGS_EXTRA)),)
> ```

⛔ **The flavour was a caller's flag, and the half nobody ran was broken.**
`ca_row.asm`'s `CpSrcA` had been hoisted *out* of an `IFNE V3` guard while the CoG
fields it reads stayed *in* one, so a build without the flag died on *"Undefined symbol
CG.CpSY"* — and nothing noticed for a day, because **every bench that runs CoArm passes
`V3=1`**. The one that does not is `machine_tb`'s `nitros9` scenario, which is asked for
by name and is in no aggregate.

⭐ So the recipe puts `-DV3=1` in `AFLAGS` itself. `rastbar` and `wave` left `$(DEMOS)`
with the card they drive (`SS.Raster` and a display list have no video3 equivalent);
`overworld` stays until its bitmap replacement lands.

⚠ **And the trap on the other side of that change**: `VIDEO3=1` selects the emulator's
card *model*, and every bench that set it did so from the same `$V3`. With `$V3` gone
and the ROM always video3, a bench that did not set `VIDEO3` would have run a video3
ROM against `hardware/archive/video/`'s model — CoArm polls `VSTAT` at `$FF6D`, reads a register
file, and spins for ever. It is unconditional now in `run-emu.sh`, `run-sd.sh` and
`run-ps2script.sh`.

### What the benches became

| | |
|---|---|
| `run-sd.sh` | its premise was *"the card is a second drive, reached by name"*, which this machine no longer has. It rides its test file on the system card's `DATA` now and still asserts the **write** path — `merge >`, `del`, and the host reading the image back. Its control flipped from "boots without a card" to "never reaches a shell". **17 claims** |
| `run-v3sd.sh` | its section 2 was *"the ROM disk does not carry any of it"*, asked of a disk that no longer exists. It asserts **`/DD` and `/SD0` are one card** now, that no `rbromdisk` is in the boot module list, and — of the host — that ROM pages 3–63 are 499,712 bytes of zeros. **27 claims** |
| `machine_tb` `nitros9`/`reboot` | one ROM instead of two flavours, and they boot **off the card over bit-banged SPI**, which is new and slow: the per-step bounds grew and the backstop doubled |

### ⭐ And five applications became desktop icons

`desk.asm`'s `IcTab` gained Pinball, Monster, BBS, ANSI Art and Stardew in a column at
x 568 (`NICON` 6 → 11), and the Applications menu gained the two new ones.

- **BBS and ANSI Art were not programs.** Both were recorded CoArm streams the old
  sessions played with `copy /sd0/data/v3bbs /w2`, and `F$Fork` takes a module *name*.
  `cmds/v3strm.inc` is now one body instantiated three times — `v3paint`, `v3bbs`,
  `v3art` — because three copies of 170 lines differing in three strings is three
  places for a fix to be applied twice and forgotten once.
- ⛔ **The ANSI art could not ship.** `we-tortuga.ans` is Blocktronics' and is not in
  this repository, so `v3art` existed only on a machine that happened to have it.
  `v3show.py`'s `art_grid_original()` is this project's own 80 × 25 — a half-block
  logo over an **ordered-dither** sky with the machine's boards in silhouette — and it
  is emitted unconditionally; `V3ART=import` opts back into the import. ⚠ The first cut
  *preferred* the import whenever it was present, which would have shipped different
  pictures under one name here and on a clone.
- ⚠ **And it cost responsiveness, measured.** `desk` repaints the whole desktop on a
  menu dismissal and on a child's return, and samples the mouse button once a loop
  pass, so a click inside a repaint is **gone, not late**. Five more icons took the
  launch round-trip from ~26 s to **46 s** (`checkdesk.py`: click at 45.8 s, Paint's
  page up 70.4→91.2 s, desktop back at 92.1 s) and cut `desk`'s 5,000-pass bound short
  mid-script. Thirteen claims failed describing a desktop that was merely still
  drawing. `DrawAll` is O(icons) and there are about to be twelve.

## The tree is reorganised: one directory per component (2026-09-23)

Until 2026-09-23 the cards' documents lived at the root (`audio/`, `video3/`,
`storage/`, …), their logic lived together in `hardware/gal/`, all their Verilog in
`hardware/gal/verilog/`, and every program's generator and bench in `video3/bench/`
— so no component could be read in one place. Every component now has its own
directory under `hardware/` or `software/`, laid out the same way (the root
`README.md` §Layout). **Nothing was rewritten but paths**: every file moved with
`git mv` (so `git log --follow` crosses the move), and the frozen records —
`design-review*.md`, every `history.md`, and the archives — had their **paths**
updated so their citations still resolve, and nothing else.

### Where things went

| Until 2026-09-23 | Since |
|---|---|
| `audio/`, `cpu/`, `io/`, `net/`, `storage/`, `video3/` | `hardware/<same>/` |
| `archive/` (`video/`, `video2/`) | `hardware/archive/` |
| `hardware/ram.md`, `hardware/mainboard/mainboard.circuit.tsx` | `hardware/mainboard/docs/ram.md`, `hardware/mainboard/board/` |
| `hardware/cards/<card>.circuit.tsx` | `hardware/<card>/board/` (`video`'s to `hardware/archive/video/board/`) |
| `hardware/gal/<part>.*` | `hardware/<card>/logic/` — `mmu`, `clkdec`, `u9`, `u10` to `mainboard`; `audio`, `aseq`, `arom` and the superseded audio GALs to `audio`; the `video` card's to `archive/video` |
| `hardware/gal/video3/`, `hardware/gal/storage/` | `hardware/video3/logic/`, `hardware/storage/logic/` |
| `hardware/gal/cpld/<part>.{fit,jed}` | `hardware/<card>/logic/cpld/` |
| `hardware/gal/jedec/reference/<part>.cupl.jed` | `hardware/<card>/logic/cupl/` |
| `hardware/gal/verilog/<card's files>` | `hardware/<card>/sim/` — generated parts, board models and testbenches together |
| `hardware/gal/verilog/{emit,gen}.ts`, `run.sh`, `run-machine.sh`, `machine3.v`, `machine_tb.sv` | `hardware/tools/sim/` |
| `hardware/gal/{jedec,prjbureau}/`, the cross-card checks | `hardware/tools/gal/` |
| `hardware/lib/`, `hardware/place/`, `hardware/cards/windows.ts` | `hardware/tools/lib/`, `hardware/tools/place/` |
| `hardware/vendor/mc6809/` | `hardware/cpu/sim/mc6809/` |
| `video3/bench/<program's files>` | `software/<program>/bench/` — desk, pcs, zelda, scroll, stardew, monster, mvania; the text-timing bench to `software/toolbox/bench/`, the SD-card run to `software/nitros9/bench/` |
| `video3/docs/{pcs,stardew,scrolling}.md` | `software/{pcs,stardew,scroll}/docs/` |
| `docs/boot-and-desktop.md`, `docs/proportional-font.md` | `software/desk/docs/`, `software/toolbox/docs/` |
| `docs/{coarm-overlay,drivewire,nitros9-av-plan,nitros9-hardware-improvements}.md` | `software/nitros9/docs/` |
| `docs/6309.md` | `hardware/cpu/docs/` |
| `pinball-status.md` | `software/pcs/docs/status.md` |
| `software/demo/emu/` | `software/emu/` |
| `software/emu/{cpu6809,hd6309}.[ch]`, `hd6309ops.h` — **moved again 2026-09-24** | `hardware/cpu/sim/` — the CPU models beside the Verilog core; `software/emu/` keeps the machine (`machine.c`). `make -C hardware/cpu sim` runs their suite, and `make -C software/emu check` still calls it |
| `software/emu/test/{run.sh,gen.py,cycles.py,cpu_run.c,cpu_tb.sv,demo_run.c,mkdemotb.py,hd6309.tab,mk6309tab.py,cyc6309.py,refuse6309.c,tfm6309.c,tfm.asm,one6309.c,glyphloop.*}` — 2026-09-24 | `hardware/cpu/sim/test/`; their build products to `hardware/cpu/build/sim/`. `mkimg.py`, `pchist.py`, the SD and PS/2 tests stay in `software/emu/test/` |
| `software/demo/tools/{frames,show,mkshow,mkparrots}.py` | `software/tools/` — live code that had been left in the archived show |
| `software/demo/tools/mkgame.py` | `software/zelda/bench/` — `mkzelda.py` builds on its terrain |
| `software/demo/` (the rest) | `software/archive/demo/` |
| `software/v3boot/` | `software/boot/v3boot/` |
| `software/nitros9/tools/{mktbox,mkfonts,mkcp437}.py`, `v3show.py` | `software/toolbox/tools/`, `software/paint/tools/` |
| `software/nitros9/video/` | `software/desk/video/` (`run-desk.sh` and what it uses); the recorded sessions to `software/archive/nitros9-video/` |
| `reference/<component's own>` | `<component>/reference/` — each component's `reference/README.md` lists its files; `reference/` keeps what several share |

### What retired the same day

`overworld` (the tile-mode world, with its `libvid` module and `vgmodel.py`
streams) and `pinball` (all three generations before `pcs`) left the build: their
sources went to `../nitros9`'s `level2/arm6309/archive/`, their generators and benches
to `software/archive/`, `pinball` came off `desk`'s Applications menu (8 items → 7)
and its icon column (`NICON` 12 → 11, the five below it moved up one pitch), and the
benches that put `overworld` on a card (`run-sdboot.sh`, `run-machine.sh`) put
`zelda` there instead. `rastbar` and `wave`, out of the recipe since 2026-09-22, moved
to the same archive.

### What the move found

- `software/demo/` was archived on 2026-09-20 while **five live tools were still in
  it**: every checker imports `frames.py`, the toolbox imports `show.py`, `mkshow.py`
  and `mkparrots.py`, and `mkzelda.py` imports `mkgame.py`. They are in
  `software/tools/` and `software/zelda/bench/` now.
- Two **supplied inputs were living in an ignored build directory**
  (`software/demo/build/parrots-image.jpg`, and the `.mod` files) — a `make clean`
  away from gone. They are reference material now (`software/toolbox/reference/`,
  `software/archive/demo/reference/`).
- The archived `vsup.pld` is **stale against its own term list**: `gen:pld` writes a
  second `PS0` term (`VBLANK`) the committed file does not have. Left as committed —
  it is an archived design output, and nothing fits it.

## Every build and check becomes a `make` target, and writes to its component's `build/` (2026-09-23)

The same day as the reorganisation above. Until then the checks were `npm run`
scripts in `hardware/package.json`, the host C builds were one root CMake project
(`build-host/`, `build-arm/` at the root), and every bench wrote to its own
`/tmp/arm6309-<name>` — thirty-odd directories, five of them shared between
scripts, and all of them gone at the end of a sandboxed session.

| Until 2026-09-23 | Since |
|---|---|
| `npm run check`, `check:video`, `check:machine`, `check:sim`, `gen:pld`, `build`, `build:all`, … | `make -C hardware check`, `sim`, `machine`, `sim-hand`, `pld`, `boards`, `all`; each card's own in `make -C hardware/<card> help`. ⚠ The npm names are kept, as aliases |
| `cmake -B build-host` / `build-arm` at the root, one project | `hardware/cpu/` and `hardware/audio/` are CMake projects of their own: `make -C hardware/cpu check` / `firmware` → `hardware/cpu/build/{host,arm}/`, `make -C hardware/audio host` → `hardware/audio/build/host/`. `cmake/arm-none-eabi.cmake` → `hardware/cpu/cmake/` |
| `/tmp/arm6309-<bench>` | `<component>/build/<bench>`, computed from the script's own location |
| `/tmp/arm6309-nitros9`, `/tmp/arm6309-dialog` (the NitrOS-9 ROMs every OS bench shares) | `software/nitros9/build/rom`, `software/nitros9/build/dialog` |
| `/tmp/arm6309-a09`, `/tmp/arm6309-ffmpeg` | `.tools/a09`, `.tools/ffmpeg`, beside LWTOOLS and ToolShed |
| Verilator's `obj_dir/` beside the sources; the machine bench's screenshots in `gal/verilog/` | each card's `build/obj_<tb>/`; `hardware/tools/build/` |
| `software/boot/boot.{hex,lst}`, `software/v3boot/v3boot.*` | `software/boot/build/` — ⚠ `boot.bin` stays tracked beside `boot.asm`: it is a design output the recipe reads |
| `hardware/dist/` (tsci) | each board's `build/board/`; `dist/` is not kept |

**What stays in the source tree on purpose**: the fitter's `.jed`/`.fit`, CUPL's
reference JEDECs, the generated Verilog and `.pld`, and `boot.bin` — every one a
design output this repository tracks so a change to it shows in review.

### `boot-and-desktop.md` §0, §3 and §3.4.1 — Pinball, as it stood until 2026-09-23

Retired the same day as the reorganisation, with `pcs` its replacement. The spec said:

> ⭐ **THE APPLICATIONS ARE ICONS (2026-09-22)** — Pinball, Monster, BBS, ANSI
> Art and Stardew, §3.4.1

> | an application menu | `desk`'s **Applications** menu forks `v3paint`, `monster`, `pinball`, `stardew`, `v3bbs` and `v3art` off `/SD0/CMDS` | ⭐ **built 2026-09-20** — §3 milestone 2. ⭐ **All six are desktop ICONS too since 2026-09-22** — §3.4.1 |

> Two titles — **Desk** (About, Quit) and **Applications** (Paint, Monsterland, Pinball
> and Stardew)

> `IcTab` carries **Pinball, Monster, BBS, ANSI Art, Stardew and Explore** in a column at
> x 568, …; `NICON` went 6 → 11 → 12 and the Applications menu gained the new names. Their
> art — `pinball`, `monster`, `farm`, `world` — was **appended** to `mktbox.py`'s
> `ICON_NAMES` …

> ⚠ **The column's pitch is 72 and not 80** since 2026-09-23, which is what makes six of
> them fit. … At 72 the column runs 34..441 and clears the bottom by 39.

(The §3 menu sentence had also gone stale before this: the menu carried eight items,
not four.)

## `zelda` retired, `scroll` renamed `tilescroll`, and `v3art` is we-tortuga only (2026-09-24)

**`zelda`**, the overworld as a room game, is archived — `software/archive/zelda/`,
and its source in `../nitros9`'s `level2/arm6309/archive/`. It left the recipe, the
card, the Applications menu (7 items → 6) and the icon row (`NICON` 11 → 10). The two
boot benches that put a demo on the card (`run-sdboot.sh`, `run-machine.sh`) carry
`tilescroll` now. The hero and creature art that `tilescroll` borrowed from
`mkzelda.py` moved to `software/tilescroll/bench/cast.py`, verbatim — the generator's
bank and data table came out byte-identical — so a live program imports nothing
archived.

**`scroll` is `tilescroll`**: the command and module name, `cmds/tilescroll.asm` and
`tilescrolldat.asm`, the component directory, `mktilescroll.py`, `checktilescroll.py`,
`run-tilescroll.sh`, the card's `tilescroll.bnk`, and the Explore icon and menu item.
The spec keeps its name, `software/tilescroll/docs/scrolling.md`: it is about the
technique.

**`v3art` is Blocktronics' *we-tortuga* only.** This project's own piece, drawn so the
icon would work on a clone, is archived in `software/archive/paint/ansi-original.py`.

### `boot-and-desktop.md`, as it stood until 2026-09-24

> forks `v3paint`, `monster`, `stardew`, `v3bbs`, `v3art`, `zelda` and `tilescroll` off
> BBS, ANSI Art, Zelda and Explore) — in an 18-pixel bar
> ⛔ **And `v3art`'s picture had to be written, not imported.** The stream was built from
> `we-tortuga.ans`, which is Blocktronics' and is **not in this repository** — so an
> ANSI-Art icon would have worked on the machine that happened to have it and been dead on
> a clone. `v3show.py`'s `art_grid_original()` is this project's own 80 × 25: a half-block
> `ARM6309` over an ordered-dither sky with the machine's own boards in silhouette, all of
> it CP437 and the sixteen DOS colours, which is the whole of what `ca_ext.asm` implements.
> ⚠ It is emitted **unconditionally**; `V3ART=import` opts back into the import. The first
> cut preferred the import whenever it was present, which would have shipped two different
> pictures under one name.
> world with the hero in the middle of it, where `zelda` is a grid of rooms. ⚠ It is the

## `pcs` on the desktop: the Pinball icon and menu item (2026-09-24)

`IcTab`'s sixth cell and a seventh Applications item fork `pcs`, which with no
arguments is now the editor (`software/pcs/docs/pcs.md` §8). Its art is new,
`mkshow.py`'s `icon_pcs`, appended to `ICON_NAMES` as number 20; `pinball`'s number
16 stays unused.

### `boot-and-desktop.md` §3.4.1, as it stood until 2026-09-24

> `IcTab` carries **Monster, BBS, ANSI Art, Stardew and Explore** in a column at
> x 568, …; `NICON` is 11, and the Applications menu carries the same names. Their
> art — `monster`, `farm`, `world` — was **appended** …

> ⚠ **The column's pitch is 72 and not 80** since 2026-09-23, which is what made six of
> them fit; there are five. … At 72 the column runs 34..369.

(`NICON` was in fact 10 in `desk.asm` while the spec said 11; it is 11 now.) §0,
§3's table and §3.2 listed the applications without Pinball.
