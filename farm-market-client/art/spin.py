import sys, time, os
from veg import *

name, n, w, h, samples, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]), sys.argv[6]
which = [int(x) for x in sys.argv[7].split(",")] if len(sys.argv) > 7 else range(n)
sc = reset(w, h, samples)
studio()
os.makedirs(out, exist_ok=True)
o = CROPS[name](3)
FIT = dict(tomato=1.62, brinjal=1.13, carrot=0.86, capsicum=1.42)[name]
OFF = dict(tomato=0, brinjal=-0.25, carrot=-0.42, capsicum=-0.12)[name]
drops(o, dict(tomato=130, brinjal=150, carrot=90, capsicum=140)[name], random.Random(4), 0.010 / FIT * 1.5, 0.058 / FIT * 1.4)
BASE = dict(tomato=0.62, brinjal=0.30, carrot=0.30, capsicum=0.62)[name]
AMP = dict(tomato=0.34, brinjal=0.42, carrot=0.36, capsicum=0.34)[name]
LEAN = dict(tomato=-0.12, brinjal=-0.30, carrot=0.38, capsicum=0.14)[name]
e = bpy.data.objects.new("e", None)
bpy.context.collection.objects.link(e)
o.parent = e
o.scale = (FIT,) * 3
o.location = (0, 0, OFF * FIT)
camera((0, -11, 0.6), (0, 0, 0), 86 if w <= h else 70)
bpy.context.scene.camera.data.sensor_fit = "VERTICAL"
bpy.context.scene.camera.data.sensor_height = 36 * 1.12
for i in which:
    p = f"{out}/{i:02d}.png"
    if os.path.exists(p):
        continue
    a = TAU * i / n
    o.rotation_euler = (0, 0, a)
    e.rotation_euler = (BASE + AMP * math.sin(a), LEAN * (1 + 0.25 * math.cos(a)), 0)
    t = time.time()
    render(p)
    print("FRAME", name, i, round(time.time() - t, 1), flush=True)
