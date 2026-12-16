"""Boat heading DOWN (Lakeshore), hand-supplied on magenta: art/hq/boat_down.png -> SPRITE_SRC.boatDown at 4x.
Written between the BOATDOWN markers at the end of src/sprites_v2.js."""
import re, json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent)); from keyutil import key, shrink, b64
root = Path(__file__).resolve().parent.parent
im = key(root / "art/hq/boat_down.png"); im = im.crop(im.getbbox())
H = 30; W = round(H * im.width / im.height, 1)
d = {"src": b64(shrink(im, W, H)), "w": W, "h": H}
block = "// BOATDOWN (tools/pack_boat_down.py)\nSPRITE_SRC.boatDown = " + json.dumps(d) + ";\n// /BOATDOWN"
sp = root / "src/sprites_v2.js"; js = sp.read_text()
js = re.sub(r"\n// BOATDOWN .*?// /BOATDOWN", "", js, flags=re.S).rstrip("\n") + "\n" + block + "\n"
sp.write_text(js); print(W, H, im.size)
