import * as THREE from 'three';
import { groundYAt } from './network.js';

const MAX_HEAT_NODES = 16;
const TRAIL_POINT_COUNT = 18600;
const CLOSURE_POINT_COUNT = 2400;
const SCAN_SECONDS = 0.85;
const EXCLUDED = /TwinFlow_|步行者|足底接触影|车体|灯面|SkyDome|细雨|雪花|降雪|湿雾|水膜|动态信号|车流|(?:^|[^a-z])(?:rain|mist|drizzle|snow|sedan|suv|bus|hero)/i;
const INTERIORS = /展厅|橱窗|室内|桌椅|陈列|扶梯|书架|吊灯|踢脚|倒角|座椅|轮胎|内饰|leather|interior|Colab_GI_Carrier/i;
const LANDMARKS = /双塔|正弘.*塔楼|国贸.*(?:360.*塔|北塔|南塔|塔楼)|钟楼|凯旋|世玺|丹尼斯|招银/;
const LUMA = new THREE.Vector3(0.2126, 0.7152, 0.0722);

export const BUILDING_HEAT_ZONES = [
  {
    id: 'zhenghong',
    storeIds: ['S01', 'S02', 'S03'],
    primaryStoreId: 'S01',
    x0: 67, x1: 222, z0: -763, z1: -529, baseY: 0, topY: 189, feather: 3.5,
    sampleCount: 14000,
    towerSplitY: 44.5, towerSamples: 9500,
    towerCenters: [[132, -698], [132, -582]],
    podiumOuter: { xMin: 86, xMax: 194, zMin: -738, zMax: -546, roofY: 30 },
  },
  {
    id: 'S04',
    storeIds: ['S04'],
    primaryStoreId: 'S04',
    x0: 103, x1: 222, z0: -495, z1: -403, baseY: 0, topY: 151, feather: 2.5,
    sampleCount: 6500, towerSplitY: 28, towerSamples: 4700,
  },
  {
    id: 'S05',
    storeIds: ['S05'],
    primaryStoreId: 'S05',
    x0: 108, x1: 222, z0: -403, z1: -270, baseY: 0, topY: 151, feather: 2.8,
    sampleCount: 6500, towerSplitY: 28, towerSamples: 4700,
  },
  {
    id: 'S06',
    storeIds: ['S06'],
    primaryStoreId: 'S06',
    x0: 139, x1: 222, z0: -244, z1: -170, baseY: 0, topY: 19, feather: 2.8,
    sampleCount: 3000,
  },
  {
    id: 'S07_S08',
    storeIds: ['S07', 'S08'],
    primaryStoreId: 'S08',
    x0: 275, x1: 346, z0: -247, z1: -215, baseY: 0, topY: 18, feather: 2.8,
    sampleCount: 3400,
  },
  {
    id: 'S09',
    storeIds: ['S09'],
    primaryStoreId: 'S09',
    x0: 269, x1: 280, z0: 162, z1: 181, baseY: 0, topY: 27, feather: 2.5,
    sampleCount: 1600,
  },
  {
    id: 'S10',
    storeIds: ['S10'],
    primaryStoreId: 'S10',
    x0: 284, x1: 355, z0: 234, z1: 362, baseY: 0, topY: 94, feather: 3.0,
    sampleCount: 5500, towerSplitY: 33, towerSamples: 3100,
  },
  {
    id: 'guomao_south_tower',
    storeIds: ['S11', 'S12'],
    primaryStoreId: 'S11',
    x0: 175, x1: 222, z0: 567, z1: 602, baseY: 0, topY: 114, feather: 3.0,
    sampleCount: 3700,
    minTriArea: 0.15,
  },
  {
    id: 'guomao_north_tower',
    storeIds: ['S11', 'S12'],
    primaryStoreId: 'S11',
    x0: 143, x1: 201, z0: 429, z1: 476, baseY: 0, topY: 118, feather: 3.0,
    sampleCount: 3700,
    minTriArea: 0.15,
  },
  {
    id: 'guomao_podium',
    storeIds: ['S11', 'S12'],
    primaryStoreId: 'S11',
    x0: 14, x1: 224, z0: 474, z1: 686, baseY: 0, topY: 48, feather: 3.5,
    sampleCount: 4800,
    minTriArea: 0.15,
  },
];

const POINT_COUNT = BUILDING_HEAT_ZONES.reduce((total, zone) => total + zone.sampleCount,
  TRAIL_POINT_COUNT + CLOSURE_POINT_COUNT);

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
  warmAmber: linearColor(0xf59e0b),
  coral: linearColor(0xf43f5e),
  emerald: linearColor(0x10b981),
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
      uniform vec4 uHeatPos[${MAX_HEAT_NODES}], uHeatExt[${MAX_HEAT_NODES}], uHeatMeta[${MAX_HEAT_NODES}];
      uniform sampler2D uFringeRoadGlow;
      uniform float uFringeRadius, uHasRoadGlow, uDotSpacing, uTime;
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

      float boxFalloff(vec2 p, vec2 center, vec2 halfExt, float feather) {
        vec2 d = max(abs(p - center) - halfExt, vec2(0.0));
        return 1.0 - smoothstep(0.0, max(0.5, feather), length(d));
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

      vec3 groundWash(vec3 world) {
        vec3 light = vec3(0.0);
        for (int i = 0; i < ${MAX_HEAT_NODES}; i++) {
          vec4 he = uHeatExt[i];
          if (he.w < 0.5) continue;
          vec4 hp = uHeatPos[i], hm = uHeatMeta[i];
          if (he.w < 1.5) {
            float hot = hm.x;
            float intensity = max(hot, hm.y);
            if (intensity < 0.015) continue;
            float apron = boxFalloff(world.xz, hp.xz, he.xy, 12.0);
            if (apron <= 0.001) continue;
            vec3 hue = hot > 0.01 ? ${palette.amber} : ${palette.mint};
            light += hue * intensity * apron * apron * 0.16;
          } else {
            float closure = hm.z;
            if (closure < 0.015) continue;
            float dist = length(world.xz - hp.xz);
            float reach = max(1.0, he.x);
            if (dist >= reach) continue;
            float falloff = 1.0 - smoothstep(0.0, reach, dist);
            float pulse = 0.75 + 0.25 * sin(uTime * 3.4 + hm.w);
            light += ${palette.coral} * closure * falloff * falloff * pulse * 0.92;
          }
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
        float floorGain = tower ? 0.11 : 0.035;
        float contourGain = tower ? 0.76 : 0.28;
        vec3 rimWash = vec3(0.0);

        if (!ground && !outer) {
          float bestScore = 0.0;
          float bestStrength = 0.0;
          float bestHot = 0.0;
          float bestHNorm = 0.0;
          float bestPhase = 0.0;
          for (int i = 0; i < ${MAX_HEAT_NODES}; i++) {
            vec4 he = uHeatExt[i];
            if (he.w < 0.5 || he.w > 1.5) continue;
            vec4 hp = uHeatPos[i];
            vec4 hm = uHeatMeta[i];
            float hot = hm.x;
            float intensity = max(hot, hm.y);
            if (intensity < 0.015) continue;
            float plan = boxFalloff(world.xz, hp.xz, he.xy, he.z);
            if (plan <= 0.001) continue;
            float vMask = smoothstep(-1.5, 1.2, world.y - hp.y) * (1.0 - smoothstep(hp.w, hp.w + 6.0, world.y));
            float hNorm = clamp((world.y - hp.y) / max(75.0, hp.w - hp.y), 0.0, 1.0);
            float strength = plan * vMask * intensity;
            float score = strength + (hot > 0.01 ? 0.25 : 0.0) + hp.w * 0.0002;
            if (score > bestScore) {
              bestScore = score;
              bestStrength = strength;
              bestHot = hot;
              bestHNorm = hNorm;
              bestPhase = hm.w;
            }
          }
          if (bestStrength > 0.001) {
            float facade = 1.0 - axis.y;
            float w = clamp(bestStrength, 0.0, 1.0);
            float isHot = step(0.01, bestHot);
            vec3 heatColor = isHot > 0.5
              ? mix(${palette.warmAmber}, ${palette.coral}, smoothstep(0.08, 0.86, bestHNorm))
              : mix(${palette.emerald}, ${palette.ice}, smoothstep(0.15, 0.95, bestHNorm) * 0.35);
            float wave = 0.5 + 0.5 * sin(bestHNorm * 8.0 - uTime * (isHot > 0.5 ? 2.4 : 1.35) + bestPhase);
            float scanDist = fract(bestHNorm - uTime * (isHot > 0.5 ? 0.22 : 0.14) + bestPhase * 0.13) - 0.5;
            float scanBand = exp(-scanDist * scanDist * 38.0) * (isHot > 0.5 ? 1.0 : 0.65);

            base = mix(base, heatColor * (0.075 + 0.065 * facade + 0.035 * bestHNorm), w * 0.86);
            vec3 coloredPoint = mix(heatColor * (1.02 + 0.18 * scanBand), vec3(1.0, 0.96, 0.90), 0.06 * rim + 0.12 * scanBand);
            point = mix(point, coloredPoint, w * 0.96);

            float lift = 1.0 + w * (0.14 + 0.20 * wave + 0.32 * scanBand);
            density *= mix(1.0, 1.12 * lift, w);
            floorGain = mix(floorGain, tower ? 0.16 : 0.09, w);
            contourGain = mix(contourGain, tower ? 0.88 : 0.56, w);
            rimWash = heatColor * (pow(rim, 1.85) * (0.28 + 0.18 * facade) + scanBand * (0.16 + 0.12 * facade)) * w * lift;
          }
        }

        vec3 color = base + point * density * (dots + 0.40 * trace);
        color += point * (floorRing * floorGain + contour * contourGain) + rimWash;
        if (ground) color += roads(world.xz) + groundWash(world);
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

function createPrng(seed = 20261206) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function makeSubBucket() {
  return { arrs: [], offsets: [], nx: [], ny: [], nz: [], cumWeights: [], totalWeight: 0 };
}

function pushTriangle(bucket, arr, offset, unx, uny, unz, weight) {
  bucket.totalWeight += weight;
  bucket.arrs.push(arr);
  bucket.offsets.push(offset);
  bucket.nx.push(unx);
  bucket.ny.push(uny);
  bucket.nz.push(unz);
  bucket.cumWeights.push(bucket.totalWeight);
}

function pickWeightedIndex(cumWeights, target) {
  let lo = 0, hi = cumWeights.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cumWeights[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function collectZoneBuckets(city) {
  const buckets = BUILDING_HEAT_ZONES.map((zone) => ({
    zone,
    main: makeSubBucket(),
    tower: zone.towerSplitY != null ? makeSubBucket() : null,
  }));
  for (const mesh of city?.children ?? []) {
    if (!mesh.name.endsWith('_2') && !mesh.name.endsWith('_3')) continue;
    const posAttr = mesh.geometry?.getAttribute('position');
    if (!posAttr) continue;
    const arr = posAttr.array;
    for (let t = 0; t + 8 < arr.length; t += 9) {
      const ax = arr[t], ay = arr[t + 1], az = arr[t + 2];
      const bx = arr[t + 3], by = arr[t + 4], bz = arr[t + 5];
      const cx = arr[t + 6], cy = arr[t + 7], cz = arr[t + 8];
      const mx = (ax + bx + cx) / 3, my = (ay + by + cy) / 3, mz = (az + bz + cz) / 3;
      if (my < 1.2) continue;
      const ex = bx - ax, ey = by - ay, ez = bz - az;
      const fx = cx - ax, fy = cy - ay, fz = cz - az;
      const nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx;
      const len = Math.hypot(nx, ny, nz);
      const area = 0.5 * len;
      if (len < 1e-4 || area < 0.02) continue;
      const unx = nx / len, uny = ny / len, unz = nz / len;
      if (uny < -0.55) continue;

      for (let bi = 0; bi < buckets.length; bi++) {
        const bucket = buckets[bi];
        const z = bucket.zone;
        if (mx < z.x0 || mx > z.x1 || mz < z.z0 || mz > z.z1 || my > z.topY) continue;
        if (area < (z.minTriArea ?? 0.02)) break;

        let targetBucket = bucket.main;
        if (z.towerSplitY != null && my > z.towerSplitY) {
          if (z.towerCenters) {
            const c0 = z.towerCenters[0], c1 = z.towerCenters[1];
            const [tx, tz] = Math.abs(mz - c0[1]) <= Math.abs(mz - c1[1]) ? c0 : c1;
            const dx = mx - tx, dz = mz - tz;
            const nearShell = Math.abs(dx) > 15 || Math.abs(dz) > 22 || my > 176;
            const outward = dx * unx + dz * unz > 0.08 || uny > 0.6;
            if (!nearShell || !outward) break;
          }
          targetBucket = bucket.tower;
        } else if (z.podiumOuter) {
          const po = z.podiumOuter;
          const nearShell = mx > po.xMax || mx < po.xMin || mz < po.zMin || mz > po.zMax || (my > po.roofY && uny > 0.6);
          const outward = (mx - 143) * unx + (mz + 645) * unz > 0.05 || uny > 0.6;
          if (!nearShell || !outward || area < 0.15) break;
        } else if (z.id === 'guomao_north_tower') {
          const outward = (mx - 170) * unx + (mz - 450) * unz > 0.05 || uny > 0.6;
          if (!outward) break;
        } else if (z.id === 'guomao_south_tower' && my > 26) {
          const outward = (mx - 198) * unx + (mz - 584) * unz > 0.05 || uny > 0.6;
          if (!outward) break;
        }

        const weight = area * (Math.abs(uny) < 0.65 ? 1.55 : 0.72);
        pushTriangle(targetBucket, arr, t, unx, uny, unz, weight);
        break;
      }
    }
  }
  return buckets;
}

function appendBoxFallbackPoints(zone, count, cursor, buffers, random) {
  const { positions, normals, meta } = buffers;
  const sx = zone.x1 - zone.x0, sz = zone.z1 - zone.z0, sy = Math.max(4, zone.topY - zone.baseY);
  const wRoof = sx * sz * 0.72;
  const wWallX = sz * sy * 1.55;
  const wWallZ = sx * sy * 1.55;
  const total = wRoof + 2 * wWallX + 2 * wWallZ;
  let idx = cursor;
  for (let i = 0; i < count; i++, idx++) {
    let pick = random() * total;
    let px, py, pz, nx = 0, ny = 0, nz = 0;
    const u = random(), v = random();
    if (pick < wRoof) {
      px = zone.x0 + u * sx; pz = zone.z0 + v * sz; py = zone.topY + 0.35; ny = 1;
    } else if ((pick -= wRoof) < wWallX) {
      px = zone.x1 + 0.35; py = zone.baseY + 1 + u * (sy - 1); pz = zone.z0 + v * sz; nx = 1;
    } else if ((pick -= wWallX) < wWallX) {
      px = zone.x0 - 0.35; py = zone.baseY + 1 + u * (sy - 1); pz = zone.z0 + v * sz; nx = -1;
    } else if ((pick -= wWallX) < wWallZ) {
      px = zone.x0 + u * sx; py = zone.baseY + 1 + v * (sy - 1); pz = zone.z1 + 0.35; nz = 1;
    } else {
      px = zone.x0 + u * sx; py = zone.baseY + 1 + v * (sy - 1); pz = zone.z0 - 0.35; nz = -1;
    }
    const k3 = idx * 3, k4 = idx * 4;
    positions[k3] = px; positions[k3 + 1] = py; positions[k3 + 2] = pz;
    normals[k3] = nx; normals[k3 + 1] = ny; normals[k3 + 2] = nz;
    meta[k4] = random(); meta[k4 + 1] = 0; meta[k4 + 2] = u < 0.08 || u > 0.92 ? 1 : 0; meta[k4 + 3] = random();
  }
  return idx;
}

function sampleSubBucketPoints(bucket, zone, count, cursor, buffers, random) {
  if (count <= 0) return cursor;
  if (!bucket || bucket.totalWeight <= 0) {
    return appendBoxFallbackPoints(zone, count, cursor, buffers, random);
  }
  const { positions, normals, meta } = buffers;
  const { arrs, offsets, nx, ny, nz, cumWeights, totalWeight } = bucket;
  let idx = cursor;
  for (let i = 0; i < count; i++, idx++) {
    const triIdx = pickWeightedIndex(cumWeights, random() * totalWeight);
    const arr = arrs[triIdx];
    const t = offsets[triIdx];
    const edgeBias = random() < 0.32 ? 1 : 0;
    let b0, b1, b2;
    if (edgeBias) {
      const edge = Math.floor(random() * 3);
      const s = random(), u = random() * 0.06, rem = 1 - u;
      const a = s * rem, b = (1 - s) * rem;
      if (edge === 0) { b0 = u; b1 = a; b2 = b; }
      else if (edge === 1) { b0 = a; b1 = u; b2 = b; }
      else { b0 = a; b1 = b; b2 = u; }
    } else {
      const r1 = Math.sqrt(random()), r2 = random();
      b0 = 1 - r1; b1 = r1 * (1 - r2); b2 = r1 * r2;
    }
    const unx = nx[triIdx], uny = ny[triIdx], unz = nz[triIdx];
    const lift = 0.28 + 0.18 * random();
    const k3 = idx * 3, k4 = idx * 4;
    positions[k3] = arr[t] * b0 + arr[t + 3] * b1 + arr[t + 6] * b2 + unx * lift;
    positions[k3 + 1] = arr[t + 1] * b0 + arr[t + 4] * b1 + arr[t + 7] * b2 + uny * lift;
    positions[k3 + 2] = arr[t + 2] * b0 + arr[t + 5] * b1 + arr[t + 8] * b2 + unz * lift;
    normals[k3] = unx; normals[k3 + 1] = uny; normals[k3 + 2] = unz;
    meta[k4] = random(); meta[k4 + 1] = 0; meta[k4 + 2] = edgeBias; meta[k4 + 3] = random();
  }
  return idx;
}

function shuffleParticleBuffers(positions, normals, meta, count, random) {
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    if (i === j) continue;
    const i3 = i * 3, j3 = j * 3;
    for (let c = 0; c < 3; c++) {
      const tp = positions[i3 + c]; positions[i3 + c] = positions[j3 + c]; positions[j3 + c] = tp;
      const tn = normals[i3 + c]; normals[i3 + c] = normals[j3 + c]; normals[j3 + c] = tn;
    }
    const i4 = i * 4, j4 = j * 4;
    for (let c = 0; c < 4; c++) {
      const tm = meta[i4 + c]; meta[i4 + c] = meta[j4 + c]; meta[j4 + c] = tm;
    }
  }
}

function buildParticles(uniforms, city) {
  const positions = new Float32Array(POINT_COUNT * 3);
  const normals = new Float32Array(POINT_COUNT * 3);
  const meta = new Float32Array(POINT_COUNT * 4);
  const buffers = { positions, normals, meta };
  const random = createPrng(20261206);
  const buckets = collectZoneBuckets(city);

  let cursor = 0;
  for (const bucket of buckets) {
    const z = bucket.zone;
    if (bucket.tower) {
      const towerCount = Math.min(z.towerSamples, z.sampleCount);
      cursor = sampleSubBucketPoints(bucket.tower, z, towerCount, cursor, buffers, random);
      cursor = sampleSubBucketPoints(bucket.main, z, z.sampleCount - towerCount, cursor, buffers, random);
    } else {
      cursor = sampleSubBucketPoints(bucket.main, z, z.sampleCount, cursor, buffers, random);
    }
  }

  const trailCount = Math.min(TRAIL_POINT_COUNT, Math.max(0, POINT_COUNT - cursor - CLOSURE_POINT_COUNT));
  for (let i = 0; i < trailCount; i++, cursor++) {
    const k3 = cursor * 3, k4 = cursor * 4;
    positions[k3] = 244 + (random() - 0.5) * 22;
    positions[k3 + 1] = 1.1 + random() * 3.2;
    positions[k3 + 2] = -911 + random() * 1680;
    normals[k3] = 0; normals[k3 + 1] = 1; normals[k3 + 2] = 0;
    meta[k4] = random(); meta[k4 + 1] = 1; meta[k4 + 2] = 0; meta[k4 + 3] = random();
  }

  for (; cursor < POINT_COUNT; cursor++) {
    const ring = random() < 0.25 ? 1 : 0;
    const theta = random() * Math.PI * 2;
    const r = ring ? 0.54 + random() * 0.42 : Math.sqrt(random()) * 0.94;
    const k3 = cursor * 3, k4 = cursor * 4;
    positions[k3] = Math.cos(theta) * r;
    positions[k3 + 1] = Math.pow(random(), 0.78);
    positions[k3 + 2] = Math.sin(theta) * r;
    normals[k3] = 0; normals[k3 + 1] = 1; normals[k3 + 2] = 0;
    meta[k4] = random(); meta[k4 + 1] = 2; meta[k4 + 2] = ring; meta[k4 + 3] = random();
  }

  shuffleParticleBuffers(positions, normals, meta, POINT_COUNT, random);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aNormal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('aPointMeta', new THREE.BufferAttribute(meta, 4));
  const material = new THREE.ShaderMaterial({
    name: 'TwinFlow_LiDAR_Plumes',
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    vertexShader: `
      attribute vec3 aNormal;
      attribute vec4 aPointMeta;
      uniform float uTime, uPointScale, uPixelRatio;
      uniform vec4 uHeatPos[${MAX_HEAT_NODES}], uHeatExt[${MAX_HEAT_NODES}], uHeatMeta[${MAX_HEAT_NODES}];
      varying vec3 vColor;
      varying float vAlpha, vSeed;

      float boxFalloff(vec2 p, vec2 center, vec2 halfExt, float feather) {
        vec2 d = max(abs(p - center) - halfExt, vec2(0.0));
        return 1.0 - smoothstep(0.0, max(0.5, feather), length(d));
      }

      void main() {
        vec3 p = position;
        float seed = aPointMeta.x;
        float kind = aPointMeta.y;
        float edgeFactor = aPointMeta.z;
        float phase = aPointMeta.w;
        float alpha = 0.0;
        float metres = 1.0;
        vec3 color = vec3(0.0);

        if (kind < 0.5) {
          vec3 toCam = normalize(cameraPosition - p);
          if (dot(aNormal, toCam) < -0.18) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 1.0;
            vAlpha = 0.0;
            return;
          }
          float bestScore = 0.0;
          float bestStrength = 0.0;
          float bestHot = 0.0;
          float bestHNorm = 0.0;
          float bestPhase = 0.0;
          for (int i = 0; i < ${MAX_HEAT_NODES}; i++) {
            vec4 he = uHeatExt[i];
            if (he.w < 0.5 || he.w > 1.5) continue;
            vec4 hp = uHeatPos[i];
            vec4 hm = uHeatMeta[i];
            float hot = hm.x;
            float intensity = max(hot, hm.y);
            if (intensity < 0.015) continue;
            float plan = boxFalloff(p.xz, hp.xz, he.xy, he.z);
            if (plan <= 0.001) continue;
            float vMask = smoothstep(-1.5, 1.2, p.y - hp.y) * (1.0 - smoothstep(hp.w, hp.w + 6.0, p.y));
            float strength = plan * vMask * intensity;
            float score = strength + (hot > 0.01 ? 0.25 : 0.0) + hp.w * 0.0002;
            if (score > bestScore) {
              bestScore = score;
              bestStrength = strength;
              bestHot = hot;
              bestHNorm = clamp((p.y - hp.y) / max(75.0, hp.w - hp.y), 0.0, 1.0);
              bestPhase = hm.w;
            }
          }
          if (bestStrength < 0.015) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 1.0;
            vAlpha = 0.0;
            return;
          }
          float isHot = step(0.01, bestHot);
          float scanDist = fract(bestHNorm - uTime * (isHot > 0.5 ? 0.22 : 0.14) + bestPhase * 0.13) - 0.5;
          float scan = exp(-scanDist * scanDist * 32.0);
          float breathe = 0.12 + 0.42 * scan * (0.4 + 0.6 * edgeFactor);
          p += aNormal * breathe;
          vec3 tangent = normalize(cross(aNormal, vec3(0.0, 1.0, 0.0)) + vec3(0.001, 0.0, 0.0));
          p += tangent * (0.42 * sin(uTime * 1.7 + phase * 31.0 + p.y * 0.18) * (1.0 - abs(aNormal.y)));

          color = isHot > 0.5
            ? mix(${palette.warmAmber}, ${palette.coral}, smoothstep(0.08, 0.86, bestHNorm))
            : mix(${palette.emerald}, ${palette.ice}, smoothstep(0.15, 0.95, bestHNorm) * 0.35);
          metres = mix(0.66, 1.42, seed) * (1.0 + 0.34 * edgeFactor + 0.22 * scan);
          float twinkle = 0.72 + 0.28 * sin(uTime * 2.2 + seed * 37.0);
          alpha = clamp(bestStrength, 0.0, 1.0) * (0.38 + 0.30 * edgeFactor + 0.24 * scan) * twinkle;
        } else if (kind < 1.5) {
          float direction = seed > 0.45 ? 1.0 : -1.0;
          p.z = -911.0 + mod(p.z + 911.0 + uTime * direction * (20.0 + seed * 15.0), 1680.0);
          float bands = 0.5 + 0.5 * sin(p.z * 0.057 - direction * uTime * 3.8);
          color = mix(${palette.amber}, ${palette.ice}, step(0.52, seed));
          alpha = 0.29 + 0.94 * pow(bands, 6.0);
          metres = 0.8 + seed * 0.9;
        } else {
          vec4 chosenHp = vec4(0.0);
          vec4 chosenHe = vec4(0.0);
          vec4 chosenHm = vec4(0.0);
          float count = 0.0;
          for (int i = 0; i < ${MAX_HEAT_NODES}; i++) {
            vec4 he = uHeatExt[i];
            vec4 hm = uHeatMeta[i];
            if (he.w < 1.5 || hm.z < 0.015) continue;
            count += 1.0;
            float roll = fract(phase * 13.73 + float(i) * 0.371);
            if (roll * count < 1.0 || count < 1.5) {
              chosenHp = uHeatPos[i];
              chosenHe = he;
              chosenHm = hm;
            }
          }
          if (count < 0.5) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 1.0;
            vAlpha = 0.0;
            return;
          }
          float ring = edgeFactor;
          float rise = fract(p.y + uTime * (0.18 + seed * 0.08));
          if (ring > 0.5) {
            float rp = fract(uTime * 0.58 + floor(p.y * 3.0) / 3.0);
            p = chosenHp.xyz + vec3(p.x * chosenHe.x * (0.68 + rp * 0.62), 0.35 + seed * 1.1, p.z * chosenHe.x * (0.68 + rp * 0.62));
            alpha = (1.0 - rp) * chosenHm.z * 0.58;
          } else {
            p = chosenHp.xyz + vec3(p.x * chosenHe.x * 0.85, 0.5 + rise * chosenHe.y, p.z * chosenHe.x * 0.85);
            alpha = chosenHm.z * (0.62 - rise * 0.40);
          }
          color = mix(${palette.coral}, ${palette.warmAmber}, 0.18 * (1.0 - rise));
          metres = mix(0.72, 1.32, seed);
        }

        vec4 view = modelViewMatrix * vec4(p, 1.0);
        if (kind < 0.5) {
          alpha *= mix(0.88, 0.46, smoothstep(350.0, 1600.0, -view.z));
          gl_PointSize = clamp(metres * uPointScale / max(1.0, -view.z), 1.35, 4.8 * uPixelRatio);
        } else if (kind < 1.5) {
          gl_PointSize = clamp(metres * uPointScale / max(1.0, -view.z), 1.35, 8.5 * uPixelRatio);
        } else {
          gl_PointSize = clamp(metres * uPointScale / max(1.0, -view.z), 1.35, 5.6 * uPixelRatio);
        }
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
        if (radius > 1.0) discard;
        float core = exp(-radius * 6.8);
        float halo = exp(-radius * 2.4) * (1.0 - smoothstep(0.45, 1.0, radius));
        vec3 color = vColor * (1.02 + 0.32 * vSeed) + mix(vColor, vec3(1.0), 0.20) * core * 0.14;
        gl_FragColor = vec4(color, (core * 0.68 + halo * 0.32) * vAlpha);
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
    uHeatExt: { value: Array.from({ length: MAX_HEAT_NODES }, () => new THREE.Vector4(0, 0, 1, 0)) },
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
    points = buildParticles(uniforms, city);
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
        const pos = uniforms.uHeatPos.value[i];
        const ext = uniforms.uHeatExt.value[i];
        const meta = uniforms.uHeatMeta.value[i];
        if (!Number.isFinite(node?.x) || !Number.isFinite(node?.z)) {
          ext.set(0, 0, 1, 0);
          meta.set(0, 0, 0, 0);
          continue;
        }
        const phase = node.phase ?? i * 1.17;
        if (node.kind === 'building' || (Number.isFinite(node.halfX) && Number.isFinite(node.halfZ))) {
          const baseY = node.baseY ?? 0;
          const topY = node.topY ?? 30;
          pos.set(node.x, baseY, node.z, topY);
          ext.set(Math.max(1, node.halfX), Math.max(1, node.halfZ), Math.max(0.5, node.feather ?? 3.0), 1.0);
          meta.set(node.pressure ?? 0, node.surplus ?? 0, node.closure ?? 0, phase);
        } else if (node.kind === 'closure' || (node.closure ?? 0) > 0) {
          const baseY = node.baseY ?? node.y ?? groundYAt(node.x, node.z);
          const radius = Math.max(1, node.radius ?? 28);
          const height = Math.max(4, node.height ?? 16);
          pos.set(node.x, baseY, node.z, radius);
          ext.set(radius, height, Math.max(0.5, node.feather ?? 4.0), 2.0);
          meta.set(0, 0, node.closure ?? 1, phase);
        } else {
          const radius = Math.max(1, node.radius ?? 45);
          const baseY = node.y ?? groundYAt(node.x, node.z);
          pos.set(node.x, baseY, node.z, baseY + 45);
          ext.set(radius * 0.7, radius * 0.7, Math.max(2, radius * 0.35), 1.0);
          meta.set(node.pressure ?? 0, node.surplus ?? 0, node.closure ?? 0, phase);
        }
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
