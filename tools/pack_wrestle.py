#!/usr/bin/env python3
"""BMP Wrestle Fest art -> src/wrestle_sprites.js (WRESTLE_SRC).

art/hq/wrestle/<who>_sheet1.png: 2 rows x 4 frames on magenta (Brett's top is the same magenta, so only
the background that touches the edge is keyed out; holes are kept unless they're big).
  row 1: idle-1, idle-2, walk-1, walk-2   row 2: walk-3, walk-4, punch-1, punch-2
Frames are stored at 4x a logical height of H px, with an anchor (head center x, feet y) so they line up.
arena_bg.png -> 1024x768 jpeg (drawn at 256x192); title_logo.png -> keyed png."""
import io, base64, json, pathlib, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
root = pathlib.Path(__file__).resolve().parent.parent; W = root / "art" / "hq" / "wrestle"
def b64(im, lossless=True):
    b = io.BytesIO(); im.save(b, "WEBP", lossless=lossless, quality=100 if lossless else 90, method=6)
    return "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()
H = 64          # wrestler height on screen (logical px)

def keyed(a, hole_min):
    bgc = np.array([255, 0, 255]); d = np.sqrt(((a - bgc) ** 2).sum(2))
    lab, _ = nd.label(d < 110)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(edge))
    if hole_min:   # enclosed magenta pockets (gaps between arm and body) bigger than hole_min px
        pk = (d < 60) & ~bg; pl, n = nd.label(pk)
        if n:
            sz = nd.sum(pk, pl, range(1, n + 1)); bg |= np.isin(pl, [i + 1 for i, z in enumerate(sz) if z >= hole_min])
    tint = (a[..., 0] - a[..., 1] > 50) & (a[..., 2] - a[..., 1] > 50)
    for _ in range(2): bg |= nd.binary_dilation(bg) & ~bg & (d < 160)
    for _ in range(4): bg |= nd.binary_dilation(bg) & ~bg & tint   # pink fringe on the cut edge (hair)
    return ~bg

def frames(path, hole_min):
    a = np.asarray(Image.open(path).convert("RGB")).astype(int); h = a.shape[0]
    out = []
    for r in (a[: h // 2], a[h // 2:]):
        m = keyed(r, hole_min); lab, n = nd.label(m)
        sz = nd.sum(m, lab, range(1, n + 1)); keep = [i + 1 for i, z in enumerate(sz) if z > 400]
        m &= np.isin(lab, keep)
        cols = np.where(m.any(0))[0]; runs = np.split(cols, np.where(np.diff(cols) > 6)[0] + 1)
        assert len(runs) == 4, (path, len(runs))
        for rc in runs:
            x0, x1 = rc[0], rc[-1] + 1; rows = np.where(m[:, x0:x1].any(1))[0]; y0, y1 = rows[0], rows[-1] + 1
            mm = m[y0:y1, x0:x1]; rgb = r[y0:y1, x0:x1]
            out.append((np.dstack([rgb, mm * 255]).astype(np.uint8), mm))
    return out

def pack(who, hole_min):
    fs = frames(W / f"{who}_sheet1.png", hole_min)
    s = H * 4 / fs[0][1].shape[0]
    res = []
    for rgba, mm in fs:
        hh, ww = mm.shape; top = mm[: max(4, hh // 5)]; hx = np.where(top.any(0))[0].mean()   # head center
        im = Image.fromarray(rgba, "RGBA"); p = np.asarray(im).astype(float); p[..., :3] *= p[..., 3:] / 255
        w2, h2 = max(1, round(ww * s)), max(1, round(hh * s))
        q = np.asarray(Image.fromarray(p.astype(np.uint8), "RGBA").resize((w2, h2), Image.BOX)).astype(float)
        A = q[..., 3]; rgb = np.clip(q[..., :3] * 255 / np.maximum(A[..., None], 1), 0, 255)
        out = Image.fromarray(np.dstack([rgb, np.where(A > 110, 255, 0)]).astype(np.uint8), "RGBA")
        res.append({"src": b64(out), "w": w2 / 4, "h": h2 / 4, "ax": round(hx * s / 4, 2)})
        out.save(f"/tmp/claude-0/-home-user-erosion-hero/92d6d062-00f6-54aa-84ed-2250ca31e2d2/scratchpad/wr/{who}{len(res)}.png")
    return {"idle": res[0:2], "walk": res[2:6], "punch": res[6:8]}

def jpg(im, q=86):
    b = io.BytesIO(); im.convert("RGB").save(b, "JPEG", quality=q); return "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()

data = {"brett": pack("brett", 0), "hogan": pack("hogan", 40)}
data["arena"] = jpg(Image.open(W / "arena_bg.png").resize((1024, 768), Image.LANCZOS))
lg = np.asarray(Image.open(W / "title_logo.png").convert("RGB")).astype(int)
m = keyed(lg, 30); ys, xs = np.where(m); lg = np.dstack([lg, m * 255]).astype(np.uint8)[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
li = Image.fromarray(lg, "RGBA"); li = li.resize((800, round(800 * li.height / li.width)), Image.LANCZOS)
data["logo"] = {"src": b64(li, False), "w": 200, "h": li.height / 4}
(root / "src" / "wrestle_sprites.js").write_text("// BMP Wrestle Fest art (tools/pack_wrestle.py)\nconst WRESTLE_SRC = " + json.dumps(data) + ";\n")
print("wrote src/wrestle_sprites.js", round((root / "src" / "wrestle_sprites.js").stat().st_size / 1024), "KB")
