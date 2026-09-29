#!/bin/sh
# run-video.sh - the Haiku tracker on Guitar-Slinger.mod: a contact sheet, or a video.
#
#   make -C software/tracker sheet    record the run, and a contact sheet of it
#                                     -> build/video/tracker/sheet.png
#   make -C software/tracker video    the H.264 file OF THAT SAME RUN -> video/tracker.mp4
#
# `tracker /w5 30 /dd/data/Guitar-Slinger.mod` - the window, its panels and
# the pattern grid (software/tracker/docs/features.md 4, Tier 2), for 30 s;
# bench/scripts/trksheet.ps2 steps the sample, types a scale, a chord and an
# effect into channel 4 in edit mode, then plays 8 s from row 0 (the grid
# following the song, the typed notes sounding) and stops.
# AUDIO=1: the card's output is recorded too, and the video carries it.
#
# ⭐ SHEET FIRST, ALWAYS (software/paint/video/run-video.sh): `sheet` keeps
# the recording and `video` encodes that same run.  FRESH=1 records again.
# ⚠ ITS OWN ROMDIR, build/rom: software/nitros9/build/rom is the machine
# bench's, and a recording that rebuilt it mid-run would change the card
# under a simulation that is reading it.
_here=$(cd "$(dirname "$0")" && pwd)
set -e
H=$(cd "$_here/.." && pwd)
R=$(cd "$H/../.." && pwd)
V="$R/software/tools/video"
OUT=${OUT:-$H/build/video/tracker}
MP4=${MP4:-$_here/tracker.mp4}
CLIP="--scene \"tracker\""
if [ -n "$SHEET" ] || [ -n "$FRESH" ] || [ ! -f "$OUT/frames.bin" ] || [ ! -f "$OUT/sheet.png" ]; then
  AUDIO=1 ROMDIR=${ROMDIR:-$H/build/rom} CARD_DATA="$H/reference/Guitar-Slinger.mod" CARD_DEMOS=tracker \
  PS2FILE="$H/bench/scripts/trksheet.ps2" PS2_GATE=TRACKER-READY \
  LINES="iniz w5\\rtracker /w5 30 /dd/data/Guitar-Slinger.mod\\recho DONE-arm6309\\r" SECS=${SECS:-70} \
    sh "$V/record.sh" "$OUT"
else
  echo "      encoding the run build/video/tracker/sheet.png was made from (FRESH=1 records again)"
fi
if [ -n "$SHEET" ]; then
  eval python3 "\"$V/clip.py\"" "\"$OUT\"" "\"$MP4\"" $CLIP --keep --tiles 12 --sheet "\"$OUT/sheet.png\""
  echo "      review it; then: make -C software/tracker video"
else
  eval python3 "\"$V/clip.py\"" "\"$OUT\"" "\"$MP4\"" $CLIP ${KEEP:+--keep}
fi
