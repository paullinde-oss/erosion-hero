#!/usr/bin/env python3
"""3PT Showdown art -> src/hoops_sprites.js (HOOPS_SRC).

Input (art/hq/hoops/, all on a magenta background):
  <who>_shot_{behind,threequarter,side}.png   8 shooting frames in a row, ground line shared
      0 pick up, 1 hold, 2 dip, 3 rise, 4 set (ball at the top), 5 release, 6 follow-through, 7 land
  <who>_reactions.png   4 front poses: fist pump, point up, hands on head, shrug
  <who>_walk.png        8 figures: front idle, front walk x2, back walk x2, side x3 (facing right)
  basketballs_spin.png  4 regular balls (top row), 4 money balls (bottom row)
  hoop_net.png          6 rim + net frames (2 rows of 3): still, then the swish
  basketball_rack.png, basketball_arena.png
who = mike, obama. The threequarter and side views face right (left side of the court); the right side uses
mirrored copies, and on Mike's three-quarter view the jersey number is flipped back so it still reads 23 (the side view only shows a sliver of it).
Frames are stored at 4x logical (the canvas renders at 4x). ox/oy place each crop from the feet point
(x = the feet's centre, y = the sheet's ground line), so jump height comes from the art itself.
bx/by/br: the ball in his hands (centre and radius, logical px) when it can be seen, so the money ball can be
drawn over it and the flight can start from it."""
import io, base64, json, pathlib, os
import numpy as np
from PIL import Image
from scipy import ndimage as nd

root = pathlib.Path(__file__).resolve().parent.parent; H = root / "art" / "hq" / "hoops"
Q = int(os.environ.get("Q", "88"))
STAND_H = 40        # standing height of a shooter, logical px
REACT_H = 46        # the waiting player stands nearer the camera

def b64(im, q=Q):
    b = io.BytesIO(); im.save(b, "WEBP", quality=q, alpha_quality=100, method=6)
    return "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()

def load(name):
    a = np.asarray(Image.open(H / name).convert("RGB")).astype(np.int16)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    key = (r > 170) & (g < 100) & (b > 160) & (np.abs(r - b) < 80)
    a = a.copy()
    fr = ~key & (r > g + 40) & (b > g + 40)               # magenta fringe on the edges -> dark outline
    a[fr] = (28, 18, 22)
    return a.astype(np.uint8), ~key

def shrink(a, m, scale):
    """premultiplied box downscale; hard alpha"""
    p = np.dstack([a.astype(float) * m[..., None], m * 255.0]).astype(np.uint8)
    w2, h2 = max(1, round(m.shape[1] * scale)), max(1, round(m.shape[0] * scale))
    q = np.asarray(Image.fromarray(p, "RGBA").resize((w2, h2), Image.BOX)).astype(float)
    A = q[..., 3]; rgb = np.clip(q[..., :3] * 255 / np.maximum(A[..., None], 1), 0, 255)
    return Image.fromarray(np.dstack([rgb, np.where(A > 110, 255, 0)]).astype(np.uint8), "RGBA")

def figures(m, min_h=150):
    lab, n = nd.label(m, structure=np.ones((3, 3)))
    sl = nd.find_objects(lab)
    big = [i + 1 for i, s in enumerate(sl) if s[0].stop - s[0].start >= min_h]
    big.sort(key=lambda k: sl[k - 1][1].start)
    return lab, sl, big

def ball_of(a, m):
    """the orange ball in his hands: centre and radius in sheet px, or None"""
    r, g, b = [a[..., k].astype(int) for k in range(3)]
    o = m & (r > 165) & (g > 0.38 * r) & (g < 0.7 * r) & (b < 0.24 * r)
    o = nd.binary_closing(o, iterations=4)
    lab, n = nd.label(o)
    if not n: return None
    sizes = nd.sum(o, lab, range(1, n + 1)); k = int(np.argmax(sizes)) + 1
    if sizes[k - 1] < 900: return None
    ys, xs = np.where(lab == k)
    return xs.mean(), ys.mean(), (xs.max() - xs.min() + ys.max() - ys.min()) / 4

def number_box(a, m):
    """Mike's jersey number: white/black pixels with red jersey around them, in the upper body"""
    r, g, b = [a[..., k].astype(int) for k in range(3)]
    red = m & (r > 140) & (g < 80) & (b < 80)
    ys = np.where(red.any(1))[0]
    if not len(ys): return None
    y0, y1 = ys.min(), ys.min() + int((ys.max() - ys.min()) * 0.5)
    ink = m & (((r > 205) & (g > 205) & (b > 205)) | ((r < 60) & (g < 60) & (b < 60)))
    near = nd.binary_dilation(red, iterations=7)
    c = ink & near; c[:y0] = False; c[y1:] = False
    cols = np.arange(m.shape[1])
    ok = np.zeros_like(c)
    for y in np.where(c.any(1))[0]:   # must be inside the jersey: red on both sides in the row
        rx = cols[red[y]]
        if len(rx) < 6: continue
        lo, hi = rx.min(), rx.max(); ok[y] = c[y] & (cols > lo + 2) & (cols < hi - 2)
    ok = nd.binary_closing(ok, iterations=5)
    lab, n = nd.label(ok)
    if not n: return None
    sizes = nd.sum(ok, lab, range(1, n + 1)); k = int(np.argmax(sizes)) + 1
    if sizes[k - 1] < 250: return None
    yy, xx = np.where(lab == k)
    return xx.min() - 2, yy.min() - 2, xx.max() + 3, yy.max() + 3

def frame(a, m, spr, fx, gy, mirror=False, fixnum=False, withball=True):
    ys, xs = np.where(m); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    ca, cm = a[y0:y1, x0:x1].copy(), m[y0:y1, x0:x1].copy()
    ball = ball_of(ca, cm) if withball else None
    if mirror:
        box = number_box(ca, cm) if fixnum else None
        ca, cm = ca[:, ::-1].copy(), cm[:, ::-1].copy()
        if box:   # flip the number back inside its own box so it reads the right way
            bx0, by0, bx1, by1 = box; W = cm.shape[1]; mx0, mx1 = W - bx1, W - bx0
            sa, sm = ca[by0:by1, mx0:mx1][:, ::-1].copy(), cm[by0:by1, mx0:mx1][:, ::-1].copy()
            both = sm & cm[by0:by1, mx0:mx1]
            reg = ca[by0:by1, mx0:mx1]; reg[both] = sa[both]
    im = shrink(ca, cm, 4 / spr)
    if mirror:
        ox = (fx - x1) / spr
    else:
        ox = (x0 - fx) / spr
    d = {"src": b64(im), "w": round(im.width / 4, 2), "h": round(im.height / 4, 2), "ox": round(ox, 2), "oy": round((y0 - gy) / spr, 2)}
    if ball:
        bxp, byp, br = ball
        bx = (x0 + bxp - fx) / spr
        d.update(bx=round(-bx if mirror else bx, 2), by=round((y0 + byp - gy) / spr, 2), br=round(br / spr, 2))
    return d

def feet_x(m):
    ys, xs = np.where(m); y1 = ys.max(); sel = ys > y1 - (y1 - ys.min()) * 0.1
    return xs[sel].mean()

def sheet(name, height, stand_idx, ground_idx, mirror=False, fixnum=False, drop_free=True):
    a, m = load(name)
    lab, sl, big = figures(m)
    masks = []
    for k in big:
        fm = lab == k
        s = sl[k - 1]
        # small loose bits (a stray pixel or two) inside the figure's box stay; loose balls / racks go
        for j, s2 in enumerate(sl):
            if s2 is None or j + 1 in big: continue
            if s2[1].start >= s[1].start - 4 and s2[1].stop <= s[1].stop + 4 and (s2[0].stop - s2[0].start) * (s2[1].stop - s2[1].start) < 600:
                fm |= lab == j + 1
        masks.append(fm)
    sy = [np.where(fm)[0] for fm in masks]
    spr = (sy[stand_idx].max() - sy[stand_idx].min()) / height
    gy = max(sy[i].max() for i in ground_idx)
    return [frame(a, fm, spr, feet_x(fm), gy, mirror, fixnum, i <= 4) for i, fm in enumerate(masks)], spr

def single(name, width, lossless=False):
    a, m = load(name); ys, xs = np.where(m)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    spr = (x1 - x0) / width
    im = shrink(a[y0:y1, x0:x1], m[y0:y1, x0:x1], 4 / spr)
    return {"src": b64(im), "w": round(im.width / 4, 2), "h": round(im.height / 4, 2)}

def grid_items(name, width, merge=6):
    """separate items in a sheet, row by row; each scaled so its width is `width` logical px"""
    a, m = load(name)
    lab, n = nd.label(nd.binary_dilation(m, iterations=merge))
    sl = [s for s in nd.find_objects(lab) if (s[0].stop - s[0].start) > 20]
    rows = sorted(sl, key=lambda s: s[0].start)
    out_rows = []
    for s in rows:
        if out_rows and abs(out_rows[-1][0][0].start - s[0].start) < 60: out_rows[-1].append(s)
        else: out_rows.append([s])
    res = []
    for r in out_rows:
        for s in sorted(r, key=lambda s: s[1].start):
            sa, sm = a[s], m[s]; ys, xs = np.where(sm)
            x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
            spr = (x1 - x0) / width
            im = shrink(sa[y0:y1, x0:x1], sm[y0:y1, x0:x1], 4 / spr)
            res.append({"src": b64(im), "w": round(im.width / 4, 2), "h": round(im.height / 4, 2)})
    return res

def arena_no_hoop():
    """the arena with its painted rim and net taken out (the game draws its own hoop, so it can animate)"""
    import cv2
    a = np.asarray(Image.open(H / "basketball_arena.png").convert("RGB")).copy()
    X0, Y0 = 560, 180                       # crop origin of the hoop area (coords below are from here)
    c = a[Y0:Y0 + 160, X0:X0 + 160]
    for y in range(49, 62): c[y, 37:106] = c[48, 37:106]          # backboard's inner square runs on down
    c[56:62, 38:105] = c[16:22, 38:105]                            # its bottom edge (same as the top edge)
    for x in range(36, 108): c[62:82, x] = c[62:82, 24]           # the board's bottom edge and the shadow under it
    m = np.zeros(a.shape[:2], np.uint8); m[Y0 + 82:Y0 + 124, X0 + 36:X0 + 108] = 255   # the net hung over the wall below
    a = cv2.inpaint(np.ascontiguousarray(a), m, 6, cv2.INPAINT_TELEA)
    return Image.fromarray(a)

def main():
    out = {}
    for who in ("mike", "obama"):
        d = {}
        for view in ("behind", "threequarter", "side"):
            d[view], _ = sheet(f"{who}_shot_{view}.png", STAND_H, 1, (1, 2))
            if view != "behind":
                d[view + "_l"], _ = sheet(f"{who}_shot_{view}.png", STAND_H, 1, (1, 2), mirror=True, fixnum=(who == "mike" and view == "threequarter"))   # (side view: only a sliver of the number shows)
        d["react"], _ = sheet(f"{who}_reactions.png", REACT_H, 3, (0, 1, 2, 3))
        walk, _ = sheet(f"{who}_walk.png", STAND_H, 0, range(8))
        d["idle"] = walk[0]; d["walk"] = walk[5:8]
        d["idle_big"] = sheet(f"{who}_walk.png", REACT_H, 0, range(8))[0][0]
        out[who] = d
    balls = grid_items("basketballs_spin.png", 8)
    out["ball"], out["money"] = balls[:4], balls[4:8]
    out["net"] = grid_items("hoop_net.png", 14, merge=3)
    out["rack"] = single("basketball_rack.png", 26)
    ar = arena_no_hoop().resize((1024, 1024), Image.LANCZOS)
    out["arena"] = b64(ar, 86)
    js = "// 3PT Showdown art (tools/pack_hoops.py)\nconst HOOPS_SRC = " + json.dumps(out, separators=(",", ":")) + ";\n"
    (root / "src" / "hoops_sprites.js").write_text(js)
    print(f"wrote src/hoops_sprites.js ({len(js) / 1024:.0f} KB)")

if __name__ == "__main__":
    main()
