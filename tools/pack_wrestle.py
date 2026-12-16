#!/usr/bin/env python3
"""BMP Wrestle Fest art -> src/wrestle_sprites.js (WRESTLE_SRC).

Input (art/hq/wrestle/):
  hogan/hogan-<frame>.png, brett/brett-<frame>.png, ref/ref-<frame>.png
      640x448 on flat #FF00FF, facing right, feet on y=424, centred on x=320.
      Only EXACT #FF00FF is keyed (Brett's pink tank is close to magenta).
  arena/arena-bg.png (1152x864), arena-ropes-{back,left,right,front}.png (on #FF00FF, aligned with bg),
  arena/title-logo.png.
The arena is drawn at 256x192 logical (1/4.5). Wrestlers are drawn at half that (1/9: a 400px wrestler is
44 logical px tall, so the ring has room) and stored at 4x logical (the canvas renders at 4x). Each frame is cropped; ox/oy place the crop relative to the feet
point (x=320, y=424) in logical px, so frames line up without per-frame anchors."""
import io, base64, json, pathlib
import numpy as np
from PIL import Image
root = pathlib.Path(__file__).resolve().parent.parent; W = root / "art" / "hq" / "wrestle"
S = 4 / 4.5   # arena/rope px -> stored px (4x logical)
SPR = 9       # sprite art px per logical px
S_SPR = 4 / SPR
import os; Q = int(os.environ.get("Q", "90"))   # lossy webp, full-quality alpha: 2.3 MB vs 6.3 MB lossless

def b64(im, q=None):
    b = io.BytesIO()
    if q is None: im.save(b, "WEBP", lossless=True, method=6)
    else: im.save(b, "WEBP", quality=q, alpha_quality=100, method=6)
    return "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()

def keyed(path):
    a = np.asarray(Image.open(path).convert("RGB")).astype(np.uint8)
    m = ~((a[..., 0] == 255) & (a[..., 1] == 0) & (a[..., 2] == 255))
    return a, m

def shrink(a, m, scale):
    """premultiplied box downscale of the keyed image; returns RGBA with hard alpha"""
    h, w = m.shape; p = np.dstack([a.astype(float) * m[..., None], m * 255.0]).astype(np.uint8)
    w2, h2 = max(1, round(w * scale)), max(1, round(h * scale))
    q = np.asarray(Image.fromarray(p, "RGBA").resize((w2, h2), Image.BOX)).astype(float)
    A = q[..., 3]; rgb = np.clip(q[..., :3] * 255 / np.maximum(A[..., None], 1), 0, 255)
    return Image.fromarray(np.dstack([rgb, np.where(A > 100, 255, 0)]).astype(np.uint8), "RGBA")

def sprite(path, fx=320, fy=424):
    a, m = keyed(path); ys, xs = np.where(m)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    # snap the crop to a 9px grid so 9 source px -> 8 stored px stays aligned frame to frame
    x0 -= (x0 - fx) % 9; y0 -= (y0 - fy) % 9
    im = shrink(a[y0:y1, x0:x1], m[y0:y1, x0:x1], S_SPR)
    return {"src": b64(im, Q), "w": im.width / 4, "h": im.height / 4,
            "ox": round((x0 - fx) / SPR, 3), "oy": round((y0 - fy) / SPR, 3)}

def char(who):
    out = {}
    for f in sorted((W / who).glob(f"{who}-*.png")):
        name = f.stem[len(who) + 1:]; key, _, n = name.rpartition("-")
        if n.isdigit(): out.setdefault(key, []).append((int(n), sprite(f)))
        else: out[name] = [(0, sprite(f))]
    return {k: [s for _, s in sorted(v, key=lambda t: t[0])] for k, v in out.items()}

def jpg(im, q=86):
    b = io.BytesIO(); im.convert("RGB").save(b, "JPEG", quality=q); return "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()

data = {w: char(w) for w in ("hogan", "brett", "ref")}
A = W / "arena"
data["arena"] = jpg(Image.open(A / "arena-bg.png").resize((1024, 768), Image.LANCZOS))
data["ropes"] = {}
for k in ("back", "left", "right", "front"):
    a, m = keyed(A / f"arena-ropes-{k}.png"); ys, xs = np.where(m)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    x0 -= x0 % 9; y0 -= y0 % 9
    im = shrink(a[y0:y1, x0:x1], m[y0:y1, x0:x1], S)
    data["ropes"][k] = {"src": b64(im), "x": x0 / 4.5, "y": y0 / 4.5, "w": im.width / 4, "h": im.height / 4}
a, m = keyed(A / "title-logo.png"); ys, xs = np.where(m)
lg = np.dstack([a, m * 255]).astype(np.uint8)[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
li = Image.fromarray(lg, "RGBA"); li = li.resize((800, round(800 * li.height / li.width)), Image.LANCZOS)
data["logo"] = {"src": b64(li, 90), "w": 200, "h": li.height / 4}
(root / "src" / "wrestle_sprites.js").write_text("// BMP Wrestle Fest art (tools/pack_wrestle.py)\nconst WRESTLE_SRC = " + json.dumps(data) + ";\n")
print("wrote src/wrestle_sprites.js", round((root / "src" / "wrestle_sprites.js").stat().st_size / 1024), "KB")
for w in ("hogan", "brett", "ref"): print(w, {k: len(v) for k, v in data[w].items()})
