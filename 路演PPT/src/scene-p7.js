/**
 * Scene 7 — C-End Closed-Loop Companion & Concurrency Guard (`国贸360建筑全景`):
 * - TRUE 4-Layer Google Flow Nano Banana 3 RGBA Depth Stack:
 *     `p7_bg`     (Z = -8.5, ext 2.05)       : Rose-gold & violet twilight sky + dark urban horizon ground
 *     `p7_layer1` (Z = -2.8, ext 1.36)       : Mid-back residential slabs & sprawling illuminated city grid
 *     `p7_layer2` (Z =  0.0, LOCKED HERO)    : `郑州国贸中心` twin cylindrical towers + `新田 360 广场` podium
 *     [Z-interleaved sage-teal detour ribbon at Z = +1.55 — physically behind foreground overpass & trees!]
 *     `p7_layer3` (Z = +3.2, ext 1.18)       : Foreground corner blocks, plaza sculpture & Huayuan Road corridor
 *     [Plaza/Huayuan Road C-end navigation ribbon & beacon locked onto road deck at Z = +3.28]
 * - Hitchcock Vertigo Dolly Zoom (`FOV 5.0° -> 40.0°`) + automatic 3D orbital arc + Exploded View (`X` key)
 * - Calm screen-space obsidian twilight left-half feathering for >10:1 unboxed C-end 6-step UI legibility
 * - `setStep(stepIdx0to5, instant)`: step 3 (conflict/reroute) & step 4 (in-transit recalc) briefly flash
 *   muted vermilion `#e8645a` then smoothly recover to luminous sage-teal `#62cfaf` along the detour branch
 * - Seamless fallback to legacy single-plate `assets.p7_guomao_pano` if multi-layer assets are absent
 */

import * as THREE from 'three';
import { createNearLensFrame } from './near-lens-frame.js';

const ASPECT = 16 / 9;
const REF_HEIGHT = 18.0;
const REF_WIDTH = REF_HEIGHT * ASPECT; // 32.0
const HALF_H = REF_HEIGHT * 0.5;

const FOV_TELE = 11.0;
const FOV_WIDE = 36.0;
const D_TELE = HALF_H / Math.tan(THREE.MathUtils.degToRad(FOV_TELE * 0.5));

const FALLBACK_OVERSCAN = 1.22;
const FALLBACK_W = REF_WIDTH * FALLBACK_OVERSCAN;
const FALLBACK_H = REF_HEIGHT * FALLBACK_OVERSCAN;

function easeInOutCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutExpo(x) {
  return x >= 1 ? 1 : 1 - Math.pow(2, -9 * x);
}

function loadTextureFromDataUri(uri) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
      resolve(tex);
    };
    img.onerror = reject;
    img.src = uri;
  });
}

function uvToTeleWorld(u, v, zPlane, overscan = 1.0, zLocal = 0) {
  const scaleAtTele = (D_TELE - zPlane) / D_TELE;
  const w = REF_WIDTH * scaleAtTele * overscan;
  const h = REF_HEIGHT * scaleAtTele * overscan;
  return new THREE.Vector3((u - 0.5) * w, (0.5 - v) * h, zLocal);
}

function uvToFallbackWorld(u, v, z = 0) {
  return new THREE.Vector3((u - 0.5) * FALLBACK_W, (0.5 - v) * FALLBACK_H, z);
}

function makeSoftBeaconTexture(r, g, b) {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 192;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(96, 96, 3, 96, 96, 94);
  grad.addColorStop(0.0, `rgba(${r},${g},${b},0.96)`);
  grad.addColorStop(0.2, `rgba(${r},${g},${b},0.48)`);
  grad.addColorStop(0.55, `rgba(${r},${g},${b},0.10)`);
  grad.addColorStop(1.0, `rgba(${r},${g},${b},0.0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 192, 192);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

function buildRibbonGeometry(curve, segments, halfWidth) {
  const pts = curve.getSpacedPoints(segments);
  const positions = new Float32Array((segments + 1) * 2 * 3);
  const uvs = new Float32Array((segments + 1) * 2 * 2);
  const indices = [];

  const tangent = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = pts[i];
    if (i < segments) tangent.subVectors(pts[i + 1], p);
    else tangent.subVectors(p, pts[i - 1]);
    tangent.z = 0;
    if (tangent.lengthSq() < 1e-6) tangent.set(1, 0, 0);
    tangent.normalize();
    normal.set(-tangent.y, tangent.x, 0).multiplyScalar(halfWidth);

    const vIdx = i * 2;
    positions[vIdx * 3 + 0] = p.x + normal.x;
    positions[vIdx * 3 + 1] = p.y + normal.y;
    positions[vIdx * 3 + 2] = p.z;

    positions[(vIdx + 1) * 3 + 0] = p.x - normal.x;
    positions[(vIdx + 1) * 3 + 1] = p.y - normal.y;
    positions[(vIdx + 1) * 3 + 2] = p.z;

    uvs[vIdx * 2 + 0] = t;
    uvs[vIdx * 2 + 1] = 0;
    uvs[(vIdx + 1) * 2 + 0] = t;
    uvs[(vIdx + 1) * 2 + 1] = 1;

    if (i < segments) {
      const a = vIdx;
      const b = vIdx + 1;
      const c = vIdx + 2;
      const d = vIdx + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  return geom;
}

function createPulseRibbonMaterial(initialColor) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(initialColor) },
      uHeadColor: { value: new THREE.Color(0xf6e6c8) },
      uProgress: { value: 0.2 },
      uPulseHead: { value: 0.1 },
      uOpacity: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform vec3 uHeadColor;
      uniform float uProgress;
      uniform float uPulseHead;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        float across = abs(vUv.y - 0.5) * 2.0;
        float core = exp(-across * across * 16.0);
        float halo = exp(-across * across * 3.8) * 0.42;

        float reveal = 1.0 - smoothstep(uProgress - 0.05, uProgress + 0.04, vUv.x);
        float endFade = smoothstep(0.0, 0.04, vUv.x) * (1.0 - smoothstep(0.94, 1.0, vUv.x));

        float distPulse = vUv.x - uPulseHead;
        float pulse = exp(-distPulse * distPulse * 95.0) * (1.0 - smoothstep(-0.02, 0.18, distPulse));
        float wave = 0.78 + 0.22 * sin(vUv.x * 26.0 - uTime * 3.0);

        vec3 col = mix(uColor, uHeadColor, clamp(pulse * 0.85 + core * 0.22, 0.0, 1.0));
        float alpha = (core * 0.78 * wave + halo * 0.5 + pulse * core * 0.85) * reveal * endFade * uOpacity;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }
    `,
  });
}

const SHARED_P7_GRADING_GLSL = `
  vec3 applyP7Twilight(
    vec3 raw,
    vec2 screenUv,
    vec2 texUv,
    float isHeroTower,
    float isSkyBg,
    float alertFlash,
    float sageTone,
    vec2 pointer,
    float sheenStrength,
    float explodeMix
  ) {
    float lum = dot(raw, vec3(0.299, 0.587, 0.114));
    float skyMask = smoothstep(0.60, 0.90, texUv.y);
    vec3 obsidian  = vec3(0.005, 0.007, 0.014);
    vec3 champagne = vec3(0.78, 0.52, 0.21);
    vec3 vermilion = vec3(0.80, 0.13, 0.10);
    vec3 sageTeal  = vec3(0.12, 0.62, 0.42);

    // Harmonize magenta/cyan LED canopy on the Guomao 360 podium into refined twilight balance
    float ledZone = smoothstep(0.30, 0.42, texUv.x) * (1.0 - smoothstep(0.48, 0.58, texUv.x)) *
                    smoothstep(0.05, 0.15, texUv.y) * (1.0 - smoothstep(0.24, 0.36, texUv.y));
    float maxC = max(raw.r, max(raw.g, raw.b));
    float minC = min(raw.r, min(raw.g, raw.b));
    float sat = maxC - minC;
    vec3 mutedLed = mix(
      raw,
      vec3(lum) * vec3(0.82, 0.86, 0.96),
      smoothstep(0.10, 0.38, sat) * ledZone * (0.48 + isHeroTower * 0.10)
    );

    // Crisp neutral twilight grade (faithful rose-violet sky & clear architecture, zero yellow cast)
    vec3 twilight = mutedLed * mix(vec3(1.08, 1.09, 1.12), vec3(0.92, 0.95, 1.04), skyMask * (0.45 + isSkyBg * 0.10));

    // Preserve clear illuminated twin-tower crowns & diagonal Huayuan Road on right half
    float rightFocus = smoothstep(0.42, 0.68, screenUv.x) * (1.0 - skyMask * 0.45);
    twilight *= (1.0 + rightFocus * (0.08 + isHeroTower * 0.06));

    // Lower-left reading pocket behind cinema-bottom-left C-end UI — leaves upper rose-violet sky 100% open & vivid!
    float veilScale = 1.0 - explodeMix * 0.78;
    float lowerLeftPocket = (1.0 - smoothstep(0.16, 0.50, screenUv.x)) * (1.0 - smoothstep(0.42, 0.72, screenUv.y));
    float veilStrength = clamp(lowerLeftPocket * 0.58, 0.0, 0.58) * veilScale;
    vec3 col = mix(twilight, obsidian, veilStrength);

    // Subtle atmospheric mood response along the foreground right plaza
    float plazaZone = smoothstep(0.48, 0.78, screenUv.x) * (1.0 - smoothstep(0.08, 0.55, screenUv.y));
    col += vermilion * plazaZone * alertFlash * 0.10;
    col += sageTeal * plazaZone * sageTone * (1.0 - alertFlash) * 0.04;

    // Gentle edge framing
    float edgeDim = ((1.0 - smoothstep(0.0, 0.10, screenUv.y)) * 0.12 + smoothstep(0.90, 1.0, screenUv.y) * 0.14) * veilScale;
    col = mix(col, obsidian, edgeDim);

    return col;
  }
`;

function createDepthLayerMaterial(texture, {
  isBg = false,
  isHeroTower = false,
  overscan = 1.0,
  sheen = 0.08,
}) {
  return new THREE.ShaderMaterial({
    transparent: !isBg,
    depthWrite: isBg,
    side: THREE.FrontSide,
    uniforms: {
      uMap: { value: texture },
      uOverscan: { value: overscan },
      uPointer: { value: new THREE.Vector2(0.5, 0.5) },
      uAlertFlash: { value: 0.0 },
      uSageTone: { value: 0.0 },
      uIsHeroTower: { value: isHeroTower ? 1.0 : 0.0 },
      uIsSkyBg: { value: isBg ? 1.0 : 0.0 },
      uSheen: { value: sheen },
      uFrameGuide: { value: 0.0 },
      uExplodeMix: { value: 0.0 },
      uOpacity: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec4 vClipPos;
      void main() {
        vUv = uv;
        vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vClipPos = clip;
        gl_Position = clip;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uOverscan;
      uniform vec2 uPointer;
      uniform float uAlertFlash;
      uniform float uSageTone;
      uniform float uIsHeroTower;
      uniform float uIsSkyBg;
      uniform float uSheen;
      uniform float uFrameGuide;
      uniform float uExplodeMix;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec4 vClipPos;

      ${SHARED_P7_GRADING_GLSL}

      void main() {
        vec2 rawUv = (vUv - 0.5) * uOverscan + 0.5;
        float outOfBounds = max(max(-rawUv.x, rawUv.x - 1.0), max(-rawUv.y, rawUv.y - 1.0));
        if (outOfBounds > 0.0005 && uFrameGuide > 0.05) discard;
        if (uIsSkyBg < 0.5 && outOfBounds > 0.001) discard;

        vec2 uv = clamp(rawUv, vec2(0.002), vec2(0.998));
        vec4 tex = texture2D(uMap, uv);
        if (uIsSkyBg < 0.5 && tex.a < 0.015) discard;

        vec2 screenUv = (vClipPos.xy / max(0.001, vClipPos.w)) * 0.5 + 0.5;
        vec3 col = applyP7Twilight(
          tex.rgb,
          screenUv,
          uv,
          uIsHeroTower,
          uIsSkyBg,
          uAlertFlash,
          uSageTone,
          uPointer,
          uSheen,
          uExplodeMix
        );

        if (outOfBounds > 0.0 && uIsSkyBg < 0.5) {
          col = mix(col, vec3(0.005, 0.007, 0.014), smoothstep(0.0, 0.035, outOfBounds));
        }

        if (uFrameGuide > 0.01 && outOfBounds <= 0.001) {
          float edgeX = 1.0 - smoothstep(0.0, 0.0045, min(rawUv.x, 1.0 - rawUv.x));
          float edgeY = 1.0 - smoothstep(0.0, 0.008, min(rawUv.y, 1.0 - rawUv.y));
          float edge = max(edgeX, edgeY);
          col = mix(col, vec3(0.84, 0.72, 0.54), edge * uFrameGuide * 0.56);
        }

        gl_FragColor = vec4(col, (uIsSkyBg > 0.5 ? 1.0 : tex.a) * uOpacity);
        #include <colorspace_fragment>
      }
    `,
  });
}

const STEP_CONFIGS = [
  // 0: 取号 — plaza origin active, champagne-gold check-in
  { progress: 0.18, beaconT: 0.08, detour: 0.0, sageMix: 0.0, speed: 0.22 },
  // 1: AI 推荐 — scanning golden candidates along Huayuan Road
  { progress: 0.56, beaconT: 0.34, detour: 0.0, sageMix: 0.22, speed: 0.30 },
  // 2: 锁桌释原号 — crisp golden-to-sage lock along corridor
  { progress: 0.78, beaconT: 0.52, detour: 0.0, sageMix: 0.48, speed: 0.32 },
  // 3: conflict/reroute — brief muted vermilion flash -> smooth sage-teal recovery
  { progress: 0.86, beaconT: 0.64, detour: 0.82, sageMix: 0.92, speed: 0.36 },
  // 4: 在途重算 — active sage-teal detour recovery around blocked segment
  { progress: 0.94, beaconT: 0.78, detour: 1.0, sageMix: 1.0, speed: 0.36 },
  // 5: 预点单核销 — serene gold & sage-teal arrival completion
  { progress: 1.0, beaconT: 0.96, detour: 0.68, sageMix: 0.72, speed: 0.24 },
];

export async function createP7Scene(assets) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x080a0f);

  const camera = new THREE.PerspectiveCamera(FOV_TELE, ASPECT, 0.5, 900);
  camera.position.set(0, 0, D_TELE);
  camera.lookAt(0, 0, 0);

  const hasMultiLayers = Boolean(
    assets.p7_bg && assets.p7_layer1 && assets.p7_layer2 && assets.p7_layer3
  );

  const rootGroup = new THREE.Group();
  scene.add(rootGroup);

  let layers = [];
  let fallbackUniforms = null;

  const Z_DETOUR = 0.16;
  const EXPLODE_Z_DETOUR = 5.8;
  const Z_LAYER3 = 0.34;
  const EXPLODE_Z_LAYER3 = 11.4;
  const OVERSCAN_LAYER3 = 1.0;

  if (hasMultiLayers) {
    const [texBg, texL1, texL2, texL3] = await Promise.all([
      loadTextureFromDataUri(assets.p7_bg),
      loadTextureFromDataUri(assets.p7_layer1),
      loadTextureFromDataUri(assets.p7_layer2),
      loadTextureFromDataUri(assets.p7_layer3),
    ]);

    // Grounded 4-layer stack (zero tower-vs-road drift!) with exact 1:1 UV registration + full X-key exploded view
    const layerSpecs = [
      {
        name: 'bg',
        tex: texBg,
        z: -2.0,
        explodeZ: -17.0,
        yRest: 0.0,
        overscan: 1.45,
        isBg: true,
        isHeroTower: false,
        sheen: 0.05,
        renderOrder: 0,
      },
      {
        name: 'layer1',
        tex: texL1,
        z: -0.28,
        explodeZ: -8.6,
        yRest: 0.0,
        overscan: 1.0,
        isBg: false,
        isHeroTower: false,
        sheen: 0.08,
        renderOrder: 1,
      },
      {
        name: 'layer2',
        tex: texL2,
        z: 0.0,
        explodeZ: 0.4,
        yRest: 0.0,
        overscan: 1.0,
        isBg: false,
        isHeroTower: true,
        sheen: 0.14,
        renderOrder: 4,
      },
      {
        name: 'layer3',
        tex: texL3,
        z: Z_LAYER3,
        explodeZ: EXPLODE_Z_LAYER3,
        yRest: 0.0,
        overscan: OVERSCAN_LAYER3,
        isBg: false,
        isHeroTower: false,
        sheen: 0.10,
        renderOrder: 6,
      },
    ];

    layers = layerSpecs.map((spec) => {
      const scaleAtTele = (D_TELE - spec.z) / D_TELE;
      const w = REF_WIDTH * scaleAtTele * spec.overscan;
      const h = REF_HEIGHT * scaleAtTele * spec.overscan;
      const geom = new THREE.PlaneGeometry(w, h);
      const mat = createDepthLayerMaterial(spec.tex, {
        isBg: spec.isBg,
        isHeroTower: spec.isHeroTower,
        overscan: spec.overscan,
        sheen: spec.sheen,
      });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(0, spec.yRest, spec.z);
      mesh.renderOrder = spec.renderOrder;
      rootGroup.add(mesh);
      return { ...spec, mesh, mat };
    });
  } else {
    // Seamless single-plate fallback if multi-layer assets are not embedded
    const panoTex = await loadTextureFromDataUri(assets.p7_guomao_pano);
    const panoGeom = new THREE.PlaneGeometry(FALLBACK_W, FALLBACK_H, 96, 54);
    fallbackUniforms = {
      uMap: { value: panoTex },
      uRelief: { value: 0.0 },
      uPointer: { value: new THREE.Vector2(0.5, 0.5) },
      uAlertFlash: { value: 0.0 },
      uSageTone: { value: 0.0 },
    };
    const panoMat = new THREE.ShaderMaterial({
      uniforms: fallbackUniforms,
      vertexShader: `
        uniform sampler2D uMap;
        uniform float uRelief;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 col = texture2D(uMap, uv).rgb;
          float cityMask = 1.0 - smoothstep(0.56, 0.84, uv.y);
          float lum = dot(col, vec3(0.299, 0.587, 0.114));
          float depthRamp = (0.42 - uv.y) * 0.72;
          float elev = (depthRamp + lum * 0.58 * cityMask) * uRelief;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position + vec3(0.0, 0.0, elev), 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform vec2 uPointer;
        uniform float uAlertFlash;
        uniform float uSageTone;
        varying vec2 vUv;
        ${SHARED_P7_GRADING_GLSL}
        void main() {
          vec3 base = texture2D(uMap, vUv).rgb;
          vec3 col = applyP7Twilight(base, vUv, vUv, 0.5, 0.35, uAlertFlash, uSageTone, uPointer, 0.075, 0.0);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
    });
    const panoMesh = new THREE.Mesh(panoGeom, panoMat);
    panoMesh.renderOrder = 0;
    rootGroup.add(panoMesh);
  }

  // Z-interleaved navigation groups:
  // - `detourNavGroup` sits physically BETWEEN `p7_layer2` (Z=0) and `p7_layer3` (Z=+3.2),
  //   passing cleanly behind the foreground Huayuan Road overpass & roadside trees!
  // - `mainNavGroup` locks directly onto `p7_layer3`'s foreground plaza & Huayuan Road deck!
  const detourNavGroup = new THREE.Group();
  detourNavGroup.position.z = hasMultiLayers ? Z_DETOUR : 0.90;
  rootGroup.add(detourNavGroup);

  const mainNavGroup = new THREE.Group();
  mainNavGroup.position.z = hasMultiLayers ? Z_LAYER3 : 0.92;
  rootGroup.add(mainNavGroup);

  const ptMain = (u, v) =>
    hasMultiLayers
      ? uvToTeleWorld(u, v, Z_LAYER3, OVERSCAN_LAYER3, 0.08)
      : uvToFallbackWorld(u, v, 0.0);
  const ptDetour = (u, v) =>
    hasMultiLayers ? uvToTeleWorld(u, v, Z_DETOUR, 1.03, 0.0) : uvToFallbackWorld(u, v, 0.0);

  const mainRouteCurve = new THREE.CatmullRomCurve3([
    ptMain(0.528, 0.912),
    ptMain(0.585, 0.946),
    ptMain(0.648, 0.942),
    ptMain(0.715, 0.868),
    ptMain(0.794, 0.774),
    ptMain(0.872, 0.684),
    ptMain(0.948, 0.598),
  ]);

  const detourRouteCurve = new THREE.CatmullRomCurve3([
    ptDetour(0.708, 0.872),
    ptDetour(0.752, 0.782),
    ptDetour(0.808, 0.704),
    ptDetour(0.882, 0.630),
    ptDetour(0.958, 0.572),
  ]);

  // Z-interleaved sage-teal detour ribbon (renderOrder 5 = behind p7_layer3's renderOrder 6!)
  const detourRibbonMat = createPulseRibbonMaterial(0x62cfaf);
  const detourRibbonMesh = new THREE.Mesh(
    buildRibbonGeometry(detourRouteCurve, 48, 0.23),
    detourRibbonMat
  );
  detourRibbonMesh.renderOrder = 5;
  detourNavGroup.add(detourRibbonMesh);

  const detourCoreLineMat = new THREE.LineBasicMaterial({
    color: 0x8be8cc,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  });
  const detourCoreLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(detourRouteCurve.getSpacedPoints(48)),
    detourCoreLineMat
  );
  detourCoreLine.renderOrder = 5;
  detourNavGroup.add(detourCoreLine);

  // Foreground plaza & Huayuan Road main pulse ribbon (renderOrder 7 = right on top of p7_layer3!)
  const mainRibbonMat = createPulseRibbonMaterial(0xe5be7e);
  const mainRibbonMesh = new THREE.Mesh(
    buildRibbonGeometry(mainRouteCurve, 72, 0.24),
    mainRibbonMat
  );
  mainRibbonMesh.renderOrder = 7;
  mainNavGroup.add(mainRibbonMesh);

  const mainCoreLineMat = new THREE.LineBasicMaterial({
    color: 0xf4dca8,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  });
  const mainCoreLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(mainRouteCurve.getSpacedPoints(72)),
    mainCoreLineMat
  );
  mainCoreLine.renderOrder = 8;
  mainNavGroup.add(mainCoreLine);

  // Soft navigator beacon gliding along the active route
  const goldHaloTex = makeSoftBeaconTexture(229, 190, 126);
  const sageHaloTex = makeSoftBeaconTexture(98, 207, 175);
  const alertHaloTex = makeSoftBeaconTexture(232, 100, 90);

  const beaconGroup = new THREE.Group();
  rootGroup.add(beaconGroup);

  const beaconHaloMat = new THREE.SpriteMaterial({
    map: goldHaloTex,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  });
  const beaconHalo = new THREE.Sprite(beaconHaloMat);
  beaconHalo.scale.set(1.65, 1.65, 1);
  beaconHalo.renderOrder = 10;
  beaconGroup.add(beaconHalo);

  const beaconCoreMat = new THREE.MeshBasicMaterial({
    color: 0xf8f3e8,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    depthTest: false,
  });
  const beaconCore = new THREE.Mesh(new THREE.CircleGeometry(0.11, 24), beaconCoreMat);
  beaconCore.renderOrder = 11;
  beaconGroup.add(beaconCore);

  const beaconRingMat = new THREE.MeshBasicMaterial({
    color: 0xe5be7e,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
    depthTest: false,
  });
  const beaconRing = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.0, 48), beaconRingMat);
  beaconRing.renderOrder = 10;
  beaconGroup.add(beaconRing);

  // Conflict blockage node locked on Huayuan Road (briefly flashes muted vermilion on step 3/4)
  const conflictGroup = new THREE.Group();
  conflictGroup.position.copy(ptMain(0.794, 0.774));
  conflictGroup.position.z += 0.04;
  mainNavGroup.add(conflictGroup);

  const conflictHaloMat = new THREE.SpriteMaterial({
    map: alertHaloTex,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  });
  const conflictHalo = new THREE.Sprite(conflictHaloMat);
  conflictHalo.scale.set(1.85, 1.85, 1);
  conflictHalo.renderOrder = 10;
  conflictGroup.add(conflictHalo);

  const conflictRingMat = new THREE.MeshBasicMaterial({
    color: 0xe8645a,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
    depthTest: false,
  });
  const conflictRing = new THREE.Mesh(new THREE.RingGeometry(0.93, 1.0, 48), conflictRingMat);
  conflictRing.renderOrder = 10;
  conflictGroup.add(conflictRing);

  // Subtle flowing guide motes along the active path (skipped in lite mode)
  const moteCount = 26;
  const motePositions = new Float32Array(moteCount * 3);
  const moteProgress = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) moteProgress[i] = i / moteCount;
  const moteGeom = new THREE.BufferGeometry();
  moteGeom.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMat = new THREE.PointsMaterial({
    map: goldHaloTex,
    color: 0xf4dca8,
    size: 0.34,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  });
  const motePoints = new THREE.Points(moteGeom, moteMat);
  motePoints.renderOrder = 9;
  rootGroup.add(motePoints);

  // Detached near-lens elevated rooftop louver & shallow-DOF twilight bokeh (`z = +6.2`, ZERO tower drift!)
  const dWideRef = (HALF_H / Math.tan(THREE.MathUtils.degToRad(FOV_WIDE * 0.5))) * 0.93;
  const nearFrame = createNearLensFrame({
    variant: 'p7',
    refWidth: REF_WIDTH,
    refHeight: REF_HEIGHT,
    zNear: 6.2,
    dWide: dWideRef,
    overscan: 1.16,
    renderOrder: 14,
  });
  rootGroup.add(nearFrame.mesh);

  const cGold = new THREE.Color(0xe5be7e);
  const cSage = new THREE.Color(0x62cfaf);
  const cAlert = new THREE.Color(0xe8645a);
  const cWarmHead = new THREE.Color(0xf6e6c8);
  const cSageHead = new THREE.Color(0xd2faec);
  const cAlertHead = new THREE.Color(0xffccc7);
  const tmpColor = new THREE.Color();
  const tmpHead = new THREE.Color();
  const tmpVec = new THREE.Vector3();

  let animTime = 3.5;
  let exploded = false;
  let explodeMix = 0.0;
  let currentStep = 0;
  let routeProgress = STEP_CONFIGS[0].progress;
  let beaconT = STEP_CONFIGS[0].beaconT;
  let detourMix = STEP_CONFIGS[0].detour;
  let sageMix = STEP_CONFIGS[0].sageMix;
  let alertFlash = 0.0;
  let pulsePhase = 0.0;
  let smoothMx = 0;
  let smoothMy = 0;

  function resetAnimation(instantFinal = false) {
    animTime = instantFinal ? 3.5 : 0;
    exploded = false;
    explodeMix = 0;
  }

  function setAnimTime(sec) {
    animTime = Math.max(0, sec);
  }

  function setExploded(flag, instant = false) {
    exploded = Boolean(flag);
    if (instant) {
      explodeMix = exploded ? 1 : 0;
      animTime = Math.max(animTime, 3.5);
    }
    return exploded;
  }

  function toggleExplode() {
    exploded = !exploded;
    return exploded;
  }

  function setStep(idx, instant = false) {
    const clamped = Math.max(0, Math.min(5, Math.round(Number(idx) || 0)));
    const changed = clamped !== currentStep;
    currentStep = clamped;
    const cfg = STEP_CONFIGS[currentStep];

    if (instant) {
      routeProgress = cfg.progress;
      beaconT = cfg.beaconT;
      detourMix = cfg.detour;
      sageMix = cfg.sageMix;
      alertFlash = currentStep === 3 ? 0.28 : currentStep === 4 ? 0.16 : 0.0;
    } else if (changed && (currentStep === 3 || currentStep === 4)) {
      alertFlash = currentStep === 3 ? 1.0 : 0.78;
    } else if (currentStep < 3) {
      alertFlash = 0.0;
    }
  }

  function update(dt, elapsed, pointer = { nx: 0, ny: 0 }, opts = {}, journeyOffset = 0) {
    const reduced = Boolean(opts.reducedMotion);
    const lite = Boolean(opts.lite);
    const cfg = STEP_CONFIGS[currentStep];

    if (!opts.freezeAnimTime) {
      if (reduced) {
        animTime = 3.5;
        routeProgress = cfg.progress;
        beaconT = cfg.beaconT;
        detourMix = cfg.detour;
        sageMix = cfg.sageMix;
        alertFlash = currentStep === 3 ? 0.24 : currentStep === 4 ? 0.14 : 0.0;
      } else {
        animTime += dt;
        const lerpRate = Math.min(1, dt * 4.5);
        routeProgress += (cfg.progress - routeProgress) * lerpRate;
        beaconT += (cfg.beaconT - beaconT) * lerpRate;
        detourMix += (cfg.detour - detourMix) * lerpRate;
        sageMix += (cfg.sageMix - sageMix) * lerpRate;
        if (alertFlash > 0.001) {
          alertFlash = Math.max(0, alertFlash - dt * 0.72);
        }
        pulsePhase = (pulsePhase + dt * cfg.speed) % 1.0;
      }
    } else {
      routeProgress = cfg.progress;
      beaconT = cfg.beaconT;
      detourMix = cfg.detour;
      sageMix = cfg.sageMix;
    }

    const enterT = easeInOutCubic(THREE.MathUtils.clamp(-journeyOffset, 0, 1));
    const exitT = easeInOutCubic(THREE.MathUtils.clamp(journeyOffset, 0, 1));
    const transit = Math.max(enterT, exitT);
    const calm = 1 - transit;

    const targetExplode = hasMultiLayers && exploded && transit < 0.05 ? 1 : 0;
    if (reduced || opts.freezeAnimTime) {
      explodeMix = targetExplode;
    } else {
      explodeMix += (targetExplode - explodeMix) * Math.min(1, dt * 6.0);
    }

    // Grounded architectural camera glide (zero building drift) + full X-key exploded view
    const dollyRaw = THREE.MathUtils.clamp((animTime - 0.18) / 1.65, 0, 1);
    const dollyT = easeInOutCubic(dollyRaw);

    const arcSurge = Math.sin(THREE.MathUtils.clamp((animTime - 0.24) / 1.85, 0, 1) * Math.PI);
    const arcSettle = easeOutExpo(THREE.MathUtils.clamp((animTime - 0.24) / 2.15, 0, 1));
    const autoYawDeg = reduced ? -0.35 : -(arcSurge * 1.2 + arcSettle * 0.35);
    const autoPitchDeg = reduced ? 0.12 : arcSurge * 0.45 + arcSettle * 0.12;

    const targetFovWide = hasMultiLayers ? FOV_WIDE : 34.0;
    const fovRest = THREE.MathUtils.lerp(hasMultiLayers ? FOV_TELE : 14.0, targetFovWide, dollyT);
    const fov = THREE.MathUtils.lerp(fovRest, 34.0, exitT);
    const dRest = (HALF_H / Math.tan(THREE.MathUtils.degToRad(fov * 0.5))) * 0.93;
    let d = THREE.MathUtils.lerp(dRest, dRest * 0.94, enterT);
    d = THREE.MathUtils.lerp(d, dRest * 0.90, exitT);

    const pointerScale = reduced ? 0 : dollyT * calm;
    const targetMx = THREE.MathUtils.clamp(pointer.nx || 0, -1, 1) * pointerScale;
    const targetMy = THREE.MathUtils.clamp(pointer.ny || 0, -1, 1) * pointerScale;
    smoothMx += (targetMx - smoothMx) * Math.min(1, dt * 4.8);
    smoothMy += (targetMy - smoothMy) * Math.min(1, dt * 4.8);

    const breathAmt = reduced ? 0 : dollyT * (1 - explodeMix * 0.65) * calm;
    const orbitYaw = THREE.MathUtils.degToRad(
      autoYawDeg * (1 - explodeMix) * calm +
        smoothMx * (hasMultiLayers ? 1.6 : 1.5) -
        explodeMix * 24.0 +
        Math.sin(elapsed * 0.33) * 0.22 * breathAmt
    );
    const orbitPitch = THREE.MathUtils.degToRad(
      autoPitchDeg * (1 - explodeMix) * calm -
        smoothMy * 1.0 +
        explodeMix * 5.5 +
        enterT * 0.6
    );

    const distFinal = d + explodeMix * 15.5;
    const lookX = THREE.MathUtils.lerp(explodeMix * 1.4, 1.1, exitT) - enterT * 0.6;
    const lookY = THREE.MathUtils.lerp(explodeMix * -0.25, 0.3, exitT);

    camera.fov = fov;
    camera.position.set(
      lookX + Math.sin(orbitYaw) * Math.cos(orbitPitch) * distFinal,
      lookY + Math.sin(orbitPitch) * distFinal,
      Math.cos(orbitYaw) * Math.cos(orbitPitch) * distFinal
    );
    camera.lookAt(lookX, lookY, 0);
    camera.updateProjectionMatrix();

    // Update detached z-near rooftop architectural framing & bokeh parallax
    nearFrame.update(dollyT, smoothMx, smoothMy, explodeMix, calm, reduced);

    // Sync 4-layer Nano Banana 3 depth planes (or fallback relief)
    let layer3Z = Z_LAYER3;
    if (hasMultiLayers) {
      for (const lay of layers) {
        let lz = THREE.MathUtils.lerp(lay.z, lay.explodeZ, explodeMix);
        const ly = THREE.MathUtils.lerp(lay.yRest, 0.0, explodeMix);
        if (enterT > 0.001) {
          if (lay.name === 'layer3') lz -= enterT * 2.2;
          else if (lay.name === 'layer1') lz += enterT * 0.8;
        }
        if (exitT > 0.001) {
          if (lay.name === 'layer3') lz += exitT * 1.6;
        }
        lay.mesh.position.set(0, ly, lz);
        if (lay.name === 'layer3') layer3Z = lz;

        lay.mat.uniforms.uPointer.value.set(0.5 + smoothMx * 0.4, 0.5 - smoothMy * 0.4);
        lay.mat.uniforms.uAlertFlash.value = alertFlash * calm;
        lay.mat.uniforms.uSageTone.value = sageMix * calm;
        lay.mat.uniforms.uFrameGuide.value = explodeMix;
        lay.mat.uniforms.uExplodeMix.value = explodeMix;
        lay.mat.uniforms.uOpacity.value = 1.0;
      }
      mainNavGroup.position.z = layer3Z;
      detourNavGroup.position.z =
        THREE.MathUtils.lerp(Z_DETOUR, EXPLODE_Z_DETOUR, explodeMix) - enterT * 1.0;
    } else if (fallbackUniforms) {
      fallbackUniforms.uRelief.value = dollyT * 0.95;
      fallbackUniforms.uPointer.value.set(0.5 + smoothMx * 0.4, 0.5 - smoothMy * 0.4);
      fallbackUniforms.uAlertFlash.value = alertFlash * calm;
      fallbackUniforms.uSageTone.value = sageMix * calm;
    }

    const transitFade = 1 - THREE.MathUtils.smoothstep(transit, 0.08, 0.55);
    const revealAlpha =
      THREE.MathUtils.smoothstep(dollyT, 0.18, 0.85) * transitFade * (1 - explodeMix * 0.32);

    // Ribbon colors: champagne-gold -> sage-teal recovery, transiently flashed muted vermilion on conflict
    tmpColor.copy(cGold).lerp(cSage, sageMix).lerp(cAlert, alertFlash * 0.88);
    tmpHead.copy(cWarmHead).lerp(cSageHead, sageMix).lerp(cAlertHead, alertFlash * 0.85);

    mainRibbonMat.uniforms.uColor.value.copy(tmpColor);
    mainRibbonMat.uniforms.uHeadColor.value.copy(tmpHead);
    mainRibbonMat.uniforms.uProgress.value = routeProgress;
    mainRibbonMat.uniforms.uPulseHead.value = reduced
      ? Math.min(routeProgress * 0.85, 0.92)
      : pulsePhase * routeProgress;
    mainRibbonMat.uniforms.uOpacity.value = (0.78 - detourMix * 0.34) * revealAlpha;
    mainRibbonMat.uniforms.uTime.value = reduced ? 0 : elapsed;

    mainCoreLineMat.color.copy(tmpHead);
    mainCoreLineMat.opacity = (0.36 - detourMix * 0.16) * revealAlpha;

    // Z-interleaved detour branch emerges cleanly in sage-teal during steps 3-5
    detourRibbonMat.uniforms.uColor.value.copy(cSage).lerp(cAlert, alertFlash * 0.65);
    detourRibbonMat.uniforms.uHeadColor.value.copy(cSageHead).lerp(cAlertHead, alertFlash * 0.55);
    detourRibbonMat.uniforms.uProgress.value = Math.min(1.0, detourMix * 1.15);
    detourRibbonMat.uniforms.uPulseHead.value = reduced ? 0.62 : (pulsePhase * 1.1) % 1.0;
    detourRibbonMat.uniforms.uOpacity.value = detourMix * 0.86 * revealAlpha;
    detourRibbonMat.uniforms.uTime.value = reduced ? 0 : elapsed;
    detourRibbonMesh.visible = detourMix > 0.02 && revealAlpha > 0.02;

    detourCoreLineMat.color.copy(cSageHead).lerp(cAlertHead, alertFlash * 0.5);
    detourCoreLineMat.opacity = detourMix * 0.42 * revealAlpha;
    detourCoreLine.visible = detourRibbonMesh.visible;

    // Glide navigator beacon smoothly along main deck or Z-interleaved detour branch
    const onDetour = detourMix > 0.55 && beaconT > 0.45;
    if (onDetour) {
      const localT = THREE.MathUtils.clamp((beaconT - 0.45) / 0.55, 0, 1);
      detourRouteCurve.getPointAt(localT, tmpVec);
      beaconGroup.position.set(tmpVec.x, tmpVec.y, detourNavGroup.position.z + 0.06);
    } else {
      mainRouteCurve.getPointAt(THREE.MathUtils.clamp(beaconT, 0, 1), tmpVec);
      beaconGroup.position.set(tmpVec.x, tmpVec.y, mainNavGroup.position.z + 0.14);
    }

    beaconHaloMat.map =
      alertFlash > 0.45 ? alertHaloTex : sageMix > 0.55 ? sageHaloTex : goldHaloTex;
    beaconHaloMat.opacity = 0.72 * revealAlpha;
    beaconCoreMat.opacity = 0.96 * revealAlpha;
    beaconRingMat.color.copy(tmpColor);

    if (!reduced && revealAlpha > 0.05) {
      const cyc = (elapsed * 0.58) % 1;
      const sc = 0.32 + cyc * 1.35;
      beaconRing.visible = true;
      beaconRing.scale.set(sc, sc, 1);
      beaconRingMat.opacity = (1 - cyc) * 0.48 * revealAlpha;
    } else {
      beaconRing.visible = revealAlpha > 0.05;
      beaconRing.scale.set(0.68, 0.68, 1);
      beaconRingMat.opacity = 0.30 * revealAlpha;
    }

    // Conflict pin pulse on main road during step 3/4
    const showConflict =
      (alertFlash > 0.04 || currentStep === 3 || currentStep === 4) && revealAlpha > 0.05;
    conflictGroup.visible = showConflict;
    if (showConflict) {
      const residual = currentStep === 3 || currentStep === 4 ? 0.34 : 0.0;
      const intensity = Math.max(alertFlash, residual);
      conflictHaloMat.opacity = intensity * 0.65 * revealAlpha;
      const cCyc = reduced ? 0.42 : (elapsed * 0.72) % 1;
      const cSc = 0.35 + cCyc * 1.45;
      conflictRing.scale.set(cSc, cSc, 1);
      conflictRingMat.opacity = (1 - cCyc) * intensity * 0.52 * revealAlpha;
    }

    // Subtle flowing guide motes along the active path (skipped in lite mode)
    motePoints.visible = !lite && revealAlpha > 0.1;
    if (motePoints.visible) {
      const posAttr = moteGeom.getAttribute('position');
      const spd = reduced ? 0 : cfg.speed * 0.45;
      const useDetour = detourMix > 0.65;
      const activeCurve = useDetour ? detourRouteCurve : mainRouteCurve;
      const baseZ = useDetour ? detourNavGroup.position.z + 0.04 : mainNavGroup.position.z + 0.12;
      const maxSpan = useDetour ? Math.max(0.1, detourMix) : Math.max(0.12, routeProgress);
      for (let i = 0; i < moteCount; i++) {
        moteProgress[i] = (moteProgress[i] + dt * spd) % 1;
        activeCurve.getPointAt(moteProgress[i] * maxSpan, tmpVec);
        posAttr.setXYZ(i, tmpVec.x, tmpVec.y, baseZ);
      }
      posAttr.needsUpdate = true;
      moteMat.color.copy(tmpHead);
      moteMat.opacity = 0.46 * revealAlpha;
    }
  }

  return {
    scene,
    camera,
    resetAnimation,
    setAnimTime,
    setExploded,
    toggleExplode,
    isExploded: () => exploded,
    setStep,
    update,
  };
}
