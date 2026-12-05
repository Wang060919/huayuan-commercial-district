"""Complete missing glTF tangent frames, including primitives with multiple UV sets or n-gons."""
import json
import struct
import numpy as np


def complete_frames(path):
    blob=path.read_bytes()
    size=struct.unpack_from('<I',blob,12)[0]
    model=json.loads(blob[20:20+size])
    binary=bytearray(blob[28+size:])
    del blob
    views=model['bufferViews']
    access=model['accessors']
    types={5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}
    dims={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
    def read(i):
        a=access[i];v=views[a['bufferView']]
        dtype=np.dtype(types[a['componentType']]);dim=dims[a['type']]
        arr=np.ndarray((a['count'],dim),buffer=binary,dtype=dtype,
                       offset=v.get('byteOffset',0)+a.get('byteOffset',0),
                       strides=(v.get('byteStride',dtype.itemsize*dim),dtype.itemsize))
        return arr.copy()
    def append(arr):
        binary.extend(b'\0'*(-len(binary)%4))
        offset=len(binary)
        binary.extend(arr.astype('<f4').tobytes())
        views.append(dict(buffer=0,byteOffset=offset,byteLength=len(binary)-offset,target=34962))
        access.append(dict(bufferView=len(views)-1,componentType=5126,count=len(arr),type='VEC4'))
        return len(access)-1
    for mat in model['materials']:
        tint=mat.get('extras',{}).pop('weather_base_color_linear',None)
        if tint is not None:
            # The exporter keeps the shared grey image but drops this constant
            # socket of Blender's Multiply node. Restore the native pigment.
            mat['pbrMetallicRoughness']['baseColorFactor']=list(tint)
    count=0
    for mesh in model['meshes']:
        for p in mesh['primitives']:
            at=p['attributes']
            if 'NORMAL' not in at:continue
            mat=model['materials'][p['material']]
            normal_map=mat.get('normalTexture',{})
            if not normal_map:
                at.pop('TANGENT',None)
                continue
            uvkey='TEXCOORD_'+str(normal_map.get('texCoord',0))
            if uvkey not in at:continue
            normal=read(at['NORMAL']).astype(float)
            old=at.get('TANGENT')
            if old is not None and normal_map.get('texCoord',0)==0:
                orig=read(old)
                t=orig[:,:3].astype(float)
                hand=orig[:,3]
                if (np.isfinite(orig).all() and np.max(abs(np.sum(normal*t,axis=1)))<.00019
                    and np.max(abs(np.linalg.norm(t,axis=1)-1))<.00019
                    and np.all(abs(hand)==1)):continue
            else:
                pos=read(at['POSITION']).astype(float)
                uv=read(at[uvkey]).astype(float)
                ids=read(p['indices']).ravel().reshape(-1,3)
                e1=pos[ids[:,1]]-pos[ids[:,0]];e2=pos[ids[:,2]]-pos[ids[:,0]]
                a=uv[ids[:,1]]-uv[ids[:,0]];b=uv[ids[:,2]]-uv[ids[:,0]]
                area=a[:,0]*b[:,1]-a[:,1]*b[:,0]
                keep=abs(area)>1e-13
                t=np.zeros_like(pos);bt=t.copy()
                t_face=((e1*b[:,1,None]-e2*a[:,1,None])[keep])/area[keep,None]
                b_face=((e2*a[:,0,None]-e1*b[:,0,None])[keep])/area[keep,None]
                for k in range(3):
                    np.add.at(t,ids[keep,k],t_face)
                    np.add.at(bt,ids[keep,k],b_face)
                hand=np.where(np.sum(np.cross(normal,t)*bt,axis=1)<0,-1,1)
            t-=normal*np.sum(normal*t,axis=1)[:,None]
            lens=np.linalg.norm(t,axis=1)
            bad=(lens<1e-9)|~np.isfinite(lens)
            t[bad]=np.cross(np.eye(3)[np.argmin(abs(normal[bad]),axis=1)],normal[bad])
            t/=np.maximum(1.e-15,np.linalg.norm(t,axis=1))[:,None]
            arr=np.column_stack((t,np.where(hand<0,-1,1))).astype('<f4')
            # Preserve immutable shared accessors when different materials use different UV sets.
            at['TANGENT']=append(arr)
            count+=1
    # Static glTF contains only mesh attributes, indices and embedded image views.
    # Reclaim retired tangent buffers (including exporter tangents replaced above).
    assert not model.get('animations') and not model.get('skins')
    prims=[p for m in model['meshes'] for p in m['primitives']]
    used=sorted({i for p in prims for i in [p['indices'],*p['attributes'].values()]})
    remap={v:k for k,v in enumerate(used)}
    for p in prims:
        p['indices']=remap[p['indices']]
        p['attributes']={k:remap[v] for k,v in p['attributes'].items()}
    model['accessors']=[access[k] for k in used]
    records=model['accessors']+model.get('images',[])
    used=sorted({r['bufferView'] for r in records})
    remap={v:k for k,v in enumerate(used)}
    data=bytearray()
    for i in used:
        view=views[i];start=view.get('byteOffset',0)
        data.extend(b'\0'*(-len(data)%4));view['byteOffset']=len(data)
        data.extend(binary[start:start+view['byteLength']])
    for r in records:r['bufferView']=remap[r['bufferView']]
    model['bufferViews']=[views[k] for k in used]
    model['buffers'][0]['byteLength']=len(data)
    data.extend(b'\0'*(-len(data)%4))
    js=json.dumps(model,ensure_ascii=False,separators=(',',':')).encode()
    js+=b' '*(-len(js)%4)
    with path.open('wb') as out:
        out.write(struct.pack('<4sII',b'glTF',2,28+len(js)+len(data)))
        out.write(struct.pack('<I4s',len(js),b'JSON'));out.write(js)
        out.write(struct.pack('<I4s',len(data),b'BIN\0'));out.write(data)
    print('TANGENT_FRAMES_COMPLETED',count,flush=True)
