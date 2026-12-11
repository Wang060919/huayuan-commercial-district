/**
 * Scene 2 — Late-Peak Pain Point (`商圈蓝调鸟瞰`, 1.62x Lossless 4K Optical Crop):
 * - Receives seamless upward-crane arrival momentum (`enterT` 0 -> 1) from P1!
 * - Executes targeted aerial dive straight toward 正弘城双塔 (`exitT` 0 -> 1) seamlessly into P3!
 * - Swiss architectural 3D hairline callouts (pinpoint + crisp 1px leader + bare typography)
 * - Live 18:10 warm twilight -> 18:35 stormy blue-hour rain + fine photographic 3D rain streaks
 */

import * as THREE from 'three';

const ASPECT = 16 / 9;
const REF_HEIGHT = 18.0;
const REF_WIDTH = REF_HEIGHT * ASPECT; // 32.0
const HALF_H = REF_HEIGHT * 0.5;
const FOV_TELE = 5.5;
const FOV_WIDE = 35.0;
const D_TELE = HALF_H / Math.tan(THREE.MathUtils.degToRad(FOV_TELE * 0.5));

function easeInOutCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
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

function uvToPlanePos(u, v, width, height) {
  return new THREE.Vector3((u - 0.5) * width, (0.5 - v) * height, 0);
}

function makeArchitecturalLabelSprite(title, subtitle, accentColor) {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 176;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);

  const cushion = ctx.createRadialGradient(210, 86, 14, 210, 86, 220);
  cushion.addColorStop(0.0, 'rgba(7, 10, 17, 0.78)');
  cushion.addColorStop(0.55, 'rgba(7, 10, 17, 0.36)');
  cushion.addColorStop(1.0, 'rgba(7, 10, 17, 0.0)');
  ctx.fillStyle = cushion;
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#f3efe7';
  ctx.font = '600 40px "Source Han Sans CN", "Inter", "PingFang SC", sans-serif';
  ctx.fillText(title, 20, 76);

  ctx.fillStyle = accentColor;
  ctx.font = '500 28px "Inter", "Source Han Sans CN", "PingFang SC", sans-serif';
  ctx.fillText(subtitle, 20, 118);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    opacity: 0,
  });
  const sp = new THREE.Sprite(mat);
  sp.center.set(0.0, 0.5);
  sp.scale.set(5.6, 1.54, 1);
  sp.renderOrder = 25;
  return sp;
}

function makeSoftPinHaloTexture(r, g, b) {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 192;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(96, 96, 4, 96, 96, 94);
  grad.addColorStop(0.0, `rgba(${r},${g},${b},0.92)`);
  grad.addColorStop(0.18, `rgba(${r},${g},${b},0.46)`);
  grad.addColorStop(0.52, `rgba(${r},${g},${b},0.10)`);
  grad.addColorStop(1.0, `rgba(${r},${g},${b},0.0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 192, 192);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export async function createP2Scene(assets) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x080a0f);

  const camera = new THREE.PerspectiveCamera(FOV_TELE, ASPECT, 0.5, 900);
  camera.position.set(0, 0, D_TELE);
  camera.lookAt(0, 0, 0);

  const aerialTex = await loadTextureFromDataUri(assets.p2_aerial);

  const PLANE_W = REF_WIDTH * 1.18;
  const PLANE_H = REF_HEIGHT * 1.18;

  // Target dive anchor: 正弘城双塔 exact world coordinates on the 4K aerial plane
  const zhenghongPos = uvToPlanePos(0.742, 0.312, PLANE_W, PLANE_H);

  const terrainGeom = new THREE.PlaneGeometry(PLANE_W, PLANE_H, 96, 54);
  const terrainUniforms = {
    uMap: { value: aerialTex },
    uCrisis: { value: 0.0 },
    uTime: { value: 0.0 },
    uRelief: { value: 0.0 },
    uPointer: { value: new THREE.Vector2(0.5, 0.5) },
  };

  const terrainMat = new THREE.ShaderMaterial({
    uniforms: terrainUniforms,
    vertexShader: `
      uniform sampler2D uMap;
      uniform float uRelief;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 col = texture2D(uMap, uv).rgb;
        float cityMask = smoothstep(0.80, 0.56, uv.y);
        float lum = dot(col, vec3(0.299, 0.587, 0.114));
        float depthRamp = (0.45 - uv.y) * 1.15;
        float elev = (depthRamp + lum * 0.42 * cityMask) * uRelief;
        vec3 pos = position + vec3(0.0, 0.0, elev);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uCrisis;
      uniform float uTime;
      uniform vec2 uPointer;
      varying vec2 vUv;

      void main() {
        vec3 base = texture2D(uMap, vUv).rgb * 1.10;

        float skyMask = smoothstep(0.58, 0.94, vUv.y);
        float leftSkyCalm = smoothstep(0.52, 0.06, vUv.x) * smoothstep(0.36, 0.88, vUv.y);
        vec3 baseGraded = mix(base, base * vec3(0.42, 0.48, 0.66), leftSkyCalm * 0.46);

        vec3 stormTint = mix(vec3(0.86, 0.92, 1.06), vec3(0.42, 0.52, 0.72), skyMask);
        vec3 rainy = baseGraded * stormTint;

        float lum = dot(base, vec3(0.299, 0.587, 0.114));
        float litMask = smoothstep(0.18, 0.58, lum) * (1.0 - skyMask);
        rainy += base * litMask * 0.24 * uCrisis;

        float shimmer = pow(max(0.0, sin(vUv.x * 110.0 + uTime * 2.2) * sin(vUv.y * 85.0 - uTime * 2.6)), 7.0);
        rainy += vec3(0.66, 0.76, 0.92) * shimmer * litMask * 0.06 * uCrisis;

        vec3 col = mix(baseGraded, rainy, uCrisis);

        float rightClarity = smoothstep(0.32, 0.58, vUv.x) * (1.0 - skyMask * 0.45);
        col *= (1.0 + rightClarity * 0.12);

        // Localized left reading cushion (neutral deep obsidian, zero yellow pointer wash)
        float leftQuiet = smoothstep(0.38, 0.02, vUv.x) * 0.38;
        col = mix(col, vec3(0.005, 0.007, 0.014), leftQuiet);

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });

  const stageGroup = new THREE.Group();
  scene.add(stageGroup);

  const terrainMesh = new THREE.Mesh(terrainGeom, terrainMat);
  terrainMesh.renderOrder = 0;
  stageGroup.add(terrainMesh);

  const overlayGroup = new THREE.Group();
  stageGroup.add(overlayGroup);

  const alertHaloTex = makeSoftPinHaloTexture(232, 100, 90);
  const spareHaloTex = makeSoftPinHaloTexture(98, 207, 175);

  const callouts = [];

  function addArchitecturalPin({ u, v, isHot, title, subtitle, stemZ, dx, dy }) {
    const pos = uvToPlanePos(u, v, PLANE_W, PLANE_H);
    const group = new THREE.Group();
    group.position.set(pos.x, pos.y, 0.25);
    overlayGroup.add(group);

    const accentHex = isHot ? 0xe8645a : 0x62cfaf;
    const accentCss = isHot ? '#f08279' : '#73dbb9';

    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(isHot ? 2.3 : 1.7, isHot ? 2.3 : 1.7),
      new THREE.MeshBasicMaterial({
        map: isHot ? alertHaloTex : spareHaloTex,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.position.z = 0.04;
    halo.renderOrder = 5;
    group.add(halo);

    const core = new THREE.Mesh(
      new THREE.CircleGeometry(0.11, 24),
      new THREE.MeshBasicMaterial({
        color: isHot ? 0xffe4e1 : 0xd9fff2,
        transparent: true,
        opacity: 0.0,
        depthTest: false,
      })
    );
    core.position.z = 0.08;
    core.renderOrder = 14;
    group.add(core);

    const elbow = new THREE.Vector3(dx, dy, stemZ);
    const tip = new THREE.Vector3(dx + 0.9, dy, stemZ);
    const lineGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0.08),
      elbow,
      tip,
    ]);
    const lineMat = new THREE.LineBasicMaterial({
      color: isHot ? 0xf2b5ae : 0xcde8df,
      transparent: true,
      opacity: 0.0,
    });
    const leader = new THREE.Line(lineGeom, lineMat);
    leader.renderOrder = 12;
    group.add(leader);

    const label = makeArchitecturalLabelSprite(title, subtitle, accentCss);
    label.position.set(tip.x + 0.22, tip.y, stemZ + 0.05);
    group.add(label);

    let pulseRing = null;
    if (isHot) {
      pulseRing = new THREE.Mesh(
        new THREE.RingGeometry(0.96, 1.0, 64),
        new THREE.MeshBasicMaterial({
          color: accentHex,
          transparent: true,
          opacity: 0.0,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      pulseRing.position.z = 0.06;
      pulseRing.renderOrder = 6;
      group.add(pulseRing);
    }

    callouts.push({ isHot, halo, core, lineMat, label, pulseRing });
  }

  addArchitecturalPin({
    u: 0.742,
    v: 0.312,
    isHot: true,
    title: '正弘城',
    subtitle: '北核等位 34 分钟 · 排爆积压',
    stemZ: 1.9,
    dx: 0.9,
    dy: 0.85,
  });

  addArchitecturalPin({
    u: 0.664,
    v: 0.487,
    isHot: false,
    title: '正弘 B1 与科源路',
    subtitle: '零露天室内空桌 · 基线 0 组',
    stemZ: 1.35,
    dx: 1.6,
    dy: -0.15,
  });

  addArchitecturalPin({
    u: 0.556,
    v: 0.650,
    isHot: false,
    title: '万达坊与农科路',
    subtitle: '步行 3 至 6 分钟 · 利用率 17%',
    stemZ: 1.25,
    dx: 2.1,
    dy: -0.6,
  });

  addArchitecturalPin({
    u: 0.426,
    v: 0.800,
    isHot: true,
    title: '国贸 360',
    subtitle: '南核等位 31 分钟 · 高峰弃单',
    stemZ: 1.8,
    dx: 2.0,
    dy: -0.5,
  });

  const spineStart = uvToPlanePos(0.843, 0.212, PLANE_W, PLANE_H);
  const spineEnd = uvToPlanePos(0.312, 0.985, PLANE_W, PLANE_H);
  const spineLineGeom = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(spineStart.x, spineStart.y, 0.28),
    new THREE.Vector3(spineEnd.x, spineEnd.y, 0.28),
  ]);
  const spineLineMat = new THREE.LineBasicMaterial({
    color: 0xe5be7e,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
  });
  const spineLine = new THREE.Line(spineLineGeom, spineLineMat);
  spineLine.renderOrder = 7;
  overlayGroup.add(spineLine);

  const spineCount = 28;
  const spinePositions = new Float32Array(spineCount * 3);
  const spineProgress = new Float32Array(spineCount);
  for (let i = 0; i < spineCount; i++) spineProgress[i] = i / spineCount;
  const spineGeom = new THREE.BufferGeometry();
  spineGeom.setAttribute('position', new THREE.BufferAttribute(spinePositions, 3));
  const spineMat = new THREE.PointsMaterial({
    color: 0xf2d39c,
    size: 0.14,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const spineParticles = new THREE.Points(spineGeom, spineMat);
  spineParticles.renderOrder = 8;
  overlayGroup.add(spineParticles);

  const rainCount = 460;
  const rainPos = new Float32Array(rainCount * 6);
  const rainSeeds = [];
  for (let i = 0; i < rainCount; i++) {
    rainSeeds.push({
      x: (Math.random() - 0.5) * 44,
      y: (Math.random() - 0.5) * 26,
      z: 1.5 + Math.random() * 14,
      len: 0.65 + Math.random() * 0.6,
      spd: 22 + Math.random() * 12,
    });
  }
  const rainGeom = new THREE.BufferGeometry();
  rainGeom.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xcbd8ea,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
  });
  const rainLines = new THREE.LineSegments(rainGeom, rainMat);
  rainLines.renderOrder = 18;
  stageGroup.add(rainLines);

  let animTime = 3.0;
  let crisisTarget = 0.0;
  let crisisVal = 0.0;
  let autoCrisisPlaying = false;
  let smoothMx = 0;
  let smoothMy = 0;

  function resetAnimation(instantFinal = false) {
    animTime = instantFinal ? 3.5 : 0;
    autoCrisisPlaying = false;
  }

  function setAnimTime(sec) {
    animTime = Math.max(0, sec);
  }

  function setCrisisTarget(val01, instant = false) {
    autoCrisisPlaying = false;
    crisisTarget = THREE.MathUtils.clamp(val01, 0, 1);
    if (instant) crisisVal = crisisTarget;
  }

  function triggerAutoCrisis() {
    if (crisisTarget > 0.85) {
      crisisTarget = 0.0;
      autoCrisisPlaying = false;
    } else {
      autoCrisisPlaying = true;
      crisisTarget = 1.0;
    }
    return crisisTarget > 0.5;
  }

  /**
   * @param {number} journeyOffset signed offset from P2 center:
   *   -1..0 = arriving upward from P1, 0 = resting at P2, 0..+1 = diving straight toward 正弘城双塔 into P3!
   */
  function update(dt, elapsed, pointer, opts, journeyOffset = 0) {
    const reduced = opts.reducedMotion;
    const lite = opts.lite;

    if (!opts.freezeAnimTime) {
      if (reduced) {
        animTime = 3.5;
        crisisVal = crisisTarget;
      } else {
        animTime += dt;
        if (autoCrisisPlaying) {
          crisisVal = Math.min(1, crisisVal + dt * 0.55);
          if (crisisVal >= 1) autoCrisisPlaying = false;
          opts.onCrisisSync?.(crisisVal);
        } else {
          crisisVal += (crisisTarget - crisisVal) * Math.min(1, dt * 6.5);
        }
      }
    } else {
      crisisVal = crisisTarget;
    }

    const enterT = easeInOutCubic(THREE.MathUtils.clamp(-journeyOffset, 0, 1)); // 1 when still at P1, 0 at P2
    const exitT = easeInOutCubic(THREE.MathUtils.clamp(journeyOffset, 0, 1));   // 0 at P2, 1 when diving into P3

    const dollyRaw = THREE.MathUtils.clamp((animTime - 0.2) / 1.55, 0, 1);
    const dollyT = easeInOutCubic(dollyRaw);

    // Pure Push-In / Pull-Out Aerial Camera Rail:
    // - Arriving from P1 (`enterT` 1 -> 0): Starts tightly ZOOMED-IN onto 正弘城双塔 (d * 0.38) and PULLS OUT ("拉远") to reveal full 1.91km corridor!
    // - Exiting to P3 (`exitT` 0 -> 1): Locks directly onto 正弘城双塔 and PUSHES IN ("推进", d * 0.34) straight down to the twin towers!
    const fovAtRest = THREE.MathUtils.lerp(FOV_TELE, FOV_WIDE, dollyT);
    const fov = THREE.MathUtils.lerp(THREE.MathUtils.lerp(fovAtRest, 28.0, enterT), 26.0, exitT);
    const dRest = HALF_H / Math.tan(THREE.MathUtils.degToRad(fovAtRest * 0.5));
    let d = THREE.MathUtils.lerp(dRest, dRest * 0.36, enterT);
    d = THREE.MathUtils.lerp(d, dRest * 0.34, exitT);

    const calm = 1 - Math.max(enterT, exitT);
    const pointerScale = reduced ? 0 : dollyT * calm;
    const targetMx = THREE.MathUtils.clamp(pointer.nx, -1, 1) * pointerScale;
    const targetMy = THREE.MathUtils.clamp(pointer.ny, -1, 1) * pointerScale;
    smoothMx += (targetMx - smoothMx) * Math.min(1, dt * 4.8);
    smoothMy += (targetMy - smoothMy) * Math.min(1, dt * 4.8);

    const yaw = THREE.MathUtils.degToRad(
      THREE.MathUtils.lerp(0, 2.2, dollyT) * calm +
        smoothMx * 2.4 +
        (reduced ? 0 : Math.sin(elapsed * 0.28) * 0.35 * dollyT * calm)
    );
    const pitch = THREE.MathUtils.degToRad(
      THREE.MathUtils.lerp(0, -1.8, dollyT) * calm - smoothMy * 1.4 + (enterT + exitT) * 1.6
    );

    // Anchor BOTH pull-out start (from P1) AND push-in target (to P3) directly on 正弘城双塔!
    const towerFocus = Math.max(enterT, exitT);
    const lookX = THREE.MathUtils.lerp(0.35 * dollyT * calm, zhenghongPos.x * 0.88, towerFocus);
    const lookY = THREE.MathUtils.lerp(-0.22 * dollyT * calm, zhenghongPos.y * 0.84, towerFocus);

    camera.fov = fov;
    camera.position.set(
      lookX + Math.sin(yaw) * Math.cos(pitch) * d,
      lookY + Math.sin(pitch) * d,
      Math.cos(yaw) * Math.cos(pitch) * d
    );
    camera.lookAt(lookX, lookY, 0);
    camera.updateProjectionMatrix();

    terrainUniforms.uCrisis.value = crisisVal;
    terrainUniforms.uTime.value = reduced ? 0 : elapsed;
    terrainUniforms.uRelief.value = dollyT * 1.05;
    terrainUniforms.uPointer.value.set(0.5 + smoothMx * 0.42, 0.5 - smoothMy * 0.42);

    const transitFade = 1 - THREE.MathUtils.smoothstep(Math.max(enterT, exitT), 0.08, 0.55);
    const revealAlpha = THREE.MathUtils.smoothstep(dollyT, 0.18, 0.85) * transitFade;

    for (const c of callouts) {
      const boost = c.isHot ? 0.55 + crisisVal * 0.45 : 0.78;
      c.halo.material.opacity = (c.isHot ? 0.34 + crisisVal * 0.48 : 0.32) * revealAlpha;
      c.core.material.opacity = 0.95 * revealAlpha;
      c.lineMat.opacity = 0.54 * boost * revealAlpha;
      c.label.material.opacity = revealAlpha;

      if (c.pulseRing) {
        const showPulse = !reduced && crisisVal > 0.15 && revealAlpha > 0.05;
        c.pulseRing.visible = showPulse;
        if (showPulse) {
          const cyc = (elapsed * 0.48) % 1;
          const sc = 0.45 + cyc * 1.85;
          c.pulseRing.scale.set(sc, sc, 1);
          c.pulseRing.material.opacity = (1 - cyc) * 0.42 * crisisVal * revealAlpha;
        }
      }
    }

    spineLineMat.opacity = 0.28 * revealAlpha;
    spineParticles.visible = !lite && revealAlpha > 0.12;
    if (spineParticles.visible) {
      const posAttr = spineGeom.getAttribute('position');
      const spd = reduced ? 0 : THREE.MathUtils.lerp(0.11, 0.04, crisisVal);
      for (let i = 0; i < spineCount; i++) {
        spineProgress[i] = (spineProgress[i] + dt * spd) % 1;
        const t = spineProgress[i];
        const x = THREE.MathUtils.lerp(spineStart.x, spineEnd.x, t);
        const y = THREE.MathUtils.lerp(spineStart.y, spineEnd.y, t);
        posAttr.setXYZ(i, x, y, 0.32);
      }
      posAttr.needsUpdate = true;
      spineMat.opacity = 0.48 * revealAlpha;
    }

    rainLines.visible = !lite && crisisVal > 0.05 && transitFade > 0.05;
    if (rainLines.visible) {
      rainMat.opacity = crisisVal * 0.42 * transitFade;
      const moveScale = reduced ? 0 : 1;
      for (let i = 0; i < rainCount; i++) {
        const s = rainSeeds[i];
        s.y -= s.spd * dt * moveScale;
        s.x -= s.spd * 0.14 * dt * moveScale;
        if (s.y < -13) {
          s.y = 13 + Math.random() * 3;
          s.x = (Math.random() - 0.5) * 44;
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
    setCrisisTarget,
    triggerAutoCrisis,
    getCrisisValue: () => crisisVal,
    update,
  };
}
