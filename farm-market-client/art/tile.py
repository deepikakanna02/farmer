from pile import *

name, w, h, smp, out, color = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), sys.argv[5], sys.argv[6]
sc = reset(w, h, smp, alpha=False)
rng = random.Random(int(sys.argv[7]) if len(sys.argv) > 7 else 5)
simworld(150)
s = SIZE[name] * 1.35
n = dict(tomato=5, brinjal=5, carrot=8, capsicum=6, onion=6, potato=5, chilli=26, mango=4)[name]
ROUND = name in ("tomato", "onion", "potato", "mango")
g = box((0, 0, -0.5), (40, 40, 1), None or bpy.data.materials.new("x"), bev=0.001)
body(g, "PASSIVE", "BOX", fr=1)
g.hide_render = True
ps = proto(name, 4, s)
RX, RY = dict(tomato=(1.6, 1.25), onion=(1.6, 1.25), potato=(1.65, 1.3), capsicum=(1.7, 1.35), mango=(1.75, 1.3), chilli=(1.7, 1.1)).get(
    name, (1.8, 1.25)
)
for a in range(10):
    t = TAU * a / 10
    b = box(
        (RX * (0.74 if ROUND else 0.86) * math.cos(t), RY * (0.74 if ROUND else 0.86) * math.sin(t), 1.5),
        (1.0, 0.2, 3.4),
        g.data.materials[0],
        rot=t + math.pi / 2,
        bev=0.001,
    )
    body(b, "PASSIVE", "BOX", kin=True)
    b.hide_render = True
    b.keyframe_insert("location", frame=62)
    b.location.z = -4
    b.keyframe_insert("location", frame=74)
long = name in ("chilli", "carrot", "brinjal")
for i in range(n):
    o = inst(
        ps[i % 4],
        (rng.uniform(-0.5, 0.5), rng.uniform(-0.3, 0.3), s + i * s * (0.35 if name == "chilli" else 0.8)),
        rng,
        rng.uniform(0.9, 1.08),
        (math.pi / 2 + rng.uniform(-0.4, 0.4), 0, rng.uniform(-0.7, 0.7) + rng.choice([0, math.pi])) if long else None,
    )
    r = body(o, fr=1.2, nosleep=True)
    r.angular_damping = 0.96 if ROUND else 0.8
    r.linear_damping = 0.5 if ROUND else 0.08
settle(150)
swap()
floor(color)
world("#ffffff", 0.42)
area((-5, -3, 7), (0, 0, 0), 2.2, 900, (1, 0.97, 0.92))
area((6, -4, 4), (0, 0, 0.5), 4, 230)
area((0, 5, 6), (0, 0, 1), 3, 300)
c = camera((0, -14, 4.3), (0, 0, 1.0), 75)
c.data.sensor_fit = "VERTICAL"
c.data.sensor_height = 22 if ROUND else 25.5
t = time.time()
render(out)
print("DONE", name, round(time.time() - t, 1))
