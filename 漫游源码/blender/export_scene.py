"""Upgrade the loaded architectural scene and write its editable and glTF versions."""
import sys
from pathlib import Path
import bpy

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bank_clock
import budget
import crossings
import kerbstones
import architecture
import glass_sculpture
import showroom
import street_life
import surfaces
from tangent_frames import complete_frames

if '--' not in sys.argv or len(sys.argv[sys.argv.index('--')+1:]) != 1:
    raise ValueError('Pass -- followed by the destination directory.')
output = Path(sys.argv[-1]).resolve()
output.mkdir(parents=True,exist_ok=True)
stem = output/'花园路商圈·建筑展示版'
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
scene.unit_settings.scale_length=1.
if not scene.get('tectonic_asset_version'):
    bank_clock.clear_old_bank()
    bank_clock.build_bank()
    budget.run()
    crossings.run()
    kerbstones.run()
    architecture.run()
    glass_sculpture.run()
    street_life.run()
    surfaces.run()
    showroom.replace_car()
    scene['tectonic_asset_version']=2
if scene.get('tectonic_asset_version') != 2 or not scene.get('bank_ddab2391_cleared'):
    raise ValueError('Rebuild this older upgraded scene from 构造升级前场景.blend.')
bpy.context.view_layer.update()
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(stem.with_suffix('.blend')),compress=True)
glb=stem.with_suffix('.glb')
# The editable scene keeps its offline fleet. The web viewer instantiates moving vehicles.
offline = set()
for obj in scene.objects:
    if obj.get('offline_avenue_traffic') or (obj.name.startswith('街景') and '静态车辆' in obj.name):
        offline.update([obj, *obj.children_recursive])
for obj in offline:
    obj.hide_viewport = True
print('EXCLUDED_STATIC_TRAFFIC', len(offline), flush=True)
bpy.ops.export_scene.gltf(use_visible=True,filepath=str(glb),export_format='GLB',export_texcoords=True,
                          export_normals=True,export_tangents=False,export_extras=True,
                          export_attributes=False,export_yup=True,export_animations=False,
                          export_lights=False,export_cameras=False,
                          export_copyright='OpenStreetMap (ODbL), East Asian Buildings (Shi et al., CC BY 4.0 via Overture), CNBH-10m (Wu et al., CC BY 4.0), Poly Haven (CC0). Landmark details are architectural visualizations.')
complete_frames(glb)
