import * as THREE from 'three';
import { groundYAt } from './network.js';

const MAX_HEAT_NODES = 16;
const POINT_COUNT = 65000;
const SCAN_SECONDS = 0.85;
const EXCLUDED = /TwinFlow_|步行者|足底接触影|车体|灯面|SkyDome|细雨|湿雾|水膜|动态信号|车流|(?:^|[^a-z])(?:rain|mist|drizzle|sedan|suv|bus|hero)/i;
const INTERIORS = /展厅|橱窗|室内|桌椅|陈列|扶梯|书架|吊灯|踢脚|倒角|座椅|轮胎|内饰|leather|interior|Colab_GI_Carrier/i;
const LANDMARKS = /双塔|正弘.*塔楼|国贸.*(?:360.*塔|北塔|南塔|塔楼)|钟楼/;
const LUMA = new THREE.Vector3(0.2126, 0.7152, 0.0722);

function linearColor(hex) {
  const { r, g, b } = new THREE.Color(hex);
  return `vec3(${r.toFixed(6)}, ${g.toFixed(6)}, ${b.toFixed(6)})`;
}

const palette = {
  ink: linearColor(0x070d1a),
  navy: linearColor(0x101d32),
  slate: linearColor(0x1c2d4a),
  silver: linearColor(0xf1f5f9),
  ice: linearColor(0x7dd3fc),
  zenith: linearColor(0x0a1222),
  upper: linearColor(0x1b273d),
  horizon: linearColor(0x5e4f5c),
  warmHorizon: linearColor(0x745a62),
  amber: linearColor(0xfbbf24),
  coral: linearColor(0xfb7185),
  mint: linearColor(0x34d399),
};

export function classifyCloudSurface(name, bounds, pavement = false) {
  if (EXCLUDED.test(name) || INTERIORS.test(name)) return -1;
  if (pavement || (bounds.max.y <= 1.2 && bounds.max.y - bounds.min.y <= 2.4)) return 0;
  if (/远城区|研究区外/.test(name)) return 1;
  return bounds.max.y > 45 || LANDMARKS.test(name) ? 3 : 2;
}

function skyDome() {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(9200, 32, 18), new THREE.ShaderMaterial({
    name: 'TwinFlow_LiDAR_Sky',
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position.z = gl_Position.w;
      }
    `,
    fragmentShader: `
      varying vec3 vDirection;
      void main() {
        vec3 d = normalize(vDirection);
        float west = clamp(-d.x * 0.48 - d.z * 0.2 + 0.46, 0.0, 1.0);
        vec3 horizon = mix(${palette.horizon}, ${palette.warmHorizon}, west);
        vec3 blue = mix(${palette.upper}, ${palette.zenith}, smoothstep(0.14, 0.91, d.y));
        gl_FragColor = vec4(mix(blue, horizon, exp(-abs(d.y) * 8.5)), 1.0);
      }
    `,
  }));
  mesh.name = 'TwinFlow_LiDAR_Sky';
  mesh.frustumCulled = false;
  mesh.renderOrder = 5000;
  return mesh;
}

function surfaceMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    name: 'TwinFlow_LiDAR_Surface',
    uniforms,
    side: THREE.DoubleSide,
    toneMapped: false,
    vertexShader: `
      attribute float aCloudClass, aCloudLuma;
      varying vec3 vCloudWorld, vCloudNormal;
      varying float vCloudClass, vCloudLuma;
      void main() {
        vCloudWorld = position;
        vCloudNormal = normal;
        vCloudClass = aCloudClass;
        vCloudLuma = aCloudLuma;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec4 uHeatPos[${MAX_HEAT_NODES}], uHeatMeta[${MAX_HEAT_NODES}];
      uniform sampler2D uFringeRoadGlow;
      uniform float uFringeRadius, uHasRoadGlow, uDotSpacing;
      varying vec3 vCloudWorld, vCloudNormal;
      varying float vCloudClass, vCloudLuma;

      float lattice(vec2 cell, float radius) {
        vec2 footprint = fwidth(cell);
        float frequency = max(footprint.x, footprint.y);
        float feather = clamp(frequency * 0.5, 0.015, 0.31);
        float dotRadius = length(fract(cell) - 0.5);
        float dotMask = 1.0 - smoothstep(max(0.0, radius - feather), radius + feather, dotRadius);
        return mix(dotMask, radius * radius * 3.14159, smoothstep(0.2, 0.6, frequency));
      }

      float vein(float d, float width) {
        float aa = max(0.16, fwidth(d) * 0.55);
        return 1.0 - smoothstep(width, width + aa, abs(d));
      }

      vec3 roads(vec2 p) {
        vec3 survey = vec3(0.0);
        vec2 uv = vec2(0.5 + p.x / (2.0 * uFringeRadius), 0.5 - p.y / (2.0 * uFringeRadius));
        if (uHasRoadGlow > 0.5 && all(greaterThanEqual(uv, vec2(0.0))) && all(lessThanEqual(uv, vec2(1.0)))) {
          survey = texture2D(uFringeRoadGlow, uv).rgb;
        }
        float crossStreet = 1.0 - smoothstep(485.0, 610.0, abs(p.x));
        float corridor = smoothstep(-1100.0, -885.0, p.y) * (1.0 - smoothstep(720.0, 975.0, p.y));
        float eastWest = vein(abs(p.y + 759.0 - 0.185 * (p.x - 244.0)) - 5.0, 0.85)
          + vein(abs(p.y + 262.0 + 0.045 * min(0.0, p.x - 245.0)) - 4.2, 0.69)
          + vein(abs(p.y - 393.0 - 0.025 * (p.x - 244.0)) - 11.0, 0.86)
          + vein(abs(p.y - 699.0 + 0.006 * (p.x - 245.0)) - 4.5, 0.72);
        float offset = abs(p.x - 244.0 + 0.004 * p.y);
        float gold = corridor * (1.6 * vein(offset - 8.8, 0.95) + 0.65 * vein(offset - 5.4, 0.6));
        float blue = corridor * vein(offset - 12.7, 0.68) * 0.75;
        return survey * vec3(1.55, 1.04, 0.62) + ${palette.amber} * (gold + eastWest * crossStreet)
          + ${palette.ice} * blue;
      }

      vec3 heatWash(vec3 world, vec3 normal) {
        vec3 light = vec3(0.0);
        for (int i = 0; i < ${MAX_HEAT_NODES}; i++) {
          vec4 hp = uHeatPos[i], hm = uHeatMeta[i];
          if (hm.w < 0.5) continue;
          vec3 delta = hp.xyz - world;
          vec3 stretch = delta * vec3(1.0, 1.28, 1.0);
          float d2 = dot(stretch, stretch), reach = hp.w * 1.2;
          if (d2 >= reach * reach) continue;
          float dist = sqrt(d2);
          float falloff = 1.0 - smoothstep(0.0, reach, dist);
          float facing = 0.36 + 0.64 * max(0.0, dot(normal, delta / max(length(delta), 0.01)));
          float hot = hm.w < 1.5 ? max(0.52, hm.x) : hm.w < 2.5 ? 0.0 : max(hm.x, hm.z);
          float intensity = max(hot, hm.w > 1.5 && hm.w < 2.5 ? max(0.47, hm.y) : hm.y);
          vec3 hue = hot > 0.0
            ? mix(${palette.amber}, ${palette.coral}, smoothstep(0.1, 0.9, dist / hp.w) * 0.8)
            : ${palette.mint};
          light += hue * intensity * falloff * falloff * facing * 0.92;
        }
        return light;
      }

      void main() {
        vec3 world = vCloudWorld;
        vec3 n = normalize(vCloudNormal + vec3(0.0, 0.000001, 0.0));
        if (!gl_FrontFacing) n = -n;
        vec3 axis = abs(n);
        vec3 ray = world - cameraPosition;
        float metres = length(ray);
        float rim = 1.0 - abs(dot(n, ray / max(metres, 0.01)));
        float up = smoothstep(2.0, 140.0, world.y);
        bool ground = vCloudClass < 0.5;
        bool tower = vCloudClass > 2.5;
        bool outer = vCloudClass > 0.5 && vCloudClass < 1.5;
        float spacing = outer ? mix(1.9, 2.6, smoothstep(2650.0, 3300.0, max(abs(world.x), abs(world.z)))) : 1.35;
        vec2 uv = axis.y >= max(axis.x, axis.z) ? world.xz : axis.x > axis.z ? world.zy : world.xy;
        vec2 grid = uv / (spacing * uDotSpacing);
        float dots = lattice(grid, tower ? 0.195 : 0.16);
        float trace = lattice(grid * 0.47 + vec2(0.23, 0.41), 0.12);
        float floorRing = 1.0 - smoothstep(0.045, 0.16 + min(0.22, fwidth(world.y)), abs(mod(world.y + 1.8, 3.6) - 1.8));
        floorRing *= (1.0 - smoothstep(0.25, 1.1, fwidth(world.y))) * (1.0 - axis.y);
        float contour = smoothstep(0.075, 0.65, length(fwidth(n))) * (0.38 + 0.62 * rim);
        vec3 base = mix(${palette.ink}, mix(${palette.navy}, ${palette.slate}, up),
          clamp(0.33 + 0.24 * axis.y + 0.24 * vCloudLuma + 0.23 * up, 0.0, 1.0));
        vec3 point = mix(${palette.silver}, ${palette.ice}, 0.36 + 0.23 * rim);
        point = mix(point, vec3(1.0), up * (0.45 + 0.46 * rim));
        float density = ground ? 0.20 : tower ? 0.95 + 0.58 * up : 0.71;
        vec3 color = base + point * density * (dots + 0.40 * trace);
        color += point * (floorRing * (tower ? 0.11 : 0.035) + contour * (tower ? 0.76 : 0.28));
        if (ground) color += roads(world.xz);
        if (!outer) color += heatWash(world, n);
        float distanceFog = max(0.0, metres - 950.0) / 6800.0;
        float haze = 1.0 - exp(-distanceFog * distanceFog * 1.5);
        gl_FragColor = vec4(mix(color, mix(${palette.upper}, ${palette.horizon}, 0.38), haze), 1.0);
      }
    `,
  });
}

function collectsMesh(node) {
  return node.isMesh && !node.isSkinnedMesh && !node.isBatchedMesh && !node.morphTargetInfluences
    && node.instanceMatrix?.usage !== THREE.DynamicDrawUsage
    && node.renderOrder < 4000 && node.geometry?.attributes.position;
}

function isOpaque(material) {
  return material?.visible && material.depthTest && material.depthWrite
    && !material.transmission && material.blending !== THREE.AdditiveBlending
    && (!material.transparent || material.opacity >= 0.995);
}

function buildCityProxy(roots, material) {
  const city = new THREE.Group();
  city.name = 'TwinFlow_LiDAR_CityProxy';
  const buckets = Array.from({ length: 4 }, () => ({ parts: [], count: 0 }));
  const box = new THREE.Box3();
  const matrix = new THREE.Matrix4(), normalMatrix = new THREE.Matrix3();
  const vertex = new THREE.Vector3(), normal = new THREE.Vector3();
  const edgeA = new THREE.Vector3(), edgeB = new THREE.Vector3(), triangleStart = new THREE.Vector3();
  const color = new THREE.Color();
  const visited = new Set();

  function visit(node, outer = false, path = '') {
    if (visited.has(node) || !node.visible || node.userData.detailTier === 'micro'
      || EXCLUDED.test(node.name) || INTERIORS.test(node.name)
      || node.userData.animated || node.animations?.length
      || (!node.isMesh && node.getObjectByName('wheel_fl'))) return;
    visited.add(node);
    outer ||= /远城区|研究区外/.test(node.name);
    const name = path + '/' + (node.name || node.material?.name || '');
    if (collectsMesh(node)) {
      const g = node.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      const bounds = box.copy(g.boundingBox).applyMatrix4(node.matrixWorld);
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      const groups = Array.isArray(node.material) ? g.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
      const instances = node.isInstancedMesh ? node.count : 1;
      for (const group of groups) {
        const m = materials[group.materialIndex];
        if (!isOpaque(m)) continue;
        const cls = node.userData.cloudClass ?? classifyCloudSurface(name, bounds,
          m.userData.pavementReceiver || node.userData.fringeTerrain);
        if (cls < 0) continue;
        const bucket = buckets[outer && cls > 0 ? 1 : cls];
        const start = Math.max(group.start, g.drawRange.start);
        const end = Math.min(group.start + group.count, g.drawRange.start + g.drawRange.count,
          g.index?.count ?? g.attributes.position.count);
        const count = Math.floor((end - start) / 3) * 3;
        if (count <= 0 || instances === 0) continue;
        bucket.parts.push({ node, m, start, count, instances });
        bucket.count += count * instances;
      }
    }
    for (const child of node.children) visit(child, outer, name);
  }

  for (const root of roots) visit(root);
  for (const [cls, { parts, count }] of buckets.entries()) {
    if (!count) continue;
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const classes = new Float32Array(count).fill(cls);
    const luma = new Float32Array(count);
    let offset = 0;

    for (const { node, m, start, count: partCount, instances } of parts) {
      const { index, attributes } = node.geometry;
      const tint = m.vertexColors && attributes.color;
      const normalAttribute = attributes.normal;
      for (let instance = 0; instance < instances; instance++) {
        matrix.copy(node.matrixWorld);
        if (node.isInstancedMesh) {
          node.getMatrixAt(instance, matrix);
          matrix.premultiply(node.matrixWorld);
        }
        if (m.color) color.copy(m.color);
        else color.setRGB(1, 1, 1);
        if (node.instanceColor) {
          vertex.fromBufferAttribute(node.instanceColor, instance);
          color.r *= vertex.x;
          color.g *= vertex.y;
          color.b *= vertex.z;
        }
        normalMatrix.getNormalMatrix(matrix);
        const flip = (matrix.determinant() < 0) !== (m.side === THREE.BackSide);
        for (let slot = 0; slot < partCount; slot++, offset++) {
          const corner = slot % 3;
          const at = start + (flip && corner ? slot + 3 - 2 * corner : slot);
          const i = index ? index.getX(at) : at;
          vertex.fromBufferAttribute(attributes.position, i).applyMatrix4(matrix).toArray(positions, offset * 3);
          if (normalAttribute) {
            normal.fromBufferAttribute(normalAttribute, i).applyNormalMatrix(normalMatrix).toArray(normals, offset * 3);
          } else if (corner === 0) {
            triangleStart.copy(vertex);
          } else if (corner === 1) {
            edgeA.subVectors(vertex, triangleStart);
          } else {
            normal.crossVectors(edgeA, edgeB.subVectors(vertex, triangleStart)).normalize();
            for (let j = offset - 2; j <= offset; j++) normal.toArray(normals, j * 3);
          }
          luma[offset] = tint
            ? color.r * LUMA.x * tint.getX(i) + color.g * LUMA.y * tint.getY(i) + color.b * LUMA.z * tint.getZ(i)
            : color.r * LUMA.x + color.g * LUMA.y + color.b * LUMA.z;
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute('aCloudClass', new THREE.BufferAttribute(classes, 1));
    geometry.setAttribute('aCloudLuma', new THREE.BufferAttribute(luma, 1));
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = city.name + '_' + cls;
    city.add(mesh);
  }
  return city;
}

function buildParticles(uniforms) {
  const positions = new Float32Array(POINT_COUNT * 3);
  const seeds = new Float32Array(POINT_COUNT * 3);
  const hubSources = [0, 4, 10, 11, 12, 12];
  let state = 20261206;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let i = 0; i < POINT_COUNT; i++) {
    // Interleave the streams so a reduced draw range keeps every active hub.
    const source = i % 31;
    const node = source < 9 ? MAX_HEAT_NODES : source < 25 ? source - 9 : hubSources[source - 25];
    const trail = node === MAX_HEAT_NODES;
    const ring = !trail && random() < 0.24;
    const theta = random() * Math.PI * 2;
    const radius = ring ? 0.54 + random() * 0.42 : Math.sqrt(random()) * 0.94;
    const height = Math.pow(random(), 0.78);
    const k = i * 3;
    positions[k] = trail ? 244 + (random() - 0.5) * 22 : Math.cos(theta) * radius;
    positions[k + 1] = trail ? 1.1 + random() * 3.2 : height;
    positions[k + 2] = trail ? -911 + random() * 1680 : Math.sin(theta) * radius;
    seeds[k] = random();
    seeds[k + 1] = node;
    seeds[k + 2] = Number(ring);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeedNodeRing', new THREE.BufferAttribute(seeds, 3));
  const material = new THREE.ShaderMaterial({
    name: 'TwinFlow_LiDAR_Plumes',
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    vertexShader: `
      attribute vec3 aSeedNodeRing;
      uniform float uTime, uPointScale, uPixelRatio;
      uniform vec4 uHeatPos[${MAX_HEAT_NODES}], uHeatMeta[${MAX_HEAT_NODES}];
      varying vec3 vColor;
      varying float vAlpha, vSeed;

      void main() {
        vec3 p = position;
        float seed = aSeedNodeRing.x, ring = aSeedNodeRing.z;
        int node = int(aSeedNodeRing.y);
        float alpha, metres;
        vec3 color;
        if (node < ${MAX_HEAT_NODES}) {
          vec4 hp = uHeatPos[node], hm = uHeatMeta[node];
          float hot = hm.w < 1.5 ? max(0.52, hm.x) : hm.w < 2.5 ? 0.0 : max(hm.x, hm.z);
          float intensity = max(hot, hm.w > 1.5 && hm.w < 2.5 ? max(0.47, hm.y) : hm.y);
          if (hm.w == 0.0 || intensity < 0.015) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 1.0;
            vAlpha = 0.0;
            return;
          }
          float rise = fract(p.y + uTime * (0.10 + seed * 0.055));
          float angle = atan(p.z, p.x);
          float lobe = 0.72 + 0.24 * cos(angle * 5.0 + rise * 7.0 + float(node) * 0.7);
          float swell = (0.62 + 0.38 * sin(rise * 3.14159)) * lobe;
          float drift = 0.9 + 0.1 * sin(uTime * 1.8 + seed * 41.0);
          float plumeHeight = rise * mix(40.0, 52.0, step(0.01, hot));
          if (ring > 0.5) {
            float phase = fract(uTime * 0.52 + floor(p.y * 3.0) / 3.0);
            p = hp.xyz + vec3(p.x * hp.w * (0.71 + phase * 0.66), 0.22 + seed * 0.9,
              p.z * hp.w * (0.71 + phase * 0.66));
            if (hm.w < 1.5 && seed > 0.42) p.y = max(0.21, p.y - 34.0);
            alpha = (1.0 - phase) * intensity * 0.84;
          } else {
            vec2 swirl = vec2(cos(angle + rise * 4.0), sin(angle + rise * 4.0)) * sin(uTime * 0.8 + rise * 9.0);
            p = hp.xyz + vec3((p.x * swell + swirl.x * 0.09) * hp.w, 0.4 + plumeHeight,
              (p.z * swell + swirl.y * 0.09) * hp.w);
            alpha = intensity * (0.88 - rise * 0.59) * drift;
          }
          color = hot > 0.0
            ? mix(${palette.amber}, ${palette.coral}, smoothstep(0.18, 0.82, rise) * (1.0 - ring))
            : mix(${palette.mint}, ${palette.ice}, smoothstep(0.29, 0.97, rise) * 0.72);
          metres = mix(1.1, 2.4, seed) * (1.0 + rise * 0.82 - 0.58 * ring);
        } else {
          float direction = seed > 0.45 ? 1.0 : -1.0;
          p.z = -911.0 + mod(p.z + 911.0 + uTime * direction * (20.0 + seed * 15.0), 1680.0);
          float bands = 0.5 + 0.5 * sin(p.z * 0.057 - direction * uTime * 3.8);
          color = mix(${palette.amber}, ${palette.ice}, step(0.52, seed));
          alpha = 0.29 + 0.94 * pow(bands, 6.0);
          metres = 0.8 + seed * 0.9;
        }
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(metres * uPointScale / max(1.0, -view.z), 1.35, 11.0 * uPixelRatio);
        gl_Position = projectionMatrix * view;
        vColor = color;
        vAlpha = alpha;
        vSeed = seed;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha, vSeed;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float radius = dot(p, p);
        float core = exp(-radius * 7.2);
        float halo = exp(-radius * 2.5) * (1.0 - smoothstep(0.48, 1.0, radius));
        vec3 color = vColor * (2.1 + vSeed * 1.65) + vec3(0.72, 0.93, 1.0) * core * 0.43;
        gl_FragColor = vec4(color, (core * 0.65 + halo * 0.35) * vAlpha);
      }
    `,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'TwinFlow_LiDAR_Plumes';
  points.frustumCulled = false;
  points.renderOrder = 9;
  return points;
}

export function createPointCloudController(scene, getWorldVisualRoots) {
  const cloudScene = new THREE.Scene();
  const sky = skyDome();
  cloudScene.add(sky);
  const scanUniforms = {
    uScanProgress: { value: 0 },
    uModeMix: { value: 0 },
    uScanActive: { value: 0 },
  };
  const uniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: Math.min(globalThis.devicePixelRatio ?? 1, 2) },
    uPointScale: { value: 900 },
    uDotSpacing: { value: 1 },
    uHeatPos: { value: Array.from({ length: MAX_HEAT_NODES }, () => new THREE.Vector4(0, 0, 0, 1)) },
    uHeatMeta: { value: Array.from({ length: MAX_HEAT_NODES }, () => new THREE.Vector4()) },
    uFringeRoadGlow: { value: scene.userData.fringeRoadGlow ?? null },
    uHasRoadGlow: { value: Number(Boolean(scene.userData.fringeRoadGlow)) },
    uFringeRadius: { value: scene.userData.fringeRadius ?? 2350 },
  };
  const surface = surfaceMaterial(uniforms);
  const viewport = new THREE.Vector4();
  let city, points, overlayRoot, disposed = false, warmedUp = false;
  let enabled = false, forceCinema = false, target = 0, effectiveMix = 0;
  let elapsed = SCAN_SECONDS, fromMix = 0, lastTime, particleScale = 1;

  function ensureBuilt() {
    if (city || disposed) return;
    uniforms.uFringeRoadGlow.value = scene.userData.fringeRoadGlow ?? null;
    uniforms.uHasRoadGlow.value = Number(Boolean(scene.userData.fringeRoadGlow));
    uniforms.uFringeRadius.value = scene.userData.fringeRadius ?? 2350;
    scene.updateMatrixWorld(true);
    city = buildCityProxy(getWorldVisualRoots(), surface);
    points = buildParticles(uniforms);
    points.geometry.setDrawRange(0, Math.round(POINT_COUNT * particleScale));
    cloudScene.add(city, points);
  }

  function withOverlay(render) {
    if (!overlayRoot) return render();
    const root = overlayRoot;
    const parent = root.parent;
    const index = parent?.children.indexOf(root);
    cloudScene.add(root);
    try {
      return render();
    } finally {
      root.removeFromParent();
      if (parent) {
        parent.add(root);
        if (index !== parent.children.length - 1) parent.children.splice(index, 0, parent.children.pop());
      }
    }
  }

  return {
    setEnabled(flag) { enabled = Boolean(flag); },
    isEnabled() { return enabled; },
    isEffectivelyActive() { return target > 0 || effectiveMix > 0; },
    isFullyActive() { return effectiveMix === 1 && elapsed === SCAN_SECONDS; },
    isSweeping() { return elapsed < SCAN_SECONDS; },
    setForceCinema(flag) { forceCinema = Boolean(flag); },
    setOverlayRoot(root) { overlayRoot = root; },
    getScanUniforms() { return scanUniforms; },

    updateHeatNodes(nodes = []) {
      for (let i = 0; i < MAX_HEAT_NODES; i++) {
        const node = nodes[i];
        const meta = uniforms.uHeatMeta.value[i];
        if (!Number.isFinite(node?.x) || !Number.isFinite(node?.z)) {
          meta.set(0, 0, 0, 0);
          continue;
        }
        uniforms.uHeatPos.value[i].set(node.x, node.y ?? groundYAt(node.x, node.z), node.z, Math.max(1, node.radius ?? 60));
        const theme = node.theme === 'amber' ? 1 : node.theme === 'mint' ? 2 : 3;
        meta.set(node.pressure ?? 0, node.surplus ?? 0, node.closure ?? 0, theme);
      }
    },

    update(nowSec, camera) {
      if (disposed) return;
      const step = Math.max(0, nowSec - (lastTime ?? nowSec));
      lastTime = nowSec;
      uniforms.uTime.value = nowSec;
      const desired = Number(enabled && !forceCinema && (!camera || camera.position.y >= 65));
      if (desired !== target) {
        fromMix = effectiveMix;
        target = desired;
        elapsed = target === fromMix ? SCAN_SECONDS : 0;
      } else {
        elapsed = Math.min(SCAN_SECONDS, elapsed + step);
      }
      const t = elapsed / SCAN_SECONDS;
      effectiveMix = THREE.MathUtils.lerp(fromMix, target, t * t * (3 - 2 * t));
      scanUniforms.uModeMix.value = effectiveMix;
      scanUniforms.uScanProgress.value = effectiveMix;
      scanUniforms.uScanActive.value = Number(elapsed < SCAN_SECONDS);
    },

    warmup(renderer, camera, targetBuffer) {
      if (warmedUp || disposed) return;
      ensureBuilt();
      if (!disposed && renderer && camera) {
        warmedUp = true;
        this.renderCloud(renderer, camera, targetBuffer, true);
      }
    },

    renderCloud(renderer, camera, targetBuffer, precompile = false) {
      if (disposed) return;
      ensureBuilt();
      const previous = renderer.getRenderTarget();
      const { autoClear } = renderer;
      const shadowsEnabled = renderer.shadowMap.enabled;
      try {
        if (targetBuffer) {
          renderer.setRenderTarget(targetBuffer);
          renderer.clear(true, true, true);
        }
        renderer.autoClear = false;
        renderer.shadowMap.enabled = false;
        sky.position.copy(camera.position);
        renderer.getCurrentViewport(viewport);
        uniforms.uPointScale.value = viewport.w * camera.projectionMatrix.elements[5] * 0.5;
        withOverlay(() => {
          if (precompile) renderer.compile(cloudScene, camera);
          renderer.render(cloudScene, camera);
        });
      } finally {
        renderer.autoClear = autoClear;
        renderer.shadowMap.enabled = shadowsEnabled;
        if (targetBuffer) renderer.setRenderTarget(previous);
      }
    },

    setRenderQuality({ pixelRatio, particleScale: scale, dotSpacing } = {}) {
      if (Number.isFinite(pixelRatio)) uniforms.uPixelRatio.value = THREE.MathUtils.clamp(pixelRatio, 0.5, 3);
      if (Number.isFinite(scale)) {
        particleScale = THREE.MathUtils.clamp(scale, 0, 1);
        points?.geometry.setDrawRange(0, Math.round(POINT_COUNT * particleScale));
      }
      if (Number.isFinite(dotSpacing)) uniforms.uDotSpacing.value = Math.max(0.45, dotSpacing);
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      warmedUp = false;
      enabled = false;
      target = effectiveMix = 0;
      elapsed = SCAN_SECONDS;
      overlayRoot = undefined;
      sky.geometry.dispose();
      sky.material.dispose();
      if (city) for (const bucket of city.children) bucket.geometry.dispose();
      surface.dispose();
      points?.geometry.dispose();
      points?.material.dispose();
      cloudScene.clear();
      city = points = undefined;
    },
  };
}
