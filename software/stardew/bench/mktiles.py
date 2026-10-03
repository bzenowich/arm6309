#!/usr/bin/env python3
"""mktiles.py - the farm's ground tiles: grass, and dirt paths in 8 directions.

    python3 software/stardew/bench/mktiles.py            # writes bench/tiles/
    python3 software/stardew/bench/mktiles.py --check    # and the seam gate only

Writes, in software/stardew/bench/tiles/:

    ground.png          the tile sheet, INDEXED (one palette entry a pixel),
                        32 x 32 tiles, 8 to a row - the art itself
    ground-4x.png       the same, 4x, for looking at
    ground.json         what each tile is: its corner code, its kind, its
                        place on the sheet, and the palette
    ground-demo.png     a 20 x 12 tile field with paths in all 8 directions,
                        bends, a fork, a crossing and a yard, assembled from the
                        sheet - and 2x of it as ground-demo-2x.png

═══ ⭐ THE TILES ARE CHOSEN BY THEIR CORNERS, NOT BY THEIR NEIGHBOURS ══════════

Terrain lives on the tile GRID'S VERTICES (dirt or grass), and a tile is the
picture between four of them.  Its code is

    TL*1 + TR*2 + BL*4 + BR*8          (1 = dirt)

so there are 16 tiles and every one is a different code.  A path is painted
as a run of dirt VERTICES; the map picks every tile from that alone.  That is
what makes all 8 directions work with one set:

    N/S, E/W    a run of vertices along a grid line: the tiles each side of it
                are the half tiles (codes 3, 12, 5, 10), and the path is
                centred on the line between them
    diagonals   a run of vertices along a diagonal: the tiles it crosses have
                dirt at two OPPOSITE corners (codes 9 and 6), and those two are
                drawn as a CONNECTED strip - the marching-squares saddle,
                resolved towards the dirt.  Codes 16 and 17 are the same corners
                drawn as two separate blobs, for two paths that only touch

⭐ WHY IT IS SEAMLESS, AND WHY THAT IS CHECKED RATHER THAN BELIEVED.  A pixel
within MARGIN of an edge depends only on that edge's two corners (the
interpolation coordinate is clamped there), and all the texture noise is
periodic in 32, so the strip either side of a shared edge is computed from the
same numbers whichever two tiles meet there.  The edge shading (the shadow
under the turf, the lit lip of the grass) reads at most SHADE pixels across,
and SHADE < MARGIN.  ⛔ `--check` assembles random vertex maps out of the
SHEET and compares them with the same field rendered over the whole map at
once - seams would be the only difference, so they must be none.

⚠ The palette is 20 entries of 8-bit RGB, chosen as pixel-art ramps and NOT
yet placed in stardew.asm's LUT.  mkstardew.py's art occupies 1..200 and is
dithered; these tiles want flat ramps, and where they go in the 200 is a
decision for when the world is built out of them (stardew.md §2's split).
Entry 0 is the copy engine's key and no tile uses it.
"""
import json
import os
import sys

import numpy as np
from PIL import Image

T = 32                 # tile size
MARGIN = 4             # pixels from an edge that depend on that edge alone
SHADE = 2              # how far the edge shading reads across
assert SHADE < MARGIN
HALF = 14              # a straight path's half-width, px: it is 2 * HALF
THRESH = 1 - (HALF - MARGIN) / (T - 2 * MARGIN)   # ... in the field's units
FADE = 4               # interior texture fades in over this, inside MARGIN

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "tiles")

# ─────────────────────────────────────────────────────────────── the palette
PAL = [
    (0, 0, 0),         # 0  the key - never a visible colour
    # grass, dark to light
    (28, 58, 40),      # 1  deep shadow
    (40, 86, 46),      # 2  shadow
    (58, 118, 52),     # 3  dark
    (80, 146, 58),     # 4  base
    (108, 172, 66),    # 5  light
    (146, 198, 82),    # 6  highlight
    (190, 222, 112),   # 7  blade tip
    # dirt, dark to light
    (66, 42, 30),      # 8  under the turf
    (98, 64, 40),      # 9  shadow
    (128, 88, 54),     # 10 dark
    (156, 112, 70),    # 11 base
    (180, 136, 88),    # 12 light
    (204, 164, 112),   # 13 highlight
    # stones
    (96, 92, 92),      # 14 stone shadow
    (140, 136, 128),   # 15 stone
    (188, 184, 170),   # 16 stone light
    # flowers
    (242, 238, 220),   # 17 white petal
    (248, 206, 64),    # 18 yellow
    (216, 104, 140),   # 19 pink
]
G_DSH, G_SH, G_DK, G_BASE, G_LT, G_HI, G_TIP = 1, 2, 3, 4, 5, 6, 7
D_UND, D_SH, D_DK, D_BASE, D_LT, D_HI = 8, 9, 10, 11, 12, 13
S_SH, S_MID, S_LT = 14, 15, 16
F_WHT, F_YEL, F_PNK = 17, 18, 19


# ─────────────────────────────────────────────── periodic noise (period 32)
def hash2(ix, iy, seed):
    h = (ix * 374761393 + iy * 668265263 + seed * 2147483647) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFF) / 65535.0


def pnoise(x, y, cell, seed):
    """Value noise on a lattice of `cell` px that wraps every T px, so a tile's
    right edge continues into the next tile's left whatever the tile is."""
    n = T // cell
    fx, fy = x / cell, y / cell
    x0, y0 = np.floor(fx).astype(int), np.floor(fy).astype(int)
    tx, ty = fx - x0, fy - y0
    tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)

    def at(i, j):
        return hash2(i % n, j % n, seed)
    a, b = at(x0, y0), at(x0 + 1, y0)
    c, d = at(x0, y0 + 1), at(x0 + 1, y0 + 1)
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty


def pixhash(x, y, seed):
    """A per-pixel value that is also periodic in T."""
    return hash2(np.mod(x, T), np.mod(y, T), seed)


# ─────────────────────────────────────────────────────────────── the field
def remap(u):
    """Tile-local pixel centre -> interpolation weight, CLAMPED within MARGIN
    of each edge: that clamp is what makes an edge strip a function of that
    edge's two corners only."""
    return np.clip((u + 0.5 - MARGIN) / (T - 2 * MARGIN), 0.0, 1.0)


def field(corners, x, y, saddle=+1, var=0):
    """corners = (TL, TR, BL, BR) in {0, 1}; x, y tile-local, may run past
    0..31 into the neighbours (the clamp makes that the neighbours' value).

    Dirt is a union of three straight shapes, measured in the clamped (s, t)
    square, and the field is 1 - the distance to the nearest:

        a DIAMOND round each dirt corner      |s - cs| + |t - ct|
        a BAND along each edge dirt at both   the distance to that edge
        a STRIP between opposite dirt corners |s + t - 1| or |s - t|

    ⭐ WHY STRAIGHT.  Every shape crosses an edge with one dirt end at the
    same L1 distance from it, so the edge profile is one number whichever
    shape made it - and a 45 degree strip's half-width is then fixed at
    L / sqrt 2.  A round vertex (a disc, or the bilinear's concave lone
    corner) cannot meet that strip without a bead at every vertex or a pinch
    between: both were drawn, and both looked like a string of sausages.
    So a diagonal is uniform and sqrt 2 narrower than a straight path, and a
    bend from straight to diagonal is a 45 degree chamfer."""
    tl, tr, bl, br = corners
    s, t = remap(x), remap(y)
    g = np.full(s.shape, 9.0)
    for on, cs, ct in ((tl, 0, 0), (tr, 1, 0), (bl, 0, 1), (br, 1, 1)):
        if on:
            g = np.minimum(g, np.abs(s - cs) + np.abs(t - ct))
    if tl and tr:
        g = np.minimum(g, t)
    if bl and br:
        g = np.minimum(g, 1 - t)
    if tl and bl:
        g = np.minimum(g, s)
    if tr and br:
        g = np.minimum(g, 1 - s)
    # the strip.  `saddle` < 0 leaves it out of the two saddles only, which
    # is the pair of separate blobs (c09-split, c06-split)
    split = saddle < 0 and (tl + tr + bl + br) == 2
    if tl and br and not split:
        g = np.minimum(g, np.abs(s - t))
    if tr and bl and not split:
        g = np.minimum(g, np.abs(s + t - 1))
    if tl and tr and bl and br:
        g = np.zeros(s.shape)
    # ⛔ capped at 1: no shape ending at a vertex an edge does not share is
    # ever nearer that edge than 1, so past 1 the field is the same number
    # either side - and at 0 it is below THRESH by more than any wobble
    f = 1.0 - np.minimum(g, 1.0)
    # the boundary's wobble: three octaves of periodic noise and a pixel jitter
    xx, yy = np.mod(x, T), np.mod(y, T)
    wob = (pnoise(xx, yy, 16, 10) - 0.5) * 0.16 + (pnoise(xx, yy, 8, 11) - 0.5) * 0.20
    wob = wob + (pnoise(xx, yy, 4, 12) - 0.5) * 0.10 + (pixhash(xx, yy, 13) - 0.5) * 0.05
    if var:
        # ⭐ a variant's OWN outline, in the middle of the tile only: zero
        # within MARGIN + SHADE of every edge, so neither the seam band nor
        # the shading of the border ring can see which variant this is
        own = (pnoise(xx, yy, 8, 1000 + var) - 0.5) * 0.50 \
            + (pnoise(xx, yy, 4, 2000 + var) - 0.5) * 0.12
        wob = wob + own * deep(x, y)
    return f + wob


def dirt_mask(corners, x, y, saddle=+1, var=0):
    return field(corners, x, y, saddle, var) > THRESH


# ────────────────────────────────────────────────────────────── the texture
def inner(x, y):
    """0 within MARGIN of the tile's edges (and outside it), rising to 1
    over FADE: how much of a tile's OWN texture shows.  The ring stays the
    shared texture, so a seam never sees which tile is on the other side."""
    e = np.minimum(np.minimum(x, T - 1 - x), np.minimum(y, T - 1 - y))
    return np.clip((e - MARGIN + 1) / FADE, 0.0, 1.0)


def tex_w(x, y):
    """How much of a variant's own TEXTURE shows: 0 on the edge pixel, 1
    by FADE_T in.  ⭐ Not the ring.  The ring is for the OUTLINE, which a
    neighbour reads across the edge; a pixel's colour is read by nobody, so
    the texture need only meet the shared field AT the edge to run on across
    it.  A shared ring 4 px wide drew the grid - first as a repeating motif,
    then, calmed, as flat lanes between textured tiles."""
    e = np.minimum(np.minimum(x, T - 1 - x), np.minimum(y, T - 1 - y))
    return np.clip(e / FADE_T, 0.0, 1.0)


def deep(x, y):
    """Like inner(), but SHADE further in: how much of a variant's own
    OUTLINE shows.  The ring's shading reads SHADE pixels inward, so the
    outline may only move where no ring pixel can see it."""
    e = np.minimum(np.minimum(x, T - 1 - x), np.minimum(y, T - 1 - y))
    return np.clip((e - MARGIN - SHADE + 1) / FADE, 0.0, 1.0)


def mix(x, y, var, cell_seed):
    """Two octaves of periodic noise; `var` (0 = the shared texture) moves
    the interior to another pattern, cross-faded by tex_w()."""
    xx, yy = np.mod(x, T), np.mod(y, T)
    a, b = cell_seed
    # ⚠ weighted to the FINE octaves: with two variants a code, any big shape
    # in a tile is a motif the eye finds again two tiles later
    n0 = pnoise(xx, yy, 8, a) * 0.35 + pnoise(xx, yy, 4, b) * 0.40 + pnoise(xx, yy, 2, a + b) * 0.25
    # ⚠ the SHARED texture is calmed towards the base tone: it is the one
    # thing every tile has, in the same place, so any motif in it repeats
    # every 32 px and draws the grid.  The variants carry the pattern.
    n0 = 0.5 + (n0 - 0.5) * RINGC
    if not var:
        return n0
    n1 = pnoise(xx, yy, 8, a + 97 * var) * 0.35 + pnoise(xx, yy, 4, b + 97 * var) * 0.40 \
        + pnoise(xx, yy, 2, a + b + 97 * var) * 0.25
    w = tex_w(x, y)
    return n0 * (1 - w) + n1 * w


def vhash(x, y, seed, var, at=None):
    """pixhash, but a variant's own in the interior: the ring keeps the
    shared one, so a blade on the border is the same whichever tile it is.
    `at` is the pixel being DRAWN when that is not (x, y) - a stem reads
    the hash of the blade above it, and it is the stem's place that says
    whose hash that is, or a ring pixel would read the interior's."""
    h = pixhash(x, y, seed)
    if var:
        ax, ay = (x, y) if at is None else at
        own = tex_w(ax, ay) > 0
        h = np.where(own, pixhash(x, y, seed + 7919 * var), h)
    return h


def grass_texture(x, y, var=0):
    """Pixel-art turf: blotches from low-frequency noise in three tones, a
    checker dither where two tones meet, and blades - a light pixel over a
    dark one - scattered by a periodic hash."""
    xx, yy = np.mod(x, T), np.mod(y, T)
    n = mix(x, y, var, (21, 22))
    out = np.full(x.shape, G_BASE)
    chk = ((xx + yy) & 1) == 0
    out[n < 0.32] = G_DK
    out[(n >= 0.32) & (n < 0.38) & chk] = G_DK
    out[(n > 0.64) & (n <= 0.70) & chk] = G_LT
    out[n > 0.70] = G_LT
    # blades: a tip pixel with its stem one row down a shade darker
    # ⚠ blades on the EDGE pixel are thinned to a few: its hash is shared,
    # so every edge blade is in every tile at the same place - a dotted grid
    cut = np.where(tex_w(xx, yy) > 0, 0.92, RINGCUT)
    h = vhash(x, y, 23, var)
    blade = h > cut
    out[blade] = np.where(n[blade] > 0.5, G_HI, G_LT)
    # the stem is drawn by ITS place's rules, hash and density both, so a
    # ring pixel is decided by shared data alone
    stem = vhash(x, y - 1, 23, var, at=(x, y)) > cut
    out[stem & ~blade] = G_DK
    return out


def dirt_texture(x, y, var=0):
    xx, yy = np.mod(x, T), np.mod(y, T)
    n = mix(x, y, var, (31, 32))
    out = np.full(x.shape, D_BASE)
    chk = ((xx + yy) & 1) == 0
    out[n < 0.35] = D_DK
    out[(n >= 0.35) & (n < 0.41) & chk] = D_DK
    out[(n > 0.62) & chk] = D_LT
    out[n > 0.70] = D_LT
    # specks: grit, light with a dark pixel to its lower right
    cut = np.where(tex_w(xx, yy) > 0, 0.95, RINGCUT)
    h = vhash(x, y, 33, var)
    speck = h > cut
    out[speck] = D_HI
    sh = vhash(x - 1, y - 1, 33, var, at=(x, y)) > cut
    out[sh & ~speck] = D_SH
    return out


def compose(mask_at, x, y, var=0):
    """The ground at (x, y), given a function from coordinates to the dirt
    mask.  Reads the mask up to SHADE pixels away - the turf's lip and the
    shadow it casts on the path are what make the path sit BELOW the grass."""
    m = mask_at(x, y)
    g, d = grass_texture(x, y, var), dirt_texture(x, y, var)
    out = np.where(m, d, g)

    def nb(dx, dy):
        return mask_at(x + dx, y + dy)
    up1, up2 = nb(0, -1), nb(0, -2)
    lf1 = nb(-1, 0)
    dn1, rt1 = nb(0, 1), nb(1, 0)
    # dirt: the turf above (light from the top left) throws a shadow down
    out[m & ~up1] = D_UND
    out[m & up1 & ~up2] = D_SH
    out[m & up1 & ~lf1] = np.minimum(out[m & up1 & ~lf1], D_SH)
    # and the far side of the path, under its lit edge, catches the light
    lit = m & up1 & lf1 & (~dn1 | ~rt1)
    out[lit] = np.where(pixhash(x[lit], y[lit], 41) > 0.5, D_LT, D_HI)
    # grass: its edge over the path is a dark lip with a lit rim above it
    lip = ~m & dn1
    out[lip] = G_SH
    out[~m & ~dn1 & nb(0, 2)] = G_HI
    side = ~m & ~dn1 & (rt1 | lf1)
    out[side] = G_DK
    # tufts hanging over the edge: blade tips on the lip, by hash
    tuft = lip & (pixhash(x, y, 42) > 0.6)
    out[tuft] = G_LT
    return out


# ───────────────────────────────────────────────────── the interior details
def stamp(img, mask, px, py, art, key):
    """Draw `art` (rows of chars, '.' clear) at px, py where every pixel it
    covers - and one around it - is of the right ground."""
    h, w = len(art), len(art[0])
    if px < MARGIN or py < MARGIN or px + w > T - MARGIN or py + h > T - MARGIN:
        return False
    if not mask[py - 1:py + h + 1, px - 1:px + w + 1].all():
        return False
    for j, row in enumerate(art):
        for i, ch in enumerate(row):
            if ch != ".":
                img[py + j, px + i] = key[ch]
    return True


FLOWER = [".w.", "wyw", ".w."]
FLOWER_P = [".p.", "pyp", ".p."]
TUFT = ["t.t.t", ".tht.", "ddddd"]
TUFT_S = ["t.t", "dhd"]
STONE = [".ls.", "lmms", "smmz", ".zz."]
PEBBLE = ["lm", "mz"]
CRACK = ["k...", ".k..", ".kk.", "...k"]

KEY = {"w": F_WHT, "y": F_YEL, "p": F_PNK, "t": G_TIP, "h": G_HI, "d": G_SH,
       "l": S_LT, "m": S_MID, "s": S_MID, "z": S_SH, "k": D_SH}


def decorate(img, grass, dirt, kind, seed):
    rng = np.random.default_rng(seed)

    def scatter(art, mask, n, tries=60):
        placed = 0
        for _ in range(tries):
            if placed == n:
                break
            px = int(rng.integers(MARGIN, T - MARGIN))
            py = int(rng.integers(MARGIN, T - MARGIN))
            if stamp(img, mask, px, py, art, KEY):
                mask[py - 1:py + len(art) + 1, px - 1:px + len(art[0]) + 1] = False
                placed += 1
    if kind == "tufts":
        scatter(TUFT, grass, 2)
        scatter(TUFT_S, grass, 2)
    elif kind == "flowers":
        scatter(FLOWER, grass, 2)
        scatter(FLOWER_P, grass, 1)
        scatter(TUFT_S, grass, 1)
    elif kind == "stones":
        scatter(STONE, grass, 1)
        scatter(TUFT_S, grass, 1)
    elif kind == "pebbles":
        scatter(PEBBLE, dirt, 4)
    elif kind == "cracks":
        scatter(CRACK, dirt, 1)
        scatter(PEBBLE, dirt, 2)
    elif kind == "light-grass":
        scatter(TUFT_S, grass, int(rng.integers(1, 3)))
    elif kind == "light-dirt":
        scatter(PEBBLE, dirt, int(rng.integers(1, 3)))
    elif kind == "edge":
        # transition tiles get a little of each, where there is room
        scatter(TUFT_S, grass, 1)
        scatter(PEBBLE, dirt, 1)


# ──────────────────────────────────────────────────────────── the tile list
def corners_of(code):
    return (code & 1, (code >> 1) & 1, (code >> 2) & 1, (code >> 3) & 1)


VARIANTS = 2
RINGC = 0.75           # contrast of the shared (edge) texture, 1 = the variants'
FADE_T = 3             # a variant's own texture is full strength this far in
RINGCUT = 0.985        # blade / speck density on the edge pixel (1 = none)
MINDIFF = 40           # % of the interior two variants must differ in


def tile_list():
    """(name, corners, saddle, decoration, var).

    ⭐ TWO OF EVERY CORNER CODE, and sheet index = 2 * code + variant, so a
    map that knows a tile's code places tile 2*code or 2*code + 1 at random.
    The two have the same corners - so the same edges, and the same border
    ring pixel for pixel - and differ inside it: their own texture, their own
    decorations, and their own path OUTLINE in the middle of the tile.
    Then the two separated saddles, two each the same way, and last the
    ACCENTS: decorated full tiles for placing by hand, which the random pick
    never chooses (they would be a third choice for codes 0 and 15)."""
    tiles = []
    for code in range(16):
        c = corners_of(code)
        deco = {0: "light-grass", 15: "light-dirt"}.get(code, "edge")
        for v in range(VARIANTS):
            tiles.append((f"c{code:02d}{'ab'[v]}", c, +1, deco))
    for code in (9, 6):
        for v in range(VARIANTS):
            tiles.append((f"c{code:02d}{'ab'[v]}-split", corners_of(code), -1, "edge"))
    for v in ("tufts", "flowers", "stones"):
        tiles.append((f"accent-grass-{v}", (0, 0, 0, 0), +1, v))
    for v in ("pebbles", "cracks"):
        tiles.append((f"accent-dirt-{v}", (1, 1, 1, 1), +1, v))
    return [t + (1 + k,) for k, t in enumerate(tiles)]


def variants_of(tiles):
    """code (0..15, or 'split-9'/'split-6') -> its sheet indices."""
    out = {}
    for k, (name, c, sad, _, _) in enumerate(tiles):
        if name.startswith("accent"):
            continue
        code = sum(b << i for i, b in enumerate(c))
        key = f"split-{code}" if sad < 0 else str(code)
        out.setdefault(key, []).append(k)
    return out


def binary_erosion(m, iterations):
    """4-neighbour erosion; off the tile counts as not-this-ground."""
    for _ in range(iterations):
        p = np.pad(m, 1, constant_values=False)
        m = m & p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
    return m


def render_tile(corners, saddle, deco, seed, var=0):
    j, i = np.mgrid[0:T, 0:T]

    def mask_at(x, y):
        return dirt_mask(corners, x, y, saddle, var)
    img = compose(mask_at, i, j, var)
    m = mask_at(i, j)
    # interior only: decorations need SHADE of their own ground around them
    grass = binary_erosion(~m, iterations=SHADE + 1)
    dirt = binary_erosion(m, iterations=SHADE + 1)
    decorate(img, grass, dirt, deco, seed)
    return img.astype(np.uint8)


# ─────────────────────────────────────────────────────── maps from vertices
def tile_codes(verts):
    """A (rows+1) x (cols+1) vertex map -> rows x cols of corner codes."""
    v = verts.astype(int)
    return v[:-1, :-1] | v[:-1, 1:] << 1 | v[1:, :-1] << 2 | v[1:, 1:] << 3


def assemble(codes, sheet, pick=None):
    rows, cols = codes.shape
    out = np.zeros((rows * T, cols * T), np.uint8)
    for r in range(rows):
        for c in range(cols):
            k = codes[r, c] if pick is None else pick(r, c, codes[r, c])
            out[r * T:(r + 1) * T, c * T:(c + 1) * T] = sheet[k]
    return out


def render_global(codes):
    """The same field over the whole map at once: every pixel's mask is its
    OWN tile's, and the shading reads the real neighbour.  If the tiles are
    seamless this is the assembled map exactly (less the decorations)."""
    rows, cols = codes.shape
    H, W = rows * T, cols * T

    def mask_at(x, y):
        xc, yc = np.clip(x, 0, W - 1), np.clip(y, 0, H - 1)
        code = codes[yc // T, xc // T]
        out = np.zeros(x.shape, bool)
        for k in np.unique(code):
            sel = code == k
            lx = x[sel] - (xc[sel] // T) * T
            ly = y[sel] - (yc[sel] // T) * T
            out[sel] = dirt_mask(corners_of(int(k)), lx, ly)
        return out
    j, i = np.mgrid[0:H, 0:W]
    return compose(mask_at, i, j).astype(np.uint8)


def edge_check(tiles):
    """⛔ The gate, exhaustively.  For every pair of tiles that can be
    neighbours, in all 8 directions: tile A's field CARRIED ACROSS the shared
    edge (or corner) must be tile B's own field, over the SHADE + 1 pixels the
    shading reads.  That is the whole seam argument as one assertion - the
    render, the shading and the assembled map follow from it."""
    band = SHADE + 1
    bad = 0
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if not dx and not dy:
                continue
            # B's pixels nearest A, in B's own coordinates
            xs = np.arange(T) if not dx else (np.arange(band) if dx > 0 else np.arange(T - band, T))
            ys = np.arange(T) if not dy else (np.arange(band) if dy > 0 else np.arange(T - band, T))
            by, bx = np.meshgrid(ys, xs, indexing="ij")
            for na, ca, sa, _, va in tiles:
                for nb_, cb, sb, _, vb in tiles:
                    # the shared vertices must agree: A's corner at A-frame
                    # (i*T, j*T) is B's at (i*T - dx*T, j*T - dy*T)
                    ok = True
                    for k, (i, j) in enumerate(((0, 0), (1, 0), (0, 1), (1, 1))):
                        bi, bj = i - dx, j - dy
                        if 0 <= bi <= 1 and 0 <= bj <= 1 and ca[k] != cb[bj * 2 + bi]:
                            ok = False
                    if not ok:
                        continue
                    fa = field(ca, bx + dx * T, by + dy * T, sa, va)
                    fb = field(cb, bx, by, sb, vb)
                    if np.abs(fa - fb).max() > 1e-9 or ((fa > THRESH) != (fb > THRESH)).any():
                        if bad < 5:
                            print(f"  edge {na}->{nb_} at ({dx:+d},{dy:+d}): "
                                  f"field differs by {np.abs(fa - fb).max():.3f}")
                        bad += 1
    print(f"  edge gate: {bad} tile pair(s) disagree across a shared edge")
    return bad


def seam_check(plain, trials=12, seed=7):
    """Random vertex maps, assembled from the undecorated tiles, against the
    same per-tile field rendered over the whole map with the shading reading
    the REAL neighbour.  ⚠ This is the weaker half: the global render uses
    each tile's own formula, so it only sees the shading's reads across an
    edge - edge_check() is what tests the field itself.  The outer ring of
    tiles is excluded because the global render clamps at the map's border."""
    rng = np.random.default_rng(seed)
    bad = 0
    for k in range(trials):
        p = [0.25, 0.5, 0.75][k % 3]
        verts = rng.random((10, 13)) < p
        codes = tile_codes(verts)
        a, g = assemble(codes, plain), render_global(codes)
        a, g = a[T:-T, T:-T], g[T:-T, T:-T]
        diff = int((a != g).sum())
        print(f"  seam {k:2d}  p={p:.2f}  {diff} pixel(s) differ")
        bad += diff > 0
    return bad


# ───────────────────────────────────────────────────────────────── the demo
def demo_vertices():
    """21 x 13 vertices = 20 x 12 tiles: a path in each of the 8 directions
    out from a yard, bends between orthogonal and diagonal, and a crossing."""
    V = np.zeros((13, 21), bool)
    cy, cx = 6, 10
    V[cy - 1:cy + 2, cx - 1:cx + 2] = True           # the yard, 3 x 3 vertices
    for d in range(1, 11):                           # E and W
        V[cy, min(cx + d, 20)] = True
        V[cy, max(cx - d, 0)] = True
    for d in range(1, 7):                            # N and S
        V[max(cy - d, 0), cx] = True
        V[min(cy + d, 12), cx] = True
    for d in range(1, 7):                            # the four diagonals
        for sy, sx in ((-1, -1), (-1, 1), (1, -1), (1, 1)):
            y, x = cy + sy * d, cx + sx * d
            if 0 <= y < 13 and 0 <= x < 21:
                V[y, x] = True
    # a path that bends: east, then south-east, then south
    for x in range(1, 5):
        V[1, x] = True
    for d in range(1, 4):
        V[1 + d, 4 + d] = False                      # (keep clear of NW arm)
    # a wandering lane in the corner: diagonal into orthogonal and back
    lane = [(10, 13), (10, 14), (9, 15), (8, 16), (8, 17), (8, 18), (9, 19), (10, 20)]
    for y, x in lane:
        V[y, x] = True
    return V


def main():
    check_only = "--check" in sys.argv
    tiles = tile_list()
    sheet, plain, bare = [], [], []
    for k, (name, c, sad, deco, var) in enumerate(tiles):
        sheet.append(render_tile(c, sad, deco, seed=100 + k, var=var))
        plain.append(render_tile(c, sad, "none", seed=0))
        bare.append(render_tile(c, sad, "none", seed=0, var=var))
    sheet, plain, bare = np.array(sheet), np.array(plain), np.array(bare)
    variants = variants_of(tiles)

    print("⛔ seam gate: every neighbour pair's field, and assembled maps")
    bad = edge_check([t for t in tiles if not t[0].startswith("accent")])
    bad += seam_check(plain[[variants[str(c)][0] for c in range(16)]])
    ring = inner(*np.mgrid[0:T, 0:T][::-1]) == 0
    spread = []
    # ⛔ and the variants must be VARIANTS: two of a code that came out the
    # same tile would pass every gate above and halve the patterning
    for key, ks in variants.items():
        if len(ks) != VARIANTS:
            print(f"  variants {key}: {len(ks)} tiles, not {VARIANTS}")
            bad += 1
        for a in range(len(ks)):
            for b in range(a + 1, len(ks)):
                # over the interior: the ring is the same BY DESIGN
                d = int((sheet[ks[a]][~ring] != sheet[ks[b]][~ring]).sum())
                pct = d * 100 // int((~ring).sum())
                spread.append(pct)
                if pct < MINDIFF:
                    print(f"  variants {key}: {tiles[ks[a]][0]} and {tiles[ks[b]][0]} "
                          f"differ in only {pct}% of the interior")
                    bad += 1
    # ⛔ the texture half of the argument: every variant's texture noise IS
    # the shared field on the edge pixel, so it runs on across any edge
    j, i = np.mgrid[0:T, 0:T]
    # ⚠ the edge by GEOMETRY, not as tex_w() == 0: defined by the function
    # under test, a tex_w that never reaches 0 made the gate check nothing
    edge = (i == 0) | (j == 0) | (i == T - 1) | (j == T - 1)
    for _, _, _, _, var in tiles:
        for cs in ((21, 22), (31, 32)):
            if np.abs(mix(i, j, var, cs) - mix(i, j, 0, cs))[edge].max() > 1e-12:
                print(f"  texture var {var}: leaves the shared field on the edge")
                bad += 1
    # ⛔ and decorations stay inside the ring: each tile against its own
    # undecorated twin
    print(f"  variants: interiors differ by {min(spread)}..{max(spread)}% "
          f"(gate {MINDIFF}%)")
    for k, (name, *_) in enumerate(tiles):
        diff = int((sheet[k][ring] != bare[k][ring]).sum())
        if diff:
            print(f"  ring {name}: {diff} decorated pixel(s) in the ring")
            bad += 1
    assert (sheet != 0).all(), "a tile uses entry 0, the copy engine's key"
    if bad:
        print(f"FAIL: {bad} seam(s)")
        sys.exit(1)
    print("ok: seamless, textures meet on every edge, no decoration in a ring, no key")
    if check_only:
        return

    os.makedirs(OUT, exist_ok=True)
    flat = sum(PAL, ())

    def save(arr, path, scale=1):
        im = Image.fromarray(arr, "P")
        im.putpalette(flat + (0,) * (768 - len(flat)))
        if scale > 1:
            im = im.resize((arr.shape[1] * scale, arr.shape[0] * scale), Image.NEAREST)
        im.save(path)

    per = 8
    rows = (len(tiles) + per - 1) // per
    big = np.zeros((rows * T, per * T), np.uint8)
    for k, t in enumerate(sheet):
        r, c = divmod(k, per)
        big[r * T:(r + 1) * T, c * T:(c + 1) * T] = t
    save(big, os.path.join(OUT, "ground.png"))
    save(big, os.path.join(OUT, "ground-4x.png"), 4)

    # the demo: every tile is one of its code's two, at random - the rule a
    # map follows.  ⚠ A game wants the choice to be a function of WHERE (a
    # hash of the cell), so a tile does not change when its screen is redrawn
    codes = tile_codes(demo_vertices())

    def pick(r, c, code):
        ks = variants[str(int(code))]
        return ks[int(hash2(r, c, 99) * len(ks)) % len(ks)]
    demo = assemble(codes, sheet, pick)
    save(demo, os.path.join(OUT, "ground-demo.png"))
    save(demo, os.path.join(OUT, "ground-demo-2x.png"), 2)

    meta = {
        "tile": T,
        "sheet": "ground.png",
        "per_row": per,
        "code": "TL*1 + TR*2 + BL*4 + BR*8, 1 = dirt",
        "pick": "place one of variants[code] at random (hash the cell, so it is stable)",
        "variants": variants,
        "tiles": [{"index": k, "name": n, "corners": list(c),
                   "saddle": "split" if s < 0 else ("connected" if c in ((1, 0, 0, 1), (0, 1, 1, 0)) else None),
                   "decoration": d}
                  for k, (n, c, s, d, _) in enumerate(tiles)],
        "palette": [list(p) for p in PAL],
        "palette_note": "entry 0 is the copy engine's key and unused; not yet placed in stardew's LUT",
    }
    with open(os.path.join(OUT, "ground.json"), "w") as f:
        json.dump(meta, f, indent=1)
    print(f"wrote {OUT}/ground.png ({len(tiles)} tiles), ground.json, ground-demo.png")


if __name__ == "__main__":
    main()
