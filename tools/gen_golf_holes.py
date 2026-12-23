#!/usr/bin/env python3
"""Draws the 18 BMP Open holes from simple shape specs into text grids -> src/golf_holes.js.

The grids in src/golf_holes.js are what the game reads, and can be edited by hand (one character = 5 x 5 yards):
  O out of bounds   T tee box   F fairway   f fringe   r light rough   R deep rough
  S sand bunker     W water     G green     H the hole (on the green)   t tree   b bush
Re-running this script overwrites hand edits, so either edit the specs below and re-run, or edit the grids only.
"""
import json, math, pathlib, random

root = pathlib.Path(__file__).resolve().parent.parent
COLS, CELL, BACK, FRONT = 48, 5, 6, 8      # 240 yards wide; rows behind the tee / past the green

# x = yards left(-)/right(+) of the tee, y = yards up the hole from the tee. path ends at the pin.
H = [
 dict(par=4, name="OPENING DRIVE", path=[(0,0),(0,380)], fw=34, green=(15,13), bunkers=[(26,250,8,10),(-16,372,7,5),(18,385,6,5)], ob="L"),
 dict(par=5, name="THE BEND", path=[(0,0),(0,270),(-40,400),(-58,515)], fw=32, green=(16,13), bunkers=[(18,280,8,9),(-38,470,6,6)], water=[(-82,500,12,26)], ob="R"),
 dict(par=3, name="POND CARRY", path=[(0,0),(4,165)], fw=0, green=(14,12), water=[(2,95,30,26)], bunkers=[(-18,170,6,7),(20,162,5,7)]),
 dict(par=4, name="DOGLEG RIGHT", path=[(0,0),(0,240),(55,330),(66,410)], fw=30, green=(15,12), clumps=[(34,250,16)], bunkers=[(-22,255,9,9),(50,422,7,5)]),
 dict(par=4, name="SHORT STUFF", path=[(0,0),(0,350)], fw=30, green=(13,11), bunkers=[(-16,205,9,7),(16,215,9,7),(0,325,12,4),(-17,352,5,7),(17,348,5,7)], ob="LR"),
 dict(par=3, name="SAND TRAP", path=[(0,0),(-6,190)], fw=0, green=(15,13), bunkers=[(-25,190,7,10),(14,195,7,10),(-6,170,14,4),(-6,210,10,4)]),
 dict(par=5, name="THE CREEK", path=[(0,0),(0,540)], fw=34, green=(16,13), creek=(305,7), bunkers=[(-22,240,9,10),(18,450,8,8),(-15,540,6,6)], ob="L"),
 dict(par=4, name="LONG HAUL", path=[(0,0),(10,250),(14,430)], fw=34, green=(16,13), bunkers=[(-18,280,8,10),(30,420,7,7)], ob="L"),
 dict(par=4, name="LAKESIDE", path=[(0,0),(-5,220),(-15,400)], fw=34, green=(15,13), water=[(38,200,18,90),(18,385,8,18)], bunkers=[(-38,250,8,10),(-32,400,6,6)], gallery=True),
 dict(par=4, name="BACK NINE", path=[(0,0),(0,230),(-48,310),(-60,390)], fw=32, green=(15,12), clumps=[(-34,240,18)], bunkers=[(18,235,9,9),(-42,395,6,6),(-78,385,6,6)]),
 dict(par=3, name="THE BEACH", path=[(0,0),(0,145)], fw=0, green=(13,11), bunkers=[(0,128,20,6),(-18,148,6,12),(18,148,6,12),(0,164,18,5)], palms=True),
 dict(par=5, name="DOGLEG LAKE", path=[(0,0),(0,260),(50,380),(62,510)], fw=32, green=(16,13), water=[(60,470,28,12)], bunkers=[(-20,270,9,10),(78,512,6,7),(46,520,6,6)], clumps=[(28,272,14)]),
 dict(par=4, name="TREE TUNNEL", path=[(0,0),(0,360)], fw=24, green=(13,11), trees=0.9, rough=7, bunkers=[(-14,365,5,6),(14,360,5,6)]),
 dict(par=4, name="CENTER STAGE", path=[(0,0),(-6,240),(4,420)], fw=36, green=(16,13), bunkers=[(-6,262,10,8),(20,300,7,8),(-16,425,6,7)], ob="R"),
 dict(par=4, name="WATER LEFT", path=[(0,0),(6,220),(10,370)], fw=32, green=(16,13), water=[(-34,330,18,60)], bunkers=[(26,235,8,9),(30,370,6,8)], ob="R"),
 dict(par=5, name="THE SNAKE", path=[(0,0),(0,200),(40,330),(8,460),(18,560)], fw=32, green=(16,13), clumps=[(-10,330,16),(46,452,14)], bunkers=[(26,215,8,8),(-6,340,7,7),(36,560,6,7),(4,575,6,5)], water=[(52,330,10,22)]),
 dict(par=3, name="THE ISLAND", path=[(0,0),(0,135)], fw=0, green=(12,11), island=True, bunkers=[(-12,134,4,4)], palms=True, gallery=True),
 dict(par=4, name="CLUBHOUSE", path=[(0,0),(4,250),(-10,440)], fw=34, green=(17,14), water=[(-48,250,14,140)], bunkers=[(26,265,9,10),(10,445,7,6),(-26,452,5,6)], ob="R", gallery=True, stand=True),
]

def seg_dist(p, a, b):
    ax, ay = a; bx, by = b; px, py = p; dx, dy = bx - ax, by - ay; L = dx * dx + dy * dy
    t = 0 if L == 0 else max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / L))
    qx, qy = ax + t * dx, ay + t * dy
    return math.hypot(px - qx, py - qy), t

def path_info(p, path):
    """distance to the path, yards along it at the closest point, signed side (+ = right)"""
    best = None; along0 = 0
    for a, b in zip(path, path[1:]):
        d, t = seg_dist(p, a, b); L = math.hypot(b[0] - a[0], b[1] - a[1])
        side = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
        if best is None or d < best[0]: best = (d, along0 + t * L, -1 if side > 0 else 1)
        along0 += L
    return best

def in_ell(p, c, rx, ry, ang=0.0):
    dx, dy = p[0] - c[0], p[1] - c[1]
    ca, sa = math.cos(ang), math.sin(ang)
    u, v = dx * ca - dy * sa, dx * sa + dy * ca
    return (u / rx) ** 2 + (v / ry) ** 2 <= 1

def build(i, h):
    rnd = random.Random(1000 + i)
    path = h["path"]; pin = path[-1]
    total = sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(path, path[1:]))
    rows = math.ceil((pin[1] + 20) / CELL) + BACK + FRONT
    last = path[-1]; prev = path[-2]; gang = math.atan2(last[0] - prev[0], last[1] - prev[1])
    grx, gry = h["green"]; fw = h["fw"]; lr = h.get("rough", 12); dens = h.get("trees", 0.55)
    cells = []
    for r in range(rows):
        line = ""
        for c in range(COLS):
            x = (c + 0.5) * CELL - COLS * CELL / 2
            y = (rows - BACK - r - 0.5) * CELL
            p = (x, y); d, along, side = path_info(p, path)
            ch = "R"
            if h["par"] == 3:      # short holes: light rough everywhere near the line, an apron in front of the green
                ch = "r" if d < 30 else "R" if d < 44 else ("t" if rnd.random() < dens else "R")
                if 0 < total - along < 30 and d < 12 and y > 40: ch = "F"
            else:
                if d < fw / 2 and 35 < along < total - gry * 0.6: ch = "F"
                elif d < fw / 2 + lr: ch = "r"
                elif d < fw / 2 + lr + 12: ch = "R"
                else: ch = "t" if rnd.random() < dens else ("b" if rnd.random() < 0.08 else "R")
                if along < 35 and d < 10: ch = "r"
            ob = h.get("ob", "")
            if ("L" in ob and side < 0 or "R" in ob and side > 0) and d > fw / 2 + 44: ch = "O"
            if y < -18 or y > pin[1] + 30: ch = "t" if rnd.random() < 0.6 else "R"
            for cx, cy, rr in h.get("clumps", []):
                if math.hypot(x - cx, y - cy) < rr: ch = "t" if rnd.random() < 0.8 else "R"
            if h.get("creek") and abs(y - h["creek"][0]) < h["creek"][1] and abs(x) < 120: ch = "W"
            if h.get("island") and math.hypot(x - pin[0], (y - pin[1]) * 0.9) < 34 and y > 30: ch = "W"
            for wx, wy, rx, ry in h.get("water", []):
                if in_ell(p, (wx, wy), rx, ry): ch = "W"
            if in_ell(p, pin, grx + 5, gry + 5, gang): ch = "f"
            if in_ell(p, pin, grx, gry, gang): ch = "G"
            for bx, by, rx, ry in h.get("bunkers", []):
                if in_ell(p, (bx, by), rx, ry): ch = "S"
            if abs(x) < 8 and -6 < y < 8: ch = "T"
            line += ch
        cells.append(list(line))
    pc = int((pin[0] + COLS * CELL / 2) // CELL); pr = int(rows - BACK - pin[1] / CELL)
    cells[pr][pc] = "H"
    wx = lambda x: x + COLS * CELL / 2
    wy = lambda y: (rows - BACK) * CELL - y
    props = [["tee", wx(-9), wy(1)], ["tee", wx(9), wy(1)], ["washer", wx(-16), wy(-4)], ["bench", wx(18), wy(-8)],
             ["board", wx(-22), wy(-10)], ["cart", wx(24), wy(-14)]]
    if h["par"] > 3:
        for yd in (100, 150, 200):          # yardage posts: yards to the green, at the edge of the fairway
            along = total - yd
            if along > 40:
                acc = 0
                for a, b in zip(path, path[1:]):
                    L = math.hypot(b[0] - a[0], b[1] - a[1])
                    if acc + L >= along:
                        t = (along - acc) / L; px, py = a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])
                        nx, ny = (b[1] - a[1]) / L, -(b[0] - a[0]) / L
                        props.append(["post", wx(px + nx * (fw / 2 + 2)), wy(py + ny * (fw / 2 + 2))]); break
                    acc += L
    if h.get("gallery"):
        props += [["gallery", wx(pin[0] - 24), wy(pin[1] + gry + 16)], ["gallery", wx(pin[0] + 24), wy(pin[1] + gry + 16)]]
    if h.get("stand"): props.append(["stand", wx(pin[0] + grx + 24), wy(pin[1] + 6)])
    slope_dir = rnd.choice([0, 45, 90, 135, 180, 225, 270, 315]) + rnd.randint(-15, 15)
    return {"n": i + 1, "par": h["par"], "name": h["name"], "yards": int(round(total / 5) * 5),
            "palms": bool(h.get("palms")), "path": [[round(wx(x), 1), round(wy(y), 1)] for x, y in path],
            "slope": {"dir": slope_dir, "amt": round(rnd.uniform(0.25, 1.0), 2), "crown": round(rnd.uniform(-0.6, 0.6), 2),
                      "grain": rnd.choice([0, 90, 180, 270])},
            "props": [[k, round(x, 1), round(y, 1)] for k, x, y in props],
            "grid": ["".join(r) for r in cells]}

holes = [build(i, h) for i, h in enumerate(H)]
assert sum(h["par"] for h in holes) == 72
lines = ["// BMP Open: the 18 holes (tools/gen_golf_holes.py). One character = 5 x 5 yards; the tee is at the bottom.",
         "//   O out of bounds  T tee  F fairway  f fringe  r light rough  R deep rough  S sand  W water  G green  H hole  t tree  b bush",
         "// slope: dir = which way putts break (degrees, 0 = up the screen), amt 0-1, crown (+ = humped, - = bowl), grain direction.",
         "const GOLF_HOLES = ["]
for h in holes:
    g = h.pop("grid")
    lines.append("  {" + json.dumps(h)[1:-1] + ', "grid":[')
    lines += ['    "' + r + '",' for r in g]
    lines.append("  ]},")
lines.append("];")
(root / "src" / "golf_holes.js").write_text("\n".join(lines) + "\n")
print("par", sum(h["par"] for h in holes), "yards", sum(h["yards"] for h in holes))
for h in holes: print(h["n"], h["par"], h["yards"], h["name"])
