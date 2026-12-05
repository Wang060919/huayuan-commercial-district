"""Street trees and clothed adult silhouettes for the metre-scale Blender scene."""
from collections import defaultdict
from pathlib import Path
from math import atan2, cos, pi, sin
import json
import subprocess

import bmesh
import bpy
from mathutils import Vector, kdtree

SRC = Path(__file__).resolve().parents[1] / 'src'


def layout():
    source = (SRC / 'trees-layout.js').read_text()
    entries = json.loads(source.split('export const treeRoots =', 1)[1].strip().rstrip(';'))
    return [Vector((x, -z, ground)) for x, ground, z, top in entries]


def foliage_normals(leaves, roots, index):
    """Center the shading sphere on the foliage mass, including asymmetric trees."""
    sums = [Vector((0, 0, 0)) for _ in roots]
    counts = [0] * len(roots)
    ownership = {}
    for ob in leaves:
        owners = []
        for p in ob.data.vertices:
            _, tree, _ = index.find((p.co.x, p.co.y, 0))
            owners.append(tree)
            sums[tree] += p.co
            counts[tree] += 1
        ownership[ob] = owners
    centers = [s / max(1, n) for s, n in zip(sums, counts)]
    for ob, owners in ownership.items():
        me = ob.data
        for face in me.polygons:
            radial = face.center - centers[owners[face.vertices[0]]]
            if radial.dot(face.normal) < 0:
                face.flip()
            face.use_smooth = True
        me.update()
        normals = []
        for v, tree in zip(me.vertices, owners):
            r = (v.co - centers[tree]).normalized()
            n = v.normal.copy()
            if n.dot(r) < 0:
                n.negate()
            normals.append((.9 * r + .1 * n).normalized())
        me.normals_split_custom_set_from_vertices(normals)
        ob['canopy_radial_weight'] = .9
    return sum(counts)


def root_flares(bark, roots, index):
    """Continue each existing trunk shell into a fluted root collar."""
    bm = bmesh.new()
    bm.from_mesh(bark.data)
    # The source taper loops wind toward the trunk axis. Correct that winding
    # before stitching the outward-facing collar to the original stem.
    for face in bm.faces:
        face.normal_flip()
    low = [v for v in bm.verts if v.co.z < .55]
    bmesh.ops.remove_doubles(bm, verts=low, dist=.0008)
    rings = defaultdict(list)
    for v in bm.verts:
        if v.co.z < .55:
            _, tree, _ = index.find((v.co.x, v.co.y, 0))
            rings[tree].append(v)
    deps = bpy.context.evaluated_depsgraph_get()
    for tree, base in rings.items():
        center = sum((v.co for v in base), Vector((0,0,0))) / len(base)
        base.sort(key=lambda v: atan2(v.co.y-center.y, v.co.x-center.x))
        if len(base) != 8:
            raise ValueError(f'Unexpected street trunk section at {center}: {len(base)}')
        elevations = []
        for v in base:
            direction = Vector((v.co.x-center.x, v.co.y-center.y, 0)).normalized()
            origin = center + .29 * direction
            origin.z = center.z + .4
            hit, p, _, _, ob, _ = bpy.context.scene.ray_cast(deps, origin, (0,0,-1), distance=3)
            elevations.append(min(center.z+.14,p.z) if hit and ob != bark else center.z)
        for v in base:
            top = max((e.other_vert(v) for e in v.link_edges), key=lambda v: v.co.z)
            v.co = v.co.lerp(top.co, .46 / (top.co.z - v.co.z))
        upper = base
        for band, (height, radius) in enumerate([(.24,.132),(.095,.173),(-.018,.228)]):
            lower = []
            for j, v in enumerate(base):
                delta = v.co - center
                angle = atan2(delta.y, delta.x)
                toe = (.5+.5*cos(4*angle+tree*.8))**2
                width = radius + toe*[.018,.080,.186][band]
                z = max(elevations[j],center.z) + height if band<2 else elevations[j]+height
                lower.append(bm.verts.new((center.x+width*cos(angle),center.y+width*sin(angle),z)))
            for j in range(len(base)):
                k=(j+1)%len(base)
                face = bm.faces.new((lower[j],lower[k],upper[k],upper[j]))
                face.smooth=True
            upper=lower
    bm.normal_update()
    bm.to_mesh(bark.data)
    bm.free()
    bark.data.update()
    bark['flared_tree_count'] = len(rings)
    return len(rings)


def make_material(name, rgb, roughness):
    m = bpy.data.materials.new(name)
    def linear(v):
        s = v/255
        return s/12.92 if s <= .04045 else ((s+.055)/1.055)**2.4
    color = tuple(linear((rgb>>k) & 255) for k in (16,8,0))+(1,)
    m.diffuse_color = color
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = color
    p.inputs['Roughness'].default_value = roughness
    return m


def static_walkers():
    module = (SRC / 'adult-mesh.js').as_uri()
    code = """
      const {adultMesh, palettes} = await import(process.argv[1]);
      console.log(JSON.stringify([0,1].map((s) => ({
        ...adultMesh(s, s===0 ? .3 : 1.5, s===0 ? .18 : .72), colors: palettes[s]
      }))));
    """
    adults = json.loads(subprocess.check_output(['node','--input-type=module','-e',code,module],text=True))
    old = [o for o in bpy.context.scene.objects if '人体比例示意' in o.name]
    coll = old[0].users_collection[0] if old else bpy.context.scene.collection
    for ob in old:
        bpy.data.objects.remove(ob, do_unlink=True)
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    for i, ((x,y,angle,scale), mesh) in enumerate(zip([(209.6,735.4,-.5,.99),(197.4,736,1.2,1.02)],adults)):
        name = '北广场 · 羊毛长大衣' if i == 0 else '北广场 · 风衣步行者'
        positions = [(x,-z,h) for x,h,z in mesh['points']]
        me = bpy.data.meshes.new(name)
        me.from_pydata(positions,[],mesh['faces'])
        ob = bpy.data.objects.new(name,me)
        coll.objects.link(ob)
        hit,co,*_ = bpy.context.scene.ray_cast(deps,(x,y,1.2),(0,0,-1),distance=2)
        ob.location=(x,y,co.z if hit else .527)
        ob.rotation_euler.z = pi + angle
        ob.scale=(scale,scale,scale)
        for part, color in zip(['面料','领口与袖口','长裤','皮鞋','肤色','发际','翻驳领'],mesh['colors']):
            me.materials.append(make_material(name+' · '+part,color,.58 if part=='皮鞋' else .88))
        for poly, slot in zip(me.polygons,mesh['finishes']):
            poly.material_index = slot
            poly.use_smooth = True
        me.update()
        uv = me.uv_layers.new(name='Metres')
        for p in me.polygons:
            axis = max(range(3),key=lambda a: abs(p.normal[a]))
            a,b = [(1,2),(0,2),(0,1)][axis]
            for li in p.loop_indices:
                v=me.vertices[me.loops[li].vertex_index].co
                uv.data[li].uv=(v[a]*scale,v[b]*scale)
        ob['standing_heads'] = round(1.749/.226,2)


def run():
    scene = bpy.context.scene
    if scene.get('street_life_tailoring') == 1:
        return
    roots=layout()
    index=kdtree.KDTree(len(roots))
    for i,r in enumerate(roots):
        index.insert((r.x,r.y,0),i)
    index.balance()
    trees=[o for o in scene.objects if '道树 · 枝干与叶片' in o.name and o.type=='MESH']
    bark=next(o for o in trees if '灰褐树皮' in o.name)
    samples=foliage_normals([o for o in trees if o!=bark],roots,index)
    count=root_flares(bark,roots,index)
    static_walkers()
    scene['street_life_tailoring']=1
    print(f'STREET_LIFE {count} flared trunks, {samples} bent leaf vertices, 2 tailored adults', flush=True)
