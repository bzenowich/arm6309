#!/bin/sh
# run-astro.sh - pcs from the desktop, Astro Blast recoloured and played: a
# contact sheet, or a video.
#
#   SHEET=1 sh software/pcs/video/run-astro.sh   record, and a contact sheet
#                                                  -> build/astro/sheet.png    ~5 min
#   sh software/pcs/video/run-astro.sh           the H.264 file OF THAT SAME RUN
#                                                  -> video/pcs-astro.mp4
#
# `desk`, and bench/scripts/pcsastro.ps2 (mkpcsastro.py writes it) driving it:
# the Pinball icon opened, Astro Blast LOADed off the card through DISK, both
# flippers painted light blue, a round bumper out of the bin painted yellow,
# KICK raised one level on the WORLD panel, about twenty seconds of PLAY, and
# `q` back to the desktop.
#
# ⭐ SHEET FIRST, as run-video.sh: `SHEET=1` keeps the recording, and the video
# is encoded from exactly the run the sheet was made from.  FRESH=1 records again.
_here=$(cd "$(dirname "$0")" && pwd)
set -e
H=$(cd "$_here/.." && pwd)
R=$(cd "$H/../.." && pwd)
V="$R/software/tools/video"
OUT=${OUT:-$H/build/astro}
MP4=${MP4:-$_here/pcs-astro.mp4}
# ⚠ THE CARD'S OWN startup RUNS `desk` since 2026-09-26 (mksyscard.sh), so the
# desktop the script drives is that one, up before the shell: the scene is cut
# from its DESK-READY to its DESK-BYE, and the run stops there.  Nothing typed
# is needed - record.sh only insists on a line.
CLIP="--scene DESK-READY --end DESK-BYE"
python3 "$H/bench/scripts/mkpcsastro.py" > "$H/bench/scripts/pcsastro.ps2"
if [ -n "$SHEET" ] || [ -n "$FRESH" ] || [ ! -f "$OUT/frames.bin" ] || [ ! -f "$OUT/sheet.png" ]; then
  LINES='echo DONE-arm6309\r' SECS=260 STOP=DESK-BYE \
    PS2FILE="$H/bench/scripts/pcsastro.ps2" PS2_GATE=DESK-READY \
    sh "$V/record.sh" "$OUT"
else
  echo "      encoding the run build/astro/sheet.png was made from (FRESH=1 records again)"
fi
if [ -n "$SHEET" ]; then
  eval python3 "\"$V/clip.py\"" "\"$OUT\"" "\"$MP4\"" $CLIP --keep --tiles 30 --sheet "\"$OUT/sheet.png\""
  echo "      review it; then: sh software/pcs/video/run-astro.sh"
else
  eval python3 "\"$V/clip.py\"" "\"$OUT\"" "\"$MP4\"" $CLIP ${KEEP:+--keep}
fi
