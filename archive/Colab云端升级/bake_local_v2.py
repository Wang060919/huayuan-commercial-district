"""V2 local Blender 5.3 + RTX 4060 OptiX prepare & high-density 2K AO/GI bake."""
import ctypes
import json
import math
import re
from collections import defaultdict
from pathlib import Path

import bmesh
import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
WORK_DIR = Path(__file__).resolve().parent
SRC_BLEND = ROOT / "旧版-建筑展示版" / "花园路商圈·建筑展示版.blend"
BAKE_READY_BLEND = WORK_DIR / "landmarks_bake_ready.blend"
V2_BAKED_DIR = WORK_DIR / "v2_baked"

EXCLUDE_OBJ_KEYWORDS = (
    "静态车辆",
    "正弘展车",
    "行道树",
    "街景",
    "《天地之间》",
    "入口艺术 · 嵌灯不锈钢收口底座",
    "用地",
    "地块",
    "航空警示灯",
    "树冠",
    "绿植",
    "草坪",
    "暖通设备",
    "有色灯罩",
    "夹胶护栏",
    "扶梯",
    "栏杆",
    "百叶",
    "格栅",
    "导视",
)

# Material-level non-baked exclusion (note: compound stone objects with "拱窗" in obj.name ARE kept,
# and only their glass/light material slots are skipped here).
NON_BAKED_PATTERN = re.compile(
    r"玻璃|灯带|灯片|灯膜|透镜|发光字|雨棚字|主标识|英文标识|包边字|字标|导视|"
    r"独立店招|弧幕悬挑字|行徽字|钟盘|副钟圈|钟针|刻度|流金粒子|蓝紫缎带|原创光纹|"
    r"原创媒体|航空警示灯|穿孔|灯箱|红灯|软膜|吊灯光面|暖白办公间|浅琥珀办公间|"
    r"高管层廊厅|琥珀灯窗|办公室内层色温|线光|槽灯|中性天光|背光|琥珀光|暖光|"
    r"柔白灯光|浅青光|冠环内置灯|柱脚琥珀光|门厅暖光|珊瑚金檐槽|办公窗|拱窗|"
    r"字面|灯罩|洗墙片|地台光|暖背板|幕墙样板|橱窗画稿|树冠|绿植|草坪|"
    r"烟熏橡木|暖通设备|广场嵌带|有色灯罩|夹胶护栏|扶梯|栏杆|百叶|格栅"
)


def is_opaque_arch_material(mat):
    if mat is None or NON_BAKED_PATTERN.search(mat.name):
        return False
    if mat.node_tree:
        bs = mat.node_tree.nodes.get("Principled BSDF")
        if bs is not None:
            alpha = bs.inputs["Alpha"]
            if alpha.is_linked or alpha.default_value < 0.95:
                return False
    return True


def classify_object(obj):
    if obj.type != "MESH" or not obj.data or len(obj.data.polygons) == 0 or obj.hide_viewport:
        return None
    if obj.get("offline_avenue_traffic") or any(k in obj.name for k in EXCLUDE_OBJ_KEYWORDS):
        return None
    if obj.name.startswith(("交行 · ", "交行前庭 · ", "交行院落 · ")):
        grp = "bank"
    elif re.search(r"^(正弘城 · |正弘深化 · |构造 · 正弘裙房|双塔|展厅|花园路檐沟灯带|裙房北面)", obj.name):
        grp = "zhenghong"
    elif re.search(r"^(国贸V4 · |国贸细部 · |新田360 · |国贸360 · |构造 · 国贸)", obj.name):
        grp = "guomao"
    else:
        return None

    mats = [m for m in obj.data.materials if m is not None]
    if not mats or not any(is_opaque_arch_material(m) for m in mats):
        return None
    return grp


def clean_bank_spandrel_partitions(obj):
    """Remove internal zero-gap opposing coplanar partition walls inside solid()-built Bank masonry."""
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.0005)
    bm.faces.ensure_lookup_table()
    bm.normal_update()

    mw = obj.matrix_world
    nmat = mw.to_3x3()
    buckets = defaultdict(list)
    f_info = []
    for f in bm.faces:
        wc = mw @ f.calc_center_median()
        wn = (nmat @ f.normal).normalized()
        area = f.calc_area()
        key = (round(wc.x / 0.004), round(wc.y / 0.004), round(wc.z / 0.004))
        idx = len(f_info)
        f_info.append((f, wc, wn, area))
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for dz in (-1, 0, 1):
                    buckets[(key[0] + dx, key[1] + dy, key[2] + dz)].append(idx)

    to_delete = set()
    for i, (fi, ci, ni, ai) in enumerate(f_info):
        if i in to_delete or ai < 1e-6:
            continue
        k = (round(ci.x / 0.004), round(ci.y / 0.004), round(ci.z / 0.004))
        for j in buckets.get(k, ()):
            if j <= i or j in to_delete:
                continue
            fj, cj, nj, aj = f_info[j]
            if (ci - cj).length < 0.0022 and ni.dot(nj) < -0.98:
                if abs(ai - aj) / max(ai, aj, 1e-6) < 0.15:
                    to_delete.add(i)
                    to_delete.add(j)
                    break

    if not to_delete:
        bm.free()
        return 0
    bmesh.ops.delete(bm, geom=[f_info[idx][0] for idx in to_delete], context="FACES")
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    return len(to_delete)


def prune_unused_weather_uvs(obj):
    uv_layer = obj.data.uv_layers.get("WeatherMeters")
    if uv_layer is None:
        return False
    for mat in obj.data.materials:
        if mat and mat.node_tree:
            for nd in mat.node_tree.nodes:
                if nd.type == "UVMAP" and nd.uv_map == "WeatherMeters":
                    return False
    if len(obj.data.uv_layers) <= 1:
        return False
    obj.data.uv_layers.remove(uv_layer)
    return True


def clone_material_for_group(mat, grp, cache):
    key = (mat.name, grp)
    if key in cache:
        return cache[key]
    copy = mat.copy()
    copy.name = f"{mat.name} · Colab_{grp}"
    for prop_key, prop_val in mat.items():
        copy[prop_key] = prop_val
    cache[key] = copy
    return copy


AXIS_VECS = (
    (1.0, 0.0, 0.0),
    (-1.0, 0.0, 0.0),
    (0.0, 1.0, 0.0),
    (0.0, -1.0, 0.0),
    (0.0, 0.0, 1.0),
    (0.0, 0.0, -1.0),
)


def project_world_6axis(obj, grp):
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="BoxMeters")
    bake_uv = mesh.uv_layers.get("ColabBakeUV") or mesh.uv_layers.new(name="ColabBakeUV")
    mesh.uv_layers.active = bake_uv
    obj["colab_atlas"] = grp

    mw = obj.matrix_world
    rot = mw.to_3x3()
    scale_area = abs(rot.determinant()) ** (2.0 / 3.0) if abs(rot.determinant()) > 1e-12 else 1.0

    mats = mesh.materials
    baked_slot = [bool(is_opaque_arch_material(m)) for m in mats]

    n_polys = len(mesh.polygons)
    if n_polys == 0:
        return

    verts_world = [mw @ v.co for v in mesh.vertices]
    f_axes = [0] * n_polys
    f_norms = [(0.0, 0.0, 1.0)] * n_polys
    f_areas = [0.0] * n_polys
    f_baked = [False] * n_polys
    edge_faces = defaultdict(list)

    for fi, poly in enumerate(mesh.polygons):
        wn = (rot @ poly.normal).normalized()
        ax_base = 0 if abs(wn.x) >= abs(wn.y) and abs(wn.x) >= abs(wn.z) else (1 if abs(wn.y) >= abs(wn.z) else 2)
        comp = wn[ax_base]
        f_axes[fi] = ax_base * 2 + (0 if comp >= 0.0 else 1)
        f_norms[fi] = (wn.x, wn.y, wn.z)
        f_areas[fi] = poly.area * scale_area
        mi = poly.material_index
        f_baked[fi] = (0 <= mi < len(baked_slot)) and baked_slot[mi]
        for ek in poly.edge_keys:
            edge_faces[ek].append(fi)

    # Absorb narrow bevels / fillets (< 0.08 m2) into adjacent large planar wall axis.
    for _ in range(3):
        next_axes = list(f_axes)
        changed = False
        for fi, poly in enumerate(mesh.polygons):
            if not f_baked[fi] or f_areas[fi] >= 0.08:
                continue
            best_area = f_areas[fi]
            best_ax = f_axes[fi]
            nx, ny, nz = f_norms[fi]
            for ek in poly.edge_keys:
                for ni in edge_faces[ek]:
                    if ni == fi or not f_baked[ni]:
                        continue
                    nnx, nny, nnz = f_norms[ni]
                    if nx * nnx + ny * nny + nz * nnz <= 0.15:
                        continue
                    cand_ax = f_axes[ni]
                    ax_vec = AXIS_VECS[cand_ax]
                    if nx * ax_vec[0] + ny * ax_vec[1] + nz * ax_vec[2] <= 0.12:
                        continue
                    if f_areas[ni] > best_area:
                        best_area = f_areas[ni]
                        best_ax = cand_ax
            if best_ax != f_axes[fi]:
                next_axes[fi] = best_ax
                changed = True
        f_axes = next_axes
        if not changed:
            break

    uv_data = bake_uv.data
    loops = mesh.loops
    for fi, poly in enumerate(mesh.polygons):
        if not f_baked[fi]:
            poly.select = False
            for li in poly.loop_indices:
                uv_data[li].uv = (0.0005, 0.0005)
            continue
        poly.select = True
        ax = f_axes[fi] // 2
        for li in poly.loop_indices:
            w = verts_world[loops[li].vertex_index]
            if ax == 0:
                uv_data[li].uv = (w.y, w.z)
            elif ax == 1:
                uv_data[li].uv = (w.x, w.z)
            else:
                uv_data[li].uv = (w.x, w.y)


def measure_uv_coverage(objs, res=512):
    grid = np.zeros((res, res), dtype=bool)
    poly_total = 0
    for obj in objs:
        mesh = obj.data
        uv_layer = mesh.uv_layers.get("ColabBakeUV")
        if not uv_layer:
            continue
        mats = mesh.materials
        uv_data = uv_layer.data
        for poly in mesh.polygons:
            mi = poly.material_index
            if not (0 <= mi < len(mats) and is_opaque_arch_material(mats[mi])):
                continue
            poly_total += 1
            pts = [uv_data[li].uv[:] for li in poly.loop_indices]
            u0 = max(0, min(res - 1, int(min(p[0] for p in pts) * res)))
            u1 = max(0, min(res - 1, int(max(p[0] for p in pts) * res)))
            v0 = max(0, min(res - 1, int(min(p[1] for p in pts) * res)))
            v1 = max(0, min(res - 1, int(max(p[1] for p in pts) * res)))
            if u1 >= u0 and v1 >= v0:
                grid[v0 : v1 + 1, u0 : u1 + 1] = True
    return 100.0 * float(grid.mean()), poly_total


def pack_group_uv_v2(grp, objs):
    if not objs:
        return 0.0, 0
    for o in objs:
        project_world_6axis(o, grp)

    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.hide_viewport = False
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode="EDIT")
    # Preserve baked-only face selection set inside project_world_6axis
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin=0.0012)
    bpy.ops.object.mode_set(mode="OBJECT")

    for o in objs:
        primary = o.data.uv_layers[0]
        o.data.uv_layers.active = primary
        primary.active_render = True
        o.select_set(False)

    return measure_uv_coverage(objs)


def configure_cycles_gpu():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences

    chosen = None
    for ctype in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = ctype
            prefs.get_devices()
            matching = [d for d in prefs.devices if d.type == ctype]
            if matching:
                for d in prefs.devices:
                    d.use = (d.type == ctype)
                chosen = ctype
                print(f"Cycles GPU enabled: {ctype} -> {[d.name for d in matching]}", flush=True)
                break
        except Exception as exc:
            print(f"Skip backend {ctype}: {exc}", flush=True)

    scene.cycles.device = "GPU" if chosen else "CPU"
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
    except Exception:
        pass
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.015
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 4
    scene.cycles.transparent_max_bounces = 8
    if scene.world:
        scene.world.light_settings.distance = 8.5
        scene.world.light_settings.ao_factor = 1.0


def setup_transparent_glass_for_bake():
    for obj in bpy.data.objects:
        if obj.type != "MESH" or obj.get("colab_atlas"):
            continue
        if "玻璃" in obj.name or (obj.data.materials and all(m and "玻璃" in m.name for m in obj.data.materials)):
            obj.hide_render = True

    for mat in bpy.data.materials:
        if "玻璃" in mat.name and mat.node_tree:
            nt = mat.node_tree
            nt.nodes.clear()
            out = nt.nodes.new("ShaderNodeOutputMaterial")
            tr = nt.nodes.new("ShaderNodeBsdfTransparent")
            tr.inputs["Color"].default_value = (1.0, 1.0, 1.0, 1.0)
            nt.links.new(tr.outputs["BSDF"], out.inputs["Surface"])


def attach_bake_target_image(mats, image):
    created = []
    for mat in mats:
        if not mat.node_tree:
            continue
        nt = mat.node_tree
        for n in nt.nodes:
            n.select = False
        nd = nt.nodes.new("ShaderNodeTexImage")
        nd.name = "__ColabBakeTarget__"
        nd.image = image
        nd.select = True
        nt.nodes.active = nd
        created.append((nt, nd))
    return created


def cleanup_bake_nodes(created):
    for nt, nd in created:
        nt.nodes.remove(nd)


def save_clamped_ao_jpg(img, dst_path: Path):
    w, h = img.size[0], img.size[1]
    raw = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(raw)
    rgba = raw.reshape(h, w, 4)
    # Guarantee no occluded internal edge/seam ever crushes to 0.0 AO.
    rgba[..., :3] = np.clip(rgba[..., :3], 0.22, 1.0)
    rgba[..., 3] = 1.0

    out_img = bpy.data.images.new(f"TmpAO_{dst_path.stem}", width=w, height=h, alpha=False)
    out_img.colorspace_settings.name = "Non-Color"
    out_img.pixels.foreach_set(rgba.ravel())
    scene = bpy.context.scene
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 93
    out_img.save_render(filepath=str(dst_path), scene=scene)
    bpy.data.images.remove(out_img)


def save_tonemapped_gi_jpg(img, dst_path: Path):
    w, h = img.size[0], img.size[1]
    raw = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(raw)
    rgb = np.maximum(0.0, raw.reshape(h, w, 4)[..., :3])
    compressed = rgb / (1.0 + 0.35 * rgb)
    srgb = np.where(
        compressed <= 0.0031308,
        12.92 * compressed,
        1.055 * np.power(np.clip(compressed, 0.0, 1.0), 1.0 / 2.4) - 0.055,
    )
    out_rgba = np.ones((h, w, 4), dtype=np.float32)
    out_rgba[..., :3] = np.clip(srgb, 0.0, 1.0)

    out_img = bpy.data.images.new(f"TmpGI_{dst_path.stem}", width=w, height=h, alpha=False)
    out_img.pixels.foreach_set(out_rgba.ravel())
    scene = bpy.context.scene
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 94
    out_img.save_render(filepath=str(dst_path), scene=scene)
    bpy.data.images.remove(out_img)


def main():
    WORK_DIR.mkdir(parents=True, exist_ok=True)
    V2_BAKED_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(SRC_BLEND))

    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0

    groups = {"bank": [], "zhenghong": [], "guomao": []}
    for obj in scene.objects:
        grp = classify_object(obj)
        if grp:
            groups[grp].append(obj)

    mat_cache = {}
    removed_partitions = 0
    pruned_uvs = 0
    for grp, objs in groups.items():
        for obj in objs:
            if obj.data.users > 1:
                obj.data = obj.data.copy()
            if grp == "bank":
                removed_partitions += clean_bank_spandrel_partitions(obj)
            if prune_unused_weather_uvs(obj):
                pruned_uvs += 1
            for idx, mat in enumerate(list(obj.data.materials)):
                if is_opaque_arch_material(mat):
                    obj.data.materials[idx] = clone_material_for_group(mat, grp, mat_cache)

    uv_stats = {}
    for grp, objs in groups.items():
        cov, n_baked_polys = pack_group_uv_v2(grp, objs)
        uv_stats[grp] = {"objects": len(objs), "baked_polys": n_baked_polys, "uv_coverage_pct": round(cov, 2)}
        print(f"UV_PACK_V2 {grp}: objects={len(objs)}, baked_polys={n_baked_polys}, coverage={cov:.2f}%", flush=True)

    bpy.context.view_layer.update()
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(BAKE_READY_BLEND), compress=True)
    print(
        f"SAVED_BAKE_READY_V2: bank={len(groups['bank'])}, zhenghong={len(groups['zhenghong'])}, "
        f"guomao={len(groups['guomao'])}, cloned_mats={len(mat_cache)}, "
        f"removed_partitions={removed_partitions}, pruned_weather_uvs={pruned_uvs}",
        flush=True,
    )

    # Perform local RTX 4060 OptiX baking in memory (without saving glass overrides back to landmarks_bake_ready.blend)
    configure_cycles_gpu()
    setup_transparent_glass_for_bake()

    summary = {"uv_stats": uv_stats, "atlases": {}}

    # Pass 1: 2K Ambient Occlusion
    for grp, objs in groups.items():
        if not objs:
            continue
        print(f"Baking 2K AO ({grp}) ...", flush=True)
        ao_img = bpy.data.images.new(f"{grp}_ao_2k", width=2048, height=2048, alpha=False, float_buffer=True)
        ao_img.colorspace_settings.name = "Non-Color"
        mats = {m for o in objs for m in o.data.materials if m is not None and "Colab_" in m.name}
        nodes = attach_bake_target_image(mats, ao_img)

        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.hide_render = False
            o.select_set(True)
            if o.data.uv_layers:
                o.data.uv_layers[0].active_render = True
        bpy.context.view_layer.objects.active = objs[0]

        scene.cycles.samples = 40
        bpy.ops.object.bake(
            type="AO",
            uv_layer="ColabBakeUV",
            use_clear=True,
            margin=4,
            margin_type="ADJACENT_FACES",
        )
        ao_path = V2_BAKED_DIR / f"{grp}_ao_2k.jpg"
        save_clamped_ao_jpg(ao_img, ao_path)
        cleanup_bake_nodes(nodes)
        bpy.data.images.remove(ao_img)
        summary["atlases"].setdefault(grp, {})["ao_kb"] = round(ao_path.stat().st_size / 1024, 1)

    # Pass 2: 2K Global Illumination Irradiance
    for obj in scene.objects:
        if obj.type == "LIGHT":
            if obj.data.type == "SUN":
                obj.hide_render = True
            elif obj.data.type == "SPOT" and "交行钟楼" in obj.name:
                obj.data.energy *= 0.30

    for grp, objs in groups.items():
        if not objs:
            continue
        print(f"Baking 2K GI ({grp}) ...", flush=True)
        gi_img = bpy.data.images.new(f"{grp}_gi_2k", width=2048, height=2048, alpha=False, float_buffer=True)
        mats = {m for o in objs for m in o.data.materials if m is not None and "Colab_" in m.name}
        nodes = attach_bake_target_image(mats, gi_img)

        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]

        scene.cycles.samples = 56
        bpy.ops.object.bake(
            type="DIFFUSE",
            pass_filter={"DIRECT", "INDIRECT"},
            uv_layer="ColabBakeUV",
            use_clear=True,
            margin=4,
            margin_type="ADJACENT_FACES",
        )
        gi_path = V2_BAKED_DIR / f"{grp}_gi_2k.jpg"
        save_tonemapped_gi_jpg(gi_img, gi_path)
        cleanup_bake_nodes(nodes)
        bpy.data.images.remove(gi_img)
        summary["atlases"].setdefault(grp, {})["gi_kb"] = round(gi_path.stat().st_size / 1024, 1)

    (V2_BAKED_DIR / "upgrade_summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print("LOCAL_V2_BAKE_DONE", json.dumps(summary, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
