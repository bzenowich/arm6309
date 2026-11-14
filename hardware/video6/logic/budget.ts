/* video6's budget - video3 in one FPGA and one synchronous SRAM.
 *   bun run video6/logic/budget.ts            (make -C hardware/video6 check)
 *
 * ⭐ THE QUESTION. video3 is 38 ICs (hardware/video3/docs/plan.md §13.1).
 * video6 asks how few it can be with a modern part: video3's five ATF1508AS,
 * its GAL22V10 and the 26 discrete parts that are logic rather than memory go
 * into one FPGA; the framebuffer AND the palette go into one synchronous
 * flow-through SRAM, clocked twice a dot; the register file goes into the
 * FPGA's block RAM. Four ICs and a 3.3 V regulator (plan.md §0).
 *
 * ⭐ WHAT THIS CHECKS, all of it arithmetic over the design's own sources:
 *   - LOGIC: an upper bound on LUT4s and flip-flops, cell by cell out of
 *     video3's six term lists, plus an itemised allowance for the discrete
 *     datapath, against the FPGA;
 *   - MEMORY: the register file fits in block RAM and the palette does not
 *     (that is why the SSRAM holds it), and the SSRAM's word map;
 *   - PINS: the backplane signals video3_card.v actually reads, parsed from
 *     its port list and its PA[] uses, plus the SSRAM and RGB, against the
 *     package; and the bus switches' bits against the backplane signals;
 *   - TIMING: the half-dot schedule (plan.md §3), each datasheet figure marked
 *     CONFIRMED or ASSUMED;
 *   - and that plan.md's bold total is the total here.
 *
 * ⚠ WHAT THIS DOES NOT DO: synthesise, place, route or time anything. The LUT
 * figure is a bound from a naive mapping (no sharing between cells), so the
 * real number is lower; the timing is datasheet arithmetic, not a timing
 * report. plan.md §6 lists what only a toolchain can answer.
 */
import { v3dot } from "../../video3/logic/v3dot.cpld"
import { v3scan } from "../../video3/logic/v3scan.cpld"
import { v3ptr } from "../../video3/logic/v3ptr.cpld"
import { v3host } from "../../video3/logic/v3host.cpld"
import { v3walk } from "../../video3/logic/v3walk.cpld"
import { v3laneDesign } from "../../video3/logic/v3lane.jedec"
import type { Cell } from "../../tools/gal/jedec/assemble"
import { readFileSync } from "fs"
import { join } from "path"

let failures = 0
const check = (ok: boolean, claim: string, detail = "") => {
  if (!ok) { failures++; console.error(`FAIL  ${claim}${detail ? `  (${detail})` : ""}`) }
  else console.log(`ok    ${claim}${detail ? `  (${detail})` : ""}`)
}
const HW = join(import.meta.dir, "..", "..")

/* -- the parts ------------------------------------------------------------- */

/* ASSUMED = recalled, not read off a datasheet in this repository. Each is in
 * plan.md §6's open items until a datasheet is in video6/reference/. */
const FPGA = {
  part: "GW1N-UV9LQ144",
  lut4: 8640, ff: 6480,            // ASSUMED (Gowin GW1N-9 family table)
  bsramBlocks: 26, bsramBits: 18 * 1024, // ASSUMED: 26 x 18 Kbit = 468 Kbit
  bsramX8Bits: 16 * 1024,          // a block as 2K x 8 holds 16 Kbit of data
  userIO: 120,                     // ASSUMED for the LQ144
  jtag: 4,                         // TMS TCK TDI TDO, kept as JTAG
}
const SSRAM = {
  part: "IS61NLF25636B-7.5TQLI",
  words: 256 * 1024, width: 36, usedWidth: 32,
  tKQ: 7.5,     // ASSUMED: flow-through clock-to-data, -7.5 grade
  tKQX: 2.5,    // ASSUMED: data hold after the next clock
  tAS: 1.5,     // ASSUMED: address/control setup to clock
  tCYCmin: 8.5, // ASSUMED: minimum cycle, -7.5 grade (117 MHz)
}
const FPGA_TSU_IN = 2.0   // ASSUMED: input register setup, I/O to IOB flip-flop
const FPGA_TCO_OUT = 6.0  // ASSUMED: clock to pad, IOB flip-flop, LVCMOS33 8 mA

/* -- 1. logic: an upper bound from video3's cells ------------------------- */

const parts: { name: string; cells: Cell[] }[] = [
  { name: "v3dot", cells: v3dot.cells }, { name: "v3scan", cells: v3scan.cells },
  { name: "v3ptr", cells: v3ptr.cells }, { name: "v3host", cells: v3host.cells },
  { name: "v3walk", cells: v3walk.cells }, { name: "v3lane", cells: v3laneDesign.cells },
]
const width = (t: string) => t.trim() === "1" ? 0 : t.split("&").length
/** LUT4s to build an AND of k literals: the first takes 4, each next one 3 more */
const andLuts = (k: number) => k <= 1 ? 0 : Math.ceil((k - 1) / 3)
/** a naive LUT4 mapping of one cell: an AND tree a product, an OR tree over
 *  them, and the same for its output enable - no sharing, so an upper bound */
const cellLuts = (c: Cell) => {
  const t = c.terms.filter((x) => x.trim() !== "")
  let n = t.reduce((s, x) => s + andLuts(width(x)), 0) + andLuts(t.length)
  if (c.oe && c.oe.trim() !== "1") n += c.oe.split("#").reduce((s, x) => s + andLuts(width(x)), 0) + andLuts(c.oe.split("#").length)
  return Math.max(n, c.registered ? 0 : 1)   // a comb cell is at least one LUT (a wire is free, but count it)
}
let cellCount = 0, luts = 0, ffs = 0
for (const p of parts) {
  const l = p.cells.reduce((s, c) => s + cellLuts(c), 0)
  const f = p.cells.filter((c) => c.registered).length
  console.log(`      ${p.name.padEnd(7)} ${String(p.cells.length).padStart(4)} cells  <= ${String(l).padStart(5)} LUT4  ${String(f).padStart(4)} FF`)
  cellCount += p.cells.length; luts += l; ffs += f
}
check(cellCount === 549, "all six video3 parts read: 549 cells, as video5's census counts them", `${cellCount}`)

/* the discrete parts that are logic, rebuilt in the fabric (video3 §13.1). A
 * w-bit n:1 mux is w * ceil((n-1)/3)... rounded up to LUT4s with select. */
const mux = (w: number, n: number) => w * (n <= 2 ? 1 : n <= 4 ? 2 : n <= 8 ? 5 : 11)
const datapath: [string, number, number][] = [
  //  what                                                   LUT4          FF
  ["fetch rank, 4 x '574 (32 bits)",                        0,            32],
  ["'153 x 4: byte of the four by DP1:DP0",                 mux(8, 4),    0],
  ["index '574 -> SSRAM address register (none in fabric)", 0,            0],
  ["PIDX lo/hi '574 x 2 + its mux onto the palette address", mux(16, 2),  16],
  ["PDATL/PDATH '573 x 2",                                  0,            16],
  ["output register '273 x 2, with blank-to-black",         16,           16],
  ["posted-write '574",                                     0,            8],
  ["vread '574",                                            0,            8],
  ["sprite '165 x 4: load from the lanes, shift",           32,           32],
  ["lane '245 x 4 -> lane mux, 4 x 8 bits, 2 sources",      mux(32, 2),   0],
  ["IDB: five drivers -> one 8-bit 5:1 mux",                mux(8, 5),    0],
  ["DOUT: rf read-back, VSTAT, vread -> 8-bit 4:1 mux",     mux(8, 4),    0],
  ["SSRAM controller: address 2:1 (VRAM/palette), 18 bits", mux(18, 2),   18],
  ["SSRAM controller: DQ out/in registers, BW, /WE, /OE",   40,           32 + 32 + 6],
  ["register-file address mux (host, walker, scan)",        mux(14, 4),   0],
  ["backplane input synchronisers (E, RW, IOSEL, PA, D)",   0,            2 * 20],
]
const dpL = datapath.reduce((s, d) => s + d[1], 0)
const dpF = datapath.reduce((s, d) => s + d[2], 0)
const totL = luts + dpL, totF = ffs + dpF
console.log(`      cells ${luts} LUT4 / ${ffs} FF, datapath ${dpL} / ${dpF}: ${totL} LUT4, ${totF} FF`)
check(totL <= FPGA.lut4 / 2, `logic bound fits half of ${FPGA.part}'s LUT4s`, `${totL} of ${FPGA.lut4}, ${(100 * totL / FPGA.lut4).toFixed(0)}%`)
check(totF <= FPGA.ff / 2, `flip-flops fit half of ${FPGA.part}'s`, `${totF} of ${FPGA.ff}`)

/* -- 2. memory ------------------------------------------------------------- */

const RF_BYTES = 16 * 1024           // video3's rf is 32K x 8 with RFA14 tied low
const card = readFileSync(join(HW, "video3/sim/video3_card.v"), "utf8")
const strip = card.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "")
check(/rf\s*\[0:32767\]/.test(strip) && /RFA14 is tied low/.test(card),
  "video3's register file is 32K x 8 with RFA14 tied low, so 16K bytes are live")
const rfBlocks = Math.ceil(RF_BYTES * 8 / FPGA.bsramX8Bits)
check(rfBlocks <= FPGA.bsramBlocks, "the register file goes in block RAM", `${rfBlocks} of ${FPGA.bsramBlocks} blocks as 2K x 8`)
const LUT_BITS = 65536 * 16
check(LUT_BITS > FPGA.bsramBlocks * FPGA.bsramBits, "the palette (64K x 16) does NOT fit in block RAM, so it is external",
  `${LUT_BITS} bits against ${FPGA.bsramBlocks * FPGA.bsramBits}`)
check(/lut\s*\[0:65535\]/.test(strip) && /reg\s*\[15:0\]\s*lut/.test(strip), "video3's palette is 64K x 16 in video3_card.v")
check(/vram\s*\[0:524287\]/.test(strip), "video3's framebuffer is 512K x 8 in video3_card.v")

/* the SSRAM word map (plan.md §2): VRAM is 128K words of four lanes, the
 * palette 64K words of 16 bits on DQ15..DQ0 */
const VRAM = { base: 0, words: 524288 / 4 }
const PAL = { base: 128 * 1024, words: 65536 }
check(VRAM.base + VRAM.words <= PAL.base && PAL.base + PAL.words <= SSRAM.words,
  "VRAM and the palette are disjoint and inside the SSRAM", `VRAM $00000-$1FFFF, palette $20000-$2FFFF of $3FFFF`)
check(Math.log2(SSRAM.words) === 18, "18 address pins reach every word")

/* -- 3. pins ------------------------------------------------------------- */

const ports = strip.slice(strip.indexOf("module video3_card"), strip.indexOf(");"))
const inputs = [...ports.matchAll(/input\s+wire\s+(?:\[(\d+):(\d+)\]\s+)?(\w+)/g)]
const paUsed = [...new Set([...strip.matchAll(/PA\[(\d+)\]/g)].map((m) => +m[1]))].sort((a, b) => a - b)
check(JSON.stringify(paUsed) === JSON.stringify([0, 1, 2, 3, 4, 5, 6, 19, 20]),
  "video3_card.v reads PA0-PA6, PA19 and PA20 and no other address bit", paUsed.join(","))
const scalarIn = inputs.filter((m) => !m[1] && m[3] !== "PA").map((m) => m[3])
check(JSON.stringify(scalarIn) === JSON.stringify(["CLK25", "RESET", "E", "RW", "IOSEL", "IOPGH"])
  && inputs.some((m) => m[3] === "DIN" && m[1] === "7" && m[2] === "0"),
  "and its other inputs are CLK25 RESET E RW IOSEL IOPGH and DIN", scalarIn.join(" "))
const backplane = [
  "CLK25", "RESET", "E", "RW", "IOSEL", "IOPGH",
  ...paUsed.map((b) => `PA${b}`), ...Array.from({ length: 8 }, (_, i) => `D${i}`),
  "/WAIT", "/IRQ", "HSYNC", "VSYNC",
]
check(backplane.length === 27, "27 backplane signals", `${backplane.length}`)
const SWITCH_BITS = 20 + 10   // SN74CBTD16210 (2 x 10) + SN74CBTD3384 (2 x 5)
check(backplane.length <= SWITCH_BITS, "the two bus switches cover every backplane signal", `${backplane.length} of ${SWITCH_BITS}`)
const ssramPins = 18 + SSRAM.usedWidth + 4 + 3   // A, DQ, BWa-d, /WE CLK /OE
const rgbPins = 16
const pins = backplane.length + ssramPins + rgbPins
check(pins + FPGA.jtag <= FPGA.userIO, `pins fit ${FPGA.part}`, `${backplane.length} backplane + ${ssramPins} SSRAM + ${rgbPins} RGB + ${FPGA.jtag} JTAG = ${pins + FPGA.jtag} of ${FPGA.userIO}`)

/* -- 4. timing: the half-dot schedule (plan.md §3) ------------------------ */

const DOT = 1e3 / 25.175            // 39.72 ns
const HALF = DOT / 2                // the SSRAM's 50.35 MHz period
check(HALF >= SSRAM.tCYCmin, "the SSRAM runs at twice the dot clock", `${HALF.toFixed(2)} ns against a ${SSRAM.tCYCmin} ns minimum cycle`)
// edge E: palette address; data on DQ from E+tKQ, captured at M before the
// VRAM read at M can disturb it (it cannot until M+tKQX at the earliest)
const palSlack = HALF - SSRAM.tKQ - FPGA_TSU_IN
check(palSlack >= 5, "palette read: E to the capture at M", `${palSlack.toFixed(1)} ns slack; video3's LUT has 11.7`)
// edge M: VRAM address; captured at the next E
const vramSlack = HALF - SSRAM.tKQ - FPGA_TSU_IN
check(vramSlack >= 5, "VRAM read: M to the capture at the dot's end", `${vramSlack.toFixed(1)} ns slack`)
// the VRAM address is computed from registers that change at E and must be at
// the pins tAS before M: clock-to-pad plus whatever logic the FBA cells are
const fbaBudget = HALF - SSRAM.tAS - FPGA_TCO_OUT
check(fbaBudget >= 8, "FBA's logic between the dot edge and the pad at M - tAS", `${fbaBudget.toFixed(1)} ns for logic and routing - plan.md §6 item 2`)
// the captured palette word goes to the output register at the next E: half a dot of fabric
check(HALF - FPGA_TSU_IN >= 15, "palette capture at M to the RGB register at E is half a dot of fabric", `${(HALF - FPGA_TSU_IN).toFixed(1)} ns`)

/* -- 5. the total ------------------------------------------------------- */

const BOM = [
  { ref: "U1", part: FPGA.part },
  { ref: "U2", part: SSRAM.part },
  { ref: "U3", part: "SN74CBTD16210" },
  { ref: "U4", part: "SN74CBTD3384" },
]
const plan = readFileSync(join(HW, "video6/docs/plan.md"), "utf8")
const m = plan.match(/video6 is \*\*(\d+) ICs\*\*/)
check(!!m && +m[1] === BOM.length, "plan.md's total is the parts list's", `${m ? m[1] : "none"} against ${BOM.length}`)
for (const b of BOM) check(plan.includes(b.part), `plan.md names ${b.part}`)

if (failures) { console.error(`${failures} failed`); process.exit(1) }
console.log("budget: all claims hold")
