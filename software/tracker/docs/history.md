# Tracker — history

Superseded text from `features.md`, keyed by section, with the date and what
replaced it (`CLAUDE.md`, "Documentation structure").

## §4 Tier 1 — scheduling (2026-09-28)

Replaced by AudDrv's tick-record ring. `modplay` computed each tick in the
process itself, acknowledged the card's timer and paced itself with `F$Sleep`,
so a tick was written when the scheduler next ran the process rather than when
the card's timer fired. The old text:

> * FIRQ-driven 50 Hz/BPM timer replayer implementing all Protracker effects (`0`–`F`, `E0`–`EF`).
> * **Balanced Scheduling & Sleep Yielding**: Set NitrOS-9 priority to 135 (`F$SPrior`) and yield CPU on the sleep queue (`F$Sleep 2`) between audio ticks so playback is glitch-free while desktop clicking, window drags, and virtual consoles remain fully responsive.
> * Optimized terminal output: Refresh status display only on row boundary (`tick == 0`) or user action to eliminate serial/SCF latency.

The same day the replayer itself was found to differ from `refplayer` on both
Guitar-Slinger.mod and Physical-Presence.mod. What was wrong:

- `ProcessRow` lost X across a channel, so channel 1's note was started on
  channel 3 as well (`ADMACON $89` for `00_notes.mod`, which the Tier 1 bench
  asserted as correct until then; refplayer writes `$81`).
- Finetune was ignored, E5x was applied after the period lookup, and tick-0
  effects wrote the card rather than only the channel's state.
- Vibrato and tremolo used the wrong depth scaling and table index; the ramp and
  square waveforms and glissando were missing; E6x, E9x on a row with no note,
  EDx and EEx did not follow `mod_replay.c`.
- The loader refused order entries above 63 and did not clamp a loop that runs
  past the sample's end.
- The banner read the title and song length through a Y that `I$Write` had
  overwritten with its byte count.

## §4 Tier 2 — the grid's copies (2026-09-29)

Replaced by the one-line cell bands and `SS.CopyR` runs. With 39 rectangles to
a row and every rectangle taking `SS.CopyN`'s general path, a full redraw took
267 ms, 557 µs per rectangle. The old text:

> * ⭐ **The grid is copied, not typed.** Every cell is a copy out of a glyph strip composed once into the off-screen margin (`MkBands`: 4 bands, one per row paper, white, beat, playhead and no-row, at margin rows 64–131), batched 32 rectangles to one `SS.CopyN`. `mkmod.py` writes the strip's table (`trkglyph.inc`) from the ROM toolbox's own font through `mktbox.py`, so the offsets are the font's and not hand counted.

## §4 Tier 2 — milestone 2 begins (2026-09-29)

Replaced when playback following the committed tag was built. The Tier 2
paragraph said:

> `+`/`-` step the position, ↓/↑ the playhead a row, `[`/`]` the sample, `F`
> toggles the filter and `Q` quits. Milestones 2 (playback following the
> committed tag) and 3 (editing) come after the view is approved.

and the scroll's ⚠ ended "At faster speeds milestone 2 has to follow the
committed tag and **skip rows**." The grid row was "static until milestone
2", and playback through `AudDrv` was planned rather than built.
