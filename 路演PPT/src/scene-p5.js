/**
 * Scene 5 - 3D Stratified Topology & 4-Event Live Stress Drill (`交通银行雨后倒影`):
 * - TRUE 5-Layer Google Flow Nano Banana 3 RGBA Depth Stack + Live Rippling Wet-Granite Reflection:
 *     `p5_bg`     (Z = -10.5, overscan 1.98) : Blue-hour twilight sky & distant horizon skyline
 *     `p5_layer1` (Z = -1.8, edge-ext 1.28)  : Full-width wet granite plaza + flanking avenues & crosswalk
 *     `p5_layer2` (Z = -1.1, right-ext 1.14) : Right-side brick buildings & distant towers (pixel-cutout tree mask)
 *     [Live Mirrored Reflection of `p5_layer4` + `p5_layer2` at Z = -0.08]: real-time rippled wet-granite reflection
 *     `p5_layer4` (Z = 0.0, LOCKED HERO)     : Bank of Communications Clock Tower (`交通银行钟楼`)
 *     `p5_layer3` (Z = +3.2, right-ext 1.08) : Foreground streetlamps, roadside tree, median railing & oncoming cars
 * - Hitchcock Vertigo Dolly Zoom (`FOV 5.0° -> 42.0°`) + automatic 3D orbital reveal + Exploded View (`X` key)
 * - Smooth 4-event live atmospheric presets (`drizzle` | `jhClosure` | `metroPulse` | `mallClosing`)
 * - Seamless fallback to `assets.p5_reflection` if multi-layer assets are not present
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

const EVENT_KEYS = ['drizzle', 'jhClosure', 'metroPulse', 'mallClosing'];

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

function eventToTargetVec4(key) {
  switch (key) {
    case 'jhClosure':
      return new THREE.Vector4(0, 1, 0, 0);
    case 'metroPulse':
      return new THREE.Vector4(0, 0, 1, 0);
    case 'mallClosing':
      return new THREE.Vector4(0, 0, 0, 1);
    case 'drizzle':
    default:
      return new THREE.Vector4(1, 0, 0, 0);
  }
}

const SHARED_EVENT_GRADING_GLSL = `
  vec3 applyP5Atmosphere(
    vec3 base,
    vec2 screenUv,
    vec2 texUv,
    float isSky,
    float isWetPlaza,
    vec4 events,
    float time,
    float rippleScale,
    vec2 pointer,
    float sheenStrength,
    float frameGuide
  ) {
    float wDrizzle = events.x;
    float wClosure = events.y;
    float wMetro   = events.z;
    float wClosing = events.w;

    float lum = dot(base, vec3(0.299, 0.587, 0.114));
    float skyMask = max(isSky * smoothstep(0.47, 0.88, texUv.y), smoothstep(0.55, 0.94, screenUv.y) * isSky);
    float wetMask = isWetPlaza * smoothstep(0.51, 0.42, texUv.y) * smoothstep(0.0, 0.06, texUv.y);
    float warmColMask = smoothstep(0.22, 0.60, lum) * smoothstep(0.06, 0.38, base.r - base.b * 0.62);

    vec3 obsidian  = vec3(0.005, 0.007, 0.014);
    vec3 champagne = vec3(0.78, 0.52, 0.21);
    vec3 vermilion = vec3(0.80, 0.13, 0.10);
    vec3 sageTeal  = vec3(0.12, 0.62, 0.42);

    vec3 lifted = base * 1.10;

    // 1. Drizzle: crisp cool silver-blue rain twilight (clean photographic wet surface, zero polka-dot artifacts)
    vec3 drizzleCol = lifted * mix(vec3(0.96, 1.00, 1.08), vec3(0.88, 0.94, 1.06), skyMask);

    // 2. jhClosure: clear slate twilight + muted vermilion barrier pulse on lower-right horizon & wet reflection
    vec3 closureCol = lifted * mix(vec3(0.94, 0.96, 1.04), vec3(0.80, 0.86, 0.98), skyMask);
    vec2 barrierDelta = (screenUv - vec2(0.88, 0.47)) * vec2(1.0, 4.4);
    float barrierHorizon = exp(-dot(barrierDelta, barrierDelta) * 5.2);
    vec2 reflectDelta = (screenUv - vec2(0.87, 0.33)) * vec2(1.0, 2.2);
    float barrierReflect = exp(-dot(reflectDelta, reflectDelta) * 4.2) * wetMask;
    float pulseWave = 0.68 + 0.32 * sin(time * 2.5);
    float kHoriz = (screenUv.y - 0.475) / 0.012;
    float horizonLine = exp(-(kHoriz * kHoriz)) * smoothstep(0.68, 0.92, screenUv.x);
    closureCol += vermilion * (barrierHorizon * 0.24 + horizonLine * 0.18 + barrierReflect * 0.14) * pulseWave;

    // 3. metroPulse: crisp arrival shimmer along flanking roadways
    vec3 metroCol = lifted;
    float rightRoad = smoothstep(0.73, 0.94, screenUv.x) * smoothstep(0.54, 0.06, screenUv.y);
    float leftRoadEdge = smoothstep(0.36, 0.18, screenUv.x) * smoothstep(0.06, 0.24, screenUv.x) * smoothstep(0.50, 0.08, screenUv.y);
    float roadSurgeWave = 0.55 + 0.45 * sin(screenUv.y * 24.0 + time * 3.0 - screenUv.x * 7.5);
    float kPlaza = (screenUv.y - 0.47) / 0.045;
    float plazaHorizonGlow = exp(-(kPlaza * kPlaza)) * smoothstep(0.56, 0.96, screenUv.x);
    metroCol += champagne * (
      (rightRoad * roadSurgeWave * 0.12 + leftRoadEdge * roadSurgeWave * 0.06) * max(isWetPlaza, 0.35) +
      plazaHorizonGlow * 0.10
    );

    // 4. mallClosing: cool twilight night-economy with restrained sage-teal accent
    vec3 closingCol = lifted * mix(vec3(0.92, 0.97, 1.04), vec3(0.74, 0.82, 0.96), skyMask);
    float sageSweep = smoothstep(0.40, 0.92, screenUv.x) * wetMask;
    float sageRipple = 0.62 + 0.38 * sin(screenUv.x * 11.0 - time * 0.9 + screenUv.y * 18.0);
    float kTeal = (screenUv.y - 0.48) / 0.055;
    float distantTeal = exp(-(kTeal * kTeal)) * smoothstep(0.62, 0.98, screenUv.x);
    closingCol += sageTeal * (sageSweep * sageRipple * 0.10 + distantTeal * 0.09);

    vec3 col =
      drizzleCol * wDrizzle +
      closureCol * wClosure +
      metroCol   * wMetro +
      closingCol * wClosing;

    // Localized left-column reading feather + subtle left horizon urban-haze blend (softens empty left void cleanly!)
    float leftCore = smoothstep(0.36, 0.00, screenUv.x);
    float leftFeather = smoothstep(0.44, 0.02, screenUv.x);
    float leftHorizonBlend = smoothstep(0.38, 0.05, screenUv.x) * exp(-pow((screenUv.y - 0.49) / 0.08, 2.0)) * 0.28;
    float topQuiet = smoothstep(0.88, 1.04, screenUv.y) * 0.14;
    float bottomQuiet = smoothstep(0.10, -0.04, screenUv.y) * 0.12;
    float veilAmt = clamp(leftFeather * 0.36 + leftCore * 0.20 + leftHorizonBlend + topQuiet + bottomQuiet, 0.0, 0.62) * (1.0 - frameGuide * 0.80);
    col = mix(col, obsidian, veilAmt);

    return col;
  }
`;

function createDepthLayerMaterial(texture, {
  isBg = false,
  isSky = false,
  isWetPlaza = false,
  uvExt = 1.0,
  clampMode = 0, // 0 = exact [0,1] discard outside, 1 = clamp bottom+left+right (plaza), 2 = clamp right edge only
  sheen = 0.09,
  treeCutoutTex = null,
}) {
  return new THREE.ShaderMaterial({
    transparent: !isBg,
    depthWrite: isBg,
    side: THREE.FrontSide,
    uniforms: {
      uMap: { value: texture },
      uCutoutMap: { value: treeCutoutTex || texture },
      uHasCutout: { value: treeCutoutTex ? 1.0 : 0.0 },
      uTime: { value: 0.0 },
      uRippleScale: { value: 1.0 },
      uPointer: { value: new THREE.Vector2(0.5, 0.5) },
      uEvents: { value: new THREE.Vector4(1, 0, 0, 0) },
      uUvExt: { value: uvExt },
      uClampMode: { value: clampMode },
      uIsSky: { value: isSky ? 1.0 : 0.0 },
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
      uniform sampler2D uCutoutMap;
      uniform float uHasCutout;
      uniform float uTime;
      uniform float uRippleScale;
      uniform vec2 uPointer;
      uniform vec4 uEvents;
      uniform float uClampMode;
      uniform float uIsSky;
      uniform float uIsWetPlaza;
      uniform float uSheen;
      uniform float uFrameGuide;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec4 vClipPos;

      ${SHARED_EVENT_GRADING_GLSL}

      void main() {
        vec2 rawUv = vUv;
        float outside = max(max(-rawUv.x, rawUv.x - 1.0), max(-rawUv.y, rawUv.y - 1.0));
        // Cleanly clip overscan margins in Exploded View so every plate is a crisp [0,1] architectural slice
        if (outside > 0.0 && uFrameGuide > 0.08) discard;
        float overscanFade = outside > 0.0 ? (1.0 - smoothstep(0.0, 0.08, uFrameGuide)) : 1.0;

        vec2 uv = rawUv;
        if (uClampMode < 0.5) {
          if (outside > 0.0) discard;
        } else if (uClampMode < 1.5) {
          if (uv.y > 1.0) discard;
          uv = clamp(uv, 0.002, 0.998);
        } else {
          if (uv.x < 0.0 || uv.y < 0.0 || uv.y > 1.0) discard;
          uv.x = min(uv.x, 0.998);
        }

        // Subtle horizontal micro-ripple distortion on wet granite plaza (layer1)
        vec2 sampleUv = uv;
        if (uIsWetPlaza > 0.5 && uRippleScale > 0.01 && uv.y < 0.48) {
          float wetMask = smoothstep(0.48, 0.41, uv.y) * smoothstep(0.0, 0.05, uv.y);
          float amp = (0.0009 + uEvents.x * 0.0006 + uEvents.z * 0.0003) * uRippleScale;
          float w1 = sin(uv.y * 168.0 - uTime * 2.15 + uv.x * 15.0);
          float w2 = sin(uv.y * 96.0 + uTime * 1.40 - uv.x * 23.0) * 0.52;
          sampleUv.x = clamp(uv.x + (w1 + w2) * amp * wetMask, 0.002, 0.998);
        }

        vec4 tex = texture2D(uMap, sampleUv);
        if (tex.a < 0.015) discard;

        // Pixel-exact cutout of duplicate roadside tree silhouette in layer2 (owned by foreground layer3!)
        // Preserves left brick buildings (u < 0.758), warm tree ground spotlight (v < 0.402), and far-right skyline!
        float alpha = tex.a;
        if (uHasCutout > 0.5 && uv.x > 0.756 && uv.x < 0.888 && uv.y > 0.402 && uv.y < 0.625) {
          vec2 px = vec2(2.4 / 1920.0, 2.4 / 1080.0);
          float m0 = texture2D(uCutoutMap, uv).a;
          float m1 = texture2D(uCutoutMap, clamp(uv + vec2( px.x,  0.0), 0.001, 0.999)).a;
          float m2 = texture2D(uCutoutMap, clamp(uv + vec2(-px.x,  0.0), 0.001, 0.999)).a;
          float m3 = texture2D(uCutoutMap, clamp(uv + vec2( 0.0,  px.y), 0.001, 0.999)).a;
          float m4 = texture2D(uCutoutMap, clamp(uv + vec2( 0.0, -px.y), 0.001, 0.999)).a;
          float treeMask = max(m0, max(max(m1, m2), max(m3, m4)));
          float edgeY = smoothstep(0.402, 0.412, uv.y);
          alpha *= (1.0 - smoothstep(0.10, 0.45, treeMask) * edgeY * (1.0 - uFrameGuide));
          if (alpha < 0.015) discard;
        }

        vec2 screenUv = (vClipPos.xy / max(0.001, vClipPos.w)) * 0.5 + 0.5;
        vec3 col = applyP5Atmosphere(
          tex.rgb,
          screenUv,
          uv,
          uIsSky,
          uIsWetPlaza,
          uEvents,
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

        gl_FragColor = vec4(col, alpha * overscanFade * uOpacity);
        #include <colorspace_fragment>
      }
    `,
  });
}

function createLiveMirrorReflectionMaterial(texBank, texRightBuildings) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uBank: { value: texBank },
      uSide: { value: texRightBuildings },
      uTime: { value: 0.0 },
      uRippleScale: { value: 1.0 },
      uPointer: { value: new THREE.Vector2(0.5, 0.5) },
      uEvents: { value: new THREE.Vector4(1, 0, 0, 0) },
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
      uniform sampler2D uBank;
      uniform sampler2D uSide;
      uniform float uTime;
      uniform float uRippleScale;
      uniform vec2 uPointer;
      uniform vec4 uEvents;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec4 vClipPos;

      ${SHARED_EVENT_GRADING_GLSL}

      vec4 sampleSoftMirror(sampler2D tex, vec2 uv, float spreadY, float spreadX) {
        vec4 c = texture2D(tex, uv) * 0.34;
        c += texture2D(tex, clamp(uv + vec2( spreadX,  0.0), 0.002, 0.998)) * 0.14;
        c += texture2D(tex, clamp(uv + vec2(-spreadX,  0.0), 0.002, 0.998)) * 0.14;
        c += texture2D(tex, clamp(uv + vec2( 0.0,  spreadY), 0.002, 0.998)) * 0.19;
        c += texture2D(tex, clamp(uv + vec2( 0.0, -spreadY), 0.002, 0.998)) * 0.19;
        return c;
      }

      void main() {
        // Exact architectural base contour of Bank of Communications (0.493 center, gentle V-perspective corners)
        float mirrorY = 0.493 + max(0.0, 0.41 - vUv.x) * 0.42 + max(0.0, vUv.x - 0.60) * 0.14;
        if (vUv.y > mirrorY + 0.004 || vUv.y < 0.04) discard;

        // Restrict mirror to wet granite plaza corridor (safely inside left/right granite curbs even at 42° FOV)
        float plazaXMask = smoothstep(0.33, 0.375, vUv.x) * smoothstep(0.815, 0.755, vUv.x);
        if (plazaXMask < 0.01) discard;

        float distDown = max(0.0, mirrorY - vUv.y);
        // Perspective foreshortening (~1.12x) maps reflected clock face naturally near vUv.y ~ 0.10
        float srcY = mirrorY + distDown * 1.12;
        if (srcY > 0.985) discard;

        // Live horizontal wet-granite ripples growing organically with distance from the building base
        float rippleGrow = smoothstep(0.0, 0.06, distDown);
        float amp = (0.0016 + uEvents.x * 0.0012 + uEvents.z * 0.0005) * (0.45 + distDown * 2.2) * rippleGrow * max(0.25, uRippleScale);
        float wave1 = sin(vUv.y * 175.0 - uTime * 2.25 + vUv.x * 16.0);
        float wave2 = sin(vUv.y * 94.0 + uTime * 1.45 - vUv.x * 24.0) * 0.55;
        float wave3 = sin(vUv.y * 260.0 - uTime * 3.1 + vUv.x * 9.0) * 0.25;
        float dx = (wave1 + wave2 + wave3) * amp;

        vec2 srcUv = vec2(clamp(vUv.x + dx, 0.002, 0.998), clamp(srcY, 0.002, 0.998));

        // Fresnel brushed-granite optical blur increases with distance from reflection seam
        float blurY = (0.0022 + distDown * 0.016);
        float blurX = (0.0012 + distDown * 0.006);

        vec4 bankRef = sampleSoftMirror(uBank, srcUv, blurY, blurX);
        // Subtle reflection of right-side warm brown brick buildings on right plaza
        vec4 sideRef = vec4(0.0);
        if (vUv.x > 0.64 && vUv.x < 0.80 && distDown < 0.24) {
          float sideSrcY = 0.502 + distDown * 1.05;
          if (sideSrcY < 0.69) {
            sideRef = sampleSoftMirror(uSide, vec2(clamp(vUv.x + dx * 0.85, 0.002, 0.998), sideSrcY), blurY, blurX);
            sideRef.a *= smoothstep(0.79, 0.73, vUv.x) * smoothstep(0.24, 0.04, distDown) * 0.58;
          }
        }

        // Composite bank reflection over right-side building reflection
        float outA = bankRef.a + sideRef.a * (1.0 - bankRef.a);
        if (outA < 0.02) discard;
        vec3 refRgb = (bankRef.rgb * bankRef.a + sideRef.rgb * sideRef.a * (1.0 - bankRef.a)) / max(0.001, outA);

        // Realistic wet granite reflection falloff & luminous column boost
        float lum = dot(refRgb, vec3(0.299, 0.587, 0.114));
        float seamContact = smoothstep(mirrorY + 0.003, mirrorY - 0.012, vUv.y);
        float depthFade = smoothstep(0.05, 0.36, vUv.y);
        float fresnelAlpha = outA * plazaXMask * seamContact * (0.28 + depthFade * 0.42) * (0.68 + smoothstep(0.18, 0.65, lum) * 0.52);

        // Subtle horizontal water-shimmer banding across reflected gold columns
        float shimmerBand = 0.88 + 0.12 * sin(vUv.y * 135.0 - uTime * 2.0 + vUv.x * 12.0);
        refRgb *= vec3(0.96, 0.92, 0.90) * shimmerBand;

        vec2 screenUv = (vClipPos.xy / max(0.001, vClipPos.w)) * 0.5 + 0.5;
        vec3 graded = applyP5Atmosphere(
          refRgb,
          screenUv,
          vUv,
          0.0,
          1.0,
          uEvents,
          uTime,
          uRippleScale,
          uPointer,
          0.06,
          0.0
        );

        gl_FragColor = vec4(graded, clamp(fresnelAlpha, 0.0, 0.78) * uOpacity);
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
      uEvents: { value: new THREE.Vector4(1, 0, 0, 0) },
      uOverscan: { value: 1.18 },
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
      uniform vec4 uEvents;
      varying vec2 vUv;
      varying vec4 vClipPos;

      ${SHARED_EVENT_GRADING_GLSL}

      void main() {
        vec2 uv = vUv;
        if (uRippleScale > 0.01 && uv.y < 0.48) {
          float wetMask = smoothstep(0.48, 0.41, uv.y) * smoothstep(0.0, 0.06, uv.y);
          float amp = (0.00115 + uEvents.x * 0.00085 + uEvents.z * 0.00035) * uRippleScale;
          float w1 = sin(uv.y * 168.0 - uTime * 2.15 + uv.x * 15.0);
          float w2 = sin(uv.y * 96.0 + uTime * 1.40 - uv.x * 23.0) * 0.52;
          uv.x = clamp(uv.x + (w1 + w2) * amp * wetMask, 0.001, 0.999);
        }
        vec3 base = texture2D(uMap, uv).rgb;
        vec2 screenUv = (vClipPos.xy / max(0.001, vClipPos.w)) * 0.5 + 0.5;
        vec3 col = applyP5Atmosphere(base, screenUv, uv, 1.0, 1.0, uEvents, uTime, uRippleScale, uPointer, 0.07, 0.0);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

export async function createP5Scene(assets) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x080a0f);

  const camera = new THREE.PerspectiveCamera(FOV_TELE, ASPECT, 0.5, 900);
  camera.position.set(0, 0, D_TELE);
  camera.lookAt(0, 0, 0);

  const stageGroup = new THREE.Group();
  scene.add(stageGroup);

  const hasMultiLayer = Boolean(
    assets.p5_bg && assets.p5_layer1 && assets.p5_layer2 && assets.p5_layer3 && assets.p5_layer4
  );

  const layers = [];
  let reflectLayer = null;
  let fallbackMat = null;

  if (hasMultiLayer) {
    const [texBg, texL1, texL2, texL3, texL4] = await Promise.all([
      loadTextureFromDataUri(assets.p5_bg),
      loadTextureFromDataUri(assets.p5_layer1),
      loadTextureFromDataUri(assets.p5_layer2),
      loadTextureFromDataUri(assets.p5_layer3),
      loadTextureFromDataUri(assets.p5_layer4),
    ]);

    // True Hitchcock Vertigo Lock-Plane Stack (back -> front):
    // p5_bg (-10.5) -> p5_layer1 wet plaza (-1.8) -> p5_layer2 right buildings (-1.1)
    // -> [live mirrored reflection at -0.08] -> p5_layer4 HERO Bank Clock Tower LOCKED at (0.0)
    // -> p5_layer3 foreground tree, streetlamps & oncoming cars (+3.2)
    const layerSpecs = [
      {
        name: 'bg',
        tex: texBg,
        z: -3.2,
        explodeZ: -17.5,
        overscan: 1.55,
        uvExt: 1.0,
        clampMode: 0,
        isBg: true,
        isSky: true,
        isWetPlaza: false,
        sheen: 0.05,
        treeCutoutTex: null,
        renderOrder: 0,
      },
      {
        name: 'layer1',
        tex: texL1,
        z: -0.22,
        explodeZ: -9.0,
        overscan: 1.18,
        uvExt: 1.18,
        clampMode: 1,
        isBg: false,
        isSky: false,
        isWetPlaza: true,
        sheen: 0.08,
        treeCutoutTex: null,
        renderOrder: 1,
      },
      {
        name: 'layer2',
        tex: texL2,
        z: -0.10,
        explodeZ: -4.4,
        overscan: 1.12,
        uvExt: 1.12,
        clampMode: 2,
        isBg: false,
        isSky: false,
        isWetPlaza: false,
        sheen: 0.10,
        treeCutoutTex: texL3,
        renderOrder: 2,
      },
      {
        name: 'layer4',
        tex: texL4,
        z: 0.0,
        explodeZ: 2.6,
        overscan: 1.0,
        uvExt: 1.0,
        clampMode: 0,
        isBg: false,
        isSky: false,
        isWetPlaza: false,
        sheen: 0.14,
        treeCutoutTex: null,
        renderOrder: 4,
      },
      {
        name: 'layer3',
        tex: texL3,
        z: 0.55,
        explodeZ: 12.2,
        overscan: 1.08,
        uvExt: 1.08,
        clampMode: 2,
        isBg: false,
        isSky: false,
        isWetPlaza: false,
        sheen: 0.18,
        treeCutoutTex: null,
        renderOrder: 5,
      },
    ];

    for (const spec of layerSpecs) {
      const scaleAtTele = (D_TELE - spec.z) / D_TELE;
      const w = REF_WIDTH * scaleAtTele * spec.overscan;
      const h = REF_HEIGHT * scaleAtTele * spec.overscan;
      const geom = new THREE.PlaneGeometry(w, h);
      const mat = createDepthLayerMaterial(spec.tex, {
        isBg: spec.isBg,
        isSky: spec.isSky,
        isWetPlaza: spec.isWetPlaza,
        uvExt: spec.uvExt,
        clampMode: spec.clampMode,
        sheen: spec.sheen,
        treeCutoutTex: spec.treeCutoutTex,
      });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(0, 0, spec.z);
      mesh.renderOrder = spec.renderOrder;
      stageGroup.add(mesh);
      layers.push({ ...spec, mesh, mat });
    }

    // Live rippling wet-granite mirror reflection locked directly beneath HERO Bank Clock Tower (Z = -0.02)
    const refZ = -0.02;
    const refScale = (D_TELE - refZ) / D_TELE;
    const refGeom = new THREE.PlaneGeometry(REF_WIDTH * refScale, REF_HEIGHT * refScale);
    const refMat = createLiveMirrorReflectionMaterial(texL4, texL2);
    const refMesh = new THREE.Mesh(refGeom, refMat);
    refMesh.position.set(0, 0, refZ);
    refMesh.renderOrder = 3;
    // 03:24 plates already carry the physically rendered 3D wet-granite reflection of the bank,
    // so the synthetic mirror stays hidden to avoid a doubled reflection.
    refMesh.visible = false;
    stageGroup.add(refMesh);
    reflectLayer = { z: refZ, explodeZ: -1.8, mesh: refMesh, mat: refMat };
  } else {
    const reflectionTex = await loadTextureFromDataUri(assets.p5_reflection);
    fallbackMat = createSinglePlateFallbackMaterial(reflectionTex);
    const planeMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(REF_WIDTH * 1.18, REF_HEIGHT * 1.18),
      fallbackMat
    );
    planeMesh.renderOrder = 0;
    stageGroup.add(planeMesh);
  }

  // Subtle slanting fine silver rain streaks (active in drizzle, light mist in jhClosure)
  const rainCount = 360;
  const rainPos = new Float32Array(rainCount * 6);
  const rainSeeds = [];
  for (let i = 0; i < rainCount; i++) {
    rainSeeds.push({
      x: (Math.random() - 0.5) * 42,
      y: (Math.random() - 0.5) * 24,
      z: 1.6 + Math.random() * 11,
      len: 0.55 + Math.random() * 0.55,
      spd: 20 + Math.random() * 11,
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

  // Delicate ambient event motes along right roadway / night-economy horizon (metroPulse & mallClosing)
  const moteCount = 44;
  const motePos = new Float32Array(moteCount * 3);
  const moteProg = new Float32Array(moteCount);
  const moteLane = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    moteProg[i] = i / moteCount;
    moteLane[i] = (Math.random() - 0.5) * 2.0;
  }
  const moteGeom = new THREE.BufferGeometry();
  moteGeom.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xebd19d,
    size: 0.13,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const surgeMotes = new THREE.Points(moteGeom, moteMat);
  surgeMotes.renderOrder = 6;
  stageGroup.add(surgeMotes);

  // Detached near-lens architectural rain-canopy framing & shallow-DOF bokeh (`z = +6.0`, ZERO building drift!)
  const dWideRef = (HALF_H / Math.tan(THREE.MathUtils.degToRad(FOV_WIDE * 0.5))) * 0.96;
  const nearFrame = createNearLensFrame({
    variant: 'p5',
    refWidth: REF_WIDTH,
    refHeight: REF_HEIGHT,
    zNear: 6.0,
    dWide: dWideRef,
    overscan: 1.16,
    renderOrder: 14,
  });
  stageGroup.add(nearFrame.mesh);

  let animTime = 3.5;
  let exploded = false;
  let explodeMix = 0;
  let activeEvent = 'drizzle';
  const targetEvents = eventToTargetVec4(activeEvent);
  const currentEvents = targetEvents.clone();
  let smoothMx = 0;
  let smoothMy = 0;

  const colGold = new THREE.Color(0xf0cd8d);
  const colSage = new THREE.Color(0x6cd8b6);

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

  function setEvent(key, instant = false) {
    const validKey = EVENT_KEYS.includes(key) ? key : 'drizzle';
    activeEvent = validKey;
    targetEvents.copy(eventToTargetVec4(validKey));
    if (instant) {
      currentEvents.copy(targetEvents);
    }
    return activeEvent;
  }

  /**
   * @param {number} journeyOffset signed offset from P5 center:
   *   -1..0 = arriving from P4, 0 = settled on P5, 0..+1 = pushing toward P6
   */
  function update(dt, elapsed, pointer, opts = {}, journeyOffset = 0) {
    const reduced = Boolean(opts.reducedMotion);
    const lite = Boolean(opts.lite);
    const freeze = Boolean(opts.freezeAnimTime);
    const safeDt = Math.max(0, dt || 0);

    if (!freeze) {
      if (reduced) {
        animTime = 3.5;
        currentEvents.copy(targetEvents);
      } else {
        animTime += safeDt;
        const blend = Math.min(1, safeDt * 5.2);
        currentEvents.lerp(targetEvents, blend);
      }
    } else {
      currentEvents.copy(targetEvents);
    }

    const enterT = easeInOutCubic(THREE.MathUtils.clamp(-journeyOffset, 0, 1));
    const exitT = easeInOutCubic(THREE.MathUtils.clamp(journeyOffset, 0, 1));
    const calm = 1 - Math.max(enterT, exitT);

    const targetExplode = hasMultiLayer && exploded && calm > 0.95 ? 1 : 0;
    explodeMix += (targetExplode - explodeMix) * Math.min(1, safeDt * 6.0);

    const dollyRaw = THREE.MathUtils.clamp((animTime - 0.18) / 1.65, 0, 1);
    const dollyT = easeInOutCubic(dollyRaw);

    // Grounded architectural camera poise (zero building/tree sliding across plaza)
    const arcSurge = Math.sin(THREE.MathUtils.clamp((animTime - 0.24) / 1.85, 0, 1) * Math.PI);
    const arcSettle = easeOutExpo(THREE.MathUtils.clamp((animTime - 0.24) / 2.15, 0, 1));
    const autoYawDeg = reduced ? -0.4 : -(arcSurge * 1.4 + arcSettle * 0.4);
    const autoPitchDeg = reduced ? 0.15 : arcSurge * 0.5 + arcSettle * 0.15;

    const fovRest = THREE.MathUtils.lerp(FOV_TELE, hasMultiLayer ? FOV_WIDE : 34.0, dollyT);
    const fov = THREE.MathUtils.lerp(fovRest, 34.0, exitT);
    const dRest = (HALF_H / Math.tan(THREE.MathUtils.degToRad(fov * 0.5))) * 0.96;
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
        smoothMx * 1.8 -
        explodeMix * 24.0 +
        Math.sin(elapsed * 0.34) * 0.25 * breathAmt
    );
    const pitch = THREE.MathUtils.degToRad(
      autoPitchDeg * (1 - explodeMix) * calm -
        smoothMy * 1.1 +
        explodeMix * 5.4 +
        (enterT - exitT) * 0.7
    );

    const distFinal = d + explodeMix * 15.0;
    const lookX = explodeMix * 1.1;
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
        if (enterT > 0.001 && lay.name === 'layer3') {
          lz -= enterT * 2.2;
        } else if (exitT > 0.001 && lay.name === 'layer3') {
          lz -= exitT * 1.8;
        }
        lay.mesh.position.set(0, 0, lz);
        lay.mat.uniforms.uTime.value = shaderTime;
        lay.mat.uniforms.uRippleScale.value = rippleScale;
        lay.mat.uniforms.uPointer.value.set(ptrX, ptrY);
        lay.mat.uniforms.uEvents.value.copy(currentEvents);
        lay.mat.uniforms.uFrameGuide.value = explodeMix;
        lay.mat.uniforms.uOpacity.value = 1.0;
      }

      if (reflectLayer) {
        const refZ = THREE.MathUtils.lerp(reflectLayer.z, reflectLayer.explodeZ, explodeMix);
        reflectLayer.mesh.position.set(0, 0, refZ);
        reflectLayer.mat.uniforms.uTime.value = shaderTime;
        reflectLayer.mat.uniforms.uRippleScale.value = rippleScale;
        reflectLayer.mat.uniforms.uPointer.value.set(ptrX, ptrY);
        reflectLayer.mat.uniforms.uEvents.value.copy(currentEvents);
        reflectLayer.mat.uniforms.uOpacity.value = 1.0 - explodeMix * 0.65;
      }
    } else if (fallbackMat) {
      fallbackMat.uniforms.uTime.value = shaderTime;
      fallbackMat.uniforms.uRippleScale.value = rippleScale;
      fallbackMat.uniforms.uPointer.value.set(ptrX, ptrY);
      fallbackMat.uniforms.uEvents.value.copy(currentEvents);
    }

    // Update detached z-near foreground rain-canopy & shallow-DOF optical bokeh parallax
    nearFrame.update(dollyT, smoothMx, smoothMy, explodeMix, calm, reduced);

    // Subtle slanting silver rain streaks driven mainly by drizzle preset
    const rainStrength = currentEvents.x * 0.34 + currentEvents.y * 0.12;
    const transitFade = 1 - THREE.MathUtils.smoothstep(Math.max(enterT, exitT), 0.10, 0.65);
    rainLines.visible = !lite && rainStrength > 0.02 && transitFade > 0.04 && explodeMix < 0.45;
    if (rainLines.visible) {
      rainMat.opacity = rainStrength * transitFade * (1 - explodeMix * 2.0);
      const moveScale = reduced ? 0 : 1;
      for (let i = 0; i < rainCount; i++) {
        const s = rainSeeds[i];
        s.y -= s.spd * safeDt * moveScale;
        s.x -= s.spd * 0.13 * safeDt * moveScale;
        if (s.y < -12) {
          s.y = 12 + Math.random() * 2.5;
          s.x = (Math.random() - 0.5) * 42;
        }
        const idx = i * 6;
        rainPos[idx + 0] = s.x;
        rainPos[idx + 1] = s.y;
        rainPos[idx + 2] = s.z;
        rainPos[idx + 3] = s.x + s.len * 0.13;
        rainPos[idx + 4] = s.y + s.len;
        rainPos[idx + 5] = s.z;
      }
      rainGeom.getAttribute('position').needsUpdate = true;
    }

    // Subtle flowing gold/sage motes along right roadway during metroPulse & mallClosing
    const surgeWeight = currentEvents.z + currentEvents.w;
    surgeMotes.visible = !lite && !reduced && surgeWeight > 0.06 && transitFade > 0.08 && explodeMix < 0.45;
    if (surgeMotes.visible) {
      const posAttr = moteGeom.getAttribute('position');
      const speed = THREE.MathUtils.lerp(0.06, 0.24, currentEvents.z / Math.max(0.001, surgeWeight));
      moteMat.color.copy(colGold).lerp(colSage, currentEvents.w / Math.max(0.001, surgeWeight));
      moteMat.opacity = (currentEvents.z * 0.42 + currentEvents.w * 0.30) * transitFade * dollyT * (1 - explodeMix * 2.0);

      for (let i = 0; i < moteCount; i++) {
        moteProg[i] = (moteProg[i] + safeDt * speed) % 1;
        const t = moteProg[i];
        const x = THREE.MathUtils.lerp(9.2, 15.8, t) + moteLane[i] * THREE.MathUtils.lerp(0.35, 1.85, t);
        const y = THREE.MathUtils.lerp(-0.4, -8.6, t) + currentEvents.w * Math.sin(elapsed * 0.9 + i) * 0.45;
        const z = THREE.MathUtils.lerp(0.6, 3.2, t);
        posAttr.setXYZ(i, x, y, z);
      }
      posAttr.needsUpdate = true;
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
    setEvent,
    update,
  };
}
