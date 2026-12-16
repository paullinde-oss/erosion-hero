"""Stakes Only projectiles (art/hq/stakes, on magenta), saved at 4x. Each sheet: plain / with motion streaks / spinning;
only the plain (leftmost) one is used, pointing right. stake.webp is everyone's default; add <heroId>.webp for a
hero's own projectile and re-run. Written between the STAKES markers at the end of src/sprites_v2.js."""
import re, json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent)); from keyutil import key, pieces, shrink, b64
import numpy as np
from PIL import Image
from scipy import ndimage as nd
root = Path(__file__).resolve().parent.parent; P = root / "art/hq/stakes"
SPIRAL = {"doug": 11, "wayne": 9}   # not long, but fly point-first (football spiral, puck sliding flat), at this length
LEN = 22   # logical length of the default stake (the old pixel stake was 12)
def main_piece(im):
    """the leftmost full-size object (at least 60% of the biggest), with loose speed streaks and sparkles erased"""
    a = np.array(im); A = a[..., 3] > 0
    lab, n = nd.label(nd.binary_closing(A, iterations=2) | A)
    sizes = nd.sum(A, lab, range(1, n + 1)); big = sizes.max()
    keep = [i + 1 for i, z in enumerate(sizes) if z > 0.6 * big]
    k = min(keep, key=lambda j: np.nonzero(lab == j)[1].min())
    a[lab != k, 3] = 0; out = Image.fromarray(a, "RGBA"); return out.crop(out.getbbox())
out = {}
for f in sorted(P.glob("*.webp")) + sorted(P.glob("*.png")) + sorted(P.glob("*.jpg")):
    im = main_piece(key(f))
    long = im.width > 2 * im.height or f.stem in SPIRAL   # long things (stake, microphone) fly point-first; round ones tumble
    w = LEN if f.stem == "stake" else SPIRAL.get(f.stem, 15) if long else round(8 * im.width / max(im.width, im.height), 1)   # round ones: ~8 px across
    h = round(w * im.height / im.width, 1)
    out[f.stem] = {"src": b64(shrink(im, w, h)), "w": w, "h": h, "long": long}
block = "// STAKES (tools/pack_stakes.py)\nSPRITE_SRC.stakes = " + json.dumps(out) + ";\n// /STAKES"
sp = root / "src/sprites_v2.js"; js = sp.read_text()
js = re.sub(r"\n// STAKES .*?// /STAKES", "", js, flags=re.S).rstrip("\n") + "\n" + block + "\n"
sp.write_text(js); print({k: (v["w"], v["h"]) for k, v in out.items()})
