import { programmeShader, facadeSpill } from './landmark-media.js';

/**
 * Landmark materials and localized lights for the two editable architectural models.
 * Call after glTF loading, before batching by material. Model coordinates use Y up.
 * Returns a seconds-based update function, suitable for both free movement and deterministic capture.
 */
export function addLandmarkFinishes(THREE, asset, scene) {
  const root = asset.scene || asset;
  const hasColab = Boolean(root.getObjectByName('Colab_GI_Carrier'));
  const cache = new Map();
  const clock = { value: 0 };
  const lampColors = { stone: 0xffd79f, copper: 0xffbb82, screen: 0xf3a59f };
  function brushedSheet() {
    const width = 256,
      height = 256;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    const pixels = context.createImageData(width, height);
    let seed = 9103;
    const rand = () =>
      (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    for (let y = 0; y < height; y++) {
      const line = rand() - 0.5;
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const sheet =
          0.5 +
          0.19 *
            Math.cos(
              (x / width) * Math.PI * 4 +
                1.2 * Math.sin((y / height) * Math.PI * 2),
            );
        const brushed = 0.49 + 0.39 * line + 0.12 * (rand() - 0.5);
        pixels.data[i] = 255 * sheet;
        pixels.data[i + 1] = 255 * brushed;
        pixels.data[i + 2] = 255 * rand();
        pixels.data[i + 3] = 255;
      }
    }
    context.putImageData(pixels, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.NoColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    return texture;
  }
  const sheet = brushedSheet();
  function category(node, material) {
    const id = material.name || '',
      mesh = node.name || '';
    if (id === '正弘光庭 · 北立面主标识') return 'letters';
    if (id.startsWith('国贸礼幕') && /城市竖屏|城市弧屏|商业横屏|商场标牌/.test(id)) return 'plazaLED';
    if (id.startsWith('国贸V4')) return null;
    if (id.startsWith('正弘V4')) {
      if (/暖白办公间|浅琥珀办公间|高管层廊厅/.test(id)) return 'officeBack';
      if (/房间外片超白玻璃/.test(id)) return 'officePane';
      if (/航空障碍红灯/.test(id)) return 'beacon';
      if (/灯带|展厅暖白软膜天花|展车环形地台光|办公室吊灯光面/.test(id)) return 'designedLamp';
      return null;
    }
    if (/入口艺术.*(绯红烤漆|暗红内折)/.test(id)) return 'sculpture';
    if (/(原创极光数字画布|原创媒体画面|裙房媒体立面.*原创光纹)/.test(id))
      return 'media';
    if (/灯箱标字/.test(id)) return 'printedSign';
    if (
      /(塔楼米白标字|立体暖白字|标识珐琅|国贸细部.*(暖白字面|橙金字面))/.test(
        id,
      ) ||
      /正弘城.*(立面主标识|发光字|立面英文标识|雨棚字)/.test(mesh)
    )
      return 'letters';
    if (
      /(防反橱窗玻璃|双层通透玻璃|低铁夹层玻璃|茶金低反射玻璃|展柜超白玻璃|橱窗.*低铁玻璃|门厅.*低铁玻璃)/.test(
        id,
      ) ||
      (material.transparent && /国贸细部|正弘深化/.test(id) && /玻璃/.test(id))
    )
      return 'displayGlass';
    if (
      /(琥珀色线光|门厅.*灯膜|门厅暖光|乳白灯片|乳白灯箱|漫射槽灯|灯槽|筒灯|檐下线光)/.test(
        id,
      ) ||
      (/柔白灯光/.test(id) && /临街廊柱/.test(mesh))
    )
      return 'fixture';
    // Interior-only material variants. Shared facade metals must keep their exterior response.
    const showroom =
      /北侧陈列橱窗|花园路首层橱窗|转角体验橱窗|北门厅接待|南侧内退入口|西侧后场/.test(
        mesh,
      );
    const originalLobby =
      /北入口实景参照重建/.test(mesh) &&
      /入口背衬|暖光吊顶|裙房浅青玻璃/.test(id);
    if (
      (showroom || originalLobby) &&
      !/(玻璃|烤漆|灯片|轮胎|镀铬|亮铬|红尾)/.test(id)
    )
      return /北侧|北门|北入口|转角体验/.test(mesh)
        ? 'northInterior'
        : 'otherInterior';
    if (originalLobby && /裙房浅青玻璃/.test(id)) return 'northInterior';
    if (
      /(银灰金属包板|象牙暖灰铝板|云母铝折面|激光穿孔折铝|珍珠折板|成型缎银铝板|亚光铝合金|哑光铝盖板)/.test(
        id,
      )
    )
      return 'alloy';
    if (/(办公夹层玻璃及套间|双塔.*银蓝玻璃幕墙|弧面银蓝办公玻璃)/.test(id))
      return 'towerGlass';
    if (/(丝印低铁玻璃|丝印玻璃[012]|首层通透商业室内|橱窗玻璃与楼板)/.test(id))
      return 'shopSurface';
    return null;
  }
  function physical(source) {
    if (source.isMeshPhysicalMaterial) return source.clone();
    const out = new THREE.MeshPhysicalMaterial();
    THREE.MeshStandardMaterial.prototype.copy.call(out, source);
    out.defines = { STANDARD: '', PHYSICAL: '' };
    return out;
  }
  function alloyShader(shader) {
    shader.uniforms.uLandmarkAlloy = { value: sheet };
    shader.vertexShader =
      'varying vec3 vSheetWorld; varying vec3 vSheetDirection;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
      vSheetWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vSheetDirection = abs(normalize(mat3(modelMatrix) * objectNormal));`,
      );
    shader.fragmentShader =
      'uniform sampler2D uLandmarkAlloy; varying vec3 vSheetWorld; varying vec3 vSheetDirection;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
      vec2 sheetUV = vSheetDirection.y > .72 ? vSheetWorld.xz : vec2(vSheetDirection.x > vSheetDirection.z ? vSheetWorld.z : vSheetWorld.x, vSheetWorld.y);
      vec3 alloySignal = texture2D(uLandmarkAlloy, sheetUV * vec2(.17,.43)).rgb;
      diffuseColor.rgb *= 1.0 + .090 * (alloySignal.r-.5) + .016 * (alloySignal.g-.5);`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + .125*(alloySignal.g-.5) + .084*(alloySignal.r-.5), .16, .65);`,
        );
  }
  const needsPhysical = new Set([
    'sculpture', 'alloy', 'displayGlass', 'towerGlass', 'shopSurface', 'officePane', 'media',
  ]);
  function convert(node, source) {
    if (!source?.isMeshStandardMaterial) return source;
    const originalKind = category(node, source);
    // Screen cabinets, their architectural returns and the adjoining ground-floor shell receive the spill.
    const spillArea = /临街媒体立面|花园路媒体柜|裙房层叠低铁玻璃带|正弘城.*商业裙房|正弘裙房|花园路首层橱窗/.test(node.name) ? 'north'
      : /内凹屏|银灰折板|折板|弧幕悬挑字|铝折面|垂直折面|三角折面/.test(node.name) ? 'south' : '';
    const kind = originalKind || (spillArea ? 'bounceSurface' : '');
    if (!kind) return source;
    const signFace = kind==='letters' && /北门雨棚字|北立面主标识|北立面英文标识/.test(node.name) ? 'north'
      : kind==='letters' && /弧幕悬挑字/.test(node.name) ? 'south' : '';
    const key = source.uuid + kind + spillArea + signFace;
    if (cache.has(key)) return cache.get(key);
    const m = needsPhysical.has(kind) ? physical(source) : source.clone();
    if (kind === 'officeBack') {
      m.emissive.copy(m.color);
      m.emissiveIntensity = /高管/.test(source.name) ? 1.52 : /琥珀/.test(source.name) ? 1.46 : 1.36;
      m.roughness=.74;
    } else if (kind === 'officePane') {
      m.transparent=true; m.opacity=.13; m.transmission=0; m.depthWrite=false;
      m.roughness=.20; m.clearcoat=.22; m.clearcoatRoughness=.18; m.ior=1.49;
    } else if (kind === 'designedLamp' || kind === 'beacon') {
      m.emissive.copy(m.color);
      m.emissiveIntensity = kind==='beacon' ? 8 : /软膜/.test(source.name) ? 2.50 :
        /环形/.test(source.name) ? 2.05 : /吊灯/.test(source.name) ? 2.27 :
        /塔冠/.test(source.name) ? 1.72 : 1.63;
      m.userData.bloom=true;
      if(kind==='beacon'){
        m.onBeforeCompile=shader=>{
          shader.uniforms.uBeaconTime=clock;
          shader.fragmentShader='uniform float uBeaconTime;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',
            '#include <emissivemap_fragment>\n totalEmissiveRadiance*=.66+.34*smoothstep(.47,.92,.5+.5*cos(uBeaconTime*3.04));');
        };
        m.customProgramCacheKey=()=>'zhenghong-beacon';
      }
    } else if (kind === 'sculpture') {
      m.clearcoat = 1;
      m.clearcoatRoughness = 0.15;
      m.metalness = 0.26;
      m.roughness = 0.19;
      m.emissive.copy(m.color).multiplyScalar(.104);
      m.envMapIntensity = 1.14;
      m.specularIntensity = 1.0;
    } else if (kind === 'alloy') {
      m.metalness = Math.max(0.48, Math.min(0.72, m.metalness));
      m.roughness = Math.max(0.27, Math.min(0.46, m.roughness));
      m.clearcoat = 0.2;
      m.clearcoatRoughness = 0.31;
      m.onBeforeCompile = alloyShader;
      m.customProgramCacheKey = () => 'landmark-brushed-sheet-1';
    } else if (kind === 'letters') {
      const ename = source.name || '';
      const painted = /标识珐琅|橙金字面/.test(ename);
      if (!painted) m.color.lerp(new THREE.Color(0xffecd3), 0.74);
      if (painted) {
        m.emissive.copy(m.color);
        const luminance =
          0.2126 * m.emissive.r + 0.7152 * m.emissive.g + 0.0722 * m.emissive.b;
        if (luminance > 0.001) m.emissive.multiplyScalar(0.79 / luminance);
      } else m.emissive.setRGB(1, 0.78, 0.48);
      const northLogo = ename === '正弘光庭 · 北立面主标识';
      if (northLogo) m.emissive.setRGB(1, .95, .86);
      m.emissiveIntensity = northLogo ? 1.16 : 1.52;
      m.userData.bloom = true;
      // The light source is the acrylic face of the letter. Its brushed metal return stays dark.
      m.color.multiplyScalar(northLogo ? .48 : .14);m.roughness=.63;m.metalness=.04;
      if (m.isMeshPhysicalMaterial) { m.clearcoat=.018;m.clearcoatRoughness=.52;m.specularIntensity=.12; }
      const faceVec = new THREE.Vector3(...(signFace === 'north' ? [0.24035, 0, -0.97065] : [0, 0, 1]));
      const useFaceVal = { value: signFace ? 1 : 0 };
      m.onBeforeCompile = shader => {
        shader.uniforms.uSignFace = { value: faceVec };
        shader.uniforms.uUseSignFace = useFaceVal;
        shader.fragmentShader = 'uniform vec3 uSignFace; uniform float uUseSignFace;\n' +
          shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            if (uUseSignFace > .5) {
              float luminousFace = max(0., dot(normal, normalize((viewMatrix * vec4(uSignFace, 0.)).xyz)));
              totalEmissiveRadiance *= mix(.17, 1., smoothstep(.52, .88, luminousFace));
            }`)
          .replace('#include <opaque_fragment>', `
            outgoingLight=totalEmissiveRadiance+clamp(outgoingLight-totalEmissiveRadiance,vec3(0.),vec3(.055));
            #include <opaque_fragment>`);
      };
      m.customProgramCacheKey = () => 'brushed-sign-returns-v2';
    } else if (kind === 'plazaLED') {
      // Keep text legible in the blue-hour exposure and damp reflected glare.
      m.roughness = .62;
      m.metalness = 0;
      m.emissiveIntensity = Math.min(.65, m.emissiveIntensity);
    } else if (kind === 'printedSign') {
      m.emissive.setRGB(1, 1, 1);
      m.emissiveIntensity = 1.6;
      m.userData.bloom = true;
      m.roughness = 0.44;
      m.metalness = 0.08;
      if (!m.emissiveMap && m.map) m.emissiveMap = m.map;
    } else if (kind === 'media') {
      m.emissive.setRGB(1, 1, 1);
      m.emissiveIntensity = 1.32;
      m.userData.bloom = true;
      m.roughness = 0.40;
      m.specularIntensity = 0.09;
      m.metalness = 0;
      m.clearcoat = 0.028;
      m.clearcoatRoughness = 0.27;
      if (!m.emissiveMap && m.map) m.emissiveMap = m.map;
      const south=/国贸/.test(source.name);
      m.onBeforeCompile=shader=>programmeShader(shader,clock,south,hasColab);
      m.customProgramCacheKey=()=>(south?'landmark-neon-ribbon':'landmark-metal-ribbon')+(hasColab?'-colab':'');
    } else if (kind === 'displayGlass') {
      // The shop interiors and props behind the outer pane provide the actual parallax.
      m.color.lerp(new THREE.Color(0xffd199), 0.2);
      m.specularColor.set(0xffe5ba);
      m.specularIntensity = 0.78;
      m.ior = 1.46;
      m.clearcoat = 0.44;
      m.clearcoatRoughness = 0.15;
      m.roughness = 0.18;
      m.metalness = 0.035;
      m.attenuationColor.set(0xffd9a9);
      m.attenuationDistance = 2.6;
      m.thickness = 0.018;
      // A thin architectural pane transmits the actual rooms behind it by alpha;
      // a full second opaque-scene refraction capture would duplicate those same interiors.
      m.transmission = 0;
      m.transparent = true;
      m.depthWrite = false;
      m.opacity = Math.min(0.19, Math.max(0.075, source.opacity));
      m.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
          float rake=1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
          float fresnel=pow(rake,3.4);
          outgoingLight+=fresnel*vec3(.38,.52,.77);
          diffuseColor.a=mix(diffuseColor.a,.39,fresnel);
          #include <opaque_fragment>`);
      };
      m.customProgramCacheKey=()=>'shop-sky-reflection';
    } else if (kind === 'northInterior' || kind === 'otherInterior') {
      const north = kind === 'northInterior';
      const pale = /(洞石|石灰石|浅木|花岗石灯箱|暖光吊顶)/.test(source.name);
      const backing = /入口背衬|裙房浅青玻璃|暖光木背板/.test(source.name);
      if (backing) m.color.lerp(new THREE.Color(0xaa886a), 0.69);
      if (pale) m.color.lerp(new THREE.Color(0xe3c199), 0.17);
      // Soft bounce and repeating cone falloff are evaluated only inside the modelled shop volumes.
      // Unlike extra moving point lights this is constant-cost and still reveals the rear of a case.
      const retailNorthVal = { value: north ? 1 : 0 };
      const retailGainVal = { value: backing ? 1.55 : pale ? 1.05 : 0.76 };
      m.onBeforeCompile = (shader) => {
        shader.uniforms.uRetailNorth = retailNorthVal;
        shader.uniforms.uRetailGain = retailGainVal;
        shader.vertexShader =
          'varying vec3 vRetailPoint;\n' +
          shader.vertexShader.replace(
            '#include <worldpos_vertex>',
            '#include <worldpos_vertex>\n vRetailPoint=(modelMatrix*vec4(transformed,1.)).xyz;',
          );
        shader.fragmentShader =
          'varying vec3 vRetailPoint; uniform float uRetailNorth, uRetailGain;\n' +
          shader.fragmentShader.replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
          vec2 delta=vRetailPoint.xz-vec2(213.842,-724.05);
          float station=mix(-vRetailPoint.z+vRetailPoint.x*.027,dot(delta,vec2(-.97065,-.24035)),uRetailNorth);
          float behind=mix(0.62,clamp(-dot(delta,vec2(.24035,-.97065))/6.0,0.,1.),uRetailNorth);
          float h=vRetailPoint.y;
          float cones=0.5+0.5*cos((station+.42)*1.74);
          float cones2=0.5+0.5*cos((station+1.67)*.71);
          float pool=exp(-.042*(h-4.7)*(h-4.7)) * (.20+.80*pow(cones,2.8));
          float zones=.15+.85*pow(cones2,1.7);
          float ceiling=smoothstep(7.0,10.0,h);
          vec3 amberBounce=vec3(1.0,.53,.215)*( .17+.42*pool+.32*behind*zones+.12*ceiling );
          vec3 localAlbedo=mix(vec3(.12),diffuseColor.rgb,.76);
          totalEmissiveRadiance+=localAlbedo*amberBounce*uRetailGain;
        `,
          );
      };
      m.customProgramCacheKey = () => 'retail-warm-depth-v2';
    } else if (kind === 'towerGlass') {
      m.roughness = Math.max(0.2, Math.min(0.3, m.roughness));
      m.clearcoat = 0.32;
      m.clearcoatRoughness = 0.19;
      m.metalness = Math.max(0.25, Math.min(m.metalness, 0.46));
      m.specularColor.set(0xe9f1f5);
    } else if (kind === 'shopSurface') {
      m.clearcoat = 0.37;
      m.clearcoatRoughness = 0.18;
      m.roughness = Math.min(0.35, m.roughness);
      m.specularColor.set(0xffead0);
      m.envMapIntensity = 1.03;
    } else if (kind === 'fixture') {
      m.emissive.setRGB(1, 0.74, 0.41);
      m.emissiveIntensity = 1.7;
      m.userData.bloom = true;
      m.roughness = 0.38;
    }
    if (kind==='towerGlass' || kind==='alloy') {
      const upstream=m.onBeforeCompile, key=m.customProgramCacheKey();
      m.onBeforeCompile=function(shader,renderer){
        upstream.call(this,shader,renderer);
        shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
          vec3 dx=dFdx(normal),dy=dFdy(normal);
          float variance=min(.18,.32*(dot(dx,dx)+dot(dy,dy)));
          roughnessFactor=sqrt(roughnessFactor*roughnessFactor+variance);`)
          .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
            vec3 spec=reflectedLight.directSpecular;
            #ifdef USE_CLEARCOAT
              spec+=clearcoatSpecularDirect;
            #endif
            float peak=max(spec.r,max(spec.g,spec.b));
            float knee=max(peak-.85,0.);
            float scale=(min(peak,.85)+.60*(1.-exp(-knee/.60)))/max(.00001,peak);
            reflectedLight.directSpecular*=scale;
            #ifdef USE_CLEARCOAT
              clearcoatSpecularDirect*=scale;
            #endif`);
      };
      m.customProgramCacheKey=()=>key+'|facade-specular-aa';
    }
    if (spillArea && !['media','letters','fixture','designedLamp','displayGlass'].includes(kind)){
      const originalCompile=m.onBeforeCompile,signature=m.customProgramCacheKey();
      m.onBeforeCompile=function(shader,renderer){originalCompile.call(this,shader,renderer);facadeSpill(shader,clock,spillArea==='south');};
      m.customProgramCacheKey=()=>signature+'-media-glow-'+spillArea;
    }
    m.userData.retailLight=['northInterior','otherInterior','fixture','shopSurface','displayGlass','printedSign'].includes(kind);
    if (m.userData.bloom) m.userData.landmarkEmitter = kind;
    m.needsUpdate = true;
    cache.set(key, m);
    return m;
  }
  root.traverse((node) => {
    if (!node.isMesh) return;
    node.material = Array.isArray(node.material)
      ? node.material.map((m) => convert(node, m))
      : convert(node, node.material);
  });
  const fixtures = new THREE.Group();
  fixtures.name = '花园路 · 建筑局部照明';
  scene.add(fixtures);
  // A soft photometric pool uses inverse-square rolloff plus a footprint at the paving.
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = maskCanvas.height = 128;
  const ctx = maskCanvas.getContext('2d');
  const radial = ctx.createRadialGradient(64, 64, 0, 64, 64, 63);
  for (const [t, v] of [
    [0, 0.92],
    [0.22, 0.64],
    [0.56, 0.24],
    [0.84, 0.04],
    [1, 0],
  ])
    radial.addColorStop(t, 'rgba(255,255,255,' + v + ')');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, 128, 128);
  const poolMap = new THREE.CanvasTexture(maskCanvas);
  function pool(name, x, y, z, rx, rz, color, opacity) {
    const m = new THREE.MeshBasicMaterial({
      map: poolMap,
      color,
      transparent: true,
      opacity,
      fog: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(rx * 2, rz * 2), m);
    disc.name = name;
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(x, y, z);
    fixtures.add(disc);
    return disc;
  }
  function bulb(name, position, color, candela, distance) {
    const light = new THREE.PointLight(color, candela, distance, 2);
    light.name = name;
    light.position.set(...position);
    fixtures.add(light);
    return light;
  }
  function uplight(name, pos, look, color, intensity) {
    const spot = new THREE.SpotLight(color, intensity, 16, 0.59, 0.67, 2);
    spot.position.set(...pos);
    spot.target.position.set(...look);
    spot.name = name;
    fixtures.add(spot, spot.target);
  }
  uplight(
    '入口雕塑 · 暖色掠射',
    [222.2, 0.78, -741.0],
    [218.2, 4.6, -737.6],
    0xffbd8d,
    83,
  );
  uplight(
    '入口雕塑 · 轮廓提亮',
    [215.3, 0.78, -736.0],
    [219.4, 5.1, -737.8],
    0xffd8c6,
    57,
  );
  pool('雕塑铺地反光', 219.7, 0.541, -738.0, 3.35, 2.45, 0xe77e66, 0.091);
  const canopy = new THREE.Vector3(213.842, 0, -724.05),
    station = new THREE.Vector3(-0.97065, 0, -0.24035),
    normal = new THREE.Vector3(0.24035, 0, -0.97065);
  const downMat = new THREE.MeshStandardMaterial({
    color: 0xffebc5,
    emissive: 0xffd393,
    emissiveIntensity: 1.85,
    roughness: 0.31,
  });
  downMat.userData.bloom = true;
  downMat.userData.landmarkEmitter = 'fixture';
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x564c41,
    metalness: 0.58,
    roughness: 0.32,
  });
  const lampFace = new THREE.CircleGeometry(0.112, 16),
    recessRing = new THREE.RingGeometry(0.113, 0.164, 16);
  const downlights = new THREE.InstancedMesh(lampFace, downMat, 16);
  const rims = new THREE.InstancedMesh(recessRing, rimMat, 16);
  downlights.name = '北门雨棚 · 筒灯发光面';
  rims.name = '北门雨棚 · 筒灯嵌圈';
  fixtures.add(downlights, rims);
  const housing = new THREE.Object3D();
  housing.rotation.x = Math.PI / 2;
  let index = 0;
  for (let bay = 0; bay < 8; bay++)
    for (const offset of [-0.13, 2.52]) {
      const point = canopy
        .clone()
        .addScaledVector(station, 7.7 + 2.94 * bay)
        .addScaledVector(normal, offset);
      point.y = 5.84;
      housing.position.copy(point);
      housing.updateMatrix();
      rims.setMatrixAt(index, housing.matrix);
      housing.position.y -= 0.006;
      housing.updateMatrix();
      downlights.setMatrixAt(index, housing.matrix);
      index++;
      if (offset > 0 && bay % 2 === 0)
        pool(
          '雨棚洗光',
          point.x,
          1.258,
          point.z,
          1.63,
          1.16,
          lampColors.stone,
          0.048,
        );
    }
  const under = canopy
    .clone()
    .addScaledVector(station, 18.4)
    .addScaledVector(normal, -2.30);
  bulb('门厅反射补光', [under.x, 6.72, under.z], 0xffcf8c, 23, 11);
  const ledFill = bulb(
    '弧幕反射',
    [193.4, 10.2, 604.15],
    lampColors.screen,
    37,
    17,
  );
  const northGlow=bulb('正弘媒体屏 · 商业街光染',[222.1,12.2,-665.4],0xff8241,108,26);
  const northPool=pool('正弘媒体屏 · 广场色晕',224.9,.51,-665.4,5.8,16.0,0xff8252,.085);
  const southPool=pool('国贸内凹屏 · 廊下色晕',191.2,.46,602.2,17.6,4.9,0x637deb,.079);
  const coolFlicker=new THREE.Color(),warmFlicker=new THREE.Color();
  const northBlue=new THREE.Color(0x72b8ef),northAmber=new THREE.Color(0xff7753);
  const southBlue=new THREE.Color(0x537fff),southViolet=new THREE.Color(0xe043b1);
  // The geometric beacon lens remains visible from close up; a small angular halo keeps it readable across the district.
  const beacons=[];
  for(const [y,high] of [[668.84,180],[552.84,185]]){
    for(const [x,z] of [[150.64,-(y+3.5)],[113.44,-(y+54.5)],[151.68,-(y+55.85)],[112.40,-(y+2.15)]]){
      const emitter=new THREE.SpriteMaterial({map:poolMap,color:0xff3324,opacity:.78,depthWrite:false,
        fog: false,
        blending:THREE.AdditiveBlending,transparent:true,toneMapped:false});
      const glow=new THREE.Sprite(emitter);glow.name='航空灯透镜光晕';glow.position.set(x,high+1.97,z);
      glow.scale.set(2.82,2.82,1);fixtures.add(glow);beacons.push(emitter);
    }
  }
  // Behind the entire long fascia lies the source of the concealed wash.
  const stripMat = new THREE.MeshStandardMaterial({
    color: 0xf0dbc1,
    emissive: 0xffc890,
    emissiveIntensity: 1.85,
    roughness: 0.45,
  });
  stripMat.userData.bloom = true;
  stripMat.userData.landmarkEmitter = 'fixture';
  const underCornice = new THREE.Mesh(
    new THREE.BoxGeometry(65.0, 0.055, 0.065),
    stripMat,
  );
  underCornice.name = '北侧挑檐背槽光';
  underCornice.position
    .copy(canopy)
    .addScaledVector(station, 31)
    .addScaledVector(normal, 2.68);
  underCornice.position.y = 13.52;
  underCornice.rotation.y = Math.atan2(-station.z, station.x);
  fixtures.add(underCornice);
  const lights=[], pools=[];
  fixtures.traverse(object=>{
    if(object.isLight && object!==northGlow && object!==ledFill) lights.push([object,object.intensity]);
    if(object.material?.isMeshBasicMaterial) pools.push([object.material,object.material.opacity]);
  });
  let lastNight = -1;
  return function update(seconds,night) {
    if (night !== lastNight) {
      for(const [lamp,base] of lights) lamp.intensity=base*night;
      for(const [mat,base] of pools) mat.opacity=base*night;
      lastNight = night;
    }
    const t = Number.isFinite(seconds) ? seconds : 0;
    clock.value = t;
    for(const beacon of beacons)beacon.opacity=night*(.46+.50*Math.pow(.5+.5*Math.cos(t*3.04),2));
    const phase=.5+.5*Math.sin(t*.28);
    warmFlicker.copy(northBlue).lerp(northAmber,.38+.58*phase);
    coolFlicker.copy(southBlue).lerp(southViolet,.20+.58*(1.-phase));
    northGlow.color.copy(warmFlicker);northGlow.intensity=(145+55*phase)*night;
    ledFill.color.copy(coolFlicker);ledFill.intensity=(65+19*(1.-phase))*night;
    northPool.material.color.copy(warmFlicker);southPool.material.color.copy(coolFlicker);
  };
}
