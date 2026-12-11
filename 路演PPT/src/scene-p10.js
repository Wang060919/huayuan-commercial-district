/**
 * Scene 10 — Finale: Warm Golden-Twilight Equilibrium (`商圈蓝调鸟瞰` 5 REAL Nano Banana 3 Layers!):
 * TRUE 5-Layer Google Flow Nano Banana 3 Urban Dissection + P1-Grade Hitchcock Dolly Zoom:
 *   - `p10_bg`     (Z = -11.5, explodeZ = -17.0): Deep cobalt-twilight aerial urban horizon
 *   - `p10_layer1` (Z =  -3.8, explodeZ =  -9.0): Luminous GOLDEN ROAD NETWORK (Huayuan Rd + Nongye Viaduct)
 *   - `p10_layer2` (Z =   0.0, explodeZ =  -1.5): HERO LOCK-PLANE — Zhengzhou illuminated urban fabric
 *   - [Z-Sandwiched Rising Golden Bokeh Motes & Equilibrium Spine at Z = +1.8]
 *   - `p10_layer3` (Z =  +3.2, explodeZ =  +6.5): Guomao 360 Twin Towers & southern hub rising forward!
 *   - `p10_layer4` (Z =  +5.4, explodeZ = +12.5): Zhenghong City Twin Towers surging closest to viewer!
 * Supports `FOV 4.5° -> 46.5°` Hitchcock Dolly Zoom, dramatic automatic orbital reveal, strong mouse
 * parallax, warm golden equilibrium glow, and `X`-key 5-layer architectural urban explosion!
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

function uvToWorld(u, v, z) {
  const scaleAtTele = (D_TELE - z) / D_TELE;
  const w = REF_WIDTH * scaleAtTele;
  const h = REF_HEIGHT * scaleAtTele;
  return new THREE.Vector3((u - 0.5) * w, (0.5 - v) * h, z);
}

function makeGoldenBokehTexture(r, g, b) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0.0, `rgba(${r},${g},${b},0.96)`);
  grad.addColorStop(0.24, `rgba(${r},${g},${b},0.52)`);
  grad.addColorStop(0.58, `rgba(${r},${g},${b},0.12)`);
  grad.addColorStop(1.0, `rgba(${r},${g},${b},0.0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

function createFinaleLayerMaterial(texture, { isBg = false, isRoadGrid = false, isTower = false, overscan = 1.0, sheen = 0.14 }) {
  return new THREE.ShaderMaterial({
    transparent: !isBg,
    depthWrite: isBg,
    side: THREE.FrontSide,
    uniforms: {
      uMap: { value: texture },
      uOverscan: { value: overscan },
      uIsBg: { value: isBg ? 1.0 : 0.0 },
      uIsRoadGrid: { value: isRoadGrid ? 1.0 : 0.0 },
      uIsTower: { value: isTower ? 1.0 : 0.0 },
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
      uniform float uIsRoadGrid;
      uniform float uIsTower;
      uniform float uTime;
      uniform vec2 uPointer;
      uniform float uSheen;
      uniform float uFrameGuide;
      uniform float uExplodeMix;
      varying vec2 vUv;
      varying vec4 vClipPos;

      void main() {
        vec2 rawUv = (vUv - 0.5) * uOverscan + 0.5;
        float outOfBounds = max(
          max(-rawUv.x, rawUv.x - 1.0),
          max(-rawUv.y, rawUv.y - 1.0)
        );
        if (outOfBounds > 0.0005 && uFrameGuide > 0.05) discard;
        if (uIsBg < 0.5 && outOfBounds > 0.001) discard;

        vec2 uv = clamp(rawUv, vec2(0.002), vec2(0.998));
        vec4 tex = texture2D(uMap, uv);
        if (uIsBg < 0.5 && tex.a < 0.015) discard;

        vec3 base = tex.rgb;
        float lum = dot(base, vec3(0.299, 0.587, 0.114));
        vec3 obsidian = vec3(0.005, 0.007, 0.014);

        // Pure color-neutral crisp blue-hour twilight exposure (ZERO sepia/yellow filter!)
        vec3 col = base * 1.12;

        // Crisp breathing clarity strictly on illuminated streetlamp cores along Huayuan Road (zero haze on dark blocks)
        if (uIsRoadGrid > 0.5) {
          float pulse = 0.92 + 0.08 * sin((uv.x + uv.y) * 10.0 - uTime * 1.05);
          float lit = smoothstep(0.18, 0.62, lum);
          col += base * lit * 0.22 * pulse;
        }

        // Preserve faithful crisp cool-slate & window sparkle on Guomao 360 & Zhenghong Twin Towers
        if (uIsTower > 0.5) {
          col *= 1.06;
        }

        // Smoothly fade any overscanned outer apron into deep twilight obsidian (zero streaks!)
        if (outOfBounds > 0.0) {
          float padFade = smoothstep(0.0, 0.035, outOfBounds);
          col = mix(col, obsidian, padFade);
        }

        // Localized center contrast pocket behind closing headline & CTA button (neutral obsidian, zero yellow pointer blob!)
        vec2 ndc = vClipPos.xy / max(0.0001, vClipPos.w);
        float centerPocket = exp(-dot(ndc * vec2(1.25, 1.65), ndc * vec2(1.25, 1.65))) * (1.0 - uExplodeMix);
        float pocketStr = uIsTower > 0.5 ? 0.26 : 0.42;
        col = mix(col, obsidian, centerPocket * pocketStr);

        if (uFrameGuide > 0.01 && outOfBounds <= 0.001) {
          float border = max(
            smoothstep(0.005, 0.0, min(rawUv.x, 1.0 - rawUv.x)),
            smoothstep(0.009, 0.0, min(rawUv.y, 1.0 - rawUv.y))
          );
          col = mix(col, vec3(0.84, 0.72, 0.54), border * uFrameGuide * 0.54);
        }

        gl_FragColor = vec4(col, uIsBg > 0.5 ? 1.0 : tex.a);
        #include <colorspace_fragment>
      }
    `,
  });
}

export async function createP10Scene(assets) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x080a0f);

  const camera = new THREE.PerspectiveCamera(FOV_TELE, ASPECT, 0.5, 900);
  camera.position.set(0, 0, D_TELE);
  camera.lookAt(0, 0, 0);

  const [texBg, texL1, texL2, texL3, texL4] = await Promise.all([
    loadTextureFromDataUri(assets.p10_bg),
    loadTextureFromDataUri(assets.p10_layer1),
    loadTextureFromDataUri(assets.p10_layer2),
    loadTextureFromDataUri(assets.p10_layer3),
    loadTextureFromDataUri(assets.p10_layer4),
  ]);

  const stageGroup = new THREE.Group();
  scene.add(stageGroup);

  // Rock-solid grounded 5-Layer Aerial Dissection at rest (sub-pixel lock: ZERO towers drifting on map!)
  // + full -17.0..+12.5 architectural spread on X-key Exploded View!
  const layerSpecs = [
    { name: 'bg', tex: texBg, z: -1.4, explodeZ: -17.0, overscan: 1.35, isBg: true, isRoadGrid: false, isTower: false, sheen: 0.05, renderOrder: 0 },
    { name: 'layer1', tex: texL1, z: -0.12, explodeZ: -9.0, overscan: 1.0, isBg: false, isRoadGrid: true, isTower: false, sheen: 0.14, renderOrder: 1 },
    { name: 'layer2', tex: texL2, z: 0.0, explodeZ: -1.5, overscan: 1.0, isBg: false, isRoadGrid: false, isTower: false, sheen: 0.12, renderOrder: 2 },
    { name: 'layer3', tex: texL3, z: 0.16, explodeZ: 6.5, overscan: 1.0, isBg: false, isRoadGrid: false, isTower: true, sheen: 0.20, renderOrder: 5 },
    { name: 'layer4', tex: texL4, z: 0.26, explodeZ: 12.5, overscan: 1.0, isBg: false, isRoadGrid: false, isTower: true, sheen: 0.24, renderOrder: 7 },
  ];

  const layers = layerSpecs.map((spec) => {
    const scaleAtTele = (D_TELE - spec.z) / D_TELE;
    const w = REF_WIDTH * scaleAtTele * spec.overscan;
    const h = REF_HEIGHT * scaleAtTele * spec.overscan;
    const geom = new THREE.PlaneGeometry(w, h);
    const mat = createFinaleLayerMaterial(spec.tex, {
      isBg: spec.isBg,
      isRoadGrid: spec.isRoadGrid,
      isTower: spec.isTower,
      overscan: spec.overscan,
      sheen: spec.sheen,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(0, 0, spec.z);
    mesh.renderOrder = spec.renderOrder;
    stageGroup.add(mesh);
    return { ...spec, mesh, mat };
  });

  // Z-sandwiched champagne-gold equilibrium flow spine floating BETWEEN City Fabric (0.0) & Twin Towers (+3.2/+5.4)
  const overlayGroup = new THREE.Group();
  stageGroup.add(overlayGroup);

  const spineZ = 0.08;
  const spineStart = uvToWorld(0.86, 0.19, spineZ);
  const spineEnd = uvToWorld(0.36, 0.99, spineZ);
  const spineCurve = new THREE.LineCurve3(spineEnd, spineStart);

  const spineLineMat = new THREE.LineBasicMaterial({
    color: 0xe5be7e,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const spineLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(spineCurve.getPoints(32)),
    spineLineMat
  );
  spineLine.renderOrder = 3;
  overlayGroup.add(spineLine);

  const goldBokehTex = makeGoldenBokehTexture(242, 211, 156);
  const flowCount = 30;
  const flowPos = new Float32Array(flowCount * 3);
  const flowProg = new Float32Array(flowCount);
  for (let i = 0; i < flowCount; i++) flowProg[i] = i / flowCount;
  const flowGeom = new THREE.BufferGeometry();
  flowGeom.setAttribute('position', new THREE.BufferAttribute(flowPos, 3));
  const flowMat = new THREE.PointsMaterial({
    map: goldBokehTex,
    color: 0xf6deb0,
    size: 0.34,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flowPoints = new THREE.Points(flowGeom, flowMat);
  flowPoints.renderOrder = 4;
  overlayGroup.add(flowPoints);

  function createRisingMoteLayer(seeds, colorHex, baseSize, renderOrder) {
    const count = seeds.length;
    const pos = new Float32Array(count * 3);
    const lifeAttr = new Float32Array(count);
    const sizeAttr = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const s = seeds[i];
      pos[i * 3 + 0] = s.originX;
      pos[i * 3 + 1] = s.originY + s.life * s.riseH;
      pos[i * 3 + 2] = s.z;
      lifeAttr[i] = s.life;
      sizeAttr[i] = baseSize * (0.72 + (i % 5) * 0.14);
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('aLife', new THREE.BufferAttribute(lifeAttr, 1));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizeAttr, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uOpacity: { value: 0.0 },
      },
      vertexShader: `
        attribute float aLife;
        attribute float aSize;
        varying float vLife;
        void main() {
          vLife = aLife;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * (280.0 / max(1.0, -mvPos.z));
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vLife;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
          if (d > 1.0) discard;
          float bokeh = exp(-d * d * 4.5);
          float env = smoothstep(0.0, 0.22, vLife) * (1.0 - smoothstep(0.68, 1.0, vLife));
          float alpha = bokeh * env * uOpacity;
          if (alpha < 0.004) discard;
          gl_FragColor = vec4(uColor, alpha);
          #include <colorspace_fragment>
        }
      `,
    });
    const points = new THREE.Points(geom, mat);
    points.renderOrder = renderOrder;
    overlayGroup.add(points);
    return { seeds, geom, mat, points, pos, lifeAttr };
  }

  const moteSeeds = [];
  for (let i = 0; i < 68; i++) {
    const tAxis = ((i * 37) % 100) / 100;
    const basePt = new THREE.Vector3().lerpVectors(spineEnd, spineStart, tAxis);
    const spreadX = (((i * 61) % 100) / 100 - 0.42) * 14.0;
    const spreadY = (((i * 29) % 100) / 100 - 0.5) * 5.2;
    moteSeeds.push({
      originX: basePt.x + spreadX,
      originY: basePt.y + spreadY,
      z: 0.30 + (i % 5) * 0.11, // tightly grounded between city (0.0), Guomao (+0.34), and Zhenghong (+0.56)
      life: ((i * 53) % 100) / 100,
      spd: 0.055 + (i % 7) * 0.012,
      riseH: 3.6 + (i % 5) * 0.9,
      phase: i * 0.93,
    });
  }
  const goldMoteLayer = createRisingMoteLayer(moteSeeds, 0xf4d8a0, 1.35, 6);

  const relaySeeds = [];
  for (let i = 0; i < 16; i++) {
    const tAxis = 0.22 + (((i * 43) % 100) / 100) * 0.56;
    const basePt = new THREE.Vector3().lerpVectors(spineEnd, spineStart, tAxis);
    relaySeeds.push({
      originX: basePt.x + (((i * 47) % 100) / 100 - 0.5) * 5.6,
      originY: basePt.y + (((i * 19) % 100) / 100 - 0.5) * 2.8,
      z: 0.35 + (i % 4) * 0.10,
      life: ((i * 71) % 100) / 100,
      spd: 0.042 + (i % 5) * 0.01,
      riseH: 2.6 + (i % 4) * 0.65,
      phase: i * 1.31,
    });
  }
  const relayMoteLayer = createRisingMoteLayer(relaySeeds, 0x76e0be, 1.15, 6);

  let animTime = 3.5;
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

  function update(dt, elapsed, pointer = { nx: 0, ny: 0 }, opts = {}, journeyOffset = 0) {
    const reduced = Boolean(opts.reducedMotion);
    const lite = Boolean(opts.lite);

    if (!opts.freezeAnimTime) {
      if (reduced) animTime = 3.5;
      else animTime += dt;
    }

    const enterT = easeInOutCubic(THREE.MathUtils.clamp(-journeyOffset, 0, 1));
    const exitT = easeInOutCubic(THREE.MathUtils.clamp(journeyOffset, 0, 1));
    const transit = Math.max(enterT, exitT);
    const calm = 1 - transit;

    const targetExplode = exploded && transit < 0.05 ? 1 : 0;
    explodeMix += (targetExplode - explodeMix) * Math.min(1, dt * 6.0);

    // Grounded aerial glide (zero tower sliding off roads!) + full X-key 5-layer explosion
    const dollyRaw = THREE.MathUtils.clamp((animTime - 0.14) / 1.78, 0, 1);
    const dollyT = easeInOutCubic(dollyRaw);

    const arcSurge = Math.sin(THREE.MathUtils.clamp((animTime - 0.16) / 1.85, 0, 1) * Math.PI);
    const arcSettle = easeOutExpo(THREE.MathUtils.clamp((animTime - 0.16) / 2.1, 0, 1));
    const autoYawDeg = reduced ? 0.35 : arcSurge * 1.2 + arcSettle * 0.35;
    const autoPitchDeg = reduced ? -0.12 : -(arcSurge * 0.4 + arcSettle * 0.12);

    const fov = THREE.MathUtils.lerp(FOV_TELE, FOV_WIDE, dollyT);
    const dRest = (HALF_H / Math.tan(THREE.MathUtils.degToRad(fov * 0.5))) * 0.95;
    let d = THREE.MathUtils.lerp(dRest, dRest * 0.94, enterT);
    d = THREE.MathUtils.lerp(d, dRest * 0.92, exitT);

    const pointerScale = reduced ? 0 : dollyT * calm;
    const targetMx = THREE.MathUtils.clamp(pointer.nx || 0, -1, 1) * pointerScale;
    const targetMy = THREE.MathUtils.clamp(pointer.ny || 0, -1, 1) * pointerScale;
    smoothMx += (targetMx - smoothMx) * Math.min(1, dt * 4.8);
    smoothMy += (targetMy - smoothMy) * Math.min(1, dt * 4.8);

    const breathAmt = reduced ? 0 : dollyT * (1 - explodeMix * 0.6) * calm;
    const orbitYaw = THREE.MathUtils.degToRad(
      autoYawDeg * (1 - explodeMix) * calm +
        smoothMx * 1.5 +
        explodeMix * 25.0 +
        Math.sin(elapsed * 0.28) * 0.22 * breathAmt
    );
    const orbitPitch = THREE.MathUtils.degToRad(
      autoPitchDeg * (1 - explodeMix) * calm -
        smoothMy * 0.9 +
        explodeMix * 6.0 +
        Math.cos(elapsed * 0.21) * 0.14 * breathAmt
    );

    const distFinal = d + explodeMix * 17.5;
    camera.fov = fov;
    camera.position.set(
      Math.sin(orbitYaw) * Math.cos(orbitPitch) * distFinal,
      Math.sin(orbitPitch) * distFinal,
      Math.cos(orbitYaw) * Math.cos(orbitPitch) * distFinal
    );
    camera.lookAt(-explodeMix * 1.2, explodeMix * -0.25, 0);
    camera.updateProjectionMatrix();

    for (const lay of layers) {
      let lz = THREE.MathUtils.lerp(lay.z, lay.explodeZ, explodeMix);
      if (enterT > 0.001) {
        if (lay.name === 'layer4') lz -= enterT * 3.4;
        else if (lay.name === 'layer3') lz -= enterT * 2.0;
      }
      lay.mesh.position.set(0, 0, lz);
      lay.mat.uniforms.uTime.value = reduced ? 0 : elapsed;
      lay.mat.uniforms.uPointer.value.set(0.5 + smoothMx * 0.42, 0.5 - smoothMy * 0.42);
      lay.mat.uniforms.uFrameGuide.value = explodeMix;
      lay.mat.uniforms.uExplodeMix.value = explodeMix;
    }

    const transitFade = 1 - THREE.MathUtils.smoothstep(transit, 0.08, 0.55);
    const revealAlpha = THREE.MathUtils.smoothstep(dollyT, 0.2, 0.85) * transitFade * (1 - explodeMix * 0.85);

    spineLineMat.opacity = 0.26 * revealAlpha;

    const showParticles = !lite && revealAlpha > 0.08;
    flowPoints.visible = showParticles;
    goldMoteLayer.points.visible = showParticles;
    relayMoteLayer.points.visible = showParticles;

    if (showParticles) {
      const move = reduced ? 0 : 1;
      const fAttr = flowGeom.getAttribute('position');
      for (let i = 0; i < flowCount; i++) {
        flowProg[i] = (flowProg[i] + dt * 0.085 * move) % 1;
        const t = flowProg[i];
        const x = THREE.MathUtils.lerp(spineEnd.x, spineStart.x, t);
        const y = THREE.MathUtils.lerp(spineEnd.y, spineStart.y, t);
        fAttr.setXYZ(i, x, y, spineZ + 0.04);
      }
      fAttr.needsUpdate = true;
      flowMat.opacity = 0.54 * revealAlpha;

      const updateMoteLayer = (layer, opacityScale, swayFreq, swayAmp) => {
        const pAttr = layer.geom.getAttribute('position');
        const lAttr = layer.geom.getAttribute('aLife');
        for (let i = 0; i < layer.seeds.length; i++) {
          const s = layer.seeds[i];
          s.life = (s.life + dt * s.spd * move) % 1;
          const sway = Math.sin(elapsed * swayFreq + s.phase) * swayAmp * move;
          pAttr.setXYZ(i, s.originX + sway, s.originY + s.life * s.riseH, s.z);
          lAttr.setX(i, s.life);
        }
        pAttr.needsUpdate = true;
        lAttr.needsUpdate = true;
        layer.mat.uniforms.uOpacity.value = opacityScale * revealAlpha;
      };

      updateMoteLayer(goldMoteLayer, 0.62, 0.45, 0.28);
      updateMoteLayer(relayMoteLayer, 0.34, 0.38, 0.22);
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
