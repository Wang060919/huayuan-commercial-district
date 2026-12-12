import { bindWetSurface } from './wet-reflections.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The oblique facade's endpoints come from the mapped footprint. The native bank meshes
// and this local lighting rig share the same metre coordinates (Three Z points south).
const B=[286.694,-698.988],C=[317.590,-724.891],dx=C[0]-B[0],dz=C[1]-B[1];
const span=Math.hypot(dx,dz),along=[dx/span,dz/span],outward=[along[1],-along[0]];
const start=4.00, spacing=(span-2*start)/6, columnDepth=-1.66;
const lampDepth=-.355, lampHeight=11.65;
function station(s,n,h) {
  return [B[0]+s*along[0]+n*outward[0],h,B[1]+s*along[1]+n*outward[1]];
}

// The bank sits in a blue-hour exposure. Its sheltered surfaces see mostly cool sky,
// while the footprint of the active seven washers is evaluated separately in real metres.
const bankSkyPalette = {
  dome: [0.0875, 0.161, 0.3675],
  glass: [0.04, 0.12, 0.235],
  metal: [0.048, 0.132, 0.28],
  recess: [0.04, 0.063, 0.13],
  stone: [0.038, 0.072, 0.165],
};
function nightStone(T, material, finish = 'stone') {
  const previous = material.onBeforeCompile, key = material.customProgramCacheKey();
  const dome = finish === 'dome', glass = finish === 'glass', metal = finish === 'metal', recess = finish === 'recess';
  const skyVec = new T.Vector3(...(bankSkyPalette[finish] || bankSkyPalette.stone));
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.uniforms.uBankSky = { value: skyVec };
    shader.fragmentShader = 'uniform vec3 uBankSky;\n' + shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      {
        vec3 bankN=normalize(inverseTransformDirection(normal,viewMatrix));
        float bankSky=.37+.63*max(0.,dot(bankN,normalize(vec3(.25,.47,-.85))));
        bankSky+=.11*max(0.,bankN.y);
        float westWing=smoothstep(.58,.96,-bankN.x);
        bankSky*=1.-.34*westWing;
        reflectedLight.directDiffuse*=mix(vec3(1.),vec3(.060,.23,.59),min(uCityNight,1.));
        reflectedLight.directSpecular*=mix(vec3(1.),vec3(.11,.24,.52),min(uCityNight,1.));
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*uBankSky*bankSky*min(uCityNight,1.);
      }`);
  };
  material.customProgramCacheKey = () => key + '|bank-night-adaptation-v4';
  if (!glass && !metal) material.userData.mirrorDiffuseSource = true;
  material.needsUpdate = true;
}

function addOfficeGlazing(material, lit) {
  material.color.set(lit ? 0x536065 : 0x344759);
  material.emissive.setRGB(1, 1, 1); material.emissiveIntensity = 1;
  material.roughness = lit ? .36 : .28; material.metalness = .19;
  material.userData.mirrorEmitter = true;
  const previous = material.onBeforeCompile, key = material.customProgramCacheKey();
  const litVal = { value: lit ? 1 : 0 };
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.uniforms.uBankLit = litVal;
    shader.vertexShader = 'varying vec3 bankOfficeWorld;\n' + shader.vertexShader
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n bankOfficeWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader = 'varying vec3 bankOfficeWorld;uniform float uBankLit;\n' + shader.fragmentShader
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        vec3 N=normalize(inverseTransformDirection(normal,viewMatrix));
        vec2 axis=normalize(vec2(-N.z,N.x)+vec2(.00001));
        vec3 viewDir=normalize(cameraPosition-bankOfficeWorld);
        float s=dot(bankOfficeWorld.xz-vec2(286.694,-698.988),axis);
        float h=fract((bankOfficeWorld.y-11.39)/(22./6.));
        float row=floor((bankOfficeWorld.y-11.39)/(22./6.));
        float back=fract(s/3.17+.17*row+.18*dot(viewDir.xz,axis));
        float jamb=smoothstep(.035,.075,back)*(1.-smoothstep(.87,.96,back));
        float reveal=.53+.47*jamb;
        float bounce=exp(-4.6*abs(h-.73))+.60*exp(-5.4*abs(h-.25));
        float room=.40+.60*abs(sin(floor(s/3.17)*13.27+row*7.95));
        float softbox=smoothstep(.65,.69,h)*(1.-smoothstep(.76,.79,h))*jamb;
        vec3 darkRoom=vec3(.017,.032,.053)*(.58+.42*bounce)*reveal+vec3(.013,.021,.032)*softbox;
        vec3 litRoom=vec3(.172,.125,.066)*(.20+.83*bounce)*reveal*room+vec3(.20,.154,.092)*softbox;
        totalEmissiveRadiance=mix(darkRoom,litRoom,uBankLit);
      }`);
  };
  material.customProgramCacheKey = () => key + '|bank-office-depth-v2';
  material.needsUpdate = true;
}

function addLobbyGlow(material){
  const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.userData.mirrorEmitter=true;
  material.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer);
    shader.vertexShader='varying vec3 bankLobbyWorld;\n'+shader.vertexShader
      .replace('#include <worldpos_vertex>','#include <worldpos_vertex>\n bankLobbyWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader='varying vec3 bankLobbyWorld;\n'+shader.fragmentShader
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      {
        vec2 pos=bankLobbyWorld.xz-vec2(286.694,-698.988);
        float u=dot(pos,vec2(.76633,-.64244)),v=dot(pos,vec2(-.64244,-.76633));
        float behind=smoothstep(2.65,3.35,-v)*(1.-smoothstep(4.50,5.,-v))*step(0.,u)*step(u,40.34);
        float across=abs(mod(u,13.439)-6.7195);
        float soffit=exp(-abs(bankLobbyWorld.y-3.98)*1.23);
        float sconce=exp(-pow(abs(across-2.25)/.42,2.)-pow(abs(bankLobbyWorld.y-2.82)/.95,2.));
        totalEmissiveRadiance+=vec3(.63,.41,.18)*behind*(.09+.31*soffit+.69*sconce);
      }`);
  };
  material.customProgramCacheKey=()=>key+'|bank-lobby-light';
  material.needsUpdate=true;
}

function addWallWash(T,material) {
  const before=material.onBeforeCompile,key=material.customProgramCacheKey();
  const bankOrigin=new T.Vector2(...B),uAxis=new T.Vector2(...along),vAxis=new T.Vector2(...outward);
  // The native stone carries its own albedo and small-scale relief. In the Web view
  // the seven grazing beams supply facade illumination rather than doubling a baked wash.
  material.emissiveIntensity=0;
  material.userData.mirrorDiffuseSource=true;
  material.onBeforeCompile=function(shader,renderer){
    before.call(this,shader,renderer);
    shader.uniforms.bankOrigin={value:bankOrigin};shader.uniforms.bankAxis={value:uAxis};shader.uniforms.bankOut={value:vAxis};
    shader.vertexShader='varying vec3 vBankWorld;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
      vec4 bankLocal=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      bankLocal=instanceMatrix*bankLocal;
      #endif
      vBankWorld=(modelMatrix*bankLocal).xyz;`);
    shader.fragmentShader='varying vec3 vBankWorld;uniform vec2 bankOrigin,bankAxis,bankOut;\n'+shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      {
        vec2 pos=vBankWorld.xz-bankOrigin;
        float station=dot(pos,bankAxis),depth=dot(pos,bankOut),height=vBankWorld.y;
        vec3 worldN=normalize(inverseTransformDirection(normal,viewMatrix));
        float axisIndex=clamp(floor((station-${start.toFixed(2)})/${spacing.toFixed(7)}+.5),0.,6.);
        float sLamp=${start.toFixed(2)}+axisIndex*${spacing.toFixed(7)};
        float h=height-${lampHeight};
        vec2 footprint=bankOrigin+sLamp*bankAxis+${lampDepth}*bankOut;
        vec2 towardLamp=footprint-vBankWorld.xz;
        float incidence=max(0.,dot(worldN.xz,towardLamp/max(.024,length(towardLamp))));
        float focus=clamp(h/20.8,0.,1.);
        float radius=.48+.032*max(0.,h);
        float eta=(depth-mix(${lampDepth},${columnDepth},focus))/(.62+radius*.65);
        float width=(station-sLamp)/radius;
        float inner=exp(-1.50*width*width-eta*eta);
        float spill=exp(-.33*width*width-.47*eta*eta);
        float vertical=smoothstep(-.39,.23,h)*(1.-smoothstep(20.8,23.6,h));
        float front=smoothstep(-.94,.1,dot(worldN.xz,bankOut));
        float shaft=smoothstep(-2.75,-1.45,depth);
        float atten=1./(1.+.085*h+.004*h*h);
        float energy=vertical*atten*shaft*(inner*(.24+2.65*incidence)+.10*spill)*front;
        float recess=smoothstep(-5.2,-3.9,depth)*(1.-smoothstep(-2.9,-1.9,depth));
        float columnShadow=smoothstep(.36,1.24,abs(station-sLamp));
        energy+=recess*vertical*(.07+.10*exp(-.10*max(h,0.)))*columnShadow*front;
        vec3 flux=vec3(1.,.445,.079)*energy*1.67;
        float overhang=exp(-abs(height-11.08)*3.8)*.93+exp(-abs(height-33.23)*3.6)*1.22;
        float acrossFront=smoothstep(-.48,.20,station)*(1.-smoothstep(${(span-.20).toFixed(4)},${(span+.48).toFixed(4)},station));
        float nearFace=smoothstep(-4.5,-1.75,depth);
        float signPool=exp(-abs(height-8.62)*2.66)*exp(-pow(abs(station-${(span/2).toFixed(5)})/9.3,4.));
        flux+=vec3(1.,.44,.082)*(overhang*(.36+.64*nearFace*acrossFront)+.97*signPool*nearFace)*(.26+.74*front);
        // A narrow reflected pool under each shielded rose-gold cornice makes the actual
        // setbacks readable at the opposite kerb as well as from a balcony or the roof.
        float terrace=exp(-abs(height-41.88)*3.9)*.32+exp(-abs(height-45.58)*3.8)*.87
                     +exp(-abs(height-49.13)*4.0)*.83+exp(-abs(height-54.78)*4.8)*.37;
        flux+=vec3(.35,.071,.041)*smoothstep(41.5,43.,height)*(1.-smoothstep(52.,55.,height));
        flux+=vec3(1.,.245,.169)*terrace*(.34+.66*max(0.,dot(worldN,vec3(-.52,-.15,-.75))));
        // Compact integrated warm-white facade washers below the row of high arched windows.
        float topZone=smoothstep(33.36,34.00,height)*(1.-smoothstep(40.84,41.72,height));
        float topDistance=max(height-33.94,0.);
        float upperBayWidth=${(span/9).toFixed(6)};
        float frontRange=step(-1.,station)*step(station,${(span+1).toFixed(5)})*smoothstep(-3.8,-1.2,depth);
        float bayCoordinate=mix(dot(vBankWorld.xz,normalize(worldN.zx*vec2(-1.,1.)+vec2(.00001))),station,frontRange);
        float nearPier=abs(fract(bayCoordinate/upperBayWidth+.5)-.5)*upperBayWidth;
        float cone=exp(-nearPier*nearPier/(.17+.095*topDistance));
        float topEnergy=topZone*(1.28*exp(-topDistance*.77)*(.13+.87*cone)+.065*cone);
        flux+=vec3(1.,.69,.35)*topEnergy*(.28+.72*max(0.,worldN.y*.40+front*.60));
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*flux*uCityNight;
      }`);
  };
  material.customProgramCacheKey=()=>key+'|bank-grazing-2750-v2';
  material.needsUpdate=true;
}

function addArchGlazing(material) {
  const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
  const hasImage=Boolean(material.emissiveMap || material.map);
  if(!material.emissiveMap && material.map)material.emissiveMap=material.map;
  material.color.set(0x354959);
  material.emissive.setRGB(.94,.73,.39);
  material.emissiveIntensity=hasImage?.68:.38;
  material.roughness=Math.max(.24,Math.min(.38,material.roughness));
  material.userData.mirrorEmitter=true;
  material.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer);
    shader.vertexShader='varying float bankArchHeight;\n'+shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\n bankArchHeight=(modelMatrix*vec4(transformed,1.)).y;');
    shader.fragmentShader='varying float bankArchHeight;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      float sillWash=exp(-.81*max(0.,bankArchHeight-34.12));
      float archRim=smoothstep(39.48,40.04,bankArchHeight)*(1.-smoothstep(40.40,41.24,bankArchHeight));
      totalEmissiveRadiance*=.025+.76*sillWash+.065*archRim;
      totalEmissiveRadiance+=vec3(.008,.017,.032);`);
  };
  material.customProgramCacheKey=()=>key+'|bank-arch-3500-v2';
  material.needsUpdate=true;
}

function makeFixtures(T,scene) {
  const bronze=new T.MeshStandardMaterial({color:0x494542,roughness:.48,metalness:.56});
  bronze.userData.mirrorOccluder=true;
  const aperture=new T.MeshStandardMaterial({color:0xd9c7aa,roughness:.33,metalness:.13,emissive:0xffb373,emissiveIntensity:1.45});
  aperture.userData.mirrorEmitter=true;
  const profile=[[.001,-.065],[.110,-.065],[.137,-.014],[.137,.026],[.099,.026],[.094,-.001],[.001,-.001]];
  const casting=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),16);
  const bracket=new T.BoxGeometry(.155,.083,.40).translate(0,-.043,.173);
  const shell=mergeGeometries([casting,bracket],false);
  casting.dispose();bracket.dispose();
  const body=new T.InstancedMesh(shell,bronze,7);
  const lens=new T.InstancedMesh(new T.SphereGeometry(.088,16,6,0,2*Math.PI,0,Math.PI*.5),aperture,7);
  body.name='交行钟楼 · 柱脚贴座式遮光投灯';lens.name='交行钟楼 · 柱脚防眩透镜';
  const dummy=new T.Object3D(),target=new T.Vector3(),horizontal=new T.Vector3(along[0],0,along[1]),rear=new T.Vector3(),basis=new T.Matrix4();
  for(let i=0;i<7;i++){
    const s=start+spacing*i;
    dummy.position.fromArray(station(s,lampDepth,lampHeight));
    target.fromArray(station(s,columnDepth+.10,lampHeight+8.4));
    target.sub(dummy.position).normalize();
    rear.crossVectors(horizontal,target).normalize();
    dummy.quaternion.setFromRotationMatrix(basis.makeBasis(horizontal,target,rear));
    dummy.scale.set(1,1,1);dummy.updateMatrix();body.setMatrixAt(i,dummy.matrix);
    dummy.scale.set(1,.30,1);dummy.updateMatrix();lens.setMatrixAt(i,dummy.matrix);
  }
  body.userData.detailTier = 'micro';
  lens.userData.detailTier = 'micro';
  body.computeBoundingSphere();lens.computeBoundingSphere();scene.add(body,lens);
  return lens;
}

export function addBankLighting(T, asset, scene, { deferDetail = false } = {}) {
  if(scene.userData.bankFacadeLighting)return;
  const source=asset.scene||asset,materials=new Set(), forecourtMaterials=new Map();
  source.traverse(ob=>{
    if(!ob.isMesh)return;
    // Isolate the plaza receiver from vertical masonry using the same stone.
    const forecourt=/交行前庭/;
    if(forecourt.test(ob.userData.name || ob.name) || forecourt.test(ob.parent?.userData.name || ob.parent?.name)){
      const receiver=m=>{
        if(!forecourtMaterials.has(m)){
          const wet=m.clone();
          wet.onBeforeCompile=m.onBeforeCompile;
          wet.customProgramCacheKey=m.customProgramCacheKey;
          wet.userData.pavementReceiver = true;
          wet.userData.pavementForecourt = true;
          wet.userData.pavementRoad = false;
          if (!deferDetail) {
            bindWetSurface(T, scene, wet, false, true);
            wet.userData.wetUpgraded = true;
          }
          forecourtMaterials.set(m,wet);
        }
        return forecourtMaterials.get(m);
      };
      ob.material=Array.isArray(ob.material)?ob.material.map(receiver):receiver(ob.material);
    }
    for(const m of [ob.material].flat()){
      if(!m?.isMeshStandardMaterial || !m.name.startsWith('交行钟楼') || materials.has(m))continue;
      materials.add(m);
      const id=m.name;
      if(/冰蓝钟盘|钟面底|透光钟面/.test(id)){
        m.color.set(0x5caee6);
        m.emissive.setRGB(.36,.45,.55);
        m.emissiveIntensity=1.15;m.roughness=.40;m.metalness=.08;m.userData.mirrorEmitter=true;
      }else if(/深色钟针|钟针黑|针芯/.test(id)){
        m.color.set(0x212629);m.emissive.set(0);m.emissiveIntensity=0;m.roughness=.38;m.metalness=.48;m.userData.mirrorOccluder=true;
      }else if(/缎金刻度|金色刻度|钟针金|金属针缘|指针镶边/.test(id)){
        m.color.set(0xe7c799);m.emissive.set(0xf6c88a);m.emissiveIntensity=.63;m.roughness=.39;m.metalness=.46;m.userData.mirrorEmitter=true;
      }else if(/珊瑚金檐槽|粉金|楼冠线光|暖金檐槽/.test(id)){
        m.emissive.setRGB(1.,.315,.235);m.emissiveIntensity=1.58;m.roughness=.48;m.metalness=.23;m.userData.mirrorEmitter=true;
      }else if(/柱脚琥珀光|中高区暖白灯带/.test(id)){
        const upper=id.includes('暖白');
        m.emissive.setRGB(1.,upper?.65:.44,upper?.365:.145);
        m.emissiveIntensity=upper?1.18:1.78;m.roughness=.47;m.userData.mirrorEmitter=true;
      }else if(/行徽字/.test(id)){
        m.emissive.set(0xe3ae65);m.emissiveIntensity=.57;
        m.roughness=Math.max(.34,m.roughness);m.userData.mirrorEmitter=true;
      }else if(/双联办公窗|办公室暖光窗/.test(id)){
        addOfficeGlazing(m,id.includes('暖光'));nightStone(T,m,'glass');
      }else if(/入口双扇低反烟色玻璃|拱顶扇窗灰蓝玻璃|门厅透光玻璃/.test(id)){
        m.color.set(0x526b7a);m.emissive.setRGB(.010,.020,.033);m.emissiveIntensity=.62;
        m.transparent=true;m.depthWrite=false;m.opacity=id.includes('拱顶')?.52:.29;
        m.roughness=.26;m.metalness=.22;nightStone(T,m,'glass');
      }else if(/入口烟色玻璃|内门烟熏青铜/.test(id)){
        m.color.set(0x454e55);m.emissive.set(0x756346);m.emissiveIntensity=id.includes('青铜')?.23:.34;
        m.roughness=.38;m.metalness=.24;addLobbyGlow(m);nightStone(T,m,'glass');
      }else if(/高区内凹拱窗|高区.*玻璃/.test(id)){
        addArchGlazing(m);nightStone(T,m,'glass');
      }else if(forecourt.test(id)){
        if(!m.userData.pavementReceiver){
          m.userData.pavementReceiver = true;
          m.userData.pavementForecourt = false;
          m.userData.pavementRoad = false;
          if (!deferDetail) {
            bindWetSurface(T,scene,m,false);
            m.userData.wetUpgraded = true;
          }
        }
      }else if(/柱身|柱头|柱础|基座花岗岩|灰白石灰石墙体|浅米灰浮雕石|柱廊凹墙石材|柱间石墙|拱券|券拱|壁柱|高区石材|檐口石线|主墙石材/.test(id)){
        const recess=id.includes('柱廊凹墙');
        const palette=recess?0x938060:id.includes('柱身')?0xceb994:/基座|花岗岩拱券石/.test(id)?0x8693a6:/浅米灰/.test(id)?0xc0c6d1:0xa5afc2;
        m.color.set(palette);addWallWash(T,m);nightStone(T,m,recess || id.includes('柱身')?'recess':'stone');
      }else if(/斜面分缝石|蓝灰勒脚花岗岩|石板灰屋面/.test(id)){
        m.color.set(0x68788c);m.emissiveIntensity=0;nightStone(T,m);
      }else if(/青灰穹顶|穹顶咬缝青铜/.test(id)){
        m.color.set(id.includes('咬缝')?0x9cbbcc:0x859bb7);m.roughness=.43;m.metalness=.26;m.emissiveIntensity=0;nightStone(T,m,'dome');
      }else if(/钟座|钟塔侧|穹顶|拱窗窗框|钟面外框|副钟圈|金属灰窗框|暗色青铜型材/.test(id)){
        m.userData.mirrorOccluder=true;nightStone(T,m,'metal');
      }
    }
  });
  if(materials.size){scene.userData.bankFacadeLighting=true;return makeFixtures(T,scene);}
}
