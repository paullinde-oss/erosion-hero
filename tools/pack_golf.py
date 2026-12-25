#!/usr/bin/env python3
"""BMP Open (golf) art -> src/golf_sprites.js (GOLF_SRC).

Input: art/hq/golf/*.png (sheets on flat #FF00FF from Grok) and art/hq/golf/tex/tex_*.png (seamless 1024 textures).
Each sheet is split into its objects (connected shapes; nearby bits such as a ball or a club head are merged
into the nearest figure until the sheet has the expected number of frames), keyed, cropped and stored as webp.

Frame metadata (logical px, the game draws at 256x240): w, h = drawn size; ox, oy = top-left of the crop
relative to the sheet's anchor point (feet: bottom centre of the figure), so frames line up when animated.
"""
import io, base64, json, pathlib
import numpy as np
from PIL import Image
from scipy import ndimage

root = pathlib.Path(__file__).resolve().parent.parent
G = root / "art" / "hq" / "golf"

def b64(im, q=88, lossless=False):
    b = io.BytesIO()
    if lossless: im.save(b, "WEBP", lossless=True, method=6)
    else: im.save(b, "WEBP", quality=q, alpha_quality=100, method=6)
    return "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()

def keyed(path):
    a = np.asarray(Image.open(path).convert("RGB")).astype(int)
    d = np.abs(a[..., 0] - 255) + a[..., 1] + np.abs(a[..., 2] - 255)
    m = d > 90
    # despill: pinkish fringe pixels touching the background
    for _ in range(2):
        edge = m & ~ndimage.binary_erosion(m)
        r, g, b = a[..., 0], a[..., 1], a[..., 2]
        pink = (r - g > 28) & (b - g > 28) & (np.abs(r - b) < 70)
        m &= ~(edge & pink)
    return a.astype(np.uint8), m

def objects(m, n, force=(), slots=False):
    """n objects as (box, mask): connected shapes, then merge the closest pair until n remain.
    force: (x0, x1, side) = a loose bit whose centre is in x0..x1 joins the nearest shape on that side
    (Grok sometimes floats a club away from the golfer holding it)."""
    lab, k = ndimage.label(ndimage.binary_dilation(m, iterations=2))
    sl = ndimage.find_objects(lab)
    area = ndimage.sum(m, lab, range(1, k + 1))
    grp = [{"box": [s[0].start, s[1].start, s[0].stop, s[1].stop], "ids": [i + 1]} for i, s in enumerate(sl) if area[i] > 12]
    def join(a, b):
        a["box"] = [min(a["box"][0], b["box"][0]), min(a["box"][1], b["box"][1]), max(a["box"][2], b["box"][2]), max(a["box"][3], b["box"][3])]
        a["ids"] += b["ids"]
    cx = lambda g: (g["box"][1] + g["box"][3]) / 2
    for x0, x1, side in force:
        for g in [g for g in grp if x0 <= cx(g) <= x1]:
            cand = [h for h in grp if h is not g and ((cx(h) > cx(g)) if side == "right" else (cx(h) < cx(g)))]
            h = min(cand, key=lambda h: abs(cx(h) - cx(g))); join(h, g); grp.remove(g)
    def gap(a, b):
        a, b = a["box"], b["box"]
        dy = max(0, max(a[0], b[0]) - min(a[2], b[2])); dx = max(0, max(a[1], b[1]) - min(a[3], b[3]))
        return (dx * dx + dy * dy) ** 0.5
    if slots:                               # evenly spaced frames: everything in a frame's slot belongs to it
        W = m.shape[1] / n; by = {}
        for g in grp: by.setdefault(min(n - 1, int(cx(g) // W)), []).append(g)
        grp = []
        for k in sorted(by):
            g0 = by[k][0]
            for g in by[k][1:]: join(g0, g)
            grp.append(g0)
    while len(grp) > n:
        best = None
        for i in range(len(grp)):
            for j in range(i + 1, len(grp)):
                g = gap(grp[i], grp[j])
                if best is None or g < best[0]: best = (g, i, j)
        _, i, j = best; join(grp[i], grp[j]); del grp[j]
    if len(grp) != n: raise SystemExit(f"expected {n} objects, found {len(grp)}")
    return [(g["box"], m & np.isin(lab, g["ids"])) for g in grp]

def crop(a, m, box, scale):
    y0, x0, y1, x1 = box
    sub = a[y0:y1, x0:x1].astype(float); mm = m[y0:y1, x0:x1]
    p = np.dstack([sub * mm[..., None], mm * 255.0]).astype(np.uint8)
    w2, h2 = max(1, round((x1 - x0) * scale)), max(1, round((y1 - y0) * scale))
    q = np.asarray(Image.fromarray(p, "RGBA").resize((w2, h2), Image.BOX if scale < 1 else Image.NEAREST)).astype(float)
    A = q[..., 3]; rgb = np.clip(q[..., :3] * 255 / np.maximum(A[..., None], 1), 0, 255)
    return Image.fromarray(np.dstack([rgb, np.where(A > 110, 255, 0)]).astype(np.uint8), "RGBA")

BALL = []   # widths (logical px) of the balls taken out of the swing art

def logo(a, m, box):
    """white marks on the back of a red shirt (Tiger's back logo): white pixels with red around them, upper body"""
    y0, x0, y1, x1 = box; sub = a[y0:y1, x0:x1].astype(int); r, g, b = sub[..., 0], sub[..., 1], sub[..., 2]
    red = (r > 150) & (g < 90) & (b < 90); wh = (sub.min(2) > 150)
    near = ndimage.binary_dilation(red, iterations=6)
    band = np.zeros_like(wh); h = y1 - y0; band[int(h * 0.3):int(h * 0.52)] = True
    hit = wh & near & band & m[y0:y1, x0:x1]
    lab, n = ndimage.label(ndimage.binary_dilation(hit, iterations=2))
    out = np.zeros(m.shape, bool)
    for i, sl in enumerate(ndimage.find_objects(lab)):
        reg = lab[sl] == i + 1
        e = (slice(max(0, sl[0].start - 4), sl[0].stop + 4), slice(max(0, sl[1].start - 4), sl[1].stop + 4))
        ring = ~(lab[e] == i + 1)
        if reg.sum() < 2500 and (red[e] & ring).sum() > ring.sum() * 0.6:   # surrounded by shirt
            out[y0:y1, x0:x1][sl] |= reg
    return out

CLUB_DOWN = (0, 4)   # swing frames with the club head on the ground (address, impact)
STEP_BACK = 18     # source px: the golfer stands this much farther from the ball than the art draws him
def lengthen_club(a, m, box, d):
    """the club on the ground (address, impact): shear its shaft so the head lands d px farther out, same height.
    Returns new (a, m, box)."""
    y0, x0, y1, x1 = box; H, W = m.shape
    sub = a[y0:y1, x0:x1].astype(int); mm = m[y0:y1, x0:x1]
    mx, mn = sub.max(2), sub.min(2)
    silver = mm & (mn > 110) & (mx - mn < 45); silver[:int(mm.shape[0] * 0.45)] = False
    lab, n = ndimage.label(ndimage.binary_dilation(silver, iterations=1))
    if not n: return a, m, box
    # the club: the silver blob reaching lowest-rightmost (the head on the ground)
    best = max(range(1, n + 1), key=lambda i: (np.nonzero(lab == i)[1].max() + np.nonzero(lab == i)[0].max()))
    club = (lab == best) & mm
    club |= ndimage.binary_dilation(club, iterations=2) & mm & (mx < 130) & (mx - mn < 40)   # its dark outline
    ys, xs = np.nonzero(club); yh, yb = ys.min(), ys.max()
    x1n = min(W, x1 + d + 2); a2 = a.copy(); m2 = m.copy()
    m2[y0:y1, x0:x1][club] = False
    for y, x in zip(ys, xs):
        nx = x0 + x + int(round(d * (y - yh) / max(1, yb - yh)))
        if nx < W: a2[y0 + y, nx] = a[y0 + y, x0 + x]; m2[y0 + y, nx] = True
    # fill one-pixel gaps the shear opened along the shaft
    gap = ~m2[y0:y1, x0:x1n] & ndimage.binary_closing(m2[y0:y1, x0:x1n], structure=np.ones((1, 3)))
    gy, gx = np.nonzero(gap); gap[:yh] = False
    for y, x in zip(*np.nonzero(gap)):
        a2[y0 + y, x0 + x] = a2[y0 + y, x0 + x - 1]; m2[y0 + y, x0 + x] = True
    # bits of the old outline left floating where the shaft was
    fl, fn = ndimage.label(m2[y0:y1, x0:x1n])
    if fn > 1:
        sz = ndimage.sum(m2[y0:y1, x0:x1n], fl, range(1, fn + 1))
        for i in np.nonzero(sz < 60)[0]: m2[y0:y1, x0:x1n][fl == i + 1] = False
    return a2, m2, (y0, x0, y1, x1n)

HEAD_TILT = {"golf_happy_swing_side": (0.23, 18, (0, 1, 3, 4))}   # sheet: (neck row as fraction of height, degrees, frames)
def tilt_head(a, m, box, frac, deg):
    """turn the head (rows above the neck) chin-down about the neck, so he looks down at the ball"""
    y0, x0, y1, x1 = box; ny = y0 + int((y1 - y0) * frac)
    hm = m[y0:ny, x0:x1].copy()
    hl, hn = ndimage.label(hm)
    if hn > 1: hm = hl == 1 + int(np.argmax(ndimage.sum(hm, hl, range(1, hn + 1))))   # the head only, not a club up there
    xs = np.nonzero(hm[-1])[0]
    if not len(xs): return a, m
    px, py = (xs.min() + xs.max()) / 2, ny - y0            # pivot: middle of the neck, in head-crop coords
    pad = 12; H, W = ny - y0 + pad, x1 - x0
    rgba = np.zeros((H, W, 4), np.uint8); rgba[:ny - y0, :, :3] = a[y0:ny, x0:x1]; rgba[:ny - y0, :, 3] = hm * 255
    r = np.asarray(Image.fromarray(rgba, "RGBA").rotate(-deg, resample=Image.NEAREST, center=(px, py)))
    a2, m2 = a.copy(), m.copy()
    m2[y0:ny, x0:x1][hm] = False                           # the head comes back rotated
    on = r[..., 3] > 0; ys, xs2 = np.nonzero(on)
    keep = (y0 + ys < y1)
    yy, xx = y0 + ys[keep], x0 + xs2[keep]
    below = yy >= ny; fresh = ~below | ~m[yy, xx]           # under the neck line: don't paint over the body
    a2[yy[fresh], xx[fresh]] = r[ys[keep][fresh], xs2[keep][fresh], :3]; m2[yy[fresh], xx[fresh]] = True
    # gaps the turn opened around the neck: fill from the nearest painted pixel
    r0, r1 = max(y0, ny - 26), min(y1, ny + 8); reg = m2[r0:r1, x0:x1]
    gaps = (nd_fill := ndimage.binary_fill_holes(ndimage.binary_closing(reg, iterations=3))) & ~reg
    if gaps.any():
        _, (iy, ix) = ndimage.distance_transform_edt(~reg, return_indices=True)
        gy, gx = np.nonzero(gaps)
        a2[r0 + gy, x0 + gx] = a2[r0 + iy[gy, gx], x0 + ix[gy, gx]]; m2[r0 + gy, x0 + gx] = True
    return a2, m2

def sheet(name, n, logical_h, rows=1, anchor="feet", store=4, force=(), slots=False, nologo=False, ball_dx=None):
    """frames of one sheet. logical_h: drawn height of the tallest frame (the reference size for the sheet)."""
    a, m = keyed(G / f"{name}.png")
    objs = objects(m, n, force, slots)
    if rows == 1: objs.sort(key=lambda o: (o[0][1] + o[0][3]) / 2)
    else:
        objs.sort(key=lambda o: (o[0][0] + o[0][2]) / 2)
        per = n // rows; objs = sum([sorted(objs[r * per:(r + 1) * per], key=lambda o: o[0][1]) for r in range(rows)], [])
    boxes = [o[0] for o in objs]
    ref = max(b[2] - b[0] for b in boxes)
    k = logical_h / ref                     # source px -> logical px
    s = min(1.0, k * store)                 # source px -> stored px (never upscale)
    base = max(b[2] for b in boxes) if rows == 1 else None
    out = []; last_off = 0; hand = None
    for b, om in objs:
        y0, x0, y1, x1 = b; mm = om[y0:y1, x0:x1]
        if anchor == "ball":                # the golf ball at his feet (frames after impact: same offset from the feet)
            low = mm[int(mm.shape[0] * 0.9):]; xs = np.nonzero(low.any(0))[0]; fx = x0 + (xs.min() + xs.max()) / 2
            wh = mm & (a[y0:y1, x0:x1].astype(int).min(2) > 200); wh[:int(mm.shape[0] * 0.8)] = False
            blab, _ = ndimage.label(wh); balls = []
            for i, sl in enumerate(ndimage.find_objects(blab)):
                h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
                if (blab[sl] == i + 1).sum() > 100 and 0.6 < w / h < 1.6: balls.append(x0 + (sl[1].start + sl[1].stop) / 2)
            if balls: last_off = max(balls) - fx
            ax = fx + (last_off if ball_dx is None else ball_dx); ay = base
            # a white glove at hip height (Tiger's frames that have no club: the game draws one from here)
            sub = a[y0:y1, x0:x1].astype(int); gl = mm & (sub.min(2) > 205); gl[:int(mm.shape[0] * 0.5)] = False; gl[int(mm.shape[0] * 0.8):] = False
            glab, gn = ndimage.label(gl); hand = None
            if gn:
                gs = ndimage.sum(gl, glab, range(1, gn + 1)); gi = int(np.argmax(gs)) + 1
                if gs[gi - 1] > 60: gy_, gx_ = np.nonzero(glab == gi); hand = (x0 + gx_.mean() - ax, y0 + gy_.max() - ay)
            # take the ball and tee out of the art: the game draws them (ball on a tee only for the tee shot)
            lab2, n2 = ndimage.label(mm)
            if n2 > 1:
                big = 1 + int(np.argmax(ndimage.sum(mm, lab2, range(1, n2 + 1))))
                for i, sl in enumerate(ndimage.find_objects(lab2)):
                    if i + 1 == big: continue
                    cxl = x0 + (sl[1].start + sl[1].stop) / 2
                    if sl[0].start > mm.shape[0] * 0.75 and abs(cxl - (fx + last_off)) < 40:   # where the art had its ball
                        if (lab2[sl] == i + 1).sum() > 100 and sl[0].stop < mm.shape[0] * 0.97:
                            BALL.append((sl[1].stop - sl[1].start) * k)
                        om = om.copy(); om[y0:y1, x0:x1][lab2 == i + 1] = False
            if nologo:
                L = logo(a, om, b)
                if L.any():
                    import cv2
                    a = a.copy(); y0b, x0b, y1b, x1b = b
                    sub = np.ascontiguousarray(a[y0b:y1b, x0b:x1b, ::-1]); mk = ndimage.binary_dilation(L[y0b:y1b, x0b:x1b], iterations=2).astype(np.uint8) * 255
                    a[y0b:y1b, x0b:x1b] = cv2.inpaint(sub, mk, 7, cv2.INPAINT_TELEA)[..., ::-1]
        elif anchor == "club":              # 8-frame swing, no ball in the art: the ball sits at the club head in the address frame
            low = mm[int(mm.shape[0] * 0.9):]; xs = np.nonzero(low.any(0))[0]; fx = x0 + (xs.min() + xs.max()) / 2
            if not out:                    # first frame (address): find the silver club head near the ground
                sub = a[y0:y1, x0:x1].astype(int); mx, mn = sub.max(2), sub.min(2)
                head = mm & (mn > 120) & (mx - mn < 40); head[:int(mm.shape[0] * 0.8)] = False
                # the club head is the biggest silver blob low down that isn't part of a shoe (shoes sit on the base line)
                hl, hn = ndimage.label(ndimage.binary_dilation(head, iterations=2)); best = None
                for i, sl in enumerate(ndimage.find_objects(hl)):
                    blob = (hl[sl] == i + 1) & head[sl]; n = blob.sum()
                    dark = (sub[sl].max(2) < 60)[ndimage.binary_dilation(hl[sl] == i + 1, iterations=3)].mean()   # shoes: white soles inside black
                    if n > 40 and dark < 0.25 and (best is None or n > best[0]): best = (n, x0 + (sl[1].start + sl[1].stop) / 2)
                last_off = best[1] - fx if best else 0
            ax = fx + last_off + STEP_BACK; ay = base
            if name in HEAD_TILT and len(out) in HEAD_TILT[name][2]:
                a, om = tilt_head(a, om, b, *HEAD_TILT[name][:2])
            if len(out) in CLUB_DOWN:
                a, om, b = lengthen_club(a, om, b, STEP_BACK); y0, x0, y1, x1 = b
        elif anchor == "feet":                # bottom-centre of the figure's lowest rows (the feet)
            low = mm[int(mm.shape[0] * 0.9):]; xs = np.nonzero(low.any(0))[0]
            ax = x0 + (xs.min() + xs.max()) / 2 if len(xs) else (x0 + x1) / 2
            ay = base if base is not None else y1
        else: ax, ay = (x0 + x1) / 2, y1
        im = crop(a, om, b, s)
        fr = {"src": b64(im), "w": round((x1 - x0) * k, 2), "h": round((y1 - y0) * k, 2),
              "ox": round((x0 - ax) * k, 2), "oy": round((y0 - ay) * k, 2)}
        if anchor == "ball" and hand: fr["hand"] = [round(hand[0] * k, 2), round(hand[1] * k, 2)]
        out.append(fr)
    print(f"{name}: {n} frames, ref {ref}px -> {logical_h} logical, stored x{s:.2f}")
    return out

def picture(name, size, q=86, magenta=False):
    im = Image.open(G / f"{name}.png").convert("RGB")
    if magenta:
        a, m = keyed(G / f"{name}.png"); ys, xs = np.nonzero(m)
        im = crop(a, m, (ys.min(), xs.min(), ys.max() + 1, xs.max() + 1), 1.0)
    im = im.resize(size, Image.LANCZOS if not magenta else Image.BOX)
    return b64(im, q)

def texture(name, size=128):
    im = Image.open(G / "tex" / f"{name}.png").convert("RGB").resize((size, size), Image.BOX)
    return b64(im, 90)

out = {
    # golfers (side-on over the ball for full shots; side view for putts; facing the camera for reactions)
    "tiger": {"swing": sheet("golf_tiger_swing_side", 8, 107, anchor="club"), "putt": sheet("golf_tiger_putt", 4, 60),
              "react": sheet("golf_tiger_react", 6, 60)},
    "happy": {"swing": sheet("golf_happy_swing_side", 8, 107, anchor="club"),
              "side": sheet("golf_happy_drive_side", 6, 60), "putt": sheet("golf_happy_putt", 4, 60),
              "react": sheet("golf_happy_react", 6, 60)},
    "clubs": sheet("golf_clubs", 12, 22, rows=2, anchor="box"),
    "trees": sheet("golf_trees", 6, 64, anchor="box"),
    "flag": sheet("golf_flag", 3, 48, anchor="box"),
    "props": sheet("golf_props", 9, 20, anchor="box"),
    "gallery": sheet("golf_gallery", 2, 26, anchor="box"),
    "sock": sheet("golf_windsock", 3, 22, anchor="box"),
    "ballroll": sheet("golf_ball_closeup", 4, 16, anchor="box"),
    "spin": picture("golf_ball_spin", (96, 96), magenta=True),
    "sky": picture("golf_sky", (1024, 288), 84),
    "title": picture("golf_title", (512, 512), 84),
    "cup": picture("golf_cup_closeup", (512, 512), 84),
    "card": picture("golf_scorecard_bg", (256, 256), 84),
    "tex": {k: texture("tex_" + k) for k in ["tee", "fairway", "fringe", "green", "rough", "deeprough", "sand", "oob",
                                               "water_1", "water_2", "water_3"]},
}
for who in ("tiger", "happy"):   # optional: standing over the ball before the swing (3 frames, ball in each)
    if (G / f"golf_{who}_address.png").exists():
        out[who]["address"] = sheet(f"golf_{who}_address", 3, 92, anchor="ball")
out["ballw"] = round(float(np.median(BALL)), 2) if BALL else 3.5
print("ball width", out["ballw"], len(BALL))
js = "// BMP Open golf art (tools/pack_golf.py)\nconst GOLF_SRC = " + json.dumps(out, separators=(",", ":")) + ";\n"
(root / "src" / "golf_sprites.js").write_text(js)
print(f"wrote src/golf_sprites.js ({len(js) / 1024:.0f} KB)")
