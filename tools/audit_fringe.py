"""Audit every embedded PNG/WebP sprite for edge fringe left over from keying: magenta/pink, green-screen green,
and near-white halo pixels on the outline (opaque pixels touching transparency). Prints the worst offenders."""
import re, io, base64, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd
root = Path(__file__).resolve().parent.parent
def walk(path):
    s = path.read_text()
    for m in re.finditer(r'data:image/(png|webp|jpeg);base64,([A-Za-z0-9+/=]+)', s):
        ctx = s[max(0, m.start() - 80):m.start()]
        name = (re.findall(r'"?([A-Za-z0-9_.]+)"?\s*[:=]\s*[\[{"]*(?:"src":\s*)?"?$', ctx) or ['?'])[-1]
        yield name, m.start(), m.group(2)
def classify(a):
    r, g, b, A = [a[..., i].astype(int) for i in range(4)]
    op = A > 0; edge = op & nd.binary_dilation(~op)
    mag = (r - g > 25) & (b - g > 20) & (b > 0.5 * r)
    grn = (g - np.maximum(r, b) > 40)
    wht = (r > 215) & (g > 215) & (b > 215)
    return edge.sum(), (edge & mag).sum(), (edge & grn).sum(), (edge & wht).sum()
rows = []
for f in sys.argv[1:] or ['src/sprites_v2.js', 'src/hero_sprites.js', 'src/assets.js', 'src/tiles_v2.js']:
    for name, pos, data in walk(root / f):
        im = Image.open(io.BytesIO(base64.b64decode(data)))
        if im.mode != 'RGBA': continue
        a = np.asarray(im)
        if (a[..., 3] == 255).all(): continue
        e, m, gq, w = classify(a)
        rows.append((m / max(e, 1), w / max(e, 1), gq / max(e, 1), f.split('/')[-1], name, pos, im.size, m, w, gq, e))
rows.sort(key=lambda r: -(r[0] + r[2] + 0.5 * r[1]))
for r in rows[:60]:
    print(f"{r[3]:16s} {r[4]:18s} @{r[5]:<9d} {str(r[6]):12s} edge {r[10]:5d}  magenta {r[7]:4d} ({r[0]:.0%})  green {r[9]:4d}  white {r[8]:4d} ({r[1]:.0%})")
print(len(rows), 'sprites')
