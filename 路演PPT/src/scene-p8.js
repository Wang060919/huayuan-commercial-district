/**
 * Scene 8 — Empirical Store Gains & 10-Scenario Sensitivity Matrix (`交通银行钟楼近景`):
 * TRUE 5-Layer Google Flow Nano Banana 3 RGBA Spatial Stack + P1-Grade Hitchcock Dolly Zoom:
 *   - `p8_bg`     (Z = -12.5, explodeZ = -17.5): Deep cobalt-indigo twilight sky
 *   - `p8_layer1` (Z =  -4.2, explodeZ =  -9.5): Flanking streetscape & live reflective wet plaza
 *   - `p8_layer2` (Z =   0.0, explodeZ =  -1.5): HERO LOCK-PLANE — Bank of Communications masonry facade
 *   - [Z-Sandwiched Golden Dust Motes at Z = +1.5] floating between facade and gilded columns!
 *   - `p8_layer3` (Z =  +2.9, explodeZ =  +6.5): Gilded Corinthian colonnade & rooftop illuminated clock dial
 *   - `p8_layer4` (Z =  +5.4, explodeZ = +12.5): Foreground "交通银行" arched portico surging toward lens!
 * Supports `FOV 4.5° -> 46.5°` Dolly Zoom, dramatic automatic orbital reveal, strong mouse parallax,
 * `setView('stores' | 'matrix')`, and `X`-key 5-layer architectural exploded inspection!
 */

import * as THREE from 'three';

const ASPECT = 16 / 9;
const REF_HEIGHT = 18.0;
const REF_WIDTH = REF_HEIGHT * ASPECT; // 32.0
const HALF_H = REF_HEIGHT * 0.5;
const FOV_TELE = 18.0;
const FOV_WIDE = 36.0;
const D_TELE = HALF_H / Math.tan(THREE.MathUtils.degToRad(FOV_TELE * 0.5));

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
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
      resolve(tex);
    };
    img.onerror = reject;
    img.src = uri;
  });
}

function makeSoftMoteTexture() {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(48, 48, 2, 48, 48, 46);
  grad.addColorStop(0.0, 'rgba(246, 224, 178, 0.94)');
  grad.addColorStop(0.32, 'rgba(229, 190, 126, 0.38)');
  grad.addColorStop(1.0, 'rgba(229, 190, 126, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 96, 96);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

function createClockLayerMaterial(texture, { isBg = false, isWetPlaza = false, isColumns = false, overscan = 1.0, sheen = 0.14 }) {
  return new THREE.ShaderMaterial({
    transparent: !isBg,
    depthWrite: isBg,
    side: THREE.FrontSide,
    uniforms: {
      uMap: { value: texture },
      uOverscan: { value: overscan },
      uIsBg: { value: isBg ? 1.0 : 0.0 },
      uIsWetPlaza: { value: isWetPlaza ? 1.0 : 0.0 },
      uIsColumns: { value: isColumns ? 1.0 : 0.0 },
      uViewMix: { value: 0.0 }, // 0 = core store bars, 1 = wider 10-scenario matrix
      uTime: { value: 0.0 },
      uPointer: { value: new THREE.Vector2(0.5, 0.5) },
      uSheen: { value: sheen },
      uFrameGuide: { value: 0.0 },
      uExplodeMix: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec4 vClipPos;
      void main() {
        vUv = uv;
        vClipPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = vClipPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uOverscan;
      uniform float uIsBg;
      uniform float uIsWetPlaza;
      uniform float uIsColumns;
      uniform float uViewMix;
      uniform float uTime;
      uniform vec2 uPointer;
      uniform float uSheen;
      uniform float uFrameGuide;
      uniform float uExplodeMix;
      varying vec2 vUv;
      varying vec4 vClipPos;

      void main() {
        // Exact UV registration: keep photographic image 1:1 aligned; clip overscan cleanly in Exploded View!
        vec2 rawUv = (vUv - 0.5) * uOverscan + 0.5;
        float outOfBounds = max(
          max(-rawUv.x, rawUv.x - 1.0),
          max(-rawUv.y, rawUv.y - 1.0)
        );
        if (outOfBounds > 0.0005 && uFrameGuide > 0.05) discard;
        if (uIsBg < 0.5 && uIsWetPlaza < 0.5 && outOfBounds > 0.001) discard;
        if (uIsWetPlaza > 0.5 && rawUv.y > 1.0) discard;

        vec2 uv = clamp(rawUv, vec2(0.002), vec2(0.998));

        // Gentle live wet-plaza reflection ripple across lower street apron on layer1
        if (uIsWetPlaza > 0.5 && uv.y < 0.24) {
          float wetMask = (1.0 - smoothstep(0.04, 0.24, uv.y)) * (1.0 - uExplodeMix * 0.6);
          float ripple = sin(uv.y * 145.0 - uTime * 2.1 + uv.x * 22.0) * 0.0014 * wetMask;
          uv.x = clamp(uv.x + ripple, 0.002, 0.998);
        }

        vec4 tex = texture2D(uMap, uv);
        if (uIsBg < 0.5 && tex.a < 0.015) discard;

        vec3 col = tex.rgb;
        vec3 obsidian = vec3(0.005, 0.007, 0.014);

        // Pure color-neutral architectural twilight exposure (zero yellow wash / zero column haze)
        col *= mix(1.08, 1.02, uViewMix * 0.35);

        // Smoothly melt any overscan fringe into twilight obsidian (zero clamped-edge streaks!)
        if (outOfBounds > 0.0) {
          float padFade = smoothstep(0.0, 0.035, outOfBounds);
          col = mix(col, obsidian, padFade);
        }

        // Tight left-half obsidian reading veil — keeps the entire right Corinthian colonnade 100% vivid & unobstructed!
        float sx = (vClipPos.x / max(0.0001, vClipPos.w)) * 0.5 + 0.5;
        float veilHi = mix(0.50, 0.59, uViewMix);
        float veilLo = mix(0.28, 0.38, uViewMix);
        float dataVeil = (1.0 - smoothstep(veilLo, veilHi, sx)) * (1.0 - uExplodeMix);
        float veilStr = mix(0.58, 0.68, uViewMix) * (uIsBg > 0.5 ? 1.0 : 0.84);
        col = mix(col, obsidian, dataVeil * veilStr);

        if (uFrameGuide > 0.01 && outOfBounds <= 0.001) {
          float edge = max(
            smoothstep(0.005, 0.0, min(rawUv.x, 1.0 - rawUv.x)),
            smoothstep(0.009, 0.0, min(rawUv.y, 1.0 - rawUv.y))
          );
          col = mix(col, vec3(0.84, 0.72, 0.54), edge * uFrameGuide * 0.52);
        }

        gl_FragColor = vec4(col, uIsBg > 0.5 ? 1.0 : tex.a);
        #include <colorspace_fragment>
      }
    `,
  });
}

export async function createP8Scene(assets) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x080a0f);

  const camera = new THREE.PerspectiveCamera(FOV_TELE, ASPECT, 0.5, 900);
  camera.position.set(0, 0, D_TELE);
  camera.lookAt(0, 0, 0);

  const [texBg, texL1, texL2, texL3, texL4] = await Promise.all([
    loadTextureFromDataUri(assets.p8_bg),
    loadTextureFromDataUri(assets.p8_layer1),
    loadTextureFromDataUri(assets.p8_layer2),
    loadTextureFromDataUri(assets.p8_layer3),
    loadTextureFromDataUri(assets.p8_layer4),
  ]);

  const stageGroup = new THREE.Group();
  scene.add(stageGroup);

  // Rock-solid grounded 5-Layer Classical Clock Tower Stack at rest (zero column/portico drift!) + full X-key Explode
  const layerSpecs = [
    { name: 'bg', tex: texBg, z: -3.2, explodeZ: -17.5, overscan: 1.72, isBg: true, isWetPlaza: false, isColumns: false, sheen: 0.05, renderOrder: 0 },
    { name: 'layer1', tex: texL1, z: -0.35, explodeZ: -9.5, overscan: 1.36, isBg: false, isWetPlaza: true, isColumns: false, sheen: 0.11, renderOrder: 1 },
    { name: 'layer2', tex: texL2, z: 0.0, explodeZ: -1.5, overscan: 1.0, isBg: false, isWetPlaza: false, isColumns: false, sheen: 0.13, renderOrder: 2 },
    { name: 'layer3', tex: texL3, z: 0.16, explodeZ: 6.5, overscan: 1.0, isBg: false, isWetPlaza: false, isColumns: true, sheen: 0.18, renderOrder: 4 },
    { name: 'layer4', tex: texL4, z: 0.34, explodeZ: 12.5, overscan: 1.0, isBg: false, isWetPlaza: false, isColumns: true, sheen: 0.20, renderOrder: 6 },
  ];

  const layers = layerSpecs.map((spec) => {
    const scaleAtTele = (D_TELE - spec.z) / D_TELE;
    const w = REF_WIDTH * scaleAtTele * spec.overscan;
    const h = REF_HEIGHT * scaleAtTele * spec.overscan;
    const geom = new THREE.PlaneGeometry(w, h);
    const mat = createClockLayerMaterial(spec.tex, {
      isBg: spec.isBg,
      isWetPlaza: spec.isWetPlaza,
      isColumns: spec.isColumns,
      overscan: spec.overscan,
      sheen: spec.sheen,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(0, 0, spec.z);
    mesh.renderOrder = spec.renderOrder;
    stageGroup.add(mesh);
    return { ...spec, mesh, mat };
  });

  // Z-sandwiched warm golden dust motes floating BETWEEN masonry (0.0) and Corinthian columns (+2.9)
  const moteTex = makeSoftMoteTexture();
  const moteCount = 36;
  const motePos = new Float32Array(moteCount * 3);
  const moteSeeds = [];
  for (let i = 0; i < moteCount; i++) {
    const seed = {
      x: -2.0 + ((i * 73) % 100) / 100 * 14.5,
      y: -7.5 + ((i * 41) % 100) / 100 * 15.5,
      z: i % 2 === 0 ? 0.55 : 1.15,
      spd: 0.24 + (i % 7) * 0.05,
      phase: i * 1.17,
    };
    moteSeeds.push(seed);
    motePos[i * 3 + 0] = seed.x;
    motePos[i * 3 + 1] = seed.y;
    motePos[i * 3 + 2] = seed.z;
  }
  const moteGeom = new THREE.BufferGeometry();
  moteGeom.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    map: moteTex,
    color: 0xf2d39c,
    size: 0.28,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const motePoints = new THREE.Points(moteGeom, moteMat);
  motePoints.renderOrder = 5;
  stageGroup.add(motePoints);

  let animTime = 3.5;
  let exploded = false;
  let explodeMix = 0;
  let viewTarget = 0.0;
  let viewMix = 0.0;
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

  function setView(key, instant = false) {
    const k = String(key ?? '').toLowerCase();
    const isMatrix =
      key === 1 || k === '1' || k === 'matrix' || k === 'sensitivity' || k === 'sens' || k === 'table';
    viewTarget = isMatrix ? 1.0 : 0.0;
    if (instant) viewMix = viewTarget;
  }

  function update(dt, elapsed, pointer = { nx: 0, ny: 0 }, opts = {}, journeyOffset = 0) {
    const reduced = Boolean(opts.reducedMotion);
    const lite = Boolean(opts.lite);

    if (!opts.freezeAnimTime) {
      if (reduced) {
        animTime = 3.5;
        viewMix = viewTarget;
      } else {
        animTime += dt;
        viewMix += (viewTarget - viewMix) * Math.min(1, dt * 5.2);
      }
    } else {
      viewMix = viewTarget;
    }

    const enterT = easeInOutCubic(THREE.MathUtils.clamp(-journeyOffset, 0, 1));
    const exitT = easeInOutCubic(THREE.MathUtils.clamp(journeyOffset, 0, 1));
    const transit = Math.max(enterT, exitT);
    const calm = 1 - transit;

    const targetExplode = exploded && transit < 0.05 ? 1 : 0;
    explodeMix += (targetExplode - explodeMix) * Math.min(1, dt * 6.0);

    // Grounded architectural poise + full X-key exploded inspection
    const dollyRaw = THREE.MathUtils.clamp((animTime - 0.14) / 1.72, 0, 1);
    const dollyT = easeInOutCubic(dollyRaw);

    const arcSurge = Math.sin(THREE.MathUtils.clamp((animTime - 0.16) / 1.78, 0, 1) * Math.PI);
    const arcSettle = easeOutExpo(THREE.MathUtils.clamp((animTime - 0.16) / 2.0, 0, 1));
    const autoYawDeg = reduced ? 0.35 : arcSurge * 1.2 + arcSettle * 0.35;
    const autoPitchDeg = reduced ? 0.12 : arcSurge * 0.45 + arcSettle * 0.12;

    const fov = THREE.MathUtils.lerp(FOV_TELE, FOV_WIDE, dollyT);
    const dRest = (HALF_H / Math.tan(THREE.MathUtils.degToRad(fov * 0.5))) * 0.96;
    let d = THREE.MathUtils.lerp(dRest, dRest * 0.94, enterT);
    d = THREE.MathUtils.lerp(d, dRest * 0.92, exitT);

    const pointerScale = reduced ? 0 : dollyT * calm;
    const targetMx = THREE.MathUtils.clamp(pointer.nx || 0, -1, 1) * pointerScale;
    const targetMy = THREE.MathUtils.clamp(pointer.ny || 0, -1, 1) * pointerScale;
    smoothMx += (targetMx - smoothMx) * Math.min(1, dt * 5.2);
    smoothMy += (targetMy - smoothMy) * Math.min(1, dt * 5.2);

    const breathAmt = reduced ? 0 : dollyT * (1 - explodeMix * 0.6) * calm;
    const orbitYaw = THREE.MathUtils.degToRad(
      autoYawDeg * (1 - explodeMix) * calm +
        smoothMx * 1.5 +
        explodeMix * 24.5 +
        Math.sin(elapsed * 0.31) * 0.22 * breathAmt
    );
    const orbitPitch = THREE.MathUtils.degToRad(
      autoPitchDeg * (1 - explodeMix) * calm -
        smoothMy * 0.9 +
        explodeMix * 5.8 +
        Math.cos(elapsed * 0.24) * 0.14 * breathAmt
    );

    // Shift framing right so left 42% holds crisp store bars & compact matrix while all 7 gilded columns shine untouched on right!
    const restLookX = THREE.MathUtils.lerp(-4.2, -5.25, viewMix) * (1 - explodeMix);
    const lookX = THREE.MathUtils.lerp(restLookX, -1.2, transit) - explodeMix * 1.1;
    const lookY = THREE.MathUtils.lerp(0.35, 0.15, transit) * (1 - explodeMix);

    const distFinal = d + explodeMix * 17.5;
    camera.fov = fov;
    camera.position.set(
      lookX + Math.sin(orbitYaw) * Math.cos(orbitPitch) * distFinal,
      lookY + Math.sin(orbitPitch) * distFinal,
      Math.cos(orbitYaw) * Math.cos(orbitPitch) * distFinal
    );
    camera.lookAt(lookX, lookY, 0);
    camera.updateProjectionMatrix();

    for (const lay of layers) {
      let lz = THREE.MathUtils.lerp(lay.z, lay.explodeZ, explodeMix);
      if (enterT > 0.001) {
        if (lay.name === 'layer4') lz -= enterT * 3.0;
        else if (lay.name === 'layer3') lz -= enterT * 1.6;
      }
      lay.mesh.position.set(0, 0, lz);
      lay.mat.uniforms.uViewMix.value = viewMix;
      lay.mat.uniforms.uTime.value = reduced ? 0 : elapsed;
      lay.mat.uniforms.uPointer.value.set(0.55 + smoothMx * 0.36, 0.5 - smoothMy * 0.38);
      lay.mat.uniforms.uFrameGuide.value = explodeMix;
      lay.mat.uniforms.uExplodeMix.value = explodeMix;
    }

    const revealAlpha = THREE.MathUtils.smoothstep(dollyT, 0.2, 0.85) * (1 - THREE.MathUtils.smoothstep(transit, 0.08, 0.55));
    motePoints.visible = !lite && revealAlpha > 0.08 && explodeMix < 0.7;
    if (motePoints.visible) {
      const posAttr = moteGeom.getAttribute('position');
      const move = reduced ? 0 : 1;
      for (let i = 0; i < moteCount; i++) {
        const s = moteSeeds[i];
        s.y += s.spd * dt * move;
        if (s.y > 8.6) s.y = -7.8;
        const driftX = s.x + Math.sin(elapsed * 0.42 + s.phase) * 0.22 * move;
        posAttr.setXYZ(i, driftX, s.y, s.z);
      }
      posAttr.needsUpdate = true;
      moteMat.opacity = (0.36 - viewMix * 0.10) * revealAlpha * (1 - explodeMix);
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
    setView,
    update,
  };
}
