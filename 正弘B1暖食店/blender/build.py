"""Run with Blender --background --factory-startup --python-exit-code 1 -P build.py."""

import bpy, sys, os, time, math
from mathutils import Vector
from pathlib import Path

start = time.monotonic()
sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
bpy.ops.wm.read_factory_settings(use_empty=True)
from geometry import finish
from frontage import floor, concourse, facade

out = Path(os.environ.get("S03_OUT", HERE.parent / "模型")).resolve()
out.mkdir(exist_ok=True, parents=True)
s = bpy.context.scene
s.name = "正弘 B1 暖食 · 室内样板"
s.unit_settings.system = "METRIC"
s.unit_settings.scale_length = 1
s["project"] = "TwinFlow / S03 / 正弘 B1 暖食"
s["design_note"] = "商户、菜单与空间布局为演示设计，非现场测绘。入店门槛为局部坐标原点。"
s["floor_y"] = -3.8
s["district_x"] = 175.0
s["district_z"] = -735.0
s["room_yaw"] = 2.899
s["table_count"] = 5
s["seat_count"] = 14
s.render.engine = "CYCLES"
s.cycles.samples = 32
s.cycles.use_denoising = True
s.cycles.max_bounces = 8
s.cycles.diffuse_bounces = 4
s.cycles.glossy_bounces = 4
s.cycles.transparent_max_bounces = 12
s.cycles.sample_clamp_indirect = 5
s.render.resolution_x = 1920
s.render.resolution_y = 1080
s.render.resolution_percentage = 100
s.render.image_settings.file_format = "PNG"
s.render.image_settings.color_mode = "RGB"
s.view_settings.view_transform = "AgX"
s.view_settings.look = "AgX - Medium High Contrast"
s.view_settings.exposure = 0.08
s.view_settings.use_white_balance = True
s.view_settings.white_balance_temperature = 4930
s.view_settings.white_balance_tint = 1.0
s.world = bpy.data.worlds.new("室内环境")
s.world.use_nodes = True
s.world.node_tree.nodes.get("Background").inputs[0].default_value = (0.41, 0.47, 0.60, 1)
s.world.node_tree.nodes.get("Background").inputs[1].default_value = 0.22


def camera(name, pos, aim, lens, shift=0.0):
    data = bpy.data.cameras.new(name)
    data.lens = lens
    data.clip_start = 0.025
    data.clip_end = 120.0
    data.shift_y = shift
    cam = bpy.data.objects.new(name, data)
    s.collection.objects.link(cam)
    cam.location = pos
    cam.rotation_euler = (Vector(aim) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    return cam


from dining import interior
from furniture import dining
from kitchen import kitchen
from figures import people

floor()
concourse()
facade()
interior()
dining()
kitchen()
people()
print("Forms built in", round(time.monotonic() - start, 2), flush=True)
finish()
s.camera = camera("01 · 门面", (0, -7.47, 1.74), (0, 1.55, 1.74), 24, 0.017)
camera("02 · 入店", (-0.45, 0.61, 1.59), (0.09, 5.24, 1.59), 17, -0.028)
camera("03 · 卡座", (1.42, 1.86, 1.54), (-2.6, 4.38, 1.54), 23, -0.028)
camera("04 · 双人席", (0.0, 5.4, 1.31), (3.94, 3.92, 1.25), 24, -0.027)
camera("05 · 出餐口", (0.19, 2.73, 1.55), (-0.12, 7.6, 1.55), 20, 0.032)
camera("06 · 归途", (-0.98, 6.51, 1.67), (0.72, 0.5, 1.59), 19, -0.025)
camera("07 · 餐桌", (-1.98, 1.69, 1.494), (-3.417, 2.21, 0.856), 32)
camera("08 · 灯箱", (4.8, -6.44, 1.63), (0.05, 0.15, 1.74), 24, 0.028)
camera("09 · 门厅", (-3.54, -4.82, 1.69), (0.44, 0.22, 1.59), 22, 0.03)
camera("10 · 席间", (-3.46, 4.91, 1.33), (1.2, 3.57, 1.35), 21)
camera("11 · 立面", (0, -6.12, 1.56), (0, 1.3, 1.56), 21, 0.045)
camera("12 · 迎宾", (-0.71, -0.071, 1.519), (2.631, 1.186, 1.468), 26)
camera("13 · 进门", (-0.559, -0.861, 1.52), (0.651, 3.238, 1.386), 16)
camera("14 · 席上", (-0.42, 3.649, 1.23), (3.38, 5.678, 1.21), 35)
camera("15 · 正对明档", (0.208, 5.43, 1.602), (-0.173, 7.683, 1.545), 37)
camera("16 · 堂食全景", (1.02, 0.404, 1.616), (-1.12, 4.375, 1.39), 18)
camera("17 · 小憩", (0.122, 1.91, 1.522), (3.771, 3.965, 1.273), 24)
camera("18 · 候餐", (-3.864, -6.336, 1.612), (0.123, 1.411, 1.696), 24, 0.025)
bird = camera("19 · 剖透视", (3.11, -14.17, 15.112), (0, 4.59, 1.33), 23)
bird.data.type = "ORTHO"
bird.data.ortho_scale = 21.58
camera("20 · 菌菇汤", (-2.879, 1.071, 1.461), (-3.499, 1.953, 0.841), 38)
camera("21 · 就座", (-2.698, 1.896, 1.295), (-3.547, 1.917, 0.827), 19)
camera("22 · 双人餐桌", (2.611, 4.08, 1.24), (3.426, 4.06, 0.948), 20)
camera("23 · 门店漫游", (-0.404, -1.241, 1.56), (0.301, 4.239, 1.411), 17)
camera("24 · 从卡座看店内", (-2.244, 1.693, 1.539), (0.306, 4.252, 1.391), 20)
for obj in s.objects:
    obj.select_set(False)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            v = area.spaces.active
            v.region_3d.view_perspective = "CAMERA"
            v.overlay.show_overlays = False
            v.clip_start = 0.02
            v.shading.type = "MATERIAL"
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(out / "正弘B1暖食店.blend"), compress=True)
print("S03_BUILD_OK", round(time.monotonic() - start, 2), flush=True)
