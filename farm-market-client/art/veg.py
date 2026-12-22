"""Procedural vegetables for Cycles. Units: about 1 = a tomato's radius."""

import bpy, bmesh, math, random, sys
from mathutils import Vector, Matrix, noise

TAU = math.tau


def reset(w, h, samples=64, alpha=True, persistent=True):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    s.cycles.samples = samples
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = 0.03
    s.cycles.use_denoising = True
    s.cycles.denoiser = "OPENIMAGEDENOISE"
    s.cycles.max_bounces = 7
    s.cycles.transmission_bounces = 5
    s.cycles.transparent_max_bounces = 6
    s.cycles.caustics_reflective = False
    s.cycles.caustics_refractive = False
    s.render.use_persistent_data = persistent
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.film_transparent = alpha
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA" if alpha else "RGB"
    s.view_settings.view_transform = "Khronos PBR Neutral"
    return s


def lin(h):
    h = h.lstrip("#")
    c = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c) + (1,)


class Mat:
    def __init__(self, name):
        self.m = bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.t = self.m.node_tree
        self.p = next(n for n in self.t.nodes if n.type == "BSDF_PRINCIPLED")

    def n(self, kind, **kw):
        x = self.t.nodes.new(kind)
        for k, v in kw.items():
            setattr(x, k, v)
        return x

    def l(self, a, b):
        self.t.links.new(a, b)

    def set(self, **kw):
        for k, v in kw.items():
            self.p.inputs[k.replace("_", " ")].default_value = v
        return self

    def noise(self, scale=4, detail=4, stretch=(1, 1, 1), rough=0.55):
        c = self.n("ShaderNodeTexCoord")
        mp = self.n("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = stretch
        x = self.n("ShaderNodeTexNoise")
        x.inputs["Scale"].default_value = scale
        x.inputs["Detail"].default_value = detail
        x.inputs["Roughness"].default_value = rough
        self.l(c.outputs["Object"], mp.inputs[0])
        self.l(mp.outputs[0], x.inputs["Vector"])
        return x.outputs["Fac"] if "Fac" in x.outputs else x.outputs[0]

    def attr(self, name):
        a = self.n("ShaderNodeAttribute")
        a.attribute_name = name
        return a.outputs["Fac"]

    def ramp(self, fac, stops):
        r = self.n("ShaderNodeValToRGB")
        e = r.color_ramp.elements
        while len(e) < len(stops):
            e.new(0.5)
        for el, (p, c) in zip(e, stops):
            el.position = p
            el.color = lin(c)
        self.l(fac, r.inputs[0])
        return r.outputs[0]

    def mix(self, fac, a, b, mode="MIX"):
        x = self.n("ShaderNodeMix", data_type="RGBA", blend_type=mode)
        ins = [i for i in x.inputs if i.enabled]
        for sock, v in zip(ins, (fac, a, b)):
            if hasattr(v, "links") or hasattr(v, "is_output"):
                self.l(v, sock)
            else:
                sock.default_value = lin(v) if isinstance(v, str) else v
        return next(o for o in x.outputs if o.enabled)

    def color(self, out):
        self.l(out, self.p.inputs["Base Color"])
        return self

    def bump(self, h, strength=0.1, dist=0.02):
        b = self.n("ShaderNodeBump")
        b.inputs["Strength"].default_value = strength
        b.inputs["Distance"].default_value = dist
        self.l(h, b.inputs["Height"])
        self.l(b.outputs[0], self.p.inputs["Normal"])
        return self


def skin(
    name,
    stops,
    rough=0.22,
    coat=0.6,
    sss=0.12,
    noise_scale=2.2,
    attr=None,
    bump=0.04,
    bscale=60,
    stretch=(1, 1, 1),
    sssc=(1, 0.3, 0.15),
    speck=None,
):
    m = Mat(name)
    f = m.attr(attr) if attr else m.noise(noise_scale, 5, stretch)
    c = m.ramp(f, stops)
    if speck:
        s = m.ramp(m.noise(speck[0], 2), [(speck[1], "#000000"), (speck[1] + 0.06, "#ffffff")])
        c = m.mix(s, c, speck[2])
    m.color(c)
    m.set(Roughness=rough, Coat_Weight=coat, Coat_Roughness=0.08, Subsurface_Weight=sss, Subsurface_Scale=0.18, Subsurface_Radius=sssc)
    m.bump(m.noise(bscale, 3, stretch), bump)
    return m.m


def mesh(name, verts, faces, mat, sub=0, attrs=None, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    if attrs:
        for k, vals in attrs.items():
            a = me.attributes.new(k, "FLOAT", "POINT")
            a.data.foreach_set("value", vals)
    if smooth:
        me.shade_smooth()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    for m in mat if isinstance(mat, list) else [mat]:
        me.materials.append(m)
    if sub:
        d = o.modifiers.new("s", "SUBSURF")
        d.levels = d.render_levels = sub
    return o


def lathe(name, fn, mat, nu=96, nv=72, attr=None):
    """fn(u angle, v 0..1 bottom to top) -> (x, y, z)"""
    vs, at = [], []
    for j in range(nv + 1):
        for i in range(nu):
            u, v = TAU * i / nu, j / nv
            vs.append(fn(u, v))
            at.append(attr(u, v) if attr else 0)
    fs = [(j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i) for j in range(nv) for i in range(nu)]
    for j, o in ((0, 1), (nv, -1)):  # caps
        ring = [j * nu + i for i in range(nu)]
        c = [sum(vs[k][a] for k in ring) / nu for a in range(3)]
        vs.append(c)
        at.append(at[ring[0]])
        q = len(vs) - 1
        fs += [(ring[(i + 1) % nu], ring[i], q)[::o] for i in range(nu)]
    return mesh(name, vs, fs, mat, attrs={"t": at})


def tube(name, pts, radii, mat, seg=14, cap=True):
    vs, fs = [], []
    pts = [Vector(p) for p in pts]
    n = len(pts)
    up = Vector((0.13, 1, 0.07)).normalized()
    for k, p in enumerate(pts):
        d = (pts[min(k + 1, n - 1)] - pts[max(k - 1, 0)]).normalized()
        a = d.cross(up).normalized()
        b = d.cross(a)
        for i in range(seg):
            t = TAU * i / seg
            vs.append(p + (a * math.cos(t) + b * math.sin(t)) * radii[k])
    for k in range(n - 1):
        for i in range(seg):
            fs.append((k * seg + i, k * seg + (i + 1) % seg, (k + 1) * seg + (i + 1) % seg, (k + 1) * seg + i))
    if cap:
        fs += [tuple(range((n - 1) * seg, n * seg)), tuple(reversed(range(seg)))]
    return mesh(name, vs, fs, mat)


def join(objs, name):
    # keep materials per part; subsurf applied first
    dg = bpy.context.evaluated_depsgraph_get()
    bm = bmesh.new()
    mats = []
    vs, fs, mi, at = [], [], [], []
    for o in objs:
        e = o.evaluated_get(dg)
        me = e.to_mesh()
        off = len(vs)
        t = me.attributes.get("t")
        vals = [0.0] * len(me.vertices)
        if t:
            t.data.foreach_get("value", vals)
        mw = o.matrix_world.copy() if o.matrix_world != Matrix() else o.matrix_basis
        vs += [mw @ v.co for v in me.vertices]
        at += vals
        idx = []
        for m in o.data.materials:
            if m not in mats:
                mats.append(m)
            idx.append(mats.index(m))
        for p in me.polygons:
            fs.append([v + off for v in p.vertices])
            mi.append(idx[p.material_index])
        e.to_mesh_clear()
    bm.free()
    for o in objs:
        bpy.data.objects.remove(o, do_unlink=True)
    r = mesh(name, vs, fs, mats, attrs={"t": at})
    r.data.polygons.foreach_set("material_index", mi)
    return r


GREEN = [(0.3, "#2f6b1c"), (0.55, "#4d8f2a"), (0.75, "#7db545")]


def green(name="leaf", stops=GREEN, rough=0.5):
    return skin(name, stops, rough=rough, coat=0.1, sss=0.08, noise_scale=5, bump=0.12, bscale=30, sssc=(0.4, 1, 0.2))


def sepals(n, length, width, mat, z0, curl, rng, r0=0.05, droop=0, thick=0.02):
    out = []
    for k in range(n):
        a = TAU * k / n + rng.uniform(-0.12, 0.12)
        L = length * rng.uniform(0.8, 1.15)
        vs, fs = [], []
        N = 14
        tw = rng.uniform(-0.5, 0.5)
        cu = curl * rng.uniform(0.6, 1.4)
        for i in range(N + 1):
            t = i / N
            w = width * (1 - t) ** 0.75 * (0.55 + 1.5 * t * (1 - t) * 1.6)
            r = r0 + L * t
            z = z0(r) + 0.03 + cu * t**2.4 * L - droop * 0
            for s in (-1, -0.35, 0.35, 1):
                y = s * w
                zz = z + (0.10 * abs(s) ** 2) * w * 2 + y * tw * t
                vs.append((r * math.cos(a) - y * math.sin(a), r * math.sin(a) + y * math.cos(a), zz))
        for i in range(N):
            for s in range(3):
                q = i * 4 + s
                fs.append((q, q + 4, q + 5, q + 1))
        o = mesh("sep", vs, fs, mat)
        m = o.modifiers.new("t", "SOLIDIFY")
        m.thickness = thick
        m = o.modifiers.new("s", "SUBSURF")
        m.levels = m.render_levels = 1
        out.append(o)
    return out


def drops(target, n, rng, lo=0.012, hi=0.05, keep=lambda p, nrm: True):
    """Water beads sitting on the surface of target."""
    m = Mat("water")
    m.t.nodes.remove(m.p)
    out = next(x for x in m.t.nodes if x.type == "OUTPUT_MATERIAL")
    tr = m.n("ShaderNodeBsdfTransparent")
    tr.inputs[0].default_value = (1, 1, 1, 1)
    gl = m.n("ShaderNodeBsdfGlossy")
    gl.inputs["Roughness"].default_value = 0.02
    fr = m.n("ShaderNodeFresnel")
    fr.inputs[0].default_value = 1.45
    lw = m.n("ShaderNodeLayerWeight")
    lw.inputs[0].default_value = 0.25
    dk = m.n("ShaderNodeBsdfTransparent")
    dk.inputs[0].default_value = (0.74, 0.74, 0.74, 1)
    mx0 = m.n("ShaderNodeMixShader")
    m.l(lw.outputs["Facing"], mx0.inputs[0])
    m.l(tr.outputs[0], mx0.inputs[1])
    m.l(dk.outputs[0], mx0.inputs[2])
    mx = m.n("ShaderNodeMixShader")
    m.l(fr.outputs[0], mx.inputs[0])
    m.l(mx0.outputs[0], mx.inputs[1])
    m.l(gl.outputs[0], mx.inputs[2])
    m.l(mx.outputs[0], out.inputs[0])
    bm = bmesh.new()
    me = target.data
    polys = me.polygons
    done = 0
    tot = [p for p in polys if p.material_index == 0]
    w = [p.area for p in tot]
    placed = []
    while done < n:
        p = rng.choices(tot, w)[0]
        c, nn = p.center, p.normal
        if not keep(c, nn):
            done += 0.2
            continue
        r = lo + (hi - lo) * rng.random() ** 3.2
        if any((c - q).length < r + s for q, s in placed):
            done += 0.05
            continue
        placed.append((c.copy(), r))
        q = nn.to_track_quat("Z", "Y").to_matrix().to_4x4()
        s = Matrix.Diagonal((r * rng.uniform(0.9, 1.12), r * rng.uniform(0.9, 1.12), r * 0.40, 1))
        bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=1, matrix=Matrix.Translation(c + nn * r * 0.02) @ q @ s)
        done += 1
    me2 = bpy.data.meshes.new("drops")
    bm.to_mesh(me2)
    bm.free()
    me2.shade_smooth()
    me2.materials.append(m.m)
    o = bpy.data.objects.new("drops", me2)
    bpy.context.collection.objects.link(o)
    o.parent = target
    o.visible_shadow = False
    o.visible_diffuse = False
    return o


# ---- crops: origin near the centre, stem up +Z ----
def tomato(seed=1):
    rng = random.Random(seed)
    ph = rng.random() * TAU
    lob = rng.choice([5, 6])
    red = skin(
        "tomato",
        [(0.25, "#c8130a"), (0.5, "#e01d0c"), (0.75, "#ee3312")],
        rough=0.2,
        coat=0.8,
        sss=0.18,
        noise_scale=1.4,
        bump=0.015,
        bscale=90,
    )

    def prof(th):  # th: 0 bottom .. pi top
        r = math.sin(th)
        z = -math.cos(th) * 0.84
        top = max(0, (th - 2.2) / 0.94)
        z -= 0.30 * top**2.2
        bot = max(0, (0.5 - th) / 0.5)
        z += 0.05 * bot**2
        return r**0.94, z

    def f(u, v):
        th = math.pi * v
        r, z = prof(th)
        k = 0.045 * max(0, (v - 0.45) / 0.55) ** 1.3 + 0.008
        rib = 1 + k * math.cos(lob * u + ph) + 0.012 * math.cos(2 * u + ph * 2)
        return (r * rib * math.cos(u), r * rib * math.sin(u), z + 0.03 * math.cos(lob * u + ph) * max(0, v - 0.7) * 2)

    body = lathe("b", f, red)

    def z0(r):
        best = min((abs(prof(math.pi * (0.5 + 0.5 * i / 60))[0] - r), i) for i in range(61))[1]
        return prof(math.pi * (0.5 + 0.5 * best / 60))[1]

    g = green("calyx")
    parts = sepals(6, 0.72, 0.115, g, z0, 0.42, rng)
    top = z0(0.02)
    parts.append(
        tube(
            "st",
            [(0, 0, top - 0.03), (0.01, 0.01, top + 0.12), (0.05, 0.03, top + 0.28), (0.12, 0.05, top + 0.40)],
            [0.085, 0.055, 0.05, 0.07],
            g,
        )
    )
    return join([body] + parts, "tomato")


def brinjal(seed=1):
    rng = random.Random(seed)
    pur = skin(
        "brinjal",
        [(0.0, "#260a30"), (0.5, "#3c104e"), (0.86, "#52196c"), (1, "#8d5aa0")],
        rough=0.16,
        coat=1,
        sss=0.03,
        attr="t",
        bump=0.012,
        bscale=60,
    )
    H = 3.0

    def rad(v):
        return 0.80 * (math.sin(math.pi * min(1, (v * 0.98 + 0.02)) ** 0.62)) ** 0.72 * (1 - 0.42 * v) if v < 1 else 0

    def bend(z):
        return 0.10 * (z) ** 2 * 0.55

    def f(u, v):
        r = rad(v)
        z = (v - 0.5) * H
        return (r * math.cos(u) + bend(z), r * math.sin(u) * 1.0, z)

    body = lathe("b", f, pur, nv=110, attr=lambda u, v: 0.15 + 0.7 * v)
    g = green("cap", [(0.3, "#3f6d25"), (0.55, "#5e8f35"), (0.8, "#8bb04f")])
    parts = []
    vs, fs = [], []
    nu, nv = 80, 22
    for j in range(nv + 1):
        for i in range(nu):
            u = TAU * i / nu
            lobe = abs(math.cos(2.5 * u + 0.4)) ** 1.6
            reach = 0.13 + 0.17 * lobe
            v = 1 - reach * j / nv
            r = rad(min(v, 0.999)) * 1.0 + 0.035 + 0.05 * (j / nv) ** 4 * (1 - lobe)
            z = (v - 0.5) * H + (0.05 if j == 0 else 0.0)
            vs.append((r * math.cos(u) + bend(z), r * math.sin(u), z))
    fs = [(j * nu + i, (j + 1) * nu + i, (j + 1) * nu + (i + 1) % nu, j * nu + (i + 1) % nu) for j in range(nv) for i in range(nu)]
    cap = mesh("cap", vs, fs, g)
    m = cap.modifiers.new("t", "SOLIDIFY")
    m.thickness = 0.035
    parts.append(cap)
    b = bend(H / 2)
    parts.append(
        tube(
            "st",
            [(b - 0.01, 0, H / 2 - 0.12), (b + 0.03, 0.0, H / 2 + 0.1), (b + 0.1, 0.02, H / 2 + 0.34), (b + 0.24, 0.04, H / 2 + 0.58)],
            [0.17, 0.135, 0.115, 0.15],
            g,
        )
    )
    return join([body] + parts, "brinjal")


def carrot(seed=1, leaves=True):
    rng = random.Random(seed)
    H = 3.4
    m = Mat("carrot")
    base = m.ramp(m.noise(2.5, 4, (1, 1, 1.4)), [(0.3, "#e85d04"), (0.55, "#f57310"), (0.8, "#ff8c24")])
    rings = m.ramp(m.noise(5, 5, (0.35, 0.35, 5)), [(0.34, "#b8430a"), (0.44, "#ffffff")])
    m.color(m.mix(0.55, base, rings, "MULTIPLY"))
    m.set(
        Roughness=0.38, Coat_Weight=0.35, Coat_Roughness=0.2, Subsurface_Weight=0.15, Subsurface_Scale=0.15, Subsurface_Radius=(1, 0.4, 0.1)
    )
    m.bump(m.noise(6, 5, (0.3, 0.3, 6)), 0.5, 0.035)

    def f(u, v):
        z = (v - 0.55) * H
        tip = min(1, v / 0.05) ** 0.5
        r = (0.07 + 0.50 * v**0.62) * tip
        sh = max(0, (v - 0.93) / 0.07)
        r *= math.sqrt(max(0, 1 - sh**2.4 * 0.93))
        n = noise.noise(Vector((math.cos(u) * 0.8, math.sin(u) * 0.8, z * 1.6 + seed)))
        r *= 1 + 0.09 * n
        return (r * math.cos(u) + 0.05 * math.sin(z * 1.3 + seed), r * math.sin(u) + 0.04 * math.cos(z * 1.1), z - 0.05 * sh**3)

    body = lathe("b", f, m.m, nv=150)
    g = green("stalk", [(0.3, "#4f8f22"), (0.6, "#79b13a"), (0.8, "#a9cf62")])
    lf = green("frond", [(0.3, "#2b6d17"), (0.6, "#43932a"), (0.8, "#66b03c")])
    parts = []
    z = 0.45 * H - 0.06
    for k in range(9 if leaves else 7):
        a = TAU * k / 9 * 1.0 + rng.uniform(-0.3, 0.3)
        sp = rng.uniform(0.10, 0.42)
        L = rng.uniform(1.25, 1.9) if leaves else rng.uniform(0.25, 0.4)
        pts = []
        for i in range(12):
            t = i / 11
            rr = 0.05 + 0.09 * rng.random() * 0 + 0.07 + sp * t**1.6 * L
            pts.append(Vector((rr * math.cos(a), rr * math.sin(a), z + L * t * (1 - 0.18 * t * sp * 2))))
        parts.append(tube("s", pts, [0.05 * (1 - 0.75 * i / 11) for i in range(12)], g, 8))
        if leaves:
            vs, fs = [], []
            for i in range(3, 12):
                for _ in range(16):
                    t = rng.random()
                    p = pts[i - 1].lerp(pts[i], t)
                    ang = rng.random() * TAU
                    ln = (0.10 + 0.30 * math.sin(math.pi * min(1, (i - 2) / 9.5))) * rng.uniform(0.6, 1.1)
                    d = Vector((math.cos(ang), math.sin(ang), rng.uniform(0.1, 0.9))).normalized()
                    s = d.cross(Vector((0, 0, 1))).normalized()
                    for q in range(6):
                        c = p + d * ln * (q + 1) / 6
                        e = 0.055 * (1 - q / 8)
                        for sg in (-1, 1):
                            tip = c + (s * sg * 1.2 + d * 0.9).normalized() * e * 1.7
                            w = d * e * 0.42
                            o = len(vs)
                            vs += [c - w, tip, c + w]
                            fs.append((o, o + 1, o + 2))
                    o = len(vs)
                    vs += [p - s * 0.008, p + s * 0.008, p + d * ln]
                    fs.append((o, o + 1, o + 2))
            parts.append(mesh("lf", vs, fs, lf, smooth=False))
    return join([body] + parts, "carrot")


def capsicum(seed=1, stops=None, lob=4):
    rng = random.Random(seed)
    ph = rng.random() * TAU
    sk = skin(
        "capsicum",
        stops or [(0.25, "#1c5a12"), (0.5, "#2f7a1a"), (0.78, "#4f9a26")],
        rough=0.17,
        coat=1,
        sss=0.08,
        noise_scale=1.2,
        bump=0.02,
        bscale=22,
        sssc=(0.4, 1, 0.2),
    )

    def f(u, v):
        th = math.pi * v
        r = math.sin(th) ** 0.62 * (0.80 + 0.24 * v)
        z = -math.cos(th) * 1.12
        c = math.cos(lob * u + ph + 0.25 * math.sin(u))
        groove = (1 - c) / 2
        g = groove**3.2
        r *= 1 - g * (0.16 + 0.14 * abs(v - 0.5) * 2) + 0.03 * math.cos(u + ph)
        top = max(0, (v - 0.74) / 0.26)
        bot = max(0, (0.2 - v) / 0.2)
        z -= 0.52 * top**2.0 * (1 - 0.0 * g)
        z += 0.22 * top**1 * (1 - top) * 3 * (1 - g) * 0.5
        z += 0.26 * bot**1.8
        z -= (1 - g) * 0.05 * bot
        return (r * math.cos(u), r * math.sin(u), z)

    body = lathe("b", f, sk, nu=160, nv=110)
    g = green("pst", [(0.3, "#4a8420"), (0.55, "#69a233"), (0.8, "#93bf57")])
    z = f(0, 1)[2]
    vs, fs = [], []
    nu, nv = 48, 8
    for j in range(nv + 1):
        for i in range(nu):
            u = TAU * i / nu
            r = (0.06 + 0.30 * j / nv) * (1 + 0.10 * math.cos(5 * u) * (j / nv))
            vs.append((r * math.cos(u), r * math.sin(u), z + 0.12 - 0.0 * r + 0.16 * (j / nv) ** 2 - 0.05 * (j == nv)))
    fs = [(j * nu + i, (j + 1) * nu + i, (j + 1) * nu + (i + 1) % nu, j * nu + (i + 1) % nu) for j in range(nv) for i in range(nu)]
    d = mesh("disc", vs, fs, g)
    m = d.modifiers.new("t", "SOLIDIFY")
    m.thickness = 0.06
    st = tube(
        "st",
        [(0, 0, z + 0.05), (0.0, 0.0, z + 0.28), (0.05, 0.02, z + 0.58), (0.17, 0.05, z + 0.88), (0.33, 0.08, z + 1.08)],
        [0.17, 0.115, 0.1, 0.105, 0.15],
        g,
        16,
    )
    return join([body, d, st], "capsicum")


def chilli(seed=1, stops=None):
    rng = random.Random(seed)
    sk = skin(
        "chilli",
        stops or [(0.2, "#256d12"), (0.5, "#3c8c1c"), (0.8, "#63ad2c")],
        rough=0.18,
        coat=1,
        sss=0.08,
        noise_scale=1.5,
        bump=0.02,
        bscale=18,
        sssc=(0.4, 1, 0.2),
    )
    H = 3.2
    b = rng.uniform(0.10, 0.26)

    def f(u, v):
        z = (v - 0.5) * H
        r = 0.26 * (min(1, v / 0.98) ** 0.55) * (1 if v < 0.93 else math.sqrt(max(0, 1 - ((v - 0.93) / 0.07) ** 2 * 0.85)))
        r *= 1 + 0.05 * noise.noise(Vector((math.cos(u), math.sin(u), z * 2 + seed)))
        return (r * math.cos(u) + b * (z - 0.3) ** 2 * 0.6, r * math.sin(u) + 0.05 * math.sin(z * 2 + seed), z)

    body = lathe("b", f, sk, nu=40, nv=80)
    g = green("cst")
    x = b * (H / 2 - 0.3) ** 2 * 0.6
    h = H / 2
    cap = tube(
        "c", [(x - 0.02, 0, h - 0.16), (x, 0, h - 0.05), (x + 0.02, 0, h + 0.05), (x + 0.05, 0, h + 0.14)], [0.27, 0.25, 0.14, 0.07], g
    )
    st = tube("st", [(x + 0.03, 0, h + 0.05), (x + 0.1, 0, h + 0.35), (x + 0.24, 0.02, h + 0.7)], [0.065, 0.05, 0.075], g)
    return join([body, cap, st], "chilli")


def onion(seed=1):
    rng = random.Random(seed)
    m = Mat("onion")
    f1 = m.noise(3.2, 6, (5, 5, 0.10))
    c = m.ramp(f1, [(0.3, "#5f1233"), (0.5, "#8c2450"), (0.68, "#b8527a"), (0.8, "#d98fa8")])
    t = m.ramp(m.attr("t"), [(0.0, "#c9a27c"), (0.10, "#ffffff"), (0.86, "#ffffff"), (0.97, "#c79a62")])
    m.color(m.mix(0.9, c, t, "MULTIPLY"))
    m.set(Roughness=0.32, Coat_Weight=0.4, Coat_Roughness=0.2, Subsurface_Weight=0.08, Subsurface_Scale=0.12, Sheen_Weight=0.1)
    m.bump(m.noise(7, 4, (3.4, 3.4, 0.12)), 0.25, 0.02)

    def f(u, v):
        th = math.pi * v
        r = math.sin(th) ** 0.9
        z = -math.cos(th) * 0.86
        top = max(0, (v - 0.80) / 0.20)
        r = max(r, 0) * (1 - top * 0.35) + 0.11 * top
        z += 0.50 * top**1.7
        w = 1 + 0.012 * math.sin(9 * u + seed)
        return (r * w * math.cos(u) * (1 + 0.1 * 0), r * w * math.sin(u), z)

    body = lathe("b", f, m.m, attr=lambda u, v: v, nv=90)
    dry = skin("dry", [(0.3, "#8a6236"), (0.7, "#c9a068")], rough=0.8, coat=0, sss=0, bump=0.4, bscale=20, stretch=(3, 3, 0.3))
    parts = []
    for k in range(6):
        a = rng.random() * TAU
        parts.append(
            tube(
                "d",
                [
                    (0.07 * math.cos(a), 0.07 * math.sin(a), 1.3),
                    (0.09 * math.cos(a), 0.09 * math.sin(a), 1.48),
                    (0.17 * math.cos(a), 0.17 * math.sin(a), 1.48 + rng.uniform(0.1, 0.28)),
                ],
                [0.06, 0.035, 0.012],
                dry,
                6,
            )
        )
    for k in range(26):
        a = rng.random() * TAU
        r = rng.uniform(0.02, 0.13)
        parts.append(
            tube(
                "r",
                [
                    (r * math.cos(a) * 0.6, r * math.sin(a) * 0.6, -0.84),
                    (r * 1.3 * math.cos(a), r * 1.3 * math.sin(a), -0.93),
                    (r * 2.2 * math.cos(a), r * 2.2 * math.sin(a), -0.98 - rng.random() * 0.08),
                ],
                [0.014, 0.011, 0.005],
                dry,
                5,
            )
        )
    return join([body] + parts, "onion")


def potato(seed=1):
    sk = skin(
        "potato",
        [(0.25, "#a87434"), (0.5, "#c79651"), (0.78, "#ddb475")],
        rough=0.62,
        coat=0.05,
        sss=0.1,
        noise_scale=3,
        bump=0.35,
        bscale=16,
        speck=(26, 0.66, "#7d5324"),
        sssc=(1, 0.7, 0.4),
    )
    o = Vector((seed * 7.1, seed * 3.3, 0))

    def f(u, v):
        th = math.pi * v
        d = Vector((math.sin(th) * math.cos(u), math.sin(th) * math.sin(u), -math.cos(th)))
        k = 1 + 0.16 * noise.noise(d * 0.9 + o) + 0.025 * noise.noise(d * 2.6 + o)
        for e in range(6):
            c = Vector(
                (noise.noise(o + Vector((e, 0, 1.7))), noise.noise(o + Vector((e, 5.1, 0))), noise.noise(o + Vector((3.3, e, 0))))
            ).normalized()
            k -= 0.05 * math.exp(-(((d - c).length / 0.11) ** 2))
        return (d.x * k * 0.86, d.y * k * 0.80, d.z * k * 1.2)

    return lathe("potato", f, sk)


def mango(seed=1):
    m = Mat("mango")
    c = m.ramp(m.attr("t"), [(0.0, "#f7a80d"), (0.45, "#fbb416"), (0.75, "#f5841b"), (1, "#dd4a1f")])
    s = m.ramp(m.noise(34, 2), [(0.68, "#000000"), (0.74, "#ffffff")])
    m.color(m.mix(m.mix(0.4, "#000000", s), c, "#ffd97a"))
    m.set(Roughness=0.3, Coat_Weight=0.4, Coat_Roughness=0.18, Subsurface_Weight=0.15, Subsurface_Scale=0.2)
    m.bump(m.noise(70, 2), 0.04)

    def f(u, v):
        th = math.pi * v
        r = math.sin(th) ** 0.92
        z = -math.cos(th) * 1.22
        x = r * 0.92 * math.cos(u) + 0.20 * math.sin(z * 1.25) - 0.16 * max(0, -z) ** 2
        return (x, r * 0.74 * math.sin(u), z)

    body = lathe("b", f, m.m, attr=lambda u, v: max(0, min(1, 0.12 + 0.75 * v**1.3 + 0.28 * math.cos(u - 0.6) * math.sin(math.pi * v))))
    st = tube(
        "st",
        [(0.18, 0, 1.17), (0.19, 0, 1.3), (0.22, 0, 1.42)],
        [0.075, 0.05, 0.055],
        skin("ms", [(0.3, "#5c4526"), (0.7, "#8d7040")], rough=0.8, coat=0, sss=0),
    )
    return join([body, st], "mango")


CROPS = dict(tomato=tomato, brinjal=brinjal, carrot=carrot, capsicum=capsicum, chilli=chilli, onion=onion, potato=potato, mango=mango)


# ---- light and camera ----
def area(loc, target, size, power, color=(1, 1, 1), sy=None):
    d = bpy.data.lights.new("a", "AREA")
    d.energy = power
    d.size = size
    d.color = color
    if sy:
        d.shape = "RECTANGLE"
        d.size_y = sy
    o = bpy.data.objects.new("a", d)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(o)
    return o


def world(color="#ffffff", s=0.5):
    w = bpy.data.worlds.new("w")
    bpy.context.scene.world = w
    w.use_nodes = True
    b = w.node_tree.nodes.get("Background") or w.node_tree.nodes.new("ShaderNodeBackground")
    b.inputs[0].default_value = lin(color)
    b.inputs[1].default_value = s


def camera(loc, target, lens=70):
    c = bpy.data.cameras.new("c")
    c.lens = lens
    o = bpy.data.objects.new("c", c)
    bpy.context.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = o
    return o


def studio(k=1.0):
    world("#eef2ff", 0.55 * k)
    area((-4.5, -4.5, 5), (0, 0, 0), 3.2, 620 * k, (1, 0.97, 0.92))
    area((5, -2, 1.5), (0, 0, 0), 1.2, 210 * k, (1, 1, 1), 5)
    area((1.5, 5, 4), (0, 0, 0.3), 3, 520 * k, (1, 0.98, 0.95))


def render(path):
    s = bpy.context.scene
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
