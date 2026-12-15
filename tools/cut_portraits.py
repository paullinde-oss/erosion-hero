"""Key full-size character-select portraits (art/hq/portrait_<id>.jpg) to art/crew/<id>/portrait.png.
Background = pixels close to the corner colour AND connected to the image border, so pink/green
inside the outfit (behind black outlines) survives. Then a few passes peel tinted fringe pixels."""
import numpy as np, sys
from pathlib import Path
from PIL import Image
from scipy import ndimage as nd
root = Path(__file__).resolve().parent.parent
for f in sorted((root / "art" / "hq").glob("portrait_*.jpg")):
    cid = f.stem.split("_", 1)[1]
    a = np.asarray(Image.open(f).convert("RGB")).astype(int)
    h, w, _ = a.shape
    k = max(4, w // 60)
    corners = np.concatenate([a[:k, :k].reshape(-1, 3), a[:k, -k:].reshape(-1, 3)])
    bgc = np.median(corners, 0)
    d = np.sqrt(((a - bgc) ** 2).sum(2))
    near = d < 90
    lab, _ = nd.label(near)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(edge))
    # enclosed pockets (gaps between curls, under an arm) that are pure key colour
    pocket = (d < 70) & ~bg
    plab, n = nd.label(pocket)
    if n:
        sizes = nd.sum(pocket, plab, range(1, n + 1))
        bg |= np.isin(plab, [i + 1 for i, z in enumerate(sizes) if z >= 6])
    # fringe: pixels next to background still tinted toward the bg colour
    green = bgc[1] > bgc[0]
    tint = (a[..., 1] - np.maximum(a[..., 0], a[..., 2]) > 25) if green else \
           ((a[..., 0] - a[..., 1] > 40) & (a[..., 2] - a[..., 1] > 30) & (a[..., 2] > 0.55 * a[..., 0]))
    for _ in range(4):
        ring = nd.binary_dilation(bg) & ~bg
        bg |= ring & ((d < 150) | tint)
    bg = nd.binary_opening(bg, iterations=1) | (bg & ~nd.binary_dilation(~bg, iterations=2))
    if green:   # despill what is left along the edge
        near_edge = nd.binary_dilation(bg, iterations=3) & ~bg
        g = a[..., 1]; cap = np.maximum(a[..., 0], a[..., 2])
        a[..., 1] = np.where(near_edge & (g > cap), cap, g)
    alpha = np.where(bg, 0, 255).astype(np.uint8)
    im = Image.fromarray(np.dstack([a.astype(np.uint8), alpha]), "RGBA")
    im.save(root / "art" / "crew" / cid / "portrait.png")
    print(cid, "bg", bgc.astype(int), f"{bg.mean():.0%}")
