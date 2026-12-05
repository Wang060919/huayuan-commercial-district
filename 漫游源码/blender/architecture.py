"""Fabrication details for the Huayuan Road landmarks. Blender coordinates are metres."""
import math
import re
from collections import defaultdict

import bmesh
import bpy
from mathutils import Vector, geometry
from mathutils.bvhtree import BVHTree


UP = Vector((0, 0, 1))
COLLECTION = "建筑构造 · 步行尺度金属与石作"
HARD = re.compile("铝|金属|石灰|花岗|磨石|洞石|石材|钛|古铜|黄铜|暖铜|拉丝|香槟|灰檐|"
                  "门头|深铜|包框|型材|石墨|矿物|架空石|镍|木座|石作|暗缝|阴影槽|"
                  "石色|压顶|压条|细框|折面|石板|氧化|烟灰洞石|窗框|挑檐|木座|阳台与楼板|"
                  "石屑|嵌带|勒脚|滴水|钣金|石皮|铸铁|檐口槽|暖灰百叶|灰基座|浮雕石")
SOFT = re.compile("玻璃|灯片|灯带|灯光|字面|凸字|字标|标字|字及行徽|植栽|树冠|空调|树皮")
EXCLUDE = re.compile("住宅|塔冠|双塔|办公间|办公套间|转换层通风带|弧面玻璃与石色冠脊|"
                     "分扇与逐层|塔楼字|独立店招|历史导购|雨棚字|悬挑字|主标识|发光字|英文标识|"
                     "屋顶花园|屋面平台|机电|实际可开启|横向层带|高区|金属交通银行|工位|弧形塔|"
                     "软装|裙房示意|雕塑")
PREFIX = ("正弘", "国贸", "交行", "新田", "花园路檐沟", "裙房北面", "展厅", "北入口", "北广场")
FAB = "构造 · "
def material(name, rgb, rough, metal=0, emission=0):
    label = FAB + name
    mat = bpy.data.materials.get(label) or bpy.data.materials.new(label)
    mat.use_nodes = True
    color = tuple((c / 255 / 12.92 if c / 255 < .04045 else ((c / 255 + .055) / 1.055) ** 2.4) for c in rgb) + (1,)
    bs = mat.node_tree.nodes.get('Principled BSDF')
    for key, val in [('Base Color', color), ('Metallic', metal), ('Roughness', rough),
                     ('Emission Color', color), ('Emission Strength', emission)]:
        bs.inputs[key].default_value = val
    mat.diffuse_color = color
    return mat


class Fabrication:
    def __init__(self):
        self.groups = defaultdict(list)
        self.graphite = material('滚砂黑钛踢脚座', (61,65,66), .32, .72)
        self.stone = material('细荔面灰麻散水石', (144,139,129), .67, .03)
        self.trim = material('钛灰缎面折边', (153,154,148), .30, .76)
        self.dark = material('EPDM 暗缝内衬', (34,36,38), .81)
        self.drain = material('沟内耐候钢', (49,48,46), .67, .48)
        self.blade = material('亚光铝百叶', (103,111,114), .36, .68)
        self.lamp = material('穿孔板背后琥珀扩散片', (233,170,110), .51, .08, 1.4)

    def face(self, name, mat, pts, uv=None):
        self.groups[name].append((mat, [Vector(p) for p in pts], uv))

    def sides(self, name, mat, low, high):
        for i in range(len(low)):
            j = (i + 1) % len(low)
            self.face(name, mat, [low[i], low[j], high[j], high[i]])

    def finish(self):
        collection = bpy.data.collections.get(COLLECTION) or bpy.data.collections.new(COLLECTION)
        if not collection.users:
            bpy.context.scene.collection.children.link(collection)
        for name, polys in self.groups.items():
            verts, faces, slots = [], [], {}
            for mat, pts, _ in polys:
                slots.setdefault(mat, len(slots))
                faces.append(tuple(range(len(verts), len(verts) + len(pts))))
                verts.extend(pts)
            mesh = bpy.data.meshes.new(name)
            mesh.from_pydata(verts, [], faces)
            for mat in slots:
                mesh.materials.append(mat)
            mesh.update()
            uv = mesh.uv_layers.new(name="Metric surface")
            for f, (mat, pts, uvs) in zip(mesh.polygons, polys):
                f.material_index = slots[mat]
                # Keep the cutout textile on a fixed physical pitch. Other detail uses 1 tile/m.
                axis = max(range(3), key=lambda i: abs(f.normal[i]))
                dims = ((1,2),(0,2),(0,1))[axis]
                coords = uvs or [(p[dims[0]],p[dims[1]]) for p in pts]
                for k, v in zip(f.loop_indices, coords):
                    uv.data[k].uv = v
            o = bpy.data.objects.new(FAB + name, mesh)
            collection.objects.link(o)
            yield o


def punch_finish(source):
    """Packed alpha-test tile. Its 14 mm repeat represents a 5.2 mm round perforation."""
    import numpy as np
    name = FAB + '激光穿孔折铝'
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = source.copy()
    mat.name = name
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = .34
    shader.inputs['Metallic'].default_value = .66
    n = 64
    yy,xx = np.mgrid[0:n,0:n]
    radius = np.sqrt((xx+.5-n*.5)**2 + (yy+.5-n*.5)**2)
    px = np.ones((n,n,4),dtype=np.float32)
    px[:,:,3] = np.clip(radius - n*(.0026/.014)+.5,0,1)
    image = bpy.data.images.new('激光微孔 · 14mm节距', n, n, alpha=True)
    image.pixels.foreach_set(px.ravel())
    image.pack()
    node = mat.node_tree.nodes.new('ShaderNodeTexImage')
    node.image = image
    mat.surface_render_method = 'DITHERED'
    # A binary threshold maps to glTF alphaMode MASK in the Blender exporter.
    gate = mat.node_tree.nodes.new('ShaderNodeMath')
    gate.operation = 'GREATER_THAN'
    gate.inputs[1].default_value = .48
    mat.node_tree.links.new(node.outputs['Alpha'], gate.inputs[0])
    mat.node_tree.links.new(gate.outputs[0], shader.inputs['Alpha'])
    return mat


def folded_cassettes(fab):
    o = next(o for o in bpy.context.scene.objects if '折板侧翼与转角返边' in o.name)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    cut = []
    for f in bm.faces:
        source = o.data.materials[f.material_index]
        if '云母铝折面' not in source.name or len(f.verts) != 3:
            continue
        points = [v.co.copy() for v in f.verts]
        center = sum(points, Vector()) / 3
        outward = Vector((1,0,0)) if center.x > 219 and center.y > -599.5 else Vector((0,-1,0))
        if f.normal.dot(outward) < 0:
            points.reverse()
        normal = (points[1]-points[0]).cross(points[2]-points[0]).normalized()
        # Retreat each edge by a true 8 mm in its own fold plane.
        front, lip = [], []
        for i, p in enumerate(points):
            a = (p - points[i-1]).normalized()
            b = (points[(i+1)%3] - p).normalized()
            na, nb = normal.cross(a), normal.cross(b)
            miter = (na+nb)/(1+na.dot(nb))
            lip.append(p + .008*miter - .005*normal)
            front.append(p + .013*miter)
        back = [p-normal*.013 for p in lip]
        # Keep a continuous 5 mm bevel even at cutout-material boundaries, where
        # a mesh modifier cannot see the adjacent face across the material batch.
        fab.sides('国贸三角折面 · 18mm收边', source, back, lip)
        fab.sides('国贸三角折面 · 5mm压折亮边', source, lip, front)
        perforated = (center.z < 18 and int(center.z*2 + center.x*3 + center.y*5) % 7 == 0)
        mat = punch_finish(source) if perforated else source
        u = (front[1]-front[0]).normalized()
        v = normal.cross(u)
        uv = [((p-front[0]).dot(u)/.014, (p-front[0]).dot(v)/.014) for p in front] if perforated else None
        fab.face('国贸三角折面 · 穿孔面板' if perforated else '国贸三角折面 · 铝板',mat,front,uv)
        # Slightly larger warm diffuser sits behind the perforations. The perimeter remains dark.
        if perforated:
            fab.face('国贸三角折面 · 背透扩散片', fab.lamp, [p-normal*.013 for p in front])
        fab.face('国贸三角折面 · 结构胶底', fab.dark, [p-normal*.018 for p in points])
        cut.append(f)
    bmesh.ops.delete(bm, geom=cut, context='FACES')
    bm.to_mesh(o.data)
    bm.free()
    # Existing 36/40 mm joints between adjacent fold cells have a continuous dark substrate.
    for a,b,axis in [(141.4,157.65,'x'),(218.5,220.12,'x'),(-599.5,-582.1,'y')]:
        def loc(t,z):
            return (t,-599.712,z) if axis=='x' else (220.242,t,z)
        fab.face('国贸三角折面 · 结构胶底',fab.dark,[loc(a,7.35),loc(b,7.35),loc(b,26.93),loc(a,26.93)])
    fab.face('国贸三角折面 · 结构胶底',fab.dark,
             [(220.12,-599.712,7.35),(220.242,-599.5,7.35),
              (220.242,-599.5,26.93),(220.12,-599.712,26.93)])
    return len(cut)


def rainscreen(fab):
    """Rebuild the outer face of each large near-field sheet as face, returns and bedding."""
    count = 0
    for o in list(bpy.context.scene.objects):
        if o.type != 'MESH' or not (('北入口实景参照' in o.name and '象牙暖灰铝板' in o.name)
                                     or ('商业裙房 / 银灰金属包板' in o.name)):
            continue
        bm = bmesh.new()
        bm.from_mesh(o.data)
        to_remove = []
        for f in bm.faces:
            pts = [v.co.copy() for v in f.verts]
            if len(pts) != 4 or abs(f.normal.z)>.05 or f.calc_area()<70:
                continue
            n = f.normal.copy()
            if (n.y < .80 if '北入口' in o.name else n.x < .85 and n.y > -.85):
                continue
            bot = sorted(pts,key=lambda p:p.z)[:2]
            d = UP.cross(n).normalized()
            a,b = sorted(bot,key=lambda p:p.dot(d))
            width = (b-a).length
            height = max(p.z for p in pts)-a.z
            cols, rows = max(1,round(width/3.2)), max(1,round(height/1.65))
            # Retain perimeter extents, with the original front face replaced by the joint backing.
            fab.face('正弘裙房 · 18mm结构胶底', fab.dark,[p-.018*n for p in pts])
            for j in range(rows):
                for i in range(cols):
                    l,r = width*i/cols+.008,width*(i+1)/cols-.008
                    lo,hi = height*j/rows+.008,height*(j+1)/rows-.008
                    front = [a+d*s+UP*z for s,z in [(l,lo),(r,lo),(r,hi),(l,hi)]]
                    fab.face('正弘裙房 · 暖灰折边铝板', o.data.materials[f.material_index],front)
                    fab.sides('正弘裙房 · 暖灰折边铝板',o.data.materials[f.material_index],
                              [p-.018*n for p in front],front)
                    count += 1
            to_remove.append(f)
        bmesh.ops.delete(bm,geom=to_remove,context='FACES')
        bm.to_mesh(o.data)
        bm.free()
    return count


def ground_height():
    pts, faces = [], []
    for o in bpy.context.scene.objects:
        if o.type != 'MESH' or not re.search('地块|铺装|广场|散水|步道|步行|台阶|踢面|楼面|基座平台|地坪|人行道|廊道|铺地|基底石台',o.name):
            continue
        for f in o.data.polygons:
            if abs(f.normal.z) < .88:
                continue
            coords = [o.matrix_world @ o.data.vertices[i].co for i in f.vertices]
            if min(p.z for p in coords) < -.1 or max(p.z for p in coords) > 1.6:continue
            if max(p.x for p in coords) < 12 or min(p.x for p in coords)>350:continue
            faces.append(tuple(range(len(pts),len(pts)+len(coords))))
            pts.extend(coords)
    tree = BVHTree.FromPolygons(pts,faces)
    def find(x,y,fallback,ceiling=1.65):
        hit = tree.ray_cast((x,y,ceiling),(0,0,-1),2.5)[0]
        return hit.z if hit else fallback
    return find


def ground_flashings(fab, ground):
    # Singles and continuous mitred corners follow the original geographical wall alignments.
    north = [(213.842,724.05),(68.78,759.97),(70.17,532.65),(212.92,533.12)]
    segments = [(north[i],north[(i+1)%4],.34) for i in range(4)]
    # Actual front of the stepped Guomao arcade and its eastern returns.
    segments += [((114.80,-678.90),(115.016,-598.9),.32),
                 ((115.016,-598.9),(137.92,-599.01),.32),
                 ((137.92,-599.01),(220,-599.01),.34),
                 ((220,-599.01),(220,-579.05),.34)]
    mall = bpy.data.objects.get('国贸360 · 744245379 · 建筑')
    if mall:
        seen=set()
        for f in mall.data.polygons:
            if abs(f.normal.z)>.05: continue
            low=[mall.matrix_world @ mall.data.vertices[i].co for i in f.vertices if mall.data.vertices[i].co.z<1]
            if len(low)!=2 or (low[0]-low[1]).length<2: continue
            key=tuple(sorted((tuple(round(x,2) for x in p[:2]) for p in low)))
            if key in seen:continue
            seen.add(key)
            if (low[1]-low[0]).cross(UP).dot(f.normal)<0:low.reverse()
            segments.append((low[0][:2],low[1][:2],.31))
    bank = bpy.data.objects.get('交通银行 · 花园路钟楼')
    if bank:
        import json
        pts = json.loads(bank['足迹XY'])
        # Clockwise alignment; reverse the perimeter so right is out.
        segments += [(p,pts[i-1],.30) for i,p in enumerate(pts)]
    for A,B,fallback in segments:
        a,b = Vector((*A,0)),Vector((*B,0))
        d=(b-a).normalized()
        n=d.cross(UP)
        length=(b-a).length
        count=max(1,round(length/1.6))
        for i in range(count):
            # The paving below remains visible through the open slot bottom, framed by two lips.
            start,end=length*i/count+.004,length*(i+1)/count-.004
            mid=a+d*((start+end)/2)+n*.26
            z = ground(mid.x,mid.y,fallback)
            for label,m,x0,x1,lift in [
                    ('商业外墙 · 散水与线性暗沟',fab.stone,.035,.350,.033),
                    ('商业外墙 · 散水与线性暗沟',fab.trim,.350,.365,.032),
                    ('商业外墙 · 散水与线性暗沟',fab.drain,.365,.390,.005),
                    ('商业外墙 · 散水与线性暗沟',fab.trim,.390,.407,.032)]:
                top=[a+d*s+n*x+UP*(z+lift+.008*(.4-x)) for s,x in [(start,x1),(end,x1),(end,x0),(start,x0)]]
                # Top and exposed lips suffice on slabs permanently bedded into the pavement.
                fab.face(label,m,top)
                if m==fab.trim:
                    pair=top[:2] if x0==.350 else top[2:]
                    fab.face(label,m,[pair[0]-UP*.028,pair[1]-UP*.028,*pair[::-1]])
                if m==fab.stone:
                    for j in (0,1,3):
                        p,q=top[j],top[(j+1)%4]
                        fab.face(label,m,[p-UP*.037,q-UP*.037,q,p])


def perimeter_treatment(fab, points, elevation):
    """Sweep folded cap and louvres through mitred corners around the measured section."""
    pts=[Vector((p[0],p[1],0)) for p in points]
    if sum(p.x*pts[(i+1)%len(pts)].y-pts[(i+1)%len(pts)].x*p.y for i,p in enumerate(pts))<0:
        pts.reverse()
    miters=[]
    for i,p in enumerate(pts):
        v0=(p-pts[i-1]).normalized().cross(UP)
        v1=(pts[(i+1)%len(pts)]-p).normalized().cross(UP)
        miters.append((v0+v1)/max(.15,1+v0.dot(v1)))
    label='塔裙交接 · 金属压顶与设备百叶'
    def band(d0,h0,d1,h1,m):
        low=[p+v*d0+UP*(elevation+h0) for p,v in zip(pts,miters)]
        high=[p+v*d1+UP*(elevation+h1) for p,v in zip(pts,miters)]
        fab.sides(label,m,low,high)
    for a,b,c,d,mat in [(1.02,.01,1.02,.105,fab.trim),(1.02,.105,.70,.17,fab.trim),
                          (.70,.17,.64,.26,fab.trim),(.64,.26,.64,1.13,fab.dark),
                          (.75,1.13,.77,1.22,fab.trim),(.77,1.22,.12,1.30,fab.trim)]:
        band(a,b,c,d,mat)
    for z in [.33,.52,.71,.90]:
        band(.81,z,.81,z+.035,fab.blade)
        band(.81,z+.035,.65,z+.13,fab.blade)


def transitions(fab):
    for side in ['南','北']:
        ob = bpy.data.objects['正弘城 · '+side+'塔']
        xy = sorted(set((round(v.co.x,4),round(v.co.y,4)) for v in ob.data.vertices if v.co.z<34.2))
        if len(xy)<4: # also supports already tessellated sources
            xy=sorted(set((round(v.co.x,4),round(v.co.y,4)) for v in ob.data.vertices))
        hull=geometry.convex_hull_2d([Vector(p) for p in xy])
        perimeter_treatment(fab,[xy[i] for i in hull],35.10)
    # The south Guomao tower intersects the podium. Its freestanding northern sibling sits on grade.
    x,y,w,d=177,-598,43,29
    outline=[(x+.15,y+.10),(x+w*.255,y+.10),(x+w*.44,y+.30)]
    for j in range(22):
        a=-math.pi/2+j*math.pi/21
        outline.append((x+w*(.47+.51*math.cos(a)),y+d*(.5+.48*math.sin(a))))
    outline += [(x+w*.255,y+d-.1),(x+.15,y+d-.1)]
    perimeter_treatment(fab,outline,25.31)


def near(obj):
    if obj.type!='MESH' or EXCLUDE.search(obj.name) or not obj.name.startswith(PREFIX):
        return False
    bounds=[(obj.matrix_world@Vector(c)).z for c in obj.bound_box]
    if obj.name.startswith('交行') and min(bounds)>11.65:
        return False
    return min(bounds)<39.0 and max(bounds)<46.0 and any(hard(m) for m in obj.data.materials)


def hard(mat):
    return mat and bool(HARD.search(mat.name)) and not SOFT.search(mat.name)


def prepare(obj, fab=None, ground=None):
    """Weld face soups first. Edge weights limit the cut to exposed architectural materials."""
    mesh=obj.data
    if mesh.users>1:
        mesh=obj.data=mesh.copy()
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00009)
    if obj.name.startswith('交行'):
        bmesh.ops.dissolve_degenerate(bm,edges=list(bm.edges),dist=1e-6)
        collapsed=[f for f in bm.faces if f.calc_area()<1e-10]
        bmesh.ops.delete(bm,geom=collapsed,context='FACES')
    bm.normal_update()
    generated=obj.name.startswith(FAB)
    slots={i for i,m in enumerate(mesh.materials) if hard(m) or generated}
    bases=0
    if fab and min(p[2] for p in obj.bound_box)<2.0:
        bases=column_feet(fab,bm,obj,slots,ground)
    layer=bm.edges.layers.float.get('bevel_weight_edge') or bm.edges.layers.float.new('bevel_weight_edge')
    target=0
    # The bank podium terminates at its first full cornice. Above this are six
    # office floors, sculpted capitals and a crown, outside the street-level budget.
    top=11.65 if obj.name.startswith('交行') else 42
    skip_small_work = '香槟拉丝金属' in obj.name and any(s in obj.name for s in ('橱窗','后场','侧街'))
    retail_edges = set()
    if skip_small_work:
        # Display racks and round mannequin fittings share the bronze material with
        # structural jambs. Select the actual elongated mullions and their end caps.
        structural = [f for f in bm.faces if f.calc_area() > .42]
        retail_edges = {e for f in structural for e in f.edges}
    for e in bm.edges:
        if not e.is_manifold or e.calc_face_angle(0)<.48 or any(f.material_index not in slots for f in e.link_faces):
            continue
        if skip_small_work and e not in retail_edges:continue
        if min((obj.matrix_world@v.co).z for v in e.verts)>top:continue
        e[layer]=1.0
        target+=1
    if target:
        for f in bm.faces:
            if f.material_index in slots:
                f.smooth=True
        bm.to_mesh(mesh)
        mesh.update()
        narrow=re.search('折面|暖灰折边|暗沟|泛水|线形|窗框|压条|百叶|型材|细框|镶边',obj.name)
        wide=re.search('石材|铺装|石灰|花岗|座凳|石台阶|地坪|花池',obj.name)
        radius=.005 if narrow else .022 if wide else .010
        bevel=obj.modifiers.new('单段建筑微倒角','BEVEL')
        bevel.width=radius
        bevel.segments=1
        bevel.limit_method='WEIGHT'
        bevel.harden_normals=True
        bevel.face_strength_mode='FSTR_AFFECTED'
        weighted=obj.modifiers.new('按面面积与夹角加权','WEIGHTED_NORMAL')
        weighted.mode='FACE_AREA_WITH_ANGLE'
        weighted.keep_sharp=True
        weighted.weight=50
        weighted.use_face_influence=True
        obj['edge_chamfer_mm']=round(radius*1000)
        obj['weighted_edges']=target
    bm.free()
    return target,bases


def column_feet(fab,bm,obj,slots,ground):
    """Derive each kickplate from the actual bottom profile of a vertical post or jamb."""
    if not re.search('入口|商业裙房|临街廊柱|街廊|立柱|橱窗|门廊|门架|门厅|后场|侧街|交行|旋转门',obj.name):return 0
    count=0
    keyset=getattr(fab,'footprints',set())
    fab.footprints=keyset
    for f in bm.faces:
        if f.material_index not in slots or abs(f.normal.z)<.995 or not 3<=len(f.verts)<=80:continue
        coords=[obj.matrix_world@v.co for v in f.verts]
        low=coords[0].z
        if low<.02 or low>1.65 or max(p.z for p in coords)-min(p.z for p in coords)>.015:continue
        # Each elongated vertical component must have at least two vertical edges ascending from its sole.
        high=sum(any((other.other_vert(v).co.z-v.co.z)>1.70 for other in v.link_edges) for v in f.verts)
        if high<2:continue
        center=sum(coords,Vector())/len(coords)
        maxspan=max((p-center).length for p in coords)
        if not .031<maxspan<1.65:continue
        key=(round(center.x,2),round(center.y,2),round(low,2))
        if key in keyset:continue
        keyset.add(key)
        z=max(low,ground(center.x,center.y,low, max(low+.58,.85)))
        # A casing wraps the support with a hairline top return; no coplanar cap under the post.
        ring=[Vector((p.x,p.y,z)) for p in coords]
        if sum(p.cross(ring[(i+1)%len(ring)]).z for i,p in enumerate(ring))<0:ring.reverse()
        external=[]
        for i,p in enumerate(ring):
            e0=(p-ring[i-1]).normalized().cross(UP)
            e1=(ring[(i+1)%len(ring)]-p).normalized().cross(UP)
            external.append(p+.018*(e0+e1)/max(.18,1+e0.dot(e1)))
        label='柱与门框 · 80mm金属踢脚座'
        fab.sides(label,fab.graphite,external,[p+UP*.08 for p in external])
        fab.sides(label,fab.graphite,[p+UP*.08 for p in external],[p+UP*.08 for p in ring])
        count+=1
    return count


def run():
    scene=bpy.context.scene
    if scene.get('tectonic_fabrication_version')==1:
        return
    fab=Fabrication()
    ground=ground_height()
    folds=folded_cassettes(fab)
    panels=rainscreen(fab)
    ground_flashings(fab,ground)
    transitions(fab)
    candidates = [o for o in list(scene.objects) if near(o)]
    marked=[]
    edges=bases=0
    for obj in candidates:
        count,feet=prepare(obj,fab,ground)
        edges+=count
        bases+=feet
        if count:marked.append(obj)
    for obj in fab.finish():
        if any(s in obj.name for s in ['结构胶底','背透扩散片','穿孔面板']):continue
        count,_=prepare(obj)
        edges+=count
        if count:marked.append(obj)
    # Evaluate the full dependency graph just once. Baked normals and chamfers are identical
    # in the editable scene and in glTF, including when export_apply is disabled upstream.
    bpy.context.view_layer.update()
    deps=bpy.context.evaluated_depsgraph_get()
    # Inspect bevel output before the final normal bake: a short mitre can collapse
    # even when its source edges were non-degenerate.
    bank=[ob for ob in marked if ob.name.startswith('交行')]
    for ob in bank:
        ob.modifiers[-1].show_viewport=False
    bpy.context.view_layer.update()
    results=[(ob,bpy.data.meshes.new_from_object(ob.evaluated_get(deps),preserve_all_data_layers=True,depsgraph=deps)) for ob in marked]
    for ob,new in results:
        old=ob.data
        # Preserve the surveyed ground-contact polygon while retaining the chamfer above it.
        if '原位九点花岗岩基座' in ob.name:
            corners = {(v.co.x, v.co.y) for v in old.vertices if abs(v.co.z) < .0001}
            if corners:
                if len(corners) != 9:
                    raise ValueError('Unexpected bank footprint corner count')
                for v in new.vertices:
                    if abs(v.co.z) < .0001:
                        x,y = min(corners, key=lambda p:(p[0]-v.co.x)**2+(p[1]-v.co.y)**2)
                        v.co.x,v.co.y = x,y
                new.update()
        if ob in bank:
            bm=bmesh.new()
            bm.from_mesh(new)
            new.calc_loop_triangles()
            broken={t.polygon_index for t in new.loop_triangles
                    if t.area<1e-10 or t.normal.dot(new.polygons[t.polygon_index].normal)<.99}
            if broken:
                bm.faces.ensure_lookup_table()
                bmesh.ops.triangulate(bm,faces=[bm.faces[i] for i in broken])
                bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.calc_area()<1e-10],context='FACES')
                bm.to_mesh(new)
            bm.free()
            ob.modifiers.remove(ob.modifiers[0])
            ob.modifiers[0].show_viewport=True
        else:
            ob.modifiers.clear()
        ob.data=new
        if not old.users:bpy.data.meshes.remove(old)
    bpy.context.view_layer.update()
    weighted=[(ob,bpy.data.meshes.new_from_object(ob.evaluated_get(deps),preserve_all_data_layers=True,depsgraph=deps)) for ob in bank]
    for ob,mesh in weighted:
        old=ob.data
        ob.modifiers.clear()
        ob.data=mesh
        # Weighted normal fans on acute mitres can point into a neighbouring face.
        # Retain the baked normals everywhere else.
        normals=[n.vector.copy() for n in mesh.corner_normals]
        mesh.calc_loop_triangles()
        fixed=False
        for tri in mesh.loop_triangles:
            for i in tri.loops:
                if normals[i].dot(tri.normal)<.001:
                    normals[i]=tri.normal.copy()
                    fixed=True
        if fixed:
            mesh.normals_split_custom_set(normals)
        if not old.users:bpy.data.meshes.remove(old)
    scene['tectonic_fabrication_version']=1
    print('TECTONIC',dict(beveled_objects=len(marked),selected_hard_edges=edges,plinths=bases,
                          folded_triangles=folds,rainscreen_cassettes=panels),flush=True)
