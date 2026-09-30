#!/usr/bin/env python3
"""pcsfile.py - reading a real PCS table off a real disk.

⭐⭐ A SAVED TABLE IS AN ATARI DOS BINARY-LOAD FILE, and that is the whole
format.  `DISK.s`'s `SAVE` (line 373) sets `BSPARM` to `PBBASE`..`MIDBTM` and
calls `BSAVE`; `LOAD` (line 259) reads `$FF $FF`, then repeating
`start, end` address pairs each followed by `end - start + 1` bytes.  One
segment starts at **`$4B00`**, and that segment IS the table:

    $4B00  LOGIC[24]   six three-input AND gates, {in0, in1, in2, action}
    $4B18  WSET[4]     gravity, speed, kick, elasticity
    $4B1C  PBDATA      the object count, the record lengths, then the records
    ...    the free-hand (magnifier) layer, run-length compressed

⛔ AND THE RECORDS HOLD 6502 ADDRESSES, which is the one thing that cannot
survive the change of machine (`software/pcs/docs/pcs.md` 5b).  A library object's
tail carries a bitmap pointer at `L[0..1]` and three proc vectors at
`L[10..15]`, all of them absolute.  ⭐ They are recoverable EXACTLY rather than
guessed: `RUN.s`'s own `EQU` chain gives every part's bitmap a numeric address
(`BITMAPS EQU $7B00`, `LFLIPB EQU LAUNCHERB+$48`, ...), so `L[0..1]` names the
template, and the template names the part type.  That is the re-keying the port
does on load, and it needs no table of its own.

⚠ THE DEFAULT TABLE IS NOT IN THE MIT SOURCE RELEASE.  `$4B00` is assembled by
no source file - `GOATARI.s` is `ORG $4B45`, forty-one bytes into `PBDATA` - and
both `pcs-source*.dsk` are the DEVELOPMENT disks: their DOS 3.3 catalogs hold
only `.S`, `.O`, `GPAK.OBJ`, `BITMAPS.OBJ` and the title pictures, with no
deleted entries.  `find_tables()` below is what to point at a GAME disk.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import pcsasm as A                                             # noqa: E402
import pcsobj                                                  # noqa: E402
import pcspak as K                                             # noqa: E402

PBBASE = 0x4B00         # LOGIC
WSET = 0x4B18
PBDATA = 0x4B1C
BITMAPS = 0x7B00


# ── the Atari DOS binary-load format ───────────────────────────────────────
def apple_bin(blob):
    """⭐ An APPLE DOS 3.3 BINARY FILE: two bytes of load address, two of
    length, then the payload.  The retail disk's `DEMO1.PB`..`DEMO4.PB` are
    these, loading at `$4000`."""
    if len(blob) < 4:
        return None
    addr = blob[0] | (blob[1] << 8)
    n = blob[2] | (blob[3] << 8)
    if n == 0 or 4 + n > len(blob) + 256:
        return None
    return addr, bytes(blob[4:4 + n])


def segments(blob):
    """Every (start, bytes) of an Atari binary-load file.

    ⚠ `$FF $FF` heads the file and MAY repeat before any segment - Atari DOS
    allows it and `LOAD`'s `RDDRC` loop re-reads four bytes each time round,
    so a second `$FF $FF` simply reads as a segment from $FFFF to $FFFF.  This
    skips them, which is what every loader in practice does.
    """
    out, i = [], 0
    if len(blob) < 6 or blob[0] != 0xFF or blob[1] != 0xFF:
        return out
    i = 2
    while i + 4 <= len(blob):
        if blob[i] == 0xFF and blob[i + 1] == 0xFF:
            i += 2
            continue
        lo = blob[i] | (blob[i + 1] << 8)
        hi = blob[i + 2] | (blob[i + 3] << 8)
        i += 4
        if hi < lo:
            break
        n = hi - lo + 1
        out.append((lo, bytes(blob[i:i + n])))
        i += n
    return out


def find_tables(blob, minobj=4):
    """⭐ EVERY PCS TABLE IN A BLOB - point it at a disk image.

    A table is a binary-load segment that starts at or spans `$4B00` and whose
    object area walks cleanly.  ⚠ It also finds a table that is simply SITTING
    in a disk's sectors with no file header, because the shipped default is a
    memory image and not a saved file - so the raw walk is tried at every
    offset as well.
    """
    found = []
    a = apple_bin(blob)
    if a:
        objs = _walk(a[1], 28, minobj)          # LOGIC[24] + WSET[4]
        if objs:
            found.append(('Apple .PB at $%04X' % a[0], 28, objs))
    for start, data in segments(blob):
        if start <= PBDATA < start + len(data):
            objs = _walk(data, PBDATA - start, minobj)
            if objs:
                found.append(('segment $%04X' % start, PBDATA - start, objs))
    for i in range(len(blob) - 8):
        objs = _walk(blob, i, minobj)
        if objs:
            found.append(('raw', i, objs))
    return found


def _walk(d, i, minobj):
    """The object area at `d[i]`, strictly, or None.

    ⭐ Every constraint here is one `PPAK.s` itself relies on, which is what
    makes this a test rather than a guess: `PBDATA[0]` is the count AND the
    offset to the first record, object 0 is the backdrop B-polygon, a plain
    polygon's record is exactly `3 + 2n` bytes and a library part's is longer.
    """
    if i >= len(d):
        return None
    c = d[i]
    if not minobj <= c <= 127 or i + 1 + c > len(d):
        return None
    lens, off, objs = d[i + 1:i + 1 + c], i + 1 + c, []
    for ln in lens:
        if ln < 9 or off + ln > len(d):
            return None
        r = d[off:off + ln]
        objid, fill, n = r[0], r[1], r[2]
        if objid not in (1, 2, 3) or not 3 <= n <= 63:
            return None
        if objid == 3 and ln < 3 + 2 * n + 16:
            return None
        if objid != 3 and ln != 3 + 2 * n:
            return None
        xs, ys = list(r[3:3 + n]), list(r[3 + n:3 + 2 * n])
        if max(xs) > 200 or max(ys) > 200:
            return None
        objs.append((objid, fill, xs, ys, bytes(r[3 + 2 * n:])))
        off += ln
    if objs[0][0] != 2:                 # object 0 is the backdrop
        return None
    return objs


# ── the re-keying ──────────────────────────────────────────────────────────
_BMP = None


def bitmap_map():
    """⭐⭐ Every template's BITMAP OFFSET to its index - and the OFFSET is the
    point.  `RUN.s`'s `EQU` chain gives each part's art an address relative to
    `BITMAPS`, and the Atari puts `BITMAPS` at `$7B00` while the Apple II puts
    it at `$7000` with THE SAME CHAIN after it (`LFLIPB EQU LAUNCHERB+$48` in
    both).  Keyed on the offset, one map reads a table saved by either machine.

    ⚠ Nine parts share a blob and reference it with a displacement
    (`DA ROLLB+30`), so the key is the resolved offset and not the symbol."""
    global _BMP
    if _BMP is None:
        import pcsparts
        e = A.equs('RUN.s')
        base = e['BITMAPS']
        _BMP = {}
        for p in pcsparts.parts():
            if not p.lib or not p.bmpref:
                continue
            _BMP[_addr(p.bmpref, e) - base] = p.index
    return _BMP


# ⭐ Where each machine put the art.  A loaded table is matched against both,
# and the one under which EVERY library object resolves is the one it came from.
# ⭐⭐ ... AND HOW MANY PIXELS ITS BYTES HOLD.  The Atari's ANTIC mode F is
# eight pixels to the byte and the Apple's hi-res is SEVEN, and a record stores
# the art's left edge as (byte column, bit) - `HDIV8`/`HMOD8` on one machine and
# the sevens on the other.  ⭐ Chunky 8bpp has no shift at all (pcs.md 4), so
# the port collapses the pair into ONE pixel column, and this is the number that
# does it: `L[3]*BPB + L[4]`, checked against every object's own bounding box.
BITMAP_BASES = ((0x7B00, 8),        # Atari 800
                (0x7000, 7))        # Apple II


def _addr(expr, vals):
    """`ROLLB+30` or `LANEB+10` - a symbol and an optional decimal offset."""
    expr = expr.strip()
    for op in ('+', '-'):
        if op in expr:
            a, b = expr.split(op, 1)
            v = vals[a.strip()]
            d = int(b.strip(), 16) if b.strip().startswith('$') else int(b.strip())
            return v + d if op == '+' else v - d
    return vals[expr]


def rekey(objs):
    """⛔ THE ONE THING THAT CANNOT SURVIVE THE CHANGE OF MACHINE.

    A loaded library record carries a 6502 bitmap pointer at `L[0..1]` and three
    6502 vectors at `L[10..15]`.  The port replaces the first with the TEMPLATE
    INDEX - which is how the part finds its picture - and the second with the
    PART TYPE - which is how it finds its three procs (pcs.md 5b).  ⭐ Both come
    from the bitmap address, exactly, so nothing is guessed and a record whose
    pointer names no template is an error rather than a default.
    """
    import pcsparts
    m = bitmap_map()
    tmpl = pcsparts.parts()
    # ⭐ Which machine saved this?  The one whose BITMAPS base makes every
    # library object's pointer land on a template.
    libs = [o[4] for o in objs if o[0] == K.LIBOBJ]
    base, bpb = BITMAP_BASES[0]
    for b, n in BITMAP_BASES:
        if all(((L[0] | (L[1] << 8)) - b) in m for L in libs if len(L) >= 2):
            base, bpb = b, n
            break
    out, bad = [], []
    for k, (objid, fill, xs, ys, L) in enumerate(objs):
        L = bytearray(L)
        if objid == K.LIBOBJ:
            a = (L[0] | (L[1] << 8)) - base
            if a not in m:
                bad.append('object %d: bitmap +$%04X names no template' % (k, a))
                continue
            i = m[a]
            kind = pcsobj.kind_of(tmpl[i])
            if kind is None:
                bad.append('object %d: template %s has no port part type'
                           % (k, tmpl[i].name))
                continue
            L[pcsobj.L_TMPL] = i
            L[pcsobj.L_TYPE] = pcsobj.TYPEID[kind]
            # ⭐ (byte column, bit) -> ONE pixel column.  ⚠ Checked, not
            # assumed: for every library object in the four shipped tables,
            # `L[3]*bpb + L[4]` is the left edge of its own bounding box.
            L[pcsobj.L_PX] = (L[pcsobj.L_PX] * bpb + L[pcsobj.L_XM]) & 0xFF
            L[pcsobj.L_XM] = 0
        o = K.Obj(objid, fill, xs, ys, L)
        out.append(o)
    return out, bad


def load(path, height=240):
    """A `.PB` off disk, as `pcspak.Obj`s the port can scan.

    ⚠ It does NOT move the table: a file authored for a 192-row world loads
    into the top of a 240-row one, which is what pcs.md 3 says and what a
    version byte in the port's own container will record.
    """
    blob = open(path, 'rb').read()
    t = find_tables(blob)
    if not t:
        raise ValueError('%s carries no PCS table' % path)
    where, off, objs = t[0]
    got, bad = rekey(objs)
    for o in got:
        o.align()
    return got, bad, where


# ── the four tables PCS ships with ─────────────────────────────────────────
DEMOZIP = 'software/pcs/reference/a2_asimov_pinball_construction_set.zip'


def demo_tables(root=None, art=False):
    """⭐⭐ `DEMO1.PB`..`DEMO5.PB` OFF THE RETAIL DISKS, as objects this port
    can scan.  ⭐ DEMO5 is ASTRO BLAST, and only the FASTDSK rip carries it
    (`Pinball Construction Set (FASTDSK RIP NO T06).dsk`); the Asimov image
    stops at DEMO4.

    ⛔ THE BYTES ARE NOT IN THIS REPOSITORY AND MUST NOT BE.  They are Bill
    Budge's shipped game data, not the MIT-licensed sources, and
    `software/pcs/reference/pcs-source/README.md`'s rule is that **the right to redistribute is the
    criterion** - the same rule that purged Apple's ROM and the CHM archives on
    2026-09-04.  So this reads them out of a disk image the user supplies
    locally (`.gitignore` covers `reference/**/*.zip`), and everything
    downstream treats "absent" as normal.

    Returns [(name, logic, wset, objs)], newest reading first, or [] - and
    with `art`, [(name, logic, wset, objs, (layer, title))] (split_art).
    """
    import glob
    import zipfile
    root = root or os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                '..', '..', '..')
    imgs = []
    for z in sorted(glob.glob(os.path.join(root, 'software', 'pcs', 'reference', '*.zip'))):
        try:
            with zipfile.ZipFile(z) as zf:
                for n in zf.namelist():
                    if n.lower().endswith(('.dsk', '.po', '.do')):
                        imgs.append((os.path.basename(n), zf.read(n)))
        except Exception:
            pass
    for d in sorted(glob.glob(os.path.join(root, 'software', 'pcs', 'reference', '*.dsk'))):
        imgs.append((os.path.basename(d), open(d, 'rb').read()))
    out = []
    # ⭐ DEDUPED BY PAYLOAD.  The two disks overlap - `DEMO 1` on pinball2 is
    # `DEMO1` and `META PIN` is `DEMO2`, byte for byte - and an identical table
    # under a second name costs a kilobyte of a module that has to fork.
    # ⭐ AND BY NAME, first reading wins.  The FASTDSK rip's `DEMO4.PB` is
    # the retail DEMO4 with six state bytes of one object changed - a table
    # saved after a game - and two tables called DEMO4 are one `demo4.pbt`
    # on the card, whichever was written last.
    seen, names = set(), set()
    for _who, img in imgs:
        for t in _tables_on(img):
            key = (bytes(t[1]), bytes(t[2]),
                   b''.join(bytes([o.objid, o.fillcolor, o.n]) + bytes(o.x) +
                            bytes(o.y) + bytes(o.L) for o in t[3]))
            if key in seen or t[0] in names:
                continue
            seen.add(key)
            names.add(t[0])
            out.append(t)

    # ⭐ PCSTBLS="first-last" keeps only that slice, because all of them at once
    # is 32 KB of table and `pcs` then fails to fork with E$MemFul (207).  The
    # contact sheet builds one batch at a time; everything else takes them all.
    sel = os.environ.get('PCSTBLS')
    if sel:
        a, _, b = sel.partition('-')
        out = out[int(a):int(b) + 1 if b else int(a) + 1]
    return out if art else [t[:4] for t in out]


def _tables_on(img):
    out = []
    fast = _rle01(img)
    for name, blob in _dos33_files(img):
        if not name.endswith('.PB'):
            continue
        a = apple_bin(blob)
        if not a:
            continue
        p = a[1]
        objs = _walk(p, 28, 4)
        if not objs:
            continue
        got, bad = rekey(objs)
        if bad:
            continue
        for o in got:
            o.align()
        c = p[28]
        page = art_page(p[29 + c + sum(p[29:29 + c]):], fast)
        out.append((name, list(p[:24]), list(p[24:28]), got,
                    split_art(page) if page else ((), ())))
    return out


# ══ THE SAVED SCREEN ═══════════════════════════════════════════════════════
# ⭐⭐ A SAVED TABLE IS ITS HI-RES SCREEN AS WELL AS ITS OBJECTS.  SAVE
# (DISK.s:373) draws the display with SCANMODE=$80, which takes the objects
# back OFF the screen, and COMPRESSes what is left - the free-hand art the
# FATBITS editor drew, and the table's title beside it - after the object
# records.  LOAD draws the objects and decompresses the art over them.
#
# ⭐ TWO RELEASES, TWO CODINGS, and the disk says which.  The Asimov disk's
# loader ($D619) XORs literals onto the page and reads `80 N` as N bytes
# skipped (0 = 256), `80 01` ending it - so a literal $80 cannot be written at
# all, and the compressor writes the black it means as a skip.  The FASTDSK
# rip's ($D772) reads `01 N` as N zeros and `01 01` as the end, and any other
# byte L as L literals (0 = 256); its screen runs past $3FFF, which is cut.
# ⚠ FOUR TABLES ON pinball2.dsk DO NOT DECODE TO ONE PAGE under the Asimov
# loader - FASTER short, ILL SECRETS, THE HOOK and HIT AND ROOM long - and the
# loader is transliterated exactly, so they are not a rule this reads wrong.
# They ship with no art rather than with a wrong picture.
PAGE = 8192


def _rle01(img):
    """Is this image's loader the FASTDSK one?  Its code says so."""
    return b'\xb1\x91\xc9\x01\xd0\x34' in img


def art_page(t, fast=False):
    """The 8,192-byte page the saved stream `t` decodes to, or None."""
    o, i = bytearray(), 0
    if fast:
        while i < len(t) and len(o) < PAGE:
            b = t[i]
            if b == 1:
                if i + 1 >= len(t) or t[i + 1] == 1:
                    break
                o += bytes(t[i + 1] or 256)
                i += 2
            else:
                n = b or 256
                o += t[i + 1:i + 1 + n]
                i += 1 + n
        return bytes(o[:PAGE]) if len(o) >= PAGE else None
    while i + 1 < len(t):
        b = t[i]
        if b == 0x80:
            if t[i + 1] == 1:
                break
            o += bytes(t[i + 1] or 256)
            i += 2
        else:
            o.append(b)
            i += 1
    return bytes(o) if len(o) == PAGE else None


# The colours the art is drawn in: pcspal.PAINT's, by name.
_WHITE, _GREEN, _VIOLET, _ORANGE, _BLUE = 1, 2, 3, 5, 9


def hires_rows(page):
    """⭐ THE PAGE AS AN NTSC SET SHOWED IT: 192 rows of 280 palette indices.
    A lit pixel beside a lit one is white; alone it is its column's colour,
    violet/green or blue/orange by the byte's bit 7; and a dark pixel between
    two lit ones takes their colour - which is what turns the FATBITS
    editor's striped letters into the solid ones the author saw."""
    rows = []
    for y in range(192):
        a = (y & 7) * 0x400 + ((y >> 3) & 7) * 0x80 + (y >> 6) * 0x28
        bits, pal = [], []
        for bx in range(40):
            b = page[a + bx]
            for k in range(7):
                bits.append(b >> k & 1)
                pal.append(b >> 7)

        def hue(x):
            if pal[x]:
                return _BLUE if x % 2 == 0 else _ORANGE
            return _VIOLET if x % 2 == 0 else _GREEN
        r = [0] * 280
        for x in range(280):
            lt = bits[x - 1] if x else 0
            rt = bits[x + 1] if x < 279 else 0
            if bits[x]:
                r[x] = _WHITE if (lt or rt) else hue(x)
            elif lt and rt:
                r[x] = hue(x - 1)
        rows.append(r)
    return rows


TITLE_X = 154               # past every shipped table's art (DEMO4 ends at 153)
TITLE_W = 126               # to the page's right edge, 279


def split_art(page):
    """⭐ (layer, title): the playfield's pixels as the free-hand layer's
    (y, x, colour) triples, and the rest as (y, x0, x1, colour) runs with x
    counted from TITLE_X - which is pcsfile.inc's "PT" section."""
    rows = hires_rows(page)
    layer = [(y, x, r[x]) for y, r in enumerate(rows)
             for x in range(TITLE_X) if r[x]]
    title = []
    for y, r in enumerate(rows):
        x = TITLE_X
        while x < TITLE_X + TITLE_W:
            if r[x]:
                s0 = x
                while x < TITLE_X + TITLE_W and r[x] == r[s0]:
                    x += 1
                title.append((y, s0 - TITLE_X, x - 1 - TITLE_X, r[s0]))
            else:
                x += 1
    return layer, title


# ⛔ AN IMAGE CAN BE IN EITHER SECTOR ORDER AND THE CATALOG READS THE SAME WAY
# IN BOTH.  DOS order stores sector n at offset n; ProDOS order interleaves, and
# a `.dsk` that is really a `.po` gives perfect FILE NAMES and garbage FILE
# DATA - because the catalog and the VTOC happen to live on sectors the two
# orders agree about.  `pinball2.dsk` is one, and it read as six damaged files
# until the order was tried the other way, whereupon it gave up twenty-five.
PRODOS_ORDER = (0, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 15)


def _dos33_files(img, order=None):
    """Every file on an Apple II DOS 3.3 disk image, as (name, bytes).

    ⭐ THE SECTOR ORDER IS DETECTED, not assumed: the image is read both ways
    and the one that yields more files whose contents are plausible wins.

    ⚠ The catalog chains sector to sector and a damaged disk can loop, so the
    walk remembers where it has been - a hang is worse than a failure.
    """
    if order is None:
        best, bestn = (), -1
        for o in ((), PRODOS_ORDER):
            n = 0
            for nm, b in _dos33_files(img, o):
                a = apple_bin(b)
                if a and a[0] in (0x4000, 0x0800, 0x2000, 0x0300):
                    n += 1
            if n > bestn:
                best, bestn = o, n
        order = best

    def ts(t, s):
        if order and 0 <= s < 16:
            s = order[s]
        if not 0 <= s < 16 or not 0 <= t < 35:
            return b'\0' * 256
        o = (t * 16 + s) * 256
        return img[o:o + 256] if 0 <= o and o + 256 <= len(img) else b'\0' * 256
    v = ts(17, 0)
    t, s = v[1], v[2]
    seen = set()
    while t and t < 35 and (t, s) not in seen:
        seen.add((t, s))
        c = ts(t, s)
        for k in range(7):
            e = c[11 + k * 35:11 + (k + 1) * 35]
            if e[0] in (0, 0xFF) or e[0] >= 35:
                continue
            name = ''.join(chr(b & 0x7F) for b in e[3:33]).rstrip()
            tt, ss, data, seen2 = e[0], e[1], bytearray(), set()
            while tt and tt < 35 and (tt, ss) not in seen2:
                seen2.add((tt, ss))
                L = ts(tt, ss)
                for i in range(12, 256, 2):
                    if L[i] or L[i + 1]:
                        if L[i] < 35:
                            data += ts(L[i], L[i + 1])
                tt, ss = L[1], L[2]
            yield name, bytes(data)
        t, s = c[1], c[2]


if __name__ == '__main__':
    if len(sys.argv) < 2:
        print('usage: pcsfile.py FILE [FILE...]   - find and dump any PCS table')
        m = bitmap_map()
        print('%d template bitmap addresses, $%04X..$%04X'
              % (len(m), min(m), max(m)))
        sys.exit(0)
    for p in sys.argv[1:]:
        blob = open(p, 'rb').read()
        t = find_tables(blob)
        if not t:
            print('%-40s no table' % p)
            continue
        for where, off, objs in t[:3]:
            print('%-40s %s at +0x%04X: %d objects' % (p, where, off, len(objs)))
            got, bad = rekey(objs)
            for b in bad:
                print('    ⚠ %s' % b)
            for i, o in enumerate(got[:40]):
                kind = 'BPOLY' if o.objid == 2 else ('POLY' if o.objid == 1
                                                     else 'LIB tmpl %d' % o.L[0])
                print('    %2d %-12s fill %3d  %2d vertices  x %d..%d y %d..%d'
                      % (i, kind, o.fillcolor, o.n, min(o.x), max(o.x),
                         min(o.y), max(o.y)))