import * as THREE from 'three';
import { groundYAt } from './network.js';

const MAX_HEAT_NODES = 16;
const POINT_COUNT = 54400;
const SCAN_SECONDS = 0.85;
const ACTIVE_THRESHOLD = 0.005;
const EXCLUDED = /TwinFlow_|步行者|足底接触影|车体|灯面|SkyDome|细雨|湿雾|水膜|动态信号|车流|(?:^|[^a-z])(?:rain|mist|drizzle|sedan|suv|bus|hero)/i;

const colorLiteral = hex => {
  const { r, g, b } = new THREE.Color(hex);
  return `vec3(${r.toFixed(6)}, ${g.toFixed(6)}, ${b.toFixed(6)})`;
};

const palette = {
  body: colorLiteral(0x202d42),
  silver: colorLiteral(0xcbd5e1),
  white: colorLiteral(0xe2e8f0),
  ice: colorLiteral(0xbae6fd),
  fog: colorLiteral(0x34465f),
  zenith: colorLiteral(0x162033),
  horizon: colorLiteral(0x475569),
  amber: colorLiteral(0xfde047),
  coral: colorLiteral(0xfb7185),
  mint: colorLiteral(0x34d399),
};

const colorVertex = `
  vCloudTint = vec3(1.0);
  #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
    vCloudTint *= vec3(color);
  #endif
  #ifdef USE_INSTANCING_COLOR
    vCloudTint *= instanceColor;
  #endif
`;

const surfaceVaryings = `
  varying vec3 vCloudWorld;
  varying vec3 vCloudTint;
`;

const surfaceFragment = `
  ${surfaceVaryings}
  uniform float uScanProgress;
  uniform float uModeMix;
  uniform float uScanActive;
  uniform float uDotSpacing;

  float cloudScanPosition(vec3 p) {
    return clamp((p.z + p.x * 0.22 + 5750.0) / 11500.0, 0.0, 1.0);
  }

  float cloudLocalMix(float scan) {
    float edge = mix(-0.09, 1.09, uScanProgress);
    float sweep = 1.0 - smoothstep(edge - 0.075, edge + 0.075, scan);
    return (sweep * 0.78 + uModeMix * 0.22) * smoothstep(0.0, 0.045, uModeMix);
  }

  vec3 cloudSurface() {
    vec3 world = vCloudWorld;
    vec3 ray = world - cameraPosition;
    float distanceM = length(ray);
    vec3 dx = dFdx(world), dy = dFdy(world);
    vec3 normal = normalize(cross(dx, dy) + vec3(0.00000001));
    vec3 axis = abs(normal);
    vec2 uv = axis.y > max(axis.x, axis.z) ? world.xz : axis.x > axis.z ? world.zy : world.xy;
    vec2 spacing = vec2(uDotSpacing, uDotSpacing * (axis.y > 0.7 ? 1.0 : 0.78));
    vec2 cell = uv / spacing;
    vec2 footprint = fwidth(cell);
    float frequency = max(footprint.x, footprint.y);
    vec2 offset = fract(cell) - 0.5;
    float radius = length(offset);
    float feather = clamp(frequency * 0.52, 0.018, 0.34);
    float dotMask = 1.0 - smoothstep(max(0.0, 0.17 - feather), 0.17 + feather, radius);
    float seed = fract(sin(dot(floor(cell), vec2(127.1, 311.7))) * 43758.5453);
    float dots = mix(dotMask * (0.48 + seed * 0.52), 0.106, smoothstep(0.42, 1.45, frequency));
    float height = smoothstep(8.0, 168.0, world.y);
    float tower = smoothstep(40.0, 135.0, world.y);
    float rim = pow(1.0 - abs(dot(normal, ray / max(distanceM, 0.01))), 2.0);
    vec3 pointColor = mix(${palette.silver}, mix(${palette.white}, ${palette.ice}, rim),
      clamp(0.7 * height + 0.53 * rim, 0.0, 1.0));
    float shade = mix(0.80, 1.28, axis.y) + height * 0.28;
    float tint = 0.83 + 0.17 * clamp(dot(vCloudTint, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
    vec3 body = ${palette.body} * shade * tint;
    float density = mix(0.43, 1.05, smoothstep(1.0, 14.0, world.y)) + tower * (0.26 + 0.26 * rim);
    vec3 color = mix(body, pointColor, clamp(dots * density * (0.67 + 0.5 * height), 0.0, 1.0));
    color += ${palette.ice} * tower * (0.025 + 0.041 * rim);
    float scanEdge = mix(-0.09, 1.09, uScanProgress);
    float beam = exp(-pow((cloudScanPosition(world) - scanEdge) / 0.009, 2.0)) * uScanActive;
    color += ${palette.ice} * beam * (0.024 + dots * 0.21);
    float fog = 1.0 - exp(-pow(max(0.0, distanceM - 85.0) / 3900.0, 1.55));
    float horizon = smoothstep(4750.0, 7250.0, distanceM);
    return mix(mix(color, ${palette.fog}, fog), ${palette.horizon}, horizon);
  }
`;

function plumeGeometry() {
  const position = new Float32Array(POINT_COUNT * 3);
  const seeds = new Float32Array(POINT_COUNT);
  const nodeIndices = new Float32Array(POINT_COUNT);
  const ring = new Float32Array(POINT_COUNT);
  let state = 20261206;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };

  for (let i = 0; i < POINT_COUNT; i++) {
    const node = i % (MAX_HEAT_NODES + 1);
    const trail = node === MAX_HEAT_NODES;
    const theta = random() * Math.PI * 2;
    const rim = !trail && random() < 0.32;
    const radius = rim ? 0.74 + 0.26 * random() : 0.83 * Math.sqrt(random());
    const lobe = 0.62 + 0.38 * Math.cos(theta * 4 + radius * 9) ** 2;
    const height = rim ? random() ** 2 * 0.14 : random() ** 0.85 * lobe * (1 - radius * 0.55);
    position.set(trail
      ? [244 + (random() - 0.5) * 17, 2.6 + random() * 2.3, -911 + random() * 1580]
      : [Math.cos(theta) * radius, height, Math.sin(theta) * radius], i * 3);
    seeds[i] = random();
    nodeIndices[i] = node;
    ring[i] = Number(rim);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute('aNode', new THREE.BufferAttribute(nodeIndices, 1));
  geometry.setAttribute('aRing', new THREE.BufferAttribute(ring, 1));
  return geometry;
}

function buildParticles(uniforms) {
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    vertexShader: `
      attribute float aNode;
      attribute float aRing;
      attribute float aSeed;
      uniform float uTime;
      uniform float uModeMix;
      uniform float uPixelRatio;
      uniform vec4 uHeatPos[${MAX_HEAT_NODES}];
      uniform vec4 uHeatMeta[${MAX_HEAT_NODES}];
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec3 p = position;
        float alpha, size;
        vec3 color;
        float drift = sin(uTime * 0.75 + aSeed * 18.85);
        if (aNode < float(${MAX_HEAT_NODES})) {
          int i = int(aNode);
          vec4 hp = uHeatPos[i];
          vec4 hm = uHeatMeta[i];
          float hot = max(hm.x, hm.z);
          float intensity = max(hot, hm.y);
          float radial = length(p.xz);
          float rise = p.y;
          // Warm cores sit close to the roof or pavement and turn coral as they rise and spread.
          float heat = max(hm.z, smoothstep(0.31, 0.88, radial * 0.72 + rise * 0.94));
          color = hot > 0.0 ? mix(${palette.amber}, ${palette.coral}, heat) : ${palette.mint};
          float height = mix(19.0, 32.0, hot);
          p = hp.xyz + vec3(p.x * hp.w + drift * 1.6,
            0.4 + rise * height + (1.0 - aRing) * (0.8 + drift * 0.8), p.z * hp.w);
          float ripple = 0.75 + 0.25 * sin(radial * 24.0 - uTime * 2.9 + aSeed);
          alpha = hm.w * intensity * mix(0.54, 0.33 * ripple, aRing) * (0.84 + 0.16 * drift);
          size = mix(4300.0, 7400.0, aRing) * (0.65 + aSeed * 0.45);
        } else {
          p.z = -911.0 + mod(p.z + 911.0 + uTime * (18.0 + aSeed * 14.0), 1580.0);
          float wave = pow(0.5 + 0.5 * sin(p.z * 0.092 - uTime * 4.0), 5.0);
          color = mix(${palette.amber}, ${palette.ice}, step(0.38, aSeed));
          alpha = 0.19 + 0.53 * wave;
          size = 3300.0 + 2100.0 * wave;
        }
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        float metres = max(1.0, -view.z);
        gl_PointSize = clamp(size / metres, 1.25, 8.0) * uPixelRatio;
        vColor = color;
        vAlpha = uModeMix * alpha * (1.0 - smoothstep(2200.0, 5200.0, metres));
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec2 center = gl_PointCoord * 2.0 - 1.0;
        float radius = dot(center, center);
        float core = exp(-radius * 7.0);
        float halo = (1.0 - smoothstep(0.0, 1.0, radius)) * 0.27;
        gl_FragColor = vec4(vColor, vAlpha * (core * 0.73 + halo) * (1.0 - smoothstep(0.72, 1.0, radius)));
        #include <colorspace_fragment>
      }
    `,
  });
  const points = new THREE.Points(plumeGeometry(), material);
  points.name = 'TwinFlow_LiDAR_Plumes';
  points.frustumCulled = false;
  points.renderOrder = 10;
  points.visible = false;
  return points;
}

export function createPointCloudController(scene, getWorldVisualRoots, initialBgColor) {
  const modeUniform = { value: 0 };
  const uniforms = {
    uModeMix: modeUniform,
    uScanProgress: { value: 0 },
    uScanActive: { value: 0 },
    uDotSpacing: { value: 2.2 },
  };
  const particleUniforms = {
    uModeMix: modeUniform,
    uTime: { value: 0 },
    uPixelRatio: { value: Math.min(globalThis.devicePixelRatio ?? 1, 2) },
    uHeatPos: { value: Array.from({ length: MAX_HEAT_NODES }, () => new THREE.Vector4(0, 0, 0, 1)) },
    uHeatMeta: { value: Array.from({ length: MAX_HEAT_NODES }, () => new THREE.Vector4()) },
  };
  const points = buildParticles(particleUniforms);
  scene.add(points);

  const meshMaterials = new Map(), transitionMaterials = new Map(), surfaceMaterials = new Map(), skyMaterials = new Map();
  const sceneBackground = initialBgColor?.isColor ? initialBgColor.clone() : scene.background?.clone?.();
  const twilightFog = new THREE.Color(0x253349);
  const cloudBackground = new THREE.Color(0x253349);
  const fogColor = new THREE.Color(), lastFog = new THREE.Color();
  let originalBackground, fogOwner;
  let enabled = false, forceCinema = false, target = 0, effectiveMix = 0;
  let elapsed = SCAN_SECONDS, fromMix = 0, lastTime, lastCollection = -Infinity;
  let surfacePhase = 0, disposed = false;

  function surfaceFor(material, vertexColors) {
    const key = [material.side, vertexColors, material.polygonOffset, material.polygonOffsetFactor, material.polygonOffsetUnits].join(':');
    if (!surfaceMaterials.has(key)) {
      surfaceMaterials.set(key, new THREE.ShaderMaterial({
        name: 'TwinFlow_LiDAR_Surface',
        uniforms,
        side: material.side,
        vertexColors,
        polygonOffset: material.polygonOffset,
        polygonOffsetFactor: material.polygonOffsetFactor,
        polygonOffsetUnits: material.polygonOffsetUnits,
        vertexShader: `
          ${surfaceVaryings}
          void main() {
            vec4 local = vec4(position, 1.0);
            #ifdef USE_INSTANCING
              local = instanceMatrix * local;
            #endif
            vCloudWorld = (modelMatrix * local).xyz;
            ${colorVertex}
            gl_Position = projectionMatrix * modelViewMatrix * local;
          }
        `,
        fragmentShader: `
          ${surfaceFragment}
          void main() {
            gl_FragColor = vec4(cloudSurface(), 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      }));
    }
    return surfaceMaterials.get(key);
  }

  function transitionFor(material, surface) {
    if (transitionMaterials.has(material)) return transitionMaterials.get(material);
    if (material.isShaderMaterial || material.isRawShaderMaterial) return surface;
    // Keep cinema lighting on the unswept side using the original material's compile hooks.
    // Each source material shares one transition variant across all of its meshes.
    const copy = material.clone();
    const cacheKey = material.customProgramCacheKey();
    copy.customProgramCacheKey = () => `${cacheKey}|twinflow-lidar-scan`;
    copy.onBeforeCompile = function (shader, renderer) {
      material.onBeforeCompile.call(this, shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = surfaceVaryings + shader.vertexShader.replace('#include <project_vertex>', `
        #include <project_vertex>
        vCloudWorld = cameraPosition + (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;
        ${colorVertex}
      `);
      const end = shader.fragmentShader.lastIndexOf('}');
      shader.fragmentShader = surfaceFragment + shader.fragmentShader.slice(0, end) + `
        float cloudScanMix = cloudLocalMix(cloudScanPosition(vCloudWorld));
        vec3 cloudOutput = cloudSurface();
        #ifdef TONE_MAPPING
          cloudOutput = toneMapping(cloudOutput);
        #endif
        gl_FragColor = mix(gl_FragColor, linearToOutputTexel(vec4(cloudOutput, 1.0)), cloudScanMix);
      }`;
    };
    transitionMaterials.set(material, copy);
    return copy;
  }

  function collectWorld() {
    const visited = new Set();
    const heroRoots = new Set(scene.children.filter(root =>
      !root.isMesh && root.getObjectByName('wheel_fl') && root.getObjectByName('wheel_rr')));
    function visit(node) {
      if (!node || visited.has(node) || heroRoots.has(node) || EXCLUDED.test(node.name ?? '')) return;
      visited.add(node);
      if (!node.visible) return;
      const animated = node.isSkinnedMesh || node.instanceMatrix?.usage === THREE.DynamicDrawUsage;
      if (node.isMesh && !animated && node.renderOrder < 4000 && node.geometry?.attributes?.position && node.material && !meshMaterials.has(node)) {
        const original = node.material;
        const materials = Array.isArray(original) ? original : [original];
        const eligible = materials.map(material => material.visible && material.depthTest
          && material.blending !== THREE.AdditiveBlending && (!material.transparent || material.depthWrite));
        if (eligible.some(Boolean)) {
          const surface = materials.map((material, i) => eligible[i]
            ? surfaceFor(material, Boolean(material.vertexColors && node.geometry.attributes.color))
            : material);
          const transition = materials.map((material, i) => eligible[i] ? transitionFor(material, surface[i]) : material);
          meshMaterials.set(node, {
            original,
            surface: Array.isArray(original) ? surface : surface[0],
            transition: Array.isArray(original) ? transition : transition[0],
          });
        }
      }
      for (const child of node.children) visit(child);
    }
    for (const root of getWorldVisualRoots() ?? []) {
      let parent = root?.parent;
      while (parent && parent.visible && !heroRoots.has(parent) && !EXCLUDED.test(parent.name ?? '')) parent = parent.parent;
      if (!parent) visit(root);
    }

    scene.traverse(node => {
      const m = node.material;
      if (!node.isMesh || skyMaterials.has(node) || !m) return;
      // atmosphere.js uses an unnamed back-facing far-depth sphere.
      if (!/SkyDome/i.test(node.name) && !(node.renderOrder === 5000 && m.isShaderMaterial && m.side === THREE.BackSide)) return;
      const record = { original: m, visible: node.visible, twilight: null };
      if (m.isShaderMaterial && !m.isRawShaderMaterial) {
        const twilight = m.clone();
        twilight.uniforms = { ...m.uniforms, uTwinSkyMix: modeUniform };
        twilight.vertexShader = `varying vec3 vTwinSkyRay;\n` + m.vertexShader.replace(
          /void\s+main\s*\(\s*\)\s*\{/,
          '$& vTwinSkyRay = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition;',
        );
        const end = m.fragmentShader.lastIndexOf('}');
        twilight.fragmentShader = 'varying vec3 vTwinSkyRay; uniform float uTwinSkyMix;\n' + m.fragmentShader.slice(0, end) + `
          vec3 twilightColor = mix(${palette.horizon}, ${palette.zenith},
            smoothstep(0.0, 0.54, max(0.0, normalize(vTwinSkyRay).y)));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(twilightColor, 1.0)).rgb, uTwinSkyMix);
        }`;
        record.twilight = twilight;
      }
      skyMaterials.set(node, record);
    });
  }

  function restore() {
    for (const [mesh, { original }] of meshMaterials) mesh.material = original;
    meshMaterials.clear();
    for (const [sky, { original, visible, twilight }] of skyMaterials) {
      sky.material = original;
      sky.visible = visible;
      twilight?.dispose();
    }
    skyMaterials.clear();
    if (scene.background === cloudBackground) {
      scene.background = originalBackground;
      if (scene.background?.isColor && sceneBackground?.isColor) scene.background.copy(sceneBackground);
    }
    if (fogOwner && fogOwner.color.equals(lastFog)) fogOwner.color.copy(fogColor);
    fogOwner = undefined;
    surfacePhase = 0;
    points.visible = false;
  }

  return {
    setEnabled(flag) { enabled = Boolean(flag); },
    isEnabled() { return enabled; },
    isEffectivelyActive() { return effectiveMix > ACTIVE_THRESHOLD; },
    setForceCinema(flag) { forceCinema = Boolean(flag); },

    updateHeatNodes(nodes = []) {
      for (let i = 0; i < MAX_HEAT_NODES; i++) {
        const node = nodes[i];
        const meta = particleUniforms.uHeatMeta.value[i];
        if (!Number.isFinite(node?.x) || !Number.isFinite(node?.z)) {
          meta.set(0, 0, 0, 0);
          continue;
        }
        particleUniforms.uHeatPos.value[i].set(node.x, node.y ?? groundYAt(node.x, node.z), node.z, Math.max(1, node.radius ?? 60));
        meta.set(node.pressure ?? 0, node.surplus ?? 0, node.closure ?? 0, 1);
      }
    },

    update(nowSec, camera, dt) {
      if (disposed) return;
      // The scan is a wall-clock transition, including frames spent compiling its shaders.
      const step = Math.max(0, nowSec - (lastTime ?? nowSec));
      lastTime = nowSec;
      particleUniforms.uTime.value = nowSec;
      const desired = Number(enabled && !forceCinema && (!camera || camera.position.y >= 65));
      if (desired !== target) {
        fromMix = effectiveMix;
        target = desired;
        elapsed = Number.isFinite(dt) ? Math.min(step, Math.max(0, dt)) : 0;
      } else {
        elapsed = Math.min(SCAN_SECONDS, elapsed + step);
      }
      const t = elapsed / SCAN_SECONDS;
      effectiveMix = THREE.MathUtils.lerp(fromMix, target, t * t * (3 - 2 * t));
      modeUniform.value = uniforms.uScanProgress.value = effectiveMix;
      uniforms.uScanActive.value = Number(t < 1);

      if (effectiveMix <= ACTIVE_THRESHOLD) {
        if (surfacePhase) restore();
        return;
      }

      const nextPhase = effectiveMix >= 0.9999 ? 2 : 1;
      const refresh = !surfacePhase || surfacePhase !== nextPhase || nowSec - lastCollection >= 1;
      if (refresh) {
        if (!surfacePhase) originalBackground = scene.background;
        collectWorld();
        lastCollection = nowSec;
        for (const [mesh, record] of meshMaterials) mesh.material = nextPhase === 2 ? record.surface : record.transition;
        for (const [sky, record] of skyMaterials) if (record.twilight) sky.material = record.twilight;
        surfacePhase = nextPhase;
      }
      for (const [sky, record] of skyMaterials) {
        if (!record.twilight) sky.visible = record.visible && effectiveMix < 0.5;
      }
      points.visible = true;
      if (sceneBackground?.isColor) cloudBackground.copy(sceneBackground);
      else cloudBackground.setHex(0x475569);
      cloudBackground.lerp(twilightFog, effectiveMix);
      scene.background = cloudBackground;
      if (scene.fog?.color) {
        if (scene.fog !== fogOwner || !scene.fog.color.equals(lastFog)) fogColor.copy(scene.fog.color);
        fogOwner = scene.fog;
        lastFog.copy(fogColor).lerp(cloudBackground, effectiveMix * 0.78);
        scene.fog.color.copy(lastFog);
      }
    },

    setRenderQuality({ pixelRatio, particleScale, dotSpacing } = {}) {
      if (Number.isFinite(pixelRatio)) particleUniforms.uPixelRatio.value = THREE.MathUtils.clamp(pixelRatio, 0.5, 3);
      if (Number.isFinite(particleScale)) points.geometry.setDrawRange(0, Math.round(POINT_COUNT * THREE.MathUtils.clamp(particleScale, 0, 1)));
      if (Number.isFinite(dotSpacing)) uniforms.uDotSpacing.value = Math.max(0.45, dotSpacing);
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      enabled = false;
      effectiveMix = 0;
      restore();
      points.removeFromParent();
      points.geometry.dispose();
      points.material.dispose();
      for (const material of surfaceMaterials.values()) material.dispose();
      for (const material of transitionMaterials.values()) material.dispose();
      surfaceMaterials.clear();
      transitionMaterials.clear();
    },
  };
}
