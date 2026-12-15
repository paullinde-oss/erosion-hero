"""Shared helpers: key a sprite off its flat magenta/green background and shrink it to 4x game resolution."""
import io, base64
import numpy as np
from PIL import Image
from scipy import ndimage as nd
def key(path, pockets=True):
    a = np.asarray(Image.open(path).convert("RGB")).astype(int)
    k = 8
    bgc = np.median(np.concatenate([a[:k, :k].reshape(-1, 3), a[:k, -k:].reshape(-1, 3), a[-k:, :k].reshape(-1, 3), a[-k:, -k:].reshape(-1, 3)]), 0)
    d = np.sqrt(((a - bgc) ** 2).sum(2))
    lab, _ = nd.label(d < 90)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(edge))
    if pockets:
        pk = (d < 60) & ~bg; pl, n = nd.label(pk)
        if n:
            sz = nd.sum(pk, pl, range(1, n + 1)); bg |= np.isin(pl, [i + 1 for i, z in enumerate(sz) if z >= 6])
    green = bgc[1] > bgc[0]
    tint = (a[..., 1] - np.maximum(a[..., 0], a[..., 2]) > 25) if green else \
           ((a[..., 0] - a[..., 1] > 40) & (a[..., 2] - a[..., 1] > 30) & (a[..., 2] > 0.55 * a[..., 0]))
    for _ in range(3): bg |= (nd.binary_dilation(bg) & ~bg) & ((d < 150) | tint)
    return Image.fromarray(np.dstack([a, np.where(bg, 0, 255)]).astype(np.uint8), "RGBA")
def pieces(im, minpx=1500):
    """separate objects left to right (components merged when they overlap in x)"""
    A = np.asarray(im)[..., 3] > 0
    lab, n = nd.label(A); boxes = []
    for i, sl in enumerate(nd.find_objects(lab)):
        if (lab[sl] == i + 1).sum() < minpx: continue
        boxes.append([sl[1].start, sl[0].start, sl[1].stop, sl[0].stop])
    boxes.sort(); out = []
    for b in boxes:
        if out and b[0] < out[-1][2] - 4: o = out[-1]; out[-1] = [min(o[0], b[0]), min(o[1], b[1]), max(o[2], b[2]), max(o[3], b[3])]
        else: out.append(b)
    return [im.crop(tuple(b)) for b in out]
def shrink(im, w, h, F=4):
    p = np.asarray(im.convert("RGBA")).astype(float); p[..., :3] *= p[..., 3:] / 255
    q = np.asarray(Image.fromarray(p.astype(np.uint8), "RGBA").resize((round(w * F), round(h * F)), Image.BOX)).astype(float)
    A = q[..., 3]; rgb = np.clip(q[..., :3] * 255 / np.maximum(A[..., None], 1), 0, 255)
    return Image.fromarray(np.dstack([rgb, np.where(A > 100, 255, 0)]).astype(np.uint8), "RGBA")
def b64(im):
    b = io.BytesIO(); im.save(b, "PNG", optimize=True); return "data:image/png;base64," + base64.b64encode(b.getvalue()).decode()
