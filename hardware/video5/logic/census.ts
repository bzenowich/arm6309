/* video5's census - video3's fitted term lists, rebuilt out of catalogue
 * 74-series logic, cell by cell, with NO programmable logic and NO lookup
 * tables.
 *   bun run video5/logic/census.ts            (make -C hardware/video5 census)
 *
 * ⭐ THE QUESTION. video3 is 38 ICs, of which five are ATF1508AS and one is a
 * GAL22V10 (hardware/video3/docs/plan.md §13.1). video4 answered "what if the
 * programmable logic were SRAM lookup tables". video5 answers the older
 * question: what if it were GATES - the card a 1985 designer would have drawn.
 * Everything video3 does, video5 does, the sprite walker included.
 *
 * ⭐ THE INPUT IS THE FITTED DESIGN. Every cell of all six programmable parts
 * is read out of its `.cpld.ts` / `.jedec.ts` and assigned to exactly ONE
 * implementation: a register ('377), a counter ('163/'169), a shifter ('194),
 * a framebuffer-address mux, the strobe decoder ('154), an open-collector
 * output, the colour key ('688), or GATES. A cell nobody assigned fails, and
 * so does a cell assigned twice.
 *
 * ⭐ AND EVERY IMPLEMENTATION IS SIMULATED AGAINST THE CELL IT REPLACES:
 *   - a counter's or shifter's control pins (CLR, LD, ENP, U/D, S1:S0) and its
 *     data inputs are DERIVED from the cell equations - each input vector is
 *     classified as hold / count / clear / load / shift - minimised, and then
 *     a model of the '163/'169/'194 driven by those functions is run against
 *     the cells' own next-state equations;
 *   - a register is run as `EN ? D : Q` against its cell;
 *   - a mux is run port by port against its cell, high-impedance included;
 *   - every gate network is evaluated against the sum of products it
 *     implements, exhaustively up to 16 inputs and on 131,072 random vectors
 *     above that.
 * Functions are checked over FREE signals - a comb cell's inputs are taken as
 * independent - so an implementation that agrees here agrees in the machine
 * whatever the states the machine can reach.
 *
 * ⚠ WHAT THIS DOES NOT DO: place parts, route, or check fan-out. Timing is
 * reported as gate levels, not nanoseconds through a real netlist - plan.md §5.
 */
import { v3dot } from "../../video3/logic/v3dot.cpld"
import { v3scan } from "../../video3/logic/v3scan.cpld"
import { v3ptr } from "../../video3/logic/v3ptr.cpld"
import { v3host } from "../../video3/logic/v3host.cpld"
import { v3walk } from "../../video3/logic/v3walk.cpld"
import { v3laneDesign } from "../../video3/logic/v3lane.jedec"
import type { Cell } from "../../tools/gal/jedec/assemble"
import { CARDS } from "../../tools/place/parts"
import { readFileSync, writeFileSync } from "fs"
import { join } from "path"

let failures = 0
let quiet = false
const check = (ok: boolean, claim: string, detail = "") => {
  if (!ok) { failures++; console.error(`FAIL  ${claim}${detail ? `  (${detail})` : ""}`) }
  else if (!quiet) console.log(`ok    ${claim}`)
}

/* -- literals and sums of products ---------------------------------------- */

type Lit = { name: string; neg: boolean }
type Sop = Lit[][]
const lits = (t: string): Lit[] => t.trim() === "1" ? [] : t.split("&").map((s) => {
  const r = s.trim(); const neg = r.startsWith("!")
  return { name: (neg ? r.slice(1) : r).trim(), neg }
})
const sop = (e: string) => e.split("#").map((t) => t.trim()).filter((t) => t !== "")
const tieLow = (terms: string[], zero: Set<string>): string[] => terms
  .map(lits)
  .filter((ls) => !ls.some((l) => zero.has(l.name) && !l.neg))
  .map((ls) => ls.filter((l) => !zero.has(l.name)))
  .map((ls) => ls.length ? ls.map((l) => (l.neg ? "!" : "") + l.name).join(" & ") : "1")
const showSop = (f: Sop) => f.length === 0 ? "0" : f.some((p) => p.length === 0) ? "1"
  : f.map((p) => p.map((l) => (l.neg ? "!" : "") + l.name).join("&")).join(" # ")
const supportOf = (f: Sop) => [...new Set(f.flat().map((l) => l.name))]

/** compile a sum of products to 32-lane bit-parallel evaluation */
const compile = (f: Sop, idx: Map<string, number>): ((w: Int32Array) => number) => {
  if (f.length === 0) return () => 0
  const body = f.map((p) => p.length === 0 ? "-1" : "(" + p.map((l) => {
    const k = idx.get(l.name); if (k === undefined) throw new Error(`compile: ${l.name} unindexed`)
    return (l.neg ? "~" : "") + `w[${k}]`
  }).join("&") + ")").join("|")
  return new Function("w", `return (${body})|0`) as (w: Int32Array) => number
}
let seed = 12345
const rnd32 = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0 }

/* -- two-level minimisation with don't-cares ------------------------------ */

type Cube = { mask: number; val: number }
/** tt[m]: 0 off, 1 on, 2 don't care. Expand-and-cover, a few orders, best kept. */
function minimize(n: number, tt: Uint8Array): Cube[] {
  const N = 1 << n
  const on: number[] = []; let anyOff = false
  for (let m = 0; m < N; m++) { if (tt[m] === 1) on.push(m); else if (tt[m] === 0) anyOff = true }
  if (!on.length) return []
  if (!anyOff) return [{ mask: 0, val: 0 }]
  const full = N - 1
  const hasOff = (mask: number, val: number) => {
    const free = full & ~mask
    let s = free
    for (;;) { if (tt[val | s] === 0) return true; if (s === 0) return false; s = (s - 1) & free }
  }
  const each = (c: Cube, fn: (m: number) => void) => {
    const free = full & ~c.mask; let s = free
    for (;;) { fn(c.val | s); if (s === 0) return; s = (s - 1) & free }
  }
  const orders = [[...Array(n).keys()], [...Array(n).keys()].reverse()]
  const r = (() => { let x = 7; return () => ((x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) })()
  for (let k = 0; k < 4; k++) orders.push([...Array(n).keys()].sort(() => r() - 0.5))
  let best: Cube[] | undefined, bestCost = 1e9
  for (const order of orders) {
    const covered = new Uint8Array(N)
    const cubes: Cube[] = []
    for (const m of on) {
      if (covered[m]) continue
      let mask = full, val = m
      for (const v of order) {
        const nm = mask & ~(1 << v)
        if (!hasOff(nm, val & nm)) { mask = nm; val &= nm }
      }
      const c = { mask, val }
      cubes.push(c)
      each(c, (x) => { if (tt[x] === 1) covered[x] = 1 })
    }
    // irredundant: drop a cube whose on-minterms are all covered twice
    const cnt = new Uint16Array(N)
    for (const c of cubes) each(c, (x) => { if (tt[x] === 1) cnt[x]++ })
    const keep: Cube[] = []
    const byLits = [...cubes].sort((a, b) => popc(b.mask) - popc(a.mask))
    const dropped = new Set<Cube>()
    for (const c of byLits) {
      let redundant = true
      each(c, (x) => { if (tt[x] === 1 && cnt[x] < 2) redundant = false })
      if (redundant) { dropped.add(c); each(c, (x) => { if (tt[x] === 1) cnt[x]-- }) }
    }
    for (const c of cubes) if (!dropped.has(c)) keep.push(c)
    const cost = keep.reduce((s, c) => s + popc(c.mask) + 1, 0)
    if (cost < bestCost) { best = keep; bestCost = cost }
  }
  return best!
}
const popc = (x: number) => { let c = 0; while (x) { x &= x - 1; c++ } return c }
const cubesToSop = (cs: Cube[], vars: string[]): Sop =>
  cs.map((c) => vars.flatMap((v, k) => (c.mask >> k) & 1 ? [{ name: v, neg: ((c.val >> k) & 1) === 0 }] : []))

/* -- the intake ----------------------------------------------------------- */

interface V5Cell { id: string; part: string; name: string; registered: boolean; terms: string[]; oe?: string[] }
/** the broadcast bus: v3host and v3walk both drive it, and each part reads the
 *  bus - so a literal names the NET, not either driver */
const BUS = new Set(["REGWR", "RA0", "RA1", "RA2", "RA3", "RA4", "WSTB", "CPURF", "RFA1", "RFA2", "RFA3", "RFA4",
  ...[...Array(17)].map((_, k) => `FBA${k + 2}`)])
const RENAME: Record<string, string> = { SREGWR: "REGWR", SRA0: "RA0", SRA1: "RA1", SRA2: "RA2", SRA3: "RA3", SRA4: "RA4" }
const WALK_KEPT = new Set(["VBLQ", "IRQPEND", "IRQEN", "IRQN", "LDIRQACK", "LDCTRL", "KEY"])

type Feature = "T" | "F" | "S" | "W" | "C" | "H" | "P" | "K" | "X"
const FEATURES: Record<Feature, string> = {
  T: "raster timing & sync", F: "pixel fetch & scan address", S: "mouse sprite", W: "span writer & CPU VRAM port",
  C: "copyrect engine", H: "host interface", P: "palette & output", K: "sprite walker", X: "shared",
}

/* -- the blocks ----------------------------------------------------------- */

type Kind = "dup" | "decode" | "reg" | "regoe" | "seq" | "mux" | "od" | "key" | "gate"
type Chip = "163" | "169" | "194"
interface Block {
  kind: Kind; what: string; f: Feature
  data?: RegExp          // reg / seq: the literals that are data rather than control
  select?: RegExp        // mux: the literals that choose the port
  chip?: Chip            // seq
  cin?: string           // seq: the chain's carry-in, if it is not 1
}
const R = (what: string, f: Feature, data: RegExp = /^D\d$/): Block => ({ kind: "reg", what, f, data })
const Q = (what: string, f: Feature, chip: Chip, data?: RegExp, cin?: string): Block => ({ kind: "seq", what, f, chip, data, cin })
const G = (what: string, f: Feature): Block => ({ kind: "gate", what, f })
const BLOCKS: Record<string, Block> = {
  "g:htime":  G("horizontal timing - sync, active window, line and frame ticks", "T"),
  "g:vtime":  G("vertical timing - sync, blanking, line doubling, mode latch, the VBL interrupt", "T"),
  "g:sprite": G("the mouse sprite's hit, row and load decode", "S"),
  "g:fetch":  G("the slot arbiter and the display fetch's strobes", "F"),
  "g:ptr":    G("the span writer and copy engine's sequencing", "W"),
  "g:host":   G("the backplane: decode, /WAIT, the read prefetch, the palette commit, the column reload", "H"),
  "g:lane":   G("byte lanes, byte enables (was v3lane)", "W"),
  "g:walk":   G("the sprite walker's sequencer and its register-file addresses", "K"),

  decode: { kind: "decode", what: "register load strobes, REGWR & RA4..RA0 - two '154s", f: "H" },

  CTRL:   R("CTRL, with IRQEN at b6", "T"),
  HSCL:   R("HSCROLL low", "F"),
  HSCH:   R("HSCROLL high", "F"),
  VSCL:   R("VSCROLL low", "F"),
  VSCH:   R("VSCROLL high", "F"),
  TB:     R("TILEBASE", "F"),
  MB:     R("MAPBASE", "F"),
  SPRX:   R("SPRX", "S"),
  SPRY:   R("SPRY", "S"),
  SPRH:   R("SPRH - SPRX[9:8], SPRY[8], enable", "S"),
  CWID:   R("CWIDTH low", "C"),
  CCTRL:  R("CCTRL's CWIDTH[9:8]", "C"),
  WADV:   R("WADV", "W"),
  MAP:    R("the map byte, off the pixel bus", "F", /^PB\d$/),
  MAPA:   R("the attribute byte, off the pixel bus", "F", /^PA\d$/),
  MAPQ:   R("the map byte, a cell later", "F", /^MAP\d$/),
  ATQ:    R("the attribute, a cell later", "F", /^MAPA\d$/),
  ATO:    { kind: "regoe", what: "the attribute onto LUT A15..A8 (enable + 3-state)", f: "F", data: /^ATQ\d$/ },
  WL:     R("walker: the slot record's low byte", "K"),
  WB:     R("walker: the slot record's second byte", "K"),
  WCMD:   R("walker: the command's mode bits CMD6..4", "K"),

  DPC:   Q("dot phase DP1:DP0", "T", "163"),
  HCNT:  Q("slot counter HC7..HC0, 200 a line", "T", "163"),
  VCNT:  Q("line counter VC9..VC0", "T", "163"),
  SHC:   Q("sprite horizontal counter, loads ~SPRX", "S", "163", /^SX\d$/),
  SVC:   Q("sprite vertical counter, loads ~SPRY", "S", "163", /^SY\d$/),
  SR:    Q("sprite row counter", "S", "163"),
  SAX:   Q("scan address column, loads HSCROLL", "F", "163", /^HS\d$/),
  SAY:   Q("scan address row, loads VSCROLL", "F", "163", /^VS\d$/),
  MC:    Q("map column counter, loads HSCROLL[9:3]", "F", "163", /^HS\d$/),
  WC:    Q("WPTR column WC9..WC1 - host load, column reload, +1 or +2", "W", "163", /^D\d$/, "WADV2 # WC0"),
  WR:    Q("WPTR row", "W", "163", /^D\d$/),
  CC:    Q("CPTR column", "C", "163", /^D\d$/),
  CR:    Q("CPTR row", "C", "163", /^D\d$/),
  CWN:   Q("width counter - SPANLEN or CWIDTH (shared)", "C", "163", /^(D|CW)\d$/),
  CH:    Q("height counter", "C", "163", /^D\d$/),
  MS:    Q("span mask shifter, 9 bits", "W", "194", /^D\d$/),
  WCMDN: Q("walker: the slot count CMD3..0, counting down", "K", "169", /^D\d$/),
  WSC:   Q("walker: the size counter WS3..0, up and down", "K", "169", /^CMD[0-3]$/),
  WPY:   Q("walker: the record phase PY1:PY0, mod 3", "K", "163"),
  WPT:   Q("walker: the slot pointer PT2..0 - loads CMD, clears", "K", "163", /^CMD\d$/),
  WPS:   Q("walker: the record slot PS3..0", "K", "163", /^CMD\d$/),

  "mux:scan":   { kind: "mux", what: "FBA from the scan, map and glyph addresses", f: "F", select: /^(GMAP|MODE0|MODE1)$/ },
  "mux:sprite": { kind: "mux", what: "FBA5..FBA2 from the sprite row", f: "S", select: /^$/ },
  "mux:ptr":    { kind: "mux", what: "FBA and the lane from WPTR or CPTR", f: "W", select: /^CRDSEL$/ },

  od:  { kind: "od", what: "/WAIT and /IRQ - open-collector '06", f: "H" },
  key: { kind: "key", what: "the colour key: D7..D0 = 0 - '688", f: "C" },
}

const RULES: [RegExp, RegExp, string][] = [
  [/^v3walk$/, /^LDCTRL$/, "dup:v3dot.LDCTRL"],
  [/./, /^LD(CTRL|HSL|HSH|VSL|VSH|SPRX|SPRY|SPRH|PIDXL|PIDXH|PDATL|TB|MB|WP0|WP1|WP2|WADV|CP0|CP1|CP2|CW|CH|CCTRL|IRQACK)$/, "decode"],
  [/^v3dot$/, /^LDPDATH$/, "decode"],
  // v3dot
  [/^v3dot$/, /^DP[01]$/, "DPC"],
  [/^v3dot$/, /^HC\d$/, "HCNT"],
  [/^v3dot$/, /^VC\d$/, "VCNT"],
  [/^v3dot$/, /^CT\d$/, "CTRL"],
  [/^v3dot$/, /^HS[01]$/, "HSCL"],
  [/^v3dot$/, /^HS2$/, "dup:v3scan.HS2"],
  [/^v3dot$/, /^S[XY]\d$/, "@sprreg"],
  [/^v3dot$/, /^SPREN$/, "SPRH"],
  [/^v3dot$/, /^SHC\d$/, "SHC"],
  [/^v3dot$/, /^SVC\d$/, "SVC"],
  [/^v3dot$/, /^SR\d$/, "SR"],
  [/^v3dot$/, /^FBA\d+$/, "mux:sprite"],
  [/^v3dot$/, /^(SHQ|SVQ|SPRVHIT|SPRHIT|SPRROW|SPRACT|SPRSH|SPRLD|SPRA[01])$/, "g:sprite"],
  [/^v3dot$/, /^(MRQ|MAPREQ|GMAP|GRD|GCPY|GSPN|FBOEPTR|PIXOE|ATOE|PIDXOE|SPRAOE|MWIN|VMODE0|MODE0|MODE1|WM0|WM1)$/, "g:fetch"],
  [/^v3dot$/, /^(VSYNC|VBLANKRAW|VTC|VBLANK|VACTIVE|VLOAD|ROWADV|DBLHOLD|M0|BLANK|BD1|OMR)$/, "g:vtime"],
  [/^v3dot$/, /^(HSYNC|HSCLR|ACTIVE|ACLR|HLAST|HLOAD|SLOTTICK|LINETICK|FRAMEEND|HBLANK|SPARE|HSLD|HSL[01])$/, "g:htime"],
  // v3scan
  [/^v3scan$/, /^HS[2-7]$/, "HSCL"],
  [/^v3scan$/, /^HS[89]$/, "HSCH"],
  [/^v3scan$/, /^VS[0-7]$/, "VSCL"],
  [/^v3scan$/, /^VS8$/, "VSCH"],
  [/^v3scan$/, /^TB\d$/, "TB"],
  [/^v3scan$/, /^MB\d$/, "MB"],
  [/^v3scan$/, /^MAP\d$/, "MAP"],
  [/^v3scan$/, /^MAPA\d$/, "MAPA"],
  [/^v3scan$/, /^MAPQ\d$/, "MAPQ"],
  [/^v3scan$/, /^ATQ\d$/, "ATQ"],
  [/^v3scan$/, /^ATO\d$/, "ATO"],
  [/^v3scan$/, /^MC\d$/, "MC"],
  [/^v3scan$/, /^SA[2-9]$/, "SAX"],
  [/^v3scan$/, /^SA1\d$/, "SAY"],
  [/^v3scan$/, /^FBA\d+$/, "mux:scan"],
  [/^v3scan$/, /^GMAP$/, "dup:v3dot.GMAP"],
  [/^v3scan$/, /./, "g:fetch"],
  // v3ptr
  [/^v3ptr$/, /^WC0$/, "g:ptr"],
  [/^v3ptr$/, /^WC\d$/, "WC"],
  [/^v3ptr$/, /^WR\d$/, "WR"],
  [/^v3ptr$/, /^CC\d$/, "CC"],
  [/^v3ptr$/, /^CR\d$/, "CR"],
  [/^v3ptr$/, /^CW[0-7]$/, "CWID"],
  [/^v3ptr$/, /^CW[89]$/, "CCTRL"],
  [/^v3ptr$/, /^CWN\d$/, "CWN"],
  [/^v3ptr$/, /^CH\d$/, "CH"],
  [/^v3ptr$/, /^MS\d$/, "MS"],
  [/^v3ptr$/, /^WADV\d$/, "WADV"],
  [/^v3ptr$/, /^(FBA\d+|LANE[01])$/, "mux:ptr"],
  [/^v3ptr$/, /./, "g:ptr"],
  // v3host
  [/^v3host$/, /^WAITN$/, "od"],
  [/^v3host$/, /./, "g:host"],
  // v3lane
  [/^v3lane$/, /./, "g:lane"],
  // v3walk
  [/^v3walk$/, /^KEY$/, "key"],
  [/^v3walk$/, /^IRQEN$/, "CTRL"],
  [/^v3walk$/, /^(VBLQ|IRQPEND)$/, "g:vtime"],
  [/^v3walk$/, /^IRQN$/, "od"],
  [/^v3walk$/, /^L\d$/, "WL"],
  [/^v3walk$/, /^B\d$/, "WB"],
  [/^v3walk$/, /^CMD[0-3]$/, "WCMDN"],
  [/^v3walk$/, /^CMD[4-6]$/, "WCMD"],
  [/^v3walk$/, /^PT\d$/, "WPT"],
  [/^v3walk$/, /^WS\d$/, "WSC"],
  [/^v3walk$/, /^PY\d$/, "WPY"],
  [/^v3walk$/, /^PS\d$/, "WPS"],
  [/^v3walk$/, /./, "g:walk"],
]

/* a gate cell's feature, where it is not its domain's */
const CELL_FEATURE: [RegExp, RegExp, Feature][] = [
  [/^v3(ptr|host|dot)$/, /^(GOQ|CBUSY|CEOR|CHLAST|CTICK|CPH|CRDSEL|CSTEP|CROWADV|CWLOAD|CDONE|RCPY|CRLD|GCPY)$/, "C"],
  [/^v3host$/, /^(PDQ|PDGO|PPEND|PS[0-2]|PALTURN|PBUSY|LUTWE|PWCK)$/, "P"],
  [/^v3dot$/, /^(PIXOE|ATOE|PIDXOE|SPRAOE|BD1|OMR|BLANK)$/, "P"],
  [/^v3host$/, /^WAITN$/, "H"],
  [/^v3walk$/, /^IRQN$/, "T"],
]

/* video3's discrete parts, kept whole, and the feature each serves */
const KEPT_FEATURE: [RegExp, Feature][] = [
  [/^AS6C8016/, "X"], [/IS61C6416/, "P"], [/regfile/, "W"], [/574 fetch/, "F"], [/153/, "F"], [/574 index/, "F"],
  [/273/, "P"], [/PIDX/, "P"], [/PDAT/, "P"], [/pw-data/, "W"], [/rdbk/, "H"], [/vread/, "W"], [/VSTAT/, "H"],
  [/fanout/, "T"], [/165/, "S"], [/245 lane/, "W"],
]
const kept = CARDS.video3.parts.filter((p) => p.counted && p.kind !== "pld")
  .map((p) => ({ label: p.label, qty: p.qty, f: (KEPT_FEATURE.find(([re]) => re.test(p.label))?.[1] ?? "X") as Feature }))
const keptN = kept.reduce((s, p) => s + p.qty, 0)

/* -- one evaluation of the card ------------------------------------------- */

interface Cfg { walker: boolean; fet: boolean; abt: boolean; widebus: boolean; extract: boolean; final: boolean }
interface Row { block: string; what: string; part: string; n: number; note?: string; f: Partial<Record<Feature, number>> }
interface SeqPkg { block: string; bits: string[]; fns: { pin: string; f: Sop }[] }
interface Result {
  cfg: Cfg; rows: Row[]; total: number; cells: V5Cell[]; gone: string[]
  gates: { part: string; n: number; slots: number; used: number }[]; gateFns: number; products: number; extracted: number
  depth: { all: number; fast: number; chain: string[]; over: number; overList: string[]; hist: number[] }
  seq: SeqPkg[]; verified: { fns: number; vectors: number }; perFeature: Record<Feature, number>
}

function run(cfg: Cfg): Result {
  const say = (ok: boolean, claim: string, detail = "") => {
    if (cfg.final) check(ok, claim, detail)
    else if (!ok) check(false, `[${cfg.walker ? "" : "no walker, "}${cfg.fet ? "fet" : "catalogue"}] ${claim}`, detail)
  }
  const ZERO = cfg.walker ? new Set<string>() : new Set(["WALK", "WKEY"])
  const cells: V5Cell[] = []
  const gone: string[] = []
  const take = (part: string, list: Cell[], keep: (c: Cell) => boolean = () => true) => {
    for (const c of list) {
      if (!keep(c)) { gone.push(`${part}.${c.name}`); continue }
      const ren = (t: string) => t.replace(/\b(SREGWR|SRA[0-4])\b/g, (m) => RENAME[m])
      const terms = tieLow(c.terms.map(ren), ZERO)
      let oe: string[] | undefined
      if (c.oe !== undefined) {
        oe = tieLow(sop(ren(c.oe)), ZERO)
        if (oe.includes("1")) oe = undefined
      }
      if (terms.length === 0 && c.oe === undefined) { gone.push(`${part}.${c.name}`); continue }
      if (c.oe !== undefined && oe !== undefined && oe.length === 0) { gone.push(`${part}.${c.name}`); continue }
      cells.push({ id: `${part}.${c.name}`, part, name: c.name, registered: !!c.registered, terms, oe })
    }
  }
  take("v3dot", v3dot.cells)
  take("v3scan", v3scan.cells)
  take("v3ptr", v3ptr.cells)
  take("v3host", v3host.cells)
  take("v3lane", v3laneDesign.cells)
  take("v3walk", v3walk.cells, cfg.walker ? () => true : (c) => WALK_KEPT.has(c.name))

  const byId = new Map(cells.map((c) => [c.id, c]))
  const producer = (part: string, name: string): V5Cell | undefined => {
    const own = byId.get(`${part}.${name}`)
    if (own) return own
    const any = cells.filter((c) => c.name === name)
    return any.length === 1 ? any[0] : undefined
  }

  /* -- assignment -- */
  const special = (c: V5Cell, tag: string): string => {
    if (tag === "@sprreg") {
      const ld = c.terms.flatMap(lits).find((l) => /^LDSPR[XYH]$/.test(l.name))?.name
      return ld === "LDSPRX" ? "SPRX" : ld === "LDSPRY" ? "SPRY" : "SPRH"
    }
    return tag
  }
  const blockOf = new Map<string, string>()
  const firstOf = new Map<string, V5Cell>()
  for (const c of cells) {
    const k = `${c.name}|${c.registered}|${c.terms.join("#")}|${(c.oe ?? []).join("#")}`
    const f = firstOf.get(k)
    if (f && f.part !== c.part && !BUS.has(c.name)) { blockOf.set(c.id, `dup:${f.id}`); continue }
    firstOf.set(k, c)
    const hit = RULES.find(([p, n]) => p.test(c.part) && n.test(c.name))
    if (hit) blockOf.set(c.id, special(c, hit[2]))
  }
  const unassigned = cells.filter((c) => !blockOf.has(c.id)).map((c) => c.id)
  say(unassigned.length === 0, `every one of the ${cells.length} cells is assigned to exactly one block`, unassigned.join(" "))
  const members = (b: string) => cells.filter((c) => blockOf.get(c.id) === b)

  /* -- signal names: a literal names a NET -- */
  const collide = new Set<string>()
  { const seen = new Map<string, string>()
    for (const c of cells) {
      if (BUS.has(c.name) || blockOf.get(c.id)!.startsWith("dup:")) continue
      if (seen.has(c.name) && seen.get(c.name) !== c.part) collide.add(c.name)
      seen.set(c.name, c.part)
    } }
  const ambiguous: string[] = []
  const key = (part: string, name: string): string => {
    if (BUS.has(name)) return name
    let p = producer(part, name)
    if (!p) {
      if (cells.some((c) => c.name === name)) ambiguous.push(`${part}:${name}`)
      return name
    }
    const b = blockOf.get(p.id)!
    if (b.startsWith("dup:")) p = byId.get(b.slice(4))!
    return collide.has(p.name) ? `${p.name}@${p.part.slice(2)}` : p.name
  }
  const keyOf = (c: V5Cell) => key(c.part, c.name)
  const sopOf = (c: V5Cell, terms = c.terms): Sop => terms.map((t) => lits(t).map((l) => ({ name: key(c.part, l.name), neg: l.neg })))
  const exprSop = (part: string, e: string): Sop => sop(e).map((t) => lits(t).map((l) => ({ name: key(part, l.name), neg: l.neg })))
  cells.forEach((c) => [...c.terms, ...(c.oe ?? [])].forEach((t) => lits(t).forEach((l) => key(c.part, l.name))))
  say(ambiguous.length === 0, "every literal names one net - its own part's cell, the only cell of that name, a bus net or a pin", [...new Set(ambiguous)].join(" "))
  const featureOfCell = (c: V5Cell): Feature =>
    CELL_FEATURE.find(([p, n]) => p.test(c.part) && n.test(c.name))?.[2] ?? BLOCKS[blockOf.get(c.id)!]?.f ?? "X"

  /* -- what the gates must make: every function, with its feature -- */
  interface Fn { id: string; f: Feature; sop: Sop; out?: string; group?: string }
  const fns: Fn[] = []
  const used = new Map<string, number>()
  const addFn = (id0: string, f: Feature, s: Sop, out?: string) => {
    const n = used.get(id0) ?? 0; used.set(id0, n + 1)
    const id = n ? `${id0}#${n}` : id0
    fns.push({ id, f, sop: s, out }); return id
  }

  /* a verification helper: two functions of named signals agree */
  let verFns = 0, verVecs = 0
  const agree = (vars: string[], a: (w: Int32Array) => number, b: (w: Int32Array) => number, mask: (w: Int32Array) => number = () => -1): boolean => {
    const n = vars.length
    const w = new Int32Array(n)
    verFns++
    if (n <= 16) {
      const N = 1 << n
      for (let base = 0; base < N; base += 32) {
        for (let k = 0; k < n; k++) {
          let word = 0
          for (let lane = 0; lane < 32; lane++) { const m = base + lane; if (m < N && (m >> k) & 1) word |= 1 << lane }
          w[k] = word
        }
        const valid = N - base >= 32 ? -1 : (1 << (N - base)) - 1
        verVecs += Math.min(32, N - base)
        if (((a(w) ^ b(w)) & mask(w) & valid) !== 0) return false
      }
      return true
    }
    for (let it = 0; it < 4096; it++) {
      for (let k = 0; k < n; k++) w[k] = rnd32()
      verVecs += 32
      if (((a(w) ^ b(w)) & mask(w)) !== 0) return false
    }
    return true
  }

  const rows: Row[] = []
  const row = (block: string, what: string, part: string, n: number, f: Partial<Record<Feature, number>>, note?: string) => {
    if (n > 0) rows.push({ block, what, part, n, note, f })
  }
  const one = (f: Feature, n: number): Partial<Record<Feature, number>> => ({ [f]: n })

  /* -- dup: compared with every combinational cell expanded down to
   *    registers and pins, since two parts may name the same net by
   *    different routes (GMAP is SPARE & MAPREQ in one and MRQ & !DP1 in the other) -- */
  const combOf = (part: string, name: string): V5Cell | undefined => {
    if (BUS.has(name)) return undefined
    let p = producer(part, name)
    if (!p) return undefined
    const b = blockOf.get(p.id)!
    if (b.startsWith("dup:")) p = byId.get(b.slice(4))!
    return p.registered || p.oe ? undefined : p
  }
  const leaves = (c: V5Cell, terms: string[], acc: Set<string>, depth = 0) => {
    if (depth > 16) throw new Error(`leaves: loop at ${c.id}`)
    for (const t of terms) for (const l of lits(t)) {
      const d = combOf(c.part, l.name)
      if (d) leaves(d, d.terms, acc, depth + 1); else acc.add(key(c.part, l.name))
    }
  }
  const deep = (c: V5Cell, terms: string[], idx: Map<string, number>): ((w: Int32Array) => number) => {
    const ps = terms.map((t) => lits(t).map((l) => {
      const d = combOf(c.part, l.name)
      const f = d ? deep(d, d.terms, idx) : ((k) => (w: Int32Array) => w[k])(idx.get(key(c.part, l.name))!)
      return l.neg ? (w: Int32Array) => ~f(w) : f
    }))
    return (w) => ps.reduce((a, p) => a | p.reduce((x, f) => x & f(w), -1), 0)
  }
  for (const [id, b] of blockOf) if (b.startsWith("dup:")) {
    const c = byId.get(id)!, t = byId.get(b.slice(4))
    let ok = !!t && t.registered === c.registered
    if (ok) {
      const acc = new Set<string>(); leaves(c, c.terms, acc); leaves(t!, t!.terms, acc)
      const vars = [...acc]; const idx = new Map(vars.map((v, k) => [v, k]))
      ok = agree(vars, deep(c, c.terms, idx), deep(t!, t!.terms, idx))
    }
    say(ok, `${id} computes the same function as ${b.slice(4)}, so one implementation serves both`)
  }

  /* -- decode: two '154s, enabled by REGWR & !RA4 and REGWR & RA4 -- */
  { const m = members("decode")
    const bad = m.filter((c) => c.registered || c.terms.length !== 1 || !lits(c.terms[0]).every((l) => /^(REGWR|RA[0-4])$/.test(l.name)) ||
      lits(c.terms[0]).length !== 6)
    say(bad.length === 0, `the ${m.length} strobes are each REGWR & a full RA4..RA0 match - one '154 output each`, bad.map((c) => c.id).join(" "))
    const strobes = new Set(m.map((c) => keyOf(c))).size
    addFn("decode.ENLO", "H", [[{ name: "REGWR", neg: false }, { name: "RA4", neg: true }]])
    addFn("decode.ENHI", "H", [[{ name: "REGWR", neg: false }, { name: "RA4", neg: false }]])
    row("decode", BLOCKS.decode.what, "74HCT154", 2, one("H", 2), `${strobes} strobes`)
  }

  /* -- registers: '377 (or '823 with output enable), checked as EN ? D : Q -- */
  interface RegGroup { block: string; en: Sop; bits: number; oe?: Sop; f: Feature }
  const regGroups: RegGroup[] = []
  for (const [b, blk] of Object.entries(BLOCKS)) if (blk.kind === "reg" || blk.kind === "regoe") {
    const m = members(b)
    if (!m.length) { say(!cfg.walker || !cfg.final ? true : false, `register block ${b} has cells`); continue }
    const groups = new Map<string, RegGroup>()
    const bad: string[] = []
    for (const c of m) {
      const L = sopOf(c)
      const self = keyOf(c)
      const load = L.filter((t) => !t.some((l) => l.name === self))
      const dl = load.length === 1 ? load[0].filter((l) => blk.data!.test(l.name)) : []
      if (!c.registered || load.length !== 1 || dl.length !== 1) { bad.push(c.id); continue }
      const en = load[0].filter((l) => !blk.data!.test(l.name))
      const enS: Sop = [en]
      const d = dl[0]
      // the register's behaviour, against the cell
      const vars = [...new Set([...supportOf(L), ...en.map((l) => l.name), d.name, self])]
      const idx = new Map(vars.map((v, k) => [v, k]))
      const fe = compile(enS, idx), cell = compile(L, idx)
      const di = idx.get(d.name)!, qi = idx.get(self)!
      const model = (w: Int32Array) => { const e = fe(w); const dv = d.neg ? ~w[di] : w[di]; return (e & dv) | (~e & w[qi]) }
      if (!agree(vars, model, cell)) { bad.push(`${c.id}(behaviour)`); continue }
      const k = showSop(enS) + "|" + (c.oe ?? []).join("#")
      if (!groups.has(k)) groups.set(k, { block: b, en: enS, bits: 0, oe: c.oe ? sopOf(c, c.oe) : undefined, f: blk.f })
      groups.get(k)!.bits++
    }
    say(bad.length === 0, `${b}: every bit runs as EN ? D : Q against its cell, with D from ${blk.data}`, bad.join(" "))
    for (const g of groups.values()) {
      regGroups.push(g)
      if (g.en[0].length > 1 || g.en[0].some((l) => l.neg)) addFn(`${b}.EN`, blk.f, g.en)
      if (g.oe) addFn(`${b}.OE`, blk.f, g.oe)
    }
  }

  /* -- counters and shifters: derive the control pins from the cells -- */
  const seqOut: SeqPkg[] = []
  const seqRows: { block: string; chip: Chip; packages: number; bits: number; split: number[]; groups: number[] }[] = []
  const seqFns: Fn[] = []
  for (const [b, blk] of Object.entries(BLOCKS)) if (blk.kind === "seq") {
    const m = members(b).sort((x, y) => Number(x.name.match(/\d+$/)![0]) - Number(y.name.match(/\d+$/)![0]))
    if (!m.length) continue
    const chain = m.map((c) => keyOf(c))
    const part = m[0].part
    const cinSop: Sop = blk.cin ? exprSop(part, blk.cin) : [[]]
    const isData = (n: string) => !!blk.data && blk.data.test(n.replace(/@.*/, "")) && !chain.includes(n)
    const bad: string[] = []
    m.forEach((c) => { if (!c.registered) bad.push(c.id) })
    say(bad.length === 0, `${b}: every bit is registered`, bad.join(" "))

    /** classify and derive one package of chain bits [lo, hi) */
    const memo = new Map<string, { cost: number; fns: { pin: string; f: Sop }[]; ok: boolean; why?: string }>()
    const derive = (lo: number, hi: number) => {
      const mk = `${lo}-${hi}`
      if (memo.has(mk)) return memo.get(mk)!
      const pc = m.slice(lo, hi)
      const ps = pc.map((c) => sopOf(c))
      const sup = new Set([...ps.flatMap(supportOf), ...supportOf(cinSop)])
      for (let i = 0; i < Math.min(hi + 1, chain.length); i++) sup.add(chain[i])
      const data = [...sup].filter(isData).sort()
      const V = [...sup].filter((n) => !isData(n)).sort()
      const n = V.length
      if (n > (hi - lo > 4 ? 18 : 20)) { const r = { cost: 1e9, fns: [], ok: false, why: `${n} control inputs` }; memo.set(mk, r); return r }
      const idx = new Map([...V, ...data].map((v, k) => [v, k]))
      const nf = ps.map((s) => compile(s, idx))
      const cinF = compile(cinSop, idx)
      const w = new Int32Array(V.length + data.length)
      const N = 1 << n
      const width = hi - lo
      const vIdx = chain.map((k) => V.indexOf(k))
      // sources a bit can load: itself, 0, 1, a data literal either sense
      const SRC: { name: string; lane: (w: Int32Array, bit: number) => number }[] = [
        { name: "self", lane: (w2, bit) => w2[idx.get(chain[bit])!] },
        { name: "0", lane: () => 0 }, { name: "1", lane: () => -1 },
        ...data.flatMap((d) => [{ name: d, lane: (w2: Int32Array) => w2[idx.get(d)!] }, { name: "!" + d, lane: (w2: Int32Array) => ~w2[idx.get(d)!] }]),
      ]
      // per vector: which ops fit, and per bit which load sources fit
      const OPS = blk.chip === "194" ? ["HOLD", "DN", "UP", "LD"] : blk.chip === "169" ? ["HOLD", "INC", "DEC", "LD"] : ["HOLD", "INC", "CLR", "LD"]
      const fit = new Uint8Array(N)
      const srcFit = [...Array(width)].map(() => new Uint32Array(N))
      const serFit = new Uint32Array(N)      // '194: the serial input's source
      for (let v = 0; v < N; v++) {
        for (let k = 0; k < n; k++) w[k] = (v >> k) & 1 ? -1 : 0
        let fm = 0b1111
        const sf = new Array(width).fill((1 << SRC.length) - 1)
        let ser = (1 << SRC.length) - 1
        const C = (i: number) => vIdx[i] >= 0 ? ((v >> vIdx[i]) & 1) : 0
        for (let rep = 0; rep < 3; rep++) {
          for (let k = 0; k < data.length; k++) w[n + k] = rnd32()
          const Nl = nf.map((f) => f(w))
          const cin = cinF(w)
          let carry = cin, borrow = -1
          for (let i = 0; i < lo; i++) { carry &= C(i) ? -1 : 0; borrow &= C(i) ? 0 : -1 }
          // HOLD
          if (!Nl.every((x, i) => x === (C(lo + i) ? -1 : 0))) fm &= ~1
          if (blk.chip === "194") {
            // DN: bit i takes bit i+1; the chain's top takes a source
            let ok = true
            for (let i = 0; i < width; i++) {
              const g = lo + i
              if (g + 1 < chain.length) { if (Nl[i] !== (C(g + 1) ? -1 : 0)) ok = false }
              else { let s = 0; SRC.forEach((src, k) => { if (src.name !== "self" && src.lane(w, g) === Nl[i]) s |= 1 << k }); ser &= s; if (!s) ok = false }
            }
            if (!ok) fm &= ~2
            ok = true
            for (let i = 0; i < width; i++) {
              const g = lo + i
              if (g > 0) { if (Nl[i] !== (C(g - 1) ? -1 : 0)) ok = false } else ok = false
            }
            if (!ok) fm &= ~4
          } else {
            // INC: + carry; DEC: - borrow ('169) or CLR ('163)
            let t = carry, inc = true
            for (let i = 0; i < width; i++) {
              const c = C(lo + i) ? -1 : 0
              if (Nl[i] !== (c ^ t)) inc = false
              t &= c
            }
            if (!inc) fm &= ~2
            if (blk.chip === "169") {
              let t2 = borrow, dec = true
              for (let i = 0; i < width; i++) {
                const c = C(lo + i) ? -1 : 0
                if (Nl[i] !== (c ^ t2)) dec = false
                t2 &= ~c
              }
              if (!dec) fm &= ~4
            } else if (!Nl.every((x) => x === 0)) fm &= ~4
          }
          for (let i = 0; i < width; i++) {
            let s = 0
            SRC.forEach((src, k) => { if (src.lane(w, lo + i) === Nl[i]) s |= 1 << k })
            sf[i] &= s
          }
        }
        if (sf.some((s) => s === 0)) fm &= ~8
        fit[v] = fm
        for (let i = 0; i < width; i++) srcFit[i][v] = sf[i]
        serFit[v] = ser
      }
      // choose the op per vector, as on / off / don't-care per control pin
      const pins: Record<string, Uint8Array> = {}
      const P = (name: string) => (pins[name] ??= new Uint8Array(N).fill(2))
      const ldVec = new Uint8Array(N), serVec = new Uint8Array(N)
      let failV = -1
      for (let v = 0; v < N; v++) {
        const f = fit[v]
        const has = (op: string) => ((f >> OPS.indexOf(op)) & 1) === 1
        if (blk.chip === "163") {
          if (has("HOLD") || has("INC")) { P("CLR")[v] = 0; P("LD")[v] = 0; P("ENP")[v] = has("HOLD") && has("INC") ? 2 : has("INC") ? 1 : 0 }
          else if (has("CLR")) { P("CLR")[v] = 1 }
          else if (has("LD")) { P("CLR")[v] = 0; P("LD")[v] = 1; ldVec[v] = 1 }
          else { failV = v; break }
        } else if (blk.chip === "169") {
          if (has("HOLD") || has("INC") || has("DEC")) {
            P("LD")[v] = 0
            P("ENP")[v] = has("HOLD") ? (has("INC") || has("DEC") ? 2 : 0) : 1
            P("UD")[v] = has("INC") && has("DEC") ? 2 : has("INC") ? 1 : has("DEC") ? 0 : 2
          } else if (has("LD")) { P("LD")[v] = 1; ldVec[v] = 1 }
          else { failV = v; break }
        } else {
          // '194: S1 S0 = 00 hold, 01 up (shift right), 10 down (shift left), 11 load
          const allowed: number[] = []
          if (has("HOLD")) allowed.push(0b00)
          if (has("UP")) allowed.push(0b01)
          if (has("DN")) allowed.push(0b10)
          if (has("LD")) allowed.push(0b11)
          if (!allowed.length) { failV = v; break }
          let pick: number
          if (allowed.length >= 2 && allowed.includes(0) && (allowed.includes(1) || allowed.includes(2)) && !(allowed.includes(1) && allowed.includes(2))) {
            const other = allowed.includes(1) ? 1 : 2
            P("S1")[v] = other === 2 ? 2 : 0; P("S0")[v] = other === 1 ? 2 : 0; pick = 0
          } else { pick = allowed[0]; P("S1")[v] = pick >> 1; P("S0")[v] = pick & 1 }
          if (pick === 0b11) ldVec[v] = 1
          if (pick === 0b10 || (P("S1")[v] === 2)) serVec[v] = 1
        }
      }
      if (failV >= 0) {
        const r = { cost: 1e9, fns: [], ok: false, why: `no ${blk.chip} op fits at ${V.map((x, k) => `${x}=${(failV >> k) & 1}`).join(",")}` }
        memo.set(mk, r); return r
      }
      const out: { pin: string; f: Sop }[] = []
      const hit = (cs: Cube[], v: number) => cs.some((c) => (v & c.mask) === c.val)
      if (blk.chip === "194") for (const [pin, tt] of Object.entries(pins)) out.push({ pin, f: cubesToSop(minimize(n, tt), V) })
      else {
        // ⭐ one pin at a time, highest priority first, each taking the
        // previous pins' answers as don't-cares: CLR is on only where nothing
        // else fits and free wherever clearing is also right, so a terminal
        // count is a terminal count and not "everything but all ones"
        const has = (v: number, op: string) => ((fit[v] >> OPS.indexOf(op)) & 1) === 1
        const soft = (v: number) => has(v, "HOLD") || has(v, "INC") || (blk.chip === "169" && has(v, "DEC"))
        let clr: Cube[] = []
        if (blk.chip === "163") {
          const tt = new Uint8Array(N)
          for (let v = 0; v < N; v++) tt[v] = !has(v, "CLR") ? 0 : soft(v) ? 2 : 1
          clr = minimize(n, tt); out.push({ pin: "CLR", f: cubesToSop(clr, V) })
        }
        const tl = new Uint8Array(N)
        for (let v = 0; v < N; v++) tl[v] = hit(clr, v) ? 2 : !has(v, "LD") || soft(v) ? 0 : 1
        const ld = minimize(n, tl); out.push({ pin: "LD", f: cubesToSop(ld, V) })
        const te = new Uint8Array(N), tu = new Uint8Array(N)
        for (let v = 0; v < N; v++) {
          ldVec[v] = !hit(clr, v) && hit(ld, v) ? 1 : 0
          if (hit(clr, v) || hit(ld, v)) { te[v] = 2; tu[v] = 2; continue }
          const up = has(v, "INC"), dn = blk.chip === "169" && has(v, "DEC")
          te[v] = has(v, "HOLD") ? (up || dn ? 2 : 0) : 1
          tu[v] = up && dn ? 2 : up ? 1 : dn ? 0 : 2
        }
        out.push({ pin: "ENP", f: cubesToSop(minimize(n, te), V) })
        if (blk.chip === "169") out.push({ pin: "UD", f: cubesToSop(minimize(n, tu), V) })
      }
      // the data inputs: per bit, the fewest sources, each with its select
      const dataFn = (fits: Uint32Array, vecs: Uint8Array, bit: number, pin: string) => {
        const need = [...Array(N).keys()].filter((v) => vecs[v])
        if (!need.length) return
        const chosen: number[] = []
        let left = need
        while (left.length) {
          let bk = -1, bc = -1
          for (let k = 0; k < SRC.length; k++) {
            const c = left.filter((v) => (fits[v] >> k) & 1).length
            if (c > bc) { bc = c; bk = k }
          }
          chosen.push(bk)
          left = left.filter((v) => !((fits[v] >> bk) & 1))
        }
        const lit = (k: number): Lit[] | null => {
          const s = SRC[k].name
          return s === "0" ? null : s === "1" ? [] : s === "self" ? [{ name: chain[bit], neg: false }]
            : s.startsWith("!") ? [{ name: s.slice(1), neg: true }] : [{ name: s, neg: false }]
        }
        if (chosen.length === 1) { const l = lit(chosen[0]); out.push({ pin, f: l === null ? [] : [l] }); return }
        const f: Sop = []
        for (const k of chosen) {
          const l = lit(k); if (l === null) continue
          const tt = new Uint8Array(N).fill(2)
          for (const v of need) {
            const fitsK = (fits[v] >> k) & 1
            const assigned = chosen.find((kk) => (fits[v] >> kk) & 1) === k
            tt[v] = assigned ? 1 : fitsK ? 2 : 0
          }
          for (const p of cubesToSop(minimize(n, tt), V)) f.push([...p, ...l])
        }
        out.push({ pin, f })
      }
      for (let i = 0; i < width; i++) dataFn(srcFit[i], ldVec, lo + i, `D${i}`)
      if (blk.chip === "194" && hi === chain.length) {
        const sv = new Uint8Array(N); for (let v = 0; v < N; v++) sv[v] = serVec[v]
        dataFn(serFit, sv, hi - 1, "SL")
      }
      // the model, driven by those functions, against the cells
      const allVars = [...V, ...data]
      const fnOf = (pin: string) => { const o = out.find((x) => x.pin === pin); return o ? compile(o.f, idx) : undefined }
      const clr = fnOf("CLR"), ld = fnOf("LD"), enp = fnOf("ENP"), ud = fnOf("UD"), s1 = fnOf("S1"), s0 = fnOf("S0"), sl = fnOf("SL")
      const dfs = [...Array(width)].map((_, i) => fnOf(`D${i}`))
      let ok = true
      for (let i = 0; i < width && ok; i++) {
        const model = (w2: Int32Array) => {
          const C = (g: number) => w2[idx.get(chain[g])!]
          const cur = C(lo + i)
          const D = dfs[i] ? dfs[i]!(w2) : cur
          if (blk.chip === "194") {
            const S1 = s1 ? s1(w2) : 0, S0 = s0 ? s0(w2) : 0
            const g = lo + i
            const dn = g + 1 < chain.length ? C(g + 1) : (sl ? sl(w2) : 0)
            const up = g > 0 ? C(g - 1) : 0
            return (~S1 & ~S0 & cur) | (~S1 & S0 & up) | (S1 & ~S0 & dn) | (S1 & S0 & D)
          }
          let carry = cinF(w2), borrow = -1
          for (let g = 0; g < lo; g++) { carry &= C(g); borrow &= ~C(g) }
          const L = ld ? ld(w2) : 0, E = enp ? enp(w2) : 0
          const U = blk.chip === "169" ? (ud ? ud(w2) : -1) : -1
          let t = E & ((U & carry) | (~U & borrow))
          for (let g = lo; g < lo + i; g++) { const c = C(g); t &= (U & c) | (~U & ~c) }
          const counted = cur ^ t
          const Cl = blk.chip === "163" && clr ? clr(w2) : 0
          return (~Cl) & ((L & D) | (~L & counted))
        }
        ok = agree(allVars, model, nf[i])
      }
      const cost = out.reduce((s, o) => s + fnCost(o.f), 0)
      const r = { cost, fns: out, ok, why: ok ? undefined : "the model disagrees with the cells" }
      memo.set(mk, r); return r
    }
    // every way to cut the chain into the fewest packages of at most 4
    const nb = chain.length, k = Math.ceil(nb / 4)
    const splits: number[][] = []
    const rec = (left: number, parts: number[]) => {
      if (parts.length === k) { if (left === 0) splits.push(parts); return }
      for (let s = 1; s <= Math.min(4, left); s++) rec(left - s, [...parts, s])
    }
    rec(nb, [])
    let best: { cost: number; split: number[]; pk: { lo: number; hi: number; fns: { pin: string; f: Sop }[] }[] } | undefined
    const why: string[] = []
    // ⭐ packages that share one CLR, LD, ENP (or S1:S0) - a '163 cascade,
    // each package's ENT from the RCO below - or each group its own. Every
    // cut of the chain into packages, and every grouping of those packages,
    // is derived and the cheapest kept: a terminal count wants one shared
    // decode, and a register the host writes in two halves wants two loads.
    if (blk.chip === "169" && k > 1) why.push("a '169 chain longer than one package is not modelled")
    else for (const sp of splits) for (let gm = 0; gm < 1 << (sp.length - 1); gm++) {
      let lo = 0, cost = 0, ok = true, glo = 0
      const pk: { lo: number; hi: number; fns: { pin: string; f: Sop }[] }[] = []
      for (let i = 0; i < sp.length && ok; i++) {
        lo += sp[i]
        if (i < sp.length - 1 && !((gm >> i) & 1)) continue
        const d = derive(glo, lo)
        if (!d.ok) { ok = false; why.push(`${chain[glo]}..${chain[lo - 1]}: ${d.why}`); break }
        cost += d.cost; pk.push({ lo: glo, hi: lo, fns: d.fns }); glo = lo
      }
      if (ok && (!best || cost < best.cost)) best = { cost, split: sp, pk }
    }
    say(!!best, `${b}: a ${blk.chip} chain whose control pins, derived from the cells, run the cells' own next state`, [...new Set(why)].slice(0, 3).join("; "))
    if (!best) continue
    seqRows.push({ block: b, chip: blk.chip!, packages: k, bits: nb, split: best.split, groups: best.pk.map((p) => p.hi - p.lo) })
    if (blk.cin) seqFns.push({ id: `${b}.ENT`, f: blk.f, sop: cinSop })
    for (const p of best.pk) {
      seqOut.push({ block: b, bits: chain.slice(p.lo, p.hi), fns: p.fns })
      for (const o of p.fns) seqFns.push({ id: `${b}[${chain[p.lo]}].${o.pin}`, f: blk.f, sop: o.f })
    }
  }
  fns.push(...seqFns)
  for (const s of seqRows) {
    const chip = s.chip === "194" ? "74HCT194" : s.chip === "169" ? "74HCT169" : "74AC163"
    const shared = s.chip === "194" ? "one S1:S0 for all" : "one set of controls, RCO to ENT"
    row(s.block, BLOCKS[s.block].what, chip, s.packages, one(BLOCKS[s.block].f, s.packages), `${s.bits} bits${s.packages > 1 ? `, cut ${s.split.join("+")}; ${s.groups.length === 1 ? shared : `controls shared ${s.groups.join("+")}`}` : ""}`)
  }

  /* -- framebuffer-address muxes: ports, each with an enable -- */
  for (const [b, blk] of Object.entries(BLOCKS)) if (blk.kind === "mux") {
    const m = members(b)
    if (!m.length) continue
    const selVars = [...new Set(m.flatMap((c) => sopOf(c).flat().map((l) => l.name)).filter((n) => blk.select!.test(n)))].sort()
    const R = 1 << selVars.length
    // per region (an assignment of the selects), each bit's source
    type Src = string            // a net, "1", or "0"
    const regionSrc: Src[][] = [...Array(R)].map(() => [])
    let bad = ""
    m.forEach((c, bi) => {
      for (let r = 0; r < R; r++) {
        const hits = sopOf(c).filter((p) => p.every((l) => !blk.select!.test(l.name) || ((r >> selVars.indexOf(l.name)) & 1) === (l.neg ? 0 : 1)))
        const srcs = new Set(hits.map((p) => { const s = p.filter((l) => !blk.select!.test(l.name)); return s.length === 0 ? "1" : s.length === 1 && !s[0].neg ? s[0].name : "?" }))
        if (srcs.has("?") || srcs.size > 1 || (srcs.has("1") && srcs.size > 1)) bad += `${c.id}@${r} `
        regionSrc[r][bi] = srcs.size ? [...srcs][0] : "0"
      }
    })
    say(bad === "", `${b}: every product is the selects and at most one address bit`, bad)
    // ports: regions with the same source on every bit
    const portKey = (r: number) => regionSrc[r].join(",")
    const ports = [...new Set([...Array(R).keys()].map(portKey))]
    const portOf = [...Array(R).keys()].map((r) => ports.indexOf(portKey(r)))
    const oeGroups = new Map<string, { oe?: Sop; bits: number[] }>()
    m.forEach((c, bi) => {
      const k = (c.oe ?? []).join(" # ")
      if (!oeGroups.has(k)) oeGroups.set(k, { oe: c.oe ? sopOf(c, c.oe) : undefined, bits: [] })
      oeGroups.get(k)!.bits.push(bi)
    })
    const regionFn = (pred: (r: number) => boolean): Sop => {
      if (!selVars.length) return pred(0) ? [[]] : []
      const tt = new Uint8Array(R); for (let r = 0; r < R; r++) tt[r] = pred(r) ? 1 : 0
      return cubesToSop(minimize(selVars.length, tt), selVars)
    }
    const andSop = (a: Sop, b2: Sop | undefined): Sop => b2 === undefined ? a : a.flatMap((p) => b2.map((q) => [...p, ...q]))
    // the implementation, checked: a port's switch closes on its enable
    const enables: { port: number; group: string; f: Sop }[] = []
    let gi = 0
    for (const [gk, g] of oeGroups) {
      for (let p = 0; p < ports.length; p++) enables.push({ port: p, group: gk, f: andSop(regionFn((r) => portOf[r] === p), g.oe) })
      gi++
    }
    let okAll = true
    m.forEach((c, bi) => {
      const g = [...oeGroups.entries()].find(([, gg]) => gg.bits.includes(bi))!
      const ens = enables.filter((e) => e.group === g[0])
      const srcs = ports.map((_, p) => regionSrc[[...Array(R).keys()].find((r) => portOf[r] === p)!][bi])
      const vars = [...new Set([...supportOf(sopOf(c)), ...(c.oe ? supportOf(sopOf(c, c.oe)) : []), ...ens.flatMap((e) => supportOf(e.f)), ...srcs.filter((s) => s !== "0" && s !== "1")])]
      const idx = new Map(vars.map((v, k) => [v, k]))
      const ef = ens.map((e) => compile(e.f, idx))
      const val = (w: Int32Array, s: string) => s === "1" ? -1 : s === "0" ? 0 : w[idx.get(s)!]
      const drive = (w: Int32Array) => ef.reduce((a, f) => a | f(w), 0)
      const fight = (w: Int32Array) => { let any = 0, two = 0; for (const f of ef) { const x = f(w); two |= any & x; any |= x } return two }
      const out = (w: Int32Array) => ef.reduce((a, f, p) => a | (f(w) & val(w, srcs[p])), 0)
      const oeF = c.oe ? compile(sopOf(c, c.oe), idx) : () => -1
      const cell = compile(sopOf(c), idx)
      if (!agree(vars, drive, oeF) || !agree(vars, fight, () => 0) || !agree(vars, out, cell, oeF)) okAll = false
    })
    say(okAll, `${b}: ${ports.length} ports × ${oeGroups.size} enable groups drive each bit exactly when its cell does, one port at a time, with the cell's value`)
    // packages
    const bitsIn = (g: { bits: number[] }) => g.bits.length
    if (cfg.fet) {
      // a CBT16211 is two 12-bit switches, one enable each
      let halves = 0
      for (const g of oeGroups.values()) halves += ports.length * Math.ceil(bitsIn(g) / 12)
      enables.forEach((e, k) => addFn(`${b}.EN${k}`, blk.f, e.f))
      row(b, blk.what, "SN74CBT16211", Math.ceil(halves / 2), one(blk.f, Math.ceil(halves / 2)), `${m.length} bits, ${ports.length} ports, ${halves} switch groups of 12`)
    } else {
      // a '244 for one port, a '257 for two, a '253 for up to four
      const np = ports.length
      const [part, per] = np === 1 ? ["74AHCT244", 4] : np === 2 ? ["74AHCT257", 4] : np <= 4 ? ["74AHCT253", 2] : ["74AHCT251", 1]
      let units = 0
      for (const g of oeGroups.values()) units += Math.ceil(bitsIn(g) / (per as number))
      const pk = np === 1 ? units : units      // '244: per = 4 bits a half - count halves, pair below
      // the selects: port index bits; the enables: the cells' oe
      const nsel = Math.ceil(Math.log2(Math.max(np, 1)))
      for (let k = 0; k < nsel; k++) addFn(`${b}.S${k}`, blk.f, regionFn((r) => ((portOf[r] >> k) & 1) === 1))
      for (const g of oeGroups.values()) if (g.oe) addFn(`${b}.OE`, blk.f, g.oe)
      row(b, blk.what, part as string, np === 1 ? Math.ceil(pk / 2) : pk, one(blk.f, np === 1 ? Math.ceil(pk / 2) : pk), `${m.length} bits, ${np} ports`)
    }
  }

  /* -- open-drain outputs -- */
  { const m = members("od")
    for (const c of m) addFn(`${c.id}.drive`, featureOfCell(c), sopOf(c, c.oe ?? []))
    row("od", BLOCKS.od.what, "74HCT06", Math.ceil(m.length / 6), { H: 0.5, T: 0.5 })
  }

  /* -- the colour key -- */
  { const m = members("key")
    if (m.length) {
      const c = m[0]
      const L = sopOf(c)
      const ok = L.length === 1 && L[0].length === 8 && L[0].every((l) => l.neg && /^D[0-7]$/.test(l.name))
      say(ok, "KEY is D7..D0 = 0 - one '688 against ground")
      row("key", BLOCKS.key.what, "74AHCT688", 1, one("C", 1))
    }
  }

  /* -- the gate cells -- */
  const gateCells = cells.filter((c) => BLOCKS[blockOf.get(c.id)!]?.kind === "gate")
  const ffGroups = new Map<string, { bits: number; f: Partial<Record<Feature, number>> }>()
  const drvGroups = new Map<string, { bits: number; f: Partial<Record<Feature, number>> }>()
  for (const c of gateCells) {
    const f = featureOfCell(c)
    const s = sopOf(c)
    addFn(c.id, f, s, c.registered ? undefined : keyOf(c))
    if (c.oe) addFn(`${c.id}.OE`, f, sopOf(c, c.oe))
    const gk = (c.oe ?? []).join(" # ")
    const grp = c.registered ? ffGroups : c.oe ? drvGroups : undefined
    if (grp) {
      if (!grp.has(gk)) grp.set(gk, { bits: 0, f: {} })
      const g = grp.get(gk)!; g.bits++; g.f[f] = (g.f[f] ?? 0) + 1
    }
  }
  // the OE functions of a group are one function, not one per bit
  const dedupe = new Map<string, Fn>()
  for (const fn of fns) {
    const k = showSop(fn.sop)
    if (fn.out === undefined && dedupe.has(k)) { const d = dedupe.get(k)!; d.group = (d.group ?? d.id) + "," + fn.id; continue }
    if (fn.out === undefined) dedupe.set(k, fn)
  }
  const work = fns.filter((fn) => fn.out !== undefined || dedupe.get(showSop(fn.sop)) === fn)
  const spread = (g: { bits: number; f: Partial<Record<Feature, number>> }, per: number) => {
    const n = Math.ceil(g.bits / per)
    return Object.fromEntries(Object.entries(g.f).map(([k, v]) => [k, (n * v!) / g.bits])) as Partial<Record<Feature, number>>
  }
  { let n = 0; const f: Partial<Record<Feature, number>> = {}
    let bits = 0
    for (const g of ffGroups.values()) { n += Math.ceil(g.bits / 8); bits += g.bits; for (const [k, v] of Object.entries(spread(g, 8))) f[k as Feature] = (f[k as Feature] ?? 0) + v! }
    row("ff", "the gate cells' flip-flops, eight a package, grouped by output enable", "74AC574", n, f, `${bits} bits in ${ffGroups.size} groups`)
  }
  { let halves = 0; const f: Partial<Record<Feature, number>> = {}
    let bits = 0
    for (const g of drvGroups.values()) { halves += Math.ceil(g.bits / 4); bits += g.bits; for (const [k, v] of Object.entries(spread(g, 4))) f[k as Feature] = (f[k as Feature] ?? 0) + v! / 2 }
    row("drv", "3-state drivers for the bus outputs (the broadcast bus, RFA, WD), four an enable", "74AHCT244", Math.ceil(halves / 2), f, `${bits} bits, ${halves} halves`)
  }
  { const rf: Partial<Record<Feature, number>> = {}
    for (const g of regGroups) {
      const per = BLOCKS[g.block].kind === "regoe" ? 9 : 8
      rf[g.f] = (rf[g.f] ?? 0) + Math.ceil(g.bits / per)
    }
    for (const g of regGroups) {
      const per = BLOCKS[g.block].kind === "regoe" ? 9 : 8
      const n = Math.ceil(g.bits / per)
      row(g.block, BLOCKS[g.block].what, BLOCKS[g.block].kind === "regoe" ? "74ABT823" : "74HCT377", n, one(g.f, n), `${g.bits} bits`)
    }
  }

  /* -- the gate network -- */
  const net = buildNetwork(work, cfg.extract)
  // verify every function's network against its sum of products
  { let bad: string[] = []
    for (const fn of work) {
      const vars = supportOf(fn.sop)
      const idx = new Map(vars.map((v, k) => [v, k]))
      if (!agree(vars, net.evaluator(fn.id, idx), compile(fn.sop, idx))) bad.push(fn.id)
    }
    say(bad.length === 0, `all ${work.length} gate networks compute their functions`, bad.slice(0, 8).join(" "))
  }
  for (const g of net.packages) row("gates", g.what, g.part, g.n, g.f, `${g.used} of ${g.slots} gates`)

  /* -- what the card keeps -- */
  for (const p of kept) row("kept", `video3's ${p.label}`, p.label.split(" ")[0], p.qty, one(p.f, p.qty))
  // clock: one buffer output per 3 clocked packages
  { const clocked = rows.filter((r) => /574|377|823|163|169|194/.test(r.part)).reduce((s, r) => s + r.n, 0)
    row("clock", `CLK25 fan-out, one buffer output per 3 clocked packages (${clocked} of them)`, "74AC244", Math.ceil(clocked / 24), one("X", Math.ceil(clocked / 24))) }

  /* -- pairing into 16-bit packages -- */
  let out = rows
  const pair = (re: RegExp, part: string, what: string) => {
    const hit = out.filter((r) => re.test(r.part))
    const halves = hit.reduce((s, r) => s + r.n, 0)
    if (!halves) return
    const n = Math.ceil(halves / 2)
    const f: Partial<Record<Feature, number>> = {}
    for (const r of hit) for (const [k, v] of Object.entries(r.f)) f[k as Feature] = (f[k as Feature] ?? 0) + (v! * n) / halves
    out = out.filter((r) => !hit.includes(r))
    out.push({ block: "paired", what: `${what}: ${hit.map((r) => `${r.n} × ${r.block === "kept" ? r.what.replace("video3's ", "") : r.block}`).join(", ")}`, part, n, note: `${halves} halves`, f })
  }
  if (cfg.widebus) {
    pair(/^74\w*245$/, "74AHCT16245", "transceivers")
    pair(/^74\w*(244|541)$/, "74AHCT16244", "buffers")
    pair(/^74\w*574$/, "74AHCT16374", "flip-flop banks")
    pair(/^74\w*573$/, "74AHCT16373", "latches")
  }
  if (cfg.abt) pair(/^74\w*(377|823)$/, "SN74ABT16823", "registers with enable")
  const total = out.reduce((s, r) => s + r.n, 0)
  const perFeature = Object.fromEntries(Object.keys(FEATURES).map((k) => [k, 0])) as Record<Feature, number>
  for (const r of out) {
    const sum = Object.values(r.f).reduce((s, v) => s + v!, 0)
    for (const [k, v] of Object.entries(r.f)) perFeature[k as Feature] += sum ? (r.n * v!) / sum : 0
  }
  return {
    cfg, rows: out, total, cells, gone, gates: net.packages.map((p) => ({ part: p.part, n: p.n, slots: p.slots, used: p.used })),
    gateFns: work.length, products: net.products, extracted: net.extracted, depth: net.depth, seq: seqOut,
    verified: { fns: verFns, vectors: verVecs }, perFeature,
  }
}

/* -- the gate network ------------------------------------------------------
 * Each function becomes: an AND gate (one product), an OR gate (products of
 * one literal), or NAND-NAND (the rest). Identical products are one gate
 * across the whole card. Then common pairs of literals are pulled out of wide
 * products into AND2s while that lowers the package count. An inverter per
 * complemented signal. Gates are packed into packages, a narrow gate taking
 * a spare slot of a wider one of its kind. */

const c1 = (w: number): number => w <= 1 ? 0 : w === 2 ? 1 / 4 : w === 3 ? 1 / 3 : w === 4 ? 1 / 2 : w <= 8 ? 1 : Math.ceil(w / 8) + c1(Math.ceil(w / 8))
function fnCost(f: Sop): number {
  if (f.length <= 1) return f.length ? c1(f[0].length) : 0
  return f.reduce((s, p) => s + c1(p.length), 0) + c1(f.length)
}

interface GPkg { part: string; what: string; n: number; slots: number; used: number; f: Partial<Record<Feature, number>> }
interface Net {
  packages: GPkg[]; products: number; extracted: number
  evaluator: (id: string, idx: Map<string, number>) => (w: Int32Array) => number
  depth: { all: number; fast: number; chain: string[]; over: number; overList: string[]; hist: number[] }
}
type Gate = { id: string; op: "AND" | "NAND" | "OR" | "NOR" | "INV"; ins: string[]; users: Set<string> }

function buildNetwork(fns: { id: string; f: Feature; sop: Sop; out?: string }[], extract: boolean): Net {
  const tok = (l: Lit) => (l.neg ? "~" : "") + l.name
  // products, shared by role and literal set
  type Prod = { role: "AND" | "NAND"; toks: string[] }
  const prods = new Map<string, Prod>()
  const pk = (role: string, toks: string[]) => role + "|" + [...toks].sort().join("&")
  const plan = new Map<string, { kind: "const0" | "const1" | "wire" | "and" | "or" | "nn"; prods: Prod[]; singles: string[] }>()
  for (const fn of fns) {
    const s = fn.sop
    if (s.length === 0) { plan.set(fn.id, { kind: "const0", prods: [], singles: [] }); continue }
    if (s.some((p) => p.length === 0)) { plan.set(fn.id, { kind: "const1", prods: [], singles: [] }); continue }
    if (s.length === 1 && s[0].length === 1) { plan.set(fn.id, { kind: "wire", prods: [], singles: [tok(s[0][0])] }); continue }
    if (s.length === 1) {
      const k = pk("AND", s[0].map(tok)); if (!prods.has(k)) prods.set(k, { role: "AND", toks: s[0].map(tok) })
      plan.set(fn.id, { kind: "and", prods: [prods.get(k)!], singles: [] }); continue
    }
    if (s.every((p) => p.length === 1)) { plan.set(fn.id, { kind: "or", prods: [], singles: s.map((p) => tok(p[0])) }); continue }
    const ps: Prod[] = [], singles: string[] = []
    for (const p of s) {
      if (p.length === 1) { singles.push(tok(p[0])); continue }
      const k = pk("NAND", p.map(tok)); if (!prods.has(k)) prods.set(k, { role: "NAND", toks: p.map(tok) })
      ps.push(prods.get(k)!)
    }
    plan.set(fn.id, { kind: "nn", prods: ps, singles })
  }
  const nProducts = prods.size
  // extraction of common literal pairs
  const xnodes: { id: string; a: string; b: string }[] = []
  if (extract) {
    for (let iter = 0; iter < 2000; iter++) {
      const all = [...new Set(prods.values())]
      const gain = new Map<string, number>(), cnt = new Map<string, number>()
      for (const p of all) {
        const w = p.toks.length
        if (w < 3) continue
        const d = c1(w - 1) - c1(w)
        const t = [...p.toks].sort()
        for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) {
          const k = t[i] + "|" + t[j]
          gain.set(k, (gain.get(k) ?? 0) + d); cnt.set(k, (cnt.get(k) ?? 0) + 1)
        }
      }
      let best = "", bg = -1e-9
      for (const [k, g] of gain) { const save = -g - 1 / 4; if (cnt.get(k)! >= 2 && save > bg) { bg = save; best = k } }
      if (!best) break
      const [a, b] = best.split("|")
      const id = `X${xnodes.length}`
      xnodes.push({ id, a, b })
      for (const p of all) if (p.toks.length >= 3 && p.toks.includes(a) && p.toks.includes(b))
        p.toks = [...p.toks.filter((t) => t !== a && t !== b), id]
    }
  }
  // canonical gates
  const gates = new Map<string, Gate>()
  const gate = (op: Gate["op"], ins: string[], user: string): string => {
    const k = op + "(" + [...ins].sort().join(",") + ")"
    if (!gates.has(k)) gates.set(k, { id: k, op, ins: [...ins], users: new Set() })
    gates.get(k)!.users.add(user)
    return k
  }
  const xmap = new Map(xnodes.map((x) => [x.id, x]))
  /** a token as a signal: a net, an inverter of a net, or an extracted AND2 */
  const sig = (t: string, user: string): string => {
    if (t.startsWith("~")) return gate("INV", [sig(t.slice(1), user)], user)
    const x = xmap.get(t)
    if (x) return gate("AND", [sig(x.a, user), sig(x.b, user)], user)
    return t
  }
  const wideAnd = (op: "AND" | "NAND", ins: string[], user: string): string => {
    if (ins.length <= 8) return gate(op, ins, user)
    const parts: string[] = []
    for (let i = 0; i < ins.length; i += 8) parts.push(gate("NAND", ins.slice(i, i + 8), user))
    // NAND of all = OR of the parts' NANDs; AND of all = NOR of them
    return op === "NAND" ? wideOr(parts, user) : gate("NOR", parts, user)
  }
  const wideOr = (ins: string[], user: string): string => {
    if (ins.length <= 4) return gate("OR", ins, user)
    const parts: string[] = []
    for (let i = 0; i < ins.length; i += 4) parts.push(ins.length - i === 1 ? ins[i] : gate("OR", ins.slice(i, i + 4), user))
    return wideOr(parts, user)
  }
  const outOf = new Map<string, string>()      // function id -> its output signal
  for (const fn of fns) {
    const p = plan.get(fn.id)!
    const u = fn.id
    let o: string
    if (p.kind === "const0") o = "0"
    else if (p.kind === "const1") o = "1"
    else if (p.kind === "wire") o = sig(p.singles[0], u)
    else if (p.kind === "and") o = wideAnd("AND", p.prods[0].toks.map((t) => sig(t, u)), u)
    else if (p.kind === "or") o = wideOr(p.singles.map((t) => sig(t, u)), u)
    else {
      const ins = [...p.prods.map((q) => wideAnd("NAND", q.toks.map((t) => sig(t, u)), u)),
        ...p.singles.map((t) => sig(t.startsWith("~") ? t.slice(1) : "~" + t, u))]
      if (ins.length <= 8) o = gate("NAND", ins, u)
      else {
        const parts: string[] = []
        for (let i = 0; i < ins.length; i += 8) parts.push(gate("NAND", ins.slice(i, i + 8), u))
        o = wideOr(parts, u)
      }
    }
    outOf.set(fn.id, o)
  }

  // evaluation, for verification
  const evaluator = (id: string, idx: Map<string, number>) => {
    const memo = new Map<string, (w: Int32Array) => number>()
    const ev = (s: string): ((w: Int32Array) => number) => {
      if (memo.has(s)) return memo.get(s)!
      let f: (w: Int32Array) => number
      if (s === "0") f = () => 0
      else if (s === "1") f = () => -1
      else if (!gates.has(s)) { const k = idx.get(s); if (k === undefined) throw new Error(`eval: ${s}`); f = (w) => w[k] }
      else {
        const g = gates.get(s)!; const ins = g.ins.map(ev)
        f = g.op === "INV" ? (w) => ~ins[0](w)
          : g.op === "AND" ? (w) => ins.reduce((a, x) => a & x(w), -1)
          : g.op === "NAND" ? (w) => ~ins.reduce((a, x) => a & x(w), -1)
          : g.op === "OR" ? (w) => ins.reduce((a, x) => a | x(w), 0)
          : (w) => ~ins.reduce((a, x) => a | x(w), 0)
      }
      memo.set(s, f); return f
    }
    return ev(outOf.get(id)!)
  }

  // packing
  const FAM: Record<string, { widths: [number, string, number][] }> = {
    NAND: { widths: [[2, "74AC00", 4], [3, "74AC10", 3], [4, "74AC20", 2], [8, "74AC30", 1]] },
    AND: { widths: [[2, "74AC08", 4], [3, "74AC11", 3], [4, "74AC21", 2]] },
    OR: { widths: [[2, "74AC32", 4], [3, "74HC4075", 3], [4, "74HC4072", 2]] },
    NOR: { widths: [[2, "74AC02", 4], [3, "74AC27", 3], [4, "74HC4002", 2]] },
  }
  const fnFeature = new Map(fns.map((f) => [f.id, f.f]))
  const share = (g: Gate) => {
    const fs = [...new Set([...g.users].map((u) => fnFeature.get(u)!))]
    return Object.fromEntries(fs.map((f) => [f, 1 / fs.length])) as Partial<Record<Feature, number>>
  }
  const pkgs: GPkg[] = []
  let extraInv: Gate[] = []
  const all = [...gates.values()]
  for (const [fam, { widths }] of Object.entries(FAM)) {
    let mine = all.filter((g) => g.op === fam)
    // AND wider than 4: a NAND8 and an inverter
    if (fam === "AND") {
      const wide = mine.filter((g) => g.ins.length > 4)
      mine = mine.filter((g) => g.ins.length <= 4)
      for (const g of wide) { all.push({ ...g, op: "NAND", id: g.id + "#n" }); extraInv.push(g) }
    }
    if (fam === "NOR") {
      const wide = mine.filter((g) => g.ins.length > 4)
      mine = mine.filter((g) => g.ins.length <= 4)
      for (const g of wide) { extraInv.push(g) }    // a NOR of 5-8 is an OR tree and an inverter - counted as NAND8 below
      for (const g of wide) all.push({ ...g, op: "NAND", id: g.id + "#n" })
    }
    if (fam === "NAND") mine = all.filter((g) => g.op === "NAND")
    const byW = (lo: number, hi: number) => mine.filter((g) => g.ins.length > lo && g.ins.length <= hi)
    let spare: { w: number; n: number }[] = []
    for (let i = widths.length - 1; i >= 0; i--) {
      const [w, part, cap] = widths[i]
      const lo = i ? widths[i - 1][0] : 1
      let gs = byW(lo, w)
      // narrower gates ride in spare slots of wider packages
      let hosted = 0
      for (const s of spare) { const t = Math.min(s.n, gs.length - hosted); s.n -= t; hosted += t }
      const own = gs.slice(hosted)
      const n = Math.ceil(own.length / cap)
      spare.push({ w, n: n * cap - own.length })
      const f: Partial<Record<Feature, number>> = {}
      for (const g of gs) for (const [k, v] of Object.entries(share(g))) f[k as Feature] = (f[k as Feature] ?? 0) + v!
      const sum = Object.values(f).reduce((s, v) => s + v!, 0)
      for (const k of Object.keys(f)) f[k as Feature] = (f[k as Feature]! * n) / (sum || 1)
      pkgs.push({ part, what: `${w}-input ${fam}${hosted ? ` (${hosted} narrower gates in spare slots of wider ones)` : ""}`, n, slots: n * cap, used: own.length, f })
    }
    if (fam === "NAND") (pkgs as any).nandSpare = spare.reduce((s, x) => s + x.n, 0)
  }
  // inverters: spare NAND slots first
  { const inv = [...all.filter((g) => g.op === "INV"), ...extraInv]
    let spare = (pkgs as any).nandSpare as number
    const inSpare = Math.min(spare, inv.length)
    const n = Math.ceil((inv.length - inSpare) / 6)
    const f: Partial<Record<Feature, number>> = {}
    for (const g of inv) for (const [k, v] of Object.entries(share(g))) f[k as Feature] = (f[k as Feature] ?? 0) + v!
    const sum = Object.values(f).reduce((s, v) => s + v!, 0)
    for (const k of Object.keys(f)) f[k as Feature] = (f[k as Feature]! * n) / (sum || 1)
    pkgs.push({ part: "74AC04", what: `inverters${inSpare ? ` (${inSpare} more in spare NAND slots)` : ""}`, n, slots: n * 6, used: inv.length - inSpare, f })
  }

  // depth: gate levels from a clocked output or a pin to a function's output
  const fnOut = new Map<string, string>()   // a net a function defines -> its output signal
  for (const fn of fns) if (fn.out) fnOut.set(fn.out, outOf.get(fn.id)!)
  const SLOW = /^(A\d+|D\d|E|RW|IOSEL|IOPGH|RESET)$/
  const memoD = new Map<string, number>(), memoF = new Map<string, number>(), from = new Map<string, string>()
  const level = (s: string, fast: boolean, seen = new Set<string>()): number => {
    const M = fast ? memoF : memoD
    if (M.has(s)) return M.get(s)!
    if (seen.has(s)) return 0
    seen.add(s)
    let r: number
    if (s === "0" || s === "1") r = fast ? -1e9 : 0
    else if (gates.has(s)) {
      const g = gates.get(s)!
      let m = -1e9, arg = ""
      for (const x of g.ins) { const l = level(x, fast, seen); if (l > m) { m = l; arg = x } }
      r = m + 1; if (fast) from.set(s, arg)
    } else if (fnOut.has(s)) { r = level(fnOut.get(s)!, fast, seen); if (fast) from.set(s, fnOut.get(s)!) }
    else r = fast && SLOW.test(s) ? -1e9 : 0
    M.set(s, r); return r
  }
  let all_ = 0, fast = 0, worst = ""
  const LIMIT = 4
  const overList: string[] = []
  const hist: number[] = []
  for (const fn of fns) {
    const o = outOf.get(fn.id)!
    all_ = Math.max(all_, level(o, false))
    const f = level(o, true)
    if (f > fast) { fast = f; worst = fn.id }
    if (f > LIMIT) overList.push(fn.id)
    if (f >= 0) hist[f] = (hist[f] ?? 0) + 1
  }
  const chain: string[] = []
  { let s = outOf.get(worst)
    const named = new Map([...fnOut].map(([k, v]) => [v, k]))
    while (s && chain.length < 40) {
      if (named.has(s) && !chain.includes(named.get(s)!)) chain.unshift(named.get(s)!)
      s = from.get(s)
    }
    if (!chain.includes(worst)) chain.push(worst)
  }
  return { packages: pkgs, products: nProducts, extracted: xnodes.length, evaluator, depth: { all: all_, fast, chain, over: overList.length, overList, hist } }
}

/* -- the variants ---------------------------------------------------------- */

const MAIN: Cfg = { walker: true, fet: true, abt: true, widebus: true, extract: true, final: true }
const main = run(MAIN)
quiet = true
const variants = [
  { what: "the same, catalogue parts only (no FET switches, no `SN74ABT16823`)", r: run({ ...MAIN, fet: false, abt: false, final: false }) },
  { what: "the same, without common-literal extraction - NAND-NAND straight from the term lists", r: run({ ...MAIN, extract: false, final: false }) },
  { what: "the walker dropped, as video4 drops it", r: run({ ...MAIN, walker: false, final: false }) },
  { what: "the walker dropped, catalogue parts only", r: run({ ...MAIN, walker: false, fet: false, abt: false, final: false }) },
]
quiet = false
const { rows, total } = main

/* -- the report ----------------------------------------------------------- */

const lines: string[] = []
const P = (s = "") => lines.push(s)
const fmt = (x: number) => (Math.round(x * 10) / 10).toString()
P(`# video5 census - generated by hardware/video5/logic/census.ts`)
P()
P(`⚠ Generated. Do not edit; run \`make -C hardware/video5 census\`. plan.md is the prose.`)
P()
P(`## Inputs`)
P()
P(`| | cells |`)
P(`|---|---|`)
for (const p of ["v3dot", "v3scan", "v3ptr", "v3host", "v3lane", "v3walk"])
  P(`| \`${p}\` | ${main.cells.filter((c) => c.part === p).length} |`)
P(`| **total** | **${main.cells.length}** |`)
P()
P(`## Packages`)
P()
P(`| block | what | part | packages | |`)
P(`|---|---|---|---|---|`)
for (const r of rows) P(`| \`${r.block}\` | ${r.what} | ${r.part} | ${r.n} | ${r.note ?? ""} |`)
P(`| | **video5** | | **${total}** | |`)
P()
P(`## By feature`)
P()
P(`Each package is charged to the features that use it; a gate shared by two features is split between them, and a 16-bit package between its two halves' owners.`)
P()
P(`| feature | packages |`)
P(`|---|---|`)
for (const [k, v] of Object.entries(main.perFeature)) if (v > 0.05) P(`| ${FEATURES[k as Feature]} | ${fmt(v)} |`)
P()
P(`## The gates`)
P()
P(`${main.gateFns} distinct functions (cells, control pins, enables) over ${main.products} distinct products, ${main.extracted} common literal pairs pulled out into AND2s.`)
P()
P(`| part | packages | gates used / slots |`)
P(`|---|---|---|`)
for (const g of main.gates) if (g.n) P(`| ${g.part} | ${g.n} | ${g.used} / ${g.slots} |`)
P(`| **total** | **${main.gates.reduce((s, g) => s + g.n, 0)}** | |`)
P()
P(`## Gate depth`)
P()
P(`The deepest function is **${main.depth.all} gate levels** from any source; from a clocked source (a flip-flop, counter or register - the host's pins excluded, as they hold for many dots) it is **${main.depth.fast}**, through ${main.depth.chain.map((n) => `\`${n}\``).join(" → ")}.`)
P()
P(`| levels from a clocked source | functions |`)
P(`|---|---|`)
main.depth.hist.forEach((n, l) => { if (n) P(`| ${l} | ${n} |`) })
P()
P(`## The counters' and shifters' control pins, derived`)
P()
P(`Every pin below was derived from the cells' next-state equations and then run, in a model of its part, against them.`)
P()
for (const s of main.seq) {
  const pins = s.fns.filter((f) => !(f.f.length === 1 && f.f[0].length === 1 && f.pin.startsWith("D") && f.f[0][0].name.match(/^D\d$/) === null && false))
  P(`- **${s.block}** \`${s.bits.join(" ")}\`: ${pins.map((f) => `${f.pin} = \`${showSop(f.f)}\``).join("; ")}`)
}
P()
P(`## Variants`)
P()
P(`| | ICs |`)
P(`|---|---|`)
P(`| **video5** - the walker kept, FET switches and \`SN74ABT16823\` | **${total}** |`)
for (const v of variants) P(`| ${v.what} | ${v.r.total} |`)
P()
P(`## Verification`)
P()
P(`${main.verified.fns} functions and part models compared against the cells, over ${main.verified.vectors.toLocaleString("en")} input vectors.`)

const json = process.argv.find((a) => a.startsWith("--json="))
if (json) writeFileSync(json.slice(7), JSON.stringify({ rows: main.rows, perFeature: main.perFeature, variants: variants.map((v) => v.r.perFeature) }, null, 1))
const OUT = join(import.meta.dir, "..", "docs", "census.md")
const text = lines.join("\n") + "\n"
if (process.argv.includes("--write")) { writeFileSync(OUT, text); console.log(`wrote ${OUT}`) }
else {
  let cur = ""
  try { cur = readFileSync(OUT, "utf8") } catch {}
  check(cur === text, "docs/census.md is what this census produces", "run with --write")
}
const plan = (() => { try { return readFileSync(join(import.meta.dir, "..", "docs", "plan.md"), "utf8") } catch { return "" } })()
const quoted = [...plan.matchAll(/\*\*(\d+) ICs\*\*/g)].map((m) => Number(m[1]))
check(quoted.length > 0 && quoted.every((n) => n === total), `every bold IC total in plan.md is the census's ${total}`, quoted.join(", "))

console.log(`\nvideo5: ${total} ICs; ${variants.map((v) => v.r.total).join(" / ")} for the variants; depth ${main.depth.fast} from a clocked source`)
if (failures) { console.error(`\n${failures} failed`); process.exit(1) }
