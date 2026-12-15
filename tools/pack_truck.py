"""BMP semi from the full-size originals: side view for Main Street (drives left), top-down for Uphill Street (cab up)."""
import re, json, sys
from pathlib import Path
from PIL import Image, ImageOps
sys.path.insert(0, str(Path(__file__).parent)); from keyutil import key, shrink, b64
root = Path(__file__).resolve().parent.parent
side = key(root / "art/hq/bmp_truck_side.png"); side = ImageOps.mirror(side.crop(side.getbbox()))
top = key(root / "art/hq/bmp_truck_top.png"); top = top.crop(top.getbbox()).rotate(90, expand=True)
SW = 160; SH = round(SW * side.height / side.width)
TW = 26;  TH = round(TW * top.height / top.width)
s4 = shrink(side, SW, SH); t4 = shrink(top, TW, TH)
# BMP door logo on the sleeper panel (drawn on the 4x sprite so it stays crisp): stacked stripes over "BMP"
import numpy as np
A = np.array(s4); kx = s4.width / side.width; ky = s4.height / side.height
bx0, by0 = 1263 - 1088, 325 - 222       # sleeper panel in the original (truck faces right), mirrored
px0, py0, px1, py1 = round(bx0 * kx), round(by0 * ky), round((1263 - 1000) * kx), round((425 - 222) * ky)
reg = A[py0:py1, px0:px1, :3].reshape(-1, 3); navy = np.median(reg[(reg[:, 2] > reg[:, 0] + 30)], 0).astype(np.uint8)
A[py0 + 2:py1 - 2, px0 + 2:px1 - 2, :3] = navy
FONT = {"B": ["110", "101", "110", "101", "110"], "M": ["10001", "11011", "10101", "10001", "10001"], "P": ["110", "101", "110", "100", "100"]}
W = (px1 - px0); cx = px0 + W // 2; P = 2; white = np.array([236, 240, 248], np.uint8)
text = ["B", "M", "P"]; tw = sum(len(FONT[c][0]) for c in text) * P + 2 * P
lw = tw - 2; ly = py0 + (py1 - py0 - (5 * 4 - 2 + 6 + 5 * P)) // 2
for i in range(5): A[ly + i * 4: ly + i * 4 + 2, cx - lw // 2: cx - lw // 2 + lw, :3] = white
x = cx - tw // 2; ty = ly + 5 * 4 - 2 + 6
for c in text:
    for r, row in enumerate(FONT[c]):
        for k, ch in enumerate(row):
            if ch == "1": A[ty + r * P: ty + r * P + P, x + k * P: x + k * P + P, :3] = white
    x += (len(FONT[c][0]) + 1) * P
s4 = Image.fromarray(A, "RGBA")
s4.save(root / "art/vehicles/semi_bmp4.png"); t4.save(root / "art/uphill/truck_bmp4.png")
print("side", side.size, "->", SW, SH, " top", top.size, "->", TW, TH)
sp = root / "src/sprites_v2.js"; js = sp.read_text()
def setkey(name, img, w, h):
    global js
    pat = r'"' + name + r'": \{"src": "data:image/png;base64,[A-Za-z0-9+/=]+", "w": [\d.]+, "h": [\d.]+\}'
    js, n = re.subn(pat, lambda m: '"' + name + '": ' + json.dumps({"src": b64(img), "w": w, "h": h}), js); assert n == 1, (name, n)
setkey("bmpTruck", s4, SW, SH); setkey("truck", t4, TW, TH)
sp.write_text(js)
