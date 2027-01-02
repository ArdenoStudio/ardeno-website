"""Makes everything in assets/ except the score, from a clone of the club's website and a folder of captures of it.

    pip install numpy pillow opencv-python-headless fonttools brotli
    python video/leo-club/prepare.py ../esu-leo-club-website captures

The photographs are cropped only, to leave out the event banners laid over them. The emblem's four elements are traced here, so that in the
film the lights run along the club's real lines, and so are the figures 300+, from Cal Sans itself.
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont
from PIL import Image

HERE = Path(__file__).parent
OUT = HERE / 'assets'
SITE, CAPTURES = Path(sys.argv[1]) / 'public', Path(sys.argv[2])
FONT = HERE.parents[1] / 'node_modules/@fontsource/cal-sans/files/cal-sans-latin-400-normal.woff2'

# name: (file, crop left, top, right, bottom)
PHOTOS = {
    'oath': ('projects/charter-installation-2026/photo-137.webp', 0, 0, 1080, 500),
    'speech': ('projects/charter-installation-2026/photo-006.webp', 0, 0, 1080, 500),
    'hoops': ('events/hoops-for-a-cause-poster.webp', 0, 150, 1080, 1180),
    'movie-september': ('projects/september-movie-date-2026/photo-17.webp', 215, 118, 1080, 690),
    'movie-august': ('projects/august-movie-date-2026/photo-02.webp', 205, 118, 1080, 700),
    'noctelle': ('projects/christmas-2026/photo-02.webp', 0, 80, 1080, 1170),
    'ice-breaker': ('projects/ice-breaker-session-2026/photo-08.webp', 0, 0, 1080, 670),
    'little-stars': ('projects/little-stars-phase-2/photo-01.webp', 0, 42, 1080, 432),
    'message-wall': ('projects/breast-cancer-awareness-program/stall-message-wall.webp', 0, 130, 1080, 1130),
    'pink-hope': ('projects/breast-cancer-awareness-program/stall-team.webp', 0, 112, 1080, 660),
    'sunshine': ('projects/sunshine/meals-and-water.webp', 0, 114, 1080, 620),
    'pooja-church': ('projects/ashirwadha-pooja-2026-27/photo-01.webp', 0, 115, 1080, 705),
    'pooja-kovil': ('projects/ashirwadha-pooja-2026-27/photo-08.webp', 0, 115, 1080, 705),
    'pooja-group': ('projects/ashirwadha-pooja-2026-27/photo-13.webp', 0, 115, 1080, 705),
}
PAGES = {'home-fire': 'home-fire', 'home-air': 'home-air', 'home-water': 'home-water', 'home-earth': 'home-earth', 'projects': 'projects2', 'elementra': 'news2', 'about': 'about'}


def loops(mask, least=60):
    """The closed outlines in a mask, holes included, as (x, y) points about two pixels apart and smoothed a little."""
    found, _ = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    out = []
    for c in found:
        p = c[:, 0, :].astype(float)
        if len(p) < least:
            continue
        k = np.array([1, 2, 3, 4, 3, 2, 1.0])
        ring = np.concatenate([p[-3:], p, p[:3]])
        p = np.stack([np.convolve(ring[:, a], k / k.sum(), 'valid') for a in (0, 1)], 1)
        out.append(p[::3])
    return sorted(out, key=len, reverse=True)


def emblem():
    art = Image.open(SITE / 'brand/club-logo-black.webp').convert('RGB')
    art.save(OUT / 'emblem.webp', quality=92, method=6)
    size = art.width
    rgb = np.asarray(art).astype(np.uint8)
    h, s, v = cv2.split(cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV))
    y, x = np.mgrid[0:size, 0:size] / size * 1100
    inside = (np.hypot(x - 548, y - 475) < 338) & (y < 796) & (v > 62)
    lion = (x > 446) & (x < 628) & (y > 412) & (y < 584) & (s < 60)
    grey = s < 62
    masks = {
        'fire': inside & ~grey & ((h < 26) | (h > 165)),
        'air': inside & grey & (x < 484) & ~lion,
        'water': inside & (((h > 85) & (h < 130) & ~grey) | (grey & (x > 640))),
        'earth': inside & ~grey & (h > 30) & (h < 85),
    }
    traced = {}
    for name, mask in masks.items():
        m = cv2.morphologyEx((mask * 255).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
        traced[name] = [np.round(np.stack([p[:, 0] / size - 0.5, 0.5 - p[:, 1] / size], 1), 4).tolist() for p in loops(m)]
    return traced


def figures():
    """Outlines of 3, 0, 0 and + in ems, on the baseline, each with where it starts."""
    font = TTFont(FONT)
    glyphs, cmap = font.getGlyphSet(), font.getBestCmap()
    em, at, out = font['head'].unitsPerEm, 0.0, []
    for ch in '300+':
        pen = DecomposingRecordingPen(glyphs)
        glyphs[cmap[ord(ch)]].draw(pen)
        rings, ring, here = [], [], None
        for op, args in pen.value:
            if op == 'moveTo':
                ring, here = [args[0]], args[0]
            elif op == 'lineTo':
                n = max(1, int(np.hypot(args[0][0] - here[0], args[0][1] - here[1]) / 12))
                ring += [tuple(np.array(here) + (np.array(args[0]) - here) * k / n) for k in range(1, n + 1)]
                here = args[0]
            elif op == 'curveTo':
                a, b, c, d = (np.array(q, float) for q in (here, *args))
                ring += [tuple(a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t ** 3) for t in np.linspace(0, 1, 17)[1:]]
                here = args[-1]
            elif op == 'qCurveTo':
                points = [np.array(q, float) for q in args]
                for k, ctrl in enumerate(points[:-1]):
                    end = points[-1] if k == len(points) - 2 else (ctrl + points[k + 1]) / 2
                    a = np.array(here, float)
                    ring += [tuple(a * (1 - t) ** 2 + 2 * ctrl * t * (1 - t) + end * t * t) for t in np.linspace(0, 1, 11)[1:]]
                    here = tuple(end)
            elif op in ('closePath', 'endPath') and ring:
                n = max(1, int(np.hypot(ring[0][0] - here[0], ring[0][1] - here[1]) / 12))
                ring += [tuple(np.array(here) + (np.array(ring[0]) - here) * k / n) for k in range(1, n)]
                rings.append(ring)
        out.append({'x': round(at, 4), 'w': round(glyphs[cmap[ord(ch)]].width / em, 4), 'loops': [np.round(np.array(r, float) / em, 4).tolist() for r in rings]})
        at += glyphs[cmap[ord(ch)]].width / em
    return out


OUT.mkdir(exist_ok=True)
for name, (file, *box) in PHOTOS.items():
    Image.open(SITE / file).convert('RGB').crop(box).save(OUT / f'{name}.webp', quality=86, method=6)
for name, file in PAGES.items():
    Image.open(CAPTURES / f'{file}.png').convert('RGB').resize((1600, 1000), Image.LANCZOS).save(OUT / f'site-{name}.webp', quality=88, method=6)
traces = {'emblem': emblem(), 'figures': figures()}
(OUT / 'traces.json').write_text(json.dumps(traces, separators=(',', ':')))
print({k: (len(v), sum(map(len, v))) for k, v in traces['emblem'].items()}, [(f['x'], f['w'], [len(r) for r in f['loops']]) for f in traces['figures']])
