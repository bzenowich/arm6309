# Toolbox — history

Superseded text from `proportional-font.md`, keyed by section, with the date and
what replaced it (`CLAUDE.md`, "Documentation structure").

## §4.4 — the ramp problem (2026-09-30)

The tab was flattened behind its title on 2026-09-21 as proposed here. On
2026-09-30 the desktop went further — every string is `R.White` on its own white
paper, the title on white between two fades (`boot-and-desktop.md` §3.8) — so the
five-case table and the flat-band proposal are history. The old text:

> ### 4.4 ⭐ The ramp problem, and how the window title dissolved it
>
> The strike bakes one ramp, so text over a background that is not that ramp's
> paper is wrong. There are exactly five places this bites (`boot-and-desktop.md`
> §5 item 8 enumerates them):
>
> | | today | with a strike |
> |---|---|---|
> | list rows, pull-down items | ⭐ already opaque, flat paper | ⭐ **strike, opaque copy, pixel-identical** |
> | the manager's column header, its status strip | transparent **for one pixel** — `FM.HH`/`FM.SH` are 17 and the box needs 18 | ⭐ **give them one more row** — the document already says so — then strike |
> | the menu bar's titles | transparent for one pixel — `GEO.TITY` is 2, so the box ends on `GEO.RULEY` | ⭐ same fix, then strike |
> | ⭐ **the window tab** | ⛔ `RPaper` is **255**: the tab's paper is a step of a gradient, so `F.Opaq` is refused. `boot-and-desktop.md` calls this *"the most-drawn text in the GUI, and exactly what a key would rescue"* | ⭐⭐ **see below — it is not a key that rescues it** |
> | desktop icon labels | transparent over the **wallpaper** | ⛔ genuinely non-flat. §4.5 |
>
> ⭐⭐ **THE TAB: the user's answer, 2026-09-21 — "2–3 lines of gradient above the
> text, then a flat band, then 2–3 lines below".** `TGrad` (`tbox.asm`) walks the
> tab's rows and steps `TB.C` through `C.TabG`'s eight entries by a Bresenham
> accumulator, so the gradient is **a function of row**. Confining it to a few rows
> at each edge and flattening the middle:
>
> - gives `R.Tab` **a flat paper that is a palette entry**, so `RPaper`'s `255`
>   becomes a real index and **`F.Opaq` starts working there with no other change**
>   — a win on the software path *today*, before any strike exists;
> - makes the tab strike-able like every other ramp;
> - ⭐ **and removes the last reason to want a colour key for text at all** — which
>   removes the palette renumber (`tbox`'s `KEY` is 15, the card's key is 0) that
>   `boot-and-desktop.md` §5 item 8 names as the first obstacle anyone hits.
>
> ⚠ It is a change to `desk`'s tab geometry and `TGrad`'s call, and the benches read
> the tab pixel by pixel (`run-v3desk.sh`, `checkdesk.py`), so it moves claims. That
> is the cost, and it is small.
>
> ⚠ **Two footnotes.** A baked strike would work over a *full* gradient too — the
> glyph sits at a fixed Y within the tab, so each glyph row lands on a known
> gradient step and bakes exactly — but it would need a tab-specific strike whose
> rows each use a different ramp, which is a second font build rather than a
> selected ramp. The flat band is much cheaper. And even after the change, the
> gradient rows above and below the text are unaffected: the text box is 17 rows
> and the tab is taller.

## §4.5 — the icon labels (2026-09-30)

Resolved by a fourth option this section did not list: the label carries its own
white paper, so it is opaque out of the one strike. The old text:

> ### 4.5 ⛔ The one case that stays
>
> **Desktop icon labels sit on the wallpaper**, which is a picture. There is no
> correct antialiased answer: a baked fringe shows its paper, and the key is
> binary. The honest options, in order:
>
> 1. ⭐ **Leave it on the software path.** It is one call site and a desktop holds a
>    dozen labels, not four hundred. This is what the Mac did too — it had no
>    antialiasing at all.
> 2. **A keyed strike** whose level 0 is index 0, baked against the wallpaper's
>    dominant colour, accepting a one-pixel halo. ⚠ Costs the palette renumber.
> 3. **A 1-bit strike** for this site — level ≥ 2 is ink, below is transparent.
>    Correct under the key, and visibly worse than the antialiased text beside it.
>
> ⛔ **Do not solve this one first.** It is the smallest case and the only expensive
> one.

## §0 and §10 item 4 — the tab (2026-09-30)

Both described the flat-band tab as the answer; replaced by §4.4's present design. The old text:

> ⭐ And **the window-title problem dissolved in the asking** — see §4.4. The user's
> suggestion (gradient only above and below the text, a flat band behind it) turns
> the one ramp with no flat paper into one with a flat paper, which removes the
> only case that needed the colour key, which removes the palette renumber that
> `boot-and-desktop.md` §5 item 8 names as the blocker. **The strike path needs no
> new silicon and no palette change.**
>
> 4. **The tab, flattened** (§4.4) — `RPaper`'s `255` becomes an index, `F.Opaq`
>    starts working on the most-drawn text in the GUI, and the benches that read
>    the tab pixel by pixel move. ⭐ **This is measurable today and needs nothing
>    else in this document.**

## §4.4 — the desktop's one slot (2026-09-30)

The same day the desktop took a second strike, `R.Sel`, for what is lit (`boot-and-desktop.md` §3.8). The old text:

> own paper**: all of `desk`'s text is `R.White` — black on white — out of ONE
> strike, and wherever the background is not white the text's white box sits on it
> and any highlight is drawn *round* the box (`boot-and-desktop.md` §3.8). The
> …
> box. So the only ramp the desktop warms is `R.White`, and it asks for one slot:
> **`SkLim N`** (toolbox call 15) caps the strike at N slots (0 = all `SK.Slots`)
> and forgets the rest, and `desk` keeps its icon cache in the rows slots 1 and 2
> would use (`boot-and-desktop.md` §3.8). It gives all three back before it forks a
> program, because the tracker warms several ramps.
