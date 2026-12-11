/**
 * Scene 9 — Engineering Credibility, AI Transparency & 6/6 Deterministic Audit:
 * - Dedicated elevated 1920x1080 real-3D architectural vantage above Guomao 360 & Nongye Road Viaduct
 *   looking north along Huayuan Road toward Zhenghong Twin Towers (`p9_corridor.webp`, eye [690, 235, 920])
 * - Subtle architectural blueprint edge highlight + crisp twilight neutrality (zero yellow haze!)
 * - 3D depth-sandwiched datum hairlines + subtle atmospheric champagne dust motes
 * - Clean bottom-third obsidian horizon band + open upper-right deep-indigo sky for >12:1 contrast
 * - Directly feeds Scheme B Grand Finale 3D crane pull-out (`t8_9.mp4`) into P10 panoramic finale!
 */

import * as THREE from 'three';

const ASPECT = 16 / 9;
const REF_HEIGHT = 18.0;
const REF_WIDTH = REF_HEIGHT * ASPECT; // 32.0
const HALF_H = REF_HEIGHT * 0.5;
const OVERSCAN = 1.12;
const FOV_TELE = 14.0;
const FOV_WIDE = 35.0;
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

function makeSoftDustTexture() {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(48, 48, 2, 48, 48, 46);
  grad.addColorStop(0.0, 'rgba(242, 211, 156, 0.88)');
  grad.addColorStop(0.35, 'rgba(229, 190, 126, 0.30)');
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

export async function createP9Scene(assets) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x080a0f);

  const camera = new THREE.PerspectiveCamera(FOV_TELE, ASPECT, 0.5, 900);
  camera.position.set(0, 0, D_TELE);
  camera.lookAt(0, 0, 0);

  const texCorridor = await loadTextureFromDataUri(assets.p9_corridor || assets.p3_bg);

  const stageGroup = new THREE.Group();
  scene.add(stageGroup);

  const planeW = REF_WIDTH * OVERSCAN;
  const planeH = REF_HEIGHT * OVERSCAN;
  const planeGeom = new THREE.PlaneGeometry(planeW, planeH, 64, 36);
  const planeUniforms = {
    uMap: { value: texCorridor },
    uTime: { value: 0.0 },
    uRelief: { value: 0.0 },
    uOverscan: { value: OVERSCAN },
  };

  const planeMat = new THREE.ShaderMaterial({
    uniforms: planeUniforms,
    vertexShader: `
      uniform float uRelief;
      varying vec2 vUv;
      varying vec4 vClipPos;
      void main() {
        vUv = uv;
        // Gentle symmetrical horizon-to-foreground depth plane (zero building drift!)
        float depthRamp = (0.48 - uv.y) * 1.15;
        vec3 pos = position + vec3(0.0, 0.0, depthRamp * uRelief);
        vClipPos = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        gl_Position = vClipPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uTime;
      uniform float uOverscan;
      varying vec2 vUv;
      varying vec4 vClipPos;

      void main() {
        vec2 uv = clamp(vUv, vec2(0.002), vec2(0.998));
        vec3 base = texture2D(uMap, uv).rgb;
        float lum = dot(base, vec3(0.299, 0.587, 0.114));

        // Delicate architectural structural edge highlight (only on lit landmarks/viaduct, zero noise!)
        vec2 px = vec2(0.0010, 0.0018);
        float lumR = dot(texture2D(uMap, clamp(uv + vec2(px.x, 0.0), 0.002, 0.998)).rgb, vec3(0.299, 0.587, 0.114));
        float lumU = dot(texture2D(uMap, clamp(uv + vec2(0.0, px.y), 0.002, 0.998)).rgb, vec3(0.299, 0.587, 0.114));
        float edgeDelta = smoothstep(0.025, 0.14, abs(lum - lumR) + abs(lum - lumU));

        // Pure crisp architectural twilight with cool sapphire balance (ZERO yellow haze!)
        vec3 obsidian = vec3(0.005, 0.008, 0.016);
        vec3 silverBlue = vec3(0.56, 0.72, 0.96);
        float skyMask = smoothstep(0.55, 0.88, uv.y);
        vec3 col = base * mix(vec3(1.06, 1.08, 1.14), vec3(0.90, 0.94, 1.08), skyMask * 0.42);
        col += silverBlue * edgeDelta * (1.0 - skyMask) * 0.14;

        // Clean bottom-horizon reading band (screenUv.y < 0.44) + subtle upper-right headline pocket
        // Leaves middle corridor skyline (y = 0.44..0.82) 100% vivid and unobstructed!
        vec2 screenUv = (vClipPos.xy / max(0.0001, vClipPos.w)) * 0.5 + 0.5;
        float bottomHorizon = smoothstep(0.47, 0.04, screenUv.y) * 0.76;
        float topRightPocket = smoothstep(0.38, 0.88, screenUv.x) * smoothstep(0.72, 0.96, screenUv.y) * 0.34;
        float topQuiet = smoothstep(0.90, 1.04, screenUv.y) * 0.16;
        float veilAmt = clamp(bottomHorizon + topRightPocket + topQuiet, 0.0, 0.80);
        col = mix(col, obsidian, veilAmt);

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });

  const planeMesh = new THREE.Mesh(planeGeom, planeMat);
  planeMesh.renderOrder = 0;
  stageGroup.add(planeMesh);

  // Subtle 3D architectural datum hairlines hovering cleanly in sky/horizon depth (zero clutter over towers)
  function createBlueprintDatum(z, yVals, xVals, colorHex, opacity, renderOrder) {
    const pts = [];
    for (const y of yVals) {
      pts.push(new THREE.Vector3(-19.0, y, z), new THREE.Vector3(19.0, y, z));
    }
    for (const x of xVals) {
      pts.push(new THREE.Vector3(x, -9.5, z), new THREE.Vector3(x, 9.5, z));
    }
    const geom = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const lines = new THREE.LineSegments(geom, mat);
    lines.renderOrder = renderOrder;
    stageGroup.add(lines);
    return { lines, mat, baseOpacity: opacity };
  }

  const datumBack = createBlueprintDatum(1.1, [-0.8, 4.6], [-11.5, 4.2], 0x62cfaf, 0.11, 2);
  const datumFront = createBlueprintDatum(2.8, [-2.2], [11.8], 0xe5be7e, 0.09, 3);

  // Whisper-quiet champagne atmospheric dust motes floating in elevated foreground depth
  const dustTex = makeSoftDustTexture();
  const dustCount = 28;
  const dustPos = new Float32Array(dustCount * 3);
  const dustSeeds = [];
  for (let i = 0; i < dustCount; i++) {
    const s = {
      x: -14.5 + ((i * 59) % 100) / 100 * 29.0,
      y: -3.5 + ((i * 37) % 100) / 100 * 11.5,
      z: 1.6 + (i % 5) * 0.75,
      spd: 0.14 + (i % 5) * 0.035,
      phase: i * 1.43,
    };
    dustSeeds.push(s);
    dustPos[i * 3 + 0] = s.x;
    dustPos[i * 3 + 1] = s.y;
    dustPos[i * 3 + 2] = s.z;
  }
  const dustGeom = new THREE.BufferGeometry();
  dustGeom.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    map: dustTex,
    color: 0xe5be7e,
    size: 0.24,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeom, dustMat);
  dustPoints.renderOrder = 4;
  stageGroup.add(dustPoints);

  let animTime = 3.5;
  let smoothMx = 0;
  let smoothMy = 0;

  function resetAnimation(instantFinal = false) {
    animTime = instantFinal ? 3.5 : 0;
  }

  function setAnimTime(sec) {
    animTime = Math.max(0, sec);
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

    const dollyRaw = THREE.MathUtils.clamp((animTime - 0.14) / 1.68, 0, 1);
    const dollyT = easeInOutCubic(dollyRaw);

    const arcSurge = Math.sin(THREE.MathUtils.clamp((animTime - 0.16) / 1.75, 0, 1) * Math.PI);
    const arcSettle = easeOutExpo(THREE.MathUtils.clamp((animTime - 0.16) / 2.0, 0, 1));
    const autoYawDeg = reduced ? -0.35 : -(arcSurge * 1.1 + arcSettle * 0.35);
    const autoPitchDeg = reduced ? 0.12 : arcSurge * 0.38 + arcSettle * 0.12;

    const fov = THREE.MathUtils.lerp(FOV_TELE, FOV_WIDE, dollyT);
    const dRest = (HALF_H / Math.tan(THREE.MathUtils.degToRad(fov * 0.5))) * 0.96;
    let d = THREE.MathUtils.lerp(dRest, dRest * 0.94, enterT);
    d = THREE.MathUtils.lerp(d, dRest * 0.92, exitT);

    const pointerScale = reduced ? 0 : dollyT * calm;
    const targetMx = THREE.MathUtils.clamp(pointer.nx || 0, -1, 1) * pointerScale;
    const targetMy = THREE.MathUtils.clamp(pointer.ny || 0, -1, 1) * pointerScale;
    smoothMx += (targetMx - smoothMx) * Math.min(1, dt * 5.0);
    smoothMy += (targetMy - smoothMy) * Math.min(1, dt * 5.0);

    const breathAmt = reduced ? 0 : dollyT * calm;
    const orbitYaw = THREE.MathUtils.degToRad(
      autoYawDeg * calm + smoothMx * 1.8 + Math.sin(elapsed * 0.29) * 0.24 * breathAmt
    );
    const orbitPitch = THREE.MathUtils.degToRad(
      autoPitchDeg * calm - smoothMy * 1.0 + Math.cos(elapsed * 0.22) * 0.15 * breathAmt
    );

    camera.fov = fov;
    camera.position.set(
      Math.sin(orbitYaw) * Math.cos(orbitPitch) * d,
      Math.sin(orbitPitch) * d,
      Math.cos(orbitYaw) * Math.cos(orbitPitch) * d
    );
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();

    planeUniforms.uTime.value = reduced ? 0 : elapsed;
    planeUniforms.uRelief.value = dollyT * 0.92;

    const revealAlpha = THREE.MathUtils.smoothstep(dollyT, 0.2, 0.85) * (1 - THREE.MathUtils.smoothstep(transit, 0.08, 0.55));
    datumBack.mat.opacity = datumBack.baseOpacity * revealAlpha;
    datumFront.mat.opacity = datumFront.baseOpacity * revealAlpha;

    dustPoints.visible = !lite && revealAlpha > 0.08;
    if (dustPoints.visible) {
      const posAttr = dustGeom.getAttribute('position');
      const move = reduced ? 0 : 1;
      for (let i = 0; i < dustCount; i++) {
        const s = dustSeeds[i];
        s.y += s.spd * dt * move;
        if (s.y > 8.2) s.y = -3.8;
        const dx = s.x + Math.sin(elapsed * 0.34 + s.phase) * 0.24 * move;
        posAttr.setXYZ(i, dx, s.y, s.z);
      }
      posAttr.needsUpdate = true;
      dustMat.opacity = 0.28 * revealAlpha;
    }
  }

  return {
    scene,
    camera,
    resetAnimation,
    setAnimTime,
    update,
  };
}
