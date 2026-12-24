#!/usr/bin/env python3
"""Pack the playable crew into src/hero_sprites.js.

Per character: walk frames (art/crew/<id>/walk/frame1-8.png), laying poses (art/crew/<id>/lay/frame1-4.png,
order: down, up, right, left) and a character-select portrait cut from art/canva/portrait_<id>_raw.png.
All art generated in Canva; frames cut out by tools/sprite_cut.py."""
import base64, io, json, pathlib, sys
from PIL import Image, ImageOps
root = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(root / "tools"))
CREW = [  # id, name, line shown on the select screen
    ("daryl", "DARYL", "Never met a slope he couldn't blanket."),
    ("sheryl", "SHERYL", "Reads a site plan faster than you read this."),
    ("marcus", "MARCUS", "Crew lead. Keeps everyone laughing and dry."),
    ("tanya", "TANYA", "Superintendent. Storms don't rattle her."),
    ("rosa", "ROSA", "Fastest blanket roller in three counties."),
    ("kenji", "KENJI", "Thirty storms in. Still hasn't lost a slope."),
    ("mike", "MIKE", "Six rings. Zero washouts. Flies over silt fence."),
    ("oprah", "OPRAH", "And YOU get a blanket! And YOU get a blanket!"),
    ("ralph", "RALPH", "Hates erosion more than he hates the Foot Clan."),
    ("wayne", "WAYNE", "The Great One. Never misses an open slope."),
    ("chief", "CHIEF", "Wake me when there's a slope to save."),
    ("rosie", "ROSIE", "We can do it! No slope too steep, no storm too big."),
    ("jim", "JIM", "Founder of BMP Supplies. Mad scientist. Cold Belikin in hand."),
    ("brett", "BRETT", "Excellence on every slope. The best there is at laying blankets."),
    ("serena", "SERENA", "Twenty-three titles. Zero unforced erosion."),
    ("taylor", "TAYLOR", "Shakes off the silt. Never ever getting washed out again."),
    ("tom", "TOM", "Down 28-3 to the storm? Still covers every slope."),
    ("hogan", "HOGAN", "Cup your ear, brother. Hear that? The slope says thanks."),
    ("tiger", "TIGER", "Sunday red. Fist pump. Every blanket sunk."),
    ("dolly", "DOLLY", "Big hair, bigger heart. Not one slope left bare."),
    ("donald", "DONALD", "Lays the best blankets. Tremendous blankets."),
    ("happy", "HAPPY", "Coco blanket, straw blanket, who gives a sh*t?"),
    ("elvis", "ELVIS", "Thank you. Thank you very much. Now let's blanket that slope."),
    ("obama", "OBAMA", "Yes we can. Cover every slope, that is."),
    ("chunli", "CHUN-LI", "Lightning-fast hands. A hundred blankets a minute."),
    ("michelle", "MICHELLE", "When the storm goes low, she goes high. Every slope covered."),
]
# select-grid face crop (fractions of the portrait); default is the top of the portrait
FACE_BOX = {"oprah": (0.22, 0.29, 0.78, 0.85),  # her portrait has a speech bubble up top
            "tom": (0.07, 0.0, 0.65, 0.58), "happy": (0.24, 0.0, 0.82, 0.58)}  # half-body portraits: crop in on the face
def uri(img):
    b = io.BytesIO(); img.save(b, "PNG"); return "data:image/png;base64," + base64.b64encode(b.getvalue()).decode()
def webp(img):
    b = io.BytesIO(); img.save(b, "WEBP", quality=88, method=6); return "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()
def ending_uri(cid):
    hq = root / "art" / "hq" / f"ending_{cid}.jpg"
    if not hq.exists() and not (root / "art" / "canva" / f"ending_{cid}_raw.png").exists():
        hq = root / "art" / "hq" / "ending_generic.jpg"   # no scene of their own: the Inspector's toast
    if hq.exists():
        im = Image.open(hq).convert("RGB")
        if im.width > 1024: im = im.resize((1024, round(im.height * 1024 / im.width)), Image.LANCZOS)
        b = io.BytesIO(); im.save(b, "JPEG", quality=84); return "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()
    f = next(f for f in (root / "art" / "canva" / f"ending_{cid}_raw.png", root / "art" / "canva" / "ending_generic_raw.png") if f.exists())
    return uri(Image.open(f).convert("RGB"))
# Side laying poses: where the end of the blanket roll sits, so the game can redraw it spinning and shrinking.
# Found from the right edge of the pose (the roll is the frontmost thing, sitting on the ground); a few heroes
# whose hands or a held roll fool that get a measured circle (cx, cy, r in 4x frame px, right-facing).
ROLL_OVR = {"donald": (66, 60, 8.5), "taylor": (57, 66, 8), "chief": (73.5, 55.5, 10), "wayne": (67, 64, 8)}
def roll_circle(im, cid):
    if cid in ROLL_OVR: return ROLL_OVR[cid]
    A = [[im.getpixel((x, y))[3] > 128 for x in range(im.width)] for y in range(im.height)]
    rows = [y for y in range(im.height) if any(A[y])]; bottom = rows[-1]
    prof = {y: max(x for x in range(im.width) if A[y][x]) for y in rows}
    lo = int(bottom - im.height * 0.45); seg = [y for y in rows if y >= lo]; mx = max(prof[y] for y in seg)
    cand = [y for y in seg if prof[y] >= mx - 0.5]; cy = (min(cand) + max(cand)) / 2; r = bottom + 0.5 - cy
    return (mx + 0.5 - r, cy, r)
PINK_OUTFITS = {"taylor"}
GREEN_SCREEN = {"brett", "serena"}   # drawn on a green background (pink/red outfits): key out the green instead of magenta
def key_out(img, strict=False, green=False):
    img = img.convert("RGBA"); px = img.load()
    if green:
        for y in range(img.height):
            for x in range(img.width):
                r, g, b, a = px[x, y]
                if g > 140 and g - r > 70 and g - b > 70: px[x, y] = (0, 0, 0, 0)
                elif g - max(r, b) > 35: px[x, y] = (min(255, r+10), max(r, b), b, a)   # soften green-tinted edge pixels
        return img
    for y in range(img.height):
        for x in range(img.width):
            r, g, b, a = px[x, y]
            if (r > 200 and b > 200 and g < 90) or (not strict and r - g > 70 and b - g > 70): px[x, y] = (0, 0, 0, 0)
    if strict:
        # magenta-tinted halo along the cut edge (e.g. hair): peel it off a few pixels deep from the
        # background only, so pink sequins inside the outfit are untouched
        tint = lambda c: c[3] and c[0] - c[1] > 25 and c[2] - c[1] > 15
        for _ in range(4):
            edge = [(x, y) for y in range(img.height) for x in range(img.width) if tint(px[x, y]) and
                    any(not (0 <= x+dx < img.width and 0 <= y+dy < img.height) or not px[x+dx, y+dy][3]
                        for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)))]
            for x, y in edge: px[x, y] = (0, 0, 0, 0)
    return img
out = []
for cid, name, line in CREW:
    d = root / "art" / "crew" / cid
    # full-size re-cuts (tools/cut_hq.py, 4x) win over the old 2x Canva-preview frames
    wd = d / "walk4" if (d / "walk4").exists() else d / "walk"
    ld, lk = (d / "lay4", 4) if (d / "lay4").exists() else (d / "lay", 2)
    w = [Image.open(wd / f"frame{i}.png") for i in range(1, 9)]
    lay = [Image.open(ld / f"frame{i}.png") for i in range(1, 5)]
    hqp = d / "portrait.png"   # full-size original keyed by tools/cut_portraits.py
    por = Image.open(hqp).convert("RGBA") if hqp.exists() else \
          key_out(Image.open(root / "art" / "canva" / f"portrait_{cid}_raw.png"), cid in PINK_OUTFITS, cid in GREEN_SCREEN)
    por = por.crop(por.getbbox())
    side = max(por.size); sq = Image.new("RGBA", (side, side)); sq.alpha_composite(por, ((side - por.width) // 2, side - por.height))
    fb = FACE_BOX.get(cid, (0.12, 0, 0.88, 0.76))
    if hqp.exists():   # sharp at booth-TV size; WebP keeps the file small (CSS draws webp smooth, not pixelated)
        portrait = webp(sq.resize((512, 512), Image.LANCZOS))
        face = webp(sq.crop(tuple(side * f for f in fb)).resize((160, 160), Image.LANCZOS))
    else:
        portrait = uri(sq.resize((128, 128), Image.LANCZOS))
        face = uri(sq.crop(tuple(side * f for f in fb)).resize((48, 48), Image.LANCZOS))
    rr = roll_circle(lay[2].convert("RGBA"), cid); rl = roll_circle(ImageOps.mirror(lay[3].convert("RGBA")), cid)
    rolls = {"right": [round(v / lk, 3) for v in rr], "left": [round((lay[3].width - rl[0]) / lk, 3), round(rl[1] / lk, 3), round(rl[2] / lk, 3)]}
    out.append({
        "id": cid, "name": name, "line": line,
        "portrait": portrait, "face": face,
        # "A Job Well Done" ending: this hero at the bar with the Inspector (art/canva/ending_<id>_raw.png).
        # Franchise characters (and anyone without a scene) get ending_generic: the Inspector's toast.
        # Full-size originals in art/hq/ending_<id>.jpg win over the 200px Canva previews.
        "ending": ending_uri(cid),
        "down": {"idle": uri(w[0]), "walk": [uri(w[0]), uri(w[1]), uri(w[0]), uri(w[2])]},
        "up": {"idle": uri(w[3]), "walk": [uri(w[3]), uri(w[4]), uri(w[3]), uri(ImageOps.mirror(w[4]))]},
        "side": {"idle": uri(w[5]), "walk": [uri(w[6]), uri(w[5]), uri(w[7]), uri(w[5])]},
        "lay": {k: {"src": uri(im), "w": im.width / lk, "h": im.height / lk} for k, im in zip(["down", "up", "right", "left"], lay)},
        "roll": rolls,
    })
(root / "src" / "hero_sprites.js").write_text("// Playable crew (Canva art), packed by tools/build_crew.py\nconst CREW_SRC = " + json.dumps(out) + ";\nconst HERO_SRC = CREW_SRC[0];\n")
print("crew:", ", ".join(c[1] for c in CREW))
