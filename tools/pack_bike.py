"""Inspector on his bike, from the full-size original (art/hq/bike_inspector.jpg, faces right on magenta).
Vehicles face left in the game, so mirror; saved at 4x for a ~28 game-pixel-tall rider."""
import re, json, sys
from pathlib import Path
from PIL import ImageOps
sys.path.insert(0, str(Path(__file__).parent)); from keyutil import key, shrink, b64
root = Path(__file__).resolve().parent.parent
im = key(root / "art/hq/bike_inspector.jpg"); im = ImageOps.mirror(im.crop(im.getbbox()))
H = 28; W = round(H * im.width / im.height)
b4 = shrink(im, W, H)
# magenta spill left in the wheel spokes: knock those pixels out (spokes are thin, the gap reads fine)
import numpy as np
from PIL import Image
a = np.array(b4).astype(int); r, g, b = a[..., 0], a[..., 1], a[..., 2]
tint = (r - g > 35) & (b - g > 30) & (b > 0.5 * r)
a[tint, 3] = 0; print("spill px", int(tint.sum()))
b4 = Image.fromarray(a.astype(np.uint8), "RGBA"); b4.save(root / "art/vehicles/bike_inspector4.png")
print("bike", im.size, "->", W, H)
sp = root / "src/sprites_v2.js"; js = sp.read_text()
pat = r'"bikeInspector": \{"src": "data:image/png;base64,[A-Za-z0-9+/=]+", "w": [\d.]+, "h": [\d.]+\}'
js, n = re.subn(pat, lambda m: '"bikeInspector": ' + json.dumps({"src": b64(b4), "w": W, "h": H}), js); assert n == 1, n
sp.write_text(js)
