"""Second batch of hand-supplied props (art/hq/props2, all on magenta), saved at 4x game resolution:
Main Street: vinyl privacy fence tile, picket fence tile, mailboxes x4, side-view bushes x5 + hydrangea, cone, barricade.
Uphill Street: top-down trees x4 and round bushes x4.  Site 1 yard: birdhouses x4 (replace the mailbox prop).
Written between the PROPS2 markers at the end of src/sprites_v2.js, so re-running replaces the block."""
import re, json, sys
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0, str(Path(__file__).parent)); from keyutil import key, pieces, shrink, b64
root = Path(__file__).resolve().parent.parent; P = root / "art/hq/props2"; OUT = root / "art/props2"; OUT.mkdir(exist_ok=True)

def despill(im):   # magenta fringe left after keying: drop it
    a = np.array(im).astype(int); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    a[(r - g > 25) & (b - g > 20) & (b > 0.5 * r), 3] = 0
    return Image.fromarray(a.astype(np.uint8), "RGBA")
def soft_key(path):   # for pink subjects (hydrangea): border-connected near-magenta only, no tint peel
    from scipy import ndimage as nd
    a = np.asarray(Image.open(path).convert("RGB")).astype(int)
    d = np.sqrt(((a - np.array([255, 0, 255])) ** 2).sum(2)); lab, _ = nd.label(d < 110)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(edge))
    fringe = (a[..., 2] > 0.75 * a[..., 0]) & (a[..., 0] - a[..., 1] > 60) & (a[..., 2] - a[..., 1] > 60)   # purple edge, not pink or blue petals
    for _ in range(4): bg |= nd.binary_dilation(bg) & fringe
    return Image.fromarray(np.dstack([a, np.where(bg, 0, 255)]).astype(np.uint8), "RGBA")
def sp(im, name, h=None, w=None, spill=True):
    im = im.crop(im.getbbox())
    if h and not w: w = round(h * im.width / im.height, 1)
    if w and not h: h = round(w * im.height / im.width, 1)
    s4 = shrink(im, w, h); s4 = despill(s4) if spill else s4; s4.save(OUT / f"{name}.png")
    return {"src": b64(s4), "w": w, "h": h}
def opaque(im):    # tiles: keep every pixel solid
    a = np.array(im); a[..., 3] = 255; return Image.fromarray(a, "RGBA")

# fences: one repeat each, cut post-to-post / gap-to-gap so they tile seamlessly
priv = key(P / "privacy_fence.webp").crop((637, 14, 1303, 413))
priv4 = shrink(priv, 28, 17); priv4.save(OUT / "privacy.png")
pick = key(P / "picket.webp").crop((0, 4, 104, 80))
pick4 = shrink(pick, 10, 7.5); pick4.save(OUT / "picket.png")

bushes = pieces(key(P / "bushes.png"))           # round, round, hydrangea, red, grass, juniper
cone, barricade = pieces(key(P / "cone_barricade.jpg"))
trees = pieces(key(P / "trees_top.png"))
mail = pieces(key(P / "mailboxes.png"))
bird = pieces(key(P / "birdhouses.png"))
assert (len(bushes), len(trees), len(mail), len(bird)) == (6, 4, 4, 4)

tk = 43 / max(t.width for t in trees)           # trees keep their relative sizes (largest = old 43 px tree)
data = {
  "nb.privacy": {"src": b64(priv4), "w": 28, "h": 17},
  "nb.picket": {"src": b64(pick4), "w": 10, "h": 7.5},
  "nb.mailboxes": [sp(m, f"mailbox{i}", h=12) for i, m in enumerate(mail)],
  "nb.bushes": [sp(bushes[i], f"bush{i}", h=13 if i != 4 else 15) for i in (0, 1, 3, 4, 5)],
  "nb.flowerBush": sp(pieces(soft_key(P / "bushes.png"))[2], "hydrangea", h=13, spill=False),
  "up.trees": [sp(t, f"tree_top{i}", w=round(t.width * tk)) for i, t in enumerate(trees)],
  "up.bushes": [sp(bushes[i], f"bush_top{i}", h=17) for i in (0, 1, 3, 5)],
  "cone": sp(cone, "cone", h=13)["src"],
  "barricade": sp(barricade, "barricade", h=14),
  "birdhouses": [sp(b, f"birdhouse{i}", h=18) for i, b in enumerate(bird)],
}
lines = ["// PROPS2 (tools/pack_props2.py): hand-supplied props, 4x"]
for k, v in data.items(): lines.append(f"SPRITE_SRC.{k} = {json.dumps(v)};")
lines.append("// /PROPS2")
block = "\n".join(lines)
sp_path = root / "src/sprites_v2.js"; js = sp_path.read_text()
js = re.sub(r"\n// PROPS2 .*?// /PROPS2", "", js, flags=re.S).rstrip("\n") + "\n" + block + "\n"
sp_path.write_text(js)
print({k: (len(v) if isinstance(v, list) else 1) for k, v in data.items()})
