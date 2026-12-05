"""Baked glazing optics and plaza sculpture, in the existing scene's metre coordinates."""
import math
import random
import zlib

import bpy
import numpy as np
from mathutils import Vector


def _blend4(points, u, v):
    bottom = points[0].lerp(points[1], u)
    top = points[3].lerp(points[2], u)
    return bottom.lerp(top, v)


def _seat_lit_suites(shell):
    """Place the illuminated backing behind its physical glass instead of on its face."""
    from mathutils.kdtree import KDTree
    tower = '南塔' if '南塔' in shell.name else '北塔'
    suites = next((o for o in bpy.context.scene.objects if tower in o.name and '分套灯窗与百叶' in o.name), None)
    if suites is None or suites.get("inset_glazing"):
        return
    mesh = shell.data
    windows = [f for f in mesh.polygons if '幕墙样板' in mesh.materials[f.material_index].name and abs(f.normal.z)<.001]
    index = KDTree(len(windows))
    for i, panel in enumerate(windows):
        index.insert(panel.center, i)
    index.balance()
    occupied = set()
    offsets = {}
    for part in suites.data.polygons:
        panel = windows[index.find(part.center)[1]]
        if '办公室内层色温' in suites.data.materials[part.material_index].name:
            occupied.add(panel.index)
        for vi in part.vertices:
            offsets[vi] = panel.normal * .15
    for vi, shift in offsets.items():
        suites.data.vertices[vi].co -= shift
    suites.data.update()
    glass = _fitting_material('国贸V4 · 有人套间反射外片', (.35,.48,.55), .06, .15)
    bs = glass.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Alpha'].default_value = .28
    bs.inputs['Coat Weight'].default_value = .68
    bs.inputs['Coat Roughness'].default_value = .10
    glass.diffuse_color = (.35,.48,.55,.28)
    if glass.name not in mesh.materials:
        mesh.materials.append(glass)
    slot = mesh.materials.find(glass.name)
    for i in occupied:
        mesh.polygons[i].material_index = slot
    suites['inset_glazing'] = len(occupied)
    print(tower, 'recessed office panes:', len(occupied))


def _glass(ob, family, cell_offset):
    if ob.get("pane_optics_version") == 1:
        return ob["glass_cells"]
    mesh = ob.data
    material_names = [m.name for m in mesh.materials]
    source_uv = mesh.uv_layers.active
    verts, faces, face_uv, materials, smooth, ids, loop_normals = [], [], [], [], [], [], []
    kept = {}
    count = 0
    salt = zlib.crc32(ob.name.encode())
    angles, rises = [], []

    def face(indices, uv, mat, cell=0, normals=None, soft=False):
        faces.append(indices)
        face_uv.extend(tuple(uv_) for uv_ in uv)
        materials.append(mat)
        smooth.append(soft)
        ids.append(cell)
        loop_normals.extend(normals if normals else [(0, 0, 0)] * len(indices))

    for p in mesh.polygons:
        points = [mesh.vertices[idx].co.copy() for idx in p.vertices]
        if source_uv:
            uv = [source_uv.data[i].uv.copy() for i in p.loop_indices]
        else:
            n = p.normal
            axes = (0, 1) if abs(n.z) > .707 else ((1, 2) if abs(n.x) > abs(n.y) else (0, 2))
            uv = [Vector((v[axes[0]], v[axes[1]])) for v in points]
        width = (points[1] - points[0]).length
        height = (points[-1] - points[0]).length
        mat = material_names[p.material_index]
        rows = columns = 1
        target = len(points) == 4
        if family == 'tower':
            target = target and p.material_index == 0 and abs(p.normal.z) < .1
            if target:
                # Also handles the unsplit V3 shell and the V4 radiused corner return.
                rows = 36
                columns = max(1, round(width / 1.85))
        elif family == 'wall':
            # The thin infill jambs and wide floor-height spandrels remain rigid.
            target = target and .28 < width < 5 and height > 1
        elif family == 'arc':
            target = target and ('幕墙样板' in mat or '有人套间反射外片' in mat)
        if not target:
            indices = []
            for i, point in zip(p.vertices, points):
                if i not in kept:
                    kept[i] = len(verts)
                    verts.append(tuple(point))
                indices.append(kept[i])
            face(indices, uv, p.material_index, soft=p.use_smooth)
            continue
        for row in range(rows):
            for col in range(columns):
                corners = [(col/columns, row/rows), ((col+1)/columns, row/rows),
                           ((col+1)/columns, (row+1)/rows), (col/columns, (row+1)/rows)]
                pts = [_blend4(points, u, v) for u, v in corners]
                tex = [_blend4(uv, u, v) for u, v in corners]
                uhat = (pts[1] - pts[0]).normalized()
                nhat = uhat.cross(pts[-1] - pts[0]).normalized()
                vhat = nhat.cross(uhat)
                center = sum(pts, Vector()) * .25
                # The sagitta of the sphere whose normal at the corner makes this angle.
                # The four corners stay registered in the gasket. Analytic corner normals
                # reconstruct the very shallow curvature across each four-triangle fan.
                count += 1
                cell = cell_offset + count
                rng = random.Random(salt ^ cell)
                rim_angle = rng.uniform(.30, .70)
                install_angle = rng.uniform(.30, .70)
                phase = rng.uniform(0, math.tau)
                bias = (math.cos(phase)*uhat + math.sin(phase)*vhat) * math.tan(math.radians(install_angle))
                radial = max((point-center).length for point in pts)
                radius = radial / math.sin(math.radians(rim_angle))
                rise = radial * math.tan(math.radians(rim_angle) / 2)
                angles.append(rim_angle)
                rises.append(rise)
                start = len(verts)
                verts.extend(tuple(point) for point in pts + [center + nhat*rise])
                # Scope normals to the individual lite; neighboring panels never share normals.
                normals = [(nhat + bias + (point-center)/radius).normalized() for point in pts]
                normals.append((nhat + bias).normalized())
                tex.append(sum(tex, Vector((0, 0))) * .25)
                for j in range(4):
                    local = (j, (j+1)%4, 4)
                    face(tuple(start+i for i in local), [tex[i] for i in local],
                         p.material_index, cell, [normals[i] for i in local], True)
    if not count:
        return 0
    updated = bpy.data.meshes.new(mesh.name + ' · 单窗光学')
    updated.from_pydata(verts, [], faces)
    for m in mesh.materials:
        updated.materials.append(m)
    updated.polygons.foreach_set("material_index", materials)
    updated.polygons.foreach_set("use_smooth", smooth)
    updated.update()
    layer = updated.uv_layers.new(name=source_uv.name if source_uv else 'UV_Metres')
    layer.data.foreach_set("uv", np.array(face_uv, dtype=np.float32).ravel())
    updated.attributes.new("cell_id", "INT", "FACE").data.foreach_set("value", ids)
    updated.normals_split_custom_set(loop_normals)
    ob.data = updated
    if mesh.users == 0:
        bpy.data.meshes.remove(mesh)
    ob["pane_optics_version"] = 1
    ob["glass_cells"] = count
    ob["rim_normal_degrees"] = [min(angles), max(angles)]
    ob["sagitta_mm"] = [1000*min(rises), 1000*max(rises)]
    return count

# x, depth, elevation, section half-width, half-depth, shear.
PROFILES = [
 [(-1.55,-.85,.04,.32,.44,.05),(-1.53,-.86,.78,.49,.68,.20),(-1.38,-.91,1.65,.70,1.15,.34),(-.22,-.80,2.7,.78,1.20,.47),(1.12,-.70,3.42,.88,1.39,.44),(2.45,-.51,4.51,.97,1.48,.12),(2.58,-.18,5.45,.96,1.55,-.18),(1.78,.02,6.32,.82,1.46,-.26),(.44,.14,7.06,.68,1.31,-.20),(-.99,.42,7.27,.50,1.01,-.09),(-2.53,.53,7.18,.24,.49,.12),(-2.87,.44,6.88,.035,.06,.03)],
 [(-.33,.95,.02,.39,.50,-.05),(-.60,1.12,.78,.45,.70,.08),(-1.34,1.30,1.52,.45,1.02,.24),(-2.27,1.28,2.12,.48,1.25,.40),(-3.34,.94,2.58,.32,1.25,.32),(-4.49,.12,3.04,.085,.77,.12),(-4.62,-.20,3.05,.075,.5,.08),(-3.62,-.67,2.93,.29,.87,-.15),(-1.77,-.89,2.82,.51,1.02,-.23),(-.43,-.93,2.75,.42,.93,-.16),(.76,-.91,3.09,.62,1.05,.10),(1.96,-.63,3.96,.58,.91,.04)],
 [(.65,.29,.04,.06,.17,0),(1.39,.49,.54,.20,.35,.05),(2.14,.78,1.35,.38,.53,.12),(2.37,.98,2.17,.37,.68,.13),(2.08,1.08,2.84,.31,.69,.06),(1.02,1.25,3.50,.25,.68,-.1),(-.32,1.35,3.97,.21,.66,-.22),(-1.56,1.23,4.27,.12,.51,-.26),(-2.16,.95,4.47,.035,.085,-.23),(-1.59,.47,4.52,.13,.40,.10),(-1.12,-.20,4.88,.19,.57,.23),(-.44,-.45,5.47,.33,.71,.22),(.43,-.40,5.72,.56,.77,.12),(1.44,-.42,5.64,.53,.83,.10),(2.0,-.44,5.64,.48,.53,.05),(2.40,-.45,5.58,.31,.37,.02)]
]

def _loft(profile, sides):
    form = np.asarray(profile)
    # Chord-length Hermite interpolation avoids loops between closely spaced handles.
    knots = np.r_[0, np.cumsum(np.linalg.norm(np.diff(form[:, :3], axis=0), axis=1))]
    slopes = np.gradient(form, knots, axis=0)
    dense = []
    for i, h in enumerate(np.diff(knots)):
        t = np.linspace(0, 1, 48, endpoint=False)[:,None]
        dense.append((2*t**3-3*t**2+1)*form[i] + (t**3-2*t**2+t)*h*slopes[i]
                     + (-2*t**3+3*t**2)*form[i+1] + (t**3-t**2)*h*slopes[i+1])
    dense = np.vstack([*dense, form[-1]])
    distance = np.r_[0, np.cumsum(np.linalg.norm(np.diff(dense[:,:3], axis=0), axis=1))]
    s = np.linspace(0, distance[-1], math.ceil(distance[-1]/.095)+1)
    samples = np.column_stack([np.interp(s, distance, channel) for channel in dense.T])
    # Fair the sparse surveyed profile in arc length. Linear extrapolation retains
    # the end tangents and prevents curvature spikes at unevenly spaced handles.
    kernel = np.exp(-.5*(np.arange(-10,11)/3.6)**2)
    kernel /= kernel.sum()
    for j in range(6):
        channel = samples[:,j]
        left = channel[0] - np.arange(10,0,-1)*(channel[1]-channel[0])
        right = channel[-1] + np.arange(1,11)*(channel[-1]-channel[-2])
        samples[:,j] = np.convolve(np.r_[left,channel,right],kernel,mode='valid')
    centers = samples[:,:3]
    tangent = np.gradient(centers, s, axis=0)
    tangent /= np.linalg.norm(tangent, axis=1)[:,None]
    curvature = np.gradient(tangent, s, axis=0)
    # Transport the section along the 3D spine. The reference depth axis only supplies
    # a slow roll correction where it has a well-defined projection onto the section.
    previous = None
    theta = np.linspace(0, math.tau, 257)
    cs, sn = np.cos(theta), np.sin(theta)
    offsets, interior_scale = [], []
    for i, t_array in enumerate(tangent):
        t = Vector(t_array)
        guide = t.cross(Vector((0, 1, 0)))
        if previous is None:
            width_axis = guide.normalized()
        else:
            width_axis = previous.rotation_difference(t) @ width_axis
            if guide.length > .25:
                aim = guide.normalized()
                angle = math.atan2(t.dot(width_axis.cross(aim)), width_axis.dot(aim))
                limit = 1.2 * (s[i] - s[i-1]) * guide.length
                angle = float(np.clip(angle, -limit, limit))
                width_axis = (math.cos(angle)*width_axis + math.sin(angle)*t.cross(width_axis)).normalized()
        depth_axis = width_axis.cross(t).normalized()
        previous = t
        w, depth, shear = samples[i,3:]
        # Flatten the foot section in the seating plane. Blend to the transported section.
        local = ((max(.022,w)*cs + shear*sn + .17*w*sn*sn)[:,None]*np.asarray(width_axis)
                 + (max(.035,depth)*sn)[:,None]*np.asarray(depth_axis))
        local[:,2] *= min(1, s[i]/.65)
        offsets.append(local)
        # The inside rail remains outside the local centre of curvature at the hairpins.
        interior_scale.append(min(1., .62 / max(.001, np.max(local @ curvature[i]))))
    # Limit contact between widely separated stations on a returning wing.
    # The envelope tapers gradually on either side of the turn.
    for i, c in enumerate(centers):
        delta = centers[i+1:]-c
        d = np.linalg.norm(delta,axis=1)
        for k in np.flatnonzero((d < 2.8) & (s[i+1:]-s[i] > 2.5) &
                                (d < .69*(s[i+1:]-s[i]))):
            j = i+1+k
            n = delta[k]/d[k]
            support = max(offsets[i]@n) - min(offsets[j]@n)
            allowed = .94*d[k]/max(support,.001)
            interior_scale[i] = min(interior_scale[i], allowed)
            interior_scale[j] = min(interior_scale[j], allowed)
    scale = np.array([min(np.array(interior_scale)+.29*np.abs(s-si)) for si in s])
    scale = np.minimum.reduce(np.lib.stride_tricks.sliding_window_view(np.pad(scale, 5, mode='edge'), 11), axis=1)
    scale = np.convolve(np.pad(scale, 5, mode='edge'), np.ones(11)/11, mode='valid')
    rings, shade = [], []
    for i, local in enumerate(offsets):
        ring = centers[i] + local*scale[i]
        perimeter = np.r_[0, np.cumsum(np.linalg.norm(np.diff(ring, axis=0), axis=1))]
        steps = np.linspace(0, perimeter[-1], sides, endpoint=False)
        rings.append(np.column_stack([np.interp(steps, perimeter, channel) for channel in ring.T]))
        angles = np.interp(steps, perimeter, theta)
        shade.append((np.sin(angles) < -.60) & (np.cos(angles) < .5))
    rings = np.asarray(rings)
    rings[:,:,2] -= centers[0,2]
    return rings, shade


def _fitting_material(name, color, metallic, roughness, emission=0):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    bs = mat.node_tree.nodes.get('Principled BSDF')
    for key, value in [('Base Color', (*color, 1)), ('Metallic', metallic), ('Roughness', roughness),
                       ('Emission Color', (*color, 1)), ('Emission Strength', emission)]:
        bs.inputs[key].default_value = value
    return mat


def _shoes(collection, feet):
    # Concentric profiled collars follow each load-bearing foot with a warm flush lens
    # and a recessed dark seat beside the brushed steel capture plate.
    metal = _fitting_material('入口艺术 · 拉丝不锈钢底座', (.24,.245,.238), .87, .30)
    gasket = _fitting_material('入口艺术 · 内嵌阴影密封圈', (.017,.019,.021), .29, .51)
    light = _fitting_material('入口艺术 · 暖白嵌灯透镜', (1.,.65,.33), .05, .26, 2.5)
    vertices, faces, ids = [], [], []
    def add_face(f, mid):
        faces.append(f)
        ids.append(mid)
    for foot in feet:
        center = foot[:,:2].mean(axis=0)
        outline = foot[:,:2] - center
        # Keep a continuous collar width even at the narrow third foot.
        radii = outline / np.linalg.norm(outline, axis=1)[:,None]
        count = len(foot)
        rings = [(.19,-.007),(.19,.064),(.18,.077),(.125,.077),(.105,.077),
                 (.091,.077),(.091,.082),(.077,.090),(.028,.090),(.024,.094),(.00,.094)]
        start = len(vertices)
        for offset, z in rings:
            xy = outline + center + radii*offset
            vertices.extend((x,y,.528+z) for x,y in xy)
        for k, mat in enumerate([0,0,0,2,0,1,0,0,1,1]):
            for j in range(count):
                a = start+k*count+j
                b = start+k*count+(j+1)%count
                add_face((a,b,b+count,a+count), mat)
        # Closed back plate and bearing face are also visible in section.
        add_face(tuple(start+j for j in reversed(range(count))), 1)
        add_face(tuple(start+(len(rings)-1)*count+j for j in range(count)), 1)
    mesh = bpy.data.meshes.new('入口艺术 · 三处埋件及灯带')
    mesh.from_pydata(vertices, [], faces)
    for mat in [metal, gasket, light]:
        mesh.materials.append(mat)
    mesh.polygons.foreach_set('material_index', ids)
    mesh.update()
    _outward(mesh)
    obj = bpy.data.objects.new('入口艺术 · 嵌灯不锈钢收口底座', mesh)
    collection.objects.link(obj)


def _outward(mesh):
    # The original sculpture plaza basis reverses handedness.
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()


def _sculpture(ob):
    if ob.get('sculpture_loft_version') == 1:
        return
    sides = 36
    surfaces = [_loft(profile, sides) for profile in PROFILES]
    pts = np.concatenate([ring.reshape(-1,3) for ring, _ in surfaces])
    min_x, max_x = pts[:,0].min(), pts[:,0].max()
    max_z = pts[:,2].max()
    u = np.array([-.64,.77]); u /= np.linalg.norm(u)
    v = np.array([u[1],-u[0]])
    vertices, faces, material_ids, smooth, face_uv, feet = [], [], [], [], [], []

    def add_face(indices, mat, soft, tex):
        faces.append(indices)
        material_ids.append(mat)
        smooth.append(soft)
        face_uv.extend(tex)

    for rings, shade in surfaces:
        xx = (rings[:,:,0] - (min_x + max_x)*.5)*9.8/(max_x-min_x)
        yy = rings[:,:,1]
        xy = np.array([218.5,737.6]) + xx[:,:,None]*u + yy[:,:,None]*v
        z = .622 + rings[:,:,2]*(7.8-.094)/max_z
        world = np.dstack((xy,z))
        feet.append(world[0].copy())
        lengths = np.r_[0, np.cumsum(np.linalg.norm(np.diff(world.mean(axis=1),axis=0),axis=1))]
        circum = np.stack([np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([r,r[0]]),axis=0),axis=1))]
                           for r in world])
        start = len(vertices)
        vertices.extend(map(tuple, world.reshape(-1,3)))
        for i in range(len(rings)-1):
            for j in range(sides):
                a = start+i*sides+j
                b = start+i*sides+(j+1)%sides
                coords = [(circum[i,j],lengths[i]),(circum[i,j+1],lengths[i]),
                          (circum[i+1,j+1],lengths[i+1]),(circum[i+1,j],lengths[i+1])]
                add_face((a,b,b+sides,a+sides), int(shade[i][j]), True, coords)
        for i in [0,len(rings)-1]:
            center = world[i].mean(axis=0)
            idx = len(vertices)
            vertices.append(center)
            for j in range(sides):
                j2 = (j+1)%sides
                # Local cap coordinates are measured within its plane, including vertical tips.
                e1 = world[i,0] - center; e1 /= np.linalg.norm(e1)
                cap_n = np.cross(e1, world[i,sides//4]-center); cap_n /= np.linalg.norm(cap_n)
                e2 = np.cross(cap_n,e1)
                coords = [(np.dot(world[i,k]-center,e1), np.dot(world[i,k]-center,e2)) for k in (j,j2)]
                add_face((start+i*sides+j,start+i*sides+j2,idx), 0, False, [*coords,(0.,0.)])
    old = ob.data
    mesh = bpy.data.meshes.new('天地之间 · 等弧长截面与平行输运曲面')
    mesh.from_pydata(vertices, [], faces)
    for mat in old.materials:
        mesh.materials.append(mat)
    mesh.polygons.foreach_set('material_index', material_ids)
    mesh.polygons.foreach_set('use_smooth', smooth)
    mesh.update()
    mesh.uv_layers.new(name='UV_Metres').data.foreach_set('uv', np.array(face_uv,dtype=np.float32).ravel())
    _outward(mesh)
    ob.data = mesh
    if old.users == 0:
        bpy.data.meshes.remove(old)
    _shoes(ob.users_collection[0], feet)
    ob['sculpture_loft_version'] = 1
    ob['support_count'] = 3


def run():
    art = next(o for o in bpy.context.scene.objects if '《天地之间》' in o.name and o.type == 'MESH')
    _sculpture(art)
    count = 0
    for i, ob in enumerate(sorted(bpy.context.scene.objects, key=lambda o:o.name)):
        if ob.type != 'MESH':
            continue
        if ob.name in ('正弘城 · 北塔','正弘城 · 南塔'):
            family = 'tower'
        elif '双塔开孔幕墙' in ob.name:
            family = 'wall'
        elif '幕墙分扇与逐层楼带' in ob.name:
            family = 'arc'
            if not ob.get('pane_optics_version'):
                _seat_lit_suites(ob)
        elif '房间外片超白玻璃' in ob.name or '实际可开启窗与竖向翼片 / 活动扇外片' in ob.name:
            family = 'plain'
        else:
            continue
        count += _glass(ob, family, i*10000)
    print(f'GLASS_SCULPTURE: {count} independent lites, three swept skins and three inlaid fittings', flush=True)
