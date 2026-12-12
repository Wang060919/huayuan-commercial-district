"""Pack the visible meshes to self-contained glTF 2.0.

Each Blender mesh is a batch with shared material and one UV and normal per vertex.
The portable GLB is standard PBR. COLOR_0 encodes soft, per-channel illumination as
irradiance / (irradiance + 1) so generic viewers keep the tint and contact shadows.
The included viewer decodes the full range before adding view-dependent reflections.
"""

import os, sys, struct, json, time
from pathlib import Path
from collections import OrderedDict
import bpy
import numpy as np

sys.dont_write_bytecode = True
base = Path(__file__).resolve().parent
out = Path(os.environ.get("GLB", base.parent / "模型" / "正弘B1暖食店.glb"))
lighting = Path(os.environ.get("BAKE", base.parent / "模型" / "lighting.npz"))
artcache = Path(os.environ.get("ARTCACHE", base / "swatches"))
s = bpy.context.scene
with np.load(lighting, allow_pickle=False) as archive:
    names, offsets, coords, baked = [archive[key] for key in ("names", "offsets", "coords", "lighting")]
byname = {str(name): slice(a, b) for name, a, b in zip(names, offsets, offsets[1:])}
sys.path.insert(0, str(base))
from irradiance import ProbeField

field = ProbeField(Path(os.environ.get("PROBES", lighting.with_name("probes.npz"))))
g = {
    "asset": {"version": "2.0", "generator": "TwinFlow / S03 / Blender Cycles"},
    "scene": 0,
    "scenes": [
        {
            "name": s.name,
            "nodes": [],
            "extras": {
                "merchantId": "S03",
                "layer": "B1",
                "metersPerUnit": 1,
                "colorEncoding": "irradiance/(1+irradiance)",
                "tables": 5,
                "seats": 14,
                "districtAnchor": [175, -3.8, -735],
                "illustrativeLayout": True,
            },
        }
    ],
    "nodes": [],
    "meshes": [],
    "materials": [],
    "textures": [],
    "images": [],
    "accessors": [],
    "bufferViews": [],
    "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}],
}
buf = bytearray()


def binary(data, target=None):
    while len(buf) % 4:
        buf.append(0)
    view = {"buffer": 0, "byteOffset": len(buf), "byteLength": len(data)}
    if target:
        view["target"] = target
    buf.extend(data)
    g["bufferViews"].append(view)
    return len(g["bufferViews"]) - 1


def attrib(data, ctype, width, *, bounds=False, normalize=False, target=34962):
    view = binary(data.tobytes(), target)
    a = {
        "componentType": ctype,
        "count": data.size // width,
        "type": ["", "SCALAR", "VEC2", "VEC3", "VEC4"][width],
        "bufferView": view,
    }
    if bounds:
        a["min"] = data.min(axis=0).tolist()
        a["max"] = data.max(axis=0).tolist()
    if normalize:
        a["normalized"] = True
    g["accessors"].append(a)
    return len(g["accessors"]) - 1


textures = {}


def texture(rel):
    if rel not in textures:
        path = base / rel
        if path.suffix == ".png":
            path = artcache / (path.stem + ".jpg")
        data = path.read_bytes()
        i = len(g["textures"])
        g["images"].append({"name": path.stem, "mimeType": "image/jpeg", "bufferView": binary(data)})
        g["textures"].append({"source": i, "sampler": 0})
        textures[rel] = i
    return {"index": textures[rel]}


material_indices = {}


def material(m):
    if m.name in material_indices:
        return material_indices[m.name]
    col = list(m["base"])
    clamp = lambda v: max(0.0, min(1.0, v))
    alpha = m["alpha"]
    p = {
        "baseColorFactor": [clamp(c) for c in col] + [alpha],
        "metallicFactor": m["metal"],
        "roughnessFactor": m["rough"],
    }
    a = {
        "name": m.name,
        "pbrMetallicRoughness": p,
        "doubleSided": True,
        "extras": {"bump": m["bump"], "intensity": float(m["glow"]), "gain": max(1, max(col))},
    }
    if m.get("tex"):
        p["baseColorTexture"] = texture(m["tex"])
    if m.get("glow", 0) > 0:
        a["emissiveFactor"] = [clamp(c) for c in col]
        if m.get("tex"):
            a["emissiveTexture"] = texture(m["tex"])
        a["extensions"] = {"KHR_materials_emissive_strength": {"emissiveStrength": m["glow"]}}
        g["extensionsUsed"] = ["KHR_materials_emissive_strength"]
    if alpha < 1:
        a["alphaMode"] = "BLEND"
    material_indices[m.name] = len(g["materials"])
    g["materials"].append(a)
    return material_indices[m.name]


def read(seq, prop, n, kind=np.float32):
    arr = np.empty(len(seq) * n, dtype=kind)
    seq.foreach_get(prop, arr)
    return arr.reshape(-1, n) if n > 1 else arr


def gl_axes(array):
    out = array[:, [0, 2, 1]].copy()
    out[:, 2] *= -1
    return out


def make_primitive(ob):
    mesh = ob.data
    m = mesh.materials[0]
    points = read(mesh.vertices, "co", 3)
    n = len(points)
    loops = read(mesh.loops, "vertex_index", 1, np.int32)
    vec = read(mesh.corner_normals, "vector", 3)
    normals = np.zeros((n, 3), np.float32)
    normals[loops] = vec
    invalid = np.linalg.norm(normals, axis=1) < 0.001
    normals[invalid] = [0, 0, 1]
    normals = np.round(normals * 2048) / 2048
    normals /= np.linalg.norm(normals, axis=1)[:, None]
    mesh.calc_loop_triangles()
    tris = read(mesh.loop_triangles, "vertices", 3, np.int32)
    idx = np.uint16 if n <= 65535 else np.uint32
    if m.get("alpha", 1) < 1:
        values = np.full((n, 3), 0.85, np.float32)
    else:
        sl = byname[ob.name]
        if not np.allclose(coords[sl], points, atol=0.000001):
            raise ValueError("Stale light cache for " + ob.name)
        values = field.combine(ob, m, points, normals, baked[sl])
    # At sub-pixel details keep the occlusion but reduce the energy of isolated outliers.
    values = np.clip(values, 0, 15)
    colors = np.full((n, 4), 255, np.uint8)
    colors[:, :3] = np.round(255 * values / (values + 1.0)).astype(np.uint8)
    attr = {
        "POSITION": attrib(np.round(gl_axes(points) * 65536) / 65536, 5126, 3, bounds=True),
        "NORMAL": attrib(gl_axes(normals), 5126, 3),
        "COLOR_0": attrib(colors, 5121, 4, normalize=True),
    }
    if m.get("tex"):
        uvs = np.zeros((n, 2), np.float32)
        uvs[loops] = read(mesh.uv_layers.active.data, "uv", 2)
        uvs[:, 1] = 1 - uvs[:, 1]
        attr["TEXCOORD_0"] = attrib(np.round(uvs * 65536) / 65536, 5126, 2)
    return {
        "attributes": attr,
        "indices": attrib(tris.astype(idx), 5123 if idx == np.uint16 else 5125, 1, target=34963),
        "material": material(m),
    }


parts = OrderedDict()
for ob in s.objects:
    if ob.type != "MESH":
        continue
    part = ob["part"]
    if part not in parts:
        parts[part] = []
    parts[part].append(ob)
for part, obs in parts.items():
    n = len(g["nodes"])
    extras = {k: v for k, v in obs[0].items() if isinstance(v, (str, int, float, bool))}
    g["scenes"][0]["nodes"].append(n)
    g["nodes"].append({"name": part, "mesh": n, "extras": extras})
    g["meshes"].append({"name": part, "primitives": [make_primitive(ob) for ob in obs]})
g["buffers"] = [{"byteLength": len(buf)}]
while len(buf) % 4:
    buf.append(0)
header = bytearray(json.dumps(g, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8"))
while len(header) % 4:
    header.append(32)
with open(out, "wb") as stream:
    stream.write(struct.pack("<4s4I", b"glTF", 2, len(header) + len(buf) + 28, len(header), 0x4E4F534A))
    stream.write(header)
    stream.write(struct.pack("<2I", len(buf), 0x004E4942))
    stream.write(buf)
print(
    "S03_GLB_OK",
    out.stat().st_size,
    "bytes",
    len(g["nodes"]),
    "nodes",
    len(material_indices),
    "materials",
    len(textures),
    "textures",
    sum(a["count"] // 3 for a in g["accessors"] if a["type"] == "SCALAR"),
    "triangles",
    flush=True,
)
