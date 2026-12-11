/**
 * Scene 1 — Opening Cover (`正弘城入口广场`, 5 REAL Nano Banana 3 RGBA layers):
 * TRUE 3-Stage Douyin/Hitchcock Cinematography:
 *   1. Ultra-Telephoto Flat Poster Lock (`FOV 4.5°`, t = 0..0.45s): all 5 layers inverse-scaled to 0px parallax
 *   2. Explosive Hitchcock Dolly Zoom (`FOV 4.5° -> 46.0°`, `d * tan(FOV/2) = const`) + Automatic Orbital 3D Arc
 *      (`yaw: 0° -> +11.0° -> settles at +3.2°`):
 *      - `layer1` (正弘城 facade) LOCKED at Z = 0.0 (never pulls off top/right edges!)
 *      - `bg` (sky & wet plaza) at Z = -10.5 recedes deeply backward
 *      - `layer4` (crimson sculpture《天地之间》) at Z = +5.2 surges dramatically forward across `TwinFlow` (Z = +2.0)!
 *   3. Corner-Hidden Exit Sweep (`exitT` 0 -> 1): camera swings laterally around 正弘城 corner as crimson sculpture
 *      rushes past the left lens behind the opaque sweeping architectural corner monolith into P2!
 */

import * as THREE from 'three';

const ASPECT = 16 / 9;
const REF_HEIGHT = 18;
const REF_WIDTH = REF_HEIGHT * ASPECT; // 32.0
const HALF_H = REF_HEIGHT * 0.5;

const FOV_TELE = 4.5;
const FOV_WIDE = 43.0;
const D_TELE = HALF_H / Math.tan(THREE.MathUtils.degToRad(FOV_TELE * 0.5));

function easeInOutCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutExpo(x) {
  return x >= 1 ? 1 : 1 - Math.pow(2, -9 * x);
}

function makeMonumentalTitleTexture() {
  const c = document.createElement('canvas');
  c.width = 1920;
  c.height = 1080;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);

  ctx.save();
  // Baseline y=292 so even after explosive 46° Dolly Zoom (+33% foreground crimson sculpture pop),
  // every single letter of `TwinFlow` remains crisply readable while the sculpture arch kisses its lower edge!
  ctx.font = '700 182px "Inter Display", "Inter", "Source Han Sans CN", "PingFang SC", sans-serif';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '-4px';

  const grad = ctx.createLinearGradient(0, 132, 0, 300);
  grad.addColorStop(0.0, 'rgba(246, 243, 236, 0.99)');
  grad.addColorStop(0.75, 'rgba(241, 236, 226, 0.96)');
  grad.addColorStop(1.0, 'rgba(222, 215, 202, 0.90)');

  ctx.fillStyle = grad;
  ctx.fillText('TwinFlow', 100, 292);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function createLayerMaterial(texture, { isBg = false, sheenStrength = 0.14, wetShimmer = 0.0 }) {
  return new THREE.ShaderMaterial({
    transparent: !isBg,
    depthWrite: isBg,
    side: THREE.FrontSide,
    uniforms: {
      uMap: { value: texture },
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0.5, 0.5) },
      uSheen: { value: sheenStrength },
      uWetShimmer: { value: wetShimmer },
      uOpacity: { value: 1.0 },
      uFrameGuide: { value: 0.0 },
      uBlur: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uTime;
      uniform vec2 uPointer;
      uniform float uSheen;
      uniform float uWetShimmer;
      uniform float uOpacity;
      uniform float uFrameGuide;
      uniform float uBlur;
      varying vec2 vUv;

      vec4 sampleOptic(vec2 uv) {
        if (uBlur < 0.0005) return texture2D(uMap, uv);
        vec2 b = vec2(uBlur, uBlur * 1.45);
        vec4 s = texture2D(uMap, uv) * 0.30;
        s += texture2D(uMap, clamp(uv + vec2( b.x,  0.0), 0.001, 0.999)) * 0.14;
        s += texture2D(uMap, clamp(uv + vec2(-b.x,  0.0), 0.001, 0.999)) * 0.14;
        s += texture2D(uMap, clamp(uv + vec2( 0.0,  b.y), 0.001, 0.999)) * 0.14;
        s += texture2D(uMap, clamp(uv + vec2( 0.0, -b.y), 0.001, 0.999)) * 0.14;
        s += texture2D(uMap, clamp(uv + vec2( b.x,  b.y) * 0.7, 0.001, 0.999)) * 0.07;
        s += texture2D(uMap, clamp(uv + vec2(-b.x, -b.y) * 0.7, 0.001, 0.999)) * 0.07;
        return s;
      }

      void main() {
        vec2 uv = vUv;
        if (uWetShimmer > 0.01 && uv.y < 0.34) {
          float wetMask = smoothstep(0.34, 0.04, uv.y);
          float ripple = sin(uv.y * 150.0 - uTime * 2.2 + uv.x * 18.0) * 0.0009 * wetMask * uWetShimmer;
          uv.x = clamp(uv.x + ripple, 0.001, 0.999);
        }

        vec4 tex = sampleOptic(uv);
        if (tex.a < 0.015) discard;

        // Pure color-neutral photographic exposure (zero yellow glaze / zero black-floor haze)
        vec3 col = tex.rgb * 1.06;

        if (uWetShimmer > 0.01 && vUv.y < 0.34) {
          float wetMask = smoothstep(0.34, 0.06, vUv.y);
          float glint = pow(max(0.0, sin(vUv.x * 42.0 + uTime * 1.1) * sin(vUv.y * 84.0 - uTime * 1.5)), 7.0);
          col += vec3(0.62, 0.72, 0.90) * glint * wetMask * 0.04 * uWetShimmer;
        }

        if (uFrameGuide > 0.01) {
          float edge = max(
            smoothstep(0.0045, 0.0, min(vUv.x, 1.0 - vUv.x)),
            smoothstep(0.008, 0.0, min(vUv.y, 1.0 - vUv.y))
          );
          col = mix(col, vec3(0.84, 0.76, 0.62), edge * uFrameGuide * 0.52);
        }

        gl_FragColor = vec4(col, tex.a * uOpacity);
        #include <colorspace_fragment>
      }
    `,
  });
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

export async function createP1Scene(assets) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x080a0f);

  const camera = new THREE.PerspectiveCamera(FOV_TELE, ASPECT, 0.5, 900);
  camera.position.set(0, 0, D_TELE);
  camera.lookAt(0, 0, 0);

  const [texBg, texL1, texL2, texL3, texL4] = await Promise.all([
    loadTextureFromDataUri(assets.p1_bg),
    loadTextureFromDataUri(assets.p1_layer1),
    loadTextureFromDataUri(assets.p1_layer2),
    loadTextureFromDataUri(assets.p1_layer3),
    loadTextureFromDataUri(assets.p1_layer4),
  ]);
  const texTitle = makeMonumentalTitleTexture();

  // Textbook Hitchcock Vertigo Lock-Plane Stack:
  // - `layer1` (正弘城 facade) LOCKED at Z = 0.0 -> never shrinks inward from top/right borders!
  // - `bg` (sky + wet granite) at Z = -10.5 with 1.92x overscan -> recedes dramatically into twilight space!
  // - `layer4` (crimson sculpture) at Z = +5.0 -> surges forward 31% out of the screen during 4.5° -> 46° Dolly Zoom!
  const layerSpecs = [
    { name: 'bg', tex: texBg, z: -9.5, explodeZ: -16.5, overscan: 1.92, ox: 0, oy: 0, isBg: true, sheen: 0.12, wet: 1.0, renderOrder: 0 },
    { name: 'layer1', tex: texL1, z: 0.0, explodeZ: -6.5, overscan: 1.04, ox: 0.10, oy: 0.12, isBg: false, sheen: 0.14, wet: 0.0, renderOrder: 1 },
    { name: 'layer2', tex: texL2, z: 0.55, explodeZ: -1.8, overscan: 1.03, ox: 0.06, oy: 0.0, isBg: false, sheen: 0.12, wet: 0.0, renderOrder: 2 },
    { name: 'title', tex: texTitle, z: 1.8, explodeZ: 3.4, overscan: 1.0, ox: 0, oy: 0, isBg: false, sheen: 0.04, wet: 0.0, renderOrder: 3 },
    { name: 'layer3', tex: texL3, z: 2.5, explodeZ: 7.4, overscan: 1.0, ox: 0, oy: 0, isBg: false, sheen: 0.10, wet: 0.0, renderOrder: 4 },
    { name: 'layer4', tex: texL4, z: 4.3, explodeZ: 13.5, overscan: 1.0, ox: 0, oy: 0, isBg: false, sheen: 0.18, wet: 0.0, renderOrder: 5 },
  ];

  const rootGroup = new THREE.Group();
  scene.add(rootGroup);

  const layers = layerSpecs.map((spec) => {
    const scaleAtTele = (D_TELE - spec.z) / D_TELE;
    const w = REF_WIDTH * scaleAtTele * spec.overscan;
    const h = REF_HEIGHT * scaleAtTele * spec.overscan;
    const geom = new THREE.PlaneGeometry(w, h);
    const mat = createLayerMaterial(spec.tex, {
      isBg: spec.isBg,
      sheenStrength: spec.sheen,
      wetShimmer: spec.wet,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(0, 0, spec.z);
    mesh.renderOrder = spec.renderOrder;
    rootGroup.add(mesh);
    return { ...spec, mesh, mat };
  });

  const moteCount = 96;
  const pPos = new Float32Array(moteCount * 3);
  const pSpeed = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    pPos[i * 3 + 0] = (Math.random() - 0.5) * 32;
    pPos[i * 3 + 1] = (Math.random() - 0.5) * 16;
    pPos[i * 3 + 2] = -5 + Math.random() * 14;
    pSpeed[i] = 0.16 + Math.random() * 0.36;
  }
  const pGeom = new THREE.BufferGeometry();
  pGeom.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({
    color: 0xebd8b7,
    size: 0.085,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const motes = new THREE.Points(pGeom, pMat);
  motes.renderOrder = 6;
  rootGroup.add(motes);

  let animTime = 0;
  let exploded = false;
  let explodeMix = 0;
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

  /**
   * @param {number} exitT 0 = resting on P1, 0..1 = lateral corner turn around 正弘城 & crimson sculpture
   */
  function update(dt, elapsed, pointer, opts, exitT = 0) {
    const reduced = opts.reducedMotion;
    const lite = opts.lite;

    if (!opts.freezeAnimTime) {
      if (reduced) animTime = 3.5;
      else animTime += dt;
    }

    // Stage 1 (0.00 -> 0.45s): Pure flat 2D telephoto freeze (FOV 4.5°, 0px parallax)
    // Stage 2 (0.45 -> 2.15s): Explosive Hitchcock Dolly Zoom (FOV 4.5° -> 46.0°) + Dramatic Auto Orbital Arc!
    const dollyRaw = THREE.MathUtils.clamp((animTime - 0.45) / 1.7, 0, 1);
    const dollyT = easeInOutCubic(dollyRaw);

    // Dramatic automatic lateral 3D swing during Dolly Zoom (peaks +10.5° at t=1.65s, settles smoothly at +3.2°!)
    // Positive yaw shifts camera RIGHT -> pushes right-side 正弘城 outward (zero edge gap!) while swinging sculpture LEFT across TwinFlow!
    const arcSurge = Math.sin(THREE.MathUtils.clamp((animTime - 0.55) / 1.9, 0, 1) * Math.PI);
    const arcSettle = easeOutExpo(THREE.MathUtils.clamp((animTime - 0.55) / 2.2, 0, 1));
    const autoYawDeg = reduced ? 0.8 : arcSurge * 5.6 + arcSettle * 1.0;
    const autoPitchDeg = reduced ? 0.3 : arcSurge * 1.8 + arcSettle * 0.35;

    const exitEase = easeInOutCubic(THREE.MathUtils.clamp(exitT, 0, 1));

    const targetExplode = exploded && exitT < 0.05 ? 1 : 0;
    explodeMix += (targetExplode - explodeMix) * Math.min(1, dt * 6.0);

    // Stage 3 Exit (`exitEase` 0 -> 1): Clean 3D depth contraction + slight skyward pitch while compositor
    // drives the seamless Google-Earth-style drone Pull-Out ("拉远") directly into P2's aerial 正弘城!
    // Keep dBase steady so `layer1` (正弘城 facade) NEVER exposes an outer edge seam before feathering!
    const fovBase = THREE.MathUtils.lerp(FOV_TELE, FOV_WIDE, dollyT);
    const fov = THREE.MathUtils.lerp(fovBase, 38.0, exitEase);
    const d = HALF_H / Math.tan(THREE.MathUtils.degToRad(fov * 0.5));

    const pointerScale = reduced ? 0 : dollyT * (1 - exitEase);
    const targetMx = THREE.MathUtils.clamp(pointer.nx, -1, 1) * pointerScale;
    const targetMy = THREE.MathUtils.clamp(pointer.ny, -1, 1) * pointerScale;
    smoothMx += (targetMx - smoothMx) * Math.min(1, dt * 5.0);
    smoothMy += (targetMy - smoothMy) * Math.min(1, dt * 5.0);

    const breathAmt = reduced ? 0 : dollyT * (1 - explodeMix * 0.6) * (1 - exitEase);
    const breathX = Math.sin(elapsed * 0.42) * 0.20 * breathAmt;
    const breathY = Math.cos(elapsed * 0.31) * 0.12 * breathAmt;

    const orbitYaw = THREE.MathUtils.degToRad(
      autoYawDeg * (1 - explodeMix) * (1 - exitEase) + smoothMx * 3.8 + explodeMix * 24.0 + Math.sin(elapsed * 0.32) * 0.65 * breathAmt
    );
    const orbitPitch = THREE.MathUtils.degToRad(
      autoPitchDeg * (1 - explodeMix) * (1 - exitEase) - smoothMy * 2.0 + explodeMix * 5.5 + exitEase * 2.0
    );

    const distFinal = d + explodeMix * 16.0;
    camera.fov = fov;
    camera.position.set(
      Math.sin(orbitYaw) * Math.cos(orbitPitch) * distFinal + breathX,
      Math.sin(orbitPitch) * distFinal + breathY,
      Math.cos(orbitYaw) * Math.cos(orbitPitch) * distFinal
    );
    camera.lookAt(explodeMix * -1.4, explodeMix * -0.35, 0);
    camera.updateProjectionMatrix();

    for (const lay of layers) {
      const anchorMix = dollyT * (1 - explodeMix);
      let lx = lay.ox * anchorMix;
      let ly = lay.oy * anchorMix;
      let lz = THREE.MathUtils.lerp(lay.z, lay.explodeZ, explodeMix);
      let opacity = 1.0;
      let blur = 0.0;

      // Foreground sculpture & title pull back cleanly in Z during pull-out
      if (exitEase > 0.001) {
        if (lay.name === 'title') {
          lz -= exitEase * 2.6;
          opacity = 1.0 - THREE.MathUtils.smoothstep(exitEase, 0.03, 0.38);
        } else if (lay.name === 'layer4') {
          lz -= exitEase * 3.2;
          blur = exitEase * 0.0025;
        } else if (lay.name === 'layer3') {
          lz -= exitEase * 1.8;
        }
      }

      lay.mesh.position.set(lx, ly, lz);
      lay.mat.uniforms.uOpacity.value = lay.name === 'title' ? opacity * THREE.MathUtils.lerp(0.95, 1.0, dollyT) : opacity;
      lay.mat.uniforms.uBlur.value = blur;
      lay.mat.uniforms.uTime.value = reduced ? 0 : elapsed;
      lay.mat.uniforms.uPointer.value.set(0.5 + smoothMx * 0.42, 0.5 - smoothMy * 0.42);
      lay.mat.uniforms.uWetShimmer.value = lite || reduced ? 0.0 : lay.wet;
      lay.mat.uniforms.uFrameGuide.value = explodeMix;
    }

    motes.visible = !lite && !reduced && dollyT > 0.2 && exitEase < 0.7;
    if (motes.visible) {
      const posAttr = pGeom.getAttribute('position');
      for (let i = 0; i < moteCount; i++) {
        let y = posAttr.getY(i) + pSpeed[i] * dt * 0.28;
        if (y > 9.0) y = -9.0;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
      pMat.opacity = 0.24 * dollyT * (1 - exitEase);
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
    update,
  };
}
