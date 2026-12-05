"""Fit dropped kerbs to the four painted arms of the Dongfeng Road junction."""
import math
import bmesh
import bpy
from mathutils import Vector


def finish(name, rgb, roughness):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    bs = mat.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = (*rgb, 1)
    bs.inputs['Roughness'].default_value = roughness
    return mat


def cut_existing_lip(origin, direction, side, start, end):
    # Replace only the old raised kerb in the mouth. Keep the underlying plaza
    # slab and all paving on either side of the pedestrian opening.
    for ob in list(bpy.context.scene.objects):
        if '花园路人行道衔接' not in ob.name or ob.type != 'MESH':
            continue
        mesh=ob.data
        bm=bmesh.new()
        bm.from_mesh(mesh)
        for axis, station in [(side,-2.95),(side,2.95),(direction,start),(direction,end)]:
            bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),
                                   plane_co=origin+axis*station,plane_no=axis,dist=.00001)
        remove=[f for f in bm.faces if abs((f.calc_center_median()-origin).dot(side))<2.94999
                and start-.00001<(f.calc_center_median()-origin).dot(direction)<end+.00001]
        bmesh.ops.delete(bm,geom=remove,context='FACES')
        bm.to_mesh(mesh);bm.free();mesh.update()


def run():
    tag = '东风路口 · 缘石坡道'
    if bpy.data.collections.get(tag):
        return
    collection = bpy.data.collections.new(tag)
    bpy.context.scene.collection.children.link(collection)
    marks = bpy.data.objects['路口 · 防滑斑马线']
    materials = [finish('坡道 · 火烧面灰花岗岩', (.34,.31,.26), .82),
                 finish('坡道 · 浅灰缘石', (.46,.44,.39), .74),
                 finish('坡道 · 触觉警示钉', (.39,.26,.105), .64)]
    deps = bpy.context.evaluated_depsgraph_get()

    def surface(p):
        hit, co, _, _, obj, _ = bpy.context.scene.ray_cast(
            deps, (p.x, p.y, 1.6), (0, 0, -1), distance=2.0)
        return (obj.name, co.z) if hit else ('', 0.)

    def is_road(p):
        name, height = surface(p)
        return .75 < height < .82 and ('路 · ' in name or '斑马线' in name)

    center = Vector((241.9, 762.6, 0))
    for index in range(8):
        stripes = list(marks.data.polygons)[11*index:11*(index+1)]
        end = max((p.center.copy() for p in (stripes[0], stripes[-1])), key=lambda p: (p-center).length)
        direction = (end-stripes[5].center).normalized()
        # Two northern zebra ends meet frontage lanes at grade. Continue to
        # the nearest outer kerb, perpendicular to that lane, at these returns.
        if index in (5, 7):
            end += (5.8 if index == 5 else 2.2) * direction
            direction = Vector((-1 if index == 5 else 1, 0, 0))
        side = Vector((-direction.y, direction.x, 0))
        # Solve against the existing carriageway edge at both ends of the mouth.
        def edge_at(offset):
            p = end + offset * side
            lo, hi = 0., 0.
            while hi < 18. and is_road(p + direction*hi):
                lo, hi = hi, hi + .1
            for _ in range(11):
                mid = (lo + hi)*.5
                if is_road(p+direction*mid):
                    lo = mid
                else:
                    hi = mid
            return hi
        near, far = edge_at(-1.65), edge_at(1.65)
        origin = end + direction*((near+far)*.5)
        skew = (far-near)/3.3
        def point(s,t,z):
            p = origin + side*s + direction*(t + skew*s)
            return (p.x,p.y,z)
        def at(t):
            return surface(origin+direction*t)[1]
        next_lane = next((k*.1 for k in range(7,138) if is_road(origin+direction*(k*.1))), None)
        road_h = .78
        crest = .918
        front = -.03
        plaza = index in (0,1,4,5,6,7)
        if plaza:
            rear=at(4.3)
            length=max(3.85,(road_h-rear)*15)
            crest=road_h
            profile=[(front,.783),(.28,.784),(length,rear if index in (1,5,6,7) else rear+.003)]
        elif next_lane is not None:
            length = next_lane
            crest = min(crest, road_h + max(0., length-.30)/30.)
            approach = max(.32,(crest-road_h)*13.)
            profile = [(front,.783), (approach,crest), (length-approach,crest), (length,.783)]
        else:
            approach = max(.60, (crest-road_h)*13.)
            rear = at(approach+2.1)
            length = max(.8, abs(crest-rear)*13.)
            rear = at(approach+1.35+length)
            length = max(.8, abs(crest-rear)*13.)
            profile = [(front,.783), (front+approach,crest), (approach+1.35,crest),
                       (approach+1.35+length, rear+.003)]
        # Insert distinct shallow rows for the inset warning field at the toe.
        def height(t):
            for (a,h),(b,k) in zip(profile,profile[1:]):
                if t <= b:
                    return h+(k-h)*(t-a)/max(.00001,b-a)
            return profile[-1][1]
        vertices, faces, indices = [], [], []
        def face(points,slot):
            start=len(vertices)
            # Face winding follows the upward side on all walkable surfaces.
            vertices.extend(points)
            faces.append(tuple(range(start,start+len(points))))
            indices.append(slot)
        rows = sorted({a for a,h in profile} | {front+.13,front+.42})
        widths = [-2.95,-1.65,1.65,2.95]
        def wing(s,t):
            lift = max(0, abs(s)-1.65)/1.30 * .108
            taper = min(1,max(0,(profile[-1][0]-t)/1.35))
            if plaza and abs(s)>1.65:
                # Flared cheeks meet the surrounding plaza granite along both edges.
                sample=Vector(point(s,t+.012,0))
                return surface(sample)[1]+.002 if t>0 else max(.781,surface(sample)[1]+.002)
            return height(t)+lift*taper
        if plaza:
            rows=sorted(set(rows)|{.85,1.50,2.10,2.8})
        for t0,t1 in zip(rows, rows[1:]):
            for s0,s1 in zip(widths,widths[1:]):
                face([point(s,t,wing(s,t)) for s,t in [(s0,t0),(s0,t1),(s1,t1),(s1,t0)]],
                     int(abs((s0+s1)/2)>1.65 or t1<=front+.13))
            for s in (widths[0],widths[-1]):
                face([point(s,t,z) for t,z in [(t0,.0),(t0,wing(s,t0)),(t1,wing(s,t1)),(t1,.0)]],1)
        for s0,s1 in zip(widths,widths[1:]):
            face([point(s,front,z) for s,z in [(s0,.0),(s1,.0),(s1,wing(s1,front)),(s0,wing(s0,front))]],1)
        for row in range(3):
            t=front+.215+row*.072
            for col in range(39):
                s=(col-19)*.080
                pts=[point(s+.016*math.cos(k*math.tau/8), t+.016*math.sin(k*math.tau/8),height(t)+.005) for k in reversed(range(8))]
                face(pts,2)
        if index==0:
            cut_existing_lip(origin,direction,side,front,profile[-1][0])
        mesh=bpy.data.meshes.new(tag)
        mesh.from_pydata(vertices,[],faces)
        pavement=bpy.data.materials.get('北广场 · 压顶花岗岩 · 雨后')
        for k,m in enumerate(materials): mesh.materials.append(pavement if k<2 and pavement else m)
        for p,i in zip(mesh.polygons,indices): p.material_index=i
        mesh.update()
        layer=mesh.uv_layers.new(name='StreetSurfaceMeters')
        for f in mesh.polygons:
            for li in f.loop_indices:
                v=mesh.vertices[mesh.loops[li].vertex_index].co
                layer.uv[li].vector=(v.x/2,v.y/2) if abs(f.normal.z)>.40 else ((v.x if abs(f.normal.x)<abs(f.normal.y) else v.y)/2,v.z/2)
        ob=bpy.data.objects.new(tag+' %02d'%(index+1),mesh)
        collection.objects.link(ob)
        ob['落差_m']=round(crest-road_h,4)
        ob['入口净宽_m']=3.3
        print('KERB',index, tuple(round(v,2) for v in origin[:2]),round(skew,2),profile,flush=True)
