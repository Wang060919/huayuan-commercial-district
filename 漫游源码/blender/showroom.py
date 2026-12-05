"""Fit the licensed Ferrari mesh to the existing elliptical stone plinth."""
from pathlib import Path
from math import radians
import bpy
import bmesh
from mathutils import Matrix, Vector


def replace_car():
    for ob in list(bpy.context.scene.objects):
        if '转角体验橱窗 · 车辆及展台' not in ob.name:
            continue
        finish=ob.name.rsplit(' / ',1)[-1]
        if finish=='乳白灯片':
            # This batch also contains the showroom ceiling lights.
            bm=bmesh.new()
            bm.from_mesh(ob.data)
            bmesh.ops.delete(bm,geom=[f for f in bm.faces if max(v.co.z for v in f.verts)<2.5],context='FACES')
            bm.to_mesh(ob.data)
            bm.free()
        elif finish!='象牙洞石':
            bpy.data.objects.remove(ob,do_unlink=True)

    asset=Path(__file__).resolve().parents[1]/'assets'/'car.glb'
    before=set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(asset))
    imported=set(bpy.context.scene.objects)-before
    wheels=[o for o in imported if o.type=='MESH' and o.name.split('.')[0]=='tire']
    if len(wheels)!=4:
        raise ValueError('Expected four Ferrari tyres')
    sole=min((o.matrix_world@v.co).z for o in wheels for v in o.data.vertices)
    # One wheel hub sits 2.6 mm high in the supplied suspension pose.
    for wheel in wheels:
        delta=min((wheel.matrix_world@v.co).z for v in wheel.data.vertices)-sole
        hub=wheel.parent
        hub.matrix_world=Matrix.Translation(Vector((0,0,-delta)))@hub.matrix_world
    bpy.context.view_layer.update()
    paint=next(o for o in imported if o.name=='body').data.materials[0]
    paint.name='展车 · 珠光白陶瓷漆'
    bs=paint.node_tree.nodes.get('Principled BSDF')
    for k,v in [('Base Color',(.86,.90,.93,1)),('Metallic',.34),('Roughness',.24),('Coat Weight',.82),('Coat Roughness',.14)]:
        bs.inputs[k].default_value=v
    glazing=next(o for o in imported if o.name=='glass').data.materials[0]
    bs=glazing.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(.14,.21,.25,1)
    bs.inputs['Alpha'].default_value=.43
    bs.inputs['Roughness'].default_value=.14
    # Local +Y is the nose. Turn the car along the diagonal front glazing.
    transform=Matrix.Translation(Vector((209.45,724.43,.787-sole))) @ Matrix.Rotation(radians(-80),4,'Z')
    for o in imported:
        if not o.parent or o.parent not in imported:
            o.matrix_world=transform@o.matrix_world
        o.name='正弘展车 · '+o.name
    bpy.context.view_layer.update()
    print('SHOWROOM_TYRES', [round(min((o.matrix_world@v.co).z for v in o.data.vertices),5) for o in wheels],flush=True)
