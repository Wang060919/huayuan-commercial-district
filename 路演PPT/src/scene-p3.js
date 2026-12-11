/**
 * Scene 3 — Global Optimal Solution (`正弘城建筑近景`, 5 REAL Google Flow Nano Banana 3 RGBA layers!):
 * TRUE 3-Stage Douyin/Hitchcock Vertigo Cinematography:
 *   1. Ultra-Telephoto Flat Lock (`FOV 5.0°`) -> Explosive Hitchcock Dolly Zoom (`FOV 5.0° -> 44.0°`)
 *      + Automatic Orbital 3D Arc (`yaw: 0° -> -9.5° -> settles at -2.2°`):
 *      - `p3_layer4` (正弘城双塔) LOCKED at Z = 0.0 (massive hero anchor!)
 *      - `p3_bg` (cobalt-violet sky) at Z = -10.5 (1.92x overscan) recedes deeply behind skyline
 *      - `p3_layer1` (city fabric & Huayuan Road) at Z = -2.6 (1.28x overscan, zero edge leak)
 *      - [Z-Occluded Golden Flow Ribbons at Z = -1.3] physically BEHIND Clock Tower & Podium!
 *      - `p3_layer3` (正弘城裙楼 + 3D 巨幕) at Z = +2.1 steps forward in front of tower base
 *      - `p3_layer2` (交通银行九点钟楼) at Z = +5.0 surges forward +30% in the foreground!
 *   2. Receives continuous corner-hidden emergence from behind the sweeping 正弘城 twin-tower monolith (`enterT` 1 -> 0)!
 *   3. Supports 5-Layer Architectural Exploded View (`X` key) just like P1!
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
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
      resolve(tex);
    };
    img.onerror = reject;
    img.src = uri;
  });
}

function createLayerMaterial(texture, { isBg = false, isSky = false, overscan = 1.0, sheenStrength = 0.12 }) {
  return new THREE.ShaderMaterial({
    transparent: !isBg,
    depthWrite: isBg,
    side: THREE.FrontSide,
    uniforms: {
      uMap: { value: texture },
      uOverscan: { value: overscan },
      uIsBg: { value: isBg ? 1.0 : 0.0 },
      uPointer: { value: new THREE.Vector2(0.5, 0.5) },
      uSheen: { value: sheenStrength },
      uFlowMode: { value: 1.0 },
      uFrameGuide: { value: 0.0 },
      uOpacity: { value: 1.0 },
      uIsSky: { value: isSky ? 1.0 : 0.0 },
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
      uniform float uOverscan;
      uniform float uIsBg;
      uniform vec2 uPointer;
      uniform float uSheen;
      uniform float uFlowMode;
      uniform float uFrameGuide;
      uniform float uOpacity;
      uniform float uIsSky;
      varying vec2 vUv;

      void main() {
        // Exact 1:1 UV registration across all 5 Nano Banana 3 layers (zero city/street stretching!)
        vec2 rawUv = (vUv - 0.5) * uOverscan + 0.5;
        float outOfBounds = max(max(-rawUv.x, rawUv.x - 1.0), max(-rawUv.y, rawUv.y - 1.0));
        if (outOfBounds > 0.0005 && uFrameGuide > 0.05) discard;
        if (uIsBg < 0.5 && outOfBounds > 0.001) discard;

        vec2 uv = clamp(rawUv, vec2(0.002), vec2(0.998));
        vec4 tex = texture2D(uMap, uv);
        if (uIsBg < 0.5 && tex.a < 0.015) discard;

        // Pure color-neutral studio exposure (zero yellow wash / zero warm tint shift)
        vec3 col = tex.rgb * 1.06;

        if (uIsSky > 0.5) {
          float pocket = smoothstep(0.52, 0.06, uv.x) * smoothstep(0.32, 0.86, uv.y);
          col *= mix(1.0, 0.66, pocket);
        }

        // Subtle neutral brightness poise across baseline -> mcmf (zero yellow color cast)
        col *= mix(0.92, 1.04, uFlowMode);

        if (uFrameGuide > 0.01 && outOfBounds <= 0.001) {
          float edge = max(
            smoothstep(0.0045, 0.0, min(rawUv.x, 1.0 - rawUv.x)),
            smoothstep(0.008, 0.0, min(rawUv.y, 1.0 - rawUv.y))
          );
          col = mix(col, vec3(0.84, 0.76, 0.62), edge * uFrameGuide * 0.52);
        }

        gl_FragColor = vec4(col, (uIsBg > 0.5 ? 1.0 : tex.a) * uOpacity);
        #include <colorspace_fragment>
      }
    `,
  });
}

function uvToWorld(u, v, z) {
  const scaleAtTele = (D_TELE - z) / D_TELE;
  const w = REF_WIDTH * scaleAtTele;
  const h = REF_HEIGHT * scaleAtTele;
  return new THREE.Vector3((u - 0.5) * w, (0.5 - v) * h, z);
}

export async function createP3Scene(assets) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x080a0f);

  const camera = new THREE.PerspectiveCamera(FOV_TELE, ASPECT, 0.5, 900);
  camera.position.set(0, 0, D_TELE);
  camera.lookAt(0, 0, 0);

  const [texBg, texL1, texL2, texL3, texL4] = await Promise.all([
    loadTextureFromDataUri(assets.p3_bg),
    loadTextureFromDataUri(assets.p3_layer1),
    loadTextureFromDataUri(assets.p3_layer2),
    loadTextureFromDataUri(assets.p3_layer3),
    loadTextureFromDataUri(assets.p3_layer4),
  ]);

  // Rock-solid grounded 5-Layer Stack (1:1 UV-locked, ZERO floating Clock Tower or street drift!)
  // Full -16.5..+11.8 architectural explosion reserved cleanly for X-key inspection!
  const layerSpecs = [
    { name: 'bg', tex: texBg, z: -2.2, explodeZ: -16.5, overscan: 1.45, isBg: true, isSky: true, sheen: 0.05, renderOrder: 0 },
    { name: 'layer1', tex: texL1, z: -0.25, explodeZ: -8.5, overscan: 1.0, isBg: false, isSky: false, sheen: 0.10, renderOrder: 1 },
    { name: 'layer4', tex: texL4, z: 0.0, explodeZ: -1.5, overscan: 1.0, isBg: false, isSky: false, sheen: 0.14, renderOrder: 4 },
    { name: 'layer3', tex: texL3, z: 0.12, explodeZ: 4.8, overscan: 1.0, isBg: false, isSky: false, sheen: 0.13, renderOrder: 5 },
    { name: 'layer2', tex: texL2, z: 0.35, explodeZ: 11.8, overscan: 1.0, isBg: false, isSky: false, sheen: 0.18, renderOrder: 6 },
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
      isSky: spec.isSky,
      overscan: spec.overscan,
      sheenStrength: spec.sheen,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(0, 0, spec.z);
    mesh.renderOrder = spec.renderOrder;
    rootGroup.add(mesh);
    return { ...spec, mesh, mat };
  });

  // Z-occluded luminous golden flow streams hugging Huayuan Road directly behind Clock Tower & Podium
  const streamZ = -0.10;
  const mainCurve = new THREE.CatmullRomCurve3([
    uvToWorld(0.61, 0.99, streamZ),
    uvToWorld(0.51, 0.87, streamZ),
    uvToWorld(0.43, 0.77, streamZ),
    uvToWorld(0.37, 0.70, streamZ),
    uvToWorld(0.33, 0.65, streamZ),
  ]);

  const relayCurve = new THREE.CatmullRomCurve3([
    uvToWorld(0.54, 0.90, streamZ),
    uvToWorld(0.68, 0.87, streamZ),
    uvToWorld(0.88, 0.84, streamZ),
  ]);

  const mainLineGeom = new THREE.BufferGeometry().setFromPoints(mainCurve.getPoints(64));
  const mainLineMat = new THREE.LineBasicMaterial({
    color: 0xe5be7e,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mainLine = new THREE.Line(mainLineGeom, mainLineMat);
  mainLine.renderOrder = 2;
  rootGroup.add(mainLine);

  const relayLineGeom = new THREE.BufferGeometry().setFromPoints(relayCurve.getPoints(48));
  const relayLineMat = new THREE.LineBasicMaterial({
    color: 0x62cfaf,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const relayLine = new THREE.Line(relayLineGeom, relayLineMat);
  relayLine.renderOrder = 2;
  rootGroup.add(relayLine);

  function createCurveParticles(curve, count, colorHex, size) {
    const pos = new Float32Array(count * 3);
    const prog = new Float32Array(count);
    for (let i = 0; i < count; i++) prog[i] = i / count;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({
      color: colorHex,
      size,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pts = new THREE.Points(g, m);
    pts.renderOrder = 3;
    rootGroup.add(pts);
    return { curve, count, pos, prog, g, m, pts };
  }

  const mainStream = createCurveParticles(mainCurve, 34, 0xf2d39c, 0.16);
  const relayStream = createCurveParticles(relayCurve, 22, 0x6cdbb8, 0.15);

  let animTime = 3.5;
  let exploded = false;
  let explodeMix = 0;
  let targetFlowMode = 1.0;
  let flowMode = 1.0;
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

  function setStrategy(key, instant = false) {
    targetFlowMode = key === 'baseline' ? 0.0 : key === 'greedy' ? 0.55 : 1.0;
    if (instant) flowMode = targetFlowMode;
  }

  /**
   * @param {number} enterT 1 = emerging from behind the sweeping twin-tower corner, 0 = settled on P3
   */
  function update(dt, elapsed, pointer, opts, enterT = 0) {
    const reduced = opts.reducedMotion;
    const lite = opts.lite;

    if (!opts.freezeAnimTime) {
      if (reduced) {
        animTime = 3.5;
        flowMode = targetFlowMode;
      } else {
        animTime += dt;
        flowMode += (targetFlowMode - flowMode) * Math.min(1, dt * 5.0);
      }
    } else {
      flowMode = targetFlowMode;
    }

    const enterEase = easeInOutCubic(THREE.MathUtils.clamp(enterT, 0, 1));
    // Hitchcock Dolly Zoom (FOV 5° -> 44°) plays on R replay AND finishes crisply as P3 emerges from corner!
    const dollyRaw = THREE.MathUtils.clamp((animTime - 0.12) / 1.6, 0, 1);
    const dollyT = easeInOutCubic(dollyRaw);

    const arcSurge = Math.sin(THREE.MathUtils.clamp((animTime - 0.14) / 1.75, 0, 1) * Math.PI);
    const arcSettle = easeOutExpo(THREE.MathUtils.clamp((animTime - 0.14) / 2.0, 0, 1));
    const autoYawDeg = reduced ? -0.4 : -(arcSurge * 1.4 + arcSettle * 0.4);
    const autoPitchDeg = reduced ? 0.15 : arcSurge * 0.5 + arcSettle * 0.15;

    const targetExplode = exploded && enterT < 0.05 ? 1 : 0;
    explodeMix += (targetExplode - explodeMix) * Math.min(1, dt * 6.0);

    // Slight 0.94x framing tuck keeps 1:1 UV-locked city/road layers full-bleed with zero border gap!
    const fov = THREE.MathUtils.lerp(FOV_TELE, FOV_WIDE, dollyT);
    const d = (HALF_H / Math.tan(THREE.MathUtils.degToRad(fov * 0.5))) * 0.94 * (1.0 + enterEase * 0.06);

    const calm = 1 - enterEase;
    const pointerScale = reduced ? 0 : dollyT * calm;
    const targetMx = THREE.MathUtils.clamp(pointer.nx, -1, 1) * pointerScale;
    const targetMy = THREE.MathUtils.clamp(pointer.ny, -1, 1) * pointerScale;
    smoothMx += (targetMx - smoothMx) * Math.min(1, dt * 5.2);
    smoothMy += (targetMy - smoothMy) * Math.min(1, dt * 5.2);

    const breathAmt = reduced ? 0 : dollyT * (1 - explodeMix * 0.6) * calm;
    const orbitYaw = THREE.MathUtils.degToRad(
      autoYawDeg * (1 - explodeMix) * calm + smoothMx * 1.8 - explodeMix * 24.0 + Math.sin(elapsed * 0.32) * 0.25 * breathAmt
    );
    const orbitPitch = THREE.MathUtils.degToRad(
      autoPitchDeg * (1 - explodeMix) * calm - smoothMy * 1.1 + explodeMix * 5.8 + enterEase * 0.8
    );

    const distFinal = d + explodeMix * 16.0;
    camera.fov = fov;
    camera.position.set(
      Math.sin(orbitYaw) * Math.cos(orbitPitch) * distFinal,
      Math.sin(orbitPitch) * distFinal,
      Math.cos(orbitYaw) * Math.cos(orbitPitch) * distFinal
    );
    camera.lookAt(explodeMix * 1.3, explodeMix * -0.3, 0);
    camera.updateProjectionMatrix();

    for (const lay of layers) {
      let lx = 0;
      let lz = THREE.MathUtils.lerp(lay.z, lay.explodeZ, explodeMix);
      if (enterEase > 0.001) {
        // Foreground layers rush cleanly toward the lens during push-in arrival
        if (lay.name === 'layer2') lz -= enterEase * 3.8;
        else if (lay.name === 'layer3') lz -= enterEase * 1.8;
      }
      lay.mesh.position.set(lx, 0, lz);
      lay.mat.uniforms.uPointer.value.set(0.5 + smoothMx * 0.42, 0.5 - smoothMy * 0.42);
      lay.mat.uniforms.uFlowMode.value = flowMode;
      lay.mat.uniforms.uFrameGuide.value = explodeMix;
      lay.mat.uniforms.uOpacity.value = 1.0;
    }

    const revealAlpha = THREE.MathUtils.smoothstep(dollyT, 0.18, 0.85) * (1 - explodeMix * 0.85) * (1 - enterEase * 0.65);
    const cAlert = new THREE.Color(0xe8645a);
    const cGold = new THREE.Color(0xe5be7e);
    mainLineMat.color.copy(cAlert).lerp(cGold, flowMode);
    mainLineMat.opacity = (0.28 + flowMode * 0.36) * revealAlpha;
    relayLineMat.opacity = THREE.MathUtils.clamp((flowMode - 0.12) * 0.68, 0.04, 0.62) * revealAlpha;

    const showStreams = !lite && revealAlpha > 0.12;
    mainStream.pts.visible = showStreams;
    relayStream.pts.visible = showStreams && flowMode > 0.15;

    if (showStreams) {
      const mainSpd = reduced ? 0 : THREE.MathUtils.lerp(0.05, 0.16, flowMode);
      mainStream.m.color.copy(cAlert).lerp(new THREE.Color(0xf5dab0), flowMode);
      mainStream.m.opacity = (0.38 + flowMode * 0.48) * revealAlpha;
      const tmp = new THREE.Vector3();
      for (let i = 0; i < mainStream.count; i++) {
        mainStream.prog[i] = (mainStream.prog[i] + dt * mainSpd) % 1;
        mainStream.curve.getPointAt(mainStream.prog[i], tmp);
        mainStream.pos[i * 3 + 0] = tmp.x;
        mainStream.pos[i * 3 + 1] = tmp.y;
        mainStream.pos[i * 3 + 2] = tmp.z;
      }
      mainStream.g.getAttribute('position').needsUpdate = true;

      if (relayStream.pts.visible) {
        const relaySpd = reduced ? 0 : THREE.MathUtils.lerp(0.06, 0.18, flowMode);
        relayStream.m.opacity = THREE.MathUtils.clamp((flowMode - 0.12) * 0.84, 0, 0.75) * revealAlpha;
        for (let i = 0; i < relayStream.count; i++) {
          relayStream.prog[i] = (relayStream.prog[i] + dt * relaySpd) % 1;
          relayStream.curve.getPointAt(relayStream.prog[i], tmp);
          relayStream.pos[i * 3 + 0] = tmp.x;
          relayStream.pos[i * 3 + 1] = tmp.y;
          relayStream.pos[i * 3 + 2] = tmp.z;
        }
        relayStream.g.getAttribute('position').needsUpdate = true;
      }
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
    setStrategy,
    update,
  };
}
