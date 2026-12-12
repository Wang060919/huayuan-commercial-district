"""Create a portable Blender master from the uncompressed district export."""
import bpy
from pathlib import Path
import json
from math import radians
from mathutils import Vector
import sys

base, output = [Path(x).resolve() for x in sys.argv[sys.argv.index("--") + 1:]]
if output.exists():
    raise FileExistsError(output)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = '花园路商圈 · 静态建筑'
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1
scene.render.engine = 'CYCLES'
scene.cycles.samples = 64
scene.cycles.use_denoising = True
scene.render.resolution_x, scene.render.resolution_y = 3840, 2160
scene.render.resolution_percentage = 100
source = base / 'district-source.glb'
assert bpy.ops.import_scene.gltf(filepath=str(source), import_pack_images=True) == {'FINISHED'}

def collection(name):
    result = bpy.data.collections.new(name)
    scene.collection.children.link(result)
    return result

def move(obj, dst):
    for old in tuple(obj.users_collection):
        old.objects.unlink(obj)
    dst.objects.link(obj)

# Keep native transforms and parents intact. Use a separate collection per site.
groups = [
    ('01 正弘城', ('正弘', '展车', '入口艺术')),
    ('02 交通银行', ('交通银行', '交行', '钟楼')),
    ('03 凯旋广场', ('凯旋', '万达坊')),
    ('04 东风路西侧', ('世玺',)),
    ('05 丹尼斯与农业路', ('丹尼斯', '农业路高架')),
    ('06 国贸 360', ('国贸', '新田360', '新田 360', '招银')),
    ('07 道路及铺装', ('花园路', '东风路', '路面', '街树', '道路', '关虎屯', '农科路')),
]
buckets = [(collection(n), keys) for n, keys in groups]
other = collection('08 街区及底座')
for ob in list(scene.objects):
    line = ob.name
    parent = ob.parent
    while parent:
        line = parent.name + '/' + line
        parent = parent.parent
    move(ob, next((b for b, keys in buckets if any(k in line for k in keys)), other))
views = collection('09 对照机位与日光')
def point(p):
    x, y, z = p
    return Vector((x, -z, y))
viewports = json.loads((base / 'viewports.json').read_text())
for key, data in viewports.items():
    cam = bpy.data.cameras.new(data['title'])
    cam.sensor_fit = 'VERTICAL'
    cam.angle_y = radians(data['fov'])
    cam.clip_start, cam.clip_end = .12, 16000
    cam.display_size = 1.7
    eye = bpy.data.objects.new(data['title'], cam)
    views.objects.link(eye)
    eye.location = point(data['eye'])
    eye.rotation_euler = (point(data['aim']) - eye.location).to_track_quat('-Z', 'Y').to_euler()
    eye['web_view'] = key
    if key == 'skyline':
        scene.camera = eye
world = scene.world = bpy.data.worlds.new('日间漫射天空')
world.use_nodes = True
bg = world.node_tree.nodes.get('Background')
bg.inputs[0].default_value = (.54, .68, .88, 1)
bg.inputs[1].default_value = .72
sun = bpy.data.lights.new('西斜日光', 'SUN')
sun.energy = 3.9
sun.angle = radians(3.1)
sun.color = (1, .89, .76)
obj = bpy.data.objects.new(sun.name, sun)
obj.rotation_euler = Vector((-.48,.33,-.81)).to_track_quat('-Z','Y').to_euler()
views.objects.link(obj)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type != 'VIEW_3D':
            continue
        space = area.spaces.active
        space.clip_start = .1
        space.clip_end = 16000
        space.overlay.show_overlays = False
        space.shading.color_type = 'MATERIAL'
        space.shading.show_cavity = True
        space.shading.cavity_type = 'WORLD'
        space.region_3d.view_perspective = 'CAMERA'
        space.region_3d.view_camera_zoom = 10
scene['说明'] = '原始精度建筑模型。照片拟合，未经现场测绘。地铁站口、动态交通、天气和部分绿化由网页版实时生成。'
scene['坐标'] = '1 单位 = 1 米。网页 (x,y,z) 映射为 Blender (x,-z,y)。'
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.file.pack_all()
missing = [im.name for im in bpy.data.images if im.source == 'FILE' and not im.packed_file]
if missing:
    raise RuntimeError(missing)
assert scene.camera and len(views.objects) == len(viewports) + 1
assert all(len(c.objects) for c,_ in buckets)
assert bpy.ops.wm.save_as_mainfile(filepath=str(output), compress=True) == {'FINISHED'}
print('MASTER_OK', len(scene.objects), len(bpy.data.images), [len(c.objects) for c,_ in buckets])
