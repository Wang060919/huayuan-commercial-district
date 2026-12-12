"""Low-frequency, six-lobe irradiance probes for turned shapes and contact edges.
Bake in a disposable scene. Probes do not cast shadows and are not exported.
"""

import numpy as np, os
from pathlib import Path


def bake_probes(out):
    import bpy, time
    from render import device

    s = bpy.context.scene
    print("device", device(), flush=True)
    s.cycles.samples = int(os.environ.get("PROBE_SAMPLES", "256"))
    s.cycles.use_adaptive_sampling = False
    s.cycles.use_denoising = False
    s.cycles.max_bounces = 5
    s.cycles.diffuse_bounces = 3
    s.cycles.glossy_bounces = 2
    s.cycles.sample_clamp_indirect = 5.5
    s.render.bake.target = "VERTEX_COLORS"
    s.render.bake.use_clear = True
    bpy.ops.object.select_all(action="DESELECT")
    started = time.monotonic()
    xyz = np.array([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], dtype=np.float32)
    # Eight triangles make a six-vertex octahedron at each point.
    tri = np.array(
        [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [0, 5, 2], [2, 5, 1], [1, 5, 3], [3, 5, 0]], np.int32
    )
    zones = [
        ([-4.627, -0.302, 0.048], [0.132, 0.132, 0.122], [71, 74, 29]),
        ([-11.597, -8.761, 0.069], [0.264, 0.242, 0.189], [89, 38, 21]),
    ]
    blocks = []
    for origin, step, shape in zones:
        p = np.moveaxis(np.indices(shape, dtype=np.float32), 0, 3) * step + origin
        blocks.append(p.reshape(-1, 3))
    centers = np.concatenate(blocks)
    n = len(centers)
    coords = centers[:, None, :] + xyz[None, :, :] * 0.0012
    tris = tri[None, :, :] + (np.arange(n, dtype=np.int32) * 6)[:, None, None]
    print("probe positions", n, flush=True)
    mesh = bpy.data.meshes.new("GI")
    mesh.vertices.add(n * 6)
    mesh.vertices.foreach_set("co", coords.astype(np.float32).ravel())
    mesh.loops.add(n * 24)
    mesh.polygons.add(n * 8)
    mesh.loops.foreach_set("vertex_index", tris.ravel())
    mesh.polygons.foreach_set("loop_start", np.arange(n * 8, dtype=np.int32) * 3)
    mesh.polygons.foreach_set("use_smooth", np.ones(n * 8, dtype=bool))
    mesh.update(calc_edges=True)
    mat = bpy.data.materials.new("Lambert")
    mat.use_nodes = True
    mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (1, 1, 1, 1)
    mesh.materials.append(mat)
    ob = bpy.data.objects.new("Probes", mesh)
    s.collection.objects.link(ob)
    ob.visible_shadow = False
    ob.visible_diffuse = False
    ob.visible_glossy = False
    ob.visible_camera = False
    ob.visible_transmission = False
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    attr = mesh.color_attributes.new(name="Irradiance", type="FLOAT_COLOR", domain="POINT")
    mesh.color_attributes.active_color = attr
    result = bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, target="VERTEX_COLORS")
    if "FINISHED" not in result:
        raise RuntimeError(result)
    values = np.empty(n * 6 * 4, dtype=np.float32)
    attr.data.foreach_get("color", values)
    values = values.reshape(n, 6, 4)[:, :, :3]
    print("percentiles", np.percentile(values, [1, 5, 25, 50, 75, 95, 99]))
    print("centre", values[np.argmin(np.linalg.norm(centers - [0, 3.5, 1.2], axis=1))])
    np.savez(out, zones=zones, values=values)
    print("S03_PROBES_OK", round(time.monotonic() - started, 2), flush=True)


if __name__ == "__main__":
    import sys

    sys.dont_write_bytecode = True
    here = Path(__file__).resolve().parent
    sys.path.insert(0, str(here))
    bake_probes(Path(os.environ.get("PROBES", here.parent / "模型" / "probes.npz")))


class ProbeField:
    def __init__(self, path):
        self.grids = []
        with np.load(path, allow_pickle=False) as data:
            values = np.nan_to_num(data["values"]).clip(0.0, 10.0)
            start = 0
            for org, scale, dims in data["zones"]:
                dims = dims.astype(int)
                end = start + int(np.prod(dims))
                field = values[start:end].reshape(*dims, 6, 3)
                quality = np.clip(field.mean(axis=(3, 4)) / 0.18, 0.0, 1.0)
                self.grids.append((org, scale, dims, field, quality))
                start = end

    def query(self, pts, normals):
        result = np.empty_like(pts)
        for zone, (org, scale, dims, field, quality) in enumerate(self.grids):
            ids = np.flatnonzero((pts[:, 1] < -0.19) == bool(zone))
            if not len(ids):
                continue
            n = normals[ids]
            coord = np.clip((pts[ids] + n * 0.052 - org) / scale, 0.0, dims - 1.001)
            cell = coord.astype(np.int32)
            frac = coord - cell
            val = np.zeros((len(n), 6, 3), np.float32)
            total = np.zeros(len(n), np.float32)
            for delta in [(x, y, z) for x in (0, 1) for y in (0, 1) for z in (0, 1)]:
                index = tuple((cell + delta).T)
                w = np.prod(np.where(delta, frac, 1.0 - frac), axis=1) * quality[index]
                val += w[:, None, None] * field[index]
                total += w
            val /= np.maximum(total[:, None, None], 0.014)
            lobes = np.stack([np.maximum(n, 0.0), np.maximum(-n, 0.0)], axis=2).reshape(len(n), 6) ** 2
            indirect = np.einsum("ij,ijk->ik", lobes, val)
            bounce = 0.84 * indirect + 0.16 * val.mean(axis=1)
            result[ids] = np.where(total[:, None] > 0.03, bounce, [0.32, 0.23, 0.15])
        return result

    def combine(self, ob, mat, pts, normals, samples):
        # Thin overlapping details have both boundary vertices inside their joints.
        # Recover only the missing low-frequency term; retain the directional bake
        # for the floor, plaster, tabletops and other broad surfaces.
        field = self.query(pts, normals)
        actor = bool(ob.get("actor"))
        group = int(ob.get("part")[:2])
        tex = mat.get("tex", "")
        blend = 0.122
        if actor:
            blend = 0.59
        if mat.name in ("暖肤色", "肤色", "暖颊"):
            blend = 0.81
        if mat.name in ("蒸笼竹篾", "发丝不锈钢", "抛光铬", "哑光铜", "香槟拉丝金", "深古铜"):
            blend = 0.38
        if mat.name in ("琴叶榕", "叶芽", "叶背", "南天竹红果"):
            blend = 0.59
        if group in [1, 2] or "mural" in tex:
            blend = 0.018
        strength = np.full((len(samples), 1), blend, np.float32)
        if group in [21, 22, 23, 24, 25] and tex.endswith(("walnut.jpg", "elm.jpg")):
            strength[:, 0] = np.where(pts[:, 2] < 0.701, 0.52, 0.13)
        direct = samples.mean(axis=1, keepdims=True)
        power = field.mean(axis=1, keepdims=True)
        repair = np.clip(1.0 - direct / np.maximum(power * 0.475, 0.06), 0, 1)
        if group not in (1, 2):
            strength = np.maximum(strength, repair * (0.84 if actor else 0.54))
        lighting = samples * (1.0 - strength) + field * strength
        return lighting.clip([0.064, 0.049, 0.041], 13.0)
