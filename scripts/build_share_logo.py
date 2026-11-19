"""Export the compact intro wordmark on transparency for the PHP/GD renderer."""
import base64
import io
import re
from pathlib import Path

from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont


root = Path(__file__).resolve().parents[1]
css = (root / 'scripts/game.css').read_text()
template = (root / 'scripts/game-template.html').read_text()
embedded = re.search(r'font-family:IntroDruk;src:url\(data:font/woff;base64,([^)]*)', css)[1]
face = TTFont(io.BytesIO(base64.b64decode(embedded)))
face.flavor = None
outlines = io.BytesIO()
face.save(outlines)
outlines.seek(0)

# The desktop lockup is 1000 units wide, with 8 units of horizontal padding,
# a 106.5-unit em, and a baseline 79% of an em below its 26-unit top padding.
scale = 4
height = 26 + 106.5 + 12
im = Image.new('RGBA', (1000 * scale, round(height * scale)))
draw = ImageDraw.Draw(im)
font = ImageFont.truetype(outlines, round(106.5 * scale))
baseline = round((26 + 106.5 * .79) * scale)
for word, x, anchor in [('биржа', 8, 'ls'), ('слов', 992, 'rs')]:
    draw.text((x * scale, baseline), word, font=font, fill='#070707', anchor=anchor)

curve = re.search(r'<polyline id="brand-curve" points="([^"]+)"', template)[1]
points = []
for pair in curve.split():
    x, y = map(int, pair.split(','))
    points.append((x * scale, round(y * height / 130 * scale)))
# Use the compact logo's stroke weight so the graph survives feed-size previews.
draw.line(points, fill='#065dff', width=9 * scale, joint='curve')
im.resize((1000, round(height)), Image.Resampling.LANCZOS).save(
    root / 'hosting/share-assets/wordmark.png', optimize=True)
