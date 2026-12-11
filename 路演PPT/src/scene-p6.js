/**
 * Scene 6 - 18:40 Scarce-Table Causal Swap & Counterfactual Proof (`国贸360街角近景`):
 * - TRUE 5-Layer Google Flow Nano Banana 3 RGBA Depth Stack:
 *     `p6_bg`     (Z = -4.5, ext 1.48)      : Twilight residential & glass office towers + clean wet granite plaza
 *     `p6_layer1` (Z = 0.0, LOCKED HERO)    : Guomao 360 corner podium, faceted cladding, colonnade & storefronts
 *     `p6_layer2` (Z = +0.02 rest / +2.6 explode): Isolated curved LED media wall, `◆ 新田 360 广场` & signage
 *                                                  (coplanar at rest for 0px ghosting; strategy-graded independently!)
 *     `p6_layer3` (Z = +1.7)                : Mid-foreground bronze plaza sculpture, bench planters & bollards
 *     `p6_layer4` (Z = +3.0)                : Closest foreground walking pedestrians across wet granite plaza
 * - Hitchcock Vertigo Dolly Zoom (`FOV 5.0° -> 39.0°`) + automatic 3D orbital arc + Exploded View (`X` key)
 * - Calm obsidian veil across left/center for >10:1 Swiss causal swap diagram & counterfactual UI legibility
 * - Subtle slanting fine rain streaks + 3-mode atmospheric shift (`greedy` | `mcmf` | `counterfactual`)
 * - Seamless fallback to `assets.p6_guomao_corner` if multi-layer assets are not present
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

const MODE_KEYS = ['greedy', 'mcmf', 'counterfactual'];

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

function modeToTargetVec3(key) {
  switch (key) {
    case 'greedy':
      return new THREE.Vector3(1, 0, 0);
    case 'counterfactual':
      return new THREE.Vector3(0, 0, 1);
    case 'mcmf':
    default:
      return new THREE.Vector3(0, 1, 0);
  }
}

const SHARED_P6_GRADING_GLSL = `
  vec3 applyP6Atmosphere(
    vec3 raw,
    vec2 screenUv,
    vec2 texUv,
    float isLedLayer,
    float isWetPlaza,
    vec3 modes,
    float time,
    float rippleScale,
    vec2 pointer,
    float sheenStrength,
    float frameGuide
  ) {
    float wGreedy  = modes.x;
    float wMcmf    = modes.y;
    float wCounter = modes.z;

    float lum = dot(raw, vec3(0.299, 0.587, 0.114));
    float maxC = max(raw.r, max(raw.g, raw.b));
    float minC = min(raw.r, min(raw.g, raw.b));
    float chroma = maxC - minC;

    vec3 obsidian  = vec3(0.005, 0.007, 0.014);
    vec3 champagne = vec3(0.78, 0.52, 0.21);
    vec3 vermilion = vec3(0.80, 0.13, 0.10);
    vec3 sageTeal  = vec3(0.12, 0.62, 0.42);

    // Detect neon magenta/cyan LED glare in linear space
    float neonMask = smoothstep(0.06, 0.30, chroma) * smoothstep(0.05, 0.28, raw.b);
    float warmSignMask = smoothstep(0.06, 0.32, lum) * smoothstep(0.03, 0.22, raw.r - raw.b * 0.72);

    vec3 base;
    if (isLedLayer > 0.5) {
      // Isolated curved LED media wall + warm architectural signage (新田 360 广场)
      float waveShimmer = 0.90 + 0.10 * sin(texUv.x * 16.0 - time * 1.4 + texUv.y * 8.0);
      vec3 ledMcmf    = mix(vec3(0.014, 0.025, 0.042), mix(champagne, sageTeal, 0.52), smoothstep(0.04, 0.55, lum)) * 0.62 * waveShimmer;
      vec3 ledGreedy  = mix(vec3(0.022, 0.012, 0.016), mix(vermilion, champagne, 0.25), smoothstep(0.04, 0.55, lum)) * 0.60 * waveShimmer;
      vec3 ledCounter = mix(vec3(0.016, 0.009, 0.012), vermilion, smoothstep(0.03, 0.50, lum)) * (0.64 * (0.78 + 0.22 * sin(time * 2.9)));
      vec3 ledGraded  = ledGreedy * wGreedy + ledMcmf * wMcmf + ledCounter * wCounter;

      vec3 signSoft = raw * vec3(1.06, 1.03, 0.98);
      signSoft = mix(signSoft, signSoft * vec3(1.06, 1.00, 0.92), warmSignMask);
      base = mix(signSoft, ledGraded, clamp(neonMask * 0.85 + (1.0 - warmSignMask) * 0.26, 0.0, 0.92));
    } else {
      // Crisp, luminous architectural twilight grading preserving podium, bronze sculpture & pedestrian detail
      vec3 midnightSlate = vec3(lum) * vec3(0.84, 0.90, 1.02);
      base = mix(raw, midnightSlate, clamp(0.14 + neonMask * 0.34, 0.0, 0.62));
      base *= vec3(1.10, 1.12, 1.16);
    }

    float wetMask = isWetPlaza * smoothstep(0.36, 0.22, texUv.y) * smoothstep(0.0, 0.05, texUv.y);
    float rightMargin = smoothstep(0.48, 0.96, screenUv.x);
    float kArcade = (screenUv.y - 0.34) / 0.14;
    float arcadeBand = exp(-(kArcade * kArcade)) * smoothstep(0.46, 0.90, screenUv.x);
    float plazaWetRight = wetMask * smoothstep(0.36, 0.92, screenUv.x);

    float glintSeed = max(0.0, sin(texUv.x * 74.0 + time * 1.5) * sin(texUv.y * 96.0 - time * 2.1));
    float g2 = glintSeed * glintSeed;
    float wetGlint = g2 * g2 * g2 * plazaWetRight * rippleScale;

    // 1. Greedy: restrained cool-slate with subtle vermilion rim on wet plaza only
    vec3 greedyCol = base * vec3(1.00, 0.96, 0.96);
    float tensionBreath = 0.82 + 0.18 * sin(time * 1.9);
    greedyCol += vermilion * plazaWetRight * 0.08 * tensionBreath;

    // 2. MCMF: pure crisp neutral twilight (zero yellow wash / zero polka-dot glint)
    vec3 mcmfCol = base;
    mcmfCol += sageTeal * plazaWetRight * 0.05;

    // 3. Counterfactual: focused architectural contrast with subtle vermilion wet reflection
    vec3 counterCol = base * vec3(0.92, 0.92, 0.96);
    float alertPulse = 0.68 + 0.32 * sin(time * 3.1);
    counterCol += vermilion * plazaWetRight * 0.11 * alertPulse;

    vec3 col =
      greedyCol  * wGreedy +
      mcmfCol    * wMcmf +
      counterCol * wCounter;

    // Tight left-half reading veil strictly behind compact swap diagram (frees right "新田 360 广场" LED 100%!)
    float leftCenterCalm = smoothstep(0.49, 0.08, screenUv.x) * 0.44 + smoothstep(0.36, 0.0, screenUv.x) * 0.18;
    float topQuiet = smoothstep(0.88, 1.03, screenUv.y) * 0.14;
    float bottomQuiet = smoothstep(0.08, -0.04, screenUv.y) * 0.10;
    float veilAmt = clamp(leftCenterCalm + topQuiet + bottomQuiet + wCounter * 0.03, 0.0, 0.62) * (1.0 - frameGuide * 0.82);
    col = mix(col, obsidian, veilAmt);

    return col;
  }
`;

function createDepthLayerMaterial(texture, {
  isBg = false,
  isLedLayer = false,
  isWetPlaza = false,
  uvExt = 1.0,
  clampMode = 0, // 0 = exact [0,1] discard outside, 2 = clamp right+top edges (podium), 3 = clamp all 4 edges (bg)
  sheen = 0.06,
}) {
  return new THREE.ShaderMaterial({
    transparent: !isBg,
    depthWrite: isBg,
    side: THREE.FrontSide,
    uniforms: {
      uMap: { value: texture },
      uTime: { value: 0.0 },
      uRippleScale: { value: 1.0 },
      uPointer: { value: new THREE.Vector2(0.5, 0.5) },
      uModes: { value: new THREE.Vector3(0, 1, 0) },
      uUvExt: { value: uvExt },
      uClampMode: { value: clampMode },
      uIsLedLayer: { value: isLedLayer ? 1.0 : 0.0 },
      uIsWetPlaza: { value: isWetPlaza ? 1.0 : 0.0 },
      uSheen: { value: sheen },
      uFrameGuide: { value: 0.0 },
      uOpacity: { value: 1.0 },
    },
    vertexShader: `
      uniform float uUvExt;
      varying vec2 vUv;
      varying vec4 vClipPos;
      void main() {
        vUv = (uv - 0.5) * uUvExt + 0.5;
        vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vClipPos = clip;
        gl_Position = clip;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uTime;
      uniform float uRippleScale;
      uniform vec2 uPointer;
      uniform vec3 uModes;
      uniform float uClampMode;
      uniform float uIsLedLayer;
      uniform float uIsWetPlaza;
      uniform float uSheen;
      uniform float uFrameGuide;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec4 vClipPos;

      ${SHARED_P6_GRADING_GLSL}

      void main() {
        vec2 rawUv = vUv;
        float outside = max(max(-rawUv.x, rawUv.x - 1.0), max(-rawUv.y, rawUv.y - 1.0));
        // Cleanly clip overscan margins in Exploded View so every plate is a crisp [0,1] architectural slice
        if (outside > 0.0 && uFrameGuide > 0.08) discard;
        float overscanFade = outside > 0.0 ? (1.0 - smoothstep(0.0, 0.08, uFrameGuide)) : 1.0;

        vec2 uv = rawUv;
        if (uClampMode < 0.5) {
          if (outside > 0.0) discard;
        } else if (uClampMode < 2.5) {
          // Clamp top & right edges cleanly for HERO podium (touches x=1920 & y=0)
          if (uv.x < 0.0 || uv.y < 0.0) discard;
          uv = min(uv, vec2(0.998, 0.998));
        } else {
          uv = clamp(uv, 0.002, 0.998);
        }

        vec2 sampleUv = uv;
        if (uIsWetPlaza > 0.5 && uRippleScale > 0.01 && uv.y < 0.36) {
          float wetMask = smoothstep(0.36, 0.24, uv.y) * smoothstep(0.0, 0.05, uv.y);
          float wave = sin(uv.y * 145.0 - uTime * 2.0 + uv.x * 18.0) * 0.00095 * wetMask * uRippleScale;
          sampleUv.x = clamp(uv.x + wave, 0.002, 0.998);
        }

        vec4 tex = texture2D(uMap, sampleUv);
        if (tex.a < 0.015) discard;

        vec2 screenUv = (vClipPos.xy / max(0.001, vClipPos.w)) * 0.5 + 0.5;
        vec3 col = applyP6Atmosphere(
          tex.rgb,
          screenUv,
          uv,
          uIsLedLayer,
          uIsWetPlaza,
          uModes,
          uTime,
          uRippleScale,
          uPointer,
          uSheen,
          uFrameGuide
        );

        if (uFrameGuide > 0.01 && outside <= 0.0) {
          float edge = max(
            smoothstep(0.0045, 0.0, min(rawUv.x, 1.0 - rawUv.x)),
            smoothstep(0.008, 0.0, min(rawUv.y, 1.0 - rawUv.y))
          );
          col = mix(col, vec3(0.92, 0.88, 0.80), edge * uFrameGuide * 0.52);
        }

        if (outside > 0.0) {
          col = mix(vec3(0.005, 0.007, 0.014), col, overscanFade);
        }

        gl_FragColor = vec4(col, tex.a * overscanFade * uOpacity);
        #include <colorspace_fragment>
      }
    `,
  });
}

function createSinglePlateFallbackMaterial(texture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uTime: { value: 0.0 },
      uRippleScale: { value: 1.0 },
      uPointer: { value: new THREE.Vector2(0.5, 0.5) },
      uModes: { value: new THREE.Vector3(0, 1, 0) },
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
      uniform float uTime;
      uniform float uRippleScale;
      uniform vec2 uPointer;
      uniform vec3 uModes;
      varying vec2 vUv;
      varying vec4 vClipPos;

      ${SHARED_P6_GRADING_GLSL}

      void main() {
        vec2 uv = vUv;
        if (uRippleScale > 0.01 && uv.y < 0.36) {
          float wetMask = smoothstep(0.36, 0.24, uv.y) * smoothstep(0.0, 0.05, uv.y);
          float wave = sin(uv.y * 145.0 - uTime * 2.0 + uv.x * 18.0) * 0.0010 * wetMask * uRippleScale;
          uv.x = clamp(uv.x + wave, 0.001, 0.999);
        }
        vec3 raw = texture2D(uMap, uv).rgb;
        vec2 screenUv = (vClipPos.xy / max(0.001, vClipPos.w)) * 0.5 + 0.5;
        vec3 col = applyP6Atmosphere(raw, screenUv, uv, 0.0, 1.0, uModes, uTime, uRippleScale, uPointer, 0.055, 0.0);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

export async function createP6Scene(assets) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x080a0f);

  const camera = new THREE.PerspectiveCamera(FOV_TELE, ASPECT, 0.5, 900);
  camera.position.set(0, 0, D_TELE);
  camera.lookAt(0, 0, 0);

  const stageGroup = new THREE.Group();
  scene.add(stageGroup);

  const hasMultiLayer = Boolean(
    assets.p6_bg && assets.p6_layer1 && assets.p6_layer2 && assets.p6_layer3 && assets.p6_layer4
  );

  const layers = [];
  let fallbackMat = null;

  if (hasMultiLayer) {
    const [texBg, texL1, texL2, texL3, texL4] = await Promise.all([
      loadTextureFromDataUri(assets.p6_bg),
      loadTextureFromDataUri(assets.p6_layer1),
      loadTextureFromDataUri(assets.p6_layer2),
      loadTextureFromDataUri(assets.p6_layer3),
      loadTextureFromDataUri(assets.p6_layer4),
    ]);

    // Rock-solid grounded 5-Layer Plaza Stack (pedestrians, bronze sculpture & podium planted on wet granite!)
    const layerSpecs = [
      {
        name: 'bg',
        tex: texBg,
        z: -0.55,
        explodeZ: -16.5,
        overscan: 1.25,
        uvExt: 1.25,
        clampMode: 3,
        isBg: true,
        isLedLayer: false,
        isWetPlaza: true,
        sheen: 0.05,
        renderOrder: 0,
      },
      {
        name: 'layer1',
        tex: texL1,
        z: 0.0,
        explodeZ: -4.2,
        overscan: 1.08,
        uvExt: 1.08,
        clampMode: 2,
        isBg: false,
        isLedLayer: false,
        isWetPlaza: false,
        sheen: 0.09,
        renderOrder: 1,
      },
      {
        name: 'layer2',
        tex: texL2,
        z: 0.01,
        explodeZ: 2.8,
        overscan: 1.0,
        uvExt: 1.0,
        clampMode: 0,
        isBg: false,
        isLedLayer: true,
        isWetPlaza: false,
        sheen: 0.08,
        renderOrder: 2,
      },
      {
        name: 'layer3',
        tex: texL3,
        z: 0.32,
        explodeZ: 8.2,
        overscan: 1.0,
        uvExt: 1.0,
        clampMode: 0,
        isBg: false,
        isLedLayer: false,
        isWetPlaza: false,
        sheen: 0.16,
        renderOrder: 3,
      },
      {
        name: 'layer4',
        tex: texL4,
        z: 0.62,
        explodeZ: 13.0,
        overscan: 1.0,
        uvExt: 1.0,
        clampMode: 0,
        isBg: false,
        isLedLayer: false,
        isWetPlaza: false,
        sheen: 0.20,
        renderOrder: 4,
      },
    ];

    for (const spec of layerSpecs) {
      const scaleAtTele = (D_TELE - spec.z) / D_TELE;
      const w = REF_WIDTH * scaleAtTele * spec.overscan;
      const h = REF_HEIGHT * scaleAtTele * spec.overscan;
      const geom = new THREE.PlaneGeometry(w, h);
      const mat = createDepthLayerMaterial(spec.tex, {
        isBg: spec.isBg,
        isLedLayer: spec.isLedLayer,
        isWetPlaza: spec.isWetPlaza,
        uvExt: spec.uvExt,
        clampMode: spec.clampMode,
        sheen: spec.sheen,
      });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(0, 0, spec.z);
      mesh.renderOrder = spec.renderOrder;
      stageGroup.add(mesh);
      layers.push({ ...spec, mesh, mat });
    }
  } else {
    const cornerTex = await loadTextureFromDataUri(assets.p6_guomao_corner);
    fallbackMat = createSinglePlateFallbackMaterial(cornerTex);
    const planeMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(REF_WIDTH * 1.18, REF_HEIGHT * 1.18),
      fallbackMat
    );
    planeMesh.renderOrder = 0;
    stageGroup.add(planeMesh);
  }

  // Subtle fine photographic rain streaks across the dark rain-night street corner
  const rainCount = 340;
  const rainPos = new Float32Array(rainCount * 6);
  const rainSeeds = [];
  for (let i = 0; i < rainCount; i++) {
    rainSeeds.push({
      x: (Math.random() - 0.5) * 42,
      y: (Math.random() - 0.5) * 24,
      z: 1.6 + Math.random() * 11,
      len: 0.52 + Math.random() * 0.52,
      spd: 21 + Math.random() * 11,
    });
  }
  const rainGeom = new THREE.BufferGeometry();
  rainGeom.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xcbd8ea,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeom, rainMat);
  rainLines.renderOrder = 8;
  stageGroup.add(rainLines);

  // Detached near-lens dark arcade column & shallow-DOF street bokeh (`z = +5.8`, ZERO building drift!)
  const dWideRef = (HALF_H / Math.tan(THREE.MathUtils.degToRad(FOV_WIDE * 0.5))) * 0.94;
  const nearFrame = createNearLensFrame({
    variant: 'p6',
    refWidth: REF_WIDTH,
    refHeight: REF_HEIGHT,
    zNear: 5.8,
    dWide: dWideRef,
    overscan: 1.16,
    renderOrder: 14,
  });
  stageGroup.add(nearFrame.mesh);

  let animTime = 3.5;
  let exploded = false;
  let explodeMix = 0;
  let activeMode = 'mcmf';
  const targetModes = modeToTargetVec3(activeMode);
  const currentModes = targetModes.clone();
  let smoothMx = 0;
  let smoothMy = 0;

  const rainColCalm = new THREE.Color(0xc4d4e6);
  const rainColAlert = new THREE.Color(0xe6c2be);

  function resetAnimation(instant = false) {
    animTime = instant ? 3.5 : 0;
    exploded = false;
    explodeMix = 0;
  }

  function setAnimTime(sec) {
    animTime = Math.max(0, Number(sec) || 0);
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

  function setMode(key, instant = false) {
    const validKey = MODE_KEYS.includes(key) ? key : 'mcmf';
    activeMode = validKey;
    targetModes.copy(modeToTargetVec3(validKey));
    if (instant) {
      currentModes.copy(targetModes);
    }
    return activeMode;
  }

  /**
   * @param {number} journeyOffset signed offset from P6 center:
   *   -1..0 = arriving from P5, 0 = settled on P6, 0..+1 = pushing forward into P7
   */
  function update(dt, elapsed, pointer, opts = {}, journeyOffset = 0) {
    const reduced = Boolean(opts.reducedMotion);
    const lite = Boolean(opts.lite);
    const freeze = Boolean(opts.freezeAnimTime);
    const safeDt = Math.max(0, dt || 0);

    if (!freeze) {
      if (reduced) {
        animTime = 3.5;
        currentModes.copy(targetModes);
      } else {
        animTime += safeDt;
        const blend = Math.min(1, safeDt * 5.4);
        currentModes.lerp(targetModes, blend);
      }
    } else {
      currentModes.copy(targetModes);
    }

    const enterT = easeInOutCubic(THREE.MathUtils.clamp(-journeyOffset, 0, 1));
    const exitT = easeInOutCubic(THREE.MathUtils.clamp(journeyOffset, 0, 1));
    const calm = 1 - Math.max(enterT, exitT);

    const targetExplode = hasMultiLayer && exploded && calm > 0.95 ? 1 : 0;
    explodeMix += (targetExplode - explodeMix) * Math.min(1, safeDt * 6.0);

    const dollyRaw = THREE.MathUtils.clamp((animTime - 0.18) / 1.65, 0, 1);
    const dollyT = easeInOutCubic(dollyRaw);

    // Grounded architectural gimbal poise (zero sliding) + full X-key exploded inspection
    const arcSurge = Math.sin(THREE.MathUtils.clamp((animTime - 0.24) / 1.85, 0, 1) * Math.PI);
    const arcSettle = easeOutExpo(THREE.MathUtils.clamp((animTime - 0.24) / 2.15, 0, 1));
    const autoYawDeg = reduced ? 0.4 : arcSurge * 1.4 + arcSettle * 0.4;
    const autoPitchDeg = reduced ? 0.15 : arcSurge * 0.5 + arcSettle * 0.15;

    const fovRest = THREE.MathUtils.lerp(FOV_TELE, hasMultiLayer ? FOV_WIDE : 34.0, dollyT);
    const fov = THREE.MathUtils.lerp(fovRest, 34.0, exitT);
    const dRest = (HALF_H / Math.tan(THREE.MathUtils.degToRad(fov * 0.5))) * 0.94;
    let d = THREE.MathUtils.lerp(dRest, dRest * 0.94, enterT);
    d = THREE.MathUtils.lerp(d, dRest * 0.90, exitT);

    const pointerScale = reduced ? 0 : dollyT * calm;
    const targetMx = THREE.MathUtils.clamp(pointer?.nx ?? 0, -1, 1) * pointerScale;
    const targetMy = THREE.MathUtils.clamp(pointer?.ny ?? 0, -1, 1) * pointerScale;
    smoothMx += (targetMx - smoothMx) * Math.min(1, safeDt * 4.8);
    smoothMy += (targetMy - smoothMy) * Math.min(1, safeDt * 4.8);

    const breathAmt = reduced ? 0 : dollyT * (1 - explodeMix * 0.6) * calm;
    const yaw = THREE.MathUtils.degToRad(
      autoYawDeg * (1 - explodeMix) * calm +
        smoothMx * 1.8 +
        explodeMix * 24.0 +
        Math.sin(elapsed * 0.34) * 0.25 * breathAmt
    );
    const pitch = THREE.MathUtils.degToRad(
      autoPitchDeg * (1 - explodeMix) * calm -
        smoothMy * 1.0 +
        explodeMix * 5.2 +
        (exitT - enterT) * 0.6
    );

    const distFinal = d + explodeMix * 15.0;
    const lookX = explodeMix * -1.1;
    const lookY = explodeMix * -0.25;

    camera.fov = fov;
    camera.position.set(
      lookX + Math.sin(yaw) * Math.cos(pitch) * distFinal,
      lookY + Math.sin(pitch) * distFinal,
      Math.cos(yaw) * Math.cos(pitch) * distFinal
    );
    camera.lookAt(lookX, lookY, 0);
    camera.updateProjectionMatrix();

    const rippleScale = lite ? 0.0 : (reduced ? 0.25 : 1.0);
    const shaderTime = reduced ? 0.0 : elapsed;
    const ptrX = 0.5 + smoothMx * 0.40;
    const ptrY = 0.5 - smoothMy * 0.40;

    if (hasMultiLayer) {
      for (const lay of layers) {
        let lz = THREE.MathUtils.lerp(lay.z, lay.explodeZ, explodeMix);
        if (enterT > 0.001) {
          if (lay.name === 'layer4') lz -= enterT * 2.2;
          else if (lay.name === 'layer3') lz -= enterT * 1.1;
        } else if (exitT > 0.001) {
          if (lay.name === 'layer4') lz -= exitT * 2.0;
          else if (lay.name === 'layer3') lz -= exitT * 1.0;
        }
        lay.mesh.position.set(0, 0, lz);
        lay.mat.uniforms.uTime.value = shaderTime;
        lay.mat.uniforms.uRippleScale.value = rippleScale;
        lay.mat.uniforms.uPointer.value.set(ptrX, ptrY);
        lay.mat.uniforms.uModes.value.copy(currentModes);
        lay.mat.uniforms.uFrameGuide.value = explodeMix;
        lay.mat.uniforms.uOpacity.value = 1.0;
      }
    } else if (fallbackMat) {
      fallbackMat.uniforms.uTime.value = shaderTime;
      fallbackMat.uniforms.uRippleScale.value = rippleScale;
      fallbackMat.uniforms.uPointer.value.set(ptrX, ptrY);
      fallbackMat.uniforms.uModes.value.copy(currentModes);
    }

    // Update detached z-near foreground portico column & bokeh parallax
    nearFrame.update(dollyT, smoothMx, smoothMy, explodeMix, calm, reduced);

    // Subtle fine rain streaks calibrated to strategy mood (mcmf calmest, counterfactual sharpest)
    const transitFade = 1 - THREE.MathUtils.smoothstep(Math.max(enterT, exitT), 0.10, 0.65);
    rainLines.visible = !lite && transitFade > 0.04 && explodeMix < 0.45;
    if (rainLines.visible) {
      const opacity = (currentModes.y * 0.20 + currentModes.x * 0.27 + currentModes.z * 0.35) * transitFade * (1 - explodeMix * 2.0);
      rainMat.opacity = opacity;
      rainMat.color.copy(rainColCalm).lerp(rainColAlert, currentModes.z * 0.35 + currentModes.x * 0.18);
      const moveScale = reduced ? 0 : 1;
      for (let i = 0; i < rainCount; i++) {
        const s = rainSeeds[i];
        s.y -= s.spd * safeDt * moveScale;
        s.x -= s.spd * 0.14 * safeDt * moveScale;
        if (s.y < -12) {
          s.y = 12 + Math.random() * 2.5;
          s.x = (Math.random() - 0.5) * 42;
        }
        const idx = i * 6;
        rainPos[idx + 0] = s.x;
        rainPos[idx + 1] = s.y;
        rainPos[idx + 2] = s.z;
        rainPos[idx + 3] = s.x + s.len * 0.14;
        rainPos[idx + 4] = s.y + s.len;
        rainPos[idx + 5] = s.z;
      }
      rainGeom.getAttribute('position').needsUpdate = true;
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
    setMode,
    update,
  };
}
