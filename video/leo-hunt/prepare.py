"""Makes the pictures in assets/ and the QR code in code.ts from a clone of the club's website.

    pip install pillow segno
    python video/leo-hunt/prepare.py ../esu-leo-club-website

The mascots, the gift tag, the garland and the sign are the game's own. The photographs are from the night, cropped only.
"""
import shutil
import sys
from pathlib import Path

import segno
from PIL import Image

HERE = Path(__file__).parent
OUT = HERE / 'assets'
SITE = Path(sys.argv[1]) / 'public'
ADDRESS = 'https://leoclubofesoftunicolombo.esu.lk/hunt'  # Opens the page about the night, with the results.

OUT.mkdir(exist_ok=True)
for name in ('reindeer', 'elves', 'snowmen', 'gingerbread', 'penguins', 'candy-canes'):
    shutil.copy(SITE / f'hunt/teams/{name}.webp', OUT / f'{name}.webp')
shutil.copy(SITE / 'hunt/icons/challenge.webp', OUT / 'microphone.webp')
shutil.copy(SITE / 'hunt/icons/coal.webp', OUT / 'coal.webp')
shutil.copy(SITE / 'events/noctelle-art/garland.webp', OUT / 'garland.webp')
shutil.copy(SITE / 'events/noctelle-art/closing-wordmark.webp', OUT / 'sign.webp')
Image.open(SITE / 'hunt/tag.webp').save(OUT / 'tag.webp', quality=84, method=6)

# Photograph, then the part to keep, inside the logos at the top and the event's plate at the bottom.
PHOTOS = [('02', (0, 330, 1080, 1140)), ('14', (250, 62, 780, 460)), ('11', (250, 60, 780, 458)), ('13', (110, 62, 640, 460)), ('05', (270, 60, 800, 458))]
sheet = Image.new('RGB', (720 * 3, 540 * 2))
for i, (number, box) in enumerate(PHOTOS):
    photo = Image.open(SITE / f'projects/christmas-2026/photo-{number}.webp').convert('RGB').crop(box)
    sheet.paste(photo.resize((720, 540), Image.LANCZOS), (i % 3 * 720, i // 3 * 540))
sheet.save(OUT / 'photos.webp', quality=86, method=6)

code = segno.make(ADDRESS, error='q', micro=False, boost_error=False)
rows = [''.join('#' if dark else '.' for dark in row) for row in code.matrix]
(HERE / 'code.ts').write_text(f"// The QR code of {ADDRESS}, made by prepare.py. '#' is dark.\nexport const CODE = [\n" + ''.join(f"  '{row}',\n" for row in rows) + '];\n')
print(code.designator, len(rows), sum(row.count('#') for row in rows), 'dark')
