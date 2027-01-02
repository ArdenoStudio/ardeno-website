"""Makes the pictures in assets/ from a clone of the club's website and a folder of captures of it.

    pip install pillow
    python video/leo-launch/prepare.py ../esu-leo-club-website captures

Everything small is packed into sheets, so the film can draw hundreds of pictures at once. The photographs are cropped only. The folders of the
projects for children, patients and elders are left out, so nobody the club helped is in the film.
"""
import sys
from pathlib import Path

from PIL import Image

HERE = Path(__file__).parent
OUT = HERE / 'assets'
SITE, CAPTURES = Path(sys.argv[1]) / 'public', Path(sys.argv[2])
QUIET = ('little-stars-2026', 'little-stars-phase-2', 'breast-cancer-awareness-program', 'sunshine')
# The twelve projects the site counts: everything finished, less its two meetings and the event the club was a guest at.
TWELVE = (0, 1, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13)
# Elementra chapter 1.2 in its own order, then three pages of chapter 1.1 that fly loose behind it.
PAGES = [('1-2', n) for n in (1, 2, 3, 5, 6, 13, 16, 18, 19, 23, 24, 28)] + [('1-1', n) for n in (1, 4, 14)]


def cover(image, w, h, x=0.5, y=0.5):
    """Fill w by h, keeping the part of the picture around (x, y)."""
    k = max(w / image.width, h / image.height)
    a, b = w / k, h / k
    left, top = (image.width - a) * x, (image.height - b) * y
    return image.resize((w, h), Image.LANCZOS, box=(left, top, left + a, top + b))


def sheet(name, pictures, columns, w, h, quality):
    rows = -(-len(pictures) // columns)
    out = Image.new('RGB', (columns * w, rows * h), (14, 14, 15))
    for i, picture in enumerate(pictures):
        out.paste(picture, (i % columns * w, i // columns * h))
    out.save(OUT / f'{name}.webp', quality=quality, method=6)
    print(f'{name}: {len(pictures)} in {columns} x {rows}, {out.width} x {out.height}, {(OUT / f"{name}.webp").stat().st_size // 1024} KB')


OUT.mkdir(exist_ok=True)
capture = lambda name: Image.open(CAPTURES / f'{name}.png').convert('RGB')

for element in ('fire', 'air', 'water', 'earth'):
    if element != 'fire':
        capture(f'home-{element}').resize((1920, 1200), Image.LANCZOS).save(OUT / f'home-{element}.webp', quality=88, method=6)
    emblem = Image.open(SITE / f'brand/{element}-provided.png').convert('RGBA').resize((640, 640), Image.LANCZOS)
    emblem.save(OUT / f'{element}.webp', quality=90, method=6)
home = capture('home-long-fire')
home.crop((0, 0, 2880, 5400)).resize((1920, 3600), Image.LANCZOS).save(OUT / 'home.webp', quality=88, method=6)
Image.open(SITE / 'brand/club-logo-light.webp').convert('RGB').resize((900, 900), Image.LANCZOS).save(OUT / 'logo.webp', quality=92, method=6)

sheet('team', [cover(capture(f'cards/team-{i:02d}'), 480, 784, y=0) for i in range(19)], 7, 480, 784, 86)
sheet('projects', [cover(capture(f'cards/proj-{i:02d}'), 560, 720, y=0) for i in TWELVE], 6, 560, 720, 86)
sheet('steps', [capture(f'step-{i}').crop((1240, 948, 2640, 1718)) for i in (1, 2, 3)], 1, 1400, 770, 92)
sheet('pages', [cover(Image.open(SITE / f'newsletters/elementra-{issue}/page-{n:02d}.webp').convert('RGB'), 800, 1132) for issue, n in PAGES], 5, 800, 1132, 86)
photos = sorted(p for d in (SITE / 'projects').iterdir() if d.name not in QUIET for p in d.glob('*.webp'))
# Every so often a new event, so neighbours in the sheet are not neighbours in the album.
photos = [photos[i * 139 % len(photos)] for i in range(len(photos))][:384]
# The lower part of many photographs carries the event's banner, so they are cropped to the middle.
sheet('photos', [cover(Image.open(p).convert('RGB').crop((0, int(Image.open(p).height * 0.13), Image.open(p).width, int(Image.open(p).height * 0.80))), 256, 192, y=0.35) for p in photos], 16, 256, 192, 76)
