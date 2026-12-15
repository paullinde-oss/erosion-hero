#!/usr/bin/env python3
"""Re-cut full-size sprite sheets (art/hq/*.jpg, magenta background) at 4x the game's logical size.

Each new frame is scaled and placed to match the old 2x frame it replaces (same height, same feet line,
same center), so the game's sizes and hit boxes don't change; only the detail does.
  walk_<id>.jpg -> art/crew/<id>/walk4/frame1-8.png   (inspector -> art/inspector4/)
  lay_<id>.jpg  -> art/crew/<id>/lay4/frame1-4.png
  cone.jpg, boat.jpg -> art/cone4.png, art/boat4.png"""
import pathlib, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
root = pathlib.Path(__file__).resolve().parent.parent; HQ = root / "art" / "hq"

def mask_of(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    c = a[:20, :20].reshape(-1, 3).mean(0)
    if c[1] > c[0] + 60 and c[1] > c[2] + 60:   # green screen (sheets with pink or magenta outfits)
        bg = (g > 140) & (g - r > 70) & (g - b > 70)
        m = nd.binary_opening(~bg, iterations=2)
        for _ in range(3):
            edge = m & ~nd.binary_erosion(m); m &= ~(edge & (g - np.maximum(r, b) > 40))
        return m
    bg = (r > 170) & (b > 170) & (g < 120) & (np.abs(r - b) < 70)
    m = nd.binary_opening(~bg, iterations=2)
    for _ in range(3):   # peel magenta-tinted fringe off the cut edge
        edge = m & ~nd.binary_erosion(m)
        tint = (r - g > 60) & (b - g > 60)
        m &= ~(edge & tint)
    return m

def pieces(a, n):
    m = mask_of(a); la, k = nd.label(m); sl = nd.find_objects(la)
    sz = nd.sum(m, la, range(1, k + 1))
    boxes = [[s[1].start, s[0].start, s[1].stop, s[0].stop] for s, z in zip(sl, sz) if z > 1500]
    boxes.sort()
    merged = []
    for b in boxes:   # parts of one figure (a club, a roll) overlap in x
        if merged and b[0] < merged[-1][2] - 10: m0 = merged[-1]; merged[-1] = [min(m0[0], b[0]), min(m0[1], b[1]), max(m0[2], b[2]), max(m0[3], b[3])]
        else: merged.append(b)
    if len(merged) != n:   # figures that touch (a shoe over the next frame): split on the thinnest column between them
        cols = m.sum(0); xs = np.where(cols > 0)[0]
        while len(merged) < n:
            i = max(range(len(merged)), key=lambda j: merged[j][2] - merged[j][0]); x0, y0, x1, y1 = merged[i]
            q = x0 + (x1 - x0) // 4 + int(np.argmin(cols[x0 + (x1 - x0) // 4: x1 - (x1 - x0) // 4]))
            ys = lambda a, b: np.where(m[:, a:b].any(1))[0]
            l, r = ys(x0, q), ys(q, x1)
            merged[i:i + 1] = [[x0, l.min(), q, l.max() + 1], [q, r.min(), x1, r.max() + 1]]
    assert len(merged) == n, (len(merged), n)
    return m, merged

def shrink(rgb, m, w, h):
    a = np.dstack([rgb * m[..., None], m * 255.0]).astype(np.uint8)
    p = np.array(Image.fromarray(a, "RGBA").resize((w, h), Image.BOX)).astype(float)
    A = p[..., 3]; c = np.clip(p[..., :3] * 255 / np.maximum(A[..., None], 1), 0, 255)
    return np.dstack([c, np.where(A > 100, 255, 0)]).astype(np.uint8)

def recut(src, old_frames, out_dir, F=2):
    a = np.array(Image.open(src).convert("RGB")).astype(float)
    m, boxes = pieces(a.astype(int), len(old_frames))
    olds = [Image.open(f).convert("RGBA") for f in old_frames]
    obb = [o.getbbox() for o in olds]
    s = float(np.median([(ob[3] - ob[1]) * F / (b[3] - b[1]) for ob, b in zip(obb, boxes)]))
    out_dir.mkdir(parents=True, exist_ok=True)
    for i, (o, ob, b) in enumerate(zip(olds, obb, boxes)):
        x0, y0, x1, y1 = b; w, h = max(1, round((x1 - x0) * s)), max(1, round((y1 - y0) * s))
        spr = shrink(a[y0:y1, x0:x1], m[y0:y1, x0:x1], w, h)
        W, H = o.width * F, o.height * F; cv = Image.new("RGBA", (W, H))
        cx = (ob[0] + ob[2]) * F / 2; by = ob[3] * F
        cv.alpha_composite(Image.fromarray(spr), (round(cx - w / 2), round(by - h))) if False else cv.paste(Image.fromarray(spr), (round(cx - w / 2), round(by - h)), Image.fromarray(spr))
        cv.save(out_dir / f"frame{i + 1}.png")
    print(src.name, "scale", round(s, 3), "->", out_dir.relative_to(root))

def one(src, old, out, F=2):
    a = np.array(Image.open(src).convert("RGB")).astype(float); m, (b,) = pieces(a.astype(int), 1)
    o = Image.open(old); x0, y0, x1, y1 = b
    Image.fromarray(shrink(a[y0:y1, x0:x1], m[y0:y1, x0:x1], o.width * F * 2, o.height * F * 2)).save(out)
    print(src.name, "->", out.relative_to(root))

for f in sorted(HQ.glob("walk_*.jpg")):
    cid = f.stem[5:]
    if cid == "inspector": recut(f, [root / "art" / "inspector" / f"frame{i}.png" for i in range(1, 9)], root / "art" / "inspector4")
    else: recut(f, [root / "art" / "crew" / cid / "walk" / f"frame{i}.png" for i in range(1, 9)], root / "art" / "crew" / cid / "walk4")
for f in sorted(HQ.glob("lay_*.jpg")):
    cid = f.stem[4:]; recut(f, [root / "art" / "crew" / cid / "lay" / f"frame{i}.png" for i in range(1, 5)], root / "art" / "crew" / cid / "lay4")
# cone (20x26) and boat (70x26) are drawn at half those sizes: store them at 4x of that
if (HQ / "cone.jpg").exists(): one(HQ / "cone.jpg", root / "art" / "cone.png", root / "art" / "cone4.png", F=1)
if (HQ / "boat.jpg").exists(): one(HQ / "boat.jpg", root / "art" / "boat.png", root / "art" / "boat4.png", F=1)
