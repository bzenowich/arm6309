# Protracker 3.62 Feature Inventory & Haiku Tracker Roadmap

This document catalogs every feature, sub-screen, effect, and tool provided by **Protracker 3.62** (the late-era Amiga 4-channel MOD tracker, developed by Cryptoburners and maintained through v3.61/v3.62 by Tom Beyer and Jan Poruba in 1996).

It serves as the specification checklist for designing **Tracker** on the **arm6309** homebrew personal computer, mapping classic Amiga tracker functionality onto the machine's discrete Paula-compatible sound card and high-resolution Haiku GUI.

---

## 1. System Context & Architecture

| Component | Classic Amiga (OCS/AGA) | arm6309 Homebrew PC |
|---|---|---|
| **CPU** | Motorola 68000 @ 7.09 MHz (or 68020/030) | Hitachi HD6309E @ 2.098 MHz ($E$ clock) |
| **Operating System** | AmigaOS / Exec / Intuition (or direct hardware) | NitrOS-9 Level 2 (UNIX-like multitasking, MMU banked) |
| **Sound Hardware** | Paula discrete 4-channel 8-bit signed PCM | Discrete 4-channel Paula replica with 512 KB sample SRAM |
| **Period Reference Clock** | 3.546895 MHz (PAL color clock) | 3.546895 MHz (PAL color clock) — **100% bit-exact tuning** |
| **Tempo Timer** | CIA-B Timer A (clocked at 709.379 kHz) | On-card 16-bit timer @ 709.379 kHz — **exact CIA tempo** |
| **Replayer Interrupt** | Level 6 / Level 4 Audio Interrupt | CPU `/FIRQ` from the card's tempo timer: `AudDrv` commits one precomputed tick record from its ring |
| **Scheduling Priority** | AmigaOS Task Priority (+20 or custom) | NitrOS-9 priority 135 (`F$SPrior`); the replayer computes ticks up to 32 ahead and sleeps a system tick between top-ups, so the scheduler sets how far ahead it is, not when a tick sounds |
| **Analogue Filter** | Switchable RC + 2nd-order Sallen-Key ("LED filter") | On-card hardware Sallen-Key low-pass filter (`ACTRL_LED`) |
| **Screen Resolution** | 320 × 256 @ 50 Hz (PAL) or 320 × 200 (NTSC), 4/8 bpp | **640 × 480 @ 60 Hz 16-bit RGB565** (Video3 Card) |
| **Storage / Filesystem** | OFS/FFS on 3.5" 880 KB floppies (`df0:`) or HDD | SDHC SPI controller on `/sd0` (RBF hierarchical filesystem) |
| **User Interface** | Fixed 320×256 custom bitmap screens | **Haiku-inspired GUI** via ROM Toolbox (`tbox`), mouse + PS/2 keyboard |

---

## 2. Complete Protracker 3.62 Feature Inventory

### 2.1 Pattern Editor & Playback Core
* **4-Channel Matrix Display**: 4 polyphonic tracks (Tracks 1–4), hard-panned Left-Right-Right-Left (LRRL).
* **64 Rows per Pattern**: Standard rows `00` through `63` per pattern.
* **100 Patterns Allocation**: Patterns `00` to `99` supported (up from 64 in early trackers).
* **128 Song Positions**: Order list with positions `000` through `127` pointing to pattern indices.
* **Song Length**: Configurable number of positions (`001` to `128`).
* **Restart Position**: Loop jump target position.
* **Note Entry via Keyboard**: 2-octave chromatic piano keyboard mapped across QWERTY keys (with octave transposition).
* **Octave Selector**: Octaves 1, 2, and 3 (extended tuning range up to Octave 4 in PT 3.x).
* **Step Increment (Auto-Advance)**: Configurable cursor advance step after entering a note (`00` to `16` rows).
* **Edit Modes**:
  * **Edit Mode**: Standard cursor navigation and note/effect entry.
  * **Record Mode**: Real-time note recording during playback.
* **Transport Controls**:
  * **Play Song**: Plays full module from current song position to the end.
  * **Play Pattern**: Loops current pattern continuously.
  * **Play from Cursor**: Starts playback from current row.
  * **Stop**: Immediately halts audio playback and silences all channels.
* **Follow Song (Scroll Lock)**: Toggle whether pattern display follows the playback cursor or stays fixed during editing.
* **Channel Controls**:
  * Channel Mute (silence individual channels 1–4).
  * Channel Solo (solo a selected channel).

---

### 2.2 Protracker Effect Command Set
Protracker 3.62 implements the full standard MOD effect set:

| Command | Name | Parameters | Behavior |
|---|---|---|---|
| `0xy` | **Arpeggio** | `x`: semitone 1, `y`: semitone 2 | Cycles root note, note+$x$, note+$y$ on alternating ticks |
| `1xx` | **Portamento Up** | `xx`: slide speed | Slides pitch upward by $xx$ units per tick |
| `2xx` | **Portamento Down** | `xx`: slide speed | Slides pitch downward by $xx$ units per tick |
| `3xx` | **Tone Portamento** | `xx`: slide speed | Glides pitch toward target note at speed $xx$ |
| `4xy` | **Vibrato** | `x`: speed, `y`: depth | Oscillates pitch with sine/ramp/square waveform |
| `5xy` | **Tone Portamento + Volume Slide** | `x`: up speed, `y`: down speed | Continues tone portamento (`300`) while sliding volume |
| `6xy` | **Vibrato + Volume Slide** | `x`: up speed, `y`: down speed | Continues vibrato (`400`) while sliding volume |
| `7xy` | **Tremolo** | `x`: speed, `y`: depth | Oscillates volume with sine/ramp/square waveform |
| `8xx` | **Set Panning** *(optional)* | `xx`: panning ($00$–$FF$) | Unused on classic Paula (hardwired LRRL); optional in PT3 |
| `9xx` | **Sample Offset** | `xx`: offset in 256-byte blocks | Starts sample playback at byte offset $xx \times 256$ |
| `Axy` | **Volume Slide** | `x`: slide up, `y`: slide down | Changes channel volume by $+x$ or $-y$ per tick |
| `Bxx` | **Position Jump** | `xx`: order position | Jumps to song position $xx$ at the start of next row |
| `Cxx` | **Set Volume** | `xx`: volume ($00$–$40$) | Immediately sets channel volume ($0$ to $64$) |
| `Dxx` | **Pattern Break** | `xx`: row number (BCD/hex) | Jumps to next pattern at row $xx$ |
| `E0x` | **Set Filter** | `x`: 0 = filter ON, 1 = OFF | Toggles hardware 3.3 kHz Sallen-Key audio low-pass filter |
| `E1x` | **Fine Portamento Up** | `x`: pitch units | Slides pitch up by $x$ once on tick 0 |
| `E2x` | **Fine Portamento Down** | `x`: pitch units | Slides pitch down by $x$ once on tick 0 |
| `E3x` | **Glissando Control** | `x`: 0 = smooth, 1 = semitones | Toggles whether portamento slides smoothly or chromatically |
| `E4x` | **Set Vibrato Waveform** | `x`: waveform & retrigger | 0=sine, 1=sawtooth, 2=square, +4=no retrigger |
| `E5x` | **Set Finetune** | `x`: signed finetune ($-8$..$+7$) | Overrides sample finetune parameter on current channel |
| `E6x` | **Pattern Loop** | `x`: 0 = set loop point, >0 = count | Loops current pattern segment $x$ times |
| `E7x` | **Set Tremolo Waveform** | `x`: waveform & retrigger | 0=sine, 1=sawtooth, 2=square, +4=no retrigger |
| `E9x` | **Retrigger Note** | `x`: tick interval | Retriggers the note every $x$ ticks |
| `EAx` | **Fine Volume Slide Up** | `x`: volume units | Increases volume by $x$ once on tick 0 |
| `EBx` | **Fine Volume Slide Down** | `x`: volume units | Decreases volume by $x$ once on tick 0 |
| `ECx` | **Note Cut** | `x`: tick count | Mutes channel after $x$ ticks |
| `EDx` | **Note Delay** | `x`: tick count | Delays note triggering until tick $x$ |
| `EEx` | **Pattern Delay** | `x`: row duration multiplier | Freezes pattern progression for $x$ rows |
| `EFx` | **Invert Loop (Funk Repeat)**| `x`: speed | Cycles loop backwards/forwards (rarely used effect) |
| `Fxx` | **Set Speed / Tempo** | `xx`: $01$–$1F$ speed; $20$–$FF$ BPM | Sets ticks per row ($1$–$31$) or BPM tempo ($32$–$255$) |

---

### 2.3 Pattern & Track Operations (Edit Op)
* **Track Operations**:
  * Copy Track / Paste Track.
  * Clear / Erase Track.
  * Transpose Track Up/Down by 1 semitone.
  * Transpose Track Up/Down by 1 octave (12 semitones).
* **Pattern Operations**:
  * Copy Pattern / Paste Pattern.
  * Clear / Erase Pattern.
  * Transpose Pattern Up/Down (1 semitone or 1 octave).
  * Expand Pattern (doubles row spacing, inserts empty rows).
  * Compress Pattern (halves row spacing, drops alternating rows).
* **Block Editing**:
  * Set Block Mark Start / Mark End.
  * Cut / Copy / Paste Block (with merge/overwrite options).
  * Erase / Clear Block.
* **Sample Remapping**:
  * Exchange Instrument: swap Sample $A$ with Sample $B$ across the current track, current pattern, or entire module.
* **Quantization**:
  * Align notes to rhythmic grids (useful after real-time recording).

---

### 2.4 Sample Management & Sample Editor
* **31 Sample Slots** (`01` through `31`):
  * Sample Name (22 ASCII characters).
  * Sample Length (stored in 16-bit words, up to 64 Kwords = 128 KB per sample).
  * Finetune (signed $-8$ to $+7$, adjustments of $\pm 1/8$ semitone).
  * Default Volume ($0$ to $64$).
  * Repeat (Loop) Offset (word offset).
  * Repeat (Loop) Length (word count; length $>1$ enables looping).
* **Waveform Display & Editing**:
  * Visual graphic waveform canvas displaying sample amplitude over time.
  * Zoom In / Zoom Out / View All.
  * Interactive Loop Marker adjustment (visual start and length markers).
  * Range Selection (Mark Start, Mark End).
  * Clipboard operations: Cut, Copy, Paste, Insert, Crop (keep selection only), Erase/Silence.
  * Pencil / Freehand waveform drawing (direct sample point editing).
* **Sample DSP Tools**:
  * **Normalize**: Scale peak amplitude to maximum dynamic range ($\pm 127$).
  * **Maximize / Limiter**: Hard limiting and compression to boost quiet sections.
  * **Remove DC Offset (`NormalDC`)**: Centers waveform around zero axis to eliminate pops and thumps.
  * **Invert**: Inverts waveform phase ($x \to -x$).
  * **Reverse**: Flips sample backwards in time.
  * **Fade In / Fade Out**: Linear or exponential volume ramping.
  * **Volume Scale / Boost**: Manual amplification or attenuation.
  * **Resample / Tuning**: Pitch-shift or change sample rate.
  * **Mix / Blend**: Combine two samples with crossfading or summing.
* **Auditioning / Playback**:
  * Play Range (play selected portion).
  * Play Display (play zoomed section).
  * Play All (play full sample).
  * Play Looped (play with looping active).

---

### 2.5 7-Note Chord Editor ("Chord Maker")
* **Polyphonic Chord Stacking**: Mixes up to 7 notes of a sample together into a single sample, allowing full chords to play on a single audio channel.
* **Chord Presets**:
  * Major, Minor, 5th (Power Chord).
  * Dominant 7th, Minor 7th, Major 7th, Diminished 7th, Half-Diminished.
  * Suspended 2nd, Suspended 4th, Added 9th, Minor 9th.
* **Custom Intervals**: Manually set semitone offset for each of the 7 voice components.
* **Inversion & Octave Controls**: Octave shift and chord inversions (1st, 2nd, 3rd inversion).
* **Automatic Leveling**: Normalizes and scales the combined waveform to prevent digital clipping/distortion.
* **Automatic Loop Recalculation**: Computes a seamless loop point for the newly generated chord sample.

---

### 2.6 Position Editor (Pos Ed)
* **Song Structure Overview**: Visual table of the song order list ($000$ to $127$).
* **List Navigation**: Scroll through the sequence of patterns forming the song.
* **Insert Position**: Insert a new pattern position into the sequence.
* **Delete Position**: Remove a position from the sequence.
* **Duplicate / Clone Position**: Repeat existing patterns.
* **Restart Marker**: Set loopback position when song ends.

---

### 2.7 Disk Operations (Disk Op) & File Formats
* **File Management**:
  * Directory browser with file list.
  * Path navigation (switch drives, go up to parent directory).
  * Delete file, Rename file.
  * Disk free space indicator.
* **Supported File Types**:
  * **Module (`.MOD`)**: Load and Save standard 4-channel Protracker modules (`M.K.` / `M!K!` magic).
  * **Sample (`.SMP` / `.IFF` / `.RAW`)**:
    * Load and Save raw 8-bit signed PCM samples.
    * Load and Save Amiga IFF-8SVX (Interchange File Format 8-bit Sampled Voice) files.
  * **Pattern (`.PAT`)**: Save or load individual pattern data.
  * **Track (`.TRK`)**: Save or load single-channel track data.
* **Historical Features Removed**:
  * *XPK Decompression*: Amiga-specific library compressor cut; raw and standard MOD files only.
  * *Amiga Floppy Polling*: Custom trackdisk/motor delay code cut; standard NitrOS-9 filesystem I/O used instead.
  * *DYN 14-Bit System*: Obsolete experimental mode cut.
  * *IFF-MOD Container*: Redundant container format cut; standard `.mod` used.
  * *mod2smp*: Obsolete standalone dump utility cut.

---

### 2.8 Visual Feedback
* **Hardware LED Indicator**: Visual status indicator displaying state of the hardware Sallen-Key audio filter (`ACTRL_LED`).
*(Note: Real-time scopes, VU meters, and spectrum analyzers are cut to preserve 6309 CPU cycles for rock-solid replayer timing and low UI latency).*

---

### 2.9 Setup Screen & Configuration
* **Audio Filter Control**: Manual toggle for the hardware audio low-pass filter (`ACTRL_LED`).
* **Keyboard Repeat Settings**: Key repeat speed and initial delay.
* **Cursor Styling**: Solid block, outline, or underline pattern cursor.
* **Metronome**: Audio click generator at configurable beat intervals.
*(Note: NTSC tuning toggle is omitted because the arm6309 hardware is fixed to PAL 28.37516 MHz master crystal).*

---

## 3. Analysis: What to Keep, What to Modernize, What to Drop

### 3.1 What Must Be 100% Kept (Core Tracker Identity)
1. **The Replayer Engine**: Byte-for-byte fidelity with the Amiga Paula playback rules (loop pointer updates after DMA enable, period calculations, volume laws, full effect table `0`–`F`, `E0`–`EF`).
2. **Keyboard Ergonomics**: The classic tracker 2-octave piano keyboard layout on QWERTY keys, with cursor navigation, Delete, Insert, and rapid effect entry.
3. **MOD File Compatibility**: Flawless loading and saving of standard 4-channel `M.K.` modules that play identically on real Amigas and PC tracker tools.
4. **Sample Editor**: Complete visual waveform trimming, loop point setting, normalization, and volume scaling.
5. **Chord Editor**: 7-note chord generation is one of Protracker 3's standout creative tools.
6. **Hardware LED Indicator**: Visual indicator for the hardware Sallen-Key low-pass filter state.

### 3.2 What Is Dropped (Historical Baggage & Real-Time Visualizers)
* **XPK Decompression**: Amiga-specific library compressor. On arm6309, standard raw files or standard formats on the SD filesystem are preferred.
* **Amiga Disk Polling (`df0:`, `df1:`, DMA wait settings)**: Classic PT3 spent significant code dealing with slow floppy motor timing and custom trackdisk routines. On arm6309, NitrOS-9 handles high-speed SPI SD card transfers via standard POSIX/OS-9 file calls.
* **Experimental DYN System**: An abandoned 14-bit audio experiment from early PT 3.x that was broken and incompatible with standard MOD players.
* **IFF-MOD Format & mod2smp**: Obsolete auxiliary formats.
* **NTSC Switch**: Sound card has a dedicated PAL master crystal; NTSC tuning tables are omitted to save memory and avoid off-pitch playback.
* **Real-time Visualizers**: Quadrascope, VU meters, and spectrum analyzer are cut to eliminate display redraw overhead during playback on a 2 MHz 6309.
* **320×256 Screen Swapping**: On the Amiga, the pattern editor, sample editor, and disk op had to completely overwrite each other due to the 320×256 display. With 640×480, this limitation is eliminated.

### 3.3 What Should Be Modernized (Haiku GUI Enhancements)
1. **640 × 480 High-Resolution Screen Space**:
   * Display **16 to 32 pattern rows** simultaneously (compared to only 8 on the Amiga).
   * Keep the **transport bar, sample details, song position, and hardware LED indicator permanently visible** above or beside the pattern editor.
   * Wide, high-resolution sample waveform editor (e.g. 512×120 pixels instead of Amiga's cramped 300×60).
2. **Haiku-Style UI Components**:
   * **Yellow Title Tabs**: Distinctive Haiku window tabs with close box and title in proportional font.
   * **Beveled Buttons & Controls**: Clean system grey bevels matching the desktop and `desk.asm`.
   * **Top Menu Bar**: Pull-down menus (`File`, `Edit`, `Track`, `Sample`, `View`, `Settings`) accessible via mouse or <kbd>Alt</kbd> shortcuts.
   * **Visual Tabs for Sub-Views**: Clean tabs to switch between *Pattern View*, *Sample Studio*, *Chord Maker*, and *Song Structure*.
3. **Enhanced Mouse & File Navigation**:
   * Mouse drag for block selection in patterns.
   * Interactive dragging of loop start/end points on the sample waveform.
   * Standard NitrOS-9 file dialog with hierarchical directory traversal and long paths.
   * Mouse scroll-wheel support for scrolling through patterns, samples, and file lists.

---

## 4. Final Feature Scope & Roadmap for `software/tracker`

We divide development into four progressive tiers:

### Tier 1: Replayer & Standalone Player ("MOD Player") — ✅ complete 2026-09-28
Verified by `sh software/tracker/bench/run-tracker.sh` (12 claims): `00_notes.mod` from the shell, and **Guitar-Slinger.mod compared tick for tick with `refplayer`** (`cmptrace.py`, every register write of every tick, ≥ 1,000 ticks) and **timed against its tempo** (`ticktime.py`, every tick interval within 1 ms of 20.0 ms). Physical-Presence.mod (140 BPM, 17.857 ms) gives 2,608 ticks with none differing, every interval inside 17.18–18.48 ms. Both checkers are required to fail on one corrupted byte and on one late tick, and they do. `hardware-review.md` §5's checklist is met item by item:
* ✅ Full `.MOD` file loader: header, 31 sample headers, the order table scanned over all 128 entries (`1 + max`, entries above 127 rejected), patterns streamed from the file as the song reaches them, and loops clamped to the sample (`RLEN` ≤ 1 or a repeat past the end means no loop; a loop running off the end is cut to fit).
* ✅ Samples uploaded into the card's 512 KB SRAM with bit 7 inverted (`EORD #$8080` over each buffer) and written in 32-byte `TFM` bursts with `/IRQ` and `/FIRQ` masked per burst (`hardware-review.md` §3.9).
* ✅ Null-loop target `$80 $80` at card RAM `$00000`; one-shot samples loop there with `LEN` = 1 (§3.2, §3.3).
* ✅ Replayer implementing every ProTracker effect `0`–`F` and `E0`–`EE`, matching `hardware/audio/refplayer/mod_replay.c`: finetune, E5x before the period lookup, glissando, the ramp and square vibrato and tremolo waveforms, E6x pattern loops, E9x retrigger, EDx note delay and EEx pattern delay. `8xx` is ignored (§3.7). **`EFx` (invert loop) is not implemented, by decision**, as in `refplayer` (`hardware/audio/docs/modplayer.md` §10.8).
* ✅ Every period written is clamped to ≥ 113 (`SetPer`, §3.1), every volume goes through the 65-entry 0..64 → 0..255 table (`SetVol`, §3.6), and multi-byte registers are written high byte first (§3.5). The loop point is written in the trigger tick, straight after the enable, as `refplayer` does: the card latches within 4 colour clocks and `AudDrv` polls `ASTAT` between writes (§3.4).
* ✅ Standalone CLI player command: `modplay <file.mod>`, with `space` (pause), `f` (filter) and `q` (quit).
* ✅ **Ticks are committed by the card's timer, not by the scheduler.** `modplay` computes each tick's register writes ahead of time and queues them in **`AudDrv`**'s ring (`/AU0`, `level2/arm6309/modules/auddrv.asm`; `software/nitros9/docs/nitros9-av-plan.md` §3.6, §6.1). The card's tempo timer raises `/FIRQ` and the driver writes the next record, so a tick the process is late for is a tick already in the ring. `modplay` keeps at most 32 ticks queued (0.64 s at 125 BPM) and sleeps a system tick between top-ups. It loads `/DD/MODULES/auddrv` itself if `/AU0` is not in the module directory. Interrupt hygiene (§3.5): during playback the only card writes outside the `/FIRQ` commit are single-byte ones (`ADMACON` on pause, after the timer's `/FIRQ` is stopped; `ACTRL` for the filter, with interrupts masked).
  * A record is `N`, a two-byte tag (song position, row), then `N` register/value pairs. `SS.AQueue` takes records all or nothing, `SS.AStart`/`SS.AStop` enable and disable the timer's `/FIRQ`, and `SS.AInfo` returns the free bytes, the last committed tag, and the commit and underrun counts. An empty ring at a tick is counted and writes nothing, so the song holds rather than skips.
  * ⚠ The status line's position and row are the **committed** record's tag, so they are exact; its BPM and speed are the generator's, which run up to 32 ticks ahead.
  * Pause stops the timer's `/FIRQ` and silences DMA; the queued ticks survive and resume where they stopped. Quit empties the ring.
* ✅ Terminal output: the status display is refreshed only when the committed tag changes, or on user action.

### Tier 2: Core Haiku Tracker Interface & Pattern Editor — 🚧 in progress
**Milestone 1, the view, is drawn (2026-09-28)** and awaiting review by contact sheet (`make -C software/tracker sheet`): `tracker [/wN] [secs] file.mod` (`level2/arm6309/cmds/tracker.asm`) opens its own 640 × 480 CoArm window, loads the module's samples to the card with Tier 1's loader, and draws the song panel (position, pattern, length, BPM, speed), the transport bevels, the `ACTRL_LED` indicator, the sample panel (name, length, repeat, replen, volume, finetune, out of the header's raw sample records) and a 21-row, 4-channel grid centred on the playhead row. **Milestone 2, playback following the committed tag, plays (2026-09-29).** Space plays from the playhead and stops. While stopped, `+`/`-` step the position, ↓/↑ move the playhead a row and `[`/`]` step the sample. `F` toggles the filter and `Q` quits. **Milestone 3, editing, types (2026-09-29).** While stopped, Enter enters edit mode and leaves it. A yellow cursor (the title tab's colour) sits on one field of the playhead row, one of note, sample hi, sample lo, effect, param hi and param lo. ←/→ (and Backspace/Tab) move it, wrapping across channels. The note field takes ProTracker's piano: `Z S X D C V G B H N J M , L . ; /` from C of the lower octave and `Q 2 W 3 E R 5 T 6 Y 7 U I 9 O 0 P` from the upper. F1/F2 set the lower octave to 1 or 2, and shift+F1/F2 step the edit step down and up (0–16). A note takes the sample the sample panel shows. The other fields take hex digits (a sample's high digit is 0 or 1). Delete clears the field: a note takes its sample with it and an effect its parameter. After each entry the playhead moves on by the edit step, wrapping past row 63. At step 0 the cursor stays on its field, as in ProTracker, so each digit is typed with → between. ⭐ **The desktop's Tracker icon starts it, and so does the Applications menu's Tracker item (2026-09-29).** desk forks it with a bare CR, which starts it on `/W3` with nothing loaded and no time bound, and `Q` hands the screen back to the desktop. `software/desk/bench/run-v3desk.sh`'s `trk` leg clicks the icon, chooses File > Open..., presses Enter on the preselected Guitar-Slinger, plays, stops and quits, and its `trkm` leg starts it from the menu and opens the dialog with `L`.
* ⭐ **The grid is copied, not typed.** At start-up `MkBands` gives each row paper (white, beat, playhead, no-row) one 13-row **line of cells** in the off-screen margin (rows 80–131). The toolbox composes that paper's glyph strip in the scratch rows 48–64, and one copy per glyph lays it out as the line. Each glyph is centred in its own 10-pixel cell *with its paper*, so a grid row needs no paper under its glyphs. The line is `_0_1_2_3_456789ABCDEFG#-`: the blanks beside 0–3 make "gap + digit" one copy, and the line ends with the **empty channel**, `--- 00 000` on paper (144 px). Pieces of that channel are tokens in their own right: no note (52), sample 0 (30), no effect (62), a gap, and paper. So an empty channel is 1 copy, a note with a sample and no effect is 7, and the worst case is 12; the old strip needed 39 copies for every row. `mkmod.py` writes the strip's table (`trkglyph.inc`) from the ROM toolbox's own font through `mktbox.py`, so the offsets come from the font and are not hand counted.
* ⭐ **A row is one `SS.CopyR` run** (`defs/arm6309.d`, ArmIO `vidcpy3.asm` DoCopyR, added for this). A run is one head (source row, destination row, height, count) followed by 6-byte entries (SX, DX, W). The tracker writes the entries straight into its buffer and sends one call per row (no-row rows go two to a call). The driver turns the run's rows into address bits once, so each rectangle costs its column ORed in plus five engine stores. Measured on the grid redraw, per rectangle: `SS.CopyN` took 557 µs, of which 250 was the driver and 51 was `F$Move`. The fast path takes about 64 µs in the driver. A run whose rows overlap goes through `CpRun` one entry at a time, staged when needed, so it is still correct.
* ⭐ **The playhead moves by the card, and the playhead itself does not move** (↓/↑, `KeyDn`/`KeyUp`, `StepDn`). A row on is two copies, the rows above the playhead up one and the rows below it up one. Then three rows are drawn: the playhead's slot, the slot above it (the row that was on the playhead, now on white) and the new last row. The playhead's slot is in neither copy, so its blue never leaves it; only its text changes. A scan of every recorded frame of the contact-sheet run finds the blue at slot 10 in all of them. Measured on the trace (2026-09-29), with the scroll as one copy:

  | | before (SS.CopyN, 39 copies a row) | now |
  |---|---|---|
  | full 21-row redraw (`=`, 10 no-row) | 267 ms | **137 ms**, of which `LoadDisp` is ~20 |
  | one row on | (a full redraw) | **66 ms**: the copy 49, three rows 17 |

  ⚠ **The copy engine is now the limit, not the CPU.** It runs at 0.258 µs a byte (a 144 × 13 channel takes 483 µs, a 10 × 13 cell 39 µs), and a grid row is ~8,000 bytes, so each row costs ~2 ms of engine time however few copies it takes; `CpWait` is 29 % of the redraw. The scroll is 41 ms of engine by itself. A row lasts 120 ms at speed 6 and 125 BPM, and 60 ms at speed 3. So the centred scroll keeps up at speed ≥ 4. At faster speeds the grid **skips rows**, as described below. ProTracker's layout could instead become a fixed page with a moving playhead, which costs ~15 ms a row plus one redraw per 21 rows.
* ⚠ **A window device can arrive already defined.** A descriptor with `IT.VAL` gets its window built by CoInit, and `ca_scr.asm`'s DoDWSet answers `E$WADef` to a second DWSet — so every draw after it went nowhere, silently. The tracker sends DWEnd first and ignores its answer.
* ⛔ **The loop sleeps with `F$Sleep 2`, not `F$Sleep 1`.** `F$Sleep 1` only gives up the slice and leaves the process in the active queue, so the kernel never reaches its idle loop — and the idle loop is where ArmIO's `PtrIdle` moves the mouse pointer. With `F$Sleep 1` the pointer moved only at the end of a CoArm call, which meant a pattern change while playing and never while stopped. `F$Sleep 2` waits for the next system tick (the card's vertical blank, 70 Hz), and the ring is 32 ticks deep. The run bound is still counted in seconds of `F$Time`, not in passes.
* ⭐ **The Load dialog (2026-09-30).** File > Open..., and `L` at any time outside edit mode, opens a "Load module" window over the view: desk's file manager in miniature (`modules/v3dir.inc`'s reader, the same rows, icons and scroll bar). It lists one folder's modules and subfolders, folders first, then by name without case, at most 64. A module is a name ending `.mod` or starting `mod.` (the Amiga's), in either case. A folder is a name with no lower case, v3dir.inc's guess, and it only picks the icon: Enter asks RBF (`DirOpen`) before entering one. The header shows the path.
  * ↑/↓ choose, Enter opens (a folder is entered, a module loaded), ← goes up a folder with the one left selected, a letter or digit jumps to the next name starting with it, and Esc cancels. The mouse: a click selects, a click on the selection opens, the arrows scroll a row, and the Up, Cancel and Open buttons do what they say. The dialog's close box is Cancel.
  * ⭐ **A scroll is one copy (2026-09-30).** The arrows, and ↑/↓ taking the selection one row past either edge, move the 13 rows that stay with a single `SS.Copy` (330 × 234) and compose only the row it exposes, then the scroll bar; the old selection's row is drawn again unlit. A jump further than a row (a letter) redraws the list. Scrolling up moves the rows down onto themselves, so `vidcpy3.asm` stages it through rows 480–510, still one call. Measured: the list is finished 114 ms after an arrow click and the scroll bar at ~215 ms, where the list alone used to be 14 rows composed. The bar is quick because CoArm's `FillRect` sets up the card once for each strip and then costs one store a row. Held ↑/↓ now keeps up with a 0.4 s key repeat.
  * It opens on the last module's folder with that module selected, or on `/dd/data` with Guitar-Slinger selected when nothing has been loaded yet.
  * Loading a new module stops play, closes the old file, frees its patterns and resets the view. Cancel redraws the view, or the empty view if nothing is loaded yet. A file that is not a module leaves the dialog up with "Could not load that module".
  * ⚠ **The title is fixed and the path is in the header.** A title that grew and shrank with the path left the tail of the longer tab on screen, because the Window call does not erase what it no longer covers. Moving between folders redraws only the header and the rows, so the list does not flash grey.
  * ⚠ **Esc is a key, not a signal.** It is `$05`, SCF's quit character (`PD.QUT`), which would send the tracker a signal; the tracker clears `PD.QUT` with echo.
  * The console says `TRACKER-BROWSE` when the dialog is up and `TRACKER-LOAD <path>` before each load, for the benches. A recorded run chose Physical-Presence by `p` + Enter (9 s to load), switched to Guitar-Slinger by a double click (13 s), went up to `/dd` and back, and cancelled.
* ⭐ **The window's close box quits (2026-09-30)**, as `Q` and File > Quit do: the tracker is its window. It is tested before the menu bar on a press, and in the Load dialog too. A recorded run printed `TRACKER-BYE` 47 ms after the press.
* ⭐ **Nothing is loaded at start-up, and the File menu opens the dialog (2026-09-30).** `tracker` with no file draws the empty view and says "File > Open... (or L) loads a module." The menu bar's File title pulls down **Open...** (`L`) and **Quit** (`Q`). The item under the pointer is lit, a click on an item chooses it, a click anywhere else or any key closes the menu, and Esc closes it and does nothing else. It works while playing too; the grid stops following while the menu is down and catches up when it closes. The console says `TRACKER-EMPTY` for the empty start and `TRACKER-MENU` when the menu opens.
  * ⚠ **The menu is a picture cache, not a drawing.** Drawing it the first time takes ~1.1 s, because its text is in faces the toolbox's three-slot glyph strike does not hold, and each uncached face is rebuilt (~0.5 s). So each picture — the pull-down, each item lit, the title lit and unlit — is drawn once and kept in the free margin (rows 150–319 of columns 640–1023); the area it covers is saved there too. After the first time, opening takes 60–110 ms and closing is two copies.
* ⛔ **The pointer no longer jumps to the bottom-left corner (2026-09-30).** A gentle move left or down sometimes sent it straight to (0, 479). It was not an underflow in the tracker: bytes of mouse packets were being lost. AudDrv's FIRQ service keeps `/IRQ` masked for up to 3.4 ms while it commits a tick, and the PS/2 card holds one byte for ~1 ms with no overrun flag. When a packet lost its first byte, KbdArm read its second byte, a small negative delta like `$FE`, as the header, and the header's sign bits then turned the next byte into −256-odd counts. Moves right or up have positive deltas, which can't look like a header with the sign bits set, so they never jumped. Two fixes (`hardware/io/ps2/docs/ps2.md` §11.3):
  * KbdArm applies each packet as soon as it is complete, and undoes it if the next byte is not a valid header. A misframed packet is visible only for the ~1 ms until that byte arrives, and a correct one costs no latency.
  * AudDrv polls the PS/2 card inside its register-write waits and queues what it finds in `VG.PsQ`, which KbdArm drains first. A recorded run delivered 35 of 35 packets while a module played. Clicks and keys during playback, which the same loss used to eat, now arrive.
* ⭐ **The pointer moves during "Loading samples to card" too.** The loader (`modload.inc`) writes the card itself and never sleeps, so the kernel never idles there either. It calls `LdChunk` after each 512-byte chunk if the program defines one; `modplay` doesn't, and its binary is unchanged. The tracker's `LdChunk` makes one `SS.Mouse` call and throws the packet away: every CoArm call ends in ArmIO's `PtrTick1`, which puts the pointer at the mouse. A chunk takes ~13 ms, so the pointer keeps up. The call costs ~2 ms, and Guitar-Slinger's load went from 18.7 s to 20.4 s.
* ✅ 640 × 480 Video3 GUI with Haiku window chrome, top menu bar, and yellow tabs.
* ✅ 4-channel pattern matrix display (21 rows) with the playhead row highlighted, following playback.
* ✅ QWERTY piano keyboard note entry, octave switching, edit step auto-advance, and a cursor over the fields.
* ⭐ **The patterns are in RAM** (`PatLoad`, `PatAddr`, `PatGet`). At start-up every pattern is read out of the file into `F$AllRAM` blocks, eight 1,024-byte patterns a block, and each is mapped into one 8 K window when wanted. An edit is written there, so what is typed is what plays. The replayer reads its patterns through a new hook in `modcore.inc`: `patfn` (context offset 726) is 0 for the file, as modplay has it, or a routine that copies the pattern to `patbuf`. The tracker points it at `PatCb`, so the replayer and the grid read the same bytes, and Space plays what was just typed.
* ⭐ **The cursor is part of the row's run.** `GRow` ends the playhead row with a second `SS.CopyR` run from the cursor's line of cells (yellow paper, `BD.Cur`, rows 132–144 of the margin). It lays out the cursor's whole channel from that line, then clips every entry to the field's columns (`FldX`/`FldW`), so the field's glyphs are drawn again on yellow and nothing else is touched. Moving the cursor redraws one row. The cursor is hidden while the song plays.
* ⛔ **A 50-space status string lost key releases, and the fault was in CoArm.** `RowCopyN` (`ca_row.asm`, the glyph strike's run) masked /IRQ from its first rectangle to its last. An opaque 50-character string held it masked for **10.16 ms**, and Status draws three of them. The PS/2 card keeps the byte it holds and loses the next (`ps2.md` §5), so Enter's `F0` was lost, the release read as a second press, edit mode toggled off, and the next `q` quit. A trace showed it: KbdArm saw `5A` twice, with no `F0` between. `RowCopyN` now opens /IRQ between rectangles, as the caller had it, which is vidcore.asm's masking rule (RowFill keeps it a span at a time). The longest masked stretch is one rectangle. This is a system fix: every text draw had the same exposure.
* Transport controls (Play Song, Play Pattern, Stop, Record).
* Song position list editor (Pos, SongLen, Patt index).
* ✅ Hardware LED filter indicator (showing state of `ACTRL_LED`, toggled with `F`). No scope/VU meter overhead.
* ✅ **Playback through `AudDrv`'s ring, as in Tier 1**: the editor queues ticks ahead and the card's timer commits them, so drawing, dragging and typing delay the queue's top-up, never a tick. `tracker.asm`'s `Fill` is modplay's loop: it keeps `AHEAD` (32) ticks queued, which is 0.64 s at 50 Hz and is the longest a redraw may take.
* ⭐ **The grid follows the committed tag, not the queue** (`Follow`). Each pass reads `SS.AInfo`'s tag, the position and row of the last record AudDrv's FIRQ wrote. That is what is sounding; the replayer's own row is up to `AHEAD` ticks further on.
  * The next row is `StepDn` by one.
  * A grid k rows behind (after a whole redraw, or at a fast speed) catches up in **one `StepDn` of k**: the rows above and below the playhead move up k in two copies, and 2k + 1 rows are drawn (the playhead, the k above it and the k new at the bottom). So it skips rows instead of lagging, and costs one step plus two rows drawn (~11 ms) for each row after the first.
  * A new position, a jump back (E6x, or Bxx to the same position) or more than 10 rows is a whole redraw; a new position also redraws the panel's position and pattern.

  Space from the stopped playhead runs `ModStart` and then sets the replayer's position and row. Stop is `SS.AStop` with X = 1, which empties the ring, and then DMA off and the four volumes at 0. The playhead stays where the song was.
  Measured on the contact-sheet run (`bench/scripts/trksheet.ps2`, Guitar-Slinger, 14 s of play). On exit the tracker prints `TRACKER-PLAY s=0059 r=0059 f=0001 u=0000` (hex): 89 steps, all of one row, one whole redraw at the position change, and **no underruns**.
  ⚠ **The panel's BPM and speed are not redrawn during play.** An `Fxx` changes the replayer's values `AHEAD` ticks before the card plays it, so showing them needs its own tag.
  ⚠ **No bench gates this yet.** `TRACKER-PLAY` is printed for one to read. Since 2026-09-29 the recording carries the audio card's sound (`AUDIO_WAV`), so the video has it, but nothing compares it.

### Tier 3: Editing Tools & File Operations
* Track and Pattern editing: Transpose, Copy, Paste, Clear, Quantize.
* Pattern block selection (Cut, Copy, Paste).
* Sample remapping across tracks and patterns.
* File browser dialog: ✅ Load Song with directory navigation (the Load dialog, Tier 2 above). Still to do: Save Song, Load/Save Sample.

### Tier 4: Sample Studio & Chord Maker
* Graphical Waveform Editor with Zoom, Selection, and Loop Marker editing.
* Sample DSP tools: Normalize, Remove DC Offset, Invert, Reverse, Volume Fade.
* 7-Note Chord Editor with presets and automated loop calculation.
* Save modified samples and export complete MOD files.
