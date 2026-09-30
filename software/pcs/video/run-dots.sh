#!/bin/sh
# run-dots.sh - the vertex dots at the editor, on the demo table: a
# contact sheet, or a video.
#
#   SHEET=1 sh software/pcs/video/run-dots.sh   record, and a contact sheet
#                                                  -> build/dots/sheet.png    ~2 min
#   sh software/pcs/video/run-dots.sh           the H.264 file OF THAT SAME RUN
#                                                  -> video/pcs-dots.mp4
#
# `pcs 23` - the editor on the demo table - driven by bench/scripts/pcsdots.ps2:
# the pointer, and every polygon's vertices come up as dots (pcs.md §8,
# EDIT.s's POINTSON); a vertex dragged, one pasted with the hammer and cut
# away with the scissors, each aimed at a dot; and the hand, which has none.
#
# ⚠ A CARD OF ITS OWN (CARD_DEMOS), because the general card boots to the
# desktop and a typed line never reaches a shell (record.sh's header).
#
# ⭐ SHEET FIRST, as run-video.sh: `SHEET=1` keeps the recording, and the video
# is encoded from exactly the run the sheet was made from.  FRESH=1 records again.
_here=$(cd "$(dirname "$0")" && pwd)
set -e
H=$(cd "$_here/.." && pwd)
R=$(cd "$H/../.." && pwd)
V="$R/software/tools/video"
OUT=${OUT:-$H/build/dots}
MP4=${MP4:-$_here/pcs-dots.mp4}
CLIP="--scene \"pcs 23 9000\""
if [ -n "$SHEET" ] || [ -n "$FRESH" ] || [ ! -f "$OUT/frames.bin" ] || [ ! -f "$OUT/sheet.png" ]; then
  CARD_DEMOS='pcs pcsed pcsui pcsfl pcsmg' LINES='chx /sd0/cmds\riniz w5\rpcs 23 9000 >/w5\recho DONE-arm6309\r' SECS=90 \
    PS2FILE="$H/bench/scripts/pcsdots.ps2" PS2_GATE=PCS-EDIT \
    sh "$V/record.sh" "$OUT"
else
  echo "      encoding the run build/dots/sheet.png was made from (FRESH=1 records again)"
fi
if [ -n "$SHEET" ]; then
  eval python3 "\"$V/clip.py\"" "\"$OUT\"" "\"$MP4\"" $CLIP --keep --tiles 24 --sheet "\"$OUT/sheet.png\""
  echo "      review it; then: sh software/pcs/video/run-dots.sh"
else
  eval python3 "\"$V/clip.py\"" "\"$OUT\"" "\"$MP4\"" $CLIP ${KEEP:+--keep}
fi
