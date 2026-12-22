from pile import *
from mathutils import Quaternion

w, h, smp, out = int(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
F = [int(x) for x in sys.argv[5].split(",")] if len(sys.argv) > 5 else list(range(30, 142, 3))
os.makedirs(out, exist_ok=True)
sc = reset(w, h, smp)
rng = random.Random(3)
END = 142
simworld(END)
wd = wood()
s = 0.29
ps = proto("tomato", 4, s)
low = crate(2.8, 1.85, 1.1, wd)
for o in low:
    body(o, "PASSIVE", "BOX", fr=0.7)
gm = bpy.data.materials.new("x")
g = box((0, 0, -0.55), (30, 30, 1), gm, bev=0.001)
body(g, "PASSIVE", "BOX")
g.hide_render = True
# unseen side guards so nothing bounces out
for loc, sz in (((0, -1.0, 5), (9, 0.1, 10)), ((0, 1.0, 5), (9, 0.1, 10)), ((1.45, 0, 5.4), (0.1, 3, 8)), ((-1.5, 0, 1.7), (0.1, 3, 1.1))):
    o = box(loc, sz, gm, bev=0.001)
    body(o, "PASSIVE", "BOX")
    o.hide_render = True
up = crate(2.4, 1.7, 1.45, wd)
piv = Vector((-1.2, 0, 4.0))
off = Vector((-1.2, 0, -0.3))
back = box((0, 0, 2.2), (2.3, 1.7, 0.1), gm, bev=0.001)
base = [(o, o.location.copy(), o.rotation_euler.to_quaternion()) for o in up]
for o, _, _ in base:
    o.rotation_mode = "QUATERNION"
    body(o, "PASSIVE", "BOX", fr=0.35, kin=True)
bpy.data.objects.remove(back, do_unlink=True)
for f in range(1, END + 1):
    t = max(0, min(1, (f - 30) / 78))
    t = t * t * (3 - 2 * t)
    q = Quaternion((0, 1, 0), t * 2.25)
    for o, l, r in base:
        o.location = piv + q @ (l + off)
        o.rotation_quaternion = q @ r
        o.keyframe_insert("location", frame=f)
        o.keyframe_insert("rotation_quaternion", frame=f)
for i in range(84):
    k = i % 15
    o = inst(
        rng.choice(ps),
        (piv.x + off.x + (-0.8 + 0.4 * (k % 5)), (-0.45 + 0.45 * (k // 5)), piv.z + off.z + 0.4 + (i // 15) * 0.4),
        rng,
        rng.uniform(0.88, 1.08),
    )
    body(o, fr=0.4, nosleep=True)
s0 = bpy.context.scene
for o in s0.objects:
    if "real" in o:
        pass
rec = {}
act = [o for o in s0.objects if "real" in o]
for f in range(1, END + 1):
    s0.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get()
    rec[f] = [o.evaluated_get(dg).matrix_world.copy() for o in act]
bpy.ops.rigidbody.world_remove()
swap()
studio(1.0)
c = camera((0, -15, 3.9), (-0.25, 0, 2.6), 75)
c.data.sensor_fit = "VERTICAL"
c.data.sensor_height = 32
for i, f in enumerate(F):
    p = f"{out}/{i:02d}.png"
    if os.path.exists(p):
        continue
    s0.frame_set(f)
    for o, m in zip(act, rec[f]):
        o.matrix_world = m
    t = time.time()
    render(p)
    print("FRAME", f, round(time.time() - t, 1), flush=True)
