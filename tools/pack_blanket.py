"""Blanket tile + 16' roll from the full-size originals in art/hq.
blanket_tile.png: jute squares with a thread grid, period 64 px. Per the user's mockup (art/hq/blanket_mockup.webp)
the grid is tiny, about one game pixel per square, so it reads as fine texture: the 1024 tile is laid 2x2 and
shrunk to 128 px (32 game px at 4x, drawn at scale 0.25), 32 thread squares across.
roll16.png: keyed off magenta, cropped, saved at 4x for a 40 x 8 game-pixel roll."""
import io, base64, re, json
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd
root = Path(__file__).resolve().parent.parent
def b64(im):
    b = io.BytesIO(); im.save(b, "PNG", optimize=True); return "data:image/png;base64," + base64.b64encode(b.getvalue()).decode()
src = Image.open(root / "art/hq/blanket_tile.png").convert("RGB")
big = Image.new("RGB", (src.width * 2, src.height * 2))
for i in range(2):
    for j in range(2): big.paste(src, (i * src.width, j * src.height))
t = big.resize((128, 128), Image.BOX)
# lighter, beige jute (the real blanket reads tan against dark soil): re-centre the colour, keep the texture contrast
arr = np.asarray(t).astype(float); mean = arr.reshape(-1, 3).mean(0)
arr = np.array([182, 148, 110]) + (arr - mean) * 1.1
t = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")
t.save(root / "art/blanket4.png")
# roll
a = np.asarray(Image.open(root / "art/hq/roll16.png").convert("RGB")).astype(int)
bgc = np.median(np.concatenate([a[:8, :8].reshape(-1, 3), a[-8:, -8:].reshape(-1, 3)]), 0)
d = np.sqrt(((a - bgc) ** 2).sum(2)); lab, _ = nd.label(d < 90)
edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
bg = np.isin(lab, list(edge))
tint = (a[..., 0] - a[..., 1] > 40) & (a[..., 2] - a[..., 1] > 30) & (a[..., 2] > 0.55 * a[..., 0])
for _ in range(3): bg |= (nd.binary_dilation(bg) & ~bg) & ((d < 150) | tint)
rgba = np.dstack([a, np.where(bg, 0, 255)]).astype(np.uint8)
im = Image.fromarray(rgba, "RGBA"); im = im.crop(im.getbbox())
W, H = 40, 8
p = np.asarray(im).astype(float); p[..., :3] *= p[..., 3:] / 255
q = np.asarray(Image.fromarray(p.astype(np.uint8), "RGBA").resize((W * 4, H * 4), Image.BOX)).astype(float)
A = q[..., 3]; rgb = np.clip(q[..., :3] * 255 / np.maximum(A[..., None], 1), 0, 255)
roll = Image.fromarray(np.dstack([rgb, np.where(A > 100, 255, 0)]).astype(np.uint8), "RGBA")
roll.save(root / "art/roll16_4.png")
print("roll src", im.size, "->", roll.size)
# write into the packed sources
tp = root / "src/tiles_v2.js"; s = tp.read_text()
s, n = re.subn(r'"blanket": "data:image/png;base64,[A-Za-z0-9+/=]+"', '"blanket": "' + b64(t) + '"', s); assert n == 1
tp.write_text(s)
sp = root / "src/sprites_v2.js"; s = sp.read_text()
s, n = re.subn(r'^SPRITE_SRC\.roll16 = .*$', 'SPRITE_SRC.roll16 = ' + json.dumps(b64(roll)) + ';', s, flags=re.M); assert n == 1
sp.write_text(s)
