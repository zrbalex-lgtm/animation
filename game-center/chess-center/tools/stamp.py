#!/usr/bin/env python3
"""Adds ?v=<version> to every local script, stylesheet and module import, so browsers load
the new files right after an update instead of a cached copy (GitHub Pages caches ~10 min).
Run before each commit:  python3 tools/stamp.py"""
import re, time, pathlib

root = pathlib.Path(__file__).resolve().parent.parent
version = time.strftime('%Y%m%d%H%M')

# relative module imports: from './x.js', import('../x.js')
imp = re.compile(r"""((?:from|import)\s*\(?\s*)(['"])(\.{1,2}/[^'"?]+?\.js)(?:\?v=[^'"]*)?\2""")
for f in list((root / 'js').rglob('*.js')):
    if 'lib' in f.relative_to(root / 'js').parts:
        continue
    text = f.read_text()
    new = imp.sub(lambda m: f"{m.group(1)}{m.group(2)}{m.group(3)}?v={version}{m.group(2)}", text)
    if new != text:
        f.write_text(new)

# index.html: stylesheet, scripts and the version tag shown in Settings
html = root / 'index.html'
text = html.read_text()
text = re.sub(r'((?:href|src)=")((?:css|js)/[^"?]+\.(?:css|js))(?:\?v=[^"]*)?"', lambda m: f'{m.group(1)}{m.group(2)}?v={version}"', text)
if 'name="cc-version"' in text:
    text = re.sub(r'<meta name="cc-version" content="[^"]*">', f'<meta name="cc-version" content="{version}">', text)
else:
    text = text.replace('<title>', f'<meta name="cc-version" content="{version}">\n  <title>', 1)
html.write_text(text)
print('stamped version', version)
