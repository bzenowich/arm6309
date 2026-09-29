#!/usr/bin/env python3
"""ticktime.py --period MS --tol MS CARD.TIMES - the interval between every two
tempo ticks (AINTREQ 10 writes in the host emulator's card.times, stamped in
colour clocks at 3,546,895 Hz) from the first channel start on, each required
to be within TOL of PERIOD.  A tick the player missed is an interval of two
periods, and one it was late for is a long one followed by a short one, so
this is the check that the card's timer, not the scheduler, sets the tempo."""
import sys

def main(argv):
    period = tol = None
    while argv and argv[0].startswith('--'):
        if argv[0] == '--period':
            period = float(argv[1])
        elif argv[0] == '--tol':
            tol = float(argv[1])
        else:
            sys.exit('unknown option ' + argv[0])
        argv = argv[2:]
    t = []; first = None
    for l in open(argv[0]):
        p = l.split()
        if len(p) < 3:
            continue
        if p[1] == '4' and p[2] == '10':
            t.append(int(p[0]))
        if p[1] == '2' and int(p[2], 16) & 0x80 and first is None:
            first = int(p[0])
    if first is None:
        print('no channel was ever started'); return 1
    t = [x for x in t if x >= first]
    d = [(b - a) / 3546.895 for a, b in zip(t, t[1:])]
    if len(d) < 100:
        print(f'only {len(d)} intervals'); return 1
    out = [x for x in d if abs(x - period) > tol]
    print(f'{len(t)} ticks over {(t[-1] - t[0]) / 3546895:.2f} s: '
          f'{min(d):.3f} to {max(d):.3f} ms, {len(out)} outside {period} +- {tol} ms')
    return 0 if not out else 1

if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
