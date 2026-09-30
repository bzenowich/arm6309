#!/bin/sh
# ⭐ THE DESKTOP, DRIVEN BY A MOUSE - arm6309 software/desk/docs/boot-and-desktop.md §3,
# milestones 1 and 2.
#
#   sh software/desk/bench/run-v3desk.sh        ~3 min.  OUT=dir, NOBUILD=1, NORUN=1, RUNS=trk
#
# ⛔ WHAT LOOKED LIKE A DESKTOP UNTIL NOW WAS A RECORDING.  `v3desk`,
# `v3menu` and `v3paint` are scripted streams of CoArm escapes that
# software/paint/tools/v3show.py writes and `copy /sd0/data/v3desk /w3`
# plays; they are a faithful picture and nothing in them is clickable.  This
# bench runs the PROGRAM (nitros9 level2/arm6309/cmds/desk.asm) off the SD
# card and clicks at it with PS2_SCRIPT (software/emu/ps2script.h) -
# timed, semantic mouse events fed to machine.c's line-level PS/2 devices
# rather than past them.
#
# What it has to establish, and every one of them off PIXELS rather than off
# a progress code the program printed about itself:
#
#   1  the menu bar is drawn WHERE IT SHOULD BE - its own grey across rows
#      0..17, one row of frame under it, the desktop below that, and type in
#      it.  Read out of the recorded frames, at coordinates parsed out of
#      desk.asm's own GEO equates
#   2  ⭐ A CLICK PULLS THE MENU DOWN AND THE PIXELS CHANGE: the pull-down's
#      rectangle differs from what was under it, and it was not a pull-down
#      one frame before the click
#   3  ⭐ MOVING OVER ITEMS MOVES THE HIGHLIGHT, and onto the item the
#      pointer is over - asserted for TWO different items, by sampling the
#      swatch inside each item's rectangle
#   4  clicking off the menu dismisses it and ⭐ RESTORES WHAT WAS
#      UNDERNEATH - the rectangle's CRC is the one it had before the menu
#      was ever opened, and desktop icons are deliberately under it
#   5  ⭐ A MENU ITEM FORKS ITS PROGRAM: Paint runs, and the claim is PAINT'S
#      OWN PICTURE on the card's output, not that a click happened
#   6  ⭐ `stardew` is there and LIVE since 2026-09-21; clicking it forks it.
#      ⛔ The card carries the MODULE and not its 491,520-byte world, so the
#      scene reports its own missing data and exits in about two seconds -
#      a child short enough to click through, and the console line is the
#      claim that the fork really happened
#   7  the KEYBOARD leg: `q` on the window's own keyboard ends the program,
#      read non-blocking so the loop never stalls on it
#   8  ⛔ THE NEGATIVE CONTROL: the same everything, and a script that walks
#      the bar and never clicks.  The menu must stay shut and the pull-down's
#      rectangle must hold exactly ONE picture for the whole run.  A desktop
#      that drew a menu on a timer would pass every claim above
#
# ⚠ THE POINTER IS IN THE PICTURE.  video3 composites the arrow as a
# hardware sprite, so every claim here is made about pixels the sprite is not
# on, and the two frames the restore test compares are both taken with the
# mouse parked away from the pull-down.  scripts/deskidle.ps2's header says
# why the control walks at y = 1 and not y = 8.
#
# ⛔ The exit code is the answer.
_here=$(cd "$(dirname "$0")" && pwd)   # before any cd: $0 may be relative
set -e
cd "$(dirname "$0")/../../.."
ROOT=$(pwd)
OUT=${OUT:-$(cd "$_here/.." && pwd)/build/v3desk}
S="$ROOT/software/desk/bench/scripts"
DESKASM=${DESKASM:-}
# ⚠ 175, NOT 145, SINCE 2026-09-22: desk.ps2's absolute times moved out to
# clear a 46-second launch round-trip that its own measurements now record.
SECONDS_OF_MACHINE=${SECONDS_OF_MACHINE:-175}
IDLE_SECONDS=${IDLE_SECONDS:-50}
# ⛔ 60,000 AND NOT 5,000, SINCE 2026-09-22 - a bound this run cannot reach,
# for the same reason KEYTICKS below is one and for the reason run-v3move.sh
# learnt the hard way.  `desk` counts LOOP PASSES, not seconds, and the
# PS2_SCRIPT is gated on DESK-READY: five more desktop icons push that gate
# later, so a fixed pass count that used to outlast the script stopped doing
# so - and desk printed DESK-LIM in the middle of it, with twelve of the
# script's twenty-nine events never delivered.  ⚠ The bench then failed
# THIRTEEN claims about things that simply had not happened yet, which reads
# exactly like a broken desktop.  Quit is what ends this run.
TICKS=${TICKS:-60000}                   # desk's iteration bound; Quit is what normally ends it
IDLETICKS=${IDLETICKS:-1200}            # the control's: it exits on the bound
KEY_SECONDS=${KEY_SECONDS:-40}
# ⛔ A BOUND THE RUN CANNOT REACH, on purpose: the keyboard run's DESK-BYE
# has to be the keystroke.  desk polls at a few hundred iterations a second,
# so 60,000 is minutes of machine time inside a forty-second run.
KEYTICKS=${KEYTICKS:-60000}
# ⭐ THE PINBALL ICON: select, open, PLAY, `q` twice to pcs, `q` to the desktop.  The
# same unreachable bound, so DESK-BYE is the second key.
# ⚠ The script is timed from DESK-READY, which is ~28 s into the run, so
# its last key at 130 is ~158 s of machine.
PIN_SECONDS=${PIN_SECONDS:-200}
# ⭐ THE TRACKER ICON (2026-09-29): select, open, File > Open..., Enter in
# its Load dialog (2026-09-30), play 10 s, stop, `q`, `q`.
TRK_SECONDS=${TRK_SECONDS:-170}
# ⭐ AND FROM THE APPLICATIONS MENU (2026-09-29), over an open file manager.
TRKM_SECONDS=${TRKM_SECONDS:-245}
NITROS9DIR=${NITROS9DIR:-$(cd "$ROOT/../nitros9" 2>/dev/null && pwd)}
[ -n "$DESKASM" ] || DESKASM="$NITROS9DIR/level2/arm6309/cmds/desk.asm"
TOOLS=${TOOLS:-$ROOT/.tools/bin}
PATH="$TOOLS:$PATH"; export PATH
mkdir -p "$OUT"

[ -f "$DESKASM" ] || { echo "FAIL  no $DESKASM (../nitros9 on its arm6309 branch?)"; exit 1; }

if [ -z "$NOBUILD" ]; then
  printf 'chx /dd/cmds\r' > "$OUT/bench_startup"
  STARTUP="$OUT/bench_startup" sh software/nitros9/mkrom.sh "$OUT" > "$OUT/mkrom-v3desk.log" 2>&1 || {
    tail -20 "$OUT/mkrom-v3desk.log"; echo "FAIL  the ROM did not build"; exit 1; }
fi
ROM="$OUT/arm6309_rom.bin"
[ -f "$ROM" ] || { echo "FAIL  no ROM in $OUT"; exit 1; }

# ⭐ THE CARD: the shell, the app the menu launches, and the two games the
# menu offers.  They are on the card and NOT in the ROM disk, which is what
# `desk`'s launcher has to reach through the execution directory.
# ⭐ stardew IS ON THE CARD AND ITS WORLD IS NOT, which is deliberate.  The
# farm's 491,520-byte stardew.pic would double this image and the scene owns
# the screen for twenty seconds, and neither is what this bench is about - but
# the MODULE has to be here, because the menu item is `A.Run` since 2026-09-21
# and a click on it has to fork something.  ⛔ With the module and without the
# world the scene reports its own missing data and exits in about two seconds,
# which is a child short enough to click through and a claim worth having.
# ⛔ THE BUILD'S OWN SYSTEM CARD, not a data card of our own.  Since
# 2026-09-22 the ROM carries no filesystem, so a card that is not BOOTABLE is
# a machine that does not start - and mkrom.sh already writes system.img with
# NitrOS-9, the whole command set and every demo on it.
[ -f "$OUT/system.img" ] || { echo "FAIL  no $OUT/system.img - mkrom.sh should have built it"; exit 1; }
cp "$OUT/system.img" "$OUT/sd.img" || { echo "FAIL  cannot copy the system card"; exit 1; }

cc -O2 -Wall -I"$ROOT/hardware/audio/refplayer" -o "$OUT/emu" software/emu/machine.c \
   hardware/cpu/sim/cpu6809.c hardware/cpu/sim/hd6309.c "$ROOT/hardware/audio/refplayer/card.c"

# ⚠ CR, not LF.  ⛔ And `chx /sd0/cmds` comes last: after it the only things
# the shell can fork are the card's commands and shell+'s built-ins, which is
# exactly the arrangement the launcher has to work in.
STOP=$(printf '\nDONE-arm6309')
run() {   # run <dir> <ps2 script> <desk ticks> <seconds of machine>
  D="$OUT/$1"; rm -rf "$D"; mkdir -p "$D"
  printf 'iniz w3\rchd /sd0\rchx /sd0/cmds\rdesk /w3 %s\recho DONE-arm6309\r' "$3" > "$D/typed.txt"
  (cd "$D" && SERIAL_IN=typed.txt SERIAL_GATE="02}" SERIAL_TYPE=60 SERIAL_THINK=700 \
     SERIAL_STOP="$STOP" WILD=1 VIDEO3=1 SDIMG="$OUT/sd.img" \
     PS2_SCRIPT="$S/$2" PS2_SCRIPT_GATE="DESK-READY" \
     "$OUT/emu" "$ROM" . "$4" > /dev/null 2> emu.log) || true
  tr -d '\000' < "$D/serial.out" | tr -d '\r' > "$D/console.txt"
  sed 's/\x1b\[[0-9;]*m//g' "$D/emu.log" > "$D/emu.txt"
  python3 software/desk/bench/checkdesk.py "$DESKASM" "$D" > "$D/desk.txt" 2> "$D/desk.err" \
    || { cat "$D/desk.err"; echo "frames=0" > "$D/desk.txt"; }
  [ -n "$KEEPFRAMES" ] || rm -f "$D/frames.bin"
}

# RUNS='trk pin' re-does those legs and reads the others' last files
want() { [ -z "$RUNS" ] || case " $RUNS " in *" $1 "*) ;; *) return 1 ;; esac; }
if [ -z "$NORUN" ]; then
  want click && run click desk.ps2     "$TICKS"     "$SECONDS_OF_MACHINE"
  want idle  && run idle  deskidle.ps2 "$IDLETICKS" "$IDLE_SECONDS"
  want key   && run key   deskkey.ps2  "$KEYTICKS"  "$KEY_SECONDS"
  want pin   && run pin   deskpcs.ps2  "$KEYTICKS"  "$PIN_SECONDS"
  want trk   && run trk   desktrk.ps2  "$KEYTICKS"  "$TRK_SECONDS"
  want trkm  && run trkm  desktrkm.ps2 "$KEYTICKS"  "$TRKM_SECONDS"
fi
# ⚠ NORUN=1 re-reads the claims from the last run's files.  For working on
# the claims, never for reporting a pass.
[ -f "$OUT/click/desk.txt" ] || { echo "FAIL  no run to read (drop NORUN)"; exit 1; }

fail=0; n=0
claim() { n=$((n+1)); what=$1; shift
  if "$@" >/dev/null 2>&1; then echo "ok    $what"; else echo "FAIL  $what"; fail=$((fail+1)); fi; }
# ⛔ NEVER THROUGH `sh -c`: a shell function is invisible to it and
# `! <not found>` is TRUE (CLAUDE.md).  Every helper here is called directly.
get()  { tr ' ' '\n' < "$OUT/$1/desk.txt" | sed -n "s/^$2=\(.*\)$/\1/p" | head -1; }
field() { awk -v k="$2" -v f="$3=" '$1 == k { for (i = 1; i <= NF; i++)
            if (index($i, f) == 1) { sub(/^[^=]*=/, "", $i); print $i } }' "$OUT/$1/desk.txt"; }
has()  { grep -q -- "$2" "$OUT/$1/console.txt"; }
nohas() { grep -q -- "$2" "$OUT/$1/console.txt" && return 1; return 0; }
nolog() { grep -q -- "$2" "$OUT/$1/emu.txt" && return 1; return 0; }
# ⚠ seconds are not integers, so `test -gt` cannot compare them - and an
# EMPTY value has to fail rather than compare as zero
gt()   { awk -v a="$1" -v b="$2" 'BEGIN { exit !(a != "" && b != "" && a + 0 > b + 0) }'; }
# ⭐ EVERY rest whose pointer stopped at X,Y, and what was highlighted at each
# one, reduced to the distinct answers.  The script visits some of them twice,
# and one answer that disagrees with the other has to show up here rather than
# be hidden by taking the last.  "none" means the pointer never rested there,
# which fails every claim below rather than passing an empty one.
hiat() { awk -v xx="x=$2" -v yy="y=$3" '$1 ~ /^H[0-9]+$/ && $3 == xx && $4 == yy {
           h = $5; sub(/^hi=/, "", h); print h; found = 1 }
         END { if (!found) print "none" }' "$OUT/$1/desk.txt" \
         | sort -u | tr '\n' '/' | sed 's|/$||'; }

# the pull-down rectangle's CRC at the rest whose pointer stopped at X,Y
hcrc() { awk -v xx="x=$2" -v yy="y=$3" '$1 ~ /^H[0-9]+$/ && $3 == xx && $4 == yy {
           c = $6; sub(/^crc=/, "", c); print c; exit }' "$OUT/$1/desk.txt"; }
sameh() { a=$(hcrc "$1" 590 60); b=$(hcrc "$1" 610 60)
  [ -n "$a" ] && [ "$a" != na ] && [ "$a" = "$b" ]; }

echo
sed -n '1,/^clicks=/p' "$OUT/click/desk.txt" | sed 's/^/      /'
grep -E '^(C|H|restore|paintafter|mg)' "$OUT/click/desk.txt" | sed 's/^/      /'
echo "      idle: $(grep '^frames=' "$OUT/idle/desk.txt")"
echo "      key:  $(grep '^frames=' "$OUT/key/desk.txt")"
echo "      pin:  $(grep '^away=' "$OUT/pin/desk.txt")"
echo "      trk:  $(grep '^away=' "$OUT/trk/desk.txt")  $(tr '\n' ' ' < "$OUT/trk/console.txt" | grep -o 'TRACKER-PLAY[^T]*' | head -1)"
echo

# --- 0. the machine, the card, and the program ----------------------------
claim "the machine booted to a shell"                          has click '/DD:'
claim "⭐ /SD0 mounted and the desktop shell ran off it"        has click 'DESK-READY'
claim "the run ended at the last command, not by the clock"    grep -q 'SERIAL_STOP seen' "$OUT/click/emu.txt"
claim "the CPU never ran through empty RAM (WILD)"             nolog click '^WILD'
claim "no crash: nothing printed D.Crash's '!'"                nohas click '![0-9A-F][0-9A-F]'
claim "every event in the script was delivered"                grep -q 'all [0-9]* events delivered' "$OUT/click/emu.txt"
claim "⭐ and the pointer the MACHINE rebuilt is where the script said" \
  test "$(get click mg)" = ok
claim "the card put a picture out ($(get click frames) frames)" \
  test "$(get click frames)" -gt 300

# --- 1. the menu bar, as pixels -------------------------------------------
claim "⭐ THE MENU BAR IS WHERE IT SHOULD BE: its grey over rows 0..17, a frame rule at 18, the desktop at 25 ($(get click barok) frames)" \
  test "$(get click barok)" -ge 200
claim "⭐ and there is TYPE in it - the two titles' ink ($(get click barink) frames)" \
  test "$(get click barink)" -ge 200

# --- 2. the click that pulls it down --------------------------------------
claim "⭐ THE MENU WAS SHUT BEFORE THE FIRST CLICK"             test "$(field click C0 pre)" = shut
claim "⭐ AND THE CLICK PULLED IT DOWN"                         test "$(field click C0 post)" = open
claim "⭐ and the pull-down's PIXELS CHANGED: $(field click C0 chg)% of its rectangle differs from what was under it" \
  test "$(field click C0 chg)" -ge 50

# --- 3. the highlight follows the pointer ---------------------------------
# ⚠ the swatch is inside the item's own highlight rectangle and 90 px left of
# the pointer, so what is read is the highlight and never the sprite
claim "⭐ HOVERING ITEM 0 (Paint) HIGHLIGHTS ITEM 0, AND ONLY IT" \
  test "$(hiat click 168 32)" = 0
claim "⭐ AND MOVING TO ITEM 1 (Monsterland) MOVES THE HIGHLIGHT THERE - a different item" \
  test "$(hiat click 168 52)" = 1
claim "⭐ AND ON TO ITEM 2 (Stardew), which was the greyed one until 2026-09-21" \
  test "$(hiat click 168 72)" = 2

# --- 4. dismissal, and what was underneath --------------------------------
claim "clicking off the menu dismissed it"                     test "$(field click C1 post)" = shut
claim "⭐ AND RESTORED WHAT WAS UNDERNEATH, pixel for pixel: the rectangle's CRC is the one it had before the menu existed ($(get click basecrc) / $(get click postcrc))" \
  test "$(get click restore)" = ok

# --- 5. ⭐ the launcher ----------------------------------------------------
claim "the Paint item asked for v3paint by name"               has click 'DESK-RUN Paint'
claim "⭐ AND v3paint RAN: its own page reached the card's output on $(get click paint) frames" \
  test "$(get click paint)" -ge 20
claim "   ...and it says so itself, on the standard error it inherited"  has click 'V3PAINT-DREW'
claim "⭐ and it was THE CLICK ON THE ITEM that did it - click $(get click paintafter) of the session" \
  test "$(get click paintafter)" = 3
claim "⭐ and the DESKTOP CAME BACK: the menu bar is drawn again at $(get click deskback) s, after Paint's last frame at $(get click paint1) s" \
  gt "$(get click deskback)" "$(get click paint1)"
# ⛔ THE SCHEDULING PRECONDITION, STATED AS A CLAIM.  A child owns the screen
# and the desktop sleeps in F$Wait while it runs, so a click sent before the
# repaint has finished reaches nobody - and every claim after this one would
# fail with no hint why.  scripts/desk.ps2's `at 60.000` is what puts phase 3
# after it; this is what says it landed there.
claim "⛔ ...and the script's next click ($(field click C4 t) s) came AFTER that, not during the child" \
  gt "$(field click C4 t)" "$(get click deskback)"
claim "the desktop's own state survived the launch: the menu was shut again" \
  test "$(field click C4 pre)" = shut
claim "   and the menu bar's own rectangle survived the launch"  test "$(field click C4 post)" = open

# --- 6. ⭐ the fourth item, which was greyed until 2026-09-21 --------------
# ⛔ AND THE CARD THIS BENCH BUILDS DELIBERATELY DOES NOT CARRY IT.  `stardew`
# is 23 KB of module and a 491,520-byte world file, and it owns the screen for
# twenty seconds - none of which this bench is about.  So the claim here is
# that the ITEM IS LIVE and that clicking it asks for a launch; the scene
# itself has its own bench (arm6309 software/stardew/bench/run-v3star.sh).
claim "⭐ Stardew is on the menu, and the source declares it RUNNABLE" \
  grep -q '^item 1 2 1 Stardew stardew' "$OUT/click/desk.txt"
claim "⛔ ...and it is no longer the greyed one: no Applications item is" \
  sh -c "test -s '$OUT/click/desk.txt' && ! grep -q '^item 1 [0-9]* 0 ' '$OUT/click/desk.txt'"
claim "⭐ clicking it ASKS FOR THE LAUNCH: the console names it"  has click 'DESK-RUN Stardew'
claim "   and never reports it as refused"                      nohas click 'DESK-DIS Stardew'
claim "⭐ AND IT RAN: the card carries the module and not its 480 KB world, so the scene says so itself" \
  has click 'no world file'
claim "   and it is still Paint's picture that is the only one drawn ($(get click paintruns) run)" \
  test "$(get click paintruns)" = 1

# --- 7. quit, through the menu that offers it -----------------------------
claim "the Quit item ended the program"                        has click 'DESK-BYE'
claim "   and the shell got its prompt back and ran the next command"  has click 'DONE-arm6309'

# --- 8. the keyboard ------------------------------------------------------
# ⭐ desk's bound here is $KEYTICKS iterations, which it could not reach in
# $KEY_SECONDS s of machine - so DESK-BYE at all is the keystroke.
claim "⭐ the keyboard run drew the desktop too"                 has key 'DESK-READY'
claim "⭐ AND THE KEY q ON THE WINDOW'S OWN KEYBOARD ENDED IT, inside a run its iteration bound could not reach" \
  has key 'DESK-BYE'
claim "   ...and the shell got the machine back"                has key 'DONE-arm6309'
claim "⛔ and the desktop STAYED PUT under it: the pull-down's rectangle held one picture, and nothing was launched" \
  test "$(get key dropcrcs)" = 1
claim "⛔ ...and no menu came down and nothing was highlighted either" \
  test "$(get key open)$(get key hiany)" = 00

# --- 8a. ⭐ the Pinball icon ----------------------------------------------
# desk.asm's IcTab forks `pcs` with a bare CR, which pcs takes as a person:
# the editor on the demo table, no frame budget, until `q`.  The console
# lines are pcs's own (its stderr is desk's), and the pixels say the screen
# really changed hands and came back.
# ⚠ ORDER, not presence: each line is looked for after the one before it.
# ⚠ over the WHOLE console as one line: pcs ends its lines in CR, desk
# does not, so the two programs' lines are split differently
after() { tr '\n' ' ' < "$OUT/$1/console.txt" | awk -v a="$2" -v b="$3" '{
            i = index($0, a); if (i && index(substr($0, i), b)) f = 1 }
          END { exit !f }'; }
claim "⭐ the first click on Pinball only SELECTED it: the desktop kept the screen until the second ($(field pin C1 t) s)" \
  gt "$(get pin away0)" "$(field pin C1 t)"
claim "⭐ THE PINBALL ICON FORKED pcs: the console names it"   has pin 'DESK-RUN Pinball'
claim "⭐ AND pcs CAME UP AS A PERSON'S EDITOR: its own PCS-EDIT, after the launch" \
  after pin 'DESK-RUN Pinball' 'PCS-EDIT'
claim "   and never said it had no mouse, no file or an error" \
  nohas pin 'PCS-NOMOUSE\|PCS-NOFILE\|PCS-ERR\|PCS-NOLIB'
claim "⭐ and q ENDED IT CLEANLY: PCS-RAN, after the editor"   after pin 'PCS-EDIT' 'PCS-RAN'
claim "⭐ the screen was pcs's, not the desktop's, for $(get pin away) frames ($(get pin away0) s to $(get pin away1) s)" \
  test "$(get pin away)" -ge 100
claim "⭐ AND q HANDED IT BACK: the menu bar is drawn again at $(get pin awayback) s" \
  gt "$(get pin awayback)" "$(get pin away1)"
claim "   and the desktop was LIVE again - the second q ended it, and the shell ran on" \
  after pin 'PCS-RAN' 'DESK-BYE'
claim "⛔ and the desktop it handed back is the one it left: $(get pin backsame) % of the screen pixel for pixel" \
  python3 -c "import sys; sys.exit(not float('$(get pin backsame)') >= 99.0)"
claim "   ...to the next command"                             has pin 'DONE-arm6309'
claim "   no crash anywhere in it"                            nohas pin '![0-9A-F][0-9A-F]'

# --- 8b. ⭐ the Tracker icon (2026-09-29) ---------------------------------
# It opened the file manager until then - Haiku's Tracker - and now forks
# the ProTracker editor, which a bare CR sends to the card's own module.
claim "⭐ the first click on Tracker only SELECTED it: the desktop kept the screen until the second ($(field trk C1 t) s)" \
  gt "$(get trk away0)" "$(field trk C1 t)"
claim "⭐ THE TRACKER ICON FORKED tracker: the console names it" has trk 'DESK-RUN Tracker'
claim "⛔ ...and NOT the file manager it used to open"          nohas trk 'DESK-DIR'
claim "⭐ AND THE TRACKER CAME UP with nothing loaded: TRACKER-EMPTY, after the launch" \
  after trk 'DESK-RUN Tracker' 'TRACKER-EMPTY'
claim "   ...its File menu pulled down (TRACKER-MENU) and Open... gave the Load dialog (TRACKER-BROWSE)" \
  after trk 'TRACKER-MENU' 'TRACKER-BROWSE'
claim "   ...and Enter loaded the module it had selected: TRACKER-LOAD /dd/data/Guitar-Slinger.mod, then TRACKER-READY" \
  after trk 'TRACKER-LOAD /dd/data/Guitar-Slinger.mod' 'TRACKER-READY'
claim "   and never gave its usage line or said it could not open" \
  nohas trk 'Usage: tracker\|tracker: cannot'
claim "⭐ SPACE PLAYED IT: TRACKER-PLAY with grid steps, after the window" \
  after trk 'TRACKER-READY' 'TRACKER-PLAY s='
claim "   ...and the card's ring never ran dry (u=0000)"       has trk 'TRACKER-PLAY s=[0-9A-F]* r=[0-9A-F]* f=[0-9A-F]* u=0000'
claim "⭐ and q ENDED IT CLEANLY: TRACKER-BYE"                   after trk 'TRACKER-PLAY' 'TRACKER-BYE'
claim "⭐ the screen was the tracker's, not the desktop's, for $(get trk away) frames ($(get trk away0) s to $(get trk away1) s)" \
  test "$(get trk away)" -ge 100
claim "⭐ AND q HANDED IT BACK: the menu bar is drawn again at $(get trk awayback) s" \
  gt "$(get trk awayback)" "$(get trk away1)"
claim "   and the desktop was LIVE again - the second q ended it" after trk 'TRACKER-BYE' 'DESK-BYE'
claim "⛔ and the desktop it handed back is the one it left: $(get trk backsame) % of the screen pixel for pixel" \
  python3 -c "import sys; sys.exit(not float('$(get trk backsame)') >= 99.0)"
claim "   ...to the next command"                             has trk 'DONE-arm6309'
claim "   no crash anywhere in it"                            nohas trk '![0-9A-F][0-9A-F]'

# --- 8c. ⭐ Tracker off the Applications menu, over the file manager -------
claim "⭐ home OPENED THE FILE MANAGER first: DESK-DIR, before any launch" \
  after trkm 'DESK-DIR' 'DESK-RUN Tracker'
claim "⛔ AND THE PULL-DOWN THAT COVERED IT GAVE IT BACK: the rectangle at rest after C3 is the one before C2, pixel for pixel ($(hcrc trkm 590 60) / $(hcrc trkm 610 60))" \
  sameh trkm
claim "⭐ APPLICATIONS' TRACKER ITEM FORKED tracker: the console names it" has trkm 'DESK-RUN Tracker'
claim "   and the tracker came up with nothing loaded: TRACKER-EMPTY, after the launch" \
  after trkm 'DESK-RUN Tracker' 'TRACKER-EMPTY'
claim "   ...L gave the Load dialog, and Enter the module: TRACKER-BROWSE, then TRACKER-READY" \
  after trkm 'TRACKER-BROWSE' 'TRACKER-READY'
claim "   ...played with the ring never dry (u=0000)"          has trkm 'TRACKER-PLAY s=[0-9A-F]* r=[0-9A-F]* f=[0-9A-F]* u=0000'
claim "   ...and q ended it: TRACKER-BYE, then the desktop's own q" \
  after trkm 'TRACKER-BYE' 'DESK-BYE'
claim "   ...to the next command"                             has trkm 'DONE-arm6309'
claim "   no crash anywhere in it"                            nohas trkm '![0-9A-F][0-9A-F]'

# --- 9. ⛔ THE NEGATIVE CONTROL -------------------------------------------
# The same ROM, the same card, the same program - and a mouse that walks the
# bar and never presses anything.
claim "⛔ the control ran the desktop too"                      has idle 'DESK-READY'
claim "⛔ and it ended on its own iteration bound, not by the clock"  has idle 'DESK-BYE'
claim "⛔ and the script moved the mouse ($(get idle rests) rest positions)" \
  test "$(get idle rests)" -ge 5
claim "⛔ AND PRESSED NOTHING: no click reached the machine"    test "$(get idle clicks)" = 0
claim "⛔ SO NO MENU WAS EVER OPENED - not one frame of a pull-down" \
  test "$(get idle open)" = 0
claim "⛔ AND NOTHING WAS EVER HIGHLIGHTED"                     test "$(get idle hiany)" = 0
claim "⛔ AND THE SCREEN DID NOT CHANGE: the pull-down's rectangle held ONE picture for the whole run" \
  test "$(get idle dropcrcs)" = 1
claim "⛔ and no program was launched"                          nohas idle 'DESK-RUN'
claim "⛔ ...and the control still DREW the desktop, so a blank screen is not what passed it ($(get idle barok) frames of menu bar)" \
  test "$(get idle barok)" -ge 200

echo
echo "      $n claims, $fail failed        (logs in $OUT)"
[ "$fail" -eq 0 ] || exit 1
