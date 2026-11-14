#!/usr/bin/env python3
"""Extract the STM32H7B0RB's LQFP64 pinout from its datasheet (DS13196 Table 7).

    python3 video7/logic/extract-pins.py [datasheet.pdf] > video7/logic/lqfp64.json
    (make -C hardware/video7 pins)

Writes one record per LQFP64 pin: its number, name, type (I/O, S, I), I/O
structure (FT, FT_a, TT, ...) and its alternate and additional functions, as
the datasheet prints them. budget.ts checks video7's pin assignment against
this file, so the assignment is checked against the datasheet and not against
anyone's reading of it.

The datasheet is reference/datasheets/DS_stm32h7b0rb.pdf, which is not in git;
the JSON is, so the check runs without it.
"""
import json, re, subprocess, sys

pdf = sys.argv[1] if len(sys.argv) > 1 else "../reference/datasheets/DS_stm32h7b0rb.pdf"
L = subprocess.run(["pdftotext", "-layout", pdf, "-"], capture_output=True, text=True, check=True).stdout.split("\n")
start = next(i for i, l in enumerate(L) if "Table 7. STM32H7B0xB pin/ball definition" in l and i > 3000)
end = next(i for i, l in enumerate(L) if "Table 8. Port A alternate functions" in l)

blocks, blk = [], []
for l in L[start:end]:
    if l.strip() == "":
        if blk: blocks.append(blk); blk = []
    else:
        # footnote markers ("M1 (3)") would shift the columns
        blk.append(re.sub(r"\s?\(\d\)(?=\s)", lambda m: " " * len(m.group(0)), l))
if blk: blocks.append(blk)

# columns: UFBGA176+25 (blank on some rows), UFBGA169, LQFP64, LQFP100, LQFP144, LQFP176,
# [name], type, structure
pos = re.compile(r"^\s*(?:\S+\s+)?\S+\s+(\d+|-)\s+(\d+\S*|-)\s+(\d+\S*|-)\s+(\d+\S*|-)\s+(?:(\S+)\s+)?(I/O|ANA|I|S)\s+(\S+)")
pins = {}
for b in blocks:
    for k, l in enumerate(b):
        m = pos.match(l)
        if not m:
            continue
        q64 = m.group(1)
        if q64 == "-":
            break
        text = " ".join(x.strip() for x in b)
        name = m.group(5)
        if not name or not re.match(r"^(P[A-K]\d+|V\w+|NRST|BOOT0)", name):
            n = re.search(r"\b(P[A-K]\d+)", text)
            name = n.group(1) if n else (name or "?")
        name = re.sub(r"[-(].*", "", name)
        # the alternate-function column: everything right of the structure column, every line of the block
        col = m.end(7)
        af = " ".join(x[col:].strip() for x in b if len(x) > col)
        funcs = sorted(set(t for t in re.split(r"[,\s/]+", af) if re.fullmatch(r"[A-Z][A-Z0-9_]+", t) and t != "EVENTOUT"))
        pins[int(q64)] = {"pin": int(q64), "name": name, "type": m.group(6), "io": m.group(7), "functions": funcs}
        break

out = [pins[k] for k in sorted(pins)]
print(json.dumps({"source": "DS13196 Rev 7, Table 7, LQFP64 column", "pins": out}, indent=1))
print(f"{len(out)} LQFP64 pins, {sum(p['type'] == 'I/O' and p['name'][0] == 'P' for p in out)} GPIOs", file=sys.stderr)
