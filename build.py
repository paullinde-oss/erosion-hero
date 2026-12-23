#!/usr/bin/env python3
"""Inline the art, title background and pixel font into one self-contained HTML file.

Edit src/game.html (game code), then run:  python3 build.py
Output: Erosion_Hero.html (works offline; no network needed at the booth).
"""
import base64
import pathlib

root = pathlib.Path(__file__).resolve().parent
import sys; sys.path.insert(0, str(root / "tools"))
from clean_fringe import run as clean_fringe   # strip magenta fringe / keyed-out holes from new sprites (no-op when clean)
clean_fringe(["src/hero_sprites.js", "src/sprites_v2.js"])
src = (root / "src" / "game.html").read_text()
assets = (root / "src" / "assets.js").read_text()
hero = (root / "src" / "hero_sprites.js").read_text()
tiles = (root / "src" / "tiles_v2.js").read_text()
sprites = (root / "src" / "sprites_v2.js").read_text()
wrestle_art = (root / "src" / "wrestle_sprites.js").read_text()
wrestle = (root / "src" / "wrestle.js").read_text()
golf_art = (root / "src" / "golf_sprites.js").read_text()      # tools/pack_golf.py
golf_holes = (root / "src" / "golf_holes.js").read_text()      # tools/gen_golf_holes.py (hand-editable grids)
golf = (root / "src" / "golf.js").read_text()
hoops_art = (root / "src" / "hoops_sprites.js").read_text()    # tools/pack_hoops.py
hoops = (root / "src" / "hoops.js").read_text()
phone = (root / "src" / "phone.js").read_text()      # phone as a controller (screen side)
qr = (root / "src" / "qrcode.js").read_text()        # qrcode-generator 1.4.4 (MIT, Kazuhiko Arase)
# wrestle.js is inlined into the game's scope: a function with the same name as one in game.html silently
# replaces it (that once broke the PIN screen), so refuse to build if a top-level name is declared twice.
import re as _re
_g = (root / "src" / "game.html").read_text()
_dup = [n for n in set(_re.findall(r"^  (?:function|const|let) (\w+)", wrestle, _re.M))
        if _re.search(r"(?:function|const|let|var)\s+" + n + r"\b", _g)]
_dup += [n for n in set(_re.findall(r"^  (?:function|const|let) (\w+)", golf, _re.M))
        if _re.search(r"(?:function|const|let|var)\s+" + n + r"\b", _g + wrestle)]
_dup += [n for n in set(_re.findall(r"^  (?:function|const|let) (\w+)", hoops, _re.M))
        if _re.search(r"(?:function|const|let|var)\s+" + n + r"\b", _g + wrestle + golf)]
_dup += [n for n in set(_re.findall(r"^  (?:function|const|let) (\w+)", phone, _re.M))
        if _re.search(r"(?:function|const|let|var)\s+" + n + r"\b", _g + wrestle + golf + hoops)]
if _dup: raise SystemExit("wrestle.js/golf.js/hoops.js/phone.js redeclare names from game.html: " + ", ".join(sorted(_dup)))
title_bg = (root / "src" / "title_bg.txt").read_text().strip()
font = base64.b64encode((root / "src" / "pressstart2p-latin.woff2").read_bytes()).decode()
b64 = lambda name: base64.b64encode((root / "src" / name).read_bytes()).decode()   # favicon: tools/build_favicon.py

out = (src.replace("/*@@ASSETS@@*/", assets)
          .replace("/*@@HERO@@*/", hero)
          .replace("/*@@TILES@@*/", tiles)
          .replace("/*@@SPRITES@@*/", sprites)
          .replace("/*@@WRESTLE_ART@@*/", wrestle_art)
          .replace("/*@@WRESTLE@@*/", wrestle)
          .replace("/*@@GOLF_ART@@*/", golf_art)
          .replace("/*@@GOLF_HOLES@@*/", golf_holes)
          .replace("/*@@GOLF@@*/", golf)
          .replace("/*@@HOOPS_ART@@*/", hoops_art)
          .replace("/*@@HOOPS@@*/", hoops)
          .replace("/*@@QRCODE@@*/", qr)
          .replace("/*@@PHONE@@*/", phone)
          .replace("@@TITLE_BG@@", title_bg)
          .replace("@@FONT_WOFF2@@", font)
          .replace("@@FAVICON_SVG@@", b64("favicon.svg"))
          .replace("@@FAVICON_PNG@@", b64("favicon-32.png"))
          .replace("@@APPLE_ICON@@", b64("apple-touch-icon.png")))
assert "@@" not in out, "unreplaced placeholder"
(root / "Erosion_Hero.html").write_text(out)
(root / "index.html").write_text(out)          # same game, under the name web hosts serve by default
print(f"wrote Erosion_Hero.html ({len(out) / 1024:.0f} KB)")
# the phone controller page (opened from the QR code on PHONE CONTROLLER): small, separate from the game
_fb = _re.search(r"apiKey:'([^']+)', projectId:'([^']+)'", _g)
pad = ((root / "src" / "pad.html").read_text().replace("@@FONT_WOFF2@@", font)
       .replace("@@FB_KEY@@", _fb.group(1)).replace("@@FB_PROJECT@@", _fb.group(2)))
assert "@@" not in pad, "unreplaced placeholder in pad.html"
(root / "pad.html").write_text(pad)
print(f"wrote pad.html ({len(pad) / 1024:.0f} KB)")
