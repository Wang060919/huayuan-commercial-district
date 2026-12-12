"""Bake a view-independent diffuse illumination field, sampled on the actual surfaces.
Open a disposable copy of the packed scene. The authored .blend is never overwritten.
An aggregate mesh avoids hundreds of per-object BVH rebuilds and preserves per-vertex UVs.
"""

import bpy, os, sys, time
from pathlib import Path
import numpy as np

sys.dont_write_bytecode = True
base = Path(__file__).resolve().parent
sys.path.insert(0, str(base))
from render import device

s = bpy.context.scene
started = time.monotonic()
out = Path(os.environ.get("BAKE", base.parent / "模型" / "lighting.npz"))


def info(*message):
    print(round(time.monotonic() - started, 2), *message, flush=True)


print("device", device(), flush=True)
s.cycles.samples = int(os.environ.get("SAMPLES", "32"))
s.cycles.use_adaptive_sampling = False
s.cycles.use_denoising = False
s.cycles.max_bounces = 5
s.cycles.diffuse_bounces = 3
s.cycles.glossy_bounces = 2
s.cycles.sample_clamp_indirect = 5.5
s.render.bake.target = "VERTEX_COLORS"
s.render.bake.use_clear = True
bpy.ops.object.select_all(action="DESELECT")
names = []
counts = []
probes = []
# Isolate window transmission, allow full energy for metallic surfaces on this pass.
for mat in bpy.data.materials:
    if not mat.node_tree:
        continue
    bs = mat.node_tree.nodes.get("Principled BSDF")
    if not bs:
        continue
    if mat.get("metal", 0) > 0.21:
        bs.inputs["Metallic"].default_value = 0.13
    if mat.get("bump", 0):
        for link in list(bs.inputs["Normal"].links):
            mat.node_tree.links.remove(link)
for ob in s.objects:
    if ob.type != "MESH":
        continue
    if ob.data.materials[0].get("alpha", 1) < 1:
        ob.hide_render = True
        continue
    if not names:
        bpy.context.view_layer.objects.active = ob
    names.append(ob.name)
    counts.append(len(ob.data.vertices))
    probes.append(ob.data.vertices[0].co[:])
    ob.select_set(True)
info("joining", len(names), "objects", sum(counts), "points")
bpy.ops.object.join()
mesh = bpy.context.view_layer.objects.active.data
if len(mesh.vertices) != sum(counts):
    raise RuntimeError("lost vertices")
offsets = np.r_[0, np.cumsum(counts)]
coords = np.empty(len(mesh.vertices) * 3, dtype=np.float32)
mesh.vertices.foreach_get("co", coords)
coords = coords.reshape(-1, 3)
if not np.allclose(coords[offsets[:-1]], probes):
    raise RuntimeError("join order changed")
domain = os.environ.get("DOMAIN", "POINT")
attr = mesh.color_attributes.new(name="Irradiance", type="FLOAT_COLOR", domain=domain)
mesh.color_attributes.active_color = attr
info("baking", len(attr.data), "elements at", s.cycles.samples, "samples")
result = bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, target="VERTEX_COLORS")
if "FINISHED" not in result:
    raise RuntimeError(result)
values = np.empty(len(attr.data) * 4, dtype=np.float32)
attr.data.foreach_get("color", values)
values = values.reshape(-1, 4)[:, :3]
if domain == "CORNER":
    ids = np.empty(len(mesh.loops), dtype=np.int32)
    mesh.loops.foreach_get("vertex_index", ids)
    denom = np.maximum(np.bincount(ids, minlength=len(mesh.vertices)), 1)
    values = np.stack(
        [np.bincount(ids, values[:, i], minlength=len(mesh.vertices)) / denom for i in range(3)], axis=1
    )
values = np.maximum(np.nan_to_num(values), 0)
info("baked", np.percentile(values, [0.1, 1, 10, 25, 50, 75, 90, 99, 99.9]))
for i, name in enumerate(names):
    if name.startswith(("01 ", "10 ", "19 ", "21 ")) and counts[i] > 160:
        info(name, counts[i], np.round(np.percentile(values[offsets[i] : offsets[i + 1]], [10, 50, 80, 95]), 2))
np.savez(out, names=names, offsets=offsets, coords=coords, lighting=values.astype(np.float32))
info("S03_BAKE_OK", out)
