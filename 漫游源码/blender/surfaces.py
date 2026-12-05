"""World-metre box UVs and a physically scaled contact/drip atlas for architectural finishes."""
import re
import bpy
import numpy as np

WALL = re.compile('立柱|廊柱|门架|门框|幕墙|侧墙|侧立面|商业裙房|外墙|街廊|入口|踢脚|散水|花池|折板|石材基座|商业立面|交行')
FLASH = re.compile('挑檐|雨棚|檐口|女儿墙|压顶|顶棚|泛水|滴水|层间带|檐槽|折板')
OPAQUE = re.compile('铝|金属|型材|石材|花岗|石灰|混凝土|砼|石墨|古铜|钢|洞石|石板|浮雕石|青铜|浅米灰|氟碳|炭灰|檐|暖灰|灰白')
EXCLUDE = re.compile('玻璃|灯|LED|标识|霓虹|广告|画面|行徽|屏幕|发光|灯光|穿孔|标牌|橱窗图')
UVNAME = 'WeatherMeters'


def field_image():
    name = '滴水与接地 · 3.2m横向连续遮罩'
    image = bpy.data.images.new(name, width=384, height=2048, alpha=False)
    image.colorspace_settings.name='Non-Color'
    u=np.arange(384,dtype=float)[None,:]/384
    v=(np.arange(2048,dtype=float)[:,None]+.5)/2048
    # 32m of height per half atlas. Reserve one row on both sides of the repeat seam.
    h=(v-.012)*64
    d=(v-.512)*64
    waves=.54+.25*np.sin(2*np.pi*3*u+.3)+.10*np.sin(2*np.pi*11*u-.4)
    streaks=np.zeros_like(u)
    rng=np.random.default_rng(9815)
    for center,width,weight in zip(rng.random(29),rng.uniform(.002,.014,29),rng.uniform(.22,1,29)):
        du=(u-center+.5)%1-.5
        streaks+=weight*np.exp(-.5*(du/width)**2)
    ground=np.clip(1-np.maximum(h,0)/.20,0,1)**1.4*(.08+.14*waves)
    drip=np.exp(-np.maximum(d,0)/(.065+.24*waves))*(.055+.12*np.minimum(streaks,1))
    factor=np.where((h>=-.16)&(h<.21),1-ground,1.)
    factor=np.where((d>=-.16)&(d<1.25),1-drip,factor)
    pixels=np.ones((2048,384,4),dtype='f4')
    pixels[:,:,:3]=factor[:,:,None]
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    return image


def weather_material(original, image):
    mat=original.copy()
    mat.name=original.name+' · 风化'
    tree=mat.node_tree
    bs=next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
    uv=tree.nodes.new('ShaderNodeUVMap')
    uv.uv_map=UVNAME
    tex=tree.nodes.new('ShaderNodeTexImage')
    tex.image=image
    tree.links.new(uv.outputs[0],tex.inputs[0])
    base=bs.inputs['Base Color']
    if not base.is_linked:
        mat['weather_base_color_linear']=list(base.default_value)
        tint=tree.nodes.new('ShaderNodeMixRGB')
        tint.blend_type='MULTIPLY'
        tint.inputs[0].default_value=1.
        tint.inputs[1].default_value=base.default_value
        tree.links.new(tex.outputs[0],tint.inputs[2])
        tree.links.new(tint.outputs[0],base)
    else:
        # Keep the source atlas and its mapping. The glTF occlusion slot carries
        # the independent dirt field alongside textured surfaces.
        from io_scene_gltf2.blender.com.material_helpers import get_gltf_node_name,create_settings_group
        group=bpy.data.node_groups.get(get_gltf_node_name()) or create_settings_group(get_gltf_node_name())
        settings=tree.nodes.new('ShaderNodeGroup')
        settings.node_tree=group
        tree.links.new(tex.outputs['Color'],settings.inputs['Occlusion'])
    return mat


def read(items,key,shape,dtype):
    arr=np.empty(shape,dtype=dtype)
    items.foreach_get(key,arr.ravel())
    return arr


def run():
    cache={}
    image=None
    covered=repaired=weathered=0
    for ob in bpy.context.scene.objects:
        if ob.type!='MESH' or ob.get('metric_surface_pass'):
            continue
        bb=np.asarray(ob.bound_box)
        world=np.asarray(ob.matrix_world)
        bounds=bb@world[:3,:3].T+world[:3,3]
        center=(bounds.min(axis=0)+bounds.max(axis=0))/2
        north=65<center[0]<350 and 504<center[1]<790
        south=0<center[0]<260 and -700<center[1]<-400
        dongfeng=ob.name in ("东风路 · 724784780","东风路 · 724784781")
        if not (dongfeng or north or south or ob.get('edge_chamfer_mm') or ob.get('pane_optics_version') or '缘石' in ob.name):
            continue
        mesh=ob.data
        if not len(mesh.polygons): continue
        if mesh.users>1:
            mesh=ob.data=mesh.copy()
        n=len(mesh.polygons)
        counts=read(mesh.polygons,'loop_total',n,'i4')
        first=read(mesh.polygons,'loop_start',n,'i4')
        ids=read(mesh.loops,'vertex_index',len(mesh.loops),'i4')
        raw=read(mesh.vertices,'co',(len(mesh.vertices),3),'f4')
        points=(raw@world[:3,:3].T+world[:3,3])[ids]
        local=read(mesh.polygons,'normal',(n,3),'f4')
        normal=local@np.linalg.pinv(world[:3,:3])
        axis=np.argmax(abs(normal),axis=1).repeat(counts)
        u=np.where(axis==0,points[:,1],points[:,0])
        v=np.where(axis==2,points[:,1],points[:,2])
        # Flip the U direction on the opposite side to keep the box right-handed.
        signs=np.where(axis==1,-1,1)*np.sign(np.take_along_axis(normal,np.argmax(abs(normal),axis=1)[:,None],axis=1).ravel()).repeat(counts)
        projected=np.column_stack((u*signs,v)).astype('f4')
        layer=mesh.uv_layers.active
        if dongfeng:
            layer=layer or mesh.uv_layers.new(name='RoadMeters')
            layer.uv.foreach_set('vector',points[:,:2].astype('f4').ravel())
        elif not layer:
            layer=mesh.uv_layers.new(name='BoxMeters')
            layer.uv.foreach_set('vector',projected.ravel())
            repaired+=n
        else:
            uv=read(layer.uv,'vector',(len(ids),2),'f4')
            # Detect zero-area faces in otherwise populated material batches.
            # Existing atlas coordinates (including pitched and mirrored faces) survive.
            nxt=np.arange(len(ids))+1
            nxt[first+counts-1]=first
            cross=uv[:,0].astype(float)*uv[nxt,1]-uv[:,1].astype(float)*uv[nxt,0]
            missing=abs(np.add.reduceat(cross,first))<1e-10
            if missing.any():
                indices=np.repeat(missing,counts)
                uv[indices]=projected[indices]
                layer.uv.foreach_set('vector',uv.ravel())
                repaired+=int(missing.sum())
        ob['metric_surface_pass']=1
        covered+=1
        if not (FLASH.search(ob.name) or WALL.search(ob.name)) or bounds[:,2].min()>44 or ob.get('pane_optics_version'):
            continue
        slots=[]
        for i,mat in enumerate(mesh.materials):
            if mat and mat.use_nodes and OPAQUE.search(mat.name) and not EXCLUDE.search(mat.name):
                bs=next((n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
                if bs and not bs.inputs['Alpha'].is_linked and bs.inputs['Alpha'].default_value>.99:
                    slots.append(i)
        if not slots: continue
        z=points[:,2]
        low=np.minimum.reduceat(z,first)
        high=np.maximum.reduceat(z,first)
        isface=np.isin(read(mesh.polygons,'material_index',n,'i4'),slots)
        # Each low-reaching wall uses its own paving level. Horizontal reveal heads
        # and coping undersides use distance back from the narrow edge of the sheet.
        base=isface & (low<1.62) & (abs(normal[:,2])<.72) & (high-low>.035)
        under=isface & (normal[:,2]<-.48)
        drop=isface & (high>1.05) & (abs(normal[:,2])<.80) & (high-low>.035) & ~base
        if not FLASH.search(ob.name): under[:]=False;drop[:]=False
        if not np.any(base|under|drop):continue
        if image is None:image=field_image()
        w=np.full(len(ids),.25)
        vert=np.repeat(base,counts)
        w[vert]=.012+(z-low.repeat(counts))[vert]/64.
        vert=np.repeat(drop,counts)
        w[vert]=.512+(high.repeat(counts)-z)[vert]/64.
        span_x=np.maximum.reduceat(points[:,0],first)-np.minimum.reduceat(points[:,0],first)
        span_y=np.maximum.reduceat(points[:,1],first)-np.minimum.reduceat(points[:,1],first)
        narrow=np.where((span_x<span_y).repeat(counts),points[:,0],points[:,1])
        vert=np.repeat(under,counts)
        w[vert]=.512+(narrow-np.minimum.reduceat(narrow,first).repeat(counts))[vert]/64.
        # Clamp only at the neutral far end of each 31 m band.
        w[np.repeat(base,counts)]=np.minimum(w[np.repeat(base,counts)],.493)
        w=np.minimum(w,.99)
        active=mesh.uv_layers.active_index
        wlayer=mesh.uv_layers.new(name=UVNAME,do_init=False)
        wlayer.uv.foreach_set('vector',np.column_stack((u/3.2,w)).astype('f4').ravel())
        mesh.uv_layers.active_index=active
        for i in slots:
            mat=mesh.materials[i]
            if mat not in cache: cache[mat]=weather_material(mat,image)
            mesh.materials[i]=cache[mat]
        weathered+=1
    print('METRIC_SURFACES',covered,'uv_faces',repaired,'weathered',weathered,'weather_materials',len(cache),flush=True)
