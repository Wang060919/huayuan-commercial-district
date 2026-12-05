"""Retain the bays and compressor silhouettes while simplifying sub-pixel profiles."""
import bmesh
import bpy


def triangles(mesh):
    return sum(len(p.vertices) - 2 for p in mesh.polygons)


def weld(mesh, omit=()):
    bm = bmesh.new()
    bm.from_mesh(mesh)
    if omit:
        bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.faces[i] for i in omit], context='FACES')
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.0001)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()


def residential(ob):
    mesh = ob.data
    faces = mesh.polygons
    omit = []
    i = 0
    # One source bay starts with a soffit, slab, front edge and laminated balustrade.
    # Six-quad profiles follow the balustrade, ending at the next balcony soffit.
    while i < len(faces):
        mat = mesh.materials[faces[i].material_index].name
        if '阳极黑铝' in mat:
            outward = faces[i + 3].normal.copy()
            # Source slabs use the same winding for the underside and walkable top.
            if faces[i + 1].normal.z < 0:
                faces[i + 1].flip()
            i += 4
            continue
        part = list(range(i, i + 6))
        assert all(mesh.materials[faces[j].material_index].name == mat for j in part)
        ranked = sorted(part, key=lambda j: faces[j].area, reverse=True)
        if '外机百叶' in mat:
            keep = [max(part, key=lambda j: faces[j].normal.dot(outward))]
        elif '象牙石材' in mat:
            # The compressor housing retains both returns, top, bottom and front.
            keep = [j for j in part if faces[j].normal.dot(outward) > -.9]
        else:
            # Two broad orthogonal strips describe the post/profile, including its
            # silhouette in side views. End caps are sub-pixel above the podium.
            sides = [j for j in ranked if faces[j].area >= faces[ranked[0]].area * .65]
            first = max(sides, key=lambda j: faces[j].normal.dot(outward) + .12 * faces[j].normal.z)
            other = [j for j in sides if abs(faces[first].normal.dot(faces[j].normal)) < .4]
            second = max(other, key=lambda j: faces[j].normal.z + .1 * faces[j].normal.x) if other else first
            keep = [first, second]
        omit.extend(j for j in part if j not in keep)
        i += 6
    weld(mesh, omit)


def run():
    stats = {}
    for ob in bpy.context.scene.objects:
        if ob.type != 'MESH' or ob.get('lod_budget_version'):
            continue
        apartment = '分户阳台与空调机位' in ob.name
        roof = '屋顶花园' in ob.name
        if not (apartment or roof):
            continue
        mesh = ob.data
        before = triangles(mesh)
        if apartment:
            residential(ob)
        else:
            weld(mesh)
            if '树冠' in ob.name or '屋顶树干' in ob.name:
                ratio = .19 if '双塔之间' in ob.name else .40
                dec = ob.modifiers.new('屋顶树丛 · 轮廓简化', 'DECIMATE')
                dec.ratio = ratio
                with bpy.context.temp_override(object=ob, active_object=ob):
                    bpy.ops.object.modifier_apply(modifier=dec.name)
        ob['lod_budget_version'] = 1
        group = 'balconies' if apartment else 'roof_garden'
        totals = stats.setdefault(group, [0, 0])
        totals[0] += before
        totals[1] += triangles(ob.data)
    print('TRIANGLE_BUDGET', stats, flush=True)
