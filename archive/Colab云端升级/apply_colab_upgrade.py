"""Integrate V2 Colab SDXL textures, local RTX 4060 high-density 2K AO/GI lightmaps,
and watertight/instanced Hunyuan3D hero assets into the non-destructive upgraded scene."""
import math
import re
import sys
import tempfile
import zipfile
from collections import deque
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
WORK_DIR = Path(__file__).resolve().parent
BLENDER_SRC = ROOT / "漫游源码" / "blender"
sys.dont_write_bytecode = True
sys.path.insert(0, str(BLENDER_SRC))

import glass_sculpture
from tangent_frames import complete_frames


def parse_args():
    if "--" not in sys.argv:
        raise ValueError("Pass -- <colab_upgrade_pack.zip> [output_dir] [--no-blend]")
    raw = sys.argv[sys.argv.index("--") + 1 :]
    save_blend = True
    positional = []
    for arg in raw:
        if arg == "--no-blend":
            save_blend = False
        else:
            positional.append(arg)
    if not positional or len(positional) > 2:
        raise ValueError("Usage: -- <colab_upgrade_pack.zip> [output_dir] [--no-blend]")
    pack_zip = Path(positional[0]).resolve()
    out_dir = Path(positional[1]).resolve() if len(positional) == 2 else ROOT
    return pack_zip, out_dir, save_blend


def replace_packed_image(img_name: str, src_path: Path, colorspace: str = "sRGB") -> bool:
    img = bpy.data.images.get(img_name)
    if img is None or not src_path.exists():
        return False
    if img.packed_file is not None:
        img.unpack(method="REMOVE")
    img.filepath = str(src_path)
    img.reload()
    img.colorspace_settings.name = colorspace
    img.pack()
    return True


def load_packed_image(src_path: Path, name: str, colorspace: str = "sRGB"):
    existing = bpy.data.images.get(name)
    if existing is not None:
        return existing
    img = bpy.data.images.load(str(src_path))
    img.name = name
    img.colorspace_settings.name = colorspace
    img.pack()
    return img


def get_or_create_gltf_settings_node(tree):
    from io_scene_gltf2.blender.com.material_helpers import create_settings_group, get_gltf_node_name

    group_name = get_gltf_node_name()
    group = bpy.data.node_groups.get(group_name) or create_settings_group(group_name)
    for node in tree.nodes:
        if node.type == "GROUP" and node.node_tree == group:
            return node
    node = tree.nodes.new("ShaderNodeGroup")
    node.node_tree = group
    return node


def clear_links_to(tree, socket):
    for link in list(tree.links):
        if link.to_socket == socket:
            tree.links.remove(link)


def upgrade_bank_stone_materials(stage: Path):
    limestone_pat = re.compile(r"灰白石灰石墙体|浅米灰浮雕石|斜面分缝石|柱廊凹墙石材")
    granite_pat = re.compile(r"暖灰基座花岗岩|蓝灰勒脚花岗岩|冷灰青花岗岩拱券石")

    sets = {}
    for stem in ("bank_limestone", "bank_granite"):
        albedo = stage / f"{stem}_albedo.jpg"
        normal = stage / f"{stem}_normal.jpg"
        orm = stage / f"{stem}_orm.png"
        if albedo.exists() and normal.exists() and orm.exists():
            sets[stem] = (
                load_packed_image(albedo, f"Colab_{stem}_albedo", "sRGB"),
                load_packed_image(normal, f"Colab_{stem}_normal", "Non-Color"),
                load_packed_image(orm, f"Colab_{stem}_orm", "Non-Color"),
            )
    if not sets:
        return 0

    upgraded = 0
    for mat in bpy.data.materials:
        if "Colab_bank" not in mat.name or not mat.node_tree:
            continue
        stem = "bank_limestone" if limestone_pat.search(mat.name) else ("bank_granite" if granite_pat.search(mat.name) else None)
        if not stem or stem not in sets:
            continue

        img_alb, img_nrm, img_orm = sets[stem]
        nt = mat.node_tree
        bs = nt.nodes.get("Principled BSDF")
        if bs is None:
            continue

        if "weather_base_color_linear" not in mat:
            mat["weather_base_color_linear"] = list(bs.inputs["Base Color"].default_value)

        tc = nt.nodes.new("ShaderNodeTexCoord")
        mapping = nt.nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = (0.45, 0.45, 1.0)
        nt.links.new(tc.outputs["UV"], mapping.inputs["Vector"])

        tex_alb = nt.nodes.new("ShaderNodeTexImage")
        tex_alb.image = img_alb
        nt.links.new(mapping.outputs["Vector"], tex_alb.inputs["Vector"])
        clear_links_to(nt, bs.inputs["Base Color"])
        nt.links.new(tex_alb.outputs["Color"], bs.inputs["Base Color"])

        tex_orm = nt.nodes.new("ShaderNodeTexImage")
        tex_orm.image = img_orm
        nt.links.new(mapping.outputs["Vector"], tex_orm.inputs["Vector"])
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(tex_orm.outputs["Color"], sep.inputs["Color"])
        clear_links_to(nt, bs.inputs["Roughness"])
        nt.links.new(sep.outputs["Green"], bs.inputs["Roughness"])

        tex_nrm = nt.nodes.new("ShaderNodeTexImage")
        tex_nrm.image = img_nrm
        nt.links.new(mapping.outputs["Vector"], tex_nrm.inputs["Vector"])
        nrm_node = nt.nodes.new("ShaderNodeNormalMap")
        nrm_node.inputs["Strength"].default_value = 0.26
        nt.links.new(tex_nrm.outputs["Color"], nrm_node.inputs["Color"])
        clear_links_to(nt, bs.inputs["Normal"])
        nt.links.new(nrm_node.outputs["Normal"], bs.inputs["Normal"])

        upgraded += 1
    return upgraded


def attach_ao_maps(stage: Path):
    ao_images = {}
    for grp in ("bank", "zhenghong", "guomao"):
        p = stage / f"{grp}_ao_2k.jpg"
        if not p.exists():
            p = stage / f"{grp}_ao_2k.png"
        if p.exists():
            ao_images[grp] = load_packed_image(p, f"Colab_{grp}_ao_2k", "Non-Color")

    attached = 0
    for mat in bpy.data.materials:
        match = re.search(r" · Colab_(bank|zhenghong|guomao)$", mat.name)
        if not match or not mat.node_tree:
            continue
        grp = match.group(1)
        ao_img = ao_images.get(grp)
        if not ao_img:
            continue

        nt = mat.node_tree
        settings = get_or_create_gltf_settings_node(nt)
        occ_socket = settings.inputs.get("Occlusion")
        if occ_socket is None:
            continue
        clear_links_to(nt, occ_socket)

        uv_node = nt.nodes.new("ShaderNodeUVMap")
        uv_node.uv_map = "ColabBakeUV"
        tex_ao = nt.nodes.new("ShaderNodeTexImage")
        tex_ao.image = ao_img
        nt.links.new(uv_node.outputs["UV"], tex_ao.inputs["Vector"])
        nt.links.new(tex_ao.outputs["Color"], occ_socket)
        attached += 1
    return attached


def fix_guomao_plaza_uvs():
    """Normalize UV0 / StreetSurfaceMeters to 2m world-space tiles on Guomao corner plazas."""
    fixed = 0
    obj1 = bpy.data.objects.get("国贸V4 · 街角广场 · 直边整铺与东西通道")
    if obj1 and obj1.type == "MESH" and obj1.data.uv_layers:
        mesh = obj1.data
        uv_layer = mesh.uv_layers[0]
        mw = obj1.matrix_world
        verts = mesh.vertices
        for poly in mesh.polygons:
            for li in poly.loop_indices:
                co = mw @ verts[mesh.loops[li].vertex_index].co
                uv_layer.data[li].uv = (co.x * 0.5, co.y * 0.5)
        mesh.update()
        fixed += 1

    obj2 = bpy.data.objects.get("新田360 · 街角入口 · 铺装和座凳")
    if obj2 and obj2.type == "MESH" and obj2.data.uv_layers:
        mesh = obj2.data
        uv_layer = mesh.uv_layers.get("StreetSurfaceMeters") or mesh.uv_layers[0]
        mw = obj2.matrix_world
        verts = mesh.vertices
        mats = mesh.materials
        paving_slots = {i for i, m in enumerate(mats) if m and "广场花岗岩" in m.name}
        for poly in mesh.polygons:
            if poly.material_index in paving_slots:
                for li in poly.loop_indices:
                    co = mw @ verts[mesh.loops[li].vertex_index].co
                    uv_layer.data[li].uv = (co.x * 0.5, co.y * 0.5)
        mesh.update()
        fixed += 1
    return fixed


def import_clean_glb_mesh(
    glb_path: Path,
    name: str,
    target_faces: int,
    voxel_div: int = 150,
    solidify_frac: float = 0.0,
    smooth_iters: int = 0,
):
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(glb_path))
    imported = [o for o in set(bpy.context.scene.objects) - before]
    bpy.context.view_layer.update()

    bm = bmesh.new()
    meshes = [o for o in imported if o.type == "MESH" and o.data and len(o.data.polygons) > 0]
    for o in meshes:
        mesh_copy = o.data.copy()
        mesh_copy.transform(o.matrix_world)
        bm.from_mesh(mesh_copy)
        bpy.data.meshes.remove(mesh_copy)

    for o in imported:
        data = o.data
        typ = o.type
        bpy.data.objects.remove(o, do_unlink=True)
        if data and not data.users and typ == "MESH":
            bpy.data.meshes.remove(data)

    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    out_mesh = bpy.data.meshes.new(name)
    bm.to_mesh(out_mesh)
    bm.free()
    out_mesh.polygons.foreach_set("use_smooth", [True] * len(out_mesh.polygons))
    out_mesh.update()

    temp_obj = bpy.data.objects.new(name, out_mesh)
    bpy.context.scene.collection.objects.link(temp_obj)

    if voxel_div and voxel_div > 0 and len(out_mesh.polygons) > 0:
        xs = [v.co.x for v in out_mesh.vertices]
        ys = [v.co.y for v in out_mesh.vertices]
        zs = [v.co.z for v in out_mesh.vertices]
        max_span = max(1e-3, max(max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)))
        if solidify_frac > 0.0:
            sol = temp_obj.modifiers.new(name="Solidify", type="SOLIDIFY")
            sol.thickness = max_span * float(solidify_frac)
            sol.offset = 0.0
            bpy.context.view_layer.objects.active = temp_obj
            bpy.ops.object.modifier_apply(modifier=sol.name)
        rem = temp_obj.modifiers.new(name="Remesh", type="REMESH")
        rem.mode = "VOXEL"
        rem.voxel_size = max_span / float(voxel_div)
        rem.use_smooth_shade = True
        bpy.context.view_layer.objects.active = temp_obj
        bpy.ops.object.modifier_apply(modifier=rem.name)
        if smooth_iters > 0:
            sm = temp_obj.modifiers.new(name="Smooth", type="SMOOTH")
            sm.factor = 0.5
            sm.iterations = int(smooth_iters)
            bpy.context.view_layer.objects.active = temp_obj
            bpy.ops.object.modifier_apply(modifier=sm.name)
        out_mesh = temp_obj.data

    if len(out_mesh.polygons) > target_faces > 0:
        mod = temp_obj.modifiers.new(name="Decimate", type="DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = max(0.001, target_faces / len(out_mesh.polygons))
        bpy.context.view_layer.objects.active = temp_obj
        bpy.ops.object.modifier_apply(modifier=mod.name)

    return temp_obj


def assign_box_uv_meters(mesh, uv_name="UV_Metres", scale=1.0):
    uv_layer = mesh.uv_layers.get(uv_name) or mesh.uv_layers.new(name=uv_name)
    verts = mesh.vertices
    for poly in mesh.polygons:
        n = poly.normal
        ax = 0 if abs(n.x) >= abs(n.y) and abs(n.x) >= abs(n.z) else (1 if abs(n.y) >= abs(n.z) else 2)
        for li in poly.loop_indices:
            co = verts[mesh.loops[li].vertex_index].co
            u, v = ((co.y, co.z) if ax == 0 else ((co.x, co.z) if ax == 1 else (co.x, co.y)))
            uv_layer.data[li].uv = (u * scale, v * scale)
    mesh.uv_layers.active = uv_layer
    uv_layer.active_render = True


def convex_hull_2d(points):
    pts = sorted({(round(float(x), 4), round(float(y), 4)) for x, y in points})
    if len(pts) <= 2:
        return pts

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

    lower, upper = [], []
    for p in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(p)
    for p in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(p)
    return lower[:-1] + upper[:-1]


def resample_ring_2d(hull, count=36, z_val=0.622):
    arr = np.array(hull, dtype=np.float64)
    closed = np.vstack([arr, arr[0]])
    dists = np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(closed, axis=0), axis=1))]
    if dists[-1] < 1e-4:
        ang = np.linspace(0, 2 * math.pi, count, endpoint=False)
        return np.column_stack([arr[0, 0] + 0.5 * np.cos(ang), arr[0, 1] + 0.5 * np.sin(ang), np.full(count, z_val)])
    samples = np.linspace(0.0, dists[-1], count, endpoint=False)
    xs = np.interp(samples, dists, closed[:, 0])
    ys = np.interp(samples, dists, closed[:, 1])
    return np.column_stack([xs, ys, np.full(count, z_val)])


def cluster_foot_rings(pts_xy, cell=0.22, min_pts=4):
    """Cluster 2D base footprint vertices into separate per-foot convex-hull collar rings."""
    if len(pts_xy) < min_pts:
        return []
    cells = {(int(math.floor(x / cell)), int(math.floor(y / cell))) for x, y in pts_xy}
    visited = set()
    cell_clusters = []
    for c in cells:
        if c in visited:
            continue
        q = deque([c])
        visited.add(c)
        comp = {c}
        while q:
            cx, cy = q.popleft()
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    nb = (cx + dx, cy + dy)
                    if nb in cells and nb not in visited:
                        visited.add(nb)
                        q.append(nb)
                        comp.add(nb)
        cell_clusters.append(comp)

    rings = []
    for comp in cell_clusters:
        sub = pts_xy[
            np.array([(int(math.floor(x / cell)), int(math.floor(y / cell))) in comp for x, y in pts_xy], dtype=bool)
        ]
        if len(sub) < min_pts:
            continue
        hull = convex_hull_2d(sub)
        if len(hull) >= 3:
            rings.append(resample_ring_2d(hull, count=36, z_val=0.622))
    return rings


def ground_secondary_lobes(new_pts):
    """Extend isolated low secondary leg lobes in 0.635 < z <= 0.88 down onto z=0.58 so no foot hovers."""
    anchored = new_pts[new_pts[:, 2] <= 0.635, :2]
    if len(anchored) == 0:
        return new_pts
    # Grid-bucket coarse XY columns (0.45m) to check if an isolated low region lacks any grounded vertex nearby.
    low_mask = new_pts[:, 2] < 1.25
    low_idx = np.where(low_mask)[0]
    for _ in range(4):
        cand = np.where((new_pts[:, 2] > 0.635) & (new_pts[:, 2] <= 0.90))[0]
        if len(cand) == 0:
            break
        moved = False
        grounded = new_pts[new_pts[:, 2] <= 0.635, :2]
        for vi in cand:
            px, py, pz = new_pts[vi]
            if len(grounded) > 0 and np.min(np.hypot(grounded[:, 0] - px, grounded[:, 1] - py)) < 0.72:
                continue
            # Local neighborhood bottom in a 0.55m radius cylinder below z=1.4m
            dist = np.hypot(new_pts[low_idx, 0] - px, new_pts[low_idx, 1] - py)
            lobe_pts = low_idx[dist < 0.55]
            if len(lobe_pts) == 0:
                continue
            local_min = float(np.min(new_pts[lobe_pts, 2]))
            if abs(pz - local_min) > 0.04:
                continue
            drop = local_min - 0.58
            if 0.02 < drop <= 0.34:
                falloff = np.clip(1.0 - dist[dist < 0.65] / 0.65, 0.0, 1.0)
                idx_drop = low_idx[dist < 0.65]
                z_fade = np.clip((1.25 - new_pts[idx_drop, 2]) / 0.67, 0.0, 1.0)
                new_pts[idx_drop, 2] -= drop * (falloff ** 1.2) * z_fade
                moved = True
                break
        if not moved:
            break
    return new_pts


def integrate_zhenghong_sculpture(glb_path: Path):
    if not glb_path.exists():
        return False
    art = next((o for o in bpy.context.scene.objects if "《天地之间》" in o.name and o.type == "MESH"), None)
    if art is None:
        return False

    tmp = import_clean_glb_mesh(
        glb_path,
        "Colab_Zhenghong_Sculpture_Tmp",
        target_faces=15000,
        voxel_div=220,
        solidify_frac=0.020,
        smooth_iters=4,
    )
    mesh = tmp.data
    pts = np.array([v.co[:] for v in mesh.vertices], dtype=np.float64)
    if len(pts) < 4:
        bpy.data.objects.remove(tmp, do_unlink=True)
        return False

    pmin, pmax = pts.min(axis=0), pts.max(axis=0)
    span = np.maximum(pmax - pmin, 1e-4)
    scale = min(7.6 / max(span[0], span[1]), 7.75 / span[2])
    center_xy = (pmin[:2] + pmax[:2]) * 0.5
    ang = math.radians(-39.8)
    ca, sa = math.cos(ang), math.sin(ang)

    lx = (pts[:, 0] - center_xy[0]) * scale
    ly = (pts[:, 1] - center_xy[1]) * scale
    new_pts = np.empty_like(pts)
    new_pts[:, 0] = 218.5 + (lx * ca - ly * sa)
    new_pts[:, 1] = 737.6 + (lx * sa + ly * ca)
    new_pts[:, 2] = 0.58 + (pts[:, 2] - pmin[2]) * scale
    new_pts = ground_secondary_lobes(new_pts)

    mesh.vertices.foreach_set("co", new_pts.ravel())
    mesh.update()

    old_mesh = art.data
    for m in old_mesh.materials:
        mesh.materials.append(m)

    # Restore outer crimson gloss (slot 0) vs concave inward fold deep crimson (slot 1)
    if len(mesh.materials) > 1:
        centroid = Vector((218.5, 737.6, 3.8))
        mat_indices = [
            1 if (poly.center - centroid).dot(poly.normal) < -0.15 else 0 for poly in mesh.polygons
        ]
        mesh.polygons.foreach_set("material_index", mat_indices)
    else:
        mesh.polygons.foreach_set("material_index", [0] * len(mesh.polygons))

    assign_box_uv_meters(mesh, uv_name="UV_Metres", scale=1.0)
    mesh.name = "天地之间 · Colab AI 精雕曲面"

    art.matrix_world.identity()
    art.data = mesh
    if old_mesh.users == 0:
        bpy.data.meshes.remove(old_mesh)
    bpy.data.objects.remove(tmp, do_unlink=True)

    # Rebuild tight per-foot stainless steel illuminated shoe collars.
    old_shoe = bpy.data.objects.get("入口艺术 · 嵌灯不锈钢收口底座")
    if old_shoe is not None:
        smesh = old_shoe.data
        bpy.data.objects.remove(old_shoe, do_unlink=True)
        if smesh and not smesh.users:
            bpy.data.meshes.remove(smesh)

    contact_pts = new_pts[new_pts[:, 2] <= 0.64, :2]
    rings = cluster_foot_rings(contact_pts, cell=0.22, min_pts=4)
    if not rings:
        idx = np.argsort(new_pts[:, 2])[: max(12, len(new_pts) // 25)]
        hull = convex_hull_2d(new_pts[idx, :2])
        if len(hull) >= 3:
            rings = [resample_ring_2d(hull, count=36, z_val=0.622)]
    if rings:
        glass_sculpture._shoes(art.users_collection[0], rings)
    return True


def append_astragal_collar(bm, center_z=30.06, major_r=0.67, minor_r=0.075, segs=36, rings=10):
    """Build a sculpted torus-profile stone astragal neck molding between shaft top and Corinthian capital."""
    ring_verts = []
    for j in range(rings):
        phi = -0.5 * math.pi + math.pi * (j / (rings - 1))
        r = major_r + minor_r * math.cos(phi)
        z = center_z + minor_r * math.sin(phi)
        row = [bm.verts.new((r * math.cos(2 * math.pi * i / segs), r * math.sin(2 * math.pi * i / segs), z)) for i in range(segs)]
        ring_verts.append(row)
    created_faces = []
    for j in range(rings - 1):
        for i in range(segs):
            i2 = (i + 1) % segs
            f = bm.faces.new((ring_verts[j][i], ring_verts[j][i2], ring_verts[j + 1][i2], ring_verts[j + 1][i]))
            f.smooth = True
            created_faces.append(f)
    return created_faces


def build_corinthian_capital_material(stage: Path):
    mat = bpy.data.materials.get("交行 · 科林斯雕花柱头石材") or bpy.data.materials.new("交行 · 科林斯雕花柱头石材")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bs = nt.nodes.new("ShaderNodeBsdfPrincipled")
    # Warm honed cream stone matching 柱身开槽石材 without attaching building-wide dark AO.
    bs.inputs["Base Color"].default_value = (0.527, 0.440, 0.323, 1.0)
    bs.inputs["Metallic"].default_value = 0.0
    bs.inputs["Roughness"].default_value = 0.64
    nt.links.new(bs.outputs["BSDF"], out.inputs["Surface"])

    alb_img = bpy.data.images.get("Colab_bank_limestone_albedo")
    if alb_img is None and (stage / "bank_limestone_albedo.jpg").exists():
        alb_img = load_packed_image(stage / "bank_limestone_albedo.jpg", "Colab_bank_limestone_albedo", "sRGB")
    nrm_img = bpy.data.images.get("Colab_bank_limestone_normal")
    if nrm_img is None and (stage / "bank_limestone_normal.jpg").exists():
        nrm_img = load_packed_image(stage / "bank_limestone_normal.jpg", "Colab_bank_limestone_normal", "Non-Color")

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (0.45, 0.45, 1.0)
    nt.links.new(tc.outputs["UV"], mapping.inputs["Vector"])

    if alb_img is not None:
        tex_a = nt.nodes.new("ShaderNodeTexImage")
        tex_a.image = alb_img
        nt.links.new(mapping.outputs["Vector"], tex_a.inputs["Vector"])
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        mix.inputs["B"].default_value = (0.97, 0.88, 0.74, 1.0)
        nt.links.new(tex_a.outputs["Color"], mix.inputs["A"])
        nt.links.new(mix.outputs["Result"], bs.inputs["Base Color"])
        mat["weather_base_color_linear"] = [0.97, 0.88, 0.74, 1.0]

    if nrm_img is not None:
        tex_n = nt.nodes.new("ShaderNodeTexImage")
        tex_n.image = nrm_img
        nt.links.new(mapping.outputs["Vector"], tex_n.inputs["Vector"])
        nrm = nt.nodes.new("ShaderNodeNormalMap")
        nrm.inputs["Strength"].default_value = 0.24
        nt.links.new(tex_n.outputs["Color"], nrm.inputs["Color"])
        nt.links.new(nrm.outputs["Normal"], bs.inputs["Normal"])

    return mat


def integrate_corinthian_capitals(glb_path: Path, stage: Path):
    if not glb_path.exists():
        return 0
    tmp = import_clean_glb_mesh(glb_path, "Colab_Corinthian_Capital_Shared", target_faces=4000, voxel_div=135)
    src_mesh = tmp.data
    pts = np.array([v.co[:] for v in src_mesh.vertices], dtype=np.float64)
    if len(pts) < 4:
        bpy.data.objects.remove(tmp, do_unlink=True)
        return 0

    pmin, pmax = pts.min(axis=0), pts.max(axis=0)
    cxy = (pmin[:2] + pmax[:2]) * 0.5
    rad = max(1e-4, float(np.max(np.linalg.norm(pts[:, :2] - cxy, axis=1))))
    hz = max(1e-4, float(pmax[2] - pmin[2]))
    xy_scale = 1.08 / rad
    z_scale = 1.71 / hz

    ang = math.atan2(724.891 - 698.988, 317.590 - 286.694)
    ca, sa = math.cos(ang), math.sin(ang)

    new_coords = np.empty_like(pts)
    lx = (pts[:, 0] - cxy[0]) * xy_scale
    ly = (pts[:, 1] - cxy[1]) * xy_scale
    new_coords[:, 0] = lx * ca - ly * sa
    new_coords[:, 1] = lx * sa + ly * ca
    new_coords[:, 2] = 30.03 + (pts[:, 2] - pmin[2]) * z_scale
    src_mesh.vertices.foreach_set("co", new_coords.ravel())
    src_mesh.update()

    # Add sculpted astragal neck ring & assign clean metric UVs + warm limestone material
    bm_cap = bmesh.new()
    bm_cap.from_mesh(src_mesh)
    append_astragal_collar(bm_cap, center_z=30.06, major_r=0.67, minor_r=0.075, segs=36, rings=10)
    bmesh.ops.recalc_face_normals(bm_cap, faces=list(bm_cap.faces))
    bm_cap.to_mesh(src_mesh)
    bm_cap.free()

    src_mesh.polygons.foreach_set("use_smooth", [True] * len(src_mesh.polygons))
    assign_box_uv_meters(src_mesh, uv_name="Architectural UV", scale=0.45)

    cap_mat = build_corinthian_capital_material(stage)
    src_mesh.materials.clear()
    src_mesh.materials.append(cap_mat)
    src_mesh.polygons.foreach_set("material_index", [0] * len(src_mesh.polygons))
    src_mesh.update()

    # Remove helper temp object from root scene collection before spawning 7 true mesh instances.
    bpy.data.objects.remove(tmp, do_unlink=True)

    placed = 0
    for idx in range(1, 8):
        col_obj = bpy.data.objects.get(f"交行 · 七根巨柱 · 科林斯柱 {idx} / 浅米灰浮雕石")
        if col_obj is None:
            continue
        mesh = col_obj.data
        xs = [v.co.x for v in mesh.vertices]
        ys = [v.co.y for v in mesh.vertices]
        cx, cy = (min(xs) + max(xs)) * 0.5, (min(ys) + max(ys)) * 0.5

        bm = bmesh.new()
        bm.from_mesh(mesh)
        bm.faces.ensure_lookup_table()
        del_faces = [f for f in bm.faces if 30.00 <= f.calc_center_median().z < 31.74]
        bmesh.ops.delete(bm, geom=del_faces, context="FACES")
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()

        inst = bpy.data.objects.new(f"交行 · 七根巨柱 · 科林斯雕花柱头 {idx}", src_mesh)
        inst.location = (cx, cy, 0.0)
        coll = col_obj.users_collection[0] if col_obj.users_collection else bpy.context.scene.collection
        coll.objects.link(inst)
        placed += 1
    return placed


def integrate_guomao_sculpture(glb_path: Path):
    if not glb_path.exists():
        return False
    px, py = 212.0, -612.0
    ground_z = 0.53
    plaza = bpy.data.objects.get("国贸V4 · 街角广场 · 直边整铺与东西通道")
    if plaza is not None:
        inv = plaza.matrix_world.inverted()
        hit, loc, _, _ = plaza.ray_cast(inv @ Vector((px, py, 10.0)), (inv.to_3x3() @ Vector((0.0, 0.0, -1.0))).normalized())
        if hit:
            ground_z = float((plaza.matrix_world @ loc).z)

    # Plinth with split sharp rim edges (prevents 45 deg normal bulge) + stainless illuminated collar ring
    plinth_h = 0.40
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=48, radius1=1.42, radius2=1.34, depth=plinth_h)
    for v in bm.verts:
        v.co.x += px
        v.co.y += py
        v.co.z += ground_z + plinth_h * 0.5
    bm.edges.ensure_lookup_table()
    bm.normal_update()
    sharp_edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > 0.55]
    if sharp_edges:
        bmesh.ops.split_edges(bm, edges=sharp_edges)
    plinth_mesh = bpy.data.meshes.new("Colab · 国贸街角雕塑基座")
    bm.to_mesh(plinth_mesh)
    bm.free()
    plinth_mesh.polygons.foreach_set("use_smooth", [True] * len(plinth_mesh.polygons))
    assign_box_uv_meters(plinth_mesh, "UV_Metres", 1.0)

    plinth_mat = bpy.data.materials.new("Colab · 国贸雕塑黑金石材基座")
    plinth_mat.use_nodes = True
    bs = plinth_mat.node_tree.nodes["Principled BSDF"]
    bs.inputs["Base Color"].default_value = (0.045, 0.048, 0.055, 1.0)
    bs.inputs["Metallic"].default_value = 0.12
    bs.inputs["Roughness"].default_value = 0.28
    plinth_mesh.materials.append(plinth_mat)

    coll = (plaza.users_collection[0] if plaza and plaza.users_collection else bpy.context.scene.collection)
    plinth_obj = bpy.data.objects.new("Colab · 国贸街角雕塑基座", plinth_mesh)
    coll.objects.link(plinth_obj)

    ang = np.linspace(0, 2 * math.pi, 36, endpoint=False)
    collar_ring = np.column_stack(
        [px + 1.44 * np.cos(ang), py + 1.44 * np.sin(ang), np.full(36, ground_z + 0.032)]
    )
    glass_sculpture._shoes(coll, [collar_ring])

    tmp = import_clean_glb_mesh(
        glb_path,
        "Colab · 国贸街角公共艺术",
        target_faces=12500,
        voxel_div=220,
        solidify_frac=0.024,
        smooth_iters=4,
    )
    smesh = tmp.data
    pts = np.array([v.co[:] for v in smesh.vertices], dtype=np.float64)
    if len(pts) < 4:
        bpy.data.objects.remove(tmp, do_unlink=True)
        return False

    pmin, pmax = pts.min(axis=0), pts.max(axis=0)
    span = np.maximum(pmax - pmin, 1e-4)
    scale = min(3.2 / max(span[0], span[1]), 3.85 / span[2])
    cxy = (pmin[:2] + pmax[:2]) * 0.5
    new_pts = np.empty_like(pts)
    new_pts[:, 0] = px + (pts[:, 0] - cxy[0]) * scale
    new_pts[:, 1] = py + (pts[:, 1] - cxy[1]) * scale
    new_pts[:, 2] = ground_z + plinth_h - 0.03 + (pts[:, 2] - pmin[2]) * scale
    smesh.vertices.foreach_set("co", new_pts.ravel())
    smesh.update()

    art_mat = bpy.data.materials.new("Colab · 国贸街角雕塑")
    art_mat.use_nodes = True
    bs2 = art_mat.node_tree.nodes["Principled BSDF"]
    bs2.inputs["Base Color"].default_value = (0.58, 0.27, 0.05, 1.0)
    bs2.inputs["Metallic"].default_value = 0.86
    bs2.inputs["Roughness"].default_value = 0.26
    bs2.inputs["Coat Weight"].default_value = 0.14
    bs2.inputs["Coat Roughness"].default_value = 0.22
    smesh.materials.clear()
    smesh.materials.append(art_mat)
    smesh.polygons.foreach_set("material_index", [0] * len(smesh.polygons))
    assign_box_uv_meters(smesh, "UV_Metres", 1.0)

    if tmp.users_collection and tmp.users_collection[0] != coll:
        coll.objects.link(tmp)
        tmp.users_collection[0].objects.unlink(tmp)
    return True


def build_gi_carrier(stage: Path):
    groups_present = []
    for grp in ("bank", "zhenghong", "guomao"):
        p = stage / f"{grp}_gi_2k.jpg"
        if p.exists():
            groups_present.append((grp, p))
    if not groups_present:
        return False

    verts = []
    faces = []
    uvs = []
    mats = []
    for i, (grp, p) in enumerate(groups_present):
        x0 = i * 2.0
        verts.extend([(x0, 0.0, 0.0), (x0 + 1.0, 0.0, 0.0), (x0, 1.0, 0.0)])
        faces.append((i * 3, i * 3 + 1, i * 3 + 2))
        uvs.extend([(0.0, 0.0), (1.0, 0.0), (0.0, 1.0)])

        mat = bpy.data.materials.new(f"ColabGI_{grp}")
        mat.use_nodes = True
        nt = mat.node_tree
        bs = nt.nodes["Principled BSDF"]
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = load_packed_image(p, f"Colab_{grp}_gi_2k", "sRGB")
        nt.links.new(tex.outputs["Color"], bs.inputs["Base Color"])
        mats.append(mat)

    mesh = bpy.data.meshes.new("Colab_GI_Carrier")
    mesh.from_pydata(verts, [], faces)
    for m in mats:
        mesh.materials.append(m)
    mesh.polygons.foreach_set("material_index", list(range(len(groups_present))))
    mesh.update()
    uv = mesh.uv_layers.new(name="UVMap")
    uv.data.foreach_set("uv", np.array(uvs, dtype=np.float32).ravel())

    carrier = bpy.data.objects.new("Colab_GI_Carrier", mesh)
    carrier.location = (0.0, 0.0, -50.0)
    carrier.scale = (0.001, 0.001, 0.001)
    carrier.hide_viewport = False
    bpy.context.scene.collection.objects.link(carrier)
    return True


def main():
    pack_zip, out_dir, save_blend = parse_args()
    if not pack_zip.exists():
        raise FileNotFoundError(f"未找到 Colab 资源包：{pack_zip}")

    bake_ready = WORK_DIR / "landmarks_bake_ready.blend"
    if not bake_ready.exists():
        raise FileNotFoundError(f"缺少预处理场景：{bake_ready}，请先运行 bake_local_v2.py")

    if Path(bpy.data.filepath).resolve() != bake_ready.resolve():
        bpy.ops.wm.open_mainfile(filepath=str(bake_ready))

    out_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="colab_pack_") as tmp_dir:
        stage = Path(tmp_dir)
        with zipfile.ZipFile(pack_zip, "r") as zf:
            zf.extractall(stage)

        replaced_imgs = 0
        image_upgrades = [
            ("podium.png", "podium_shop_albedo.jpg", "sRGB"),
            ("podium-em.png", "podium_shop_emissive.jpg", "sRGB"),
            ("shop.jpg", "shop_arcade_albedo.jpg", "sRGB"),
            ("poster0.jpg", "poster0.jpg", "sRGB"),
            ("poster1.jpg", "poster1.jpg", "sRGB"),
            ("poster2.jpg", "poster2.jpg", "sRGB"),
            ("paving-albedo.jpg", "plaza_granite_albedo.jpg", "sRGB"),
            ("paving-normal.jpg", "plaza_granite_normal.jpg", "Non-Color"),
            ("roof.jpg", "roof_membrane_albedo.jpg", "sRGB"),
            ("正弘 · 流金粒子首帧", "media_zhenghong.png", "sRGB"),
            ("国贸 · 蓝紫缎带首帧", "media_guomao.png", "sRGB"),
        ]
        for blend_img, pack_file, cs in image_upgrades:
            if replace_packed_image(blend_img, stage / pack_file, cs):
                replaced_imgs += 1

        plazas_uv = fix_guomao_plaza_uvs()
        bank_mats = upgrade_bank_stone_materials(stage)
        ao_mats = attach_ao_maps(stage)
        zh_ok = integrate_zhenghong_sculpture(stage / "hero_zhenghong_sculpture.glb")
        cap_count = integrate_corinthian_capitals(stage / "hero_corinthian_capital.glb", stage)
        gm_ok = integrate_guomao_sculpture(stage / "hero_guomao_sculpture.glb")
        gi_ok = build_gi_carrier(stage)

        bpy.context.view_layer.update()
        print(
            f"COLAB_UPGRADE_APPLIED: replaced_imgs={replaced_imgs}, plazas_uv={plazas_uv}, bank_pbr_mats={bank_mats}, "
            f"ao_mats={ao_mats}, zhenghong_hero={zh_ok}, capitals={cap_count}, guomao_hero={gm_ok}, gi_carrier={gi_ok}",
            flush=True,
        )

        # Hide offline static traffic matching export_scene.py
        for obj in bpy.context.scene.objects:
            if obj.get("offline_avenue_traffic") or (obj.name.startswith("街景") and "静态车辆" in obj.name):
                for child in [obj, *obj.children_recursive]:
                    child.hide_viewport = True

        bpy.context.preferences.filepaths.save_version = 0
        if save_blend:
            blend_out = out_dir / "花园路商圈·Colab升级版.blend"
            bpy.ops.wm.save_as_mainfile(filepath=str(blend_out), compress=True)
            print(f"SAVED_UPGRADED_BLEND: {blend_out}", flush=True)

        glb_out = out_dir / "花园路商圈·Colab升级版.glb"
        bpy.ops.export_scene.gltf(
            use_visible=True,
            filepath=str(glb_out),
            export_format="GLB",
            export_texcoords=True,
            export_normals=True,
            export_tangents=False,
            export_extras=True,
            export_attributes=False,
            export_yup=True,
            export_animations=False,
            export_lights=False,
            export_cameras=False,
            export_copyright="OpenStreetMap (ODbL), East Asian Buildings (Shi et al., CC BY 4.0 via Overture), CNBH-10m (Wu et al., CC BY 4.0), Poly Haven (CC0). Colab GPU AI & Cycles GI V2 Upgrade.",
        )
        complete_frames(glb_out)
        print(f"EXPORTED_UPGRADED_GLB: {glb_out} ({glb_out.stat().st_size / 1048576:.2f} MB)", flush=True)


if __name__ == "__main__":
    main()
