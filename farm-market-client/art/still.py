"""Round crops roll away in the simulation, so these are arranged by hand on a coloured background."""

from pile import *

name, w, h, smp, out, color = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), sys.argv[5], sys.argv[6]
reset(w, h, smp, alpha=False)
r = 0.92
LIE = math.pi / 2
POSES = dict(
    tomato=[
        (0, 0, 1.12, (0.35, -0.12, 0.3)),
        (-1.78, 0.85, 0.98, (0.2, 0.25, 1.2)),
        (1.72, 0.55, 0.92, (1.25, 0.3, 2.2)),
        (0.95, -1.45, 0.62, (0.5, 0.3, 0.9)),
    ],
    onion=[
        (0, 0, 1.15, (0.12, -0.16, 0.3)),
        (-1.75, 0.6, 1.0, (0.1, 0.2, 1.1)),
        (1.7, 0.75, 0.95, (-0.1, 0.1, 2.0)),
        (1.05, -1.35, 0.8, (LIE * 0.9, 0, 0.9)),
    ],
    potato=[
        (0, 0, 1.15, (LIE, 0.3, 0.5)),
        (-1.75, 0.9, 1.0, (LIE * 0.8, 0, 2.1)),
        (1.7, 0.8, 0.95, (LIE, 0.6, -0.7)),
        (0.75, -1.5, 0.72, (LIE, 0, 1.4)),
    ],
    mango=[(-0.35, 0, 1.12, (LIE, 0.1, 1.15)), (1.45, 1.1, 1.0, (LIE, 0.2, 2.0)), (1.35, -1.05, 0.78, (LIE, -0.1, 0.75))],
)[name]
for i, (x, y, k, rot) in enumerate(POSES):
    o = CROPS[name](i + 2)
    o.scale = (r * k,) * 3
    o.rotation_euler = rot
    bpy.context.view_layer.update()
    low = min((o.matrix_world @ v.co).z for v in o.data.vertices)
    o.location = (x * r, y * r, -low)
floor(color)
world("#ffffff", 0.42)
area((-5, -3, 7), (0, 0, 0), 2.2, 900, (1, 0.97, 0.92))
area((6, -4, 4), (0, 0, 0.5), 4, 230)
area((0, 5, 6), (0, 0, 1), 3, 300)
c = camera((0, -14, 4.3), (0, 0, 1.0), 75)
c.data.sensor_fit = "VERTICAL"
c.data.sensor_height = 29.5
render(out)
print("DONE", name)
