#!/usr/bin/env python3
"""cmptrace.py [--min N] [--rows ROWTRACE] REF EMU - two audio-card register
traces (refplayer's --trace, the host emulator's card.trace) compared tick by
tick, by the STATE each tick leaves on the card rather than by the bytes: per
channel LC, LEN, PER (while it sounds) and VOL, the DMA starts, the timer and
the LED filter.  Exits 0 only if every tick both played agrees and at least N
did.

A tick ends at each AINTREQ 10 (the timer acknowledge).  Both traces are
aligned on their first channel start: AudDrv writes AINTREQ 10 at its Init and
its AStart before the first record, and commits tick 0 at the first /FIRQ
rather than inside ModStart.
"""
import sys

def ticks(path):
    st = [0] * 64; aidx = 0; dma = 0; out = []; cur = None; ctrl = 0; timer = [0, 0]
    for line in open(path):
        p = line.split()
        if len(p) < 3:
            continue
        r = p[1]; v = int(p[2], 16)
        if r == 'AINTREQ' and v == 0x10:
            if cur is not None:
                out.append(snap(st, dma, cur, ctrl, timer))
            cur = []
            continue
        if cur is None:
            cur = []
        if r == 'AIDX':
            aidx = v % 64
        elif r == 'ADATA':
            st[aidx] = v; aidx = (aidx + 1) % 64
        elif r == 'ADMACON':
            m = v & 15
            if v & 0x80:
                for c in range(4):
                    if m >> c & 1:
                        cur.append(('start', c, tuple(st[c * 16:c * 16 + 5])))
                dma |= m
            else:
                dma &= ~m
        elif r == 'ACTRL':
            ctrl = v
        elif r == 'TIMER1':
            timer[0] = v
        elif r == 'TIMER0':
            timer[1] = v
    if cur is not None:
        out.append(snap(st, dma, cur, ctrl, timer))
    return out

def snap(st, dma, ev, ctrl, timer):
    ch = []
    for c in range(4):
        s = st[c * 16:]
        lc = ((s[0] & 7) << 16) | (s[1] << 8) | s[2]
        ln = (s[3] << 8) | s[4]; per = (s[5] << 8) | s[6]; vol = s[7]
        on = dma >> c & 1
        # a silent channel's period is not heard: modplay clamps it to 113
        # where refplayer writes 0, on purpose (moddef.inc PER_MIN)
        ch.append((lc, ln, per if (on and vol) else None, vol if on else 0))
    return dict(ch=ch, ev=ev, ctrl=ctrl & 1, timer=tuple(timer))

def lead(t):
    i = next((k for k, x in enumerate(t) if x['ev']), 0)
    return t[i:]

def main(argv):
    mn = 1; rows = {}
    while argv and argv[0].startswith('--'):
        if argv[0] == '--min':
            mn = int(argv[1]); argv = argv[2:]
        elif argv[0] == '--rows':
            for l in open(argv[1]):
                p = l.split()
                if p and p[0].isdigit():
                    rows[int(p[0])] = ' '.join(p[1:])
            argv = argv[2:]
        else:
            sys.exit('unknown option ' + argv[0])
    a = lead(ticks(argv[0])); b = lead(ticks(argv[1]))
    n = min(len(a), len(b)); bad = 0
    for t in range(n):
        x, y = a[t], b[t]; d = []
        for c in range(4):
            if x['ch'][c] != y['ch'][c]:
                d.append(f"ch{c} ref lc/len/per/vol={x['ch'][c]} emu={y['ch'][c]}")
        if sorted(x['ev']) != sorted(y['ev']):
            d.append(f"starts ref={x['ev']} emu={y['ev']}")
        if x['timer'] != y['timer']:
            d.append(f"timer ref={x['timer']} emu={y['timer']}")
        if x['ctrl'] != y['ctrl']:
            d.append(f"led ref={x['ctrl']} emu={y['ctrl']}")
        if d:
            bad += 1
            if bad <= 20:
                print(f'tick {t}', rows.get(t, ''))
                for s in d:
                    print('   ', s)
    print(f'{n} ticks compared (ref {len(a)}, emu {len(b)}), {bad} differ')
    return 0 if bad == 0 and n >= mn else 1

if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
