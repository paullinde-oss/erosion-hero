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
s4.save(root / "art/vehicles/semi_bmp4.png"); t4.save(root / "art/uphill/truck_bmp4.png")
print("side", side.size, "->", SW, SH, " top", top.size, "->", TW, TH)
sp = root / "src/sprites_v2.js"; js = sp.read_text()
def setkey(name, img, w, h):
    global js
    pat = r'"' + name + r'": \{"src": "data:image/png;base64,[A-Za-z0-9+/=]+", "w": [\d.]+, "h": [\d.]+\}'
    js, n = re.subn(pat, lambda m: '"' + name + '": ' + json.dumps({"src": b64(img), "w": w, "h": h}), js); assert n == 1, (name, n)
setkey("bmpTruck", s4, SW, SH); setkey("truck", t4, TW, TH)
sp.write_text(js)
