#!/usr/bin/env python3
"""Prepare server font and word names from the game's existing assets."""
import base64, io, json, re
from pathlib import Path
from fontTools.ttLib import TTFont
root=Path(__file__).resolve().parents[1]
template=(root/'scripts/game-template.html').read_text()
font=TTFont(io.BytesIO(base64.b64decode(re.search(r'base64,([^)]*)',template).group(1))))
font.flavor=None
out=root/'hosting/share-assets';out.mkdir(exist_ok=True)
font.save(out/'yandex-sans.ttf')
data=json.loads((root/'data/game-data.json').read_text())
(out/'words.json').write_text(json.dumps([{'id':a['id'],'name':a['name']} for a in data['assets']],ensure_ascii=False))
