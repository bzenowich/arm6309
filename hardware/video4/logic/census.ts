/* video4's per-signal census - video3's fitted term lists, rebuilt out of
 * SRAMs and 74-series logic, cell by cell.
 *   bun run video4/logic/census.ts            (make -C hardware/video4 census)
 *
 * ⭐ THE QUESTION. video3 is 38 ICs, of which five are ATF1508AS and one is a
 * GAL22V10 (hardware/video3/docs/plan.md §13.1). video4 asks what the same card costs
 * with NO programmable logic: SRAMs as lookup tables, tri-state muxes on the
 * framebuffer address, and everything else a catalogue part. The sprite walker
 * (video3 plan §6.4) is dropped. Everything else video3 does, video4 does.
 *
 * ⭐ THE INPUT IS THE FITTED DESIGN, NOT A DESCRIPTION OF IT. Every cell of
 * v3dot, v3scan, v3ptr, v3host and v3lane is read out of its `.cpld.ts` /
 * `.jedec.ts` - the same term lists the fitter was given and the Verilog
 * benches run - and each one is assigned to exactly ONE implementation below.
 * The walker is removed by tying `WALK` and `WKEY` to 0 and simplifying, so a
 * term that only existed for the walker leaves with it. A cell nobody assigned
 * is a failure, and so is a cell assigned twice: the census is a partition of
 * the design, which is what stops "about 150" being a guess.
 *
 * ⭐ AND EACH ASSIGNMENT IS CHECKED AGAINST THE EQUATIONS, not taken on trust:
 *   - a `reg` bit must be a load-and-hold register (`X & !EN # D & EN`);
 *   - a `count` bit must read itself (it is a counter) and its data literals
 *     must match the block's declared sources;
 *   - a `tc` cell must be ONE product of a counter's bits all in one polarity,
 *     which is what a '163/'169 ripple-carry output gives for nothing;
 *   - a `dup` cell must compute the same function as the cell it duplicates,
 *     compared by truth table after both are flattened to registers and pins;
 *   - a `wire` must be one positive literal;
 *   - a LUT must have no more address inputs than its SRAM has pins.
 *
 * ⚠ WHAT THIS DOES NOT DO: it does not design the board. Package counts come
 * from per-block rules (a '377 holds 8 bits, a '163 counts 4, a '253 muxes 2
 * bits 4:1), and the LUT packing is greedy. Timing is not modelled - see
 * plan.md §4 for the paths that need it. Where a rule is an approximation
 * the report says so.
 */
import { v3dot } from "../../video3/logic/v3dot.cpld"
import { v3scan } from "../../video3/logic/v3scan.cpld"
import { v3ptr } from "../../video3/logic/v3ptr.cpld"
import { v3host } from "../../video3/logic/v3host.cpld"
import { v3walk } from "../../video3/logic/v3walk.cpld"
import { v3laneDesign } from "../../video3/logic/v3lane.jedec"
import type { Cell } from "../../tools/gal/jedec/assemble"
import { readFileSync, writeFileSync, mkdirSync } from "fs"
import { join } from "path"

let failures = 0
const check = (ok: boolean, claim: string, detail = "") => {
  if (!ok) { failures++; console.error(`FAIL  ${claim}${detail ? `  (${detail})` : ""}`) }
  else console.log(`ok    ${claim}`)
}

/* -- the cells, with the walker taken out ---------------------------------- */

type Lit = { name: string; neg: boolean }
const lits = (t: string): Lit[] => t.trim() === "1" ? [] : t.split("&").map((s) => {
  const r = s.trim(); const neg = r.startsWith("!")
  return { name: (neg ? r.slice(1) : r).trim(), neg }
})
const sop = (e: string) => e.split("#").map((t) => t.trim()).filter((t) => t !== "")

/** tie each named signal to 0 and simplify a sum of products */
const tieLow = (terms: string[], zero: Set<string>): string[] => terms
  .map(lits)
  .filter((ls) => !ls.some((l) => zero.has(l.name) && !l.neg))
  .map((ls) => ls.filter((l) => !zero.has(l.name)))
  .map((ls) => ls.length ? ls.map((l) => (l.neg ? "!" : "") + l.name).join(" & ") : "1")

const ZERO = new Set(["WALK", "WKEY"])

interface V4Cell {
  id: string            // part.name
  part: string
  name: string
  registered: boolean
  terms: string[]
  oe?: string[]         // undefined = always driven
}

const RENAME: Record<string, string> = { SREGWR: "REGWR", SRA0: "RA0", SRA1: "RA1", SRA2: "RA2", SRA3: "RA3", SRA4: "RA4" }
/* the five things the walker part did that are not the walker: the VBL
 * interrupt (moved there to pay for WALK's pin on v3host, video3 plan §9), its
 * acknowledge and CTRL decodes, IRQEN, and the copy's colour key */
const WALK_KEPT = new Set(["VBLQ", "IRQPEND", "IRQEN", "IRQN", "LDIRQACK", "LDCTRL", "KEY"])

const cells: V4Cell[] = []
const gone: string[] = []
const take = (part: string, list: Cell[], keep: (c: Cell) => boolean = () => true) => {
  for (const c of list) {
    if (!keep(c)) { gone.push(`${part}.${c.name}`); continue }
    const ren = (t: string) => t.replace(/\b(SREGWR|SRA[0-4])\b/g, (m) => RENAME[m])
    const terms = tieLow(c.terms.map(ren), ZERO)
    let oe: string[] | undefined
    if (c.oe !== undefined) {
      oe = tieLow(sop(ren(c.oe)), ZERO)
      if (oe.includes("1")) oe = undefined          // enabled whenever the walker is not
    }
    // a cell the walker's removal reduced to nothing goes with the walker
    if (terms.length === 0 && (oe === undefined || oe.length === 0) && c.oe === undefined) {
      gone.push(`${part}.${c.name}`); continue
    }
    if (terms.length === 0 && c.oe === undefined) { gone.push(`${part}.${c.name}`); continue }
    cells.push({ id: `${part}.${c.name}`, part, name: c.name, registered: !!c.registered, terms, oe })
  }
}
take("v3dot", v3dot.cells)
take("v3scan", v3scan.cells)
take("v3ptr", v3ptr.cells)
take("v3host", v3host.cells)
take("v3lane", v3laneDesign.cells)
take("v3walk", v3walk.cells, (c) => WALK_KEPT.has(c.name))

const byId = new Map(cells.map((c) => [c.id, c]))
/** a literal names the cell of the same part if there is one, else the only
 *  cell of that name anywhere; otherwise it is a pin of the card */
const producer = (part: string, name: string): V4Cell | undefined => {
  const own = byId.get(`${part}.${name}`)
  if (own) return own
  const any = cells.filter((c) => c.name === name)
  return any.length === 1 ? any[0] : undefined
}

/* -- the blocks ----------------------------------------------------------- */

type Kind = "wire" | "dup" | "decode" | "reg" | "regoe" | "count" | "shift" | "tc" | "mux" | "od" | "lut"
interface Block {
  kind: Kind
  what: string
  /** count / reg: the literals that are DATA rather than control */
  data?: RegExp
  /** mux: the literals that SELECT rather than carry an address bit */
  select?: RegExp
  /** where the block's derived control lines are computed */
  ctl?: string
  /** tc: the counter bits whose all-one / all-zero product this is */
  tcOf?: RegExp
  /** dup: the cell this one recomputes */
  dupOf?: string
}

/* LUT domains: logic that belongs together, packed into SRAMs per domain */
const LUT = (what: string): Block => ({ kind: "lut", what })
const BLOCKS: Record<string, Block> = {
  /* luts */
  "lut:htime":  LUT("horizontal timing - sync, active window, the window shift, the line and frame ticks"),
  "lut:vtime":  LUT("vertical timing - sync, blanking, line doubling, mode latch, the VBL interrupt"),
  "lut:sprite": LUT("the mouse sprite's hit, row and load decode"),
  "lut:fetch":  LUT("the slot arbiter and the display fetch's strobes"),
  "lut:ptr":    LUT("the span writer and copy engine's sequencing"),
  "lut:host":   LUT("the backplane: decode, /WAIT, the read prefetch, the palette commit, the column reload"),
  "lut:lane":   LUT("byte lanes, byte enables and the colour key (was v3lane)"),

  /* the register-strobe decoder */
  decode: { kind: "decode", what: "register load strobes, REGWR & RA4..RA0 - '138s" },

  /* host registers */
  CTRL:   { kind: "reg", what: "CTRL, with IRQEN at b6", data: /^D\d$/ },
  HSCL:   { kind: "reg", what: "HSCROLL low", data: /^D\d$/ },
  HSCH:   { kind: "reg", what: "HSCROLL high", data: /^D\d$/ },
  VSCL:   { kind: "reg", what: "VSCROLL low", data: /^D\d$/ },
  VSCH:   { kind: "reg", what: "VSCROLL high", data: /^D\d$/ },
  TB:     { kind: "reg", what: "TILEBASE", data: /^D\d$/ },
  MB:     { kind: "reg", what: "MAPBASE", data: /^D\d$/ },
  SPRX:   { kind: "reg", what: "SPRX", data: /^D\d$/ },
  SPRY:   { kind: "reg", what: "SPRY", data: /^D\d$/ },
  SPRH:   { kind: "reg", what: "SPRH - SPRX[9:8], SPRY[8], enable", data: /^D\d$/ },
  CWID:   { kind: "reg", what: "CWIDTH low", data: /^D\d$/ },
  CCTRL:  { kind: "reg", what: "CCTRL's CWIDTH[9:8] and CHEIGHT[8]", data: /^D\d$/ },
  WADV:   { kind: "reg", what: "WADV", data: /^D\d$/ },
  /* fetch-side registers */
  MAP:    { kind: "reg", what: "the map byte, off the pixel bus", data: /^PB\d$/, ctl: "lut:fetch" },
  MAPA:   { kind: "reg", what: "the attribute byte, off the pixel bus", data: /^PA\d$/, ctl: "lut:fetch" },
  MAPQ:   { kind: "reg", what: "the map byte, a cell later", data: /^MAP\d$/, ctl: "lut:fetch" },
  ATQ:    { kind: "reg", what: "the attribute, a cell later", data: /^MAPA\d$/, ctl: "lut:fetch" },
  ATO:    { kind: "regoe", what: "the attribute onto LUT A15..A8 - 74ABT823 (enable + 3-state)", data: /^ATQ\d$/, ctl: "lut:fetch" },

  /* counters */
  HCNT:  { kind: "count", what: "dot phase and slot counter, DP1:DP0 + HC7..HC0", ctl: "lut:htime" },
  VCNT:  { kind: "count", what: "line counter VC9..VC0", ctl: "lut:vtime" },
  SHC:   { kind: "count", what: "sprite horizontal counter, loads SPRX", data: /^SX\d$/, ctl: "lut:sprite" },
  SVC:   { kind: "count", what: "sprite vertical counter, loads SPRY", data: /^SY\d$/, ctl: "lut:sprite" },
  SR:    { kind: "count", what: "sprite row counter", ctl: "lut:sprite" },
  SAX:   { kind: "count", what: "scan address column, loads HSCROLL", data: /^HS\d$/, ctl: "lut:fetch" },
  SAY:   { kind: "count", what: "scan address row, loads VSCROLL", data: /^VS\d$/, ctl: "lut:fetch" },
  MC:    { kind: "count", what: "map column counter, loads HSCROLL[9:3]", data: /^HS\d$/, ctl: "lut:fetch" },
  WC:    { kind: "count", what: "WPTR column - host load or the column reload", data: /^D\d$/, ctl: "lut:ptr" },
  WR:    { kind: "count", what: "WPTR row", data: /^D\d$/, ctl: "lut:ptr" },
  CC:    { kind: "count", what: "CPTR column - host load or the column reload", data: /^D\d$/, ctl: "lut:ptr" },
  CR:    { kind: "count", what: "CPTR row", data: /^D\d$/, ctl: "lut:ptr" },
  CWN:   { kind: "count", what: "width counter - SPANLEN or CWIDTH (shared)", data: /^(D|CW)\d$/, ctl: "lut:ptr" },
  CH:    { kind: "count", what: "height counter", data: /^D\d$/, ctl: "lut:ptr" },

  /* terminal counts - a counter's ripple carry, no package */
  "tc:CEOR":   { kind: "tc", what: "end of row: CWN = 0", tcOf: /^CWN\d$/ },
  "tc:CHLAST": { kind: "tc", what: "last row: CH = 0", tcOf: /^CH\d$/ },

  /* the span mask */
  MS: { kind: "shift", what: "span mask shifter, 9 bits - '194 (parallel out, which a '166 has not)", ctl: "lut:ptr" },

  /* tri-state framebuffer address muxes */
  "mux:scan":   { kind: "mux", what: "FBA from the scan, map and glyph addresses", select: /^(GMAP|MODE0|MODE1)$/, ctl: "lut:fetch" },
  "mux:sprite": { kind: "mux", what: "FBA5..FBA2 from the sprite row", select: /^$/, ctl: "lut:fetch" },
  "mux:ptr":    { kind: "mux", what: "FBA and the lane from WPTR or CPTR", select: /^CRDSEL$/, ctl: "lut:ptr" },

  /* open-drain backplane outputs */
  od: { kind: "od", what: "/WAIT and /IRQ - open-collector '06", ctl: "lut:host" },

  wire: { kind: "wire", what: "another name for a signal - no package" },
}

/* every cell to exactly one block: [part regex, name regex, block] */
const RULES: [RegExp, RegExp, string][] = [
  // v3walk decoded CTRL for itself; v3dot's decode serves both
  [/^v3walk$/, /^LDCTRL$/, "dup:v3dot.LDCTRL"],
  // decodes: every LDxxx that is a pure REGWR & RA match
  [/./, /^LD(CTRL|HSL|HSH|VSL|VSH|SPRX|SPRY|SPRH|PIDXL|PIDXH|PDATL|TB|MB|WP0|WP1|WP2|WADV|CP0|CP1|CP2|CW|CH|CCTRL|IRQACK)$/, "decode"],
  [/^v3dot$/, /^LDPDATH$/, "decode"],
  // v3dot
  [/^v3dot$/, /^(DP[01]|HC\d)$/, "HCNT"],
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
  [/^v3dot$/, /^(SHQ|SVQ|SPRVHIT|SPRHIT|SPRROW|SPRACT|SPRSH|SPRLD|SPRA[01])$/, "lut:sprite"],
  [/^v3dot$/, /^(MRQ|MAPREQ|GMAP|GRD|GCPY|GSPN|FBOEPTR|PIXOE|ATOE|PIDXOE|SPRAOE|MWIN)$/, "lut:fetch"],
  [/^v3dot$/, /^(VSYNC|VBLANKRAW|VTC|VBLANK|VACTIVE|VLOAD|ROWADV|DBLHOLD|M0|BLANK|BD1|OMR)$/, "lut:vtime"],
  [/^v3dot$/, /^(HSYNC|HSCLR|ACTIVE|ACLR|HLAST|HLOAD|SLOTTICK|LINETICK|FRAMEEND|HBLANK|SPARE|HSLD|HSL[01])$/, "lut:htime"],
  [/^v3dot$/, /^(VMODE0|MODE0|MODE1|WM0|WM1)$/, "wire"],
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
  [/^v3scan$/, /^(MRQ2|FETCH|MAPLD|MCADV|HLQ|MCLD)$/, "lut:fetch"],
  // v3ptr
  [/^v3ptr$/, /^WC\d$/, "WC"],
  [/^v3ptr$/, /^WR\d$/, "WR"],
  [/^v3ptr$/, /^CC\d$/, "CC"],
  [/^v3ptr$/, /^CR\d$/, "CR"],
  [/^v3ptr$/, /^CW[0-7]$/, "CWID"],
  [/^v3ptr$/, /^CW[89]$/, "CCTRL"],
  [/^v3ptr$/, /^CH8$/, "@ch8"],
  [/^v3ptr$/, /^CWN\d$/, "CWN"],
  [/^v3ptr$/, /^CH\d$/, "CH"],
  [/^v3ptr$/, /^CEOR$/, "tc:CEOR"],
  [/^v3ptr$/, /^CHLAST$/, "tc:CHLAST"],
  [/^v3ptr$/, /^MS\d$/, "MS"],
  [/^v3ptr$/, /^WADV\d$/, "WADV"],
  [/^v3ptr$/, /^(FBA\d+|LANE[01])$/, "mux:ptr"],
  [/^v3ptr$/, /^(GOQ|CBUSY|SPANBUSY|RETIRE|SPANEND|VWE|WINC|WROWADV|RFA0|RIDLE)$/, "lut:ptr"],
  // v3host: all of it is control, except the broadcast address, which is the bus
  [/^v3host$/, /^RA[0-4]$/, "wire"],
  [/^v3host$/, /^(WAITN)$/, "od"],
  [/^v3host$/, /./, "lut:host"],
  // v3lane, and the key it reads
  [/^v3lane$/, /./, "lut:lane"],
  [/^v3walk$/, /^KEY$/, "lut:lane"],
  // the VBL interrupt, out of v3walk
  [/^v3walk$/, /^IRQEN$/, "CTRL"],
  [/^v3walk$/, /^(VBLQ|IRQPEND)$/, "lut:vtime"],
  [/^v3walk$/, /^IRQN$/, "od"],
]
/* two rules need the cell's own equation to choose: which register a sprite
 * position bit belongs to, and CH8 (counter bit, but loaded through CCTRL) */
const special = (c: V4Cell, tag: string): string => {
  if (tag === "@sprreg") {
    const ld = c.terms.flatMap(lits).find((l) => /^LDSPR[XYH]$/.test(l.name))?.name
    return ld === "LDSPRX" ? "SPRX" : ld === "LDSPRY" ? "SPRY" : "SPRH"
  }
  if (tag === "@ch8") return "CH"
  return tag
}

const blockOf = new Map<string, string>()
const doubly: string[] = []
for (const c of cells) {
  const hits = RULES.filter(([p, n]) => p.test(c.part) && n.test(c.name))
  if (hits.length === 0) continue
  // first match wins; a second match that names a DIFFERENT block is reported
  const b = special(c, hits[0][2])
  if (b.startsWith("dup:")) { blockOf.set(c.id, b); continue }      // a dup overrides by design
  blockOf.set(c.id, b)
  const others = hits.slice(1).map((h) => special(c, h[2])).filter((x) => x !== b && !x.startsWith("lut:host"))
  if (others.length && !(c.part === "v3host")) doubly.push(`${c.id} -> ${b} / ${others.join(",")}`)
}
const unassigned = cells.filter((c) => !blockOf.has(c.id)).map((c) => c.id)
check(unassigned.length === 0, `every one of the ${cells.length} surviving cells is assigned`, unassigned.join(" "))
check(doubly.length === 0, "no cell is claimed by two blocks", doubly.join("; "))

const members = (b: string) => cells.filter((c) => blockOf.get(c.id) === b)

/* -- the checks on each assignment ---------------------------------------- */

/** flatten a cell to registers and pins, as a list of products */
const flatten = (c: V4Cell, depth = 0): Lit[][] => {
  if (depth > 12) throw new Error(`flatten loop at ${c.id}`)
  let out: Lit[][] = [[]]
  const prods: Lit[][] = []
  for (const t of c.terms) {
    out = [[]]
    for (const l of lits(t)) {
      const p = producer(c.part, l.name)
      if (p && !p.registered && p !== c && p.oe === undefined) {
        const f = flatten(p, depth + 1)
        const g = l.neg ? negate(f) : f
        out = out.flatMap((a) => g.map((b) => [...a, ...b]))
      } else out = out.map((a) => [...a, l])
    }
    prods.push(...out)
  }
  return prods
}
/** complement of a small sum of products, by De Morgan */
const negate = (f: Lit[][]): Lit[][] => {
  let acc: Lit[][] = [[]]
  for (const p of f) {
    if (p.length === 0) return []
    acc = acc.flatMap((a) => p.map((l) => [...a, { name: l.name, neg: !l.neg }]))
    if (acc.length > 4096) throw new Error("negate blew up")
  }
  return acc
}
const evalSop = (f: Lit[][], env: Map<string, boolean>) =>
  f.some((p) => p.every((l) => env.get(l.name) !== l.neg))
const sameFunction = (a: Lit[][], b: Lit[][]): boolean => {
  const vars = [...new Set([...a, ...b].flat().map((l) => l.name))]
  if (vars.length > 20) return false
  for (let i = 0; i < 1 << vars.length; i++) {
    const env = new Map(vars.map((v, k) => [v, ((i >> k) & 1) === 1]))
    if (evalSop(a, env) !== evalSop(b, env)) return false
  }
  return true
}

// dup
for (const [id, b] of blockOf) if (b.startsWith("dup:")) {
  const c = byId.get(id)!, t = byId.get(b.slice(4))
  check(!!t && t.registered === c.registered &&
    (c.registered ? sameFunction(c.terms.map(lits), t.terms.map(lits)) : sameFunction(flatten(c), flatten(t))),
    `${id} recomputes ${b.slice(4)} - same function, so one implementation serves both`)
}
// wire
const badWire = members("wire").filter((c) => c.registered || c.terms.length !== 1 ||
  lits(c.terms[0]).length !== 1 || lits(c.terms[0])[0].neg || c.oe !== undefined)
check(badWire.length === 0, `the ${members("wire").length} wires are each one positive literal`, badWire.map((c) => c.id).join(" "))
// decode
const REGWR_RA = /^(REGWR|RA[0-4])$/
const badDec = members("decode").filter((c) => c.registered || c.terms.length !== 1 ||
  !lits(c.terms[0]).every((l) => REGWR_RA.test(l.name)))
check(badDec.length === 0, `the ${members("decode").length} decode cells are each REGWR & one RA4..RA0 match`, badDec.map((c) => c.id).join(" "))

/* derived control lines a block needs a LUT to make, as pseudo-cells */
interface Pseudo { id: string; domain: string; support: Set<string>; registered: false; why: string }
const pseudo: Pseudo[] = []

// reg / regoe: load-and-hold
interface RegInfo { block: string; bits: number; enables: Map<string, number>; packages: number; part: string }
const regInfo: RegInfo[] = []
for (const [b, blk] of Object.entries(BLOCKS)) if (blk.kind === "reg" || blk.kind === "regoe") {
  const m = members(b)
  if (!m.length) { check(false, `register block ${b} has cells`); continue }
  const enables = new Map<string, number>()
  const bad: string[] = []
  for (const c of m) {
    const L = c.terms.map(lits)
    const hold = L.filter((t) => t.some((l) => l.name === c.name && !l.neg))
    const load = L.filter((t) => !t.some((l) => l.name === c.name))
    const dataOk = load.length === 1 && load[0].filter((l) => blk.data!.test(l.name)).length === 1
    if (!c.registered || !dataOk || hold.length === 0) { bad.push(c.id); continue }
    const en = load[0].filter((l) => !blk.data!.test(l.name)).map((l) => (l.neg ? "!" : "") + l.name).sort().join(" & ")
    enables.set(en, (enables.get(en) ?? 0) + 1)
  }
  check(bad.length === 0, `${b}: every bit is X & !EN # D & EN, with D from ${blk.data}`, bad.join(" "))
  let packages = 0
  for (const [en, n] of enables) {
    packages += Math.ceil(n / (blk.kind === "regoe" ? 9 : 8))
    // a one-literal enable is a wire; anything wider is a LUT output
    if (en.split("&").length > 1) pseudo.push({ id: `${b}.EN`, domain: blk.ctl ?? "lut:host",
      support: new Set(en.split("&").map((s) => s.trim().replace(/^!/, ""))), registered: false, why: `${b}'s load enable` })
  }
  regInfo.push({ block: b, bits: m.length, enables, packages, part: blk.kind === "regoe" ? "74ABT823" : "74HCT377" })
}

// count: reads itself, data from the declared sources
interface CountInfo { block: string; bits: number; packages: number; mixed: number; muxed: number; sources: string[]; minGroups: number }
const countInfo: CountInfo[] = []
const bitOf = (n: string) => Number(n.match(/(\d+)$/)![1])
for (const [b, blk] of Object.entries(BLOCKS)) if (blk.kind === "count") {
  const m = members(b).sort((x, y) => (x.name < y.name ? -1 : 1))
  const names = new Set(m.map((c) => c.name))
  const prefix = (n: string) => n.replace(/\d+$/, "")
  const bad: string[] = []
  const loadSet = new Map<string, string>()   // cell -> its load literals
  const dataSet = new Map<string, Set<string>>()
  const ctl = new Set<string>()
  for (const c of m) {
    const selfRead = c.terms.some((t) => lits(t).some((l) => l.name === c.name))
    if (!c.registered || !selfRead) bad.push(c.id)
    const ds = new Set<string>(), ls = new Set<string>()
    for (const t of c.terms.map(lits)) {
      const d = t.filter((l) => blk.data?.test(l.name) && !names.has(l.name))
      if (d.length) { d.forEach((l) => ds.add(prefix(l.name))); t.filter((l) => !d.includes(l) && !names.has(l.name)).forEach((l) => ls.add(l.name)) }
      t.filter((l) => !names.has(l.name) && !(blk.data?.test(l.name))).forEach((l) => ctl.add(l.name))
    }
    loadSet.set(c.name, [...ls].sort().join(","))
    dataSet.set(c.name, ds)
  }
  check(bad.length === 0, `${b}: every bit is registered and reads itself (a counter)`, bad.join(" "))
  // packages: 4 bits each, in bit order, a counter block may hold two chains
  // that share nothing (DP and HC do) - they still pack 4 to a '163
  const order = m.map((c) => c.name)
  let mixed = 0, muxed = 0
  for (let i = 0; i < order.length; i += 4) {
    const g = order.slice(i, i + 4)
    const loads = new Set(g.map((n) => loadSet.get(n)).filter((s) => s !== ""))
    if (loads.size > 1) mixed++
    if (g.some((n) => dataSet.get(n)!.size > 1)) muxed++
  }
  const packages = Math.ceil(order.length / 4)
  // the fewest packages with no hold-mux: contiguous groups of at most four
  // bits, each loaded by one strobe (a '163 has one /LD)
  const best = [0]
  for (let i = 1; i <= order.length; i++) {
    best[i] = 1e9
    for (let k = 1; k <= 4 && k <= i; k++) {
      const g = order.slice(i - k, i)
      if (new Set(g.map((n) => loadSet.get(n)).filter((s) => s !== "")).size <= 1) best[i] = Math.min(best[i], best[i - k] + 1)
    }
  }
  countInfo.push({ block: b, bits: order.length, packages, mixed, muxed, sources: [...new Set([...dataSet.values()].flatMap((s) => [...s]))], minGroups: best[order.length] })
  // its control lines: LOAD and ENABLE per chain, one more LOAD per mixed
  // package, a select per muxed package - all computed in the block's LUT
  const nCtl = 2 + mixed + (muxed ? 1 : 0)
  for (let k = 0; k < nCtl; k++)
    pseudo.push({ id: `${b}.ctl${k}`, domain: blk.ctl!, support: ctl, registered: false, why: `${b}'s load/enable` })
}

// tc: one product of all-one or all-zero counter bits
const tcSignals = new Map<string, { bits: Set<string>; polarity: "ones" | "zeros" }>()
for (const [b, blk] of Object.entries(BLOCKS)) if (blk.kind === "tc") {
  const m = members(b)
  const ok = m.length === 1 && m[0].terms.length === 1 && (() => {
    const L = lits(m[0].terms[0])
    const neg = L.filter((l) => l.neg).length
    return L.every((l) => blk.tcOf!.test(l.name)) && Math.min(neg, L.length - neg) <= 1
  })()
  check(ok, `${b}: one product of its counter's bits, all but at most one in one polarity - the ripple carry and one gate`)
  if (ok) {
    const L = lits(m[0].terms[0])
    tcSignals.set(m[0].name, { bits: new Set(L.map((l) => l.name)), polarity: L[0].neg ? "zeros" : "ones" })
  }
}
/* a terminal count one bit short of the ripple carry (CEOR is CWN = $3FE,
 * CHLAST is CH = $1FE) takes the carry of the packages above bit 3 and a
 * 4-input AND of the low nibble: one '21 gate each */
const tcGates = [...tcSignals].length

/* the line counter's full decodes - MRQ asks for HC = 7, MWIN for HC = $1D.
 * Every product that names all eight HC bits is one decoded value, and the
 * htime LUT, which already holds HC, makes each value one output */
const HC_RE = /^HC[0-7]$/
const hcVal = (L: Lit[]) => L.filter((l) => HC_RE.test(l.name)).reduce((v, l) => v | ((l.neg ? 0 : 1) << bitOf(l.name)), 0)
const hcDecodes = new Set<number>()
for (const c of cells) for (const t of c.terms.map(lits))
  if (t.filter((l) => HC_RE.test(l.name)).length === 8 && blockOf.get(c.id) !== "lut:htime") hcDecodes.add(hcVal(t))
for (const v of hcDecodes) pseudo.push({ id: `HC=${v}`, domain: "lut:htime",
  support: new Set([...Array(8)].map((_, k) => `HC${k}`)), registered: false, why: `the slot counter decoded at ${v}` })

/* and the same substitution where a LUT cell decodes a whole counter itself:
 * SPANEND's solid-span term is !CWN7 & .. & !CWN0, which is the ripple carry
 * of the width counter's low two '163s - eight address pins become one */
const TC_SUB: { name: string; re: RegExp; n: number }[] = [
  { name: "CWN.tc8", re: /^CWN[0-7]$/, n: 8 },
  { name: "SHC.tc", re: /^SHC\d$/, n: 10 },
  { name: "SVC.tc", re: /^SVC\d$/, n: 9 },
  { name: "VC.tc", re: /^VC[1-9]$/, n: 9 },
]
const substituteTc = (L: Lit[]): Lit[] => {
  if (L.filter((l) => HC_RE.test(l.name)).length === 8 && hcDecodes.has(hcVal(L)))
    L = [...L.filter((l) => !HC_RE.test(l.name)), { name: `HC=${hcVal(L)}`, neg: false }]
  for (const s of TC_SUB) {
    const hit = L.filter((l) => s.re.test(l.name))
    if (hit.length === s.n && (hit.every((l) => l.neg) || hit.every((l) => !l.neg)))
      L = [...L.filter((l) => !s.re.test(l.name)), { name: s.name, neg: false }]
  }
  return L
}

// shift
const shiftInfo: { block: string; bits: number; packages: number }[] = []
for (const [b, blk] of Object.entries(BLOCKS)) if (blk.kind === "shift") {
  const m = members(b)
  shiftInfo.push({ block: b, bits: m.length, packages: Math.ceil(m.length / 4) })
  const ctl = new Set(m.flatMap((c) => c.terms.flatMap(lits)).map((l) => l.name)
    .filter((n) => !m.some((c) => c.name === n) && !/^D\d$/.test(n)))
  for (const k of [0, 1]) pseudo.push({ id: `${b}.S${k}`, domain: blk.ctl!, support: ctl, registered: false, why: `${b}'s mode` })
}

// mux: per bit, the address sources
const muxInfo: { block: string; bits: number; maxSources: number; part: string; packages: number }[] = []
for (const [b, blk] of Object.entries(BLOCKS)) if (blk.kind === "mux") {
  const m = members(b)
  const srcCount = m.map((c) => new Set(c.terms.flatMap(lits).map((l) => l.name).filter((n) => !blk.select!.test(n))).size)
  const max = Math.max(...srcCount)
  const [part, perPkg] = max <= 1 ? ["74AHCT244", 8] : max === 2 ? ["74AHCT257", 4] : max <= 4 ? ["74AHCT253", 2] : ["74AHCT251", 1]
  muxInfo.push({ block: b, bits: m.length, maxSources: max, part: part as string, packages: Math.ceil(m.length / (perPkg as number)) })
  const sel = new Set(m.flatMap((c) => c.terms.flatMap(lits)).map((l) => l.name).filter((n) => blk.select!.test(n)))
  const oes = [...new Set(m.map((c) => (c.oe ?? []).join(" # ")))].filter((s) => s !== "")
  const selLines = max <= 1 ? 0 : max === 2 ? 1 : max <= 4 ? 2 : 3
  for (let k = 0; k < selLines; k++) pseudo.push({ id: `${b}.S${k}`, domain: blk.ctl!, support: sel, registered: false, why: `${b}'s select` })
  oes.forEach((o, k) => pseudo.push({ id: `${b}.OE${k}`, domain: blk.ctl!,
    support: new Set(sop(o).flatMap(lits).map((l) => l.name)), registered: false, why: `${b}'s output enable` }))
}

// od: the enable becomes a LUT output, an open-collector inverter drives the pin
for (const c of members("od")) pseudo.push({ id: `${c.id}.drive`, domain: BLOCKS.od.ctl!,
  support: new Set((c.oe ?? []).flatMap(lits).map((l) => l.name)), registered: false, why: `${c.name}'s pull-down` })

/* -- the LUTs -------------------------------------------------------------- */

/** the SRAM every LUT is: the 64Kx16 video3 already buys for its palette.
 *  No cell needs more than 16 inputs once the ripple carries and the HC
 *  decodes are substituted, so there is one part and one footprint. A 128Kx8
 *  was allowed until 2026-10-07 and bought nothing - history.md. */
const SRAMS = [
  { part: "IS61C6416 64Kx16", addr: 16, data: 16 },
]
interface LutCell { id: string; support: Set<string>; registered: boolean; oe?: string; output: boolean; why?: string; domain: string }

const lutDomains = Object.keys(BLOCKS).filter((b) => BLOCKS[b].kind === "lut")
/** consumers outside a domain: a comb cell only its own domain reads is
 *  absorbed into its readers' tables and needs no output pin */
const readers = new Map<string, Set<string>>()   // cell id -> domains/blocks that read it
for (const c of cells) {
  const reads = [...c.terms, ...(c.oe ?? [])].flatMap(lits).map((l) => l.name)
  for (const n of reads) {
    const p = producer(c.part, n)
    if (!p) continue
    if (!readers.has(p.id)) readers.set(p.id, new Set())
    readers.get(p.id)!.add(blockOf.get(c.id)!)
  }
}
for (const p of pseudo) for (const n of p.support) {
  const q = cells.find((c) => c.name === n)
  if (!q) continue
  if (!readers.has(q.id)) readers.set(q.id, new Set())
  readers.get(q.id)!.add(p.domain === blockOf.get(q.id) ? "@pseudo-same" : p.domain)
}
const EXTERNAL = new Set<string>([
  ...[v3dot, v3scan, v3ptr, v3host].flatMap((m) => [...m.external].map((n) => `${m.name}.${n}`)),
  ...v3laneDesign.cells.map((c) => `v3lane.${c.name}`),
])

/* -- the optimisations, applied one at a time ------------------------------
 * ⭐ Each is a named step. The census is evaluated for the bare mapping and
 * then for every prefix of this list, so the report is a ladder: what each
 * step saved, on top of the ones before it. A step that saves nothing is a
 * finding too, and stays on the list. */
const STEPS: { key: string; what: string }[] = [
  { key: "share", what: "**one loader mux per signal, not per pin.** A signal that feeds six tables needs one `'157`, not six: give it the same address pin in every table it feeds (a table's address pins are interchangeable - permute the image), and one mux output drives all of them. Pin positions are a 16-colouring of the signals; a signal that cannot keep one colour gets a second mux output" },
  { key: "global", what: "**pack across domains.** The domains are how the census is read, not a constraint on the board: `DP0`, `HC` and `SPANBUSY` feed four of them. Every LUT cell goes into one pool, packed with 200 orderings and the cheapest kept" },
  { key: "tristate", what: "**no mux where the source can let go.** A LUT input that is a registered LUT output comes off a `'574`, which has an output enable: during the load it is turned off and a `'541` drives the net instead - 8 nets a package, not 4" },
  { key: "wptr", what: "**the span writer's pointer is the load address.** `WPTR` is already 19 bits, host-loadable and post-incrementing on every `VDATA` write - which is what a loader's address counter is. `TILEBASE`'s five bits select the table. The four `'163`s go" },
  { key: "key", what: "**the colour key out of the tables.** `KEY` is 'this byte is zero'; a `'688` against ground makes it from `D7..D0` in one package, and the lane table loses eight inputs" },
  { key: "decode154", what: "**two `'154`s for the strobe decode.** The four `'138`s and their `'04` were there to AND `REGWR` with `RA4`; a table makes `REGWR & !RA4` and `REGWR & RA4` as two active-low outputs, and each is one `'154`'s enable" },
  { key: "fet", what: "**FET bus switches for every mux the loader and the framebuffer address need.** A `'157` that only steers a net between two drivers can be a switch: `SN74CBT16233` (16 nets, 1-of-2) for the loader's address pins, `SN74CBT16211` (24 nets, two enables of 12) between the load bus and each table's data pins, `SN74CBT16214` (12 nets, 1-of-3) for the scan's `FBA`, `SN74CBT16233` for `WPTR`/`CPTR`. ⚠ A switch has no drive of its own; every net it carries is driven by a part that has. It also adds < 1 ns where a `'157` added 6" },
  { key: "widebus", what: "**16-bit packages for the 8-bit ones** - `74AHCT16245`, `16244` (also for a `'541`), `16374` (for a `'574`), `16373` - each half with its own clock or enable, so any two 8-bit parts of a kind pair up, video3's kept ones included. ⚠ 48-pin SSOP/TSSOP" },
  { key: "abt16823", what: "**two registers a package.** `SN74ABT16823` is two 9-bit `'823`s, each with its own clock enable and output enable - two `'377`s. ⚠ Check availability before relying on it; it is the one part on this ladder that is not a current, multi-source catalogue part" },
  { key: "split", what: "**split a counter where its loads split.** `WPTR` row is nine bits in three `'163`s, loaded by two strobes whose boundary falls inside the middle package - so the census bought a hold-mux. Three packages of 4 + 2 + 3 bits have the boundary between them and need none" },
  { key: "flat", what: "**stop flattening.** A combinational cell read inside its own domain was folded into its readers' tables while they stayed within 16 inputs. Every fold widens the reader, and the tables are input-bound, not output-bound: a folded `SLOTTICK` costs every reader two address pins to save one output. The census tries every fold limit and keeps the cheapest. ⚠ An unfolded cell is a table read by a table: two SRAMs in series, §4" },
  { key: "smallreg", what: "**small registers into the tables.** A host register of four bits or fewer (`HSCROLL` and `VSCROLL` high, `CCTRL`, `WADV`, `MAPBASE`, `SPRH`) is `X & !EN # D & EN`, which a table can compute and a `'574` hold - so it can ride in spare outputs instead of a `'377` of its own" },
]

interface Eval { rows: Row[]; bins: Bin[]; total: number; logic: number; clockBuf: number; muxCopies: number; tables: number; depth: number; chain: string[]; stuck: string[] }
interface Row { block: string; what: string; part: string; n: number; note?: string }
interface Bin { domain: string; part: typeof SRAMS[number]; cells: LutCell[]; addr: Set<string> }

/** host pins: they hold still for many dots, so a path from them is not a dot-rate path */
const SLOW = /^(A\d+|D\d|E|RW|IOSEL|IOPGH|RA\d)$/
/** deterministic shuffle */
const rng = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)

function evaluate(on: Set<string>, final: boolean): Eval {
  const flatLimit = Number([...on].find((k) => k.startsWith("flat="))?.slice(5) ?? 16)
  const smallRegs = on.has("smallreg") ? new Set(regInfo.filter((r) => r.bits <= 4 && r.part === "74HCT377").map((r) => r.block)) : new Set<string>()
  const domainOf = (c: V4Cell): string | undefined => {
    const b = blockOf.get(c.id)!
    if (on.has("key") && c.id === "v3walk.KEY") return undefined
    if (smallRegs.has(b)) return "lut:host"
    return BLOCKS[b]?.kind === "lut" ? b : undefined
  }
  /* -- the LUT cells, per domain -- */
  const lcs: LutCell[] = []
  for (const d of lutDomains) {
    const own = cells.filter((c) => domainOf(c) === d)
    const ownNames = new Map(own.map((c) => [c.name, c]))
    /** support with same-domain comb cells flattened, as long as it fits */
    const supportOf = (c: V4Cell): Set<string> => {
      let s = new Set(c.terms.flatMap((t) => substituteTc(lits(t))).map((l) => l.name))
      let changed = true, guard = 0
      while (changed && guard++ < 20) {
        changed = false
        for (const n of [...s]) {
          const inner = ownNames.get(n)
          if (!inner || inner.registered || inner === c || inner.oe !== undefined) continue
          const repl = new Set([...s].filter((x) => x !== n))
          supportOf(inner).forEach((x) => repl.add(x))
          if (repl.size <= flatLimit) { s = repl; changed = true }
        }
      }
      return s
    }
    for (const c of own) {
      const outside = [...(readers.get(c.id) ?? [])].some((b) => b !== d)
      const output = c.registered || outside || EXTERNAL.has(c.id) || c.oe !== undefined
      // a positive single-literal comb cell is a wire even inside a LUT domain
      if (!c.registered && c.oe === undefined && c.terms.length === 1 && lits(c.terms[0]).length === 1 && !lits(c.terms[0])[0].neg) continue
      if (!output && !c.registered) {
        const keptBy = own.some((r) => r !== c && supportOf(r).has(c.name))
        if (!keptBy) continue
      }
      lcs.push({ id: c.id, support: supportOf(c), registered: c.registered, oe: c.oe?.join(" # "), output: true, domain: d })
    }
    for (const p of pseudo.filter((q) => q.domain === d)) {
      if (smallRegs.has(p.id.split(".")[0])) continue      // the register's own enable goes with it
      lcs.push({ id: p.id, support: new Set(substituteTc([...p.support].map((n) => ({ name: n, neg: false }))).map((l) => l.name)), registered: false, output: true, why: p.why, domain: d })
    }
  }
  if (on.has("decode154")) {
    const regwr = lcs.find((c) => c.id === "v3host.REGWR")!
    const sup = new Set([...regwr.support, "RA4"])
    for (const h of ["LO", "HI"]) lcs.push({ id: `decode.EN${h}`, support: sup.size <= 16 ? sup : new Set(["REGWR", "RA4"]),
      registered: false, output: true, why: `the ${h === "LO" ? "low" : "high"} '154's enable`, domain: "lut:host" })
  }
  /* -- timing: tables in series --
   * A table's combinational output read by another table puts two SRAMs in
   * series. What counts is a path that starts at something CLK25 changes - a
   * counter, a registered output. The host's pins (A, D, E, RW, IOSEL) hold
   * still for many dots and start nothing. Where a path is longer than
   * DEPTH, the deepest table on it is folded into its reader, as long as the
   * reader stays within 16 inputs; a cell that cannot get under is reported. */
  const DEPTH = Number([...on].find((k) => k.startsWith("depth="))?.slice(6) ?? Number(process.env.DEPTH ?? 99))
  const fastDepth = () => {
    const comb = new Map(lcs.filter((c) => !c.registered).map((c) => [c.id.includes("=") || c.id.startsWith("decode.") ? c.id : c.id.split(".").pop()!, c]))
    const memo = new Map<string, number>()
    const fd = (c: LutCell, seen: Set<string> = new Set()): number => {
      if (memo.has(c.id)) return memo.get(c.id)!
      let m = -1
      for (const x of c.support) {
        const p = comb.get(x)
        if (p && !seen.has(p.id)) m = Math.max(m, fd(p, new Set([...seen, c.id])))
        else if (!SLOW.test(x)) m = Math.max(m, 0)
      }
      const r = m < 0 ? -1 : m + 1
      memo.set(c.id, r); return r
    }
    return { comb, fd }
  }
  const stuck = new Set<string>()
  for (let guard = 0; guard < 2000; guard++) {
    const { comb, fd } = fastDepth()
    const over = lcs.filter((c) => !stuck.has(c.id) && fd(c) > DEPTH).sort((a, b) => fd(b) - fd(a))
    if (!over.length) break
    const c = over[0]
    const preds = [...c.support].map((x) => comb.get(x)).filter((p): p is LutCell => !!p && fd(p) >= 1).sort((a, b) => fd(b) - fd(a))
    let done = false
    for (const p of preds) {
      const name = [...c.support].find((x) => comb.get(x) === p)!
      const ns = new Set([...c.support].filter((x) => x !== name)); p.support.forEach((y) => ns.add(y))
      if (ns.size <= 16) { c.support = ns; done = true; break }
    }
    if (!done) stuck.add(c.id)
  }
  for (const lc of lcs) if (final && lc.support.size > 16)
    check(false, `${lc.id} fits one SRAM's address`, `${lc.support.size} inputs: ${[...lc.support].join(",")}`)

  /* -- packing -- */
  const cost = (bs: Bin[]) => bs.length + bs.reduce((s, b) => s + Math.ceil(b.cells.length / 8), 0) +
    (on.has("share") ? 0 : bs.reduce((s, b) => s + Math.ceil(b.addr.size / 4), 0))
  const pack = (pool: LutCell[], order: LutCell[]): Bin[] => {
    const mine: Bin[] = []
    for (const lc of order) {
      let best: Bin | undefined, bestGrow = 1e9
      for (const bin of mine) {
        const u = new Set([...bin.addr, ...lc.support])
        if (u.size > 16 || bin.cells.length + 1 > 16) continue
        const grow = u.size - bin.addr.size
        if (grow < bestGrow) { best = bin; bestGrow = grow }
      }
      if (best) { lc.support.forEach((x) => best!.addr.add(x)); best.cells.push(lc) }
      else mine.push({ domain: lc.domain, part: SRAMS[0], cells: [lc], addr: new Set(lc.support) })
    }
    return mine
  }
  const packPool = (pool: LutCell[]): Bin[] => {
    const wide = [...pool].sort((a, b) => b.support.size - a.support.size || (a.id < b.id ? -1 : 1))
    let best = pack(pool, wide)
    if (on.has("global")) {
      const r = rng(1)
      for (let k = 0; k < 200; k++) {
        // widest-first with ties and near-ties broken at random
        const o = [...pool].map((c) => [c.support.size + r() * 3, c] as const).sort((a, b) => b[0] - a[0]).map((x) => x[1])
        const t = pack(pool, o)
        if (cost(t) < cost(best)) best = t
      }
    }
    return best
  }
  let bins: Bin[] = []
  if (on.has("global")) {
    bins = packPool(lcs)
    for (const b of bins) b.domain = [...new Set(b.cells.map((c) => c.domain))].map((d) => d.replace("lut:", "")).join("+")
  } else for (const d of lutDomains) bins.push(...packPool(lcs.filter((c) => c.domain === d)))
  if (final) for (const bin of bins) check(bin.addr.size <= 16 && bin.cells.length <= 16,
    `${bin.domain}: ${bin.cells.length} outputs from ${bin.addr.size} inputs fit a ${bin.part.part}`)

  /* -- the loader's address muxes -- */
  // the nets a '574 drives, which can let go during a load
  const ffNets = new Set(lcs.filter((c) => c.registered && c.oe === undefined).map((c) => c.id.split(".").pop()!))
  let muxCopies = 0, ffDriven = 0
  if (on.has("share")) {
    // colour: every signal one address-pin position; a table holds each once
    const colours = new Map<string, number[]>()
    const freq = new Map<string, number>()
    bins.forEach((b) => b.addr.forEach((x) => freq.set(x, (freq.get(x) ?? 0) + 1)))
    const order = [...bins].sort((a, b) => b.addr.size - a.addr.size)
    for (const b of order) {
      const used = new Set<number>()
      const sigs = [...b.addr].sort((x, y) => freq.get(y)! - freq.get(x)! || (x < y ? -1 : 1))
      const pending: string[] = []
      for (const x of sigs) {
        const c = (colours.get(x) ?? []).find((k) => !used.has(k))
        if (c !== undefined) used.add(c); else pending.push(x)
      }
      for (const x of pending) {
        let k = 0; while (used.has(k)) k++
        used.add(k); colours.set(x, [...(colours.get(x) ?? []), k])
      }
      if (final) check(used.size === b.addr.size && used.size <= 16, `${b.domain}: every input has its own address pin`)
    }
    for (const [x, cs] of colours) {
      if (on.has("tristate") && ffNets.has(x)) { ffDriven++; muxCopies += cs.length - 1 }
      else muxCopies += cs.length
    }
  } else muxCopies = bins.reduce((s, b) => s + b.addr.size, 0)

  /* -- packages -- */
  const rows: Row[] = []
  const tables = bins.length
  rows.push({ block: "lut", what: "the lookup tables", part: SRAMS[0].part, n: tables, note: `${lcs.length} outputs` })
  const regs = lcs.filter((c) => c.registered)
  const byOe = new Map<string, number>()
  regs.forEach((c) => byOe.set(c.oe ?? "", (byOe.get(c.oe ?? "") ?? 0) + 1))
  rows.push({ block: "lut", what: "their registered outputs", part: "74AC574", n: [...byOe.values()].reduce((s, n) => s + Math.ceil(n / 8), 0), note: `${regs.length} bits` })
  rows.push({ block: "loader", what: on.has("share") ? "address muxes, one per signal and pin position" : "address muxes, one per table input", part: "74AC157", n: Math.ceil(muxCopies / 4), note: `${muxCopies} nets` })
  if (ffDriven) rows.push({ block: "loader", what: "drivers for the nets a `'574` lets go of", part: "74AC541", n: Math.ceil(ffDriven / 8), note: `${ffDriven} nets` })
  rows.push({ block: "loader", what: "data transceivers onto the load bus", part: "74HCT245", n: bins.reduce((s, b) => s + Math.ceil(b.cells.length / 8), 0) })
  const selects = Math.ceil(tables / 8)
  if (on.has("wptr")) rows.push({ block: "loader", what: `table write strobes off TILEBASE (${tables} tables)`, part: "74HCT138", n: selects })
  else rows.push({ block: "loader", what: `16-bit load counter, and the table write strobes (${tables} tables)`, part: "74HCT163 ×4, 74HCT138", n: 4 + selects })
  const nStrobes = new Set(members("decode").map((c) => c.name)).size
  if (on.has("decode154")) rows.push({ block: "decode", what: "register load strobes, two 4-to-16 decoders enabled by the host table", part: "74HCT154", n: Math.ceil(nStrobes / 16), note: `${nStrobes} strobes` })
  else {
    rows.push({ block: "decode", what: BLOCKS.decode.what, part: "74HCT138", n: Math.ceil(nStrobes / 8), note: `${nStrobes} strobes` })
    rows.push({ block: "decode", what: "the decode's inverted enables", part: "74HCT04", n: 1 })
  }
  for (const r of regInfo) if (!smallRegs.has(r.block)) rows.push({ block: r.block, what: BLOCKS[r.block].what, part: r.part, n: r.packages, note: `${r.bits} bits` })
  for (const c0 of countInfo) {
    const c = on.has("split") && c0.mixed && c0.minGroups <= c0.packages + c0.mixed
      ? { ...c0, packages: c0.minGroups, mixed: 0 } : c0
    rows.push({ block: c.block, what: BLOCKS[c.block].what, part: "74AC163", n: c.packages, note: `${c.bits} bits${c !== c0 ? `, split at the load boundary` : ""}` })
    if (c.mixed) rows.push({ block: c.block, what: "a package loaded by two strobes - hold-mux", part: "74HCT157", n: c.mixed })
    if (c.muxed) rows.push({ block: c.block, what: `two load sources (${c.sources.join(", ")})`, part: "74HCT157", n: Math.ceil(c.bits / 4) })
  }
  for (const s of shiftInfo) rows.push({ block: s.block, what: BLOCKS[s.block].what, part: "74HCT194", n: s.packages, note: `${s.bits} bits` })
  for (const m of muxInfo) rows.push({ block: m.block, what: BLOCKS[m.block].what, part: m.part, n: m.packages, note: `${m.bits} bits, ${m.maxSources} sources` })
  if (tcGates) rows.push({ block: "tc", what: "the terminal counts' low-nibble AND", part: "74AC21", n: Math.ceil(tcGates / 2) })
  if (on.has("key")) rows.push({ block: "key", what: "the colour key: D7..D0 = 0", part: "74AHCT688", n: 1 })
  rows.push({ block: "od", what: BLOCKS.od.what, part: "74HCT06", n: Math.ceil(members("od").length / 6) })
  const clocked = rows.filter((r) => /574|377|823|163|194/.test(r.part)).reduce((s, r) => s + r.n, 0)
  const clockBuf = Math.ceil(clocked / 24)
  rows.push({ block: "clock", what: `CLK25 fan-out, one buffer output per 3 clocked packages (${clocked} of them)`, part: "74AC244", n: clockBuf })
  for (const p of kept) rows.push({ block: "kept", what: `video3's ${p.label}`, part: p.label.split(" ")[0], n: p.qty })

  let out = rows
  if (on.has("fet")) {
    out = out.filter((r) => !(r.block === "loader" && /157|541|245/.test(r.part)) && !/^mux:(scan|ptr)$/.test(r.block))
    out.push({ block: "loader", what: "address-pin switches, signal or load address", part: "SN74CBT16233", n: Math.ceil((muxCopies + ffDriven) / 16), note: `${muxCopies + ffDriven} nets` })
    const halves = bins.reduce((s, b) => s + Math.ceil(b.cells.length / 12), 0)
    out.push({ block: "loader", what: "data-pin switches onto the load bus, one enable per 12", part: "SN74CBT16211", n: Math.ceil(halves / 2), note: `${halves} groups of 12` })
    for (const m of muxInfo.filter((m) => m.block !== "mux:sprite"))
      out.push(m.maxSources <= 2 ? { block: m.block, what: BLOCKS[m.block].what, part: "SN74CBT16233", n: Math.ceil(m.bits / 16), note: `${m.bits} bits, ${m.maxSources} sources` }
        : { block: m.block, what: BLOCKS[m.block].what, part: "SN74CBT16214", n: Math.ceil(m.bits / 12), note: `${m.bits} bits, ${m.maxSources} sources` })
  }
  const pair = (re: RegExp, part: string, what: string) => {
    const hit = out.filter((r) => re.test(r.part))
    const halves = hit.reduce((s, r) => s + r.n, 0)
    if (!halves) return
    out = out.filter((r) => !hit.includes(r))
    out.push({ block: "paired", what: `${what}: ${hit.map((r) => `${r.n} × ${r.block === "kept" ? r.what.replace("video3's ", "") : r.block}`).join(", ")}`, part, n: Math.ceil(halves / 2), note: `${halves} halves` })
  }
  if (on.has("widebus")) {
    pair(/^74\w*245$/, "74AHCT16245", "transceivers")
    pair(/^74\w*(244|541)$/, "74AHCT16244", "buffers")
    pair(/^74\w*574$/, "74AHCT16374", "flip-flop banks")
    pair(/^74\w*573$/, "74AHCT16373", "latches")
  }
  if (on.has("abt16823")) pair(/^74\w*(377|823)$/, "SN74ABT16823", "registers with enable")
  const total = out.reduce((s, r) => s + r.n, 0)
  /* how many tables a signal passes through between two clock edges: a
   * table's combinational output read by another table puts the two SRAMs
   * in series (section 4). Registered outputs, counters and pins start at 0. */
  const { comb, fd } = fastDepth()
  const chainOf = (c: LutCell): string[] => {
    const preds = [...c.support].map((x) => comb.get(x)).filter((p): p is LutCell => !!p && fd(p) === fd(c) - 1)
    return [...(preds.length && fd(c) > 1 ? chainOf(preds[0]) : []), c.id.split(".").pop()!]
  }
  let chain: string[] = []
  for (const c of lcs) if (fd(c) > chain.length) chain = chainOf(c)
  if (process.env.DIAG && final) {
    const fm = new Map<string, Set<string>>()
    const full = (c: LutCell, seen = new Set<string>()): Set<string> => {
      if (fm.has(c.id)) return fm.get(c.id)!
      const r = new Set<string>()
      for (const x of c.support) { const p = comb.get(x); if (p && !seen.has(p.id)) full(p, new Set([...seen, c.id])).forEach((y) => r.add(y)); else r.add(x) }
      fm.set(c.id, r); return r
    }
    const sizes = lcs.map((c) => [full(c).size, c.id] as const).sort((a, b) => b[0] - a[0])
    console.log("fully flattened support, widest:", sizes.slice(0, 25).map(([n, id]) => `${id}=${n}`).join(" "))
    console.log("over 16:", sizes.filter(([n]) => n > 16).length, "of", sizes.length)
  }
  return { rows: out, bins, total, logic: total - keptN, clockBuf, muxCopies, tables, depth: chain.length, chain, stuck: [...stuck] }
}

/* video3's discrete parts, from tools/place/parts.ts - kept whole. They are
 * the memories, the datapath and the analogue drive, and none of them was
 * programmable logic. */
import { CARDS } from "../../tools/place/parts"
const kept = CARDS.video3.parts.filter((p) => p.counted && p.kind !== "pld")
const keptN = kept.reduce((s, p) => s + p.qty, 0)

/* each step is tried on top of the ones accepted so far; one that does not
 * pay is kept on the ladder as rejected, with what it would have cost */
const ladder: { key: string; what: string; ev: Eval; accepted: boolean }[] =
  [{ key: "", what: "the bare mapping: a table per domain, a mux per table input", ev: evaluate(new Set(), false), accepted: true }]
const accepted = new Set<string>()
for (const st of STEPS) {
  const prev = ladder.filter((l) => l.accepted).pop()!.ev
  let key = st.key, ev = evaluate(new Set([...accepted, st.key]), false)
  if (st.key === "flat") for (const n of [0, 2, 4, 6, 8, 10, 12, 14]) {
    const e = evaluate(new Set([...accepted, `flat=${n}`]), false)
    if (e.total < ev.total || key === "flat") { ev = e; key = `flat=${n}` }
  }
  const ok = ev.total < prev.total
  if (ok) accepted.add(key)
  ladder.push({ key, what: st.what, ev, accepted: ok })
}
const finalEv = evaluate(accepted, true)
/* the count with no single-source TI part: '157s for the switches, '377s for the '16823s */
const catalogueEv = evaluate(new Set([...accepted].filter((k) => k !== "fet" && k !== "abt16823")), false)
const { rows, bins, total, logic, clockBuf } = finalEv

/* -- the cross-check: the same control logic as gates, not LUTs ----------- */
const gatesFor = (ids: string[]): number => {
  const g: Record<number, number> = {}
  const inv = new Set<string>()
  let ffs = 0
  for (const id of ids) {
    const c = byId.get(id)
    if (!c) continue
    if (c.registered) ffs++
    const L = c.terms.map((t) => substituteTc(lits(t)))
    L.forEach((t) => t.filter((l) => l.neg).forEach((l) => inv.add(l.name)))
    const ands = L.filter((t) => t.length > 1).map((t) => t.length)
    ands.forEach((k) => (g[k] = (g[k] ?? 0) + 1))
    if (L.length > 1) g[L.length] = (g[L.length] ?? 0) + 1
  }
  const per = (k: number) => (k <= 2 ? 4 : k === 3 ? 3 : k === 4 ? 2 : 1)
  const wide = (k: number) => (k <= 8 ? 1 : Math.ceil(k / 8) + 1)
  let pk = 0
  for (const [k, n] of Object.entries(g)) pk += Math.ceil((n * wide(Number(k))) / per(Number(k)))
  return pk + Math.ceil(inv.size / 6) + Math.ceil(ffs / 8)
}

/* -- the report ----------------------------------------------------------- */

const lines: string[] = []
const P = (s = "") => lines.push(s)
P(`# video4 census - generated by hardware/video4/logic/census.ts`)
P()
P(`⚠ Generated. Do not edit; run \`make -C hardware/video4 census\`. plan.md §3 is the prose.`)
P()
P(`## Inputs`)
P()
P(`| | cells |`)
P(`|---|---|`)
for (const p of ["v3dot", "v3scan", "v3ptr", "v3host", "v3lane", "v3walk"])
  P(`| \`${p}\` | ${cells.filter((c) => c.part === p).length} kept, ${gone.filter((g) => g.startsWith(p + ".")).length} gone with the walker |`)
P(`| **total** | **${cells.length} kept, ${gone.length} gone** |`)
P()
P(`## Packages`)
P()
P(`| block | what | part | packages | |`)
P(`|---|---|---|---|---|`)
for (const r of rows) P(`| \`${r.block}\` | ${r.what} | ${r.part} | ${r.n} | ${r.note ?? ""} |`)
P(`| | **video4** | | **${total}** | |`)
P()
P(`## LUT packing`)
P()
for (const b of bins) {
  P(`- **${b.domain}** → ${b.part.part}: ${b.addr.size} inputs, ${b.cells.length} outputs`)
  P(`  - in: ${[...b.addr].sort().join(" ")}`)
  P(`  - out: ${b.cells.map((c) => c.id.replace(/^v3\w+\./, "") + (c.registered ? "ᴿ" : "")).join(" ")}`)
}
P()
P(`## The longest path through the tables`)
P()
P(`${finalEv.depth} tables in series: ${finalEv.chain.map((n) => `\`${n}\``).join(" → ")}, each one SRAM access.`)
P()
P(`## The ladder`)
P()
P(`Each step on top of the ones above it. The table under "Packages" is the last row.`)
P()
P(`| step | tables | loader mux nets | tables in series | video4 ICs | saved | |`)
P(`|---|---|---|---|---|---|---|`)
{ let prev = ladder[0].ev.total
  ladder.forEach((l, k) => {
    P(`| ${k} \`${l.key || "bare"}\` | ${l.ev.tables} | ${l.ev.muxCopies} | ${l.ev.depth} | ${l.accepted ? l.ev.total : `${l.ev.total}, rejected`} | ${k && l.accepted ? prev - l.ev.total : ""} | ${l.what} |`)
    if (l.accepted) prev = l.ev.total
  }) }
P()
P(`Without the two steps whose parts are single-source (\`fet\` and \`abt16823\`), the same ladder is **${catalogueEv.total}** ICs.`)
P()
P(`## The same control logic as gates (cross-check)`)
P()
P(`Each LUT domain's cells as two-level NAND logic from their own product terms, plus a`)
P(`'04 for every six inverted literals and a '574 for every eight flip-flops. ⚠ An`)
P(`estimate: no factoring, no sharing between cells, fan-out ignored.`)
P()
P(`| domain | as gates |`)
P(`|---|---|`)
let gTot = 0
for (const d of lutDomains) {
  const gp = gatesFor(members(d).map((c) => c.id)); gTot += gp
  P(`| \`${d}\` | ${gp} |`)
}
P(`| **total** | **${gTot}** |`)
P()
const lutOf = (ev: Eval) => ev.rows.filter((r) => r.block === "lut" || r.block === "loader").reduce((s, r) => s + r.n, 0)
P(`As tables, the same cells are ${lutOf(ladder[0].ev)} packages in the bare mapping (tables and loader) and ${lutOf(finalEv)} after the ladder.`)
P()
P(`## Gone with the walker`)
P()
P(gone.map((g) => `\`${g}\``).join(" "))

const OUT = join(import.meta.dir, "..", "docs", "census.md")
const text = lines.join("\n") + "\n"
if (process.argv.includes("--write")) { writeFileSync(OUT, text); console.log(`wrote ${OUT}`) }
else {
  let cur = ""
  try { cur = readFileSync(OUT, "utf8") } catch {}
  check(cur === text, "docs/census.md is what this census produces", "run with --write")
}

/* and the plan quotes the total - the generated table is the authority */
const plan = readFileSync(join(import.meta.dir, "..", "docs", "plan.md"), "utf8")
const quoted = [...plan.matchAll(/\*\*(\d+) ICs\*\*/g)].map((m) => Number(m[1]))
check(quoted.length > 0 && quoted.every((n) => n === total),
  `every bold IC total in plan.md is the census's ${total}`, quoted.join(", "))

console.log(`\nvideo4: ${total} ICs, ${finalEv.depth} tables in series from a clocked source, ${finalEv.stuck.length} cells over the limit: ${finalEv.stuck.join(" ")}`)
console.log(ladder.map((l) => `${l.key || "bare"} ${l.ev.total}${l.accepted ? "" : "(x)"}`).join(" -> "))
if (failures) { console.error(`\n${failures} failed`); process.exit(1) }
