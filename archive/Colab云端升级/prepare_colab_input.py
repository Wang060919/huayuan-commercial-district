"""Prepare non-destructive local master blend, trimmed Colab upload pack, and studio guide images."""
import json
import math
import re
import zipfile
from pathlib import Path

import bpy
import numpy as np


ROOT = Path(__file__).resolve().parents[1]
WORK_DIR = Path(__file__).resolve().parent
SRC_BLEND = ROOT / "旧版-建筑展示版" / "花园路商圈·建筑展示版.blend"
BAKE_READY_BLEND = WORK_DIR / "landmarks_bake_ready.blend"
COLAB_BLEND = WORK_DIR / "landmarks_for_colab.blend"
GUIDES_DIR = WORK_DIR / "guides"
INPUT_ZIP = WORK_DIR / "colab_scene_input.zip"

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
)

NON_BAKED_PATTERN = re.compile(
    r"玻璃|灯带|灯片|灯膜|透镜|发光字|雨棚字|主标识|英文标识|包边字|字标|导视|"
    r"独立店招|弧幕悬挑字|行徽字|钟盘|副钟圈|钟针|刻度|流金粒子|蓝紫缎带|原创光纹|"
    r"原创媒体|航空警示灯|穿孔|灯箱|红灯|软膜|吊灯光面|暖白办公间|浅琥珀办公间|"
    r"高管层廊厅|琥珀灯窗|办公室内层色温|线光|槽灯|中性天光|背光|琥珀光|暖光|"
    r"柔白灯光|浅青光|冠环内置灯|柱脚琥珀光|门厅暖光|珊瑚金檐槽|办公窗|拱窗|"
    r"字面|灯罩|洗墙片|地台光|暖背板"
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

    if NON_BAKED_PATTERN.search(obj.name):
        return None
    mats = [m for m in obj.data.materials if m is not None]
    if not mats or not any(is_opaque_arch_material(m) for m in mats):
        return None
    return grp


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


def pack_group_uv(grp, objs):
    if not objs:
        return
    for o in objs:
        if not o.data.uv_layers:
            o.data.uv_layers.new(name="BoxMeters")
        bake_uv = o.data.uv_layers.get("ColabBakeUV") or o.data.uv_layers.new(name="ColabBakeUV")
        o.data.uv_layers.active = bake_uv
        o["colab_atlas"] = grp

    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(
        angle_limit=math.radians(66.0),
        island_margin=0.0035,
        area_weight=0.0,
        correct_aspect=True,
        scale_to_bounds=True,
    )
    bpy.ops.object.mode_set(mode="OBJECT")

    # Immediately restore TEXCOORD_0 active & active_render flags so primary UVs never shift.
    for o in objs:
        primary = o.data.uv_layers[0]
        o.data.uv_layers.active = primary
        primary.active_render = True
        o.select_set(False)


def save_rgba_png(path, rgba_float):
    h, w, _ = rgba_float.shape
    img = bpy.data.images.new(f"TmpGuide_{path.stem}", width=w, height=h, alpha=True)
    flipped = np.flipud(np.clip(rgba_float, 0.0, 1.0)).astype(np.float32)
    img.pixels.foreach_set(flipped.ravel())
    img.filepath_raw = str(path)
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def render_mesh_silhouette(mesh_verts, mesh_tris, yaw_deg, pitch_deg, base_rgb, spec_rgb, size=512):
    """Fast pure-NumPy studio z-buffer silhouette render on pure white background."""
    yaw = math.radians(yaw_deg)
    pitch = math.radians(pitch_deg)
    rz = np.array([[math.cos(yaw), -math.sin(yaw), 0], [math.sin(yaw), math.cos(yaw), 0], [0, 0, 1]])
    rx = np.array([[1, 0, 0], [0, math.cos(pitch), -math.sin(pitch)], [0, math.sin(pitch), math.cos(pitch)]])
    rot = rx @ rz

    v = mesh_verts - mesh_verts.mean(axis=0)
    scale = 0.78 * (size * 0.5) / max(1e-5, np.max(np.linalg.norm(v, axis=1)))
    vr = (v @ rot.T) * scale

    p0 = vr[mesh_tris[:, 0]]
    p1 = vr[mesh_tris[:, 1]]
    p2 = vr[mesh_tris[:, 2]]
    fn = np.cross(p1 - p0, p2 - p0)
    lens = np.linalg.norm(fn, axis=1, keepdims=True)
    valid = lens[:, 0] > 1e-8
    p0, p1, p2, fn = p0[valid], p1[valid], p2[valid], fn[valid] / lens[valid]
    fn = np.where(fn[:, 2:3] < 0, -fn, fn)

    # Sample interior barycentric points per triangle according to screen area.
    light_dir = np.array([0.45, 0.55, 0.70])
    light_dir /= np.linalg.norm(light_dir)
    rim_dir = np.array([-0.65, 0.25, 0.45])
    rim_dir /= np.linalg.norm(rim_dir)

    ndotl = np.clip(fn @ light_dir, 0.0, 1.0)
    rim = np.clip(1.0 - np.abs(fn[:, 2]), 0.0, 1.0) ** 2.2 * np.clip(fn @ rim_dir + 0.4, 0.0, 1.0)
    shade = (0.28 + 0.68 * ndotl)[:, None] * np.array(base_rgb) + (0.45 * rim)[:, None] * np.array(spec_rgb)
    shade = np.clip(shade, 0.0, 1.0)

    # Dense stratified barycentric sampling for smooth, gap-free 512x512 silhouette.
    grid = []
    steps = 14
    for i in range(steps + 1):
        for j in range(steps + 1 - i):
            w0 = (i + 0.25) / (steps + 0.75)
            w1 = (j + 0.25) / (steps + 0.75)
            w2 = 1.0 - w0 - w1
            if w2 >= 0.0:
                grid.append((w0, w1, w2))
    bary = np.array(grid, dtype=np.float32)

    pts = (
        p0[:, None, :] * bary[None, :, 0:1]
        + p1[:, None, :] * bary[None, :, 1:2]
        + p2[:, None, :] * bary[None, :, 2:3]
    ).reshape(-1, 3)
    cols = np.repeat(shade, len(bary), axis=0)

    px = np.round(pts[:, 0] + size * 0.5).astype(np.int32)
    py = np.round(size * 0.5 - pts[:, 1]).astype(np.int32)
    pz = pts[:, 2]

    inb = (px >= 1) & (px < size - 1) & (py >= 1) & (py < size - 1)
    px, py, pz, cols = px[inb], py[inb], pz[inb], cols[inb]

    # Sort back-to-front so nearer samples overwrite farther ones vectorially.
    order = np.argsort(pz, kind="mergesort")
    px, py, cols = px[order], py[order], cols[order]

    canvas = np.ones((size, size, 4), dtype=np.float32)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            canvas[py + dy, px + dx, :3] = cols
    return canvas


def generate_guides():
    GUIDES_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Zhenghong Sculpture studio silhouette from existing mesh
    art = next(o for o in bpy.data.objects if "《天地之间》" in o.name and o.type == "MESH")
    verts = np.array([art.matrix_world @ v.co for v in art.data.vertices], dtype=np.float32)
    tris = []
    for p in art.data.polygons:
        vs = p.vertices[:]
        for k in range(1, len(vs) - 1):
            tris.append((vs[0], vs[k], vs[k + 1]))
    tris = np.array(tris, dtype=np.int32)
    img1 = render_mesh_silhouette(verts, tris, yaw_deg=35, pitch_deg=-72, base_rgb=(0.72, 0.07, 0.09), spec_rgb=(1.0, 0.65, 0.55))
    save_rgba_png(GUIDES_DIR / "zhenghong_sculpture_guide.png", img1)

    # 2. Corinthian Capital studio silhouette from column 1 capital faces
    col_obj = bpy.data.objects["交行 · 七根巨柱 · 科林斯柱 1 / 浅米灰浮雕石"]
    c_verts = np.array([col_obj.matrix_world @ v.co for v in col_obj.data.vertices], dtype=np.float32)
    c_tris = []
    for p in col_obj.data.polygons:
        if 30.0 <= p.center.z < 31.74:
            vs = p.vertices[:]
            for k in range(1, len(vs) - 1):
                c_tris.append((vs[0], vs[k], vs[k + 1]))
    c_tris = np.array(c_tris, dtype=np.int32)
    img2 = render_mesh_silhouette(c_verts[np.unique(c_tris)], np.searchsorted(np.unique(c_tris), c_tris),
                                  yaw_deg=48, pitch_deg=-76, base_rgb=(0.78, 0.75, 0.69), spec_rgb=(1.0, 0.96, 0.88))
    save_rgba_png(GUIDES_DIR / "corinthian_capital_guide.png", img2)

    # 3. Guomao Mobius Loop Sculpture parametric guide
    nu, nv = 128, 36
    u = np.linspace(0, 2 * np.pi, nu, endpoint=False)
    v = np.linspace(0, 2 * np.pi, nv, endpoint=False)
    uu, vv = np.meshgrid(u, v, indexing="ij")
    R = 1.5
    r_w = 0.36 + 0.12 * np.cos(2 * uu)
    twist = 2.0 * uu
    nx = np.cos(uu)
    ny = np.sin(uu)
    x = (R + r_w * np.cos(vv) * np.cos(twist)) * nx - r_w * 0.42 * np.sin(vv) * ny
    y = (R + r_w * np.cos(vv) * np.cos(twist)) * ny + r_w * 0.42 * np.sin(vv) * nx
    z = 1.6 + 1.15 * np.sin(uu) + r_w * np.sin(twist) * np.cos(vv)
    m_verts = np.stack([x, y, z], axis=-1).reshape(-1, 3).astype(np.float32)
    m_tris = []
    for i in range(nu):
        i2 = (i + 1) % nu
        for j in range(nv):
            j2 = (j + 1) % nv
            a, b, c, d = i * nv + j, i2 * nv + j, i2 * nv + j2, i * nv + j2
            m_tris.append((a, b, c))
            m_tris.append((a, c, d))
    img3 = render_mesh_silhouette(m_verts, np.array(m_tris, dtype=np.int32),
                                  yaw_deg=32, pitch_deg=-68, base_rgb=(0.78, 0.68, 0.52), spec_rgb=(1.0, 0.96, 0.86))
    save_rgba_png(GUIDES_DIR / "guomao_sculpture_guide.png", img3)


def main():
    WORK_DIR.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0

    groups = {"bank": [], "zhenghong": [], "guomao": []}
    for obj in scene.objects:
        grp = classify_object(obj)
        if grp:
            groups[grp].append(obj)

    mat_cache = {}
    for grp, objs in groups.items():
        for obj in objs:
            if obj.data.users > 1:
                obj.data = obj.data.copy()
            for idx, mat in enumerate(list(obj.data.materials)):
                if is_opaque_arch_material(mat):
                    obj.data.materials[idx] = clone_material_for_group(mat, grp, mat_cache)

    for grp, objs in groups.items():
        pack_group_uv(grp, objs)

    bpy.context.view_layer.update()
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(BAKE_READY_BLEND), compress=True)
    print(
        f"SAVED_BAKE_READY: bank={len(groups['bank'])}, zhenghong={len(groups['zhenghong'])}, guomao={len(groups['guomao'])}, cloned_mats={len(mat_cache)}",
        flush=True,
    )

    generate_guides()

    # Trim distant context for fast Colab upload & Cycles GPU baking.
    keep_names = {o.name for objs in groups.values() for o in objs}
    removed = 0
    for obj in list(scene.objects):
        if obj.type == "LIGHT" or obj.name in keep_names:
            continue
        if obj.type == "MESH":
            if "正弘展车" in obj.name or obj.name.startswith("街景") or obj.get("offline_avenue_traffic"):
                bpy.data.objects.remove(obj, do_unlink=True)
                removed += 1
                continue
            w = np.asarray(obj.matrix_world)
            bb = np.asarray(obj.bound_box)
            bounds = bb @ w[:3, :3].T + w[:3, 3]
            cx, cy = (bounds[:, 0].min() + bounds[:, 0].max()) * 0.5, (bounds[:, 1].min() + bounds[:, 1].max()) * 0.5
            # Keep immediate core blocks for realistic bounce & shadow occlusion, trim outer rings.
            if not (-120.0 < cx < 460.0 and -820.0 < cy < 860.0):
                bpy.data.objects.remove(obj, do_unlink=True)
                removed += 1

    bpy.ops.outliner.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(COLAB_BLEND), compress=True)

    manifest = {
        "source_blend": SRC_BLEND.name,
        "atlases": {k: {"object_count": len(v), "polys": sum(len(o.data.polygons) for o in v)} for k, v in groups.items()},
        "trimmed_objects_removed": removed,
    }
    manifest_path = WORK_DIR / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    with zipfile.ZipFile(INPUT_ZIP, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        zf.write(COLAB_BLEND, arcname="landmarks_for_colab.blend")
        zf.write(manifest_path, arcname="manifest.json")
        for gfile in sorted(GUIDES_DIR.glob("*.png")):
            zf.write(gfile, arcname=f"guides/{gfile.name}")

    zip_mb = INPUT_ZIP.stat().st_size / (1024 * 1024)
    print(f"COLAB_INPUT_ZIP_READY: {INPUT_ZIP} ({zip_mb:.2f} MB), trimmed={removed}", flush=True)


if __name__ == "__main__":
    main()
