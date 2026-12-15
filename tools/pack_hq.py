#!/usr/bin/env python3
"""Put the full-size re-cuts of the cone, boat and Inspector (tools/cut_hq.py) into src/sprites_v2.js.
Run after tools/build_sprites.py; it replaces its own assignments in place, so it is safe to re-run."""
import base64, io, json, pathlib, re
from PIL import Image, ImageOps
root = pathlib.Path(__file__).resolve().parent.parent; art = root / "art"
def uri(img):
    b = io.BytesIO(); img.save(b, "PNG"); return "data:image/png;base64," + base64.b64encode(b.getvalue()).decode()
vals = {}
if (art / "cone4.png").exists(): vals["cone"] = uri(Image.open(art / "cone4.png"))
if (art / "boat4.png").exists(): vals["boat"] = uri(Image.open(art / "boat4.png"))
if (art / "inspector4").exists():
    f = [Image.open(art / "inspector4" / f"frame{i}.png") for i in range(1, 9)]
    vals["inspDown"] = [uri(f[0]), uri(f[1]), uri(f[0]), uri(f[2])]
    vals["inspUp"] = [uri(f[3]), uri(f[4]), uri(f[3]), uri(ImageOps.mirror(f[4]))]
    vals["inspSide"] = [uri(f[6]), uri(f[5]), uri(f[7]), uri(f[5])]
p = root / "src" / "sprites_v2.js"; js = p.read_text()
for k, v in vals.items():
    line = f"SPRITE_SRC.{k} = {json.dumps(v)};\n"; pat = re.compile(r"^SPRITE_SRC\." + k + r" = .*;\n", re.M)
    js = pat.sub(lambda m: line, js, count=1) if pat.search(js) else js + line
p.write_text(js); print("packed:", ", ".join(vals))
