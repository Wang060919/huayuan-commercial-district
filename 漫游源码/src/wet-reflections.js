// A planar camera captures the current LED and lamp geometry, including the moving vehicle instances.
// Only horizontal, designated hardscape samples this image. The rough surface stretches and interrupts it in world space.
const states = new WeakMap();
// Pack periodic, world-anchored water coverage, ripples and gravel into one filtered sample.
function makeRainTexture(T) {
  const width=512, pixels=new Uint8Array(width*width*4);
  let seed=97103512;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const scales=[8,21,50,114];
  const grids=scales.map(n=>Float32Array.from({length:n*n},random));
  function tile(grid,n,x,y) {
    let ux=x*n/width,uy=y*n/width;const ix=Math.floor(ux),iy=Math.floor(uy);
    ux-=ix;uy-=iy;ux=ux*ux*(3-2*ux);uy=uy*uy*(3-2*uy);
    const nextX=(ix+1)%n,row=iy*n,nextRow=((iy+1)%n)*n;
    return (grid[row+ix]*(1-ux)+grid[row+nextX]*ux)*(1-uy)+(grid[nextRow+ix]*(1-ux)+grid[nextRow+nextX]*ux)*uy;
  }
  for(let y=0;y<width;y++)for(let x=0;x<width;x++){
    const i=4*(y*width+x);
    pixels[i]=255*(.48*tile(grids[0],8,x,y)+.32*tile(grids[1],21,x,y)+.20*tile(grids[2],50,x,y));
    pixels[i+1]=255*tile(grids[3],114,x,y);pixels[i+2]=255*random();pixels[i+3]=255;
  }
  const texture=new T.DataTexture(pixels,width,width,T.RGBAFormat);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;texture.needsUpdate=true;
  return texture;
}
function surfaceState(T, scene) {
  if (!states.has(scene)) {
    const placeholder = new T.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, T.RGBAFormat);
    placeholder.needsUpdate = true;
    states.set(scene, {
      image:{value:null}, matrix:{value:new T.Matrix4()}, pixel:{value:new T.Vector2(1/640,1/360)},
      snow:{value:0}, powder:{value:new T.Vector3()},
      amount:{value:0}, wet:{value:1}, rain:{value:0}, time:{value:0}, weather:{value:placeholder},
      weatherPlaceholder: placeholder, weatherReady: false,
      // Shared with weather.js: top-down roof height map, so sheltered floor stays dry.
      coverMap:{value:null}, coverRect:{value:new T.Vector4()}, coverDepth:{value:new T.Vector3()}
    });
  }
  return states.get(scene);
}

export function ensureRainTexture(T, scene) {
  const u = surfaceState(T, scene);
  if (u.weatherReady) return u.weather.value;
  u.weatherReady = true;
  const realTex = makeRainTexture(T);
  u.weather.value = realTex;
  if (u.weatherPlaceholder) {
    u.weatherPlaceholder.dispose();
    u.weatherPlaceholder = null;
  }
  return realTex;
}

export function rainCoverUniforms(T, scene) {
  const {coverMap, coverRect, coverDepth, snow, powder} = surfaceState(T, scene);
  return {coverMap, coverRect, coverDepth, snow, powder};
}

export function bindWetSurface(T, scene, m, asphalt, forecourt = false) {
  const u=surfaceState(T,scene), prior=m.onBeforeCompile, previousKey=m.customProgramCacheKey();
  const uWetAsphalt={value:asphalt?1:0}, uWetForecourt={value:forecourt?1:0};
  m.onBeforeCompile=function(shader,renderer) {
    prior.call(this,shader,renderer);
    shader.uniforms.paveSnow=u.snow; shader.uniforms.pavePowder=u.powder;
    shader.uniforms.uWetAsphalt=uWetAsphalt;shader.uniforms.uWetForecourt=uWetForecourt;
    shader.uniforms.surfaceWet=u.wet;shader.uniforms.surfaceRain=u.rain;shader.uniforms.rippleTime=u.time;
    shader.uniforms.pavementMirror=u.image;shader.uniforms.pavementMatrix=u.matrix;
    shader.uniforms.pavementPixel=u.pixel;shader.uniforms.pavementMix=u.amount;shader.uniforms.pavementWeather=u.weather;
    shader.uniforms.paveCoverMap=u.coverMap;shader.uniforms.paveCoverRect=u.coverRect;shader.uniforms.paveCoverDepth=u.coverDepth;
    shader.vertexShader='varying vec3 vPaveWorld;varying vec3 vPaveN;\n'+shader.vertexShader.replace(
      '#include <worldpos_vertex>', '#include <worldpos_vertex>\nvPaveWorld=(modelMatrix*vec4(transformed,1.)).xyz;vPaveN=normalize(mat3(modelMatrix)*objectNormal);');
    shader.fragmentShader=`varying vec3 vPaveWorld;varying vec3 vPaveN;
      uniform sampler2D pavementWeather;uniform sampler2D pavementMirror;uniform mat4 pavementMatrix;uniform vec2 pavementPixel;uniform float pavementMix;
      uniform float surfaceWet,surfaceRain,rippleTime,uWetAsphalt,uWetForecourt,paveSnow;
      uniform vec3 pavePowder;
      uniform sampler2D paveCoverMap;uniform vec4 paveCoverRect;uniform vec3 paveCoverDepth;
      float paveShelter(vec3 w){
        if(paveCoverDepth.z<.5) return 0.;
        vec2 cuv=vec2((w.x-paveCoverRect.x)*paveCoverRect.z,(paveCoverRect.y-w.z)*paveCoverRect.w);
        if(cuv.x<=0.||cuv.y<=0.||cuv.x>=1.||cuv.y>=1.) return 0.;
        vec2 texel=.5/vec2(textureSize(paveCoverMap,0));
        float s=0.;
        for(int i=0;i<4;i++){
          vec2 o=vec2(i==1||i==3?texel.x:-texel.x,i>1?texel.y:-texel.y);
          float roof=paveCoverDepth.x-texture2D(paveCoverMap,cuv+o).r*paveCoverDepth.y;
          s+=smoothstep(1.4,2.6,roof-w.y);
        }
        return s*.25;
      }
      // Interpolate comparisons, not heights. A roof edge or small sculpture
      // should not cut a sharp one-metre square out of the blanket below it.
      float snowExposure(vec3 world){
        if(paveCoverDepth.z<.5) return 1.;
        vec2 uv=vec2(world.x-paveCoverRect.x,paveCoverRect.y-world.z)*paveCoverRect.zw;
        if(any(lessThan(uv,vec2(0.))) || any(greaterThan(uv,vec2(1.))))return 1.;
        vec2 size=vec2(textureSize(paveCoverMap,0));
        vec2 pos=uv*size, centre=floor(pos)+.5;
        float total=0.,exposed=0.;
        for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
          vec2 tap=centre+vec2(i,j);
          vec2 v=max(vec2(0.),1.5-abs(pos-tap));
          float weight=v.x*v.y;
          float y=paveCoverDepth.x-texture2D(paveCoverMap,tap/size).r*paveCoverDepth.y;
          exposed+=weight*(1.-smoothstep(1.5,4.5,y-world.y));
          total+=weight;
        }
        return exposed/total;
      }
      vec2 dropSlope(vec2 p){
        vec2 cell=floor(p), local=fract(p)-.5;
        vec3 hash=fract(vec3(cell.xyx)*vec3(.1031,.11369,.13787));
        hash+=dot(hash,hash.yzx+19.19);
        vec2 seed=fract((hash.xx+hash.yz)*hash.zy);
        vec2 offset=local-(seed-.5)*.24;
        float radius=length(offset),phase=fract(rippleTime*1.34+seed.x);
        float band=(radius-phase*.38)*29.;
        return offset/max(radius,.001)*sin(band*2.8)*exp(-band*band)*sin(phase*3.14159);
      }
      vec3 pavementHighlight(vec3 light,float shoulder){return light/(1.+max(light.r,max(light.g,light.b))/shoulder);}
      vec2 paveProjection(vec3 w){
        // Mirror each local surface ray about its own height. The camera target was captured at 0.59m.
        w.y=1.18-w.y;
        vec4 v=pavementMatrix*vec4(w,1.);return v.xy/max(.001,v.w)*.5+.5;
      }
      `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        vec2 floorP=vPaveWorld.xz;float asphalt=uWetAsphalt;
        float planeMask=smoothstep(.52,.87,vPaveN.y);
        vec3 rainSample=texture2D(pavementWeather,floorP*vec2(.0308,.0276)).rgb;
        float rainField=rainSample.r;
        float zRoad=floorP.y;
        float centre=250.8+max(0.,zRoad-274.)*.014+max(0.,zRoad-453.)*.071-max(0.,zRoad-831.)*.058;
        float lateral=floorP.x-centre;
        // Perpendicular distance to the nearer carriageway of each transverse street.
        float x=floorP.x;
        float dongfeng=-754.8+.21*(min(x,233.)-233.)+.065*max(0.,x-233.);
        float nongye=405.85+.037*(min(x,215.)-215.)+.011*max(0.,x-215.);
        float eastWest=min(min(abs(zRoad-dongfeng),abs(zRoad-dongfeng+12.6)),
                           min(abs(zRoad-nongye),abs(zRoad-nongye+28.)));
        if(eastWest<6. && (abs(lateral)>16. || eastWest<abs(lateral))) lateral=eastWest;
        float laneLine=abs(fract((lateral+1.18)/3.48)-.5)*3.48;
        float tyre=exp(-pow((laneLine-.78)/.26,2.));
        tyre*=1.-smoothstep(20.,30.,abs(lateral));
        float wet=clamp(smoothstep(.22,.78,rainField)*.92+asphalt*tyre*.29,.07,1.)*planeMask;
        if(uWetForecourt>.5) wet=max(wet,.76+.19*rainField);
        wet=mix(wet,planeMask,surfaceRain)*surfaceWet;
        // Alternate slim granite inlays with larger staggered slabs on the
        // north forecourt. Use the same joints for the reflection and albedo.
        float seam=0.;
        if(asphalt<.5 && floorP.x>153. && floorP.x<226.5 && zRoad< -713. && zRoad> -760.){
          vec2 p=mat2(.97065,-.24035,.24035,.97065)*(floorP-vec2(197.4,-732.56));
          float slab=floor(p.x/.78);
          vec2 grid=vec2(p.x/.78,p.y/1.56+.5*mod(slab,2.));
          vec2 line=abs(fract(grid+.5)-.5);
          vec2 aa=max(fwidth(grid),vec2(.001));
          vec2 joint=1.-smoothstep(vec2(.002),vec2(.006)+aa*.55,line);
          seam=max(joint.x,joint.y)*(1.-smoothstep(.08,.42,max(aa.x,aa.y)));
          float band=step(5.5,mod(slab,7.));
          float tint=.89+.17*fract(sin(dot(floor(grid),vec2(14.8,7.45)))*713.9);
          diffuseColor.rgb*=mix(tint,1.42,band)*(1.-seam*.42);
          wet*=1.-.58*seam;
        }
        float shelter=paveShelter(vPaveWorld);
        wet*=1.-.94*shelter;
        float snowPack=0.;
        if(paveSnow>.001 && planeMask>.01){
          vec3 grit=texture2D(pavementWeather,floorP*vec2(.174,.16)).rgb;
          float drift=rainField*.44+grit.r*.4+grit.g*.16;
          float dust=smoothstep(.12,.68,drift);
          float roadSnow=.13+.70*dust;
          float exposure=snowExposure(vPaveWorld);
          // Wheel tracks follow each carriageway, with slightly broken rims
          // where tyres have thrown the snow to either side.
          float laneShift=.28*(rainField-.5)+.18*sin(zRoad*.123+x*.291);
          float channel=abs(fract((lateral+laneShift+1.18)/3.48)-.5)*3.48;
          float track=abs(channel-.78)+.53*(grit.r-.5)+.16*(grit.g-.5);
          float tread=1.-smoothstep(.08,.38,track);
          float slush=.21+.78*smoothstep(.24,.69,rainField+.37*(grit.g-.5));
          roadSnow*=1.-tread*(.97-.24*dust);
          roadSnow*=mix(slush,1.,smoothstep(.32,.83,track));
          float path=1.-smoothstep(.4,3.4,abs(floorP.x-201.+.29*(zRoad+732.)));
          float walkSnow=.36+.62*dust-.11*seam;
          if(zRoad< -721. && zRoad> -749.) walkSnow*=1.-.57*path;
          snowPack=mix(walkSnow,roadSnow,asphalt)*planeMask*paveSnow*exposure;
          wet*=1.-snowPack*.96;
        }
        diffuseColor.rgb*=mix(1.,mix(.87,.47,wet),asphalt*planeMask*surfaceWet);
        diffuseColor.rgb*=mix(1.,.83,(1.-asphalt)*wet);
      `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        // Dry aggregate keeps its mapped grain. Only wheel tracks and contiguous
        // pockets smooth into a mirror, so the wet road retains dark breakup.
        float mappedGrain=(roughnessFactor-.4)*.085;
        float coverage=smoothstep(.25,.69,rainField);
        float localRoughness=mix(.58+mappedGrain,.30+mappedGrain*.38,coverage);
        localRoughness=mix(localRoughness,mix(.24,.14,coverage),tyre*asphalt);
        float pool=smoothstep(.66,.81,rainField);
        localRoughness=mix(localRoughness,mix(.10,.064,smoothstep(.73,.88,rainField)),pool);
        float granite=mix(.48+mappedGrain,.145,wet);
        localRoughness=mix(mix(granite,.082,pool),localRoughness,asphalt);
        if(uWetForecourt>.5) localRoughness=mix(.083,.145,rainField);
        localRoughness=mix(localRoughness,.10+.045*rainField,surfaceRain);
        roughnessFactor=mix(roughnessFactor,localRoughness,planeMask*surfaceWet*(1.-shelter));
      `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec2 ring=vec2(0.);
        if(surfaceRain>0. && planeMask>.01){
          float resolve=1.-smoothstep(.026,.14,length(fwidth(floorP)));
          if(resolve>0.) ring=dropSlope(floorP*2.85)*(.049*surfaceRain*resolve*planeMask*(1.-shelter));
          normal=normalize(normal+mat3(viewMatrix)*vec3(ring.x,0.,ring.y));
        }
      `).replace('#include <clearcoat_normal_fragment_maps>',`#include <clearcoat_normal_fragment_maps>
        #ifdef USE_CLEARCOAT
          clearcoatNormal=normalize(clearcoatNormal+mat3(viewMatrix)*vec3(ring.x,0.,ring.y));
        #endif
      `).replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat*=mix(1.,surfaceWet,planeMask);
        #endif
      `).replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        // The directional sun is an analytic delta light. Integrate its narrow lobe across a rough wet aggregate.
        reflectedLight.directSpecular=mix(reflectedLight.directSpecular,pavementHighlight(reflectedLight.directSpecular,.39),planeMask*surfaceWet);
        #ifdef USE_CLEARCOAT
          clearcoatSpecularDirect=mix(clearcoatSpecularDirect,pavementHighlight(clearcoatSpecularDirect,.35),planeMask*surfaceWet);
        #endif
      `).replace('#include <opaque_fragment>',`
        vec3 viewRay=cameraPosition-vPaveWorld;
        float reflectionDistance=dot(viewRay,viewRay);
        if(pavementMix>.001 && planeMask>.01 && reflectionDistance<44100.) {
          float eyeAngle=abs(normalize(viewRay).y);
          // Sampling along the perspective projection of the viewing direction also works when the view is rolled.
          vec2 along=viewRay.xz/max(.001,length(viewRay.xz));
          vec2 mirrorUV=paveProjection(vPaveWorld);
          vec2 diff=(paveProjection(vPaveWorld+vec3(along.x,0.,along.y))-mirrorUV)/pavementPixel;
          vec2 direction=diff/(length(diff)+.0001);
          vec2 widen=vec2(-direction.y,direction.x);
          float footprint=max(length(fwidth(floorP)),.001);
          float fine=(rainSample.b-.5)*(1.-smoothstep(.035,.38,footprint));
          // Short-wave breakup is strongest close to the camera. Keep its
          // angular size independent of the reflection buffer resolution.
          float breakup=(texture2D(pavementWeather,floorP*vec2(.165,.127)).g-.5)
            *(1.-smoothstep(.035,.2,footprint));
          float ripples=(rainSample.g-.5)*(.65+wet)+breakup*wet*2.7;
          vec2 uv=mirrorUV+(direction*(ripples*1.55+fine*1.12)+widen*(ripples+fine)*.72)*pavementPixel;
          uv+=direction*breakup*wet*.004+ring*pavementPixel*13.;
          float lod=clamp(log2(1.+roughnessFactor*mix(5.+5.*(1.-eyeAngle),7.+8.*(1.-eyeAngle),asphalt)),.35,4.);
          vec3 radiance=textureLod(pavementMirror,uv,lod).rgb;
          float fresnel=.049+.951*pow(max(0.,1.-eyeAngle),4.);
          wet*=1.-(.12-.235*breakup)*asphalt*(1.-rainField);
          float mask=uWetForecourt>.5?wet*(.38+.64*fresnel):wet*(asphalt>.5?.82:1.03)*(.18+.82*fresnel);
          float edge=smoothstep(0.,.014,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
          outgoingLight+=radiance*mask*edge*pavementMix*(1.-smoothstep(10404.,44100.,reflectionDistance));
        }
        if(snowPack>.001) {
          vec3 bounce = min(outgoingLight,vec3(1.))*.35;
          float entranceGlow=exp(-length((floorP-vec2(198.,-733.))*vec2(.09,.17)));
          vec3 spill=pavePowder*vec3(.8,.35,.04)*entranceGlow;
          vec3 ice = pavePowder*(.78+rainSample.g*.24+rainSample.b*.13) + bounce + spill;
          outgoingLight=mix(outgoingLight,ice,snowPack);
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey=()=>previousKey+'|wet-planar-v9';
  m.userData.pavementReceiver=true;
}

export function createWetReflections(T,scene,renderer,filmMode=false) {
  ensureRainTexture(T, scene);
  const u=surfaceState(T,scene), mirror=new T.PerspectiveCamera(), reflection=new T.Scene();
  const target=new T.WebGLRenderTarget(filmMode?640:512,filmMode?368:288,{type:T.HalfFloatType,samples:filmMode?4:0,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,depthBuffer:true});
  target.texture.generateMipmaps=true;target.texture.name='雨后地面 · 同帧灯屏镜像';
  u.image.value=target.texture;
  u.pixel.value.set(1/target.width,1/target.height);
  const hidden=new T.MeshBasicMaterial({visible:false});
  const cache=new Map(),pairs=[],tempColor=new T.Color(),originalColor=new T.Color(),lightDirection=new T.Vector3(),up=new T.Vector3(),point=new T.Vector3();
  const mirrorNight={value:1}, mirrorRetail={value:1}, mirrorFull={value:1};
  const basicOccluder=new T.MeshBasicMaterial({color:0x080b0e,side:T.DoubleSide});
  basicOccluder.onBeforeCompile=shader=>{
    shader.vertexShader='varying float maskAltitude;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
      vec4 maskPosition=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      maskPosition=instanceMatrix*maskPosition;
      #endif
      maskAltitude=(modelMatrix*maskPosition).y;`);
    shader.fragmentShader='varying float maskAltitude;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(maskAltitude<.91)discard;');
  };
  basicOccluder.customProgramCacheKey=()=>'mirror-raised-occlusion-v4';
  const sourceMaterials=new Set(), movingLenses=[], transform=new T.Matrix4(), anchor=new T.Vector3();
  function sourceFor(m,ob){
    if(!m||m.userData.pavementReceiver||m.isShaderMaterial||m.userData.mirrorSkip)return null;
    const id=m.name||'',name=ob.name||'';
    if(ob.isInstancedMesh && /^(sedan|suv|bus|hero) · 车体/.test(name))return null;
    if(/填缝|排水|嵌缝/.test(id))return null;
    // Floors, exterior shell fragments and vehicle bodies prevent distant signs and lamps from crossing them.
    const silhouette=!m.transparent && (m.userData.mirrorOccluder || /石灰岩|洞石层间|住宅分户窗与窗间墙|橱窗玻璃与楼板|广场嵌带|办公夹层玻璃及套间|幕墙样板[0-4]|暖砂岩竖脊|入口背衬|米灰吊顶|细粒花岗石|氟碳玻璃裙墙|银灰金属包板|灰色机房屋面|深窗办公层|混凝土柱/.test(id) || (/车体/.test(name)&&!(/透明|轮/.test(name))));
    const radiance=m.emissive?m.emissiveIntensity*Math.max(m.emissive.r,m.emissive.g,m.emissive.b):0;
    const light=m.emissive && (m.userData.bloom || m.userData.mirrorEmitter || m.userData.mirrorDiffuseSource || (!m.userData.mergedVertexEmissive && radiance>.235) || /近光灯|高亮尾灯|灯面/.test(name));
    const accent=Boolean(m.userData.mirrorAccent) || /入口艺术.*(绯红烤漆|暗红内折)|商廊暖白线光|冠环内置灯|琥珀灯窗/.test(id);
    if(!light && !accent)return silhouette?basicOccluder:null;
    if(cache.has(m))return cache.get(m);
    const useBasicProxy=!m.userData.hasCustomCompile && !m.userData.mirrorDiffuseSource && !m.emissiveMap;
    let proxy;
    if(useBasicProxy){
      const alwaysLit=m.userData.landmarkEmitter==='media' || m.userData.daylightSignal;
      const gainUniform=alwaysLit?mirrorFull:m.userData.retailLight?mirrorRetail:mirrorNight;
      const emissiveVec=new T.Vector3(m.emissive.r*m.emissiveIntensity,m.emissive.g*m.emissiveIntensity,m.emissive.b*m.emissiveIntensity);
      const diffuseGain={value:accent&&!light?.175:.035};
      proxy=new T.MeshBasicMaterial({color:m.color,map:m.map,vertexColors:m.vertexColors,side:m.side,toneMapped:m.toneMapped,fog:false});
      proxy.userData.mirrorEmissiveUniform={value:emissiveVec};
      proxy.onBeforeCompile=shader=>{
        shader.uniforms.uMirrorNight=mirrorNight;
        shader.uniforms.uMirrorEmissiveGain=gainUniform;
        shader.uniforms.uMirrorEmissive=proxy.userData.mirrorEmissiveUniform;
        shader.uniforms.uMirrorDiffuseGain=diffuseGain;
        shader.vertexShader='varying vec3 vMirrorNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
          mat3 mNorm=mat3(modelMatrix);
          #ifdef USE_INSTANCING
            mNorm=mNorm*mat3(instanceMatrix);
          #endif
          vec3 mn=mNorm*normal;
          float mnLen=length(mn);
          vMirrorNormal=mnLen>1e-5?mn/mnLen:vec3(0.,1.,0.);`);
        shader.fragmentShader='varying vec3 vMirrorNormal;\nuniform float uMirrorNight,uMirrorEmissiveGain,uMirrorDiffuseGain;\nuniform vec3 uMirrorEmissive;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
          float vnLen=length(vMirrorNormal);
          vec3 vn=vnLen>1e-5?vMirrorNormal/vnLen:vec3(0.,1.,0.);
          float daylight=(1.-min(1.,uMirrorNight))*(.32+.72*max(0.,dot(vn,vec3(-.86,.41,-.30))));
          outgoingLight=uMirrorEmissive*uMirrorEmissiveGain+diffuseColor.rgb*(uMirrorDiffuseGain+daylight);
          #include <opaque_fragment>`);
      };
      proxy.customProgramCacheKey=()=>'wet-basic-proxy-v1';
    }else{
      const upstream=m.onBeforeCompile,stamp=m.customProgramCacheKey();
      proxy=m.clone();
      proxy.transparent=false;proxy.opacity=1;proxy.depthWrite=true;proxy.depthTest=true;proxy.fog=false;proxy.transmission=0;
      if(!m.userData.mirrorDiffuseSource){
        if(proxy.isMeshPhysicalMaterial){proxy.clearcoat=0;proxy.sheen=0;proxy.specularIntensity=0;}
        proxy.normalMap=null;proxy.roughnessMap=null;proxy.bumpMap=null;proxy.aoMap=null;proxy.lightMap=null;proxy.envMap=null;proxy.metalness=0;
      }
      const diffuseGainVal={value:accent&&!light?.175:.035};
      const hasDiffuseSource=m.userData.mirrorDiffuseSource;
      proxy.onBeforeCompile=function(shader,r){
        upstream.call(this,shader,r);
        shader.uniforms.uMirrorDiffuseGain=diffuseGainVal;
        shader.fragmentShader='uniform float uMirrorDiffuseGain;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
          vec3 mirrorNormal=inverseTransformDirection(normal,viewMatrix);
          float daylight=(1.-min(1.,uCityNight))*(.32+.72*max(0.,dot(mirrorNormal,vec3(-.86,.41,-.30))));
          outgoingLight=totalEmissiveRadiance+diffuseColor.rgb*(uMirrorDiffuseGain+daylight)${hasDiffuseSource?'+reflectedLight.indirectDiffuse':''};
          #include <opaque_fragment>`);
      };
      proxy.customProgramCacheKey=()=>stamp+'|pavement-source-'+(hasDiffuseSource?'facade':'std');
      proxy.emissive=m.emissive;proxy.color=m.color;
    }
    cache.set(m,proxy);sourceMaterials.add(m);return proxy;
  }
  scene.updateMatrixWorld(true);
  scene.traverse(ob=>{
    if(!ob.isMesh||!ob.visible)return;
    let m;
    if(Array.isArray(ob.material)){
      const slots=ob.material.map(source=>sourceFor(source,ob));
      if(!slots.some(Boolean))return;
      m=slots.map(slot=>slot||hidden);
    }else{
      m=sourceFor(ob.material,ob);
      if(!m)return;
    }
    const proxy=ob.isInstancedMesh?new T.InstancedMesh(ob.geometry,m,ob.instanceMatrix.count):new T.Mesh(ob.geometry,m);
    const movingLens=ob.isInstancedMesh && /^(sedan|suv|bus|hero) · (近光灯|高亮尾灯)/.test(ob.name);
    if(ob.isInstancedMesh){
      proxy.count=ob.count;
      if(movingLens){
        proxy.instanceMatrix.setUsage(T.DynamicDrawUsage);
        movingLenses.push([ob,proxy]);
      } else {
        proxy.instanceMatrix=ob.instanceMatrix;proxy.instanceColor=ob.instanceColor;proxy.boundingSphere=ob.boundingSphere;
      }
    }
    proxy.frustumCulled=ob.frustumCulled;proxy.matrixAutoUpdate=false;
    proxy.matrix.copy(ob.matrixWorld);proxy.matrixWorldNeedsUpdate=true;reflection.add(proxy);
    // Top-level static meshes already have their world transform copied into the proxy.
    if(!movingLens)pairs.push([ob,proxy,ob.matrixAutoUpdate||ob.isInstancedMesh||ob.parent!==scene]);
  });
  let lastTime=-Infinity,lastTick=-Infinity,lastP0=0,lastP5=0,hadImage=false;
  const lastEye=new T.Vector3(),lastQ=new T.Quaternion(),drawing=new T.Vector2();
  const carMask=new T.InstancedMesh(new T.BoxGeometry(1,1,1),basicOccluder,1);
  carMask.frustumCulled=false;carMask.count=0;carMask.matrixAutoUpdate=false;carMask.instanceMatrix.setUsage(T.DynamicDrawUsage);
  reflection.add(carMask);
  const unit=new T.Object3D(),mirrorFrustum=new T.Frustum(),bounds=new T.Matrix4(),sphere=new T.Sphere(new T.Vector3(),8);
  function nearby(point,camera){
    sphere.center.copy(point);
    return point.distanceToSquared(camera.position)<225*225 && mirrorFrustum.intersectsSphere(sphere);
  }
  let captures=0;
  const nightClear=new T.Color(0x090e16), dayClear=new T.Color(0x8dacc8);
  const nightShell=basicOccluder.color.clone(),dayShell=new T.Color(0x747b82);
  const maxW=filmMode?1536:768, scale=filmMode?.62:.45, hz=filmMode?21:9;
  // Set up a camera for explicit shader warmup before the first capture.
  mirror.aspect=16/9;mirror.fov=50;mirror.near=.25;mirror.far=295;
  mirror.position.set(258.5,-4,-746);mirror.lookAt(307.5,.75,-705.54);
  mirror.updateProjectionMatrix();mirror.updateMatrixWorld(true);
  let compiled=false;
  function warmup() {
    if(compiled)return;
    const previousTarget=renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    try {
      renderer.compile(reflection,mirror);
      compiled=true;
    } finally {
      renderer.setRenderTarget(previousTarget);
    }
  }
  if(filmMode)warmup();
  const proxyCenter=new T.Vector3();
  function update(camera,seconds,vehicles,wetness,rain,night,weatherTime) {
    u.wet.value=wetness; u.rain.value=rain; u.time.value=weatherTime;
    mirrorNight.value=night; mirrorRetail.value=Math.sqrt(Math.max(0,night));
    const h=.59,above=camera.position.y-h;
    u.amount.value=wetness*T.MathUtils.smoothstep(above,.03,.35)*(1.-T.MathUtils.smoothstep(above,28,76));
    if(u.amount.value<.004){hadImage=false;return;}
    warmup();
    const p0=camera.projectionMatrix.elements[0],p5=camera.projectionMatrix.elements[5];
    const tick=Math.floor(seconds*hz+.00002);
    const turn=2*Math.acos(Math.min(1,Math.abs(lastQ.dot(camera.quaternion))));
    const eyeStride=filmMode
      ? Math.min(2.0,.54+.027*Math.max(0,above))
      : Math.min(2.6,.72+.038*Math.max(0,above));
    const shift=lastEye.distanceToSquared(camera.position)>eyeStride*eyeStride;
    const freshPose=turn>(filmMode?.074:.12) || shift || Math.abs(p0-lastP0)+Math.abs(p5-lastP5)>.011;
    // Reprojecting in world coordinates keeps a static road glint anchored during small camera motions.
    // Capturing into a wider frustum gives it a border for a few degrees of rotation between updates.
    if(hadImage && !freshPose && tick===lastTick && Math.abs(lastTime-seconds)<.19)return;
    hadImage=true;lastTime=seconds;lastTick=tick;lastP0=p0;lastP5=p5;
    lastEye.copy(camera.position);lastQ.copy(camera.quaternion);
    renderer.getDrawingBufferSize(drawing);
    const ww=Math.max(192,Math.min(maxW,Math.round(drawing.x*scale))),hh=Math.max(112,Math.round(ww*drawing.y/drawing.x));
    // Quantize the dimensions. Translating the camera should not reallocate a render target every frame.
    const tw=Math.ceil(ww/32)*32,th=Math.ceil(hh/16)*16;
    if(target.width!==tw||target.height!==th){target.setSize(tw,th);u.pixel.value.set(1/tw,1/th);}
    camera.getWorldDirection(lightDirection);
    // Frame the illuminated skyline as well as the horizon. World-space reprojection
    // uses this same camera matrix, so the optical reflection stays registered.
    lightDirection.y=Math.max(.09,-lightDirection.y);
    lightDirection.normalize();
    up.set(0,1,0).transformDirection(camera.matrixWorld);up.y*=-1;
    mirror.position.copy(camera.position);mirror.position.y=2*h-camera.position.y;
    mirror.up.copy(up);mirror.lookAt(point.copy(mirror.position).add(lightDirection));
    mirror.aspect=camera.aspect;mirror.fov=camera.fov;mirror.near=camera.near;mirror.far=Math.min(295,camera.far);
    mirror.zoom=camera.zoom*.78;mirror.updateProjectionMatrix();mirror.updateMatrixWorld(true);
    u.matrix.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    bounds.copy(u.matrix.value);mirrorFrustum.setFromProjectionMatrix(bounds);
    for(const [ob,p,syncMatrix] of pairs){
      p.visible=ob.visible;
      for(let parent=ob.parent;p.visible && parent && parent!==scene;parent=parent.parent){
        p.visible=parent.visible;
      }
      if(!p.visible)continue;
      const localBounds=ob.isInstancedMesh?ob.boundingSphere:ob.geometry.boundingSphere;
      if(localBounds){
        proxyCenter.copy(localBounds.center).applyMatrix4(ob.matrixWorld);
        const dx=proxyCenter.x-camera.position.x, dz=proxyCenter.z-camera.position.z;
        p.visible=dx*dx+dz*dz<=265*265;
        if(!p.visible)continue;
      }
      if(syncMatrix){p.matrix.copy(ob.matrixWorld);p.matrixWorldNeedsUpdate=true;}
      if(ob.isInstancedMesh)p.count=ob.count;
    }
    for(const [ob,p] of movingLenses){
      p.matrix.copy(ob.matrixWorld);p.matrixWorldNeedsUpdate=true;p.visible=ob.visible;let selected=0;
      for(let i=0;i<ob.count;i++){
        ob.getMatrixAt(i,transform);anchor.setFromMatrixPosition(transform).applyMatrix4(ob.matrixWorld);
        if(nearby(anchor,camera))p.setMatrixAt(selected++,transform);
      }
      p.count=selected;if(selected)p.instanceMatrix.needsUpdate=true;
    }
    // The body is a dark occluder at mirror resolution. Keep its real pose without resubmitting its wheels, seats and trim.
    if(carMask.instanceMatrix.count<vehicles.length){
      carMask.instanceMatrix=new T.InstancedBufferAttribute(new Float32Array(vehicles.length*16),16).setUsage(T.DynamicDrawUsage);
    }
    let count=0;
    for(const vehicle of vehicles){
      if(!vehicle)continue;
      const [x,z,yaw,elevation,,,length]=vehicle;if(!Number.isFinite(x+z+yaw+elevation+length))continue;
      unit.position.set(x,elevation+(length>7?.97:.62),z);
      if(!nearby(unit.position,camera))continue;
      unit.rotation.y=yaw;unit.scale.set(length>7?2.33:1.7,length>7?1.70:.83,Math.max(1,length-.44));
      unit.updateMatrix();carMask.setMatrixAt(count++,unit.matrix);
    }
    carMask.count=count;if(count)carMask.instanceMatrix.needsUpdate=true;
    for(const m of sourceMaterials){
      const px=cache.get(m);
      if(px.userData.mirrorEmissiveUniform) px.userData.mirrorEmissiveUniform.value.set(m.emissive.r*m.emissiveIntensity,m.emissive.g*m.emissiveIntensity,m.emissive.b*m.emissiveIntensity);
      else px.emissiveIntensity=m.emissiveIntensity;
    }
    const oldTarget=renderer.getRenderTarget(),oldAlpha=renderer.getClearAlpha();renderer.getClearColor(originalColor);
    const oldShadow=renderer.shadowMap.enabled;renderer.shadowMap.enabled=false;
    basicOccluder.color.copy(dayShell).lerp(nightShell,Math.min(1,night));
    renderer.setRenderTarget(target);renderer.setClearColor(tempColor.copy(dayClear).lerp(nightClear,Math.min(1,night)),1);renderer.clear(true,true,false);
    captures++;
    renderer.render(reflection,mirror);renderer.setRenderTarget(oldTarget);renderer.setClearColor(originalColor,oldAlpha);renderer.shadowMap.enabled=oldShadow;
  }
  return {update,warmup,get captures(){return captures;},get mix(){return u.amount.value;}};
}
