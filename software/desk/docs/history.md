# Desk — history

Superseded text from `boot-and-desktop.md`, keyed by section, with the date and
what replaced it (`CLAUDE.md`, "Documentation structure").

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
