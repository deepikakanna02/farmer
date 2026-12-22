from pile import *

w, h, smp, out = int(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
sc = reset(w, h, smp, alpha=False)
rng = random.Random(11)
simworld(80)
wd = wood()
G = [["onion", "carrot", "capsicum", "mango"], ["tomato", "brinjal", "potato", "chilli"], ["pomegranate", "capsicum", "tomato", "banana"]]
gm = bpy.data.materials.new("x")
CW, CD, CH = 3.0, 2.3, 0.85
for r, row in enumerate(G):
    for q, name in enumerate(row):
        cx, cy, cz = (q - 1.5) * (CW + 0.16), (r - 1) * (-(CD + 0.14)), (1 - r) * 0.42 + 0.5
        for o in crate(CW, CD, CH, wd):
            o.location = o.location + Vector((cx, cy, cz))
            body(o, "PASSIVE", "BOX")
        for dx, dy, sx, sy in ((0, -CD / 2, CW, 0.1), (0, CD / 2, CW, 0.1), (-CW / 2, 0, 0.1, CD), (CW / 2, 0, 0.1, CD)):
            o = box((cx + dx, cy + dy, cz + 2), (sx, sy, 4), gm, bev=0.001)
            body(o, "PASSIVE", "BOX")
            o.hide_render = True
        s = SIZE[name] * 0.72
        ps = proto(name, 4, s)
        long = name in ("chilli", "carrot", "brinjal", "banana")
        vol = CW * CD * CH * 1.05
        n = int(vol / (s**3 * {"chilli": 0.10, "carrot": 0.38, "brinjal": 0.75, "banana": 0.6}.get(name, 2.7)))
        for i in range(n):
            o = inst(
                rng.choice(ps),
                (cx + rng.uniform(-1, 1) * (CW / 2 - s * 0.9), cy + rng.uniform(-1, 1) * (CD / 2 - s * 0.8), cz + 0.3 + i * 3.4 / n),
                rng,
                rng.uniform(0.88, 1.06),
                (math.pi / 2 + rng.uniform(-0.2, 0.2), 0, rng.uniform(-0.5, 0.5) + math.pi * rng.randint(0, 1)) if long else None,
            )
            body(o)
t = time.time()
settle(80)
print("sim", time.time() - t)
swap()
box((0, 0, -0.6), (60, 60, 1), wd, bev=0.001)
world("#dfe8ff", 0.35)
area((-9, 5, 9), (0, 0, 0), 2.2, 4200, (1, 0.90, 0.76))
area((8, -7, 8), (0, 0, 0), 5, 900)
c = camera((0, -11, 12.5), (0, -0.25, 0.6), 75)
c.data.sensor_width = 52
render(out)
print("DONE", round(time.time() - t, 1))
