"""Metric modelling toolkit for the Nuan Shi sample shop. Blender axes: X across the
shopfront, Y into the shop, Z up. Geometry is grouped by material within editable assemblies.
All forms have real thickness except printed graphics and the window membrane."""

import bpy, math, random, os, sys
from math import sin, cos, pi, tau, ceil, sqrt, atan2
from pathlib import Path
from mathutils import Vector, Matrix, Euler, Quaternion
from contextlib import contextmanager

HERE = Path(__file__).resolve().parent
SAMPLE = float(os.environ.get("S03_DENSITY", "1"))
rng = random.Random(60130)
clamp = lambda x, a=0, b=1: max(a, min(b, x))


def linear(hexvalue):
    if not isinstance(hexvalue, str):
        return tuple(hexvalue)

    def convert(s):
        v = int(s, 16) / 255
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4

    return tuple(convert(hexvalue[i : i + 2]) for i in [0, 2, 4])


def material(name, col, rough=0.5, metal=0.0, tex=None, span=(1.0, 1.0), glow=0.0, alpha=1.0, bump=0.0, tint=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tr = mat.node_tree
    bs = tr.nodes.get("Principled BSDF")
    color = [v * tint for v in linear(col)]
    mat.diffuse_color = (*color, alpha)
    mat.roughness = rough
    mat.metallic = metal
    bs.inputs["Base Color"].default_value = (*color, 1.0)
    bs.inputs["Roughness"].default_value = rough
    bs.inputs["Metallic"].default_value = metal
    bs.inputs["Alpha"].default_value = alpha
    mat["base"] = color
    mat["rough"] = rough
    mat["metal"] = metal
    mat["alpha"] = alpha
    mat["glow"] = glow
    mat["bump"] = bump
    mat["span"] = list(span)
    if tex:
        path = HERE / ("art/" + tex + ".png" if tex in ("mural", "menu") else "swatches/" + tex + ".jpg")
        mat["tex"] = str(path.relative_to(HERE))
        image = tr.nodes.new("ShaderNodeTexImage")
        image.location = (-770, 240)
        image.image = bpy.data.images.load(str(path), check_existing=True)
        sock = image.outputs["Color"]
        if min(color) < 0.999:
            mul = tr.nodes.new("ShaderNodeMixRGB")
            mul.blend_type = "MULTIPLY"
            mul.inputs[0].default_value = 1.0
            mul.inputs[2].default_value = (*color, 1.0)
            mul.location = (-485, 220)
            tr.links.new(sock, mul.inputs[1])
            sock = mul.outputs[0]
        tr.links.new(sock, bs.inputs["Base Color"])
        if bump:
            bumpnode = tr.nodes.new("ShaderNodeBump")
            bumpnode.inputs["Strength"].default_value = 0.43
            bumpnode.inputs["Distance"].default_value = bump
            bumpnode.location = (-422, -140)
            tr.links.new(image.outputs["Color"], bumpnode.inputs["Height"])
            tr.links.new(bumpnode.outputs["Normal"], bs.inputs["Normal"])
    if glow:
        if tex:
            tr.links.new(sock, bs.inputs["Emission Color"])
        else:
            bs.inputs["Emission Color"].default_value = (*color, 1.0)
        bs.inputs["Emission Strength"].default_value = glow
    if alpha < 1:
        # Parallel shop glass is thin. Keep transparent shadows for the corridor.
        bs.inputs["Alpha"].default_value = 1
        mix = tr.nodes.new("ShaderNodeMixShader")
        mix.location = (420, 80)
        mix.inputs[0].default_value = alpha
        trans = tr.nodes.new("ShaderNodeBsdfTransparent")
        trans.location = (100, 380)
        tr.links.new(trans.outputs[0], mix.inputs[1])
        tr.links.new(bs.outputs[0], mix.inputs[2])
        tr.links.new(mix.outputs[0], tr.nodes.get("Material Output").inputs[0])
        tr.nodes.get("Material Output").location = (650, 80)
    return mat


class Batch:
    def __init__(self):
        self.pos = []
        self.faces = []
        self.uv = []
        self.norm = []
        self.obj = None


batches = {}
parts = {"Interior": {}}
group = "Interior"
xform = Matrix.Identity(4)


def assembly(name, **metadata):
    global group
    group = name
    parts.setdefault(name, {}).update(metadata)


@contextmanager
def frame(x=0.0, y=0.0, z=0.0, a=0.0, tilt=0.0, roll=0.0, rot=None):
    global xform
    old = xform
    m = Euler((tilt, roll, a), "XYZ").to_matrix() if rot is None else rot
    xform = old @ Matrix.Translation((x, y, z)) @ m.to_4x4()
    try:
        yield
    finally:
        xform = old


def add(mat, pts, faces, uv=None, normals=None):
    key = (group, mat)
    if key not in batches:
        batches[key] = Batch()
    batch = batches[key]
    offset = len(batch.pos)
    m = xform
    batch.pos.extend(tuple(m @ Vector(p)) for p in pts)
    batch.faces.extend(tuple(i + offset for i in face) for face in faces)
    batch.uv.extend(uv if uv is not None else [(0.0, 0.0)] * len(pts))
    if normals is None:
        batch.norm.extend([(0.0, 0.0, 0.0)] * len(pts))
    else:
        n = m.to_3x3()
        batch.norm.extend(tuple(n @ Vector(v)) for v in normals)


def finish():
    scene = bpy.context.scene
    for name, meta in parts.items():
        c = bpy.data.collections.new(name)
        scene.collection.children.link(c)
        for k, v in meta.items():
            c[k] = v
        for (g, mat), batch in batches.items():
            if g != name or not batch.faces:
                continue
            mesh = bpy.data.meshes.new(name + " · " + mat.name)
            mesh.from_pydata(batch.pos, [], batch.faces, shade_flat=False)
            mesh.update()
            mesh.materials.append(mat)
            import numpy as np

            loops = np.empty(len(mesh.loops), np.int32)
            mesh.loops.foreach_get("vertex_index", loops)
            uv = mesh.uv_layers.new(name="UVMap")
            uv.data.foreach_set("uv", np.asarray(batch.uv, dtype=np.float32)[loops].ravel())
            mesh.normals_split_custom_set_from_vertices(batch.norm)
            ob = bpy.data.objects.new(mesh.name, mesh)
            c.objects.link(ob)
            ob["part"] = name
            for k, v in meta.items():
                ob[k] = v
            if mat.get("alpha", 1) < 1:
                ob.visible_shadow = False
            if mat.get("glow", 0) > 0.0 and hasattr(mat, "cycles"):
                mat.cycles.emission_sampling = "NONE"
            batch.obj = ob
            batch.pos.clear()
            batch.faces.clear()
            batch.norm.clear()
            batch.uv.clear()
    bpy.context.view_layer.update()
    print(
        "Assembled",
        len(batches),
        "batches",
        sum(len(ob.data.vertices) for ob in scene.objects if ob.type == "MESH"),
        "verts",
        flush=True,
    )


def grid(n, m, flipped=False):
    for j in range(m):
        for i in range(n):
            k = j * (n + 1) + i
            yield (k, k + n + 1, k + n + 2, k + 1) if flipped else (k, k + 1, k + n + 2, k + n + 1)


def _steps(h, r, size, sides):
    n = 1 if size <= 0 else max(1, ceil((2 * h - 2 * r) * SAMPLE / size))
    a = [(-h + r) + (2 * h - 2 * r) * i / n for i in range(n + 1)]
    if r > 0:
        w = [h - r + r * math.tan(pi * 0.25 * (j + 1) / sides) for j in range(sides)]
        a = [-x for x in w[::-1]] + a + w
    return a


def box(x, y, z, w, d, h, mat, r=0.0, step=0.0, seg=1, show="xXyYzZ", grain=None):
    """Rounded rectangular solid. Planar faces may be sampled finely for baked illumination."""
    assert min(w, d, h) > 0, (w, d, h, group)
    r = min(r, 0.485 * min(w, d, h))
    half = [w * 0.5, d * 0.5, h * 0.5]
    coords = [_steps(v, r, step, seg) for v in half]
    sx, sy = mat["span"]
    base = (x, y, z)
    off1, off2 = rng.random(), rng.random()
    for axis in range(3):
        i = (axis + 1) % 3
        j = (axis + 2) % 3
        u, v = coords[i], coords[j]
        first = half[i] >= half[j] if grain not in (i, j) else grain == i
        for sign in [-1, 1]:
            if "xXyYzZ"[axis * 2 + int(sign > 0)] not in show:
                continue
            pts = []
            normals = []
            uv = []
            for b in v:
                for a in u:
                    vec = [0, 0, 0]
                    vec[i] = a
                    vec[j] = b
                    vec[axis] = half[axis] * sign
                    n = [0.0, 0.0, 0.0]
                    n[axis] = sign
                    if r > 0:
                        ca = clamp(a, -half[i] + r, half[i] - r)
                        cb = clamp(b, -half[j] + r, half[j] - r)
                        aa, bb = (a - ca) / r, (b - cb) / r
                        k = 1 / sqrt(1 + aa * aa + bb * bb)
                        n[i] = aa * k
                        n[j] = bb * k
                        n[axis] = k * sign
                        vec[i] = ca + r * n[i]
                        vec[j] = cb + r * n[j]
                        vec[axis] = sign * (half[axis] - r + r * k)
                    pts.append((x + vec[0], y + vec[1], z + vec[2]))
                    normals.append(n)
                    s, t = (a, b) if first else (b, a)
                    uv.append((off1 + s / sx, off2 + t / sy))
            add(mat, pts, grid(len(u) - 1, len(v) - 1, sign < 0), uv, normals)


def panel(x, y, z, w, h, mat, uv=(0, 0, 1, 1), step=0.14, curve=None):
    """Vertical art, UV lower-left to upper-right, visible from -Y."""
    nu = max(1, math.ceil(w * SAMPLE / step))
    nv = max(1, math.ceil(h * SAMPLE / step))
    pts = []
    st = []
    for j in range(nv + 1):
        for i in range(nu + 1):
            u = i / nu
            v = j / nv
            p = (x + w * (u - 0.5), y, z + h * (v - 0.5))
            pts.append(curve(p, u, v) if curve else p)
            st.append((uv[0] + u * (uv[2] - uv[0]), uv[1] + v * (uv[3] - uv[1])))
    add(mat, pts, grid(nu, nv), st)


def lathe(x, y, z, profile, mat, n=24, fold=0, flutes=0, sy=1.0, cap=False, arc=tau, phase=0.0):
    """A turned profile, in (radius,height) order from bottom to top on the exterior."""
    if len(profile) <= 9 and n < 62:
        rings = [profile[0]]
        for (x0, y0), (x1, y1) in zip(profile, profile[1:]):
            count = max(1, ceil(abs(y1 - y0) / 0.047))
            rings.extend((x0 + (x1 - x0) * i / count, y0 + (y1 - y0) * i / count) for i in range(1, count + 1))
        profile = rings
    pts = []
    st = []
    ns = []
    faces = []
    dist = 0
    sx, texY = mat["span"]
    for j, (r, h) in enumerate(profile):
        prev = profile[max(0, j - 1)]
        nxt = profile[min(j + 1, len(profile) - 1)]
        if j:
            dist += math.hypot(prev[0] - r, prev[1] - h)
        norm = Vector((nxt[1] - prev[1], prev[0] - nxt[0])).normalized()
        for i in range(n + 1):
            a = i * arc / n + phase
            c = cos(a)
            s = sin(a)
            factor = 1 + fold * cos(a * flutes)
            twist = -fold * flutes * sin(a * flutes) / factor
            pts.append((x + r * c * factor, y + sy * r * s * factor, z + h))
            ns.append(Vector((norm.x * (c + s * twist), norm.x * (s - c * twist) / sy, norm.y)).normalized())
            st.append((dist / sx, a * r / texY))
    faces = list(grid(n, len(profile) - 1))
    if cap:
        for idx, rev in [(0, True), ((len(profile) - 1) * (n + 1), False)]:
            q = len(pts)
            pts.extend(pts[idx : idx + n])
            st.extend((p[0] / sx, p[1] / texY) for p in pts[q : q + n])
            ns.extend([(0, 0, -1 if rev else 1)] * n)
            faces.append(tuple(range(q, q + n))[:: (-1 if rev else 1)])
    add(mat, pts, faces, st, ns)


def cylinder(x, y, z, r, h, mat, n=16, r2=None, bevel=0, sy=1.0):
    R = r if r2 == None else r2
    k = min(bevel, min(r, h, R) * 0.38)
    if k > 0:
        profile = [
            (r - k, -h / 2),
            (r - 0.26 * k, -h / 2 + 0.24 * k),
            (r, -h / 2 + k),
            (R, h / 2 - k),
            (R - 0.26 * k, h / 2 - 0.24 * k),
            (R - k, h / 2),
        ]
    else:
        profile = [(r, -h / 2), (R, h / 2)]
    lathe(x, y, z, profile, mat, n, cap=True, sy=sy)


def rod(a, b, r, mat, n=10, r2=None, bevel=0):
    d = Vector(b) - Vector(a)
    if d.length < 1e-7:
        return
    with frame(*((Vector(a) + Vector(b)) / 2), rot=d.to_track_quat("Z", "Y").to_matrix()):
        cylinder(0, 0, 0, r, d.length, mat, n, r2, bevel)


def pill(x, y, z, rx, ry, rz, mat, n=16, m=10):
    lathe(
        x,
        y,
        z,
        [(max(0.00001, rx * sin(pi * j / m)), -rz * cos(pi * j / m)) for j in range(m + 1)],
        mat,
        n,
        sy=ry / rx,
    )


def torus(x, y, z, r, tube, mat, n=28, k=6, sy=1.0):
    lathe(x, y, z, [(r + tube * cos(i * tau / k), tube * sin(i * tau / k)) for i in range(k + 1)], mat, n, sy=sy)


def path(pts, r, mat, n=7, radii=None):
    """Round section following a smooth polyline, using a parallel-transported frame."""
    pts = [Vector(p) for p in pts]
    up = None
    vs = []
    norm = []
    uv = []
    for j, p in enumerate(pts):
        tangent = (pts[min(len(pts) - 1, j + 1)] - pts[max(0, j - 1)]).normalized()
        if up is None:
            up = Vector((0, 0, 1)) if abs(tangent.z) < 0.95 else Vector((0, 1, 0))
        side = tangent.cross(up).normalized()
        up = side.cross(tangent).normalized()
        for i in range(n + 1):
            d = up * cos(tau * i / n) + side * sin(tau * i / n)
            rr = r if radii == None else radii[j]
            vs.append(p + rr * d)
            norm.append(d)
            uv.append((j * 0.07, i * 0.03 / n))
    add(mat, vs, grid(n, len(pts) - 1), uv, norm)


def cubic(p, q, r, s, n=12):
    a, b, c, d = (Vector(v) for v in (p, q, r, s))
    return [
        a * (1 - u) ** 3 + 3 * b * (1 - u) ** 2 * u + 3 * c * (1 - u) * u**2 + d * u**3
        for u in [i / n for i in range(n + 1)]
    ]


fonts = {}
fontpaths = {
    "serif": "/usr/share/fonts/adobe-source-han-serif/SourceHanSerifCN-Heavy.otf",
    "book": "/usr/share/fonts/adobe-source-han-serif/SourceHanSerifCN-Medium.otf",
    "sans": "/usr/share/fonts/adobe-source-han-sans/SourceHanSansCN-Medium.otf",
    "bold": "/usr/share/fonts/adobe-source-han-sans/SourceHanSansCN-Heavy.otf",
    "kai": str(Path.home() / ".local/share/fonts/fandol/FandolKai-Regular.otf"),
    "latin": "/usr/share/fonts/TTF/DejaVuSans.ttf",
}


def text(label, x, y, z, height, mat, font="sans", limit=None, depth=0.0007, tracking=1.0, resolution=2):
    if font not in fonts:
        fn = fontpaths[font]
        if not Path(fn).is_file():
            fn = fontpaths["serif" if font == "kai" else "bold"]
        fonts[font] = bpy.data.fonts.load(fn)
    curve = bpy.data.curves.new("Lettering", "FONT")
    curve.font = fonts[font]
    curve.body = label
    curve.extrude = 0.01 if depth > 0 else 0
    curve.space_character = tracking
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    curve.resolution_u = resolution
    ob = bpy.data.objects.new("Lettering", curve)
    # The local curve is evaluated directly. No font resource remains in the delivered mesh.
    m = ob.to_mesh()
    ps = [v.co.copy() for v in m.vertices]
    if not ps:
        raise RuntimeError("Font does not contain " + label)
    x0 = min(p.x for p in ps)
    x1 = max(p.x for p in ps)
    y0 = min(p.y for p in ps)
    y1 = max(p.y for p in ps)
    sz = height / (y1 - y0)
    w = sz if not limit else min(sz, limit / (x1 - x0))
    coords = [(x + (p.x - (x0 + x1) * 0.5) * w, y - p.z * depth * 50, z + (p.y - (y0 + y1) * 0.5) * sz) for p in ps]
    add(
        mat,
        coords,
        [p.vertices[:] for p in m.polygons],
        [(p.x, p.y) for p in ps],
        [tuple((v.normal.x, -v.normal.z, v.normal.y)) for v in m.vertices],
    )
    ob.to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.curves.remove(curve)


def light(name, pos, target, energy, size, color="fff0d8", width=None, kind="AREA", spread=120):
    s = bpy.context.scene
    ld = bpy.data.lights.new(name, kind)
    ld.energy = energy
    ld.color = linear(color)
    if kind == "AREA":
        ld.shape = "RECTANGLE" if width else "DISK"
        ld.size = size
        if width:
            ld.size_y = width
        ld.spread = math.radians(spread)
    elif kind == "SPOT":
        ld.spot_blend = 0.65
        ld.spot_size = math.radians(spread)
        ld.shadow_soft_size = size
    else:
        ld.shadow_soft_size = size
    ob = bpy.data.objects.new(name, ld)
    s.collection.objects.link(ob)
    ob.location = xform @ Vector(pos)
    if target is not None:
        ob.rotation_euler = ((xform @ Vector(target)) - ob.location).to_track_quat("-Z", "Y").to_euler()
    return ob
