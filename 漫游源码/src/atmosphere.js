import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { createHDRBloom } from './emission.js';
import { addFarCity } from './far-city.js';
import { addCityFringe } from './city-fringe.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { OutputShader } from 'three/addons/shaders/OutputShader.js';
import { times, skies } from './environment.js';

// Linear scene radiance. The far-ground shader and dome share the same continuous atmosphere.
const airScattering = `
uniform vec3 westSun;
${skies.map(key => 'uniform vec3 air_'+key+';').join('\n')}
vec3 airLight(vec3 d){
 float y=d.y;
 float azimuth=dot(normalize(d.xz+vec2(.00001)),normalize(westSun.xz));
 float west=pow(max(0.,azimuth),2.45);
 float ribbon=exp(-abs(y-.012)*10.);
 vec3 horizon=mix(air_east,air_west,west);
 horizon+=air_scatter*pow(max(0.,.46+.54*azimuth),2.);
 vec3 twilight=mix(air_upper,air_upperWest,west);
 vec3 air=mix(twilight,horizon,exp(-max(y,0.)*6.1));
 air=mix(air,air_zenith,smoothstep(.20,.96,y));
 air+=ribbon*west*air_ribbon;
 // The lower hemisphere approaches exactly the same value from underneath.
 return mix(air,air_below,smoothstep(.0,.28,-y));
}`;
const skyFunctions = airScattering + `
float skyHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float skyNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(skyHash(i),skyHash(i+vec2(1,0)),f.x),mix(skyHash(i+vec2(0,1)),skyHash(i+1.),f.x),f.y);}
float cloudField(vec2 p){return skyNoise(p)*.49+skyNoise(p*2.13+11.)*.29+skyNoise(p*4.56-8.)*.145+skyNoise(p*9.76)*.075;}
vec3 radiance(vec3 d){
 vec3 air=airLight(d);
 float y=max(d.y,0.);
 vec2 p=d.xz/(.23+y)*vec2(5.4,12.)+vec2(13.,5.);
 float mass=cloudField(p),west=max(dot(normalize(d.xz+vec2(.0001)),normalize(westSun.xz)),0.);
 float extent=smoothstep(.004,.145,y)*(1.-smoothstep(.55,1.,y));
 float strand=smoothstep(.43,.74,mass);
 air=mix(air,air*vec3(.54,.55,.74)+air_cloud,strand*extent*.78);
 float edge=smoothstep(.018,.15,mass-cloudField(p+vec2(.082,-.16)));
 air+=air_edge*extent*edge*pow(west,1.7)*exp(-2.*y);
 // Thin cloud diffuses the low key light; neither term reaches the seam at y=0.
 float lobe=max(0.,dot(d,normalize(westSun)));
 air+=air_corona*pow(lobe,44.)*smoothstep(.0,.1,y);
 air+=air_disc*smoothstep(.99983,.99997,lobe)*(1.-strand*.68);
 return air;
}`;
function skySphere(uniforms) {
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader:
      'varying vec3 direction;void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}',
    fragmentShader:
      'varying vec3 direction;' +
      skyFunctions +
      'void main(){vec3 d=normalize(direction);vec3 c=radiance(d);float haze=smoothstep(250.,750.,cameraPosition.y)*(1.-smoothstep(.02,.30,abs(d.y)));c=mix(c,air_haze,.28*haze);float noise=skyHash(gl_FragCoord.xy)-.5;gl_FragColor=vec4(c+noise*.00036,1.);}',
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(9200, 48, 28), material);
  // Shade clouds only where opaque city geometry left the far depth untouched.
  s.renderOrder = 5000;
  s.frustumCulled = false;
  return s;
}
export function setupAtmosphere(renderer, scene) {
  const uniforms = { westSun: { value: new THREE.Vector3() } };
  for (const key of skies) uniforms['air_'+key] = { value: new THREE.Vector3() };
  const sky = skySphere(uniforms), bakeScene = new THREE.Scene();
  const horizon = Math.hypot(1050,368), scratch = new THREE.Vector3();
  function setSky(a,b,f) {
    for (const key of skies) uniforms['air_'+key].value.fromArray(a[key]).lerp(scratch.fromArray(b[key]),f);
    const altitude = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(a.elevation,b.elevation,f));
    uniforms.westSun.value.set(-1050,horizon*Math.tan(altitude),-368).normalize();
  }
  bakeScene.add(sky);
  const generator = new THREE.PMREMGenerator(renderer);
  const maps = times.map(time => {
    setSky(time,time,0);
    return generator.fromScene(bakeScene,.026,.1,12000,{size:256}).texture;
  });
  generator.dispose();
  scene.add(sky);
  setSky(times[2],times[2],0);
  scene.environment = maps[2];
  scene.environmentIntensity = times[2].environment;
  // Keep Three's environment identity stable. Changing it makes the renderer revisit every
  // material program even when both PMREMs have the same format and mip count.
  const night = {value:1}, emissiveRetail = {value:1}, emissiveFull = {value:1}, fraction = {value:0};
  const base = {value:maps[2]}, next = {value:maps[2]}, localBase = {value:maps[2]}, localNext = {value:maps[2]}, guomaoBase = {value:maps[2]}, guomaoNext = {value:maps[2]};
  let entrance, guomao;
  const ibl = `
    #ifdef ENVMAP_TYPE_PMREM
      uniform samplerCube districtBaseEnv,nextDistrictEnv;
      uniform float districtEnvMix;
      vec4 districtIBL(vec3 ray,float lod){
        vec4 a=textureLod(districtBaseEnv,ray,lod);
        if(districtEnvMix>0.) return mix(a,textureLod(nextDistrictEnv,ray,lod),districtEnvMix);
        return a;
      }
    #endif
  `+THREE.ShaderChunk.envmap_physical_pars_fragment.replaceAll('textureLod( envMap,','districtIBL(');
  scene.fog = new THREE.FogExp2(0x364665, 0.00034);
  addFarCity(THREE, scene);
  addCityFringe(THREE, scene);
  return {
    night, direction: uniforms.westSun.value,
    setEntrance(probes) {
      entrance = probes?.entrance ?? probes;
      guomao = probes?.guomao ?? null;
      if (entrance) localBase.value = entrance.texture;
      if (guomao) guomaoBase.value = guomao.texture;
    },
    bind(material) {
      if (material?.onBeforeCompile && material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) {
        material.userData.hasCustomCompile = true;
      }
      addHeightFog(material,uniforms);
      if (!material.isMeshStandardMaterial) return;
      const previous=material.onBeforeCompile, key=material.customProgramCacheKey();
      const alwaysLit = material.userData.landmarkEmitter === 'media' || material.userData.daylightSignal;
      const gainUniform = alwaysLit ? emissiveFull : material.userData.retailLight ? emissiveRetail : night;
      material.onBeforeCompile=function(shader,r) {
        previous.call(this,shader,r);
        shader.uniforms.uCityNight=night;
        shader.uniforms.uEmissiveGain=gainUniform;
        shader.uniforms.districtEnvMix=fraction;
        shader.uniforms.districtBaseEnv = this.userData.guomaoProbe ? guomaoBase : this.userData.entranceProbe ? localBase : base;
        shader.uniforms.nextDistrictEnv = this.userData.guomaoProbe ? guomaoNext : this.userData.entranceProbe ? localNext : next;
        shader.fragmentShader='uniform float uCityNight, uEmissiveGain;\n'+shader.fragmentShader
          .replace('#include <envmap_physical_pars_fragment>',ibl)
          .replace('#include <lights_physical_fragment>', 'totalEmissiveRadiance*=uEmissiveGain;\n#include <lights_physical_fragment>');
      };
      material.customProgramCacheKey = () => key + '|district-v3';
    },
    setTime(position) {
      const i=Math.floor(position), j=Math.min(i+1,3), f=position-i;
      const a=times[i], b=times[j];
      setSky(a,b,f);
      night.value=THREE.MathUtils.lerp(a.night,b.night,f);
      emissiveRetail.value=Math.sqrt(Math.max(0,night.value));
      scene.environmentIntensity=THREE.MathUtils.lerp(a.environment,b.environment,f);
      base.value=maps[i]; next.value=maps[j]; fraction.value=f;
      if (entrance) {
        localBase.value=i===2 ? entrance.texture : maps[i];
        localNext.value=j===2 ? entrance.texture : maps[j];
      }
      if (guomao) {
        guomaoBase.value = i >= 1 ? guomao.texture : maps[i];
        guomaoNext.value = j >= 1 ? guomao.texture : maps[j];
      }
    },
    update(camera) {
      sky.position.copy(camera.position);
    },
  };
}
// Integrate exp(-height/H) along the view ray on top of Three's exponential distance fog.
function addHeightFog(material,uniforms) {
  if (
    !material?.fog ||
    material.isShaderMaterial ||
    material.userData.heightFog
  )
    return;
  material.userData.heightFog = true;
  const previous = material.onBeforeCompile,
    previousKey = material.customProgramCacheKey.bind(material);
  const signature = previousKey();
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    Object.assign(shader.uniforms,uniforms);
    // mvPosition already includes the instance transform. A zero-w row vector undoes view rotation only.
    shader.vertexShader = 'varying vec3 twinAirRay;\n'+shader.vertexShader.replace(
      '#include <fog_vertex>', '#include <fog_vertex>\n twinAirRay=(vec4(mvPosition.xyz,0.)*viewMatrix).xyz;'
    );
    shader.fragmentShader = 'varying vec3 twinAirRay;\n'+airScattering+'\n'+shader.fragmentShader.replace(
      '#include <fog_fragment>', `
      #ifdef USE_FOG
        float metres=max(.01,length(twinAirRay));
        vec3 ray=twinAirRay/metres;
        float h0=max(cameraPosition.y,0.)/330., h1=max(cameraPosition.y+twinAirRay.y,0.)/330.;
        float dh=h1-h0;
        float column=abs(dh)<.001?exp(-.5*(h0+h1)):(exp(-h0)-exp(-h1))/dh;
        float tau=fogDensity*max(metres-65.,0.)*(.47+.53*column);
        float airOpacity=1.-exp(-tau*tau);
        float farFeather=smoothstep(4400.,7500.,metres);
        float highHaze=smoothstep(250.,750.,cameraPosition.y)*(1.-smoothstep(.02,.30,abs(ray.y)));
        vec3 haze=mix(airLight(ray),air_haze,.28*highHaze);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,haze,max(airOpacity,farFeather));
      #endif`);
  };
  material.customProgramCacheKey = () => signature + '|twin-directional-air-v2';
  material.needsUpdate = true;
}
class HalfGTAO extends GTAOPass {
  setSize(w, h) {
    super.setSize(
      Math.max(1, Math.round(w * 0.5)),
      Math.max(1, Math.round(h * 0.5)),
    );
  }
  render(renderer, write, read) {
    // The composer's read and write buffers may alternate. Use this frame's resolved depth.
    for (const m of [
      this.gtaoMaterial,
      this.pdMaterial,
      this.depthRenderMaterial,
    ])
      m.uniforms.tDepth.value = read.depthTexture;
    super.render(renderer, write, read);
  }
}
class FinalOutputPass extends OutputPass {
  constructor() {
    super();
    const frag = OutputShader.fragmentShader;
    const end = frag.lastIndexOf('}');
    this.material.name = 'FinalOutputShader';
    this.material.fragmentShader = frag.slice(0, end) + `
      vec3 c=gl_FragColor.rgb;
      float l=dot(c,vec3(.2126,.7152,.0722));
      float graded=clamp(l+(l-.46)*.105*sin(3.1415926*clamp(l,0.,1.)),0.,1.);
      c*=graded/max(l,.00001);
      c+=vec3(.0015,.0026,.0055)*(1.-smoothstep(.015,.19,l));
      vec2 xy=2.*vUv-1.;
      float corner=smoothstep(.14,1.96,dot(xy,xy));
      float dither=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      gl_FragColor=vec4(c*(1.-.115*corner)+(dither-.5)/255.,1.);
    }`;
    this.material.needsUpdate = true;
  }
}
export function buildPipeline(renderer, scene, camera) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  const depth = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    samples: Math.min(2, renderer.capabilities.maxSamples),
    depthTexture: depth,
  });
  const composer = new EffectComposer(renderer, target);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.addPass(new RenderPass(scene, camera));
  const ao = new HalfGTAO(
    scene,
    camera,
    512,
    512,
    { depthTexture: depth },
    { radius: 1.35, thickness: 0.5, samples: 8, distanceExponent: 1.0 },
    {
      lumaPhi: 7,
      depthPhi: 1.65,
      normalPhi: 4,
      radius: 3,
      rings: 2,
      samples: 8,
    },
  );
  ao.blendIntensity = 0.29;
  composer.addPass(ao);
  // UnrealBloomPass already downsamples its threshold target to 1/2 resolution internally.
  const bloom = createHDRBloom();
  composer.addPass(bloom);
  composer.addPass(new FinalOutputPass());
  return { composer, ao, bloom };
}
