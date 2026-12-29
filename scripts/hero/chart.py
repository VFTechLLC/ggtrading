#!/usr/bin/env python3
"""GG Trading hero background: a flat, crisp 5-minute futures chart drawn as SVG (vector, so it stays sharp at any size).

Shows what Brandon teaches: session boxes (Asia, London, NY AM, NY PM), session highs and lows, the NY open,
and a retracement ladder off the last swing. True black, emerald up-candles, muted down-candles, violet accents.
No red (the site keeps red for loss and risk labels), no text baked in beyond small level tags.

  python3 scripts/hero/chart.py client/public/gg_hero.svg [seed]
"""
import random
import sys

W, H = 2400, 1350
out = sys.argv[1] if len(sys.argv) > 1 else "client/public/gg_hero.svg"
rnd = random.Random(int(sys.argv[2]) if len(sys.argv) > 2 else 23)

UP, DOWN = "#22c55e", "#6b6880"
VIOLET, BLUE, TEAL, AMBER = "#8b5cf6", "#3b82f6", "#14b8a6", "#f59e0b"
GRID, TAG = "#ffffff", "#9aa0b4"

N, CW = 224, 6.2                 # candles, body width
X0, X1 = 40, W - 150             # plot area; price scale on the right
Y0, Y1 = 110, H - 90
step = (X1 - X0) / N

# Price path: drift per session so the day has a shape (sell-off, base, rally, pullback).
drift = [(0, 26, -0.2), (26, 56, -3.4), (56, 100, 2.6), (100, 132, 0.9), (132, 160, -1.1), (160, 196, 3.3), (196, N, -0.6)]
price, candles = 48620.0, []
for i in range(N):
    d = next(v for a, b, v in drift if a <= i < b)
    vol = 34 + 26 * rnd.random() + (40 if rnd.random() < 0.06 else 0)
    o = price
    c = o + d * 4 + rnd.gauss(0, vol)
    hi = max(o, c) + abs(rnd.gauss(0, vol * 0.55))
    lo = min(o, c) - abs(rnd.gauss(0, vol * 0.55))
    candles.append((o, hi, lo, c))
    price = c

pmax = max(c[1] for c in candles) + 180
pmin = min(c[2] for c in candles) - 120
y = lambda p: Y0 + (pmax - p) / (pmax - pmin) * (Y1 - Y0)
x = lambda i: X0 + (i + 0.5) * step

s = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges">',
     f'<rect width="{W}" height="{H}" fill="#000"/>']

# Grid and price scale
lvl = int(pmin // 100 + 1) * 100
while lvl < pmax:
    yy = round(y(lvl)) + 0.5
    s.append(f'<line x1="{X0}" x2="{X1}" y1="{yy}" y2="{yy}" stroke="{GRID}" stroke-opacity="0.045"/>')
    s.append(f'<text x="{X1 + 22}" y="{yy + 6}" fill="{TAG}" fill-opacity="0.55" font-family="Inter,Arial,sans-serif" font-size="19">{lvl:,}</text>')
    lvl += 100
for i in range(0, N, 12):
    xx = round(X0 + i * step) + 0.5
    s.append(f'<line x1="{xx}" x2="{xx}" y1="{Y0}" y2="{Y1}" stroke="{GRID}" stroke-opacity="0.035"/>')

def box(a, b, color, label):
    hi = max(c[1] for c in candles[a:b]); lo = min(c[2] for c in candles[a:b])
    xa, xb, ya, yb = X0 + a * step, X0 + b * step, y(hi), y(lo)
    s.append(f'<rect x="{xa:.1f}" y="{ya:.1f}" width="{xb - xa:.1f}" height="{yb - ya:.1f}" fill="{color}" fill-opacity="0.16" stroke="{color}" stroke-opacity="0.7" stroke-width="1.5"/>')
    for p, name in ((hi, "High"), (lo, "Low")):
        yy = round(y(p)) + 0.5
        xe = min(X1, xb + 46 * step)
        s.append(f'<line x1="{xb:.1f}" x2="{xe:.1f}" y1="{yy}" y2="{yy}" stroke="{color}" stroke-opacity="0.75" stroke-width="1.5"/>')
        s.append(f'<text x="{xe + 8:.1f}" y="{yy + 5}" fill="{color}" font-family="Inter,Arial,sans-serif" font-size="15" font-weight="600">{label} {name}</text>')
    return hi, lo

box(0, 8, BLUE, "ASIA")
box(26, 56, VIOLET, "LNDN")
box(100, 114, TEAL, "NYAM")
box(140, 164, VIOLET, "NYPM")

# NY open and midday: dashed levels
for idx, color, name in ((100, BLUE, "NY Open"), (132, AMBER, "Midday")):
    yy = round(y(candles[idx][0])) + 0.5
    s.append(f'<line x1="{X0 + idx * step:.1f}" x2="{X1 - 60}" y1="{yy}" y2="{yy}" stroke="{color}" stroke-opacity="0.7" stroke-width="1.5" stroke-dasharray="10 8"/>')
    s.append(f'<text x="{X1 - 52}" y="{yy + 5}" fill="{color}" font-family="Inter,Arial,sans-serif" font-size="15" font-weight="600">{name}</text>')

# Retracement ladder off the afternoon swing
a, b = 160, 206
lo = min(c[2] for c in candles[a:b]); hi = max(c[1] for c in candles[a:b])
xl = X0 + 198 * step
s.append(f'<rect x="{xl:.1f}" y="{y(hi):.1f}" width="{X1 - xl:.1f}" height="{y(lo + (hi - lo) * 0.5) - y(hi):.1f}" fill="{AMBER}" fill-opacity="0.05"/>')
for r in (1, 0.79, 0.705, 0.618, 0.5, 0):
    yy = round(y(lo + (hi - lo) * r)) + 0.5
    color = TAG if r == 0 else AMBER
    s.append(f'<line x1="{xl:.1f}" x2="{X1}" y1="{yy}" y2="{yy}" stroke="{color}" stroke-opacity="0.9" stroke-width="2"/>')
    s.append(f'<text x="{xl - 10:.1f}" y="{yy + 6}" text-anchor="end" fill="{color}" font-family="Inter,Arial,sans-serif" font-size="17" font-weight="600">{r:g}</text>')

# Candles on top
for i, (o, hi, lo, c) in enumerate(candles):
    col = UP if c >= o else DOWN
    xc = round(x(i)) + 0.5
    top, bot = y(max(o, c)), y(min(o, c))
    s.append(f'<line x1="{xc}" x2="{xc}" y1="{y(hi):.1f}" y2="{y(lo):.1f}" stroke="{col}" stroke-width="1.5"/>')
    s.append(f'<rect x="{xc - CW / 2:.1f}" y="{top:.1f}" width="{CW}" height="{max(1.5, bot - top):.1f}" fill="{col}"/>')

# Last price tag
last = candles[-1][3]; yy = round(y(last)) + 0.5
s.append(f'<line x1="{X0}" x2="{X1}" y1="{yy}" y2="{yy}" stroke="{UP}" stroke-opacity="0.5" stroke-dasharray="3 5"/>')
s.append(f'<rect x="{X1 + 8}" y="{yy - 17}" width="118" height="34" rx="3" fill="{UP}"/>')
s.append(f'<text x="{X1 + 22}" y="{yy + 7}" fill="#04140a" font-family="Inter,Arial,sans-serif" font-size="19" font-weight="700">{last:,.0f}</text>')
s.append("</svg>")
open(out, "w").write("\n".join(s))
print(f"wrote {out} ({len(candles)} candles)")
