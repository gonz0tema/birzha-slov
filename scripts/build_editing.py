#!/usr/bin/env python3
"""Package the existing copy-review HTML behind the PHP authentication gate."""
import argparse
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('output_directory', type=Path)
args = parser.parse_args()
args.output_directory.mkdir(parents=True, exist_ok=True)
html = (ROOT / 'game-copy.html').read_bytes()
gate = (ROOT / 'hosting/editing/index.php').read_bytes().rstrip()
assert gate.endswith(b'__halt_compiler();')
payload = gate + html
(args.output_directory / 'index.php').write_bytes(payload)
(args.output_directory / '.htaccess').write_bytes((ROOT / 'hosting/editing/.htaccess').read_bytes())
print(json.dumps({'html_sha256': hashlib.sha256(html).hexdigest(),
                  'php_sha256': hashlib.sha256(payload).hexdigest(),
                  'html_bytes': len(html), 'php_bytes': len(payload)}))
