import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addFleet, vehicleLamp } from './fleet.js';
import { adultMesh, palettes } from './adult-mesh.js';
import { roadLayout } from './road-layout.js';
// Midline and deck surface of the two carriageways in dennis.mjs. Cars on
// the viaduct run through the crossing independently of the lights below.
const flyover = [
  [-374.82, 369.66], [-178.36, 377.79], [104.36, 389.64], [195.09, 392.69],
  [255.18, 393.92], [316.61, 394.41], [374.82, 394.61],
];
const mappedRoutes = [
  {
    name: '花园路',
    axis: 0,
    sides: [-3.57, 0, 3.57],
    count: 39,
    speed: 10.8,
    points: [
      [234.51, -990.15],
      [232.8, -850.65],
      [235.53, -262.12],
      [231.82, 378.23],
      [232.14, 406.79],
      [234.02, 436.52],
      [238.11, 473.64],
      [246.3, 565.15],
      [250.61, 619.87],
      [255.61, 699.2],
      [259.58, 741.82],
      [263.17, 774.33],
      [265.86, 807.92],
      [266.9, 859.42],
      [268.54, 899.33],
      [268.9, 940.66],
      [270.06, 1006.12],
      [271.26, 1145.0],
    ],
  },
  {
    name: '花园路',
    axis: 0,
    sides: [-3.57, 0, 3.57],
    count: 42,
    speed: 10.5,
    points: [
      [287.05, 1145.0],
      [286.84, 935.03],
      [285.37, 878.44],
      [281.57, 795.92],
      [258.87, 509.71],
      [253.97, 455.59],
      [250.91, 415.99],
      [248.96, 375.56],
      [250.19, 261.23],
      [251.17, 135.34],
      [252.76, -360.06],
      [250.06, -630.35],
      [250.75, -752.85],
      [250.4, -765.16],
      [250.06, -818.73],
      [250.29, -915.62],
      [249.28, -1006.88],
      [246.44, -1145.0],
    ],
  },
  {
    name: '东风路',
    axis: 1,
    sides: [0],
    count: 9,
    speed: 8.6,
    points: [
      [-530.0, -918.67],
      [-430.14, -897.85],
      [-48.6, -816.0],
      [146.55, -775.05],
      [233.13, -754.79],
      [250.75, -752.85],
      [294.06, -750.72],
      [331.86, -748.38],
      [360.27, -745.62],
      [387.4, -740.81],
      [416.19, -734.46],
      [530.0, -707.6],
    ],
  },
  {
    name: '东风路',
    axis: 1,
    sides: [0],
    count: 9,
    speed: 8.6,
    points: [
      [530.0, -718.23],
      [418.29, -747.18],
      [388.44, -753.94],
      [361.29, -758.49],
      [329.51, -762.3],
      [294.88, -763.99],
      [250.4, -765.16],
      [233.08, -767.35],
      [183.67, -777.55],
      [148.24, -783.76],
      [-46.74, -824.67],
      [-428.29, -906.54],
      [-530.0, -927.74],
    ],
  },
  {
    name: '农业路',
    axis: 1,
    sides: [0],
    count: 10,
    speed: 8.6,
    points: [
      [-530.0, 377.25],
      [-499.79, 378.95],
      [-406.0, 382.34],
      [-259.0, 388.92],
      [91.63, 401.7],
      [215.21, 405.85],
      [232.14, 406.79],
      [250.44, 406.25],
      [530.0, 409.38],
    ],
  },
  {
    name: '农业路',
    axis: 1,
    sides: [0],
    count: 10,
    speed: 8.6,
    points: [
      [530.0, 380.15],
      [472.81, 380.43],
      [211.9, 377.99],
      [85.13, 374.82],
      [-249.33, 358.08],
      [-530.0, 346.24],
    ],
  },
  {
    name: '丰产路',
    axis: 1,
    sides: [0],
    count: 8,
    speed: 8.6,
    points: [
      [-530.0, 704.56],
      [-193.3, 702.8],
      [177.94, 699.58],
      [255.61, 699.2],
      [273.92, 698.76],
      [343.58, 698.16],
      [530.0, 698.95],
    ],
  },
  {
    name: '农科路',
    axis: 1,
    sides: [-1.6],
    count: 7,
    speed: 7,
    points: [
      [-530.0, -230.05],
      [-62.24, -249.83],
      [155.39, -261.69],
      [273.82, -262.3],
      [530.0, -262.4],
    ],
  },
  {
    name: '农科路',
    axis: 1,
    sides: [-1.6],
    count: 7,
    speed: 7,
    points: [
      [530.0, -262.4],
      [273.82, -262.3],
      [155.39, -261.69],
      [-62.24, -249.83],
      [-530.0, -230.05],
    ],
  },
  ...[flyover, [...flyover].reverse()].map(points => ({
    name: '农业路高架', axis: 1, sides: [-6.3, -2.44], elevation: 7.166,
    count: 7, speed: 15.6, points,
  })),
];
// Both road axes share these junction extents. Coordinates are drawn from the local OSM road surface.
const junctions = [
  { x: 242, z: -760, halfX: 20, halfZ: 17, phase: 5 },
  { x: 244, z: -262, halfX: 18, halfZ: 7, phase: 26 },
  { x: 241, z: 392, halfX: 18, halfZ: 24, phase: 14 },
  { x: 265, z: 699, halfX: 21, halfZ: 8, phase: 41 },
];
const cycleLength = 80;
function signalPhase(j, axis, t) {
  const q = (t + j.phase) % cycleLength;
  if (axis === 0) return q < 37 ? 2 : q < 40 ? 1 : 0;
  return q >= 45 && q < 71 ? 2 : q >= 71 && q < 74 ? 1 : 0;
}
function groundAt(x, z) {
  const outside = Math.max(Math.abs(x) - 374.8, Math.abs(z) - 954.1);
  const h = 0.79 - 0.94 * THREE.MathUtils.smoothstep(outside, -2.5, 3);
  if (x < 228 || x > 258 || z > -848.8 || z < -919.5) return h;
  const t = (Math.abs(z) - 848.8) / 70.7;
  return h + 0.83 * Math.sin(Math.PI * t) ** 2;
}
function routePose(lane, s, side, out) {
  const { points, lengths, total } = lane;
  let u = ((s % total) + total) % total;
  let lo = 1,
    hi = lengths.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (lengths[m] < u) lo = m + 1;
    else hi = m;
  }
  const a = points[lo - 1],
    b = points[lo],
    length = lengths[lo] - lengths[lo - 1];
  const dx = (b[0] - a[0]) / length,
    dz = (b[1] - a[1]) / length,
    along = u - lengths[lo - 1];
  out[0] = a[0] + dx * along + dz * side;
  out[1] = a[1] + dz * along - dx * side;
  out[2] = Math.atan2(dx, dz);
  out[3] = lane.elevation ?? groundAt(out[0], out[1]);
  return out;
}
// The time step is fixed. Rewinding the timeline resets the deterministic queue, including each light phase.
export function createTraffic() {
  const cars = [],
    lanes = [];
  const colors = [
    0xd9dfdc, 0x334956, 0xbab2a6, 0x394149, 0x783534, 0xbfcbd0, 0x555a62,
    0xb7c0b9, 0x386f9b, 0xb78964, 0x366761,
  ];
  for (const route of mappedRoutes) {
    const lengths = [0];
    for (let i = 1; i < route.points.length; i++)
      lengths.push(
        lengths[i - 1] +
          Math.hypot(
            route.points[i][0] - route.points[i - 1][0],
            route.points[i][1] - route.points[i - 1][1],
          ),
      );
    for (const [li, side] of route.sides.entries()) {
      const lane = {
        points: route.points,
        lengths,
        total: lengths.at(-1),
        side,
        axis: route.axis,
        elevation: route.elevation,
        cars: [],
        zones: [],
      };
      lanes.push(lane);
      const p = [0, 0, 0, 0];
      junctions.forEach((j, k) => {
        if (route.elevation) return;
        let entrance = Infinity,
          exit = -Infinity;
        for (let u = 0; u < lane.total; u += 1.2) {
          routePose(lane, u, side, p);
          if (
            Math.abs(p[0] - j.x) <= j.halfX &&
            Math.abs(p[1] - j.z) <= j.halfZ
          ) {
            entrance = Math.min(u, entrance);
            exit = u;
          }
        }
        if (Number.isFinite(entrance))
          lane.zones.push({ k, entrance: entrance - 1.5, exit: exit + 1.5 });
      });
      // Unequal headways produce small platoons with clear gaps between them.
      // Normalise along the loop to preserve the gap across its seam. Keep the
      // tracked car at its original start for the opening shot.
      const seed = lanes.length * 4.63;
      const gaps = Array.from({length: route.count}, (_, j) =>
        1 + .44 * Math.sin(j * 1.38 + seed) + .23 * Math.cos(j * 4.1 + seed * .57));
      const spacing = lane.total / gaps.reduce((a, b) => a + b, 0);
      let station = cars.length === 0 ? 118 : spacing * (.61 + .47 * Math.sin(seed));
      for (let j = 0; j < route.count; j++) {
        const idx = cars.length;
        const bus = route.axis === 0 && li === 0 && [3, 11, 22, 31, 37].includes(j);
        const suv = Math.sin(idx * 2.17 + seed) + .57 * Math.cos(idx * .91) > .41;
        const length = bus ? 10.15 : suv && idx !== 0 ? 4.85 : 4.59;
        const offset = station % lane.total;
        station += gaps[j] * spacing;
        const blocked = lane.zones.find(
          (z) =>
            offset > z.entrance - length * 0.5 - 1.5 &&
            offset < z.exit + length * 0.5,
        );
        const start = blocked ? blocked.entrance - length * 0.5 - 1.7 : offset;
        const cruise = route.speed + 1.15 * li + Math.sin(idx * 3.731) * 0.72;
        const c = {
          lane,
          side,
          length,
          kind:
            idx === 0 ? 'hero' : bus ? 'bus' : suv ? 'suv' : 'sedan',
          start,
          s: start,
          v: cruise,
          cruise,
          travel: 0,
          speed: cruise,
          color: new THREE.Color(colors[(idx * 7 + li) % colors.length]),
        };
        cars.push(c);
        lane.cars.push(c);
      }
      lane.cars.sort((a, b) => a.start - b.start);
      // Multiple vehicles inside a junction at t=0 must queue behind each
      // other instead of all snapping to the same stop line.
      for (let j = lane.cars.length - 2; j >= 0; j--) {
        const car = lane.cars[j], next = lane.cars[j + 1];
        const limit = next.start - .5 * (car.length + next.length) - 1.85;
        car.s = car.start = Math.min(car.start, limit);
      }
    }
  }
  const poses = cars.map(() => [0, 0, 0, 0, 0, 0, 0]);
  const dt = 0.125;
  let tick = 0;
  const occupied = junctions.map(() => [false, false]);
  function step() {
    for (const o of occupied) {
      o[0] = false;
      o[1] = false;
    }
    for (const lane of lanes)
      for (const c of lane.cars) {
        const mid = c.s % lane.total;
        for (const z of lane.zones)
          if (
            mid + c.length * 0.5 > z.entrance + 0.02 &&
            mid - c.length * 0.5 < z.exit
          )
            occupied[z.k][lane.axis] = true;
      }
    for (const lane of lanes) {
      for (let k = 0; k < lane.cars.length; k++) {
        const c = lane.cars[k],
          ahead = lane.cars[(k + 1) % lane.cars.length];
        let gap =
          ((((ahead.s - c.s) % lane.total) + lane.total) % lane.total) -
          0.5 * (c.length + ahead.length);
        const mid = c.s % lane.total;
        for (const z of lane.zones) {
          let remaining = z.entrance - mid - c.length * 0.5;
          if (remaining < -0.02) continue;
          const blocked =
            signalPhase(junctions[z.k], lane.axis, tick * dt) !== 2 ||
            occupied[z.k][1 - lane.axis];
          if (blocked) gap = Math.min(gap, remaining + 1.4);
        }
        const buffer = 1.55;
        const desired = Math.min(
          c.cruise,
          Math.sqrt(Math.max(0, 2 * 2.2 * (gap - buffer))),
          Math.max(0, (gap - buffer) / 1.05),
        );
        const v = THREE.MathUtils.clamp(
          desired,
          c.v - 3.6 * dt,
          c.v + 1.75 * dt,
        );
        c.advance = Math.max(0, Math.min(v * dt, gap - buffer));
      }
    }
    for (const c of cars) {
      c.v = c.advance / dt;
      c.s += c.advance;
      c.travel += c.advance;
    }
    tick++;
  }
  function sample(t) {
    t = Math.max(0, t);
    const target = Math.floor(t / dt + 1e-8);
    if (target < tick) {
      tick = 0;
      for (const c of cars) {
        c.s = c.start;
        c.v = c.cruise;
        c.travel = 0;
        c.advance = 0;
      }
    }
    while (tick < target) step();
    // Interpolation uses the same constrained progress used by following and signal stops.
    const blend = (t - tick * dt) / dt;
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i],
        p = poses[i],
        s = c.s + (c.advance || 0) * blend;
      routePose(c.lane, s, c.side, p);
      p[4] = c.travel + (c.advance || 0) * blend;
      p[5] = c.v;
      p[6] = c.length;
    }
    return poses;
  }
  const track = (t) => sample(t)[0];
  return { cars, lanes, poses, sample, track };
}

function avenueLighting(scene, cars) {
  const dummy = new THREE.Object3D(),
    color = new THREE.Color(),
    plane = new THREE.PlaneGeometry(1, 1);
  const colorFor = (r, g, b) => {
    color.setRGB(r, g, b);
    return color;
  };
  const night={value:1}, rain={value:0}, wet={value:1};
  function layer(name, count, mode) {
    const shaders = {
      beacon: `vec2 xy=vUv*2.-1.;float r=length(xy);float optical=exp(-4.8*r*r)*(1.-smoothstep(.69,1.,r));
        vec3 light=vTint*optical*(1.-smoothstep(.15,.65,vLod));`,
      shaft: `vec2 q=vUv*2.-1.;float broad=.18+.77*(1.-vUv.y);
        float beam=exp(-3.*q.x*q.x/(broad*broad))*sin(3.1416*vUv.y);
        vec3 light=vTint*beam*beam*(1.-vLod);`,
      road: `vec2 q=vUv*2.-1.;float strip=exp(-3.1*q.x*q.x)*pow(max(0.,1.-abs(q.y)),1.45);
        float micro=.68+.32*smoothstep(-.24,.57,sin(vWorld.x*1.37+vWorld.z*.62)*sin(vWorld.x*.43-vWorld.z*.8));
        vec3 light=vTint*strip*micro*vLod;`,
    };
    const billboard = mode !== 'road';
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      fog: false,
      blending: THREE.AdditiveBlending,
      uniforms: {night,rain,wet},
      vertexShader: `varying vec2 vUv;varying vec3 vTint;varying float vLod;varying vec3 vWorld;
      void main(){
        vUv=uv;vTint=instanceColor;
        vec4 origin=modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
        vLod=smoothstep(23.,175.,cameraPosition.y);
        ${
          billboard
            ? `vec4 eye=viewMatrix*origin;
         vec2 scale=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));
         ${mode === 'beacon' ? 'scale*=.62+.9*vLod;' : ''}
         eye.xy+=position.xy*scale;gl_Position=projectionMatrix*eye;vWorld=origin.xyz;`
            : `vec4 place=modelMatrix*instanceMatrix*vec4(position,1.);gl_Position=projectionMatrix*viewMatrix*place;vWorld=place.xyz;`
        }
      }`,
      fragmentShader: `uniform float night,rain,wet;varying vec2 vUv;varying vec3 vTint;varying float vLod;varying vec3 vWorld;void main(){
      ${shaders[mode]}float air=1.-smoothstep(1800.,5300.,distance(cameraPosition,vWorld));
      ${mode==='beacon'?'light+=rain*vTint*2.9*exp(-2.9*r*r)*(1.-smoothstep(.64,1.,r));':''}
      gl_FragColor=vec4(light*air*night${mode==='road'?'*wet':''},1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
    });
    const mesh = new THREE.InstancedMesh(plane, mat, count);
    mesh.name = name;
    mesh.frustumCulled = false;
    // This additive light already contains an optical falloff; exclude it from geometry depth passes.
    mesh.castShadow = mesh.receiveShadow = false;
    scene.add(mesh);
    return mesh;
  }
  const bulbs = [],
    volumes = [];
  roadLayout.lamps.forEach(([x, z, a], k) => {
    for (const side of [-1, 1]) {
      const bx = x + 6.62 * Math.cos(a) * side,
        bz = z - 6.62 * Math.sin(a) * side;
      bulbs.push([bx, bz, a, 0.71 + 0.28 * Math.sin(k * 1.31) ** 2]);
      if (junctions.some((j) => Math.abs(j.z - z) < 82)) volumes.push([bx, bz]);
    }
  });
  const spots = layer('花园路 · 双臂街灯空气光晕', bulbs.length, 'beacon');
  const pools = layer('花园路 · 高处可见的间隔反光', bulbs.length, 'road');
  const glimmer = layer('花园路 · 路口空气散射', volumes.length, 'shaft');
  function set(mesh, i, x, y, z, w, h, yaw, ground, c) {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, yaw, 0);
    if (ground) dummy.rotateX(-Math.PI / 2);
    dummy.scale.set(w, h, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, c);
  }
  bulbs.forEach(([x, z, a, b], i) => {
    set(
      spots,
      i,
      x,
      11.37,
      z,
      3.3,
      1.95,
      a,
      false,
      colorFor(0.04 * b, 0.026 * b, 0.016 * b),
    );
    set(
      pools,
      i,
      x,
      0.88,
      z,
      5.4,
      39 + (i % 3) * 5.1,
      a,
      true,
      colorFor(0.58 * b, 0.31 * b, 0.15 * b),
    );
  });
  volumes.forEach(([x, z], i) =>
    set(
      glimmer,
      i,
      x,
      3.1,
      z,
      8.1,
      5.4,
      0,
      false,
      colorFor(0.069, 0.046, 0.029),
    ),
  );
  // Low-frequency pavement response accompanies the actual 1.9 km road axis, independent of the lamp sprites.
  const underlay = layer(
    '花园路 · 主干道路面低频反照',
    roadLayout.lamps.length * 2,
    'road',
  );
  roadLayout.lamps.forEach(([x, z, a], index) => {
    for (const [i, side] of [-1, 1].entries()) {
      const r = 7.1 * side,
        variation = 0.62 + 0.38 * Math.sin(z * 0.0054 + side * 0.72) ** 2;
      set(
        underlay,
        2 * index + i,
        x + Math.cos(a) * r,
        0.847,
        z - Math.sin(a) * r,
        8.3,
        72 + 12 * Math.sin(z * 0.007),
        a,
        true,
        colorFor(0.62 * variation, 0.30 * variation, 0.096 * variation),
      );
    }
  });
  const vGlow = layer(
    '移动汽车 · 灯光在潮湿路面的拖影',
    cars.length * 2,
    'road',
  );
  vGlow.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  function trafficLights(t, poses,nightFactor,wetness,drizzle) {
    night.value=nightFactor; rain.value=drizzle; wet.value=wetness;
    spots.visible=glimmer.visible=nightFactor>0;
    pools.visible=underlay.visible=vGlow.visible=nightFactor*wetness>0;
    if(!vGlow.visible)return;
    poses.forEach(([x, z, a, h, travel, speed, length], i) => {
      const dx = Math.sin(a),
        dz = Math.cos(a),
        size = 2.8 + speed * 1.30;
      for (let k = 0; k < 2; k++) {
        const sign = k === 0 ? 1 : -1;
        const reach = (length * 0.5 + size * 0.37) * sign;
        const c =
          k === 0 ? colorFor(2.7, 1.9, 0.96) : colorFor(2.65, 0.22, 0.085);
        // The rear reflection brightens as a queue brakes and falls away on departure.
        const brake = k === 1 ? 1.8 - .8 * THREE.MathUtils.smoothstep(speed, .8, 5.6) : 1;
        c.multiplyScalar(brake * vehicleLamp(cars[i].kind,nightFactor));
        set(
          vGlow,
          2 * i + k,
          x + dx * reach,
          h + 0.115,
          z + dz * reach,
          k === 0 ? 2.6 : 2.1,
          size,
          a,
          true,
          c,
        );
      }
    });
    vGlow.instanceMatrix.needsUpdate = true;
  }
  return trafficLights;
}
function dynamicSignals(scene) {
  const geometry = new THREE.SphereGeometry(0.5, 12, 8);
  const signalGroup = scene.getObjectByName('花园路 · 交通设施及地铁入口示意');
  // Original lenses were merged into separate material batches. Neutralize them once;
  // the housing, inactive lenses and daylight reflectance stay in place.
  signalGroup?.traverse((o) => {
    const m = o.material;
    if (
      o.isInstancedMesh &&
      m?.emissive &&
      [0xd33838, 0xd59c35, 0x53c57c].includes(m.emissive.getHex())
    ) {
      m.emissive.setHex(0x000000);
      m.color.setHex(0x29322f);
    }
  });
  const palette = [0xfd3b25, 0xffb838, 0x63e495],
    meshes = [],
    records = [];
  for (const [x, z, a, side, reach] of roadLayout.signals) {
    const j = junctions.reduce(
      (best, j) => (Math.abs(z - j.z) < Math.abs(z - best.z) ? j : best),
      junctions[0],
    );
    for (const b of [0.61, 1.31]) records.push({ x, z, a, side, reach, b, j });
  }
  for (let k = 0; k < 3; k++) {
    const m = new THREE.MeshStandardMaterial({
      color: palette[k],
      emissive: palette[k],
      emissiveIntensity: 3.7,
      roughness: 0.23,
    });
    m.userData.bloom = true;
    m.userData.daylightSignal = true;
    const mesh = new THREE.InstancedMesh(geometry, m, records.length);
    mesh.frustumCulled = false;
    mesh.name = '路口动态信号 · ' + ['红灯', '黄灯', '绿灯'][k];
    scene.add(mesh);
    meshes.push(mesh);
  }
  const dummy = new THREE.Object3D();
  const prior = [];
  return (t) => {
    records.forEach(({ x, z, a, side, reach, b, j }, i) => {
      const lit = signalPhase(j, 0, t);
      if (prior[i] === lit) return;
      prior[i] = lit;
      for (let k = 0; k < 3; k++) {
        const lateral = reach * b * side + (k - 1) * 0.41,
          depth = -0.166;
        dummy.position.set(
          x + Math.cos(a) * lateral + Math.sin(a) * depth,
          6.87,
          z - Math.sin(a) * lateral + Math.cos(a) * depth,
        );
        dummy.rotation.set(0, a, 0);
        dummy.scale.set(0.295, 0.295, 0.071);
        if (k !== lit) dummy.scale.setScalar(0);
        dummy.updateMatrix();
        meshes[k].setMatrixAt(i, dummy.matrix);
        meshes[k].instanceMatrix.needsUpdate = true;
      }
    });
  };
}

// Companions share a pace but walk on separate paths, with a small lead
// and independent gait phases. Offsets leave space for rain umbrellas.
function companions(x, z, ex, ez, speed, dx, dz) {
  const start = Math.abs(.57 * x + .13 * z);
  return [[x, z, ex, ez, speed, start], [x + dx, z + dz, ex + dx, ez + dz, speed, start + .32]];
}

const walkingRoutes = [
  [226.88, -733.2, 226.96, -718.2, 1.08],
  [221.13, -726.22, 220.72, -734.47, 1.0],
  [226.92, -698.81, 226.96, -713.81, 0.85],
  [218.83, -750.06, 228.01, -745.47, 0.99],
  [208.49, -745.8, 205.43, -736.83, 0.78],
  [198.11, -747.07, 195.11, -737.14, 0.83],
  [183.55, -746.89, 194.43, -736.56, 1.14],
  [171.61, 634.75, 165.23, 625.33, 1.07],
  [164.39, 636.51, 167.72, 634.03, 1.14],
  [173.01, 646.06, 169.06, 645.12, 0.85],
  [227.13, -581.24, 227.21, -599.24, 1.04],
  [327.89, -792.8, 318.11, -777.69, 1.17],
  [339.64, -562.37, 336.07, -544.72, 1.07],
  [281.11, -844.96, 283.81, -827.16, 0.8],
  [325.35, -811.26, 334.49, -795.76, 1.21],
  [306.67, -785.33, 317.06, -800.03, 0.93],
  [227.2, -634.17, 227.31, -652.17, 0.93],
  [358.66, -792.76, 342.09, -799.79, 0.89],
  [351.67, -637.58, 353.6, -655.48, 0.78],
  [314.13, -820.04, 306.19, -803.89, 0.82],
  [295.69, -485.36, 293.58, -467.49, 1.01],
  [134.5, 650.39, 148.72, 661.42, 1.06],
  [160.67, 664.1, 148.55, 650.79, 1.04],
  [154.34, 663.8, 143.58, 649.37, 1.2],
  [122.83, 654.23, 139.9, 659.94, 0.95],
  [318.16, 475.61, 327.5, 490.99, 1.06],
  [150.1, 626.95, 152.58, 644.78, 0.98],
  [123.25, 662.77, 141.05, 665.43, 0.78],
  [373.26, 496.6, 367.6, 513.68, 1.22],
  [-99.74, 849.53, -103.29, 867.17, 0.78],
  [371.23, -922.05, 360.45, -907.64, 1.03],
  [-304.38, -931.4, -298.4, -914.42, 1.19],
  [314.69, -951.16, 310.61, -933.63, 0.9],
  [-313.16, -722.15, -316.84, -739.77, 1.14],
  [329.88, -937.67, 323.19, -920.96, 1.15],
  [-342.44, -591.52, -340.06, -573.67, 0.82],
  [-353.35, 693.15, -335.44, 694.93, 0.82],
  [-322.32, -935.92, -336.71, -925.12, 1.11],
  [269.85, -912.94, 287.68, -915.43, 1.18],
  [-73.24, 602.6, -87.67, 591.83, 0.96],
  [-271.66, -891.25, -287.58, -899.63, 0.92],
  [-351.89, 951.83, -333.89, 951.61, 1.05],
  [-326.88, -723.14, -328.3, -741.09, 0.85],
  [-363.46, 628.32, -345.48, 627.48, 1.1],
  [-302.61, 53.29, -320.61, 53.1, 0.86],
  [182, 608, 194, 609, 0.84],
  [186, 615, 199, 614, 1.02],
  [195.3, 609.35, 206.7, 609.7, 0.92],
  [215.93, 614.96, 209.42, 614.38, 1.08],
  [207, 617, 216, 618, 0.82],
  [196, 616.92, 187, 616.8, 0.9],
  [216, 608, 212, 610, 0.77],
  [205.27, 612.86, 195, 612.2, 0.94],
  [184, 611, 193, 613, 1.05],
  [203, -750.61, 211.4, -747.43, 0.88],
  [177.09, -746.12, 164.81, -749.41, 1.03],
  [170.25, -749.95, 181.24, -746.9, 0.93],
  // Small groups approach the doors on either side of the sculpture.
  [199.5,-746,196.1,-733.65,1.11], [200.7,-746.5,197.3,-733.72,1.06],
  [201.2,-732.4,204.9,-745.7,.94], [202.58,-732.11,206.2,-745.45,.97],
  [187.7,-737.6,177.7,-740.05,.79], [188.2,-739.05,178.1,-741.45,.88],
  [209.7,-734.02,214.46,-744.9,1.14], [211.74,-733.99,215.88,-741.7,1.16],
  [217.7,-744.3,225,-740.8,.86], [223.8,-736.4,223.8,-725,.96],
  [223.28,-705.18,223.31,-715.2,1.12], [221.01,-717.39,222.3,-706.32,1.13],
  [279.3,-710.7,293.7,-724.9,1.06], [294,-723.5,281.2,-710.6,.91],
  [304.7,-727.1,294.63,-719.1,1.1], [306.7,-730.4,296.5,-722.3,.9],
  [210.2,494,210.2,515,1.02], [207.36,513,207.36,491,.89],
  [211.7,495,211.7,513,1.17], [213,532.5,213.1,544,.91],
  [137.4,-815.3,149.9,-804.1,1.12], [149.3,-802.9,136.8,-814,.99],

  // 正弘城 · 东风路橱窗和北门两侧，红色雕塑以东另留出通道。
  ...companions(159.8,-744.1,175.5,-740.7,.93,.3,-1.36),
  [176.9,-744.1,162.1,-747.57,1.17], [193.79,-742.88,186.72,-749.07,.89],
  ...companions(223.61,-696.2,223.76,-685.42,1.02,1.35,0),
  [225.27,-716.8,225.51,-732.9,.84], [223.6,-673.6,224,-683.1,1.1],
  ...companions(200.9,-749.8,183.7,-753.4,1.02,.31,-1.28),

  // 世玺 · 东风路入口、退台商业街和塔楼两侧的窄巷。
  ...companions(-47.2,-784.7,-29,-784.6,.99,0,1.4),
  [-22.3,-783,-11.6,-783.1,.88], [-8,-783.4,12.8,-784.7,1.14],
  ...companions(10,-787.4,-13.6,-787.1,1.09,0,1.34),
  [20.85,-777.9,20.25,-756.6,.92], [19.5,-735.5,19.76,-752,.86],
  ...companions(13.9,-729.8,-7.2,-730,1.02,0,1.36),
  [-34.3,-729.81,-12.4,-729.52,.93], [-23,-727.7,-45,-728.2,1.12],
  [-53.5,-744.1,-53.25,-763.9,.89], [-53.51,-738.7,-53.67,-719.3,1.03],
  ...companions(8.3,-718.18,27.54,-738.13,.96,1.02,.91),

  // 凯旋 · 沿街柱列在 x=223.4，主廊在两栋楼之间。
  [224.7,-489,224.58,-464,1.13], [225,-449.8,224.85,-461.5,.96],
  [224.68,-447.2,224.82,-426.5,.89], [224.63,-405.3,224.7,-424.9,1.02],
  [224.72,-402.2,224.8,-381.8,1.11], [224.87,-359.9,224.72,-379.5,.91],
  [224.81,-357.8,224.89,-334.9,1.17], [224.7,-315.4,224.84,-333.3,1.06],
  [224.9,-310.5,224.64,-292.8,1.2], [224.6,-274.3,224.82,-290.3,.98],
  [222.14,-440.7,222.19,-413.6,.92], [222.21,-380.1,222.14,-403.2,1.18],
  ...companions(221.63,-373.8,212.65,-373.2,1.02,0,1.43),
  [212.9,-369.96,221.41,-370.34,.89], [213.5,-368.43,221.57,-367.03,1.08],
  ...companions(211.86,-335.17,213.02,-315.52,1.01,1.36,-.08),
  [210,-310.3,203.5,-290.5,.97], [211.79,-287,216.13,-308.53,1.13],
  ...companions(217.24,-338.21,219.28,-315.1,.89,1.39,-.1),
  [204.2,-276.33,182.3,-276.7,1.1], [196,-279,173,-279.1,.89],
  ...companions(106.37,-415.1,105.71,-390.45,1.04,1.4,0),
  [103.5,-376,103.7,-399,1.18], [105.47,-429.6,104.73,-449.2,1.16],
  ...companions(127.86,-316.73,157.15,-316.09,1.08,0,1.38),
  [180.65,-313.14,200.06,-316.9,.98],

  // 丹尼斯 · 入口外侧的灯杆、独立挑牌和防撞柱之间分流。
  [280.5,241.25,280.13,262.4,1.08], [282.32,277.2,282.38,258.6,.95],
  ...companions(279.7,266.35,279.62,284.03,1.04,1.35,0),
  [281.5,303.22,281.36,287,.94], [279.95,289.3,279.8,306.7,.89],
  ...companions(279.38,309.4,279.5,329.78,1.02,1.42,0),
  [279.81,346.8,279.53,331.5,.99], [281.46,332.6,281.65,347.5,1.08],
  [276.24,301.25,276.5,280.2,1.16], [276.6,310.3,276.51,334.91,.92],
  ...companions(274.14,338.69,274.05,358.9,.96,2.23,0),
  ...companions(278.73,358.41,286.5,351.09,1.11,1.02,1.04),
  [289.77,355.44,283.2,361.7,.9], [287.68,362,293.44,357.32,1.06],
  [297.35,361.59,318.3,361.4,.92], [346.5,361.5,321.16,361.4,1.13],
  [268.33,355.18,268.52,330.71,.99], [268.71,286.17,268.41,307.31,1.16],

  // 国贸 · 北区弧屏前场、银行门厅及东侧商业步道。
  ...companions(203.29,472.3,203.97,449.88,.98,1.38,.03),
  [202.69,441.58,211.9,429.15,1.02], [213.39,430.8,204.41,442.87,1.15],
  ...companions(213.42,467.21,212.56,445.84,1.07,-1.44,.05),
  [205.84,484.12,212.26,474.4,.86], [213.5,476.44,207.2,486.48,1.12],
  [206.08,491.68,206.04,510.4,1.14], [213.15,492.1,213.41,515.62,.91],
  ...companions(207.05,517.22,206.88,541.78,.99,1.34,0),
  [210.61,542.8,210.55,520.87,1.1], [212.73,528.83,213.73,518.61,.92],
  ...companions(209.72,556.21,214.05,546.21,1.01,-1.33,-.57),
  [215.21,556.51,211.23,560.64,.84],
  [222.38,561,222.25,538.07,1.19], [222.34,508.35,222.5,533.94,.95],
  [222.44,505.13,222.18,482.52,1.06], [222.22,454.4,222.46,477.29,.89],
  [222.48,452.34,222.19,428.96,1.1],
];
// Split the stitched pattern only where the fabric changes. Eight sampled
// strides share its topology and blend per instance on the GPU.
function walkingGeometry(style, poseCount, umbrella = false) {
  const rest = adultMesh(style,0,0,umbrella);
  const canopy = [0x24395a,0x773944,0x547885,0xb3a487][style];
  const index = [], sources = [], colors = [], split = new Map();
  rest.faces.forEach((face, i) => {
    const finish = rest.finishes[i];
    const color = new THREE.Color(finish===7 ? canopy : palettes[style][finish]);
    for (const v of face) {
      const key = 8 * v + finish;
      if (!split.has(key)) {
        split.set(key, sources.length);
        sources.push(v);
        colors.push(color.r, color.g, color.b);
      }
      index.push(split.get(key));
    }
  });
  const target = new THREE.BufferGeometry();
  target.setIndex(index);
  target.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  function attributes(mesh) {
    const aux = new THREE.BufferGeometry();
    aux.setIndex(rest.faces.flat());
    aux.setAttribute('position', new THREE.Float32BufferAttribute(mesh.points.flat(), 3));
    aux.computeVertexNormals();
    const normal = aux.getAttribute('normal');
    return [
      new THREE.Float32BufferAttribute(sources.flatMap(i => mesh.points[i]), 3),
      new THREE.Float32BufferAttribute(sources.flatMap(i => [
        normal.getX(i), normal.getY(i), normal.getZ(i),
      ]), 3),
    ];
  }
  const [position, normal] = attributes(rest);
  target.setAttribute('position', position);
  target.setAttribute('normal', normal);
  target.morphAttributes.position = [];
  target.morphAttributes.normal = [];
  for (let i = 0; i < poseCount; i++) {
    const posed = adultMesh(style, Math.PI * 2 * i / poseCount, 1, umbrella);
    const [p, n] = attributes(posed);
    target.morphAttributes.position.push(p);
    target.morphAttributes.normal.push(n);
  }
  return target;
}

// Intersect each route with the ground triangles in XZ once. Within a triangle the
// height is linear, including on ramps. Overlapping paving contributes its upper surface.
function groundWalkingRoutes(root, groundCandidates = null) {
  const ground = [];
  if (Array.isArray(groundCandidates) && groundCandidates.length) {
    for (const item of groundCandidates) {
      if (!item.isWalkingGround) continue;
      const g = item.mesh.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      ground.push({
        mesh: item.mesh,
        matrixWorld: item.matrixWorld,
        box: g.boundingBox.clone().applyMatrix4(item.matrixWorld),
      });
    }
  } else {
    root.traverseVisible(mesh => {
      if (!mesh.isMesh || mesh.isInstancedMesh) return;
      const label = [mesh.name, mesh.parent?.name, ...[mesh.material].flat().map(m => m.name)].join(' ');
      if (/座凳|种植|花池|树池/.test(label)) return;
      if (!/研究范围|地块|用地|步面|步行道|铺装|铺地|花岗|人行道|草坪|低矮地被|台阶|缘石|\b(road|artery|bridge)\b/.test(label)) return;
      ground.push({mesh, matrixWorld: mesh.matrixWorld, box: new THREE.Box3().setFromObject(mesh)});
    });
  }
  const routeEntries = walkingRoutes.map(([x,z,ex,ez,speed,offset]) => {
    const dx = ex - x, dz = ez - z, lengthSq = dx * dx + dz * dz;
    const minX = Math.min(x, ex), minZ = Math.min(z, ez), maxX = Math.max(x, ex), maxZ = Math.max(z, ez);
    return {
      x, z, ex, ez, dx, dz, lengthSq, minX, minZ, maxX, maxZ, speed, offset,
      bounds: new THREE.Box3(new THREE.Vector3(minX, -2, minZ), new THREE.Vector3(maxX, 1.5, maxZ)),
      spans: [],
    };
  });
  const points = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const side = [0,0,0], normal = new THREE.Vector3(), hit = new THREE.Vector3();
  const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0,-1,0));
  const matching = [];
  for (const {mesh, matrixWorld, box} of ground) {
    matching.length = 0;
    let uMinX = Infinity, uMinZ = Infinity, uMaxX = -Infinity, uMaxZ = -Infinity;
    for (const r of routeEntries) {
      if (!box.intersectsBox(r.bounds)) continue;
      matching.push(r);
      if (r.minX < uMinX) uMinX = r.minX;
      if (r.minZ < uMinZ) uMinZ = r.minZ;
      if (r.maxX > uMaxX) uMaxX = r.maxX;
      if (r.maxZ > uMaxZ) uMaxZ = r.maxZ;
    }
    if (!matching.length) continue;
    const {index, attributes:{position}} = mesh.geometry;
    const count = index ? index.count : position.count;
    for (let i = 0; i < count; i += 3) {
      for (let k = 0; k < 3; k++) {
        points[k].fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(matrixWorld);
      }
      const [a, b, c] = points;
      const tMinX = Math.min(a.x, b.x, c.x), tMaxX = Math.max(a.x, b.x, c.x);
      const tMinZ = Math.min(a.z, b.z, c.z), tMaxZ = Math.max(a.z, b.z, c.z);
      if (tMaxX < uMinX || tMinX > uMaxX || tMaxZ < uMinZ || tMinZ > uMaxZ) continue;
      THREE.Triangle.getNormal(a, b, c, normal);
      if (Math.abs(normal.y) < .65) continue;
      for (const r of matching) {
        if (tMaxX < r.minX || tMinX > r.maxX || tMaxZ < r.minZ || tMinZ > r.maxZ) continue;
        const {x, z, dx, dz, lengthSq, spans} = r;
        for (let k = 0; k < 3; k++) {
          const p = points[k];
          side[k] = dx * (p.z - z) - dz * (p.x - x);
        }
        if ((side[0] > 0 && side[1] > 0 && side[2] > 0) || (side[0] < 0 && side[1] < 0 && side[2] < 0)) continue;
        let lo = Infinity, hi = -Infinity;
        for (let k = 0; k < 3; k++) {
          const j = (k + 1) % 3;
          if (side[k] * side[j] > 0 || side[k] === side[j]) continue;
          const u = side[k] / (side[k] - side[j]), pa = points[k], pb = points[j];
          const t = ((pa.x + u * (pb.x - pa.x) - x) * dx + (pa.z + u * (pb.z - pa.z) - z) * dz) / lengthSq;
          lo = Math.min(lo, t);
          hi = Math.max(hi, t);
        }
        lo = Math.max(0, lo);
        hi = Math.min(1, hi);
        if (hi <= lo) continue;
        const mid = (lo + hi) / 2;
        ray.origin.set(x + mid * dx, 1.5, z + mid * dz);
        if (!ray.intersectTriangle(a, b, c, false, hit)) continue;
        const slope = -(normal.x * dx + normal.z * dz) / normal.y;
        spans.push({lo, hi, slope, intercept: hit.y - mid * slope});
      }
    }
  }
  return routeEntries.map(({x, z, ex, ez, speed, offset, spans}) => {
    // The district base is continuous even across joints in the granite.
    // A planted shoe bridges narrow granite joints. Sample its contact patch
    // instead of briefly dropping to the buried base between adjacent slabs.
    const radius = .05 / Math.hypot(ex - x, ez - z);
    const heightAt = t => {
      let height = -Infinity;
      for (const s of spans) if (t >= s.lo - radius && t <= s.hi + radius)
        height = Math.max(height, s.intercept + s.slope * THREE.MathUtils.clamp(t, s.lo, s.hi));
      if (!Number.isFinite(height)) throw new Error('Missing walking surface at ' + [x + t * (ex - x), z + t * (ez - z)]);
      return height;
    };
    return {x, z, ex, ez, speed, offset, heightAt};
  });
}

function pedestrians(scene, root, groundCandidates = null) {
  const routes = groundWalkingRoutes(root, groundCandidates);
  const material = new THREE.MeshStandardMaterial({vertexColors: true, roughness: .89});
  material.userData.noSnow = true;
  material.onBeforeCompile = shader => {
    shader.vertexShader='varying vec3 walkerWorld;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nwalkerWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader='varying vec3 walkerWorld;\n'+shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      vec3 streetN=inverseTransformDirection(normal,viewMatrix);
      float screen=1.-smoothstep(8.,74.,length(walkerWorld.xz-vec2(195.,601.)));
      vec3 fill=mix(vec3(.10,.085,.075),vec3(.23,.27,.34),.5+.5*streetN.y)
                +screen*vec3(.43,.26,.21)*(.45+.55*max(0.,-streetN.z));
      float entry=1.-smoothstep(3.,21.,length(walkerWorld.xz-vec2(197.,-732.)));
      fill+=entry*vec3(.6,.38,.17)*(.35+.65*max(0.,streetN.z));
      reflectedLight.indirectDiffuse+=diffuseColor.rgb*fill*uCityNight;`);
  };
  const poseCount = 8, dummy = new THREE.Object3D();
  // Buildings cache their shadow map. The moving walkers carry a soft
  // pavement contact so no frozen silhouette is left behind at a turn.
  const stamp = document.createElement('canvas');
  stamp.width = stamp.height = 32;
  const ctx = stamp.getContext('2d');
  const falloff = ctx.createRadialGradient(16,16,0,16,16,16);
  falloff.addColorStop(0,'rgba(16,20,23,.46)');
  falloff.addColorStop(.52,'rgba(16,20,23,.19)');
  falloff.addColorStop(1,'rgba(16,20,23,0)');
  ctx.fillStyle=falloff;
  ctx.fillRect(0,0,32,32);
  const stampGeometry=new THREE.PlaneGeometry(.57,.85).rotateX(-Math.PI/2);
  const contacts=new THREE.InstancedMesh(stampGeometry,new THREE.MeshBasicMaterial({
    map:new THREE.CanvasTexture(stamp), transparent:true, depthWrite:false,
    polygonOffset:true, polygonOffsetFactor:-1,
  }),routes.length);
  contacts.name='步行者 · 足底接触影';
  contacts.frustumCulled=false;
  contacts.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(contacts);
  const groups = palettes.map((_, style) => {
    const people = routes.map((route, i) => ({route, i})).filter(p => p.i % palettes.length === style);
    const geometry = walkingGeometry(style, poseCount);
    const ob = new THREE.InstancedMesh(geometry, material, people.length);
    const pose = new THREE.Mesh(geometry, material);
    // Allocate the morph texture at capacity before visible counts are compacted.
    ob.setMorphAt(0, pose);
    ob.name = '步行者 · 裁片风衣 ' + (style + 1);
    ob.frustumCulled = false;
    ob.receiveShadow = true;
    ob.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(ob);
    const rest = geometry.attributes.position;
    const leftSoles = [], rightSoles = [];
    for(let i=0;i<rest.count;i++){
      const y=rest.getY(i);
      if(y<.12) (rest.getX(i)<0?leftSoles:rightSoles).push([y,i]);
    }
    leftSoles.sort((a,b)=>a[0]-b[0]);
    rightSoles.sort((a,b)=>a[0]-b[0]);
    const soles=[...leftSoles.slice(0,4),...rightSoles.slice(0,4)].map(s=>s[1]);
    // Two paired sets of 8 morph targets, sharing the same stride phase.
    const rainy = style===2 ? geometry : walkingGeometry(style,poseCount,true);
    return {people, ob, pose, soles, geometry, rainy, style};
  });
  function setVisible(visible) {
    contacts.visible = visible;
    for (const { ob } of groups) ob.visible = visible;
  }
  function update(t, rain=0, eye=null) {
    let contactIndex = 0;
    for (const {people, ob, pose, soles, geometry, rainy, style} of groups) {
      ob.geometry = rain > .17 + style*.16 ? rainy : geometry;
      let index = 0;
      people.forEach(({route: {x,z,ex,ez,speed:v,offset,heightAt}, i}) => {
        // The four clothing batches span two kilometres. Compact nearby walkers
        // before morphing so a street view only submits its own neighbourhood.
        if (eye && (x - eye.x) ** 2 + (z - eye.z) ** 2 > 225 ** 2) return;
        const len = Math.hypot(ex-x,ez-z), section = len/v, hold=.8, pair=section+hold;
        const local = (t + (offset ?? i*3.17)) % (2*pair), outbound = local<pair;
        const clock = outbound ? local : local-pair;
        const turn = THREE.MathUtils.smoothstep((clock-section)/hold,0,1);
        const eta = Math.min(1,clock/section);
        const progress = eta-.059*Math.sin(2*Math.PI*eta);
        const along = outbound ? progress : 1-progress;
        const h = .94+.12*(.5+.5*Math.sin(i*1.74));
        const distance = ((outbound ? 0 : 1) + progress)*len;
        const cycle = (distance/(1.28*h) + i*.097) % 1;
        const phase = poseCount*cycle, frame = Math.floor(phase);
        const swing = THREE.MathUtils.smoothstep(clock,0,.35)
          * (1-THREE.MathUtils.smoothstep(clock,section-.45,section));
        pose.morphTargetInfluences.fill(0);
        pose.morphTargetInfluences[frame] = swing*(1-phase+frame);
        pose.morphTargetInfluences[(frame+1)%poseCount] = swing*(phase-frame);
        ob.setMorphAt(index,pose);
        const ground = heightAt(along);
        // Adjacent morphs can plant different soles. Anchor the lowest blended shoe.
        const rest=ob.geometry.attributes.position, strides=ob.geometry.morphAttributes.position;
        const next=(frame+1)%poseCount, mix=phase-frame;
        let sole=Infinity;
        for(const vertex of soles){
          const posed=(1-mix)*strides[frame].getY(vertex)+mix*strides[next].getY(vertex);
          sole=Math.min(sole,(1-swing)*rest.getY(vertex)+swing*posed);
        }
        dummy.position.set(x+(ex-x)*along,ground-h*sole,z+(ez-z)*along);
        dummy.rotation.y = Math.atan2(ex-x,ez-z) + (outbound ? 0 : Math.PI) + Math.PI*turn;
        dummy.scale.setScalar(h);
        dummy.updateMatrix();
        ob.setMatrixAt(index++,dummy.matrix);
        dummy.position.y=ground+.006;
        dummy.updateMatrix();
        contacts.setMatrixAt(contactIndex++,dummy.matrix);
      });
      ob.count = index;
      if (!index) continue;
      ob.instanceMatrix.needsUpdate=true;
      ob.morphTexture.needsUpdate=true;
    }
    contacts.count = contactIndex;
    contacts.instanceMatrix.needsUpdate=true;
  }
  return { setVisible, update, meshes: [contacts, ...groups.map(g => g.ob)] };
}

const vec = (values) => new THREE.Vector3(...values);

export function hideOfflineTraffic(cityAsset) {
  // Offline context contains vehicles posed on these same routes. Exclude their entire
  // primitive hierarchy before main's material batching, including GLTFLoader's split meshes.
  (cityAsset?.scene || cityAsset)?.traverse((node) => {
    const source = node.userData?.name || node.name || '';
    if (node.userData?.offline_avenue_traffic || (source.startsWith('街景') && source.includes('静态车辆'))) {
      node.traverse((part) => { part.visible = false; });
    }
  });
}

function assembleHeroCar(scene, hero) {
  const bodyFinish = new THREE.MeshPhysicalMaterial({
    color: 0x9c3537,
    metalness: 0.66,
    roughness: 0.23,
    clearcoat: 1,
    clearcoatRoughness: 0.14,
  });
  const windowFinish = new THREE.MeshPhysicalMaterial({
    color: 0x81979f,
    metalness: 0.19,
    roughness: 0.11,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const tailFinish = new THREE.MeshStandardMaterial({
    color: 0xa21817,
    emissive: 0xff1728,
    emissiveIntensity: 5.2,
    roughness: 0.25,
  });
  const rims = new THREE.MeshStandardMaterial({
    color: 0x9ba1a6,
    metalness: 0.85,
    roughness: 0.27,
  });
  let rearMesh = null;
  hero.traverse((o) => {
    if (!o.isMesh) return;
    if (o.name === 'body') o.material = bodyFinish;
    if (o.name === 'glass') o.material = windowFinish;
    if (o.name === 'lights_red') {
      o.material = tailFinish;
      rearMesh = o;
    }
    if (o.name === 'trim' || o.name.startsWith('rim_')) o.material = rims;
    o.castShadow = false;
    o.receiveShadow = true;
  });
  const wheels = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr']
    .map((n) => hero.getObjectByName(n))
    .filter(Boolean);
  const jacket = new THREE.MeshStandardMaterial({
      color: 0x293b48,
      roughness: 0.86,
    }),
    skin = new THREE.MeshStandardMaterial({ color: 0xa67e65, roughness: 0.85 }),
    hair = new THREE.MeshStandardMaterial({ color: 0x2e211d, roughness: 0.91 });
  function oval(material, x, y, z, sx, sy, sz) {
    const o = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), material);
    o.position.set(x, y, z);
    o.scale.set(sx, sy, sz);
    hero.add(o);
  }
  function sleeve(from, to, r, m) {
    const a = vec(from),
      b = vec(to),
      d = b.clone().sub(a),
      o = new THREE.Mesh(
        new THREE.CapsuleGeometry(
          r,
          Math.max(0.001, d.length() - 2 * r),
          4,
          10,
        ),
        m,
      );
    o.position.copy(a).lerp(b, 0.5);
    o.quaternion.setFromUnitVectors(vec([0, 1, 0]), d.normalize());
    hero.add(o);
  }
  oval(jacket, -0.365, 0.745, 0.05, 0.217, 0.262, 0.14);
  oval(skin, -0.365, 0.996, 0.045, 0.074, 0.105, 0.076);
  oval(skin, -0.365, 1.102, 0.052, 0.101, 0.128, 0.096);
  oval(hair, -0.365, 1.157, 0.061, 0.103, 0.085, 0.098);
  for (const side of [-1, 1]) {
    sleeve(
      [-0.365 + side * 0.166, 0.86, 0.005],
      [-0.365 + side * 0.205, 0.72, -0.16],
      0.063,
      jacket,
    );
    sleeve(
      [-0.365 + side * 0.205, 0.72, -0.16],
      [-0.365 + side * 0.118, 0.805, -0.327],
      0.057,
      jacket,
    );
    oval(skin, -0.365 + side * 0.118, 0.807, -0.327, 0.046, 0.047, 0.045);
  }
  // Batch static non-wheel hero car meshes by material while keeping rotating wheels intact.
  hero.updateMatrixWorld(true);
  const wheelSet = new Set();
  for (const w of wheels) w.traverse((c) => wheelSet.add(c));
  const heroBatches = new Map();
  const staticToRemove = [];
  hero.traverse((o) => {
    if (!o.isMesh || wheelSet.has(o) || Array.isArray(o.material) || o.name === 'lights_red') return;
    const g = o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    if (g.index) {
      const ni = g.toNonIndexed();
      g.dispose();
      const key = o.material.uuid + '|' + Object.keys(ni.attributes).sort().join(',');
      if (!heroBatches.has(key)) heroBatches.set(key, { m: o.material, gs: [], names: [] });
      heroBatches.get(key).gs.push(ni);
      heroBatches.get(key).names.push(o.name);
    } else {
      const key = o.material.uuid + '|' + Object.keys(g.attributes).sort().join(',');
      if (!heroBatches.has(key)) heroBatches.set(key, { m: o.material, gs: [], names: [] });
      heroBatches.get(key).gs.push(g);
      heroBatches.get(key).names.push(o.name);
    }
    staticToRemove.push(o);
  });
  for (const o of staticToRemove) {
    o.parent?.remove(o);
    o.geometry.dispose();
  }
  for (const { m, gs, names } of heroBatches.values()) {
    const merged = gs.length === 1 ? gs[0] : mergeGeometries(gs, false);
    if (merged) {
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, m);
      mesh.name = names.includes('body') ? 'body' : names.includes('glass') ? 'glass' : 'hero_static';
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      hero.add(mesh);
      if (gs.length > 1) for (const g of gs) g.dispose();
    } else {
      for (const g of gs) {
        g.computeBoundingSphere();
        const mesh = new THREE.Mesh(g, m);
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        hero.add(mesh);
      }
    }
  }
  hero.visible = false;
  scene.add(hero);
  return { hero, wheels, rearMesh };
}

export async function makeStreetLife(scene, bytes, cityAsset, heroPromise = null, options = {}) {
  const { lazyDetail = false, groundCandidates = null, onHydrated = null } = options;

  let hero = null, wheels = [], rearMesh = null, rearProxy = null;
  let heroLoadPromise = null;
  let peopleApi = null;
  let hasLastState = false, lastT = 0, lastRain = 0, hasLastCameraPos = false, lastForceFullDetail = false;
  const lastCameraPos = new THREE.Vector3();

  function syncHeroPose(t, cameraPos = null, forceFullDetail = false) {
    if (!hero) return false;
    const altitude = cameraPos ? cameraPos.y : 0;
    const [heroX, heroZ, heroYaw, heroY, heroTravel] = vehiclePoses[0];
    hero.position.set(heroX, heroY, heroZ);
    if (forceFullDetail || !cameraPos) {
      hero.visible = true;
    } else {
      const distSq = (hero.position.x - cameraPos.x) ** 2 + (hero.position.z - cameraPos.z) ** 2;
      hero.visible = altitude <= 85 && distSq <= 145 * 145;
    }
    if (hero.visible) {
      hero.rotation.y = heroYaw + Math.PI;
      for (const w of wheels) w.rotation.x = heroTravel / 0.339;
      hero.updateMatrixWorld();
    }
    if (rearProxy) rearProxy.visible = !hero.visible;
    return hero.visible;
  }

  async function hydrateHero() {
    if (hero) return hero;
    if (heroLoadPromise) return heroLoadPromise;
    heroLoadPromise = (async () => {
      let heroScene;
      if (heroPromise) {
        heroScene = (await heroPromise).scene;
      } else {
        const [jsBuf, wasmBuf, carBuf] = await Promise.all([
          Promise.resolve(bytes('dracoJS')),
          Promise.resolve(bytes('dracoWASM')),
          Promise.resolve(bytes('carbytes')),
        ]);
        const decoderURLs = [jsBuf, wasmBuf].map((buf, i) =>
          URL.createObjectURL(new Blob([buf], { type: i ? 'application/wasm' : 'text/javascript' })),
        );
        const decoder = new DRACOLoader()
          .setDecoderPath({ js: decoderURLs[0], wasm: decoderURLs[1] })
          .setWorkerLimit(1);
        try {
          heroScene = (await new GLTFLoader().setDRACOLoader(decoder).parseAsync(carBuf, '')).scene;
        } finally {
          decoder.dispose();
          decoderURLs.forEach((u) => URL.revokeObjectURL(u));
        }
      }
      const built = assembleHeroCar(scene, heroScene);
      hero = built.hero;
      wheels = built.wheels;
      rearMesh = built.rearMesh;
      rearProxy = scene.getObjectByName('hero · 高亮尾灯');
      if (rearProxy && rearMesh) rearMesh.material = rearProxy.material;
      if (hasLastState) syncHeroPose(lastT, hasLastCameraPos ? lastCameraPos : null, lastForceFullDetail);
      onHydrated?.([hero]);
      return hero;
    })();
    return heroLoadPromise;
  }

  function hydratePedestrians() {
    if (peopleApi) return peopleApi;
    peopleApi = pedestrians(scene, cityAsset?.scene || cityAsset, groundCandidates);
    const showContacts = hasLastState && (lastForceFullDetail || !hasLastCameraPos || lastCameraPos.y <= 110);
    peopleApi.setVisible(showContacts);
    if (showContacts) peopleApi.update(lastT, lastRain, hasLastCameraPos && !lastForceFullDetail ? lastCameraPos : null);
    onHydrated?.(peopleApi.meshes);
    return peopleApi;
  }

  function hydrateDetail() {
    hydratePedestrians();
    return hydrateHero();
  }

  if (!lazyDetail) {
    await hydrateHero();
  }

  const traffic = createTraffic();
  const { cars, poses: vehiclePoses } = traffic;
  const updateFleet = addFleet(THREE, scene, cars);
  const updateAvenue = avenueLighting(scene, cars);
  const updateSignals = dynamicSignals(scene);
  const shadeCanvas = document.createElement('canvas');
  shadeCanvas.width = 64;
  shadeCanvas.height = 64;
  const brush = shadeCanvas.getContext('2d');
  const gradient = brush.createRadialGradient(32, 32, 6, 32, 32, 31);
  gradient.addColorStop(0, 'rgba(12,16,24,.68)');
  gradient.addColorStop(0.61, 'rgba(12,16,24,.49)');
  gradient.addColorStop(1, 'rgba(12,16,24,0)');
  brush.fillStyle = gradient;
  brush.fillRect(0, 0, 64, 64);
  const sculptureGround = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 6),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(shadeCanvas),
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  sculptureGround.userData.detailTier = 'micro';
  sculptureGround.rotation.x = -Math.PI / 2;
  sculptureGround.rotation.z = 0.75;
  sculptureGround.position.set(218.55, 0.537, -737.62);
  scene.add(sculptureGround);
  const darkPatch = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(2.7, 5.1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(shadeCanvas),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      color: 0x333846,
    }),
    cars.length,
  );
  darkPatch.frustumCulled = false;
  scene.add(darkPatch);
  const dummy = new THREE.Object3D();
  if (!lazyDetail) {
    hydratePedestrians();
  }
  function update(t, night = 1, wet = 1, rain = 0, cameraPos = null, forceFullDetail = false) {
    hasLastState = true;
    lastT = t;
    lastRain = rain;
    hasLastCameraPos = Boolean(cameraPos);
    if (cameraPos) lastCameraPos.copy(cameraPos);
    lastForceFullDetail = forceFullDetail;

    traffic.sample(t);
    const altitude = cameraPos ? cameraPos.y : 0;
    const showContacts = forceFullDetail || altitude <= 110;
    const heroVisible = syncHeroPose(t, cameraPos, forceFullDetail);

    darkPatch.visible = showContacts;
    if (showContacts) {
      for (let i = 0; i < cars.length; i++) {
        const [x, z, angle, groundY] = vehiclePoses[i];
        dummy.rotation.y = angle;
        dummy.position.set(x, groundY + 0.016, z);
        dummy.updateMatrix();
        darkPatch.setMatrixAt(i, dummy.matrix);
      }
      darkPatch.instanceMatrix.needsUpdate = true;
    }
    const showWheels = forceFullDetail || altitude <= 75;
    updateFleet(t, vehiclePoses, night, wet, showWheels, !heroVisible);
    updateAvenue(t, vehiclePoses, night, wet, rain);
    updateSignals(t);
    if (peopleApi) {
      peopleApi.setVisible(showContacts);
      if (showContacts) peopleApi.update(t, rain, forceFullDetail ? null : cameraPos);
    }
  }
  if (lazyDetail) {
    update(0, 1, 1, 0, { x: 955, y: 747, z: 1540 }, false);
  } else {
    update(0);
  }
  return {
    update,
    track: traffic.track,
    vehiclePoses,
    hydrateHero,
    hydratePedestrians,
    hydrateDetail,
    isHeroReady: () => Boolean(hero),
    isPedestriansReady: () => Boolean(peopleApi),
  };
}
