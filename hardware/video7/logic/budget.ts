/* video7's budget - video3's register interface on an STM32H7B0RB.
 *   bun run video7/logic/budget.ts            (make -C hardware/video7 check)
 *
 * ⭐ THE QUESTION. video6 put video3 in an FPGA and kept it dot-exact. video7
 * gives that up: an STM32H7B0RB (LQFP64) answers video3's 32 registers and
 * its VRAM window in firmware, holds the framebuffer, the 64K palette and the
 * register file in its own SRAM, renders every mode into an RGB565 scan buffer
 * and lets its LCD-TFT controller (LTDC) put that on the R-2R ladders. One
 * ATF22V10C decodes the card and holds /WAIT until the firmware has answered.
 * Two ICs and a 3.3 V regulator (plan.md §0).
 *
 * ⭐ WHAT THIS CHECKS, against the datasheet and video3's own sources:
 *   - PINS: every pin of the assignment exists on the LQFP64, carries the
 *     LTDC function it is given, and is used once - read out of
 *     logic/lqfp64.json, which extract-pins.py takes out of DS13196 Table 7;
 *     every pin that can see 5 V is FT and not an `_a` (analog) pin; nothing
 *     from the backplane is on a TT pin;
 *   - THE DECODE: the GAL's REGSEL and VRAMSEL are v3host's, character for
 *     character, and every input video3_card.v takes reaches the GAL or the MCU;
 *   - THE GAL: its inputs and macrocells fit an ATF22V10C;
 *   - MEMORY: VRAM, the scan buffer, the palette and the register file fit
 *     the H7B0's SRAM regions, each where the master that needs it can reach;
 *   - CLOCKS: CLK25 as the HSE input, and exact PLL settings for the pixel
 *     clock and the core, inside DS13196 Table 45 and Table 53;
 *   - POWER: the MCU's datasheet maximum against the regulator;
 *   - and that plan.md's bold total and pin table are the ones here.
 *
 * ⚠ WHAT THIS DOES NOT DO: there is no firmware, so nothing here measures how
 * fast the bus handler answers, how much of the core the renderers take, or
 * whether the DMA2D does what plan.md §4 asks of it. plan.md §7 lists them.
 */
import { readFileSync } from "fs"
import { join } from "path"

let failures = 0
const check = (ok: boolean, claim: string, detail = "") => {
  if (!ok) { failures++; console.error(`FAIL  ${claim}${detail ? `  (${detail})` : ""}`) }
  else console.log(`ok    ${claim}${detail ? `  (${detail})` : ""}`)
}
const HW = join(import.meta.dir, "..", "..")
const read = (p: string) => readFileSync(join(HW, p), "utf8")

/* -- the datasheet's pin table ------------------------------------------- */

type Pin = { pin: number; name: string; type: string; io: string; functions: string[] }
const table: Pin[] = JSON.parse(read("video7/logic/lqfp64.json")).pins
const byName = new Map(table.map((p) => [p.name, p]))
const gpios = table.filter((p) => p.type === "I/O" && /^P[A-K]\d+$/.test(p.name))
check(table.length === 64, "the extracted table has all 64 LQFP64 pins", `${table.length}`)
check(gpios.length === 49, "and 49 GPIOs, as DS13196 Table 1 counts the STM32H7B0RBT", `${gpios.length}`)

/* -- the assignment (plan.md §3 is this table) ---------------------------- */

/* kind: what is on the other end, which decides what the pin must tolerate.
 *   ltdc  - an LTDC output to a ladder or the VGA connector (and, for the
 *           syncs, the backplane's raster timer, which only listens)
 *   bus5  - a backplane line some other part drives to 5 V
 *   gal5  - an ATF22V10C output, 5 V CMOS
 *   out   - an MCU output into a high-impedance input only
 *   od5   - open drain onto a backplane line pulled up to 5 V
 *   sys   - SWD, the clock input */
type Kind = "ltdc" | "bus5" | "gal5" | "out" | "od5" | "sys"
const A: [string, string, Kind, string?][] = [
  // pin     signal      kind     the function it needs
  ["PB0",  "R3",       "ltdc", "LCD_R3"], ["PA5",  "R4",       "ltdc", "LCD_R4"],
  ["PC0",  "R5",       "ltdc", "LCD_R5"], ["PB1",  "R6",       "ltdc", "LCD_R6"],
  ["PC4",  "R7",       "ltdc", "LCD_R7"],
  ["PA6",  "G2",       "ltdc", "LCD_G2"], ["PC9",  "G3",       "ltdc", "LCD_G3"],
  ["PB10", "G4",       "ltdc", "LCD_G4"], ["PC1",  "G5",       "ltdc", "LCD_G5"],
  ["PC7",  "G6",       "ltdc", "LCD_G6"], ["PB15", "G7",       "ltdc", "LCD_G7"],
  ["PA8",  "B3",       "ltdc", "LCD_B3"], ["PA10", "B4",       "ltdc", "LCD_B4"],
  ["PA3",  "B5",       "ltdc", "LCD_B5"], ["PA15", "B6",       "ltdc", "LCD_B6"],
  ["PD2",  "B7",       "ltdc", "LCD_B7"],
  ["PC6",  "HSYNC",    "ltdc", "LCD_HSYNC"], ["PA7", "VSYNC",  "ltdc", "LCD_VSYNC"],
  ["PB3",  "D0",       "bus5"], ["PB4",  "D1",       "bus5"], ["PB5",  "D2",       "bus5"],
  ["PB6",  "D3",       "bus5"], ["PB8",  "D4",       "bus5"], ["PB9",  "D5",       "bus5"],
  ["PB12", "D6",       "bus5"], ["PB13", "D7",       "bus5"],
  ["PC10", "A0",       "bus5"], ["PC11", "A1",       "bus5"], ["PC12", "A2",       "bus5"],
  ["PC13", "A3",       "bus5"], ["PC14", "A4",       "bus5"], ["PC15", "RW",       "bus5"],
  ["PA12", "E",        "bus5"], ["PA9",  "RESET",    "bus5"],
  ["PB14", "CSE",      "gal5"], ["PA11", "PORT",     "gal5"],
  ["PA4",  "ACK",      "out"],
  ["PH1",  "/IRQ",     "od5"],
  ["PH0",  "CLK25",    "bus5", "OSC_IN"],
  ["PA13", "SWDIO",    "sys", "SWDIO"], ["PA14", "SWCLK",    "sys", "SWCLK"],
]

const seen = new Set<string>()
for (const [pin, sig, kind, fn] of A) {
  const p = byName.get(pin)
  if (!p) { check(false, `${pin} (${sig}) is on the LQFP64`); continue }
  if (seen.has(pin)) check(false, `${pin} is assigned once`, sig)
  seen.add(pin)
  if (fn) check(p.functions.includes(fn), `${pin} pin ${p.pin} carries ${fn} for ${sig}`, p.io)
  const five = kind === "bus5" || kind === "gal5" || kind === "od5"
  if (five) check(p.io.startsWith("FT") && !/^FT_\w*a/.test(p.io),
    `${pin} (${sig}) sees 5 V, so it is FT and not an analog pin`, p.io)
}
const spare = gpios.filter((p) => !seen.has(p.name)).map((p) => p.name)
check(seen.size === A.length, "no pin is assigned twice", `${seen.size} pins`)
check(A.filter((a) => a[2] === "ltdc").length === 18, "RGB565 and both syncs: 18 LTDC pins")
check(A.every(([pin, , kind]) => !byName.get(pin)?.io.startsWith("TT") || kind === "ltdc" || kind === "out"),
  "the TT pins (3.3 V tolerant only) carry an LTDC output or ACK, never a 5 V line",
  A.filter(([pin]) => byName.get(pin)?.io.startsWith("TT")).map((a) => `${a[0]}=${a[1]}`).join(" "))
console.log(`      ${seen.size} of ${gpios.length} GPIOs used; spare: ${spare.join(" ")}`)

const plan = read("video7/docs/plan.md")
const planRows = [...plan.matchAll(/^\| `(P[A-K]\d+)` \| (\d+) \| `([^`]+)` \|/gm)].map((m) => [m[1], +m[2], m[3]] as const)
const want = A.map(([pin, sig]) => `${pin}:${byName.get(pin)?.pin}:${sig}`).sort()
const got = planRows.map(([pin, n, sig]) => `${pin}:${n}:${sig}`).sort()
check(JSON.stringify(want) === JSON.stringify(got), "plan.md §3's pin table is this assignment, pin numbers included",
  want.filter((w) => !got.includes(w)).concat(got.filter((g) => !want.includes(g)).map((g) => "plan.md has " + g)).join(", ") || `${got.length} rows`)

/* -- the decode: video3's, on the GAL ------------------------------------ */

const host = read("video3/logic/v3host.cpld.ts")
const REGSEL = host.match(/const REGSEL = "([^"]+)"/)?.[1]
const VRAMSEL = host.match(/const VRAMSEL = "([^"]+)"/)?.[1]
check(REGSEL === "IOSEL & A6 & A5", "v3host's REGSEL is IOSEL & A6 & A5: $FF60-$FF7F", `${REGSEL}`)
check(VRAMSEL === "!IOSEL & !IOPGH & A19 & !A20", "v3host's VRAMSEL is the VRAM window, !IOSEL & !IOPGH & A19 & !A20", `${VRAMSEL}`)

const GAL = {
  inputs: ["IOSEL", "IOPGH", "A5", "A6", "A19", "A20", "E", "ACK"],   // plus CLK25 on pin 1
  cells: [
    // name    registered  terms
    ["CSE",  false, [`${REGSEL} & E`, `${VRAMSEL} & E`]],
    ["PORT", false, [VRAMSEL!]],
    ["AK1",  true,  ["ACK"]],
    ["AK2",  true,  ["AK1"]],
    ["AK3",  true,  ["AK2"]],
    ["DONE", true,  ["E & DONE", "E & AK2 & !AK3", "E & !AK2 & AK3"]],
    ["WAIT", false, ["1"]],          // open drain: OE = CSE & !DONE
  ] as [string, boolean, string[]][],
}
check(GAL.inputs.length <= 11, "the GAL's inputs fit an ATF22V10C's 11 input pins beside the clock", `${GAL.inputs.length}`)
check(GAL.cells.length <= 10, "and its cells fit 10 macrocells", `${GAL.cells.length}`)
check(GAL.cells.every((c) => c[2].length <= 8), "and no cell needs more than 8 product terms")
check(GAL.inputs.length + 1 + GAL.cells.length <= 24 - 2, "and it is a 24-pin part", `${GAL.inputs.length + 1} in, ${GAL.cells.length} cells`)

const card = read("video3/sim/video3_card.v").replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "")
const ports = card.slice(card.indexOf("module video3_card"), card.indexOf(");"))
const ins = [...ports.matchAll(/input\s+wire\s+(?:\[(\d+):(\d+)\]\s+)?(\w+)/g)].map((m) => m[3])
const pa = [...new Set([...card.matchAll(/PA\[(\d+)\]/g)].map((m) => +m[1]))].sort((a, b) => a - b)
const reaches = new Set([...GAL.inputs, ...A.map((a) => a[1]), "CLK25"])
const need = [...ins.filter((n) => n !== "PA" && n !== "DIN"), ...pa.map((b) => `A${b}`), ...Array.from({ length: 8 }, (_, i) => `D${i}`)]
const missing = need.filter((n) => !reaches.has(n))
check(missing.length === 0, "every input video3_card.v takes reaches the GAL or the MCU", missing.join(" ") || need.join(" "))
check(["/IRQ", "HSYNC", "VSYNC"].every((s) => reaches.has(s)), "and /IRQ, HSYNC and VSYNC leave it; /WAIT is the GAL's")

/* -- memory -------------------------------------------------------------- */

const KB = 1024
const regions = {             // DS13196 Table 1, STM32H7B0xB
  axi: 1024 * KB,             // AXI SRAM: LTDC, DMA2D and the core
  ahb: 128 * KB,              // AHB SRAM, CD domain: DMA2D and the core
  dtcm: 128 * KB,             // core only
  itcm: 64 * KB,              // core only, instructions
  srd: 32 * KB,
}
const SCAN = 640 * 480 * 2    // RGB565, the LTDC's only buffer
const VRAM = 512 * KB         // video3's framebuffer
const PAL = 65536 * 2         // video3's palette, all of it
const RF = 16 * KB            // video3's register file, RFA14 low
check(regions.axi + regions.ahb + regions.dtcm + regions.itcm + regions.srd + 4 * KB === 1380 * KB,
  "the regions are DS13196's ~1.4 MB", `${(regions.axi + regions.ahb + regions.dtcm + regions.itcm + regions.srd + 4 * KB) / KB} KB with the backup SRAM`)
const vramAxi = regions.axi - SCAN
check(vramAxi > 0 && vramAxi % 1024 === 0, "the scan buffer and the first VRAM rows share AXI SRAM, split on a 1024-byte row",
  `scan ${SCAN}, VRAM rows 0-${vramAxi / 1024 - 1} (${vramAxi})`)
const vramAhb = VRAM - vramAxi
check(vramAhb + RF <= regions.ahb, "the remaining VRAM rows and the register file fit AHB SRAM",
  `rows ${vramAxi / 1024}-511 (${vramAhb}) + rf ${RF} = ${vramAhb + RF} of ${regions.ahb}`)
check(PAL <= regions.dtcm, "the 64K-entry palette fits DTCM, where only the core reads it", `${PAL} of ${regions.dtcm}`)

/* -- clocks -------------------------------------------------------------- */

const CLK25 = 25.175
check(CLK25 >= 4 && CLK25 <= 50, "CLK25 is a legal external HSE clock (DS13196 Table 45: 4-50 MHz)")
const pll = (m: number, n: number, d: number) => ({ ref: CLK25 / m, vco: CLK25 / m * n, out: CLK25 / m * n / d })
const pix = pll(5, 100, 20), core = pll(5, 111, 2)
const legal = (p: ReturnType<typeof pll>) => p.ref >= 2 && p.ref <= 16 && p.vco >= 128 && p.vco <= 560 && p.out <= 280
check(legal(pix) && Math.abs(pix.out - CLK25) < 1e-9, "PLL3: CLK25 / 5 x 100 / 20 is the pixel clock, exactly",
  `ref ${pix.ref.toFixed(3)}, VCO ${pix.vco.toFixed(1)}, ${pix.out.toFixed(3)} MHz`)
check(legal(core), "PLL1: CLK25 / 5 x 111 / 2 is the core", `VCO ${core.vco.toFixed(2)}, ${core.out.toFixed(2)} MHz of 280`)
check(pix.out <= 133, "the pixel clock is inside the LTDC's 133 MHz (DS13196 Table 110)")

/* -- power --------------------------------------------------------------- */

const mcuMax = 173            // mA, 280 MHz, all peripherals on, LDO, TJ 85 C (Table 32)
const galMax = 90             // mA, ATF22V10C, 5 V side - ASSUMED, not a datasheet here
const ladders = 3 * 20        // mA, three 75-ohm loads through the ladders' buffers, generous
const LDO = 500
check(mcuMax + ladders <= LDO * 0.6, "the 3.3 V load is well inside a 500 mA regulator", `${mcuMax + ladders} mA on 3.3 V, + ${galMax} mA on 5 V`)

/* -- the total ----------------------------------------------------------- */

const BOM = ["STM32H7B0RBT6", "ATF22V10C"]
const m = plan.match(/video7 is \*\*(\d+) ICs\*\*/)
check(!!m && +m[1] === BOM.length, "plan.md's total is the parts list's", `${m ? m[1] : "none"} against ${BOM.length}`)
for (const b of BOM) check(plan.includes(b), `plan.md names ${b}`)

if (failures) { console.error(`${failures} failed`); process.exit(1) }
console.log("budget: all claims hold")
