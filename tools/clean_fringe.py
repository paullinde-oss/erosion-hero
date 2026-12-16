"""Clean keying leftovers in every transparent PNG sprite embedded in the game sources (in place, lossless,
idempotent: an image is rewritten only when something changes). Run by build.py before every build.

1. Pink/purple fringe: the magenta backdrop bleeds into the outermost outline pixels (pink rims, plum outlines).
   Those edge pixels are repainted as a darker shade of the clean colour just inside them.
2. Holes: small enclosed transparent pockets whose rim is NOT a dark outline were background-coloured clothing
   (pink, magenta) keyed out by mistake; they are filled from their neighbours. Real gaps (between legs, bike
   spokes) are ringed by dark outline pixels and are left alone. Characters only (HOLE_FILES): scenery
   such as picket fences and porch railings has real light-rimmed gaps.

python3 tools/clean_fringe.py [--dry] [files...]"""
import re, io, base64, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd
root = Path(__file__).resolve().parent.parent
FILES = ['src/hero_sprites.js', 'src/sprites_v2.js']
# hole filling is for characters only: scenery has real see-through gaps (fence pickets, porch rails, windows)
HOLE_FILES = {'src/hero_sprites.js'}
PAT = re.compile(r'data:image/png;base64,([A-Za-z0-9+/=]+)')

def clean(a, holes=True):
    orig = a; a = a.copy(); r, g, b, A = [a[..., i].astype(int) for i in range(4)]
    op = A > 0; changed = 0
    # 2. holes first (so their new rim pixels don't count as edge)
    lab, n = nd.label(~op if holes else np.zeros_like(op))
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    lum = 0.3 * r + 0.59 * g + 0.11 * b
    for i, sl in enumerate(nd.find_objects(lab)):
        k = i + 1
        if k in border or sl is None: continue
        hole = lab[sl] == k; size = hole.sum()
        if size > 40: continue
        pad = tuple(slice(max(s.start - 1, 0), s.stop + 1) for s in sl)
        hm = lab[pad] == k; ring = nd.binary_dilation(hm) & ~hm & op[pad]
        if not ring.any() or (lum[pad][ring] < 70).mean() > 0.3: continue
        # fill each hole pixel with the median of its opaque neighbours (grow inward)
        sub = a[pad]; m = hm.copy()
        for _ in range(8):
            if not m.any(): break
            grow = m & nd.binary_dilation(~m & (sub[..., 3] > 0))
            for y, x in zip(*np.nonzero(grow)):
                ys, xs = slice(max(y - 1, 0), y + 2), slice(max(x - 1, 0), x + 2)
                nb = sub[ys, xs]; nb = nb[nb[..., 3] > 0]
                sub[y, x, :3] = np.median(nb[:, :3], 0); sub[y, x, 3] = 255
            m &= ~grow
        changed += size
    r, g, b, A = [a[..., i].astype(int) for i in range(4)]
    op = A > 0
    # 1. magenta despill on the outline
    edge = op & nd.binary_dilation(~op)
    tint = edge & (r - g > 25) & (b - g > 20) & (b > 0.5 * r)
    if tint.any():
        # repaint each tinted rim pixel as a darker shade of the clean colour just inside it (a natural outline);
        # with no clean neighbour, just strip the shared red+blue excess
        ok = op & ~tint
        for y, x in zip(*np.nonzero(tint)):
            ys, xs = slice(max(y - 1, 0), y + 2), slice(max(x - 1, 0), x + 2)
            nb = a[ys, xs][ok[ys, xs]]
            if len(nb): a[y, x, :3] = (np.median(nb[:, :3], 0) * 0.55).astype(np.uint8)
            else:
                ex = min(r[y, x], b[y, x]) - g[y, x]; a[y, x, 0] = r[y, x] - ex; a[y, x, 2] = b[y, x] - ex
        changed += int(tint.sum())
    return a, int((a != orig).any(2).sum())

def run(files, dry=False):
    total = 0
    for f in files:
        p = root / f; s = p.read_text(); hits = [0]
        def sub(m):
            im = Image.open(io.BytesIO(base64.b64decode(m.group(1))))
            if im.mode != 'RGBA': return m.group(0)
            a = np.asarray(im)
            if (a[..., 3] == 255).all(): return m.group(0)
            out, n = clean(a, holes=f in HOLE_FILES)
            if not n: return m.group(0)
            hits[0] += 1
            bb = io.BytesIO(); Image.fromarray(out.astype(np.uint8), 'RGBA').save(bb, 'PNG', optimize=True)
            return 'data:image/png;base64,' + base64.b64encode(bb.getvalue()).decode()
        s2 = PAT.sub(sub, s)
        if hits[0]:
            print(f'{f}: cleaned {hits[0]} sprites')
            if not dry: p.write_text(s2)
        total += hits[0]
    return total

if __name__ == '__main__':
    args = [x for x in sys.argv[1:] if not x.startswith('--')]
    run(args or FILES, dry='--dry' in sys.argv)
