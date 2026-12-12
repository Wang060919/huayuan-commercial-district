import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { createHDRBloom } from './emission.js';
import { loadContextData, getContextDataSync } from './context-loader.js';
import { createFarCityStepper } from './far-city.js';
import { createCityFringeStepper } from './city-fringe.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { OutputShader } from 'three/addons/shaders/OutputShader.js';
import { times, skies } from './environment.js';
import { rainCoverUniforms } from './wet-reflections.js';
import { bindSnowCaps } from './snow.js';

// Linear scene radiance. The far-ground shader and dome share the same continuous atmosphere.
const airScattering = `
uniform vec3 westSun, uSnowAir, uSnowLight;
uniform float uCitySnow;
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
 air=mix(air,air_below,smoothstep(.0,.28,-y));
 return mix(air,uSnowAir*(1.-.48*smoothstep(0.,.85,y)),uCitySnow*.83);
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
 vec3 overcast=uSnowAir*(.9+.31*(mass-.5)-.49*smoothstep(0.,.85,y));
 air=mix(air,overcast,uCitySnow*smoothstep(0.,.054,y)*(.64+.36*smoothstep(.78,.99,lobe)));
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
  const cover = rainCoverUniforms(THREE,scene);
  const uniforms = {
    westSun: { value: new THREE.Vector3() },
    uCitySnow: cover.snow, uSnowLight: cover.powder,
    uSnowAir: { value: new THREE.Vector3() },
  };
  for (const key of skies) uniforms['air_'+key] = { value: new THREE.Vector3() };
  const sky = skySphere(uniforms), bakeScene = new THREE.Scene();
  const defaultAzimuth = 180 + THREE.MathUtils.radToDeg(Math.atan2(368,1050));
  const scratch = new THREE.Vector3();
  function setSky(a,b,f) {
    for (const key of skies) uniforms['air_'+key].value.fromArray(a[key]).lerp(scratch.fromArray(b[key]),f);
    const altitude = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(a.elevation,b.elevation,f));
    const azimuth = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(a.azimuth ?? defaultAzimuth,b.azimuth ?? defaultAzimuth,f));
    uniforms.westSun.value.set(Math.cos(azimuth),Math.tan(altitude),Math.sin(azimuth)).normalize();
  }
  bakeScene.add(sky.clone());
  let generator = null;
  let contextLost = Boolean(renderer.getContext?.()?.isContextLost?.());
  let contextEpoch = 0;
  let generatorEpoch = -1;
  const canvasEl = renderer.domElement;
  if (canvasEl && typeof canvasEl.addEventListener === 'function') {
    canvasEl.addEventListener('webglcontextlost', () => {
      contextLost = true;
      contextEpoch++;
      generator = null;
    });
    canvasEl.addEventListener('webglcontextrestored', () => {
      contextLost = false;
      contextEpoch++;
      generator = null;
    });
  }
  const maps = Array(times.length).fill(null);
  let skyPosition = 2, probesBaked = false;
  let contextLoadPromise = null, contextInitPromise = null;
  let farStepper = null, farDone = false, farBound = 0;
  let fringeStepper = null, fringeDone = false, fringeBound = 0;
  let contextDone = false;
  function getPMREMGenerator() {
    if (contextLost || renderer.getContext?.()?.isContextLost?.()) return null;
    if (!generator || generatorEpoch !== contextEpoch) {
      generator = new THREE.PMREMGenerator(renderer);
      generatorEpoch = contextEpoch;
    }
    return generator;
  }
  function maybeDisposeGenerator() {
    if (!generator) return;
    if (generatorEpoch !== contextEpoch || contextLost || renderer.getContext?.()?.isContextLost?.()) {
      generator = null;
      return;
    }
    if (probesBaked && maps.every(Boolean)) {
      generator.dispose();
      generator = null;
    }
  }
  function ensureMap(index) {
    if (maps[index]) return;
    const baker = getPMREMGenerator();
    if (!baker) return;
    const time = times[index];
    // Keep cached light probes independent of the weather when first visited.
    const snow = cover.snow.value;
    cover.snow.value = 0;
    setSky(time, time, 0);
    try {
      maps[index] = baker.fromScene(bakeScene, .026, .1, 12000, { size: 256 }).texture;
    } finally {
      cover.snow.value = snow;
      const i = Math.floor(skyPosition);
      setSky(times[i], times[Math.min(i + 1, times.length - 1)], skyPosition - i);
    }
    maybeDisposeGenerator();
  }
  ensureMap(2);
  scene.add(sky);
  scene.environment = maps[2];
  scene.environmentIntensity = times[2].environment;
  // Keep Three's environment identity stable. Changing it makes the renderer revisit every
  // material program even when both PMREMs have the same format and mip count.
  const night = {value:1}, emissiveRetail = {value:1}, emissiveFull = {value:1}, fraction = {value:0};
  const base = {value:maps[2]}, next = {value:maps[2]}, localBase = {value:maps[2]}, localNext = {value:maps[2]}, guomaoBase = {value:maps[2]}, guomaoNext = {value:maps[2]};
  let entrance, guomao;
  function syncProbeUniforms() {
    const i = Math.floor(skyPosition), j = Math.min(i + 1, 3);
    localBase.value = entrance && i === 2 ? entrance.texture : maps[i];
    localNext.value = entrance && j === 2 ? entrance.texture : maps[j];
    guomaoBase.value = guomao && i >= 1 ? guomao.texture : maps[i];
    guomaoNext.value = guomao && j >= 1 ? guomao.texture : maps[j];
  }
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
  const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  function bindContextRoots(roots) {
    if (!roots.length) return;
    for (const root of roots) {
      root.traverse((object) => {
        if (!object.isMesh) return;
        for (const material of [object.material].flat()) {
          if (!material) continue;
          for (const map of [material.map, material.roughnessMap, material.normalMap, material.bumpMap, material.emissiveMap, material.aoMap, material.lightMap]) {
            if (map?.isTexture && !map.isRenderTargetTexture) map.anisotropy = maxAnisotropy;
          }
          api.bind(material);
        }
      });
    }
  }
  const api = {
    night, direction: uniforms.westSun.value,
    getPMREMGenerator,
    preloadContext() {
      return (contextLoadPromise ??= loadContextData());
    },
    stepContext(budget = 1500) {
      if (contextDone) return { done: true, waiting: false, added: [] };
      const data = getContextDataSync();
      if (!data) {
        api.preloadContext();
        return { done: false, waiting: true, added: [] };
      }
      const added = [];
      if (!farDone) {
        farStepper ??= createFarCityStepper(THREE, scene, data);
        farDone = farStepper.step(budget);
        if (farStepper.added.length > farBound) {
          const slice = farStepper.added.slice(farBound);
          farBound = farStepper.added.length;
          bindContextRoots(slice);
          added.push(...slice);
        }
        if (!farDone || budget < Infinity) {
          return { done: false, waiting: false, added };
        }
      }
      if (!fringeDone) {
        fringeStepper ??= createCityFringeStepper(THREE, scene, data);
        fringeDone = fringeStepper.step(budget);
        if (fringeStepper.added.length > fringeBound) {
          const slice = fringeStepper.added.slice(fringeBound);
          fringeBound = fringeStepper.added.length;
          bindContextRoots(slice);
          added.push(...slice);
        }
      }
      if (farDone && fringeDone) {
        contextDone = true;
      }
      return { done: contextDone, waiting: false, added };
    },
    initContextAsync() {
      if (contextDone) return Promise.resolve([]);
      if (contextInitPromise) return contextInitPromise;
      contextInitPromise = (async () => {
        await api.preloadContext();
        const allAdded = [];
        while (!contextDone) {
          const res = api.stepContext(Infinity);
          if (res.added.length) allAdded.push(...res.added);
          if (res.done) break;
        }
        return allAdded;
      })();
      return contextInitPromise;
    },
    initContext(onAsyncAdded) {
      if (contextDone) return [];
      const data = getContextDataSync();
      if (data) {
        const allAdded = [];
        while (!contextDone) {
          const res = api.stepContext(Infinity);
          if (res.added.length) allAdded.push(...res.added);
          if (res.done) break;
        }
        return allAdded;
      }
      api.initContextAsync().then((added) => onAsyncAdded?.(added));
      return [];
    },
    setEntrance(probes, { done = true } = {}) {
      if (probes && ('entrance' in probes || 'guomao' in probes)) {
        if ('entrance' in probes) entrance = probes.entrance ?? null;
        if ('guomao' in probes) guomao = probes.guomao ?? null;
      } else {
        entrance = probes ?? null;
        guomao = null;
      }
      if (done) probesBaked = true;
      syncProbeUniforms();
      if (done) maybeDisposeGenerator();
    },
    bind(material) {
      if (!material || material.userData.districtBound) return;
      material.userData.districtBound = true;
      if (material?.onBeforeCompile && material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) {
        material.userData.hasCustomCompile = true;
      }
      addHeightFog(material,uniforms,cover);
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
    setSnow(amount) {
      cover.snow.value = amount;
      const day = Math.max(0,1-night.value);
      const glow = 1 - Math.min(1, Math.abs(1-night.value)*4);
      uniforms.uSnowAir.value.set(.042+.68*day+.049*glow, .064+.76*day+.061*glow, .115+.79*day+.086*glow);
      cover.powder.value.set(.119+.50*day+.067*glow,.155+.53*day+.078*glow,.229+.54*day+.081*glow);
    },
    setTime(position) {
      const i=Math.floor(position), j=Math.min(i+1,3), f=position-i;
      const a=times[i], b=times[j];
      ensureMap(i);
      ensureMap(j);
      skyPosition = position;
      setSky(a,b,f);
      night.value=THREE.MathUtils.lerp(a.night,b.night,f);
      emissiveRetail.value=Math.sqrt(Math.max(0,night.value));
      scene.environmentIntensity=THREE.MathUtils.lerp(a.environment,b.environment,f);
      base.value=maps[i]; next.value=maps[j]; fraction.value=f;
      syncProbeUniforms();
    },
    warmupMaps(limit = Infinity) {
      for (let i = 0; i < maps.length && limit > 0; i++) {
        if (maps[i]) continue;
        ensureMap(i);
        limit--;
      }
      return maps.every(Boolean);
    },
    update(camera) {
      sky.position.copy(camera.position);
    },
  };
  return api;
}
// Integrate exp(-height/H) along the view ray on top of Three's exponential distance fog.
function addHeightFog(material,uniforms,cover) {
  if (
    !material?.fog ||
    material.isShaderMaterial ||
    material.userData.heightFog
  )
    return;
  material.userData.heightFog = true;
  const cap = material.isMeshStandardMaterial && !material.transparent &&
    !material.userData.pavementReceiver && !material.userData.bloom && !material.userData.noSnow;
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
        float highView=smoothstep(105.,620.,cameraPosition.y);
        tau*=1.-.63*highView*uCitySnow;
        float airOpacity=1.-exp(-tau*tau);
        // Fine suspended snow obscures the far blocks first, including in
        // street-level views that otherwise have a 65 m fog-free radius.
        float snowPath = max(0.,metres-8.) * (.3+.7*column);
        airOpacity=1.-(1.-airOpacity)*exp(-mix(.0023,.00010,highView)*snowPath*uCitySnow);
        float farFeather=smoothstep(4400.,7500.,metres);
        float highHaze=smoothstep(250.,750.,cameraPosition.y)*(1.-smoothstep(.02,.30,abs(ray.y)));
        vec3 haze=mix(airLight(ray),air_haze,.28*highHaze);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,haze,max(airOpacity,farFeather));
      #endif`);
    if (cap) bindSnowCaps(shader,cover);
  };
  material.customProgramCacheKey = () => signature + '|twin-directional-air-v3' + (cap ? '|snow-cap' : '');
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
class LazyHalfGTAO extends Pass {
  constructor(createPass) {
    super();
    this.enabled = false;
    this.needsSwap = false;
    this.blendIntensity = 0.29;
    this._width = 512;
    this._height = 512;
    this._create = createPass;
    this._inner = null;
  }
  setSize(w, h) {
    this._width = w;
    this._height = h;
    this._inner?.setSize(w, h);
  }
  render(renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
    if (!this.enabled) return;
    if (!this._inner) {
      this._inner = this._create();
      this._inner.setSize(this._width, this._height);
      this.needsSwap = this._inner.needsSwap;
    }
    this._inner.blendIntensity = this.blendIntensity;
    this._inner.renderToScreen = this.renderToScreen;
    this._inner.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
  }
  dispose() {
    this._inner?.dispose();
    this._inner = null;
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

class ScanCompositePass extends Pass {
  constructor(renderPass) {
    super();
    this.renderPass = renderPass;
    this.mode = 'off';
    this.enabled = this.needsSwap = false;
    this.uniforms = {
      tCinema: { value: null },
      tCloud: { value: null },
      tDepth: { value: null },
      uInvProj: { value: null },
      uCamWorld: { value: null },
      uScanProgress: { value: 0 },
      uModeMix: { value: 0 },
      uScanActive: { value: 0 },
    };
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      name: 'TwinFlow_LiDAR_Composite',
      uniforms: this.uniforms,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D tCinema, tCloud, tDepth;
        uniform mat4 uInvProj, uCamWorld;
        uniform float uScanProgress, uModeMix, uScanActive;
        void main() {
          float depth = texture2D(tDepth, vUv).r;
          vec2 ndc = vUv * 2.0 - 1.0;
          vec4 view = uInvProj * vec4(ndc, depth * 2.0 - 1.0, 1.0);
          vec3 viewPos = depth >= 0.99999 ? normalize(view.xyz) * 5000.0 : view.xyz / view.w;
          vec3 world = (uCamWorld * vec4(viewPos, 1.0)).xyz;
          float scanPos = clamp((world.z + world.x * 0.22 + 5750.0) / 11500.0, 0.0, 1.0);
          float edge = mix(-0.09, 1.09, uScanProgress);
          float localMix = ((1.0 - smoothstep(edge - 0.075, edge + 0.075, scanPos)) * 0.78
            + uModeMix * 0.22) * smoothstep(0.0, 0.045, uModeMix);
          vec3 color = mix(texture2D(tCinema, vUv).rgb, texture2D(tCloud, vUv).rgb, localMix);
          float beam = (scanPos - edge) / 0.0085;
          color += vec3(0.45, 0.90, 1.0) * exp(-beam * beam) * 2.3 * uScanActive;
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    }));
  }

  setState({ mode, pointCloud, camera }) {
    this.mode = mode;
    this.pointCloud = pointCloud;
    this.camera = camera;
    this.enabled = mode !== 'off';
    this.needsSwap = mode === 'sweep';
    this.renderPass.enabled = mode !== 'direct';
    if (this.enabled) this.ao.enabled = false;
  }

  composite(renderer, writeBuffer, readBuffer, cloudTexture, camera) {
    const u = this.uniforms;
    u.tCinema.value = readBuffer.texture;
    u.tCloud.value = cloudTexture;
    u.tDepth.value = readBuffer.depthTexture;
    u.uInvProj.value = camera.projectionMatrixInverse;
    u.uCamWorld.value = camera.matrixWorld;
    renderer.setRenderTarget(writeBuffer);
    this.quad.render(renderer);
  }

  warmup(renderer, writeBuffer, readBuffer, camera) {
    const previous = renderer.getRenderTarget();
    try {
      this.composite(renderer, writeBuffer, readBuffer, readBuffer.texture, camera);
    } finally {
      renderer.setRenderTarget(previous);
    }
  }

  render(renderer, writeBuffer, readBuffer) {
    const { pointCloud, camera } = this;
    if (this.mode === 'direct') {
      renderer.setRenderTarget(readBuffer);
      renderer.clear(true, true, true);
      pointCloud.renderCloud(renderer, camera);
      return;
    }
    if (!this.cloudTarget) {
      this.cloudTarget = new THREE.WebGLRenderTarget(readBuffer.width, readBuffer.height, {
        type: THREE.HalfFloatType,
        samples: 0,
        depthBuffer: true,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
      });
    } else {
      this.cloudTarget.setSize(readBuffer.width, readBuffer.height);
    }
    pointCloud.renderCloud(renderer, camera, this.cloudTarget);
    const u = this.uniforms;
    const scan = pointCloud.getScanUniforms();
    u.uScanProgress.value = scan.uScanProgress.value;
    u.uModeMix.value = scan.uModeMix.value;
    u.uScanActive.value = scan.uScanActive.value;
    this.composite(renderer, writeBuffer, readBuffer, this.cloudTarget.texture, camera);
  }

  dispose() {
    this.cloudTarget?.dispose();
    this.quad.material.dispose();
    this.quad.dispose();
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
  const renderPass = new RenderPass(scene, camera);
  const scanPass = new ScanCompositePass(renderPass);
  composer.addPass(renderPass);
  composer.addPass(scanPass);
  const ao = new LazyHalfGTAO(() => new HalfGTAO(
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
  ));
  ao.blendIntensity = 0.29;
  scanPass.ao = ao;
  composer.addPass(ao);
  // UnrealBloomPass already downsamples its threshold target to 1/2 resolution internally.
  const bloom = createHDRBloom();
  const renderBloom = bloom.render;
  const cloudTints = bloom.bloomTintColors.map((color, i) => i === 0 ? color.clone().multiplyScalar(1.32) : new THREE.Vector3());
  bloom.render = function (...args) {
    if (scanPass.mode !== 'direct') return renderBloom.apply(this, args);
    const { nMips, bloomTintColors } = this;
    // The sharpest bloom level preserves the LiDAR points and arterial veins.
    this.nMips = 1;
    this.bloomTintColors = cloudTints;
    try {
      renderBloom.apply(this, args);
    } finally {
      this.nMips = nMips;
      this.bloomTintColors = bloomTintColors;
    }
  };
  composer.addPass(bloom);
  composer.addPass(new FinalOutputPass());
  return { composer, renderPass, scanPass, ao, bloom };
}
