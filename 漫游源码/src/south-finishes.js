// The south apartment slab is rendered with a continuous wall image and separate balcony hardware.
// Its broad wall finish and weathered guards have a much wider highlight than the office glazing beside them.
export function addSouthFinishes(asset) {
  const processed=new Set(), roofs=new Map();
  (asset.scene || asset).traverse(object=>{
    if(!object.isMesh)return;
    const owner=[object.userData.name || object.name, object.parent?.userData.name || object.parent?.name].join(' ');
    const roof=/新田360.*住宅屋面/.test(owner);
    const coping=/国贸V4.*(?:商业街廊|次立面)/.test(owner);
    const isCoping=m=>coping && m.name.includes('香槟金轮廓');
    if(roof || coping){
      const finish=source=>{
        if(!roof && !isCoping(source))return source;
        if(!roofs.has(source)){
          const copy=source.clone();
          copy.onBeforeCompile=source.onBeforeCompile;
          copy.customProgramCacheKey=source.customProgramCacheKey;
          roofs.set(source,copy);
        }
        return roofs.get(source);
      };
      object.material=Array.isArray(object.material)?object.material.map(finish):finish(object.material);
    }
    for(const m of [object.material].flat()){
      if(!m || processed.has(m))continue;
      if(!roof && !isCoping(m) && !/住宅分户窗与窗间墙|国贸.*灰色机房屋面|国贸V4.*住宅背楼/.test(m.name))continue;
      processed.add(m);
      if(/住宅分户窗与窗间墙/.test(m.name) && m.emissiveMap){
        m.emissive.setRGB(1,.83,.67);
        m.emissiveIntensity=.24;
      }
      if(roof || /灰色机房屋面/.test(m.name)){
        m.roughness=Math.max(m.roughness,.82);
        m.metalness=Math.min(m.metalness,.07);
        m.envMapIntensity=Math.min(m.envMapIntensity,.50);
      }
      m.roughness=Math.max(m.roughness,.54);
      m.metalness=Math.min(m.metalness,.21);
      if(m.isMeshPhysicalMaterial){m.clearcoat=Math.min(.06,m.clearcoat);m.clearcoatRoughness=Math.max(.42,m.clearcoatRoughness);}
      const upstream=m.onBeforeCompile,key=m.customProgramCacheKey();
      m.onBeforeCompile=function(shader,renderer){
        upstream.call(this,shader,renderer);
        shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
          float panelGlint=max(reflectedLight.directSpecular.r,max(reflectedLight.directSpecular.g,reflectedLight.directSpecular.b));
          reflectedLight.directSpecular/=1.+panelGlint/.21;
          #ifdef USE_CLEARCOAT
          float edgeGlint=max(clearcoatSpecularDirect.r,max(clearcoatSpecularDirect.g,clearcoatSpecularDirect.b));
          clearcoatSpecularDirect/=1.+edgeGlint/.24;
          #endif`);
      };
      m.customProgramCacheKey=()=>key+'|guomao-satin-apartment';
      m.needsUpdate=true;
    }
  });
}
