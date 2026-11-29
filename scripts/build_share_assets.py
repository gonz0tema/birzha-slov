#!/usr/bin/env python3
"""Export display names for server-rendered result cards."""
import json
from pathlib import Path
root=Path(__file__).resolve().parents[1]
out=root/"hosting/share-assets"
data=json.loads((root/'data/game-data.json').read_text())
display_names=data.get('displayNames',{})
(out/'words.json').write_text(json.dumps([{'id':a['id'],'name':display_names.get(str(a['id']),a['name'])} for a in data['assets']],ensure_ascii=False))
