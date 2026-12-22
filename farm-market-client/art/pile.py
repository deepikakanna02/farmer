"""A crate or full frame of one crop, settled with rigid body physics. mode: tile | crate | full | pour"""

import sys, time, os

sys.path.insert(0, ".")
from veg import *


def proto(name, k, size):
    ps = []
    for i in range(k):
        o = CROPS[name](i + 1) if name != "carrot" else carrot(i + 1, leaves=False)
        d = max(v.co.length for v in o.data.vertices)
        o.data.transform(Matrix.Scale(size / d, 4))
        o.hide_render = True
        o.location = (500, 0, 0)
        ps.append(o)
    return ps


def proxy(p, n=70):
    if "px" in p:
        return bpy.data.objects[p["px"]].data
    vs = [v.co for v in p.data.vertices]
    r = random.Random(1)
    dirs = [Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized() for _ in range(n)]
    pts = {tuple(max(vs[::7], key=lambda v: v.dot(d))) for d in dirs}
    bm = bmesh.new()
    [bm.verts.new(q) for q in pts]
    bmesh.ops.convex_hull(bm, input=bm.verts)
    me = bpy.data.meshes.new("px")
    bm.to_mesh(me)
    bm.free()
    x = bpy.data.objects.new("px", me)
    bpy.context.collection.objects.link(x)
    x.hide_render = True
    x.location = (500, 0, 0)
    p["px"] = x.name
    return me


def swap():
    for o in bpy.context.scene.objects:
        if "real" in o:
            o.data = bpy.data.objects[o["real"]].data


def inst(p, loc, rng, scale=1, rot=None):
    o = bpy.data.objects.new("i", proxy(p))
    o["real"] = p.name
    bpy.context.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = rot or [rng.uniform(0, TAU) for _ in range(3)]
    o.scale = (scale,) * 3
    return o


def body(o, kind="ACTIVE", shape="CONVEX_HULL", mass=1, fr=0.6, kin=False, nosleep=False):
    bpy.context.view_layer.objects.active = o
    for x in bpy.context.selected_objects:
        x.select_set(False)
    o.select_set(True)
    bpy.ops.rigidbody.object_add()
    r = o.rigid_body
    r.type = kind
    r.collision_shape = shape
    r.mass = mass
    r.friction = fr
    r.restitution = 0.08
    r.use_margin = True
    r.collision_margin = 0.004
    r.angular_damping = 0.35
    r.linear_damping = 0.08
    r.kinematic = kin
    r.use_deactivation = not nosleep
    return r


def simworld(end):
    s = bpy.context.scene
    bpy.ops.rigidbody.world_add()
    s.rigidbody_world.substeps_per_frame = 8
    s.rigidbody_world.solver_iterations = 20
    s.rigidbody_world.point_cache.frame_end = end
    s.frame_end = end


def wood():
    m = Mat("wood")
    c = m.ramp(m.noise(3, 6, (0.5, 7, 7)), [(0.3, "#a8743c"), (0.5, "#c89455"), (0.72, "#e2b67a")])
    m.color(c)
    m.set(Roughness=0.62)
    m.bump(m.noise(4, 6, (0.6, 14, 14)), 0.25, 0.02)
    return m.m


def box(loc, size, mat, rot=0, bev=0.02):
    x, y, z = [a / 2 for a in size]
    vs = [(i * x, j * y, k * z) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]
    fs = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    o = mesh("w", vs, fs, mat, smooth=False)
    o.location = loc
    o.rotation_euler = (0, 0, rot)
    b = o.modifiers.new("b", "BEVEL")
    b.width = bev
    b.segments = 3
    return o


def crate(w, d, h, mat, t=0.09, slats=3):
    ps = []
    sh = h / slats * 0.80
    for k in range(slats):
        z = h / slats * (k + 0.5)
        ps += [box((0, -d / 2, z), (w, t, sh), mat), box((0, d / 2, z), (w, t, sh), mat)]
        a = box((-w / 2, 0, z), (d, t, sh), mat, math.pi / 2)
        b = box((w / 2, 0, z), (d, t, sh), mat, math.pi / 2)
        ps += [a, b]
    for sx in (-1, 1):
        for sy in (-1, 1):
            ps.append(box((sx * (w / 2 - t * 1.3), sy * (d / 2 - t * 1.3), h / 2), (t * 1.7, t * 1.7, h * 1.02), mat))
    ps.append(box((0, 0, 0), (w, d, t), mat))
    return ps


def walls(w, d, h, z=0):
    m = bpy.data.materials.new("n")
    out = []
    for loc, s in (
        ((0, 0, z - 0.5), (w + 4, d + 4, 1)),
        ((-w / 2 - 0.5, 0, z + h), (1, d + 4, h * 2)),
        ((w / 2 + 0.5, 0, z + h), (1, d + 4, h * 2)),
        ((0, -d / 2 - 0.5, z + h), (w + 4, 1, h * 2)),
        ((0, d / 2 + 0.5, z + h), (w + 4, 1, h * 2)),
    ):
        o = box(loc, s, m, bev=0.001)
        body(o, "PASSIVE", "BOX")
        o.hide_render = True
        out.append(o)
    return out


def settle(frames):
    s = bpy.context.scene
    dg = bpy.context.evaluated_depsgraph_get()
    for f in range(1, frames + 1):
        s.frame_set(f)


def floor(color):
    m = Mat("floor")
    m.color(m.ramp(m.noise(2, 1), [(0, color), (1, color)]))
    m.set(Roughness=0.9)
    vs, fs = [], []
    prof = [(-30, 0), (4, 0)] + [(4 + 4 * math.sin(a * math.pi / 32), 4 - 4 * math.cos(a * math.pi / 32)) for a in range(17)] + [(8, 40)]
    for y, z in prof:
        vs += [(-40, y, z), (40, y, z)]
    fs = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(prof) - 1)]
    return mesh("floor", vs, fs, m.m)


SIZE = dict(tomato=0.62, brinjal=1.05, carrot=1.15, capsicum=0.80, chilli=0.95, onion=0.62, potato=0.72, mango=0.80)


def grain(kind):
    def mk(seed=1):
        rng = random.Random(seed)
        P = dict(
            rice=([(0.3, "#e9dcb8"), (0.6, "#f6eed6"), (0.8, "#fffaf0")], 0.22, 0.45),
            wheat=([(0.3, "#b07a2c"), (0.6, "#cf9b48"), (0.8, "#e6bd72")], 0.42, 0.55),
            mustard=([(0.3, "#3d2412"), (0.6, "#5c381d"), (0.8, "#7d5230")], 1, 0.4),
        )[kind]
        m = skin(kind + str(seed), P[0], rough=P[2], coat=0.15, sss=0.25 if kind == "rice" else 0.05, noise_scale=1.3, bump=0.05, bscale=14)
        b = P[1] * (rng.uniform(0.9, 1.1))

        def f(u, v):
            th = math.pi * v
            r = math.sin(th) ** (1.15 if kind != "mustard" else 1) * b
            g = 1 - (0.35 * math.exp(-(((math.sin(u) - 1) / 0.18) ** 2)) if kind == "wheat" else 0)
            return (r * math.cos(u) + (0.06 * math.cos(th) ** 2 if kind == "rice" else 0), r * math.sin(u) * g * 0.9, -math.cos(th))

        return lathe(kind, f, m, nu=22, nv=20)

    return mk


def groundnut(seed=1):
    m = Mat("gn")
    c = m.ramp(m.noise(5, 5, (2, 2, 1)), [(0.3, "#a87a3e"), (0.55, "#cfa263"), (0.78, "#e6c388")])
    m.color(c)
    m.set(Roughness=0.8)
    w = m.n("ShaderNodeTexVoronoi", feature="DISTANCE_TO_EDGE")
    co = m.n("ShaderNodeTexCoord")
    mp = m.n("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1, 1, 0.55)
    w.inputs["Scale"].default_value = 7
    m.l(co.outputs["Object"], mp.inputs[0])
    m.l(mp.outputs[0], w.inputs["Vector"])
    m.bump(w.outputs[0], 0.9, 0.05)
    b = random.Random(seed).uniform(-0.12, 0.12)

    def f(u, v):
        th = math.pi * v
        z = -math.cos(th) * 1.25
        r = math.sin(th) ** 0.7 * (0.52 - 0.13 * math.exp(-((z / 0.35) ** 2)) + 0.03 * z)
        return (r * math.cos(u) + b * z * z, r * math.sin(u), z)

    return lathe("gn", f, m.m, nu=40, nv=50)


def turmeric(seed=1):
    rng = random.Random(seed)
    m = Mat("tu")
    c = m.ramp(m.noise(3, 6), [(0.3, "#a85a08"), (0.55, "#d98a16"), (0.8, "#eeb040")])
    m.color(c)
    m.set(Roughness=0.7)
    m.bump(m.noise(4, 5, (0.6, 0.6, 5)), 0.6, 0.05)
    ps = []

    def fing(p0, d, L, r):
        pts = []
        p = Vector(p0)
        d = Vector(d).normalized()
        for i in range(14):
            t = i / 13
            pts.append(p.copy())
            p = p + d * L / 13
            d = (d + Vector((rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12), rng.uniform(-0.05, 0.1)))).normalized()
        rr = [
            r * (max(0.02, math.sin(math.pi * (0.04 + 0.92 * i / 13))) ** 0.35) * (1 + 0.09 * math.sin(i * 2.4 + seed)) for i in range(14)
        ]
        o = tube("f", pts, rr, m.m, 18)
        s = o.modifiers.new("s", "SUBSURF")
        s.levels = 1
        return o

    ps = [fing((0, 0, -1.1), (0.1, 0, 1), 2.2, 0.30), fing((0.1, 0, -0.2), (1, 0.2, 0.55), 0.9, 0.21)] + (
        [fing((0, 0, 0.2), (-1, -0.2, 0.4), 0.7, 0.18)] if seed % 2 else []
    )
    return join(ps, "turmeric")


def banana(seed=1):
    m = Mat("ban")
    t = m.attr("t")
    c = m.ramp(t, [(0, "#4a3a18"), (0.05, "#c9b02a"), (0.14, "#f7cc22"), (0.84, "#f9d12c"), (0.93, "#a9b53a"), (1, "#6d7a2a")])
    sp = m.ramp(m.noise(9, 3), [(0.70, "#000000"), (0.78, "#ffffff")])
    m.color(m.mix(m.mix(0.5, "#000000", sp), c, "#7a5316"))
    m.set(Roughness=0.42, Coat_Weight=0.2, Subsurface_Weight=0.12, Subsurface_Scale=0.15)

    def f(u, v):
        a = (v - 0.5) * 1.7
        R = 2.0
        r = 0.40 * (min(1, v / 0.12) ** 0.5) * (1 if v < 0.8 else max(0.24, 1 - ((v - 0.8) / 0.14) ** 1.3 * 0.76))
        r *= 1 - 0.06 * (1 - abs(math.cos(2.5 * u)))
        x = (R + r * math.cos(u)) * math.cos(a) - R
        return (x, r * math.sin(u), (R + r * math.cos(u)) * math.sin(a))

    return lathe("ban", f, m.m, nu=40, nv=70, attr=lambda u, v: v)


def pomegranate(seed=1):
    m = Mat("pom")
    c = m.ramp(m.noise(1.8, 6), [(0.28, "#8f1626"), (0.5, "#b8242f"), (0.68, "#d4483f"), (0.84, "#e59a5e")])
    m.color(c)
    m.set(Roughness=0.33, Coat_Weight=0.4, Coat_Roughness=0.2, Subsurface_Weight=0.08, Subsurface_Scale=0.1)
    m.bump(m.noise(26, 3), 0.08)

    def f(u, v):
        th = math.pi * v
        r = math.sin(th) ** 0.9 * (1 + 0.03 * math.cos(6 * u + seed))
        z = -math.cos(th) * 0.92
        tp = max(0, (v - 0.86) / 0.14)
        return (max(r, 0.27 * min(1, tp * 3)) * math.cos(u), max(r, 0.27 * min(1, tp * 3)) * math.sin(u), z + 0.10 * tp)

    ps = [lathe("p", f, m.m)]
    vs, fs = [], []
    nu, nv = 72, 8
    for j in range(nv + 1):
        for i in range(nu):
            u = TAU * i / nu
            t = j / nv
            lobe = abs(math.cos(3 * u)) ** 0.7
            r = 0.27 + 0.12 * t * t
            vs.append((r * math.cos(u), r * math.sin(u), 0.96 + (0.18 + 0.30 * lobe) * t))
    fs = [(j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i) for j in range(nv) for i in range(nu)]
    o = mesh("cr", vs, fs, m.m)
    s = o.modifiers.new("t", "SOLIDIFY")
    s.thickness = 0.05
    ps.append(o)
    return join(ps, "pom")


CROPS.update(
    rice=grain("rice"),
    wheat=grain("wheat"),
    mustard=grain("mustard"),
    groundnut=groundnut,
    turmeric=turmeric,
    banana=banana,
    pomegranate=pomegranate,
)
SIZE.update(rice=0.20, wheat=0.24, mustard=0.13, groundnut=0.42, turmeric=0.62, banana=1.0, pomegranate=0.74)
DARK = dict(
    tomato="#4a0a06",
    onion="#3a0d22",
    capsicum="#0c2a08",
    chilli="#0c2a08",
    carrot="#6b2504",
    brinjal="#14051a",
    potato="#3b2410",
    mango="#6b3a05",
    rice="#d8caa0",
    wheat="#8a5c1c",
    mustard="#2c1a0c",
    groundnut="#6d441b",
    turmeric="#6b3a05",
    banana="#6b5a10",
    pomegranate="#4a0a14",
)
VIEW = dict(rice=2.6, wheat=2.9, mustard=3.4, groundnut=4.4, turmeric=5.2)  # width of the area seen
FILL = dict(chilli=0.13, carrot=0.24, brinjal=0.36, rice=0.13, wheat=0.2, mustard=0.5, groundnut=0.3, turmeric=0.3, banana=0.24)
