/**
 * Scene 4 - Digital Twin & Hybrid LiDAR (`实景三维 vs 73,700 粒子建筑融合 LiDAR 点云`):
 * - Full-bleed pixel-locked Real 3D vs LiDAR Point Cloud split on a 1.18x overscanned plane
 * - Subtle symmetrical 2.5D depth relief + Hitchcock Dolly Zoom settle + pointer tilt parallax
 * - Champagne-gold & alabaster optical laser scan curtain (`uScanPos` in [0.06, 0.94], default 0.54, tilt 0.035)
 * - Sparse 3D spatial point-cloud motes materializing exclusively on the LiDAR half of the optical curtain
 * - Calm dark atmospheric left-third feather so unboxed editorial typography reads cleanly (>10:1 contrast)
 */

import * as THREE from 'three';

const ASPECT = 16 / 9;
const REF_HEIGHT = 18.0;
const REF_WIDTH = REF_HEIGHT * ASPECT; // 32.0
const HALF_H = REF_HEIGHT * 0.5;
const OVERSCAN = 1.18;

const FOV_TELE = 6.0;
const FOV_WIDE = 34.0;
const D_TELE = HALF_H / Math.tan(THREE.MathUtils.degToRad(FOV_TELE * 0.5));

const SCAN_MIN = 0.06;
const SCAN_MAX = 0.94;
const SCAN_DEFAULT = 0.48;
const SCAN_TILT = 0.035;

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

export async function createP4Scene(assets) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x080a0f);

  const camera = new THREE.PerspectiveCamera(FOV_TELE, ASPECT, 0.5, 900);
  camera.position.set(0, 0, D_TELE);
  camera.lookAt(0, 0, 0);

  const [realTex, lidarTex] = await Promise.all([
    loadTextureFromDataUri(assets.p4_real),
    loadTextureFromDataUri(assets.p4_lidar),
  ]);

  const PLANE_W = REF_WIDTH * OVERSCAN;
  const PLANE_H = REF_HEIGHT * OVERSCAN;

  const stageGroup = new THREE.Group();
  scene.add(stageGroup);

  const planeGeom = new THREE.PlaneGeometry(PLANE_W, PLANE_H, 64, 36);
  const planeUniforms = {
    uReal: { value: realTex },
    uLidar: { value: lidarTex },
    uScanPos: { value: SCAN_DEFAULT },
    uTime: { value: 0.0 },
    uRelief: { value: 0.0 },
    uPointer: { value: new THREE.Vector2(0.5, 0.5) },
    uLaserActive: { value: 1.0 },
    uOverscan: { value: OVERSCAN },
    uTilt: { value: SCAN_TILT },
  };

  const planeMat = new THREE.ShaderMaterial({
    uniforms: planeUniforms,
    vertexShader: `
      uniform float uRelief;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        // Symmetrical gentle ground-to-horizon depth tilt keeps uReal & uLidar 100% pixel-locked
        float depthRamp = (0.46 - uv.y) * 1.05;
        vec3 pos = position + vec3(0.0, 0.0, depthRamp * uRelief);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uReal;
      uniform sampler2D uLidar;
      uniform float uScanPos;
      uniform float uTime;
      uniform vec2 uPointer;
      uniform float uLaserActive;
      uniform float uOverscan;
      uniform float uTilt;
      varying vec2 vUv;

      void main() {
        vec2 screenUv = (vUv - 0.5) * uOverscan + 0.5;

        vec3 realRaw = texture2D(uReal, vUv).rgb;
        vec3 lidarRaw = texture2D(uLidar, vUv).rgb;

        // Faithful architectural twilight clarity on real plate; crisp thermal red-gold & emerald clarity on LiDAR plate
        vec3 realCol = realRaw * vec3(1.06, 1.07, 1.10);
        vec3 lidarCol = lidarRaw * vec3(1.08, 1.08, 1.10);

        float seamX = uScanPos + (screenUv.y - 0.5) * uTilt;
        float signedDist = screenUv.x - seamX;
        float splitMask = smoothstep(-0.0016, 0.0016, signedDist);

        vec3 col = mix(realCol, lidarCol, splitMask);

        // Champagne-gold & alabaster optical laser scan curtain (calibrated in linear space)
        float absD = abs(signedDist);
        float scanWave = 0.92 + 0.08 * sin(screenUv.y * 15.0 - uTime * 2.1);

        float kCore = absD / 0.00135;
        float coreFilament = exp(-(kCore * kCore));

        float kSheath = absD / 0.0082;
        float goldSheath = exp(-(kSheath * kSheath));

        float kCouple = absD / 0.022;
        float structLum = dot(col, vec3(0.299, 0.587, 0.114));
        float edgeCoupling = exp(-(kCouple * kCouple)) * (0.26 + structLum * 0.74);

        // Delicate trailing optical wake strictly onto the LiDAR half
        float lidarWake = smoothstep(0.0, 0.0025, signedDist) * exp(-max(0.0, signedDist) * 28.0);

        vec3 alabaster = vec3(0.92, 0.87, 0.78);
        vec3 champagne = vec3(0.78, 0.52, 0.21);

        vec3 beam =
          alabaster * coreFilament * 0.85 +
          champagne * goldSheath * 0.36 * scanWave +
          champagne * lidarWake * 0.18 * scanWave +
          mix(champagne, alabaster, 0.35) * edgeCoupling * 0.12;

        col += beam * uLaserActive;

        // Localized top-left title cushion & bottom horizon feather — leaves center corridor 100% vivid
        float topLeftTitle = smoothstep(0.56, 0.04, screenUv.x) * smoothstep(0.72, 0.97, screenUv.y) * 0.44;
        float topQuiet = smoothstep(0.88, 1.04, screenUv.y) * 0.18;
        float bottomQuiet = smoothstep(0.20, -0.02, screenUv.y) * 0.46;

        vec3 obsidian = vec3(0.005, 0.007, 0.014);
        float veilAmt = clamp(topLeftTitle + topQuiet + bottomQuiet, 0.0, 0.58);
        col = mix(col, obsidian, veilAmt);

        // Preserve crisp optical seam legibility across top/bottom bands (zero yellow pointer haze)
        col += (alabaster * coreFilament * 0.45 + champagne * goldSheath * 0.12) * veilAmt * uLaserActive;

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });

  const planeMesh = new THREE.Mesh(planeGeom, planeMat);
  planeMesh.renderOrder = 0;
  stageGroup.add(planeMesh);

  // Sparse 3D spatial LiDAR motes floating gently in front of the LiDAR half for authentic Dolly Zoom parallax
  const moteCount = 84;
  const motePos = new Float32Array(moteCount * 3);
  const motePhase = new Float32Array(moteCount);
  const moteSize = new Float32Array(moteCount);
  const moteSpeed = new Float32Array(moteCount);

  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3 + 0] = (Math.random() - 0.5) * REF_WIDTH * 1.06;
    motePos[i * 3 + 1] = (Math.random() - 0.5) * REF_HEIGHT * 0.96;
    motePos[i * 3 + 2] = 0.85 + Math.random() * 4.6;
    motePhase[i] = Math.random() * Math.PI * 2;
    moteSize[i] = 2.4 + Math.random() * 3.0;
    moteSpeed[i] = 0.14 + Math.random() * 0.24;
  }

  const moteGeom = new THREE.BufferGeometry();
  moteGeom.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeom.setAttribute('aPhase', new THREE.BufferAttribute(motePhase, 1));
  moteGeom.setAttribute('aSize', new THREE.BufferAttribute(moteSize, 1));

  const moteUniforms = {
    uTime: { value: 0.0 },
    uScanPos: { value: SCAN_DEFAULT },
    uTilt: { value: SCAN_TILT },
    uOpacity: { value: 0.0 },
    uRefSize: { value: new THREE.Vector2(REF_WIDTH, REF_HEIGHT) },
  };

  const moteMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: moteUniforms,
    vertexShader: `
      attribute float aPhase;
      attribute float aSize;
      uniform float uTime;
      uniform float uScanPos;
      uniform float uTilt;
      uniform vec2 uRefSize;
      varying float vMask;
      varying float vTint;

      void main() {
        vec2 approxUv = position.xy / uRefSize + 0.5;
        float seamX = uScanPos + (approxUv.y - 0.5) * uTilt;
        float rightOfSeam = smoothstep(seamX + 0.015, seamX + 0.09, approxUv.x);
        float clearLeft = smoothstep(0.36, 0.50, approxUv.x);
        vMask = rightOfSeam * clearLeft * (0.65 + 0.35 * sin(uTime * 1.4 + aPhase));
        vTint = fract(aPhase * 1.73);

        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPos;
        gl_PointSize = clamp(aSize * (28.0 / max(8.0, -mvPos.z)), 1.5, 6.5);
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying float vMask;
      varying float vTint;

      void main() {
        vec2 d = gl_PointCoord - vec2(0.5);
        float r2 = dot(d, d);
        if (r2 > 0.25) discard;
        float soft = exp(-r2 * 14.0);
        vec3 col = mix(vec3(0.90, 0.75, 0.49), vec3(0.95, 0.93, 0.87), vTint);
        gl_FragColor = vec4(col, soft * vMask * uOpacity);
      }
    `,
  });

  const motes = new THREE.Points(moteGeom, moteMat);
  motes.renderOrder = 4;
  stageGroup.add(motes);

  let animTime = 3.5;
  let scanTarget = SCAN_DEFAULT;
  let scanVal = SCAN_DEFAULT;
  let autoScan = false;
  let autoScanDir = 1;
  let smoothMx = 0;
  let smoothMy = 0;

  function resetAnimation(instant = false) {
    animTime = instant ? 3.5 : 0;
    autoScan = false;
  }

  function setAnimTime(sec) {
    animTime = Math.max(0, Number(sec) || 0);
  }

  function setScanPos(v01, instant = false) {
    autoScan = false;
    const num = Number(v01);
    const clamped = THREE.MathUtils.clamp(Number.isFinite(num) ? num : SCAN_DEFAULT, SCAN_MIN, SCAN_MAX);
    scanTarget = clamped;
    if (instant) scanVal = clamped;
    return scanTarget;
  }

  function toggleAutoScan() {
    autoScan = !autoScan;
    if (autoScan) {
      autoScanDir = scanVal > 0.78 ? -1 : 1;
    } else {
      scanTarget = scanVal;
    }
    return autoScan;
  }

  function getScanPos() {
    return scanVal;
  }

  /**
   * @param {number} journeyOffset signed offset from P4 center:
   *   -1..0 = arriving from P3 twin towers, 0 = settled on P4, 0..+1 = pushing forward into P5
   */
  function update(dt, elapsed, pointer, opts = {}, journeyOffset = 0) {
    const reduced = Boolean(opts.reducedMotion);
    const lite = Boolean(opts.lite);
    const freeze = Boolean(opts.freezeAnimTime);
    const safeDt = Math.max(0, dt || 0);

    if (!freeze) {
      if (reduced) {
        animTime = 3.5;
        autoScan = false;
        scanVal = scanTarget;
      } else {
        animTime += safeDt;
        if (autoScan) {
          // Smooth architectural sweep with gentle edge deceleration between 0.14 and 0.88
          const minSweep = 0.14;
          const maxSweep = 0.88;
          const edgeDist = Math.min(scanVal - minSweep, maxSweep - scanVal);
          const edgeEase = THREE.MathUtils.clamp(edgeDist / 0.10, 0.28, 1.0);
          scanVal += autoScanDir * safeDt * 0.24 * edgeEase;
          if (scanVal >= maxSweep) {
            scanVal = maxSweep;
            autoScanDir = -1;
          } else if (scanVal <= minSweep) {
            scanVal = minSweep;
            autoScanDir = 1;
          }
          scanTarget = scanVal;
          opts.onScanSync?.(scanVal);
        } else {
          scanVal += (scanTarget - scanVal) * Math.min(1, safeDt * 7.5);
        }
      }
    } else {
      scanVal = scanTarget;
    }

    const enterT = easeInOutCubic(THREE.MathUtils.clamp(-journeyOffset, 0, 1));
    const exitT = easeInOutCubic(THREE.MathUtils.clamp(journeyOffset, 0, 1));
    const calm = 1 - Math.max(enterT, exitT);

    const dollyRaw = THREE.MathUtils.clamp((animTime - 0.12) / 1.55, 0, 1);
    const dollyT = easeInOutCubic(dollyRaw);

    // Hitchcock Dolly Zoom settle + continuous push/pull momentum strictly within 1.18x overscan
    const fovRest = THREE.MathUtils.lerp(FOV_TELE, FOV_WIDE, dollyT);
    const fov = THREE.MathUtils.lerp(THREE.MathUtils.lerp(fovRest, 30.0, enterT), 28.0, exitT);
    const dRest = HALF_H / Math.tan(THREE.MathUtils.degToRad(fovRest * 0.5));
    let d = THREE.MathUtils.lerp(dRest, dRest * 0.82, enterT);
    d = THREE.MathUtils.lerp(d, dRest * 0.78, exitT);

    const pointerScale = reduced ? 0 : dollyT * calm;
    const targetMx = THREE.MathUtils.clamp(pointer?.nx ?? 0, -1, 1) * pointerScale;
    const targetMy = THREE.MathUtils.clamp(pointer?.ny ?? 0, -1, 1) * pointerScale;
    smoothMx += (targetMx - smoothMx) * Math.min(1, safeDt * 4.8);
    smoothMy += (targetMy - smoothMy) * Math.min(1, safeDt * 4.8);

    const breathAmt = reduced ? 0 : dollyT * calm;
    const yaw = THREE.MathUtils.degToRad(
      THREE.MathUtils.lerp(0, 1.6, dollyT) * calm +
        smoothMx * 2.2 +
        Math.sin(elapsed * 0.30) * 0.32 * breathAmt
    );
    const pitch = THREE.MathUtils.degToRad(
      THREE.MathUtils.lerp(0, -1.1, dollyT) * calm -
        smoothMy * 1.3 +
        (exitT - enterT) * 1.2
    );

    const lookX = 0.18 * dollyT * calm;
    const lookY = -0.10 * dollyT * calm;

    camera.fov = fov;
    camera.position.set(
      lookX + Math.sin(yaw) * Math.cos(pitch) * d,
      lookY + Math.sin(pitch) * d,
      Math.cos(yaw) * Math.cos(pitch) * d
    );
    camera.lookAt(lookX, lookY, 0);
    camera.updateProjectionMatrix();

    planeUniforms.uScanPos.value = scanVal;
    planeUniforms.uTime.value = reduced ? 0.0 : elapsed;
    planeUniforms.uRelief.value = dollyT * 0.95;
    planeUniforms.uPointer.value.set(0.5 + smoothMx * 0.40, 0.5 - smoothMy * 0.40);
    planeUniforms.uLaserActive.value = THREE.MathUtils.lerp(0.35, 1.0, calm);

    const showMotes = !lite && !reduced && dollyT > 0.25 && calm > 0.15;
    motes.visible = showMotes;
    if (showMotes) {
      const posAttr = moteGeom.getAttribute('position');
      for (let i = 0; i < moteCount; i++) {
        let y = posAttr.getY(i) + moteSpeed[i] * safeDt * 0.32;
        if (y > REF_HEIGHT * 0.48) y = -REF_HEIGHT * 0.48;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
      moteUniforms.uTime.value = elapsed;
      moteUniforms.uScanPos.value = scanVal;
      moteUniforms.uOpacity.value = 0.36 * dollyT * calm;
    }
  }

  return {
    scene,
    camera,
    resetAnimation,
    setAnimTime,
    setScanPos,
    toggleAutoScan,
    getScanPos,
    update,
  };
}
