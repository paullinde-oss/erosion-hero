#!/usr/bin/env python3
"""BMP Wrestle Fest art -> src/wrestle_sprites.js (WRESTLE_SRC).

Input (art/hq/wrestle/):
  hogan/hogan-<frame>.png, brett/brett-<frame>.png, ref/ref-<frame>.png
      640x448 on flat #FF00FF, facing right, feet on y=424, centred on x=320.
      Only EXACT #FF00FF is keyed (Brett's pink tank is close to magenta).
  arena/arena-floor.png (1152x864, no ring), ring.png (ring on #FF00FF, same canvas), optional ring-ropes.png
  (ropes + posts only, same position; without it the near ropes are cut out of ring.png),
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

# Where the face is in each frame (for blood): which end of the figure the head is at.
HEAD_SIDE = {"down": "left", "pinned": "left", "held": "left", "thrown-air": "left", "thrown-land": "left",
             "roll": "left", "fall": "left", "suplex": "left", "dive": "right", "thrown-up": "bottom",
             "elbowdrop": {"hogan": "left", "brett": "right"}}
ARMS_UP = {"victory", "slam-lift", "climb", "special-1"}   # fists above the head: look a bit lower

def head_point(m, key, who, fx, fy):
    """head centre in logical px from the feet point, from the silhouette's end where the head is"""
    side = HEAD_SIDE.get(key, "top"); side = side.get(who, "top") if isinstance(side, dict) else side
    if key in ARMS_UP and side == "top": side = "top2"
    ys, xs = np.where(m); y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max(); H, Wd = y1 - y0, x1 - x0
    sel = {"top": ys < y0 + 0.2 * H, "top2": (ys > y0 + 0.16 * H) & (ys < y0 + 0.36 * H), "bottom": ys > y1 - 0.22 * H,
           "left": xs < x0 + 0.22 * Wd, "right": xs > x1 - 0.22 * Wd}[side]
    return round((xs[sel].mean() - fx) / SPR, 2), round((ys[sel].mean() - fy) / SPR, 2)

def sprite(path, fx=320, fy=424, key="", who=""):
    a, m = keyed(path); ys, xs = np.where(m)
    hx, hy = head_point(m, key, who, fx, fy)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    # snap the crop to a 9px grid so 9 source px -> 8 stored px stays aligned frame to frame
    x0 -= (x0 - fx) % 9; y0 -= (y0 - fy) % 9
    im = shrink(a[y0:y1, x0:x1], m[y0:y1, x0:x1], S_SPR)
    return {"src": b64(im, Q), "w": im.width / 4, "h": im.height / 4,
            "ox": round((x0 - fx) / SPR, 3), "oy": round((y0 - fy) / SPR, 3), "hx": hx, "hy": hy}

def char(who):
    out = {}
    for f in sorted((W / who).glob(f"{who}-*.png")):
        name = f.stem[len(who) + 1:]; key, _, n = name.rpartition("-")
        if n.isdigit(): out.setdefault(key, []).append((int(n), sprite(f, key=key, who=who)))
        else: out[name] = [(0, sprite(f, key=name, who=who))]
    res = {k: [s for _, s in sorted(v, key=lambda t: t[0])] for k, v in out.items()}
    if who in ("hogan", "brett") and (root / "art" / "hq" / f"walk_{who}.jpg").exists(): res.update(updown(who))
    return res

# Walking toward / away from the camera: the main game's full-size walk sheet (art/hq/walk_<id>.jpg,
# green screen, 8 figures: front idle, front walk x2, back walk x2, side x3), scaled to wrestler height.
_cut = {"__file__": str(root / "tools" / "cut_hq.py")}; exec((root / "tools" / "cut_hq.py").read_text().split("\ndef shrink")[0].split("\ndef recut")[0], _cut)
def updown(who):
    a = np.array(Image.open(root / "art" / "hq" / f"walk_{who}.jpg").convert("RGB")).astype(int)
    m, boxes = _cut["pieces"](a, 8)
    sc = 400 / (boxes[0][3] - boxes[0][1]) / SPR * 4   # same height as the 400px wrestling frames
    fr = []
    for x0, y0, x1, y1 in boxes[:5]:
        im = shrink(a[y0:y1, x0:x1], m[y0:y1, x0:x1], sc); mm = m[y0:y1, x0:x1]
        ys, xs = np.where(mm); top = ys < 0.3 * (y1 - y0)
        fr.append({"src": b64(im, Q), "w": im.width / 4, "h": im.height / 4, "ox": -im.width / 8, "oy": -im.height / 4,
                   "hx": round((xs[top].mean() - (x1 - x0) / 2) * sc / 4, 2), "hy": round((ys[top].mean() - (y1 - y0)) * sc / 4, 2), "big": 1})
    return {"walk-down": [fr[1], fr[0], fr[2], fr[0]], "walk-up": [fr[3], fr[4], fr[3], fr[4]]}

def jpg(im, q=86):
    b = io.BytesIO(); im.convert("RGB").save(b, "JPEG", quality=q); return "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()

data = {w: char(w) for w in ("hogan", "brett", "ref")}
A = W / "arena"
data["arena"] = jpg(Image.open(A / "arena-floor.png").resize((1024, 768), Image.LANCZOS))   # floor, no ring
def layer(a, m):   # keyed full-canvas layer -> cropped RGBA at arena scale + its logical position
    ys, xs = np.where(m); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    x0 -= x0 % 9; y0 -= y0 % 9
    im = shrink(a[y0:y1, x0:x1], m[y0:y1, x0:x1], S)
    return {"src": b64(im, Q), "x": x0 / 4.5, "y": y0 / 4.5, "w": im.width / 4, "h": im.height / 4}
ra, rm = keyed(A / "ring.png"); data["ring"] = layer(ra, rm)
def rope_mask(a):
    """the near ropes + front posts out of a ring image: rope-coloured pixels (not the grey mat) in the
    front-rope rows, the near half of the side ropes (cut by x along the diagonals) and the front posts"""
    a = a.astype(int); H, Wd, _ = a.shape; yy, xx = np.mgrid[0:H, 0:Wd]
    key = (a[..., 0] == 255) & (a[..., 1] == 0) & (a[..., 2] == 255)
    mx, mn, lum = a.max(2), a.min(2), a.mean(2)
    keep = ~key & ~(((mx - mn) < 40) & (lum > 85) & (lum < 232))
    rows = np.zeros(H, bool); rows[492:603] = keep[492:603, 330:345].mean(1) > 0.5
    front = rows[:, None] & (xx >= 240) & (xx <= 912)
    posts = (yy >= 495) & (yy <= 748) & (((xx >= 193) & (xx <= 268)) | ((xx >= 884) & (xx <= 965)))
    side = (yy >= 300) & (yy <= 602) & (((xx >= 318 - 0.36 * (yy - 394) - 24) & (xx <= 318 - 0.36 * (yy - 318) + 24)) |
                                       ((xx <= 834 + 0.36 * (yy - 394) + 24) & (xx >= 834 + 0.36 * (yy - 318) - 24)))
    backtb = (yy <= 402) & (((xx >= 280) & (xx <= 352)) | ((xx >= 800) & (xx <= 872)))
    return keep & (front | side | posts) & ~backtb
# ring-ropes.png (ropes + turnbuckles + posts only, aligned with ring.png) split by where they sit:
#   back (far ropes + back posts, drawn behind everyone in the ring), front (near ropes + front posts, drawn over
#   them) and the left/right side ropes, which the game draws in 1px columns sorted by depth with the wrestlers.
rp = A / "ring-ropes.png"
if rp.exists():
    pa, pm = keyed(rp); yy, xx = np.mgrid[0:pm.shape[0], 0:pm.shape[1]]
    parts = {"back": pm & (yy <= 402), "front": pm & (yy >= 488),
             "left": pm & (yy > 402) & (yy < 488) & (xx < 576), "right": pm & (yy > 402) & (yy < 488) & (xx >= 576)}
    data["ropes"] = {k: layer(pa, m) for k, m in parts.items()}
else:
    data["ropes"] = {"front": layer(ra, rope_mask(ra))}
# Combined two-wrestler sprites (640x448, pair centred on x=320, feet on y=424), art/hq/wrestle/grapple/:
#   grapple-lockup-<n>.png (Hogan on the left), pin-hogan-<n>.png / pin-brett-<n>.png (named for the pinner;
#   the pinned wrestler's head on the left), leglock-brett-<n>.png (victim's head on the left) -> data["grapple"]["grapple-lockup"], ["pin-hogan"], ...
G = W / "grapple"
if G.exists():
    data["grapple"] = {}
    for f in sorted(G.glob("*.png")):
        key, _, n = f.stem.rpartition("-")
        data["grapple"].setdefault(key, []).append((int(n), sprite(f, key="pair")))
    data["grapple"] = {k: [s for _, s in sorted(v, key=lambda t: t[0])] for k, v in data["grapple"].items()}
a, m = keyed(A / "title-logo.png"); ys, xs = np.where(m)
lg = np.dstack([a, m * 255]).astype(np.uint8)[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
li = Image.fromarray(lg, "RGBA"); li = li.resize((800, round(800 * li.height / li.width)), Image.LANCZOS)
data["logo"] = {"src": b64(li, 90), "w": 200, "h": li.height / 4}
(root / "src" / "wrestle_sprites.js").write_text("// BMP Wrestle Fest art (tools/pack_wrestle.py)\nconst WRESTLE_SRC = " + json.dumps(data) + ";\n")
print("wrote src/wrestle_sprites.js", round((root / "src" / "wrestle_sprites.js").stat().st_size / 1024), "KB")
for w in ("hogan", "brett", "ref"): print(w, {k: len(v) for k, v in data[w].items()})
