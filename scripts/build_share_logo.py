"""Export the compact intro wordmark on transparency for the PHP/GD renderer."""
import base64
import io
import math
import re
from pathlib import Path

from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont


root = Path(__file__).resolve().parents[1]
css = (root / 'scripts/game.css').read_text()
template = (root / 'scripts/game-template.html').read_text()
embedded = re.search(r'font-family:"Climate Crisis";src:url\(data:font/woff;base64,([^)]*)', css)[1]
face = TTFont(io.BytesIO(base64.b64decode(embedded)))
face.flavor = None
outlines = io.BytesIO()
face.save(outlines)
outlines.seek(0)

# Match the desktop CSS at a logo width of 1000 units.
scale = 4
em = 114.5
top = 17.3
height = top + em + 12.7
im = Image.new('RGBA', (1000 * scale, round(height * scale)))
draw = ImageDraw.Draw(im)
font = ImageFont.truetype(outlines, round(em * scale))
ascent, descent = font.getmetrics()
center = (top + em / 2) * scale
baseline = round(center + (ascent - descent) / 2)
for word, x, anchor in [('биржа', 10, 'ls'), ('слов', 998, 'rs')]:
    draw.text((x * scale, baseline), word, font=font, fill='#070707', anchor=anchor)

# Pillow maps output pixels back to the original outlines.
shear = math.tan(math.radians(13.7))
stretch = 1.025
im = im.transform(im.size, Image.Transform.AFFINE,
                  (1, shear, -shear * center, 0, 1 / stretch, center * (1 - 1 / stretch)),
                  Image.Resampling.BICUBIC)
draw = ImageDraw.Draw(im)

curve = re.search(r'<polyline id="brand-curve" points="([^"]+)"', template)[1]
points = []
for pair in curve.split():
    x, y = map(int, pair.split(','))
    points.append((x * scale, round(y * height / 130 * scale)))
# Use the compact logo's stroke weight so the graph survives feed-size previews.
draw.line(points, fill='#065dff', width=9 * scale, joint='curve')
im.resize((1000, round(height)), Image.Resampling.LANCZOS).save(
    root / 'hosting/share-assets/wordmark.png', optimize=True)
