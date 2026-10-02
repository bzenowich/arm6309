# Desk — history

Superseded text from `boot-and-desktop.md`, keyed by section, with the date and
what replaced it (`CLAUDE.md`, "Documentation structure").


## §3.6 — the scroll bar's time (2026-09-30)

The same day, `FillRect` stopped setting up the card once per row, so the bar is ~180 ms
after an arrow press. The old measurement:

> Measured: the list is finished **115 ms** after the press going down and **152 ms**
> going up (staged), and the scroll bar at ~460 ms; the full `DrawList` it replaced is 2.09 s.

## §3.5 item 4 — closing (2026-09-30)

Closing was built as one copy out of the backing store (§3.8's close box). The old text:

> 4. **Windows that move (built 2026-09-22; §3.7) and close.** The move is done; **closing
>    is not**, and neither is the second window it was blocking. Two windows with no
>    clipping is whichever was drawn last (`v3show.py`'s `stream_cmds` says so), which is
>    why the move had to come first. Rename, copy and delete after.
>    ⭐ **And §3.7's store is what unblocks the second window**, which is why the move came
>    first: `SB` holds whatever background is behind the manager, so another window under it
>    is restored like anything else. ⚠ What is *not* solved is the second window being
>    dragged — one region is kept, and it is the manager's.

## §3.6 and §3.8 — the scroll arrows and the close box (2026-09-30)

`ActShut` ended in `DrawAll` — the wallpaper, the bar and all eleven icons for a window's
worth of change — and `FScrUp`/`FScrDn` ended in `DrawList`, all twelve rows composed again
(2.09 s) for one row that was new. The owner asked for the close box to put back only the
window's buffered background and for a scroll to be one large copy; the scroll is §3.6 and the close box §3.8 now.

## §3.8 — one strike, and the icon cache by icon (2026-09-30)

The same day: the owner asked for the menus and the list to light the way `tracker`'s do,
white on blue out of a second strike (`R.Sel`), and for the applications to share Haiku's
generic icon if the cache would not otherwise fit beside two strikes. It would not — 22
art slots are 64 rows and slot 2 leaves 51 — so every application wears art 22 and the
cache is keyed by art. The labels stopped being kept. The old text:

> ### 3.8 One strike, black on white, and the tab — built 2026-09-30
>
> ⭐ **Every string on the desktop is `R.White`, opaque, out of ONE glyph strike**: the menu
> bar, the pull-downs, the icon labels, the tab's title, the list, the column header and the
> status strip. `Warm` builds that one strike before the first paint. ⚠ **A highlight is
> drawn AROUND the text's white box, never under it**, because the copy engine's key is fixed
> at index 0 — black — so a keyed copy cannot put black ink on a coloured swatch:
>
> | | unselected | selected |
> |---|---|---|
> | a menu title or item | its box on `C.White` / `C.Panel` | a `C.Sel` swatch round the box |
> | a list row | on `C.White` | a `C.Sel` row round the box |
> | an icon label | a ring of `C.Desk` (i.e. none) | a one-pixel `C.Black` ring, `StrW` wide + 2 |
>
> **The tab** (`tbox.asm` `TWin`; x from the tab's left edge, `TW` the title's width in the
> regular face):
>
> | columns | |
> |---|---|
> | 7–18 | the close box, as before |
> | 19–38 | solid `C.Tab` (`TabS` = 20) |
> | 39–54 | a fade to white: eight 2-column steps of `C.TabG` (`lerp(tab, white, (i+1)/9)`) |
> | 55 … TW + 62 | white, the title at 59 (`TabFA + TabF + TabP`), four columns of paper either side |
> | TW + 63 … TW + 78 | the same fade reversed |
> | TW + 79 … TW + 98 | solid `C.Tab` |
> | TW + 99 | the outline |
>
> So the tab is `TW + TabXW` wide, `TabXW` = 100, and `desk.asm`'s `TabWide` is the same sum
> (§3.7). An inactive tab uses the grey ramp (`C.GreyG`) for the fades. ⭐ **There is no zoom
> box**, and ⭐ **the close box closes**: `PressBody` asks `CloseHit` before `TabHit`, and a
> press inside `FM.X + 7`, `FM.Y − 15`, 12 × 12 (the drag offset applied) is `ActShut`, which
> prints `DESK-SHUT`.
>
> ⭐ **Selecting an icon is four copies, not a redraw** — the icon cache. Every icon's art is
> kept in the margin **twice**, unselected and selected, and every label once:
>
> | what | where (VRAM) | filled |
> |---|---|---|
> | art, slot k = 2 × icon + selected | columns 640 + 32·(k mod 12), rows 371 + 32·(k div 12); 32 × 32 | unselected: captured off the screen by the first paint (`IcPaint`). ⭐ Selected: drawn **straight into its slot** by `IcFill`, one icon per pass of the event loop while nothing is held, pulled down or dragged |
> | label, on its white box | columns 640 + 64·(i mod 6), rows 435 + 17·(i div 6); `StrW` × 17 | captured by the first paint, when it is 64 or narrower, with its width in `icw` |
>
> ⭐ `IcFill` copies the unselected art's slot over the selected one and then asks the
> toolbox for the dark variant **keyed, at raw VRAM coordinates** (`Icon`'s `SEL` bit 1,
> `tbox.asm` `TIcon`): the two variants have the same transparent pixels, so what is left is
> exactly the dark art on the desktop's blue — what a capture off the screen would have held,
> without drawing it there first. A click then repaints only the old and the new selection
> (`PBIcon`): the art out of its slot, a `Rect` for the ring, the label out of its slot.
> Closing a pull-down (`IcDrop`) repaints only the icons its rectangle met. ⚠ **An icon the
> file manager's window overlaps is drawn the old way and not kept** (`IcOver`), because
> what is under the art's transparent pixels there is window.
>
> ⚠ **The cache lives in rows 371–472, which are strike slots 1 and 2** (`proportional-font.md`
> §4.2): `desk` asks the toolbox for **one** slot (`SkLim 1`, toolbox call 15) and gives all
> three back before it forks a program and when it quits, and `DrawIcons` forgets the cache
> whenever the desktop is repainted after one.
>
> Measured on the same scripted session (a click on the `arm6309` icon, then on `Paint`, the
> click's `ps2.txt` time to its `DESK-ICON` on the serial line): **1.807 s → 53 ms** and
> **~1.8 s → 67 ms**, and every sampled frame is pixel for pixel the one the uncached desktop
> drew.
>
> ---

## §3.2, §3.4.1, §5 item 8 — the highlight, and Pinball's art (2026-09-30)

Replaced by `R.Sel` lighting and the generic application icon (§3.8, §3.4.1). The old text:

> A pull-down is a `tbox` bevel; an item is highlighted by repainting its rectangle in
> `C.Sel` and unhighlighted by repainting it in `C.Panel`, and its label is `R.White`
> either way — black on its own white box, with the swatch showing round it (§3.8).
>
> ⭐ **Pinball is `pcs`** (`software/pcs/docs/pcs.md`), Bill Budge's Pinball
> Construction Set, and its art (`mkshow.py`'s `icon_pcs`, number 20) is a small table
> with the editor's hammer across it. `A.Run` forks it
>
>    ⛔ **It is set wherever the desktop draws text**, and since 2026-09-30 that is every
>    string, all of it `R.White` (§3.8): the list's rows, the menus, the icon labels, the
>    tab's title and the two bars. A highlight goes *round* the text's white box.

## §3.2 — the menu highlight (2026-09-30)

Since 2026-09-30 every string on the desktop is `R.White` (§3.8); the label no longer changes ramp. The old text:

> A pull-down is a `tbox` bevel; an item is highlighted by repainting its rectangle in
> `C.Sel` and its label in the `sel` ramp, and unhighlighted by repainting it in `C.Panel`.

## §3.2 — greyed items (2026-09-30)

The desktop keeps one strike since 2026-09-30, so a disabled item is no longer drawn in `R.Dim`. The old text:

> ⭐ **A greyed item is refused the highlight as well as the action**, so hovering it says so
> too

## §3.7 — the tab's width (2026-09-30)

The tab was redesigned on 2026-09-30 (§3.8): regular face, and 100 columns of chrome instead of 52. The old text:

> ⛔ **`tbox.asm`'s `TWin` makes the tab only `TextW(title, bold) + 52` wide**, so the window

## §5 item 8 — where `F.Opaq` is set (2026-09-30)

Replaced 2026-09-30 by one strike for all desktop text (§3.8). The old text:

>    ⛔ **It is set where the background is uniform, known, AND is that ramp's paper** —
>    two call sites, the list's rows (`R.White` on `C.White`, `R.Sel` on `C.Sel`) and a
>    pull-down's items (`R.Panel`/`R.Dim` on `C.Panel`, `R.Sel` on `C.Sel`). The pixels
>    there are unchanged, because level 0 of the glyph now writes the byte the `Rect`
>    underneath had already written.

## §5 item 8 — the transparent call sites (2026-09-30)

All four became opaque on 2026-09-30 (§3.8). The old text:

>    ⚠ **Four call sites are deliberately left transparent, and three of them for one
>    pixel.** The font is **17 rows** and `tbox` paints the whole line box, so an opaque
>    line needs 17 rows of its own to land in:
>
>    | | why not |
>    |---|---|
>    | the desktop icons' labels | they sit on the **wallpaper**, and a selected one is drawn in the selection ramp over it. This is the case the flag would be visible in |
>    | the manager's column header | `FM.HH` is 17, so a box at `+1` runs to row 17 of a bevel whose rows are 0–16: it would take the bevel's own bottom shadow and bleed a row into the list |
>    | its status strip | `FM.SH` is 17. The same pixel |
>    | the menu bar's titles | `GEO.TITY` is 2, so the box ends on row 18 — which is `GEO.RULEY`, the `C.Frame` rule under the bar |
>
>    Together they are four calls against the list's twelve, so the cost of refusing them is
>    small; giving the header and the strip one more row each would recover it, and that is
>    a geometry change the benches read, not a flag.
>

## §5 item 8, step 3 — flatten the tab (2026-09-30)

Done, differently, on 2026-09-30: the title is on white, not on a flat band of the tab's colour (§3.8). The old text:

>    3. ⭐ **Flatten the window tab** — gradient for two or three rows at each edge, a flat
>       band behind the text. `RPaper`'s `255` becomes a palette index, `F.Opaq` starts
>       working on the most-drawn text in the GUI, and the only case that wanted a colour
>       key for text goes away — and with it the palette renumber above.
>       [`proportional-font.md`](../../toolbox/docs/proportional-font.md) §4.4.

## §5 item 6 — the desktop icons (2026-09-29)

The Tracker icon opened the file manager. Since 2026-09-29 it forks the
ProTracker editor `tracker`, with art of its own. The old text:

> ramp), a click on the selection acts. The disk and Tracker icons open the file manager
> on `/SD0`; `Paint` forks what the menu item forks; `Zelda`, `home` and `Trash` select
> and do nothing, because there is nothing for them to do yet.
