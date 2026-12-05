"""Bake the street viewer's granite kerbs into the editable metric model."""
import json
import math
from pathlib import Path

import bmesh
import bpy

def run():
    if bpy.data.objects.get('花园路 · 微倒角花岗岩缘石'):
        return
    source=(Path(__file__).resolve().parents[1]/'src/road-layout.js').read_text()
    stones=json.loads(source.partition('=')[2].strip().rstrip(';'))['curb']
    bm=bmesh.new()
    for x,south,angle,length in stones:
        rows=[]
        for z in (.48,.665):
            rows.append([bm.verts.new((x+math.cos(angle)*w+math.sin(angle)*s,
                                       -south+math.sin(angle)*w-math.cos(angle)*s,z))
                         for w,s in ((-.13,-length/2),(.13,-length/2),(.13,length/2),(-.13,length/2))])
        bm.faces.new(rows[0]);bm.faces.new(rows[1][::-1])
        for k in range(4):
            j=(k+1)%4
            bm.faces.new((rows[0][k],rows[1][k],rows[1][j],rows[0][j]))
    bmesh.ops.bevel(bm,geom=list(bm.edges),offset=.012,segments=1,affect='EDGES')
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    for f in bm.faces:f.smooth=True
    mesh=bpy.data.meshes.new('12mm单段石材倒角')
    bm.to_mesh(mesh);bm.free();mesh.update()
    mat=bpy.data.materials.new('街道 · 暖灰花岗岩缘石')
    mat.use_nodes=True
    shader=mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(.31,.265,.207,1)
    shader.inputs['Roughness'].default_value=.78
    mesh.materials.append(mat)
    ob=bpy.data.objects.new('花园路 · 微倒角花岗岩缘石',mesh)
    bpy.context.scene.collection.objects.link(ob)
    wn=ob.modifiers.new('加权面法线','WEIGHTED_NORMAL')
    wn.mode='FACE_AREA_WITH_ANGLE'
    with bpy.context.temp_override(object=ob,active_object=ob):
        bpy.ops.object.modifier_apply(modifier=wn.name)
    ob['nativeStreetKerbs']=True
    ob['edge_chamfer_mm']=12
