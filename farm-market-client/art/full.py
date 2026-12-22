from pile import *

name, w, h, smp, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
sc = reset(w, h, smp, alpha=False)
rng = random.Random(7)
H = VIEW.get(name, 7.0)
W = H * w / h
s = SIZE[name]
m = s * 1.1
K = H / 7
simworld(80)
walls(W + m, H + m, 14 * K)
ps = proto(name, 4 if s > 0.3 else 6, s)
f = FILL.get(name, 1)
n = int((W + m) * (H + m) * 2.5 / (s * s * f * 2.6))
long = f < 0.45
lay = max(1, int((W + m) * (H + m) / (s * s * (1.2 if long else 4))))
for i in range(n):
    o = inst(
        rng.choice(ps),
        (rng.uniform(-W / 2, W / 2), rng.uniform(-H / 2, H / 2), s + (i // lay) * s * 1.1 + rng.random() * s * 0.3),
        rng,
        rng.uniform(0.88, 1.06),
        (math.pi / 2 + rng.uniform(-0.25, 0.25), 0, rng.uniform(0, TAU)) if long else None,
    )
    body(o, mass=1)
t = time.time()
settle(80)
print("sim", name, n, round(time.time() - t, 1))
swap()
bg = Mat("dark")
bg.set(Base_Color=lin(DARK[name]), Roughness=0.9)
box((0, 0, -0.5), (40, 40, 1), bg.m)
world("#eef2ff", 0.45)
area((-5 * K, 4 * K, 8 * K), (0, 0, 0), 3 * K, 1050 * K * K, (1, 0.97, 0.92))
area((6 * K, -3 * K, 6 * K), (0, 0, 0), 3 * K, 380 * K * K)
c = camera((0, -1.6 * K, 16 * K), (0, 0, s * 0.8), 75)
c.data.sensor_fit = "VERTICAL"
c.data.sensor_height = 75 * H * 0.93 / (16 * K - s * 2)
render(out)
print("DONE", name, round(time.time() - t, 1))
