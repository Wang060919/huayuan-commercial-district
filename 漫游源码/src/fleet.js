import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MathUtils } from 'three';

const lampStart={hero:0,bus:.06,sedan:.26,suv:.46};
export function vehicleLamp(kind,night){
  const start=lampStart[kind];
  return MathUtils.smoothstep(night,start,start+.32);
}

/**
 * Instanced avenue traffic. Origins are at the road surface with local +Z forward.
 * The existing independent sports-car rig owns index 0. This module attaches its lights and supplies its distant sedan proxy.
 * The caller provides the live route poses in metres and yaw in radians.
 */
export function addFleet(T, scene, cars) {
  const group = new T.Group();
  group.name = '花园路混合车流';
  scene.add(group);
  const finish = (color, roughness, metalness = 0) =>
    new T.MeshStandardMaterial({ color, roughness, metalness });
  const coat = new T.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.24,
    metalness: 0.53,
    clearcoat: 1,
    clearcoatRoughness: 0.15,
  });
  const busCream = finish(0xd5dad2, 0.36, 0.28),
    busTeal = finish(0x318580, 0.31, 0.39);
  const rubber = finish(0x1c2022, 0.83),
    window = finish(0x384a55, 0.18, 0.57),
    metal = finish(0x99a0a1, 0.31, 0.74);
  const sill = finish(0x394449, 0.56, 0.31),
    seats = finish(0x6e817d, 0.78),
    warmWood = finish(0xb59d77, 0.6),
    rider = finish(0x9e8071, 0.76);
  const busPane = new T.MeshPhysicalMaterial({
    color: 0xb6cbd0,
    metalness: 0.16,
    roughness: 0.17,
    transparent: true,
    opacity: 0.27,
    depthWrite: false,
    clearcoat: 0.6,
  });
  const front = finish(0xfff1cf, 0.23, 0.1),
    tail = finish(0xb10c12, 0.24, 0.08);
  front.emissive.setRGB(1, 0.79, 0.55);
  front.emissiveIntensity = 2.05;
  front.userData.bloom = true;
  tail.emissive.setRGB(1, 0.028, 0.008);
  tail.emissiveIntensity = 6.4;
  tail.userData.bloom = true;
  const amber = finish(0xde9c37, 0.38);
  amber.emissive.setRGB(0.75, 0.39, 0.08);
  amber.emissiveIntensity = 0.78;
  const inner = finish(0xffdfaa, 0.58);
  inner.emissive.set(0xffd29f);
  inner.emissiveIntensity = 0.67;
  const fleets = { sedan: [], suv: [], bus: [], hero: [] };
  cars.forEach((car, i) => fleets[car.kind].push(i));
  function signMap(text) {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 96;
    const c = cv.getContext('2d');
    c.fillStyle = '#151913';
    c.fillRect(0, 0, 512, 96);
    c.font = '600 61px "Noto Sans CJK SC","Microsoft YaHei",sans-serif';
    c.fillStyle = '#ffc365';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 256, 46);
    const pixels = c.getImageData(0, 0, 512, 96);
    for (let y = 0; y < 96; y++)
      for (let x = 0; x < 512; x++)
        if (x % 4 === 0 || y % 4 === 0) {
          const i = (y * 512 + x) * 4;
          for (let k = 0; k < 3; k++) pixels.data[i + k] *= 0.48;
        }
    c.putImageData(pixels, 0, 0);
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }
  const destination = signMap('花园路'),
    led = new T.MeshStandardMaterial({
      color: 0xffffff,
      map: destination,
      emissive: 0xffcd87,
      emissiveMap: destination,
      emissiveIntensity: 0.77,
      roughness: 0.4,
    });
  const specs = {
    sedan: {
      length: 4.59,
      width: 1.84,
      radius: 0.324,
      axles: [-1.38, 1.38],
      track: 0.89,
      lamp: 0.66,
      side: 0.72,
    },
    suv: {
      length: 4.85,
      width: 1.93,
      radius: 0.362,
      axles: [-1.46, 1.43],
      track: 0.925,
      lamp: 0.8,
      side: 0.765,
    },
    bus: {
      length: 10.15,
      width: 2.44,
      radius: 0.487,
      axles: [-2.82, 2.72],
      track: 1.14,
      lamp: 0.84,
      side: 1.0,
    },
    hero: {
      length: 4.53,
      width: 1.96,
      radius: 0.339,
      axles: [],
      track: 0.91,
      lamp: 0.64,
      side: 0.78,
    },
  };
  const instances = [];
  let nativeRearLamp = false;
  scene.traverse((obj) => {
    if (obj.isMesh && obj.name === 'lights_red') {
      obj.material = tail;
      nativeRearLamp = true;
    }
  });
  const temp = new T.Object3D(),
    wheelObj = new T.Object3D();
  const base = new T.Matrix4(),
    wheelMatrix = new T.Matrix4();
  const wheels = [];
  function physicalHull(rows) {
    // Stations from rear to front, each with an undercut sill, shoulder and crown.
    const verts = [],
      indices = [];
    for (const [z, w, low, hi, edge] of rows) {
      const crown = hi + 0.034;
      for (const [x, y] of [
        [-0.86 * w, low],
        [-w, low + 0.13],
        [-w * 0.982, hi - edge],
        [-w * 0.76, hi],
        [-w * 0.3, crown],
        [w * 0.3, crown],
        [w * 0.76, hi],
        [w * 0.982, hi - edge],
        [w, low + 0.13],
        [0.86 * w, low],
      ])
        verts.push(x, y, z);
    }
    const n = 10;
    for (let i = 0; i < rows.length - 1; i++)
      for (let k = 0; k < n; k++) {
        const a = i * n + k,
          b = i * n + ((k + 1) % n),
          c = a + n,
          d = b + n;
        indices.push(a, c, b, b, c, d);
      }
    for (let j = 1; j < n - 1; j++) {
      indices.push(0, j, j + 1);
      const end = (rows.length - 1) * n;
      indices.push(end, end + j + 1, end + j);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }
  function lampTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    const image = ctx.createImageData(256, 128);
    for (let y = 0; y < 128; y++)
      for (let x = 0; x < 256; x++) {
        const v = 1 - y / 127,
          side = (2 * x) / 255 - 1;
        const lobe = Math.exp(
          -Math.pow(Math.abs((side + 0.12 * v) / 0.73), 3.1),
        );
        const runner = Math.exp(
          -Math.pow((side - 0.17 * (1 - v)) / 0.26, 2) * 2.2,
        );
        const fade = Math.pow(1 - v, 1.32) * (1 - Math.exp(-(v + 0.012) * 30));
        const offset = 4 * (y * 256 + x);
        image.data[offset] = 255;
        image.data[offset + 1] = 231 + 18 * v;
        image.data[offset + 2] = 198 + 34 * v;
        image.data[offset + 3] = Math.min(
          255,
          Math.round(255 * fade * (0.73 * lobe + 0.3 * runner)),
        );
      }
    ctx.putImageData(image, 0, 0);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }
  const beamMap = lampTexture();
  const beamMaterial = new T.MeshBasicMaterial({
    map: beamMap,
    color: 0xffebbd,
    transparent: true,
    opacity: 0.43,
    depthWrite: false,
    depthTest: true,
    fog: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const tailPoolMaterial = new T.MeshBasicMaterial({
    map: beamMap,
    color: 0xe54b36,
    transparent: true,
    opacity: 0.075,
    depthWrite: false,
    depthTest: true,
    fog: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  function trapezoid(side, start, near, far, length, y, lateral = 0) {
    const coords = [],
      uv = [],
      indices = [];
    for (let j = 0; j <= 20; j++) {
      const t = j / 20,
        w = near + (far - near) * t,
        center = side + lateral * t;
      coords.push(
        center - w,
        y,
        start + length * t,
        center + w,
        y,
        start + length * t,
      );
      uv.push(0, t, 1, t);
      if (j) {
        const a = (j - 1) * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }
  const lamps=[];
  const solidStaticMats = new Set([
    busCream, busTeal, rubber, window, metal, sill, seats, warmWood, rider, amber, inner,
  ]);
  const fleetSolidMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 });
  fleetSolidMat.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute vec2 aPbr; attribute vec3 aEmissive; varying vec2 vFleetPbr; varying vec3 vFleetEmissive;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFleetPbr = aPbr; vFleetEmissive = aEmissive;');
    shader.fragmentShader = 'varying vec2 vFleetPbr; varying vec3 vFleetEmissive;\n' +
      shader.fragmentShader
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = vFleetPbr.x;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = vFleetPbr.y;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vFleetEmissive;');
  };
  fleetSolidMat.customProgramCacheKey = () => 'fleet-solid-pbr-v1';
  for (const [kind, fleetIds] of Object.entries(fleets)) {
    const hasHeroFallback = kind === 'sedan' && cars[0]?.kind === 'hero';
    // Keep the optional proxy in the last slot so it can be dropped by changing count.
    const ids = hasHeroFallback ? [...fleetIds, 0] : fleetIds;
    if (!ids.length) continue;
    const sp = specs[kind],
      parts = new Map();
    function part(mat, g, x = 0, y = 0, z = 0, rot = null) {
      if (rot) {
        g.rotateX(rot[0]);
        g.rotateY(rot[1]);
        g.rotateZ(rot[2]);
      }
      g.translate(x, y, z);
      if (!parts.has(mat)) parts.set(mat, []);
      parts.get(mat).push(g);
    }
    function bx(mat, x, y, z, xs, ys, zs, rot = null) {
      part(mat, new T.BoxGeometry(xs, ys, zs), x, y, z, rot);
    }
    function face(mat, pts, uvs = [0, 0, 1, 0, 1, 1, 0, 1]) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pts.flat(), 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.computeVertexNormals();
      part(mat, g);
    }
    if (kind === 'sedan' || kind === 'suv') {
      const tall = kind === 'suv',
        w = sp.width / 2,
        L = sp.length / 2,
        roof = tall ? 1.66 : 1.47,
        deck = tall ? 1.07 : 0.94;
      const floor = tall ? 0.365 : 0.32;
      part(
        coat,
        physicalHull([
          [-L, w * 0.75, floor + 0.1, deck - 0.21, 0.095],
          [-L + 0.12, w * 0.94, floor + 0.012, deck - 0.06, 0.11],
          [-L + 0.73, w, 0.34, deck + 0.025, 0.092],
          [0.54, w, 0.33, deck, 0.09],
          [L - 0.56, w * 0.97, floor, deck - 0.068, 0.105],
          [L - 0.12, w * 0.88, floor + 0.044, deck - 0.14, 0.082],
          [L, w * 0.76, floor + 0.12, deck - 0.19, 0.07],
        ]),
      );
      part(
        window,
        physicalHull([
          [-L + 0.4, w * 0.79, deck - 0.11, deck + 0.055, 0.055],
          [
            -L + (tall ? 0.64 : 1.47),
            w * 0.82,
            deck - 0.012,
            roof - 0.055,
            0.11,
          ],
          [-0.42, w * 0.81, deck - 0.001, roof, 0.095],
          [0.37, w * 0.79, deck - 0.003, roof - 0.018, 0.096],
          [1.18, w * 0.86, deck - 0.11, deck + 0.085, 0.07],
        ]),
      );
      part(
        coat,
        physicalHull([
          [
            -L + (tall ? 0.72 : 1.44),
            w * 0.71,
            roof - 0.056,
            roof + 0.012,
            0.041,
          ],
          [0.35, w * 0.7, roof - 0.055, roof, 0.042],
        ]),
      );
      for (const sign of [-1, 1]) {
        bx(sill, sign * (w + 0.002), floor + 0.13, 0, 0.055, 0.145, 2.48);
        bx(metal, sign * (w + 0.013), deck - 0.13, -0.28, 0.034, 0.043, 0.172);
        bx(metal, sign * (w + 0.014), deck - 0.13, 0.6, 0.034, 0.043, 0.16);
        bx(
          sill,
          sign * w * 0.82,
          deck + (roof - deck) * 0.47,
          -0.26,
          0.08,
          roof - deck,
          0.073,
        );
        bx(coat, sign * (w + 0.095), deck + 0.22, 0.65, 0.14, 0.117, 0.206);
        bx(window, sign * (w + 0.096), deck + 0.235, 0.57, 0.105, 0.07, 0.027);
        if (tall) {
          bx(metal, sign * w * 0.62, roof + 0.091, -0.47, 0.058, 0.052, 1.91);
          for (const z of [-1.24, 0.26])
            bx(sill, sign * w * 0.62, roof + 0.052, z, 0.115, 0.08, 0.16);
          bx(sill, sign * (w + 0.018), floor + 0.21, -0.06, 0.058, 0.19, 2.36);
          bx(tail, sign * 0.777, deck - 0.14, -L + 0.015, 0.125, 0.242, 0.045);
        }
      }
      bx(rubber, 0, floor + 0.2, L - 0.018, 1.03, 0.13, 0.07);
      bx(metal, 0, floor + 0.14, L + 0.005, 0.95, 0.021, 0.038);
      bx(metal, 0, floor + 0.244, -L - 0.008, 0.39, 0.101, 0.015);
      bx(sill, 0, floor + 0.135, -L + 0.035, 1.02, 0.092, 0.091);
    } else if (kind === 'bus') {
      const L = sp.length / 2,
        w = sp.width / 2;
      // Side glazing is backed by real seats, grab poles, riders and a warm ceiling.
      // Narrow underframe behind pressed side panels. The skirts have cut-through
      // semicircular wheel openings; the tyre silhouettes remain free against the inner housing.
      bx(sill, 0, .70, 0, 1.72, .68, 9.89);
      for (const side of [-1, 1]) {
        const skirt = new T.Shape();
        const lower = .325, spring = .475, radius = .565, half = 4.995;
        skirt.moveTo(-half, lower + .105);
        skirt.lineTo(-half + .13, lower);
        for (const axle of sp.axles) {
          skirt.lineTo(axle - radius, lower);
          skirt.lineTo(axle - radius, spring);
          for (let k = 0; k <= 16; k++) {
            const a = Math.PI * (1 - k / 16);
            skirt.lineTo(axle + radius * Math.cos(a), spring + radius * Math.sin(a));
          }
          skirt.lineTo(axle + radius, lower);
          const arch = new T.TorusGeometry(radius + .022, .029, 5, 24, Math.PI);
          arch.rotateY(-Math.PI * .5);
          part(sill, arch, side * 1.212, spring, axle);
        }
        skirt.lineTo(half - .12, lower);
        skirt.lineTo(half, lower + .135);
        skirt.lineTo(half, 1.11);
        skirt.lineTo(-half, 1.11);
        skirt.closePath();
        const pressing = new T.ExtrudeGeometry(skirt, {depth:.049, bevelEnabled:false});
        pressing.rotateY(-Math.PI*.5);
        part(busTeal, pressing, side * 1.201 + .025);
        for (const z of [-4.54, -.95, 1.49, 4.38]) {
          bx(sill,side*1.210,.70,z,.022,.63,.018);
          bx(metal,side*1.219,.98,z+.09,.019,.025,.145);
        }
        for(let j=0;j<6;j++) bx(sill,side*1.218,.48+j*.059,-4.41,.018,.024,.67);
      }
      bx(busCream, 0, 1.2, 0.0, 2.43, 0.37, 10.03);
      bx(busCream, 0, 2.94, 0, 2.44, 0.32, 10.11);
      bx(inner, 0, 2.73, 0, 2.27, 0.07, 9.71);
      bx(sill, 0, 0.37, 0, 1.98, 0.25, 8.67);
      bx(sill, 0, 1.42, 0, 2.42, 0.099, 10.03);
      for (const side of [-1, 1]) {
        bx(busTeal, side * (w + 0.005), 1.2, 0.14, 0.029, 0.13, 9.51);
        for (let jj = 0; jj < 8; jj++) {
          const z = -4.37 + jj * 1.2;
          const doorway = side === 1 && (jj === 3 || jj === 7);
          if (doorway) {
            bx(sill, side * (w + 0.004), 1.55, z, 0.051, 2.33, 1.06);
            for (const off of [-0.26, 0.26]) {
              bx(busPane, side * (w + 0.046), 1.87, z + off, 0.026, 1.3, 0.422);
              bx(window, side * (w + 0.05), 0.9, z + off, 0.025, 0.54, 0.41);
            }
            bx(amber, side * (w + 0.059), 2.68, z, 0.022, 0.048, 0.93);
          } else {
            bx(busPane, side * (w + 0.004), 2.07, z, 0.04, 1.2, 1.126);
            bx(sill, side * (w + 0.015), 2.47, z, 0.041, 0.044, 1.135);
            bx(seats, side * 0.73, 1.44, z, 0.482, 0.52, 0.145);
            bx(seats, side * 0.73, 1.17, z + 0.19, 0.47, 0.102, 0.42);
            if ((jj + (side === 1 ? 1 : 2)) % 3 === 0) {
              const torso = new T.SphereGeometry(1, 10, 7);
              torso.scale(0.185, 0.26, 0.15);
              part(warmWood, torso, side * 0.73, 1.71, z + 0.08);
              part(
                rider,
                new T.SphereGeometry(0.118, 10, 7),
                side * 0.73,
                2.06,
                z + 0.065,
              );
            }
          }
          bx(sill, side * (w + 0.015), 2.11, z - 0.59, 0.071, 1.46, 0.067);
          if (jj % 3 === 0)
            bx(amber, side * 0.48, 1.89, z - 0.43, 0.035, 1.51, 0.033);
        }
        bx(inner, side * 0.63, 2.68, 0, 0.075, 0.028, 9.03);
        bx(sill, side * 0.98, 2.4, L + 0.1, 0.12, 0.18, 0.35);
        bx(sill, side * 1.13, 2.26, L + 0.21, 0.2, 0.36, 0.11);
      }
      bx(busCream, 0, 1.04, L - 0.057, 2.38, 0.64, 0.16);
      bx(sill, 0, 1.51, L - 0.08, 2.34, 0.14, 0.19);
      bx(sill, 0, 2.6, L - 0.08, 2.34, 0.11, 0.19);
      for (const side of [-1, 1])
        bx(sill, side * 1.11, 2.04, L - 0.07, 0.117, 1.26, 0.18);
      // The swept laminated front pane reflects the sky while keeping the dashboard and driver visible.
      bx(busPane, 0, 2.055, L - .020, 2.20, 1.11, .052,[-.095,0,0]);
      bx(window,0,2.495,L-.080,2.20,.087,.036,[-.095,0,0]);
      bx(metal,0,1.484,L+.018,2.24,.031,.036);
      for(const side of [-1,1]){
        bx(sill,side*.85,.89,L+.012,.51,.182,.062);
        bx(front,side*.849,.926,L+.052,.33,.055,.042);
        bx(amber,side*1.074,.903,L+.049,.060,.068,.036);
        bx(sill,side*1.086,2.00,L-.013,.071,1.16,.062,[-.085,0,0]);
        bx(tail,side*1.057,1.03,-L-.016,.093,.31,.044);
      }
      bx(busTeal,0,.62,L-.009,2.18,.115,.093);
      bx(sill,0,.63,L+.047,.61,.118,.045);
      for(let i=-3;i<=3;i++)bx(metal,.098*i,.745,L+.032,.066,.028,.033);
      bx(sill, 0, 1.56, L - 0.33, 2.18, 0.14, 0.46);
      for (const side of [-1, 1])
        bx(rubber, side * 0.51, 1.641, L + 0.06, 0.62, 0.025, 0.021, [
          0,
          0,
          side * 0.21,
        ]);
      bx(sill, 0, 2.65, L + 0.038, 2.24, 0.307, 0.075);
      face(led, [
        [-0.94, 2.55, L + 0.081],
        [0.94, 2.55, L + 0.081],
        [0.94, 2.79, L + 0.081],
        [-0.94, 2.79, L + 0.081],
      ]);
      bx(window, 0, 2.09, -L + 0.036, 2.26, 1.39, 0.1);
      bx(busCream, 0, 1.1, -L + 0.042, 2.37, 0.87, 0.12);
      bx(busTeal, 0, 0.742, -L + 0.02, 2.37, 0.16, 0.13);
      for (let k = 0; k < 5; k++)
        bx(sill, 0, 1.23 + k * 0.042, -L - 0.019, 1.14, 0.025, 0.025);
      bx(warmWood, -0.54, 1.53, L - 0.85, 0.5, 0.49, 0.17);
      part(rider, new T.SphereGeometry(0.14, 10, 7), -0.54, 2.04, L - 0.68);
      bx(busCream, 0, 3.22, -0.59, 1.69, 0.3, 3.55);
      bx(sill, 0, 3.38, -0.59, 1.21, 0.016, 2.67);
      for (let n = 0; n < 10; n++)
        bx(metal, 0, 3.412, -1.84 + n * 0.27, 1.12, 0.037, 0.083);
    }
    for (const sign of [-1, 1]) {
      const z = sp.length * 0.5;
      if (kind !== 'hero') {
        const breadth = kind === 'bus' ? 0.31 : 0.33;
        bx(front, sign * sp.side, sp.lamp, z - 0.003, breadth, 0.073, 0.055);
        bx(
          tail,
          sign * sp.side,
          sp.lamp + 0.036,
          -z - 0.005,
          kind === 'bus' ? 0.22 : 0.34,
          0.1,
          0.052,
        );
        if (kind === 'bus')
          bx(
            tail,
            sign * sp.side,
            sp.lamp + 0.25,
            -z - 0.005,
            0.09,
            0.22,
            0.055,
          );
      }
      // Sportscar has a modelled circular rear lamp. A slim luminous eye stays within it.
      if (kind === 'hero' && !nativeRearLamp) {
        part(
          tail,
          new T.TorusGeometry(0.078, 0.015, 7, 20),
          sign * 0.771,
          0.655,
          -2.149,
        );
      }
      part(
        beamMaterial,
        trapezoid(
          sign * sp.side,
          z + 0.07,
          0.135,
          kind === 'bus' ? 2.13 : 1.91,
          kind === 'bus' ? 15.1 : 12.4,
          0.036,
          0.29,
        ),
      );
      part(
        tailPoolMaterial,
        trapezoid(sign * sp.side, -z - 0.04, 0.09, 0.51, -2.36, 0.038),
      );
    }
    function instantiate(mat, g, count, name) {
      const ob = new T.InstancedMesh(g, mat, count);
      ob.name = name;
      ob.frustumCulled = false;
      ob.castShadow = false;
      ob.receiveShadow = !mat.transparent;
      ob.instanceMatrix.setUsage(T.DynamicDrawUsage);
      group.add(ob);
      return ob;
    }
    const solidBatch = [];
    for (const [mat, geos] of parts) {
      const components = geos.map((g) => {
        if (!g.attributes.uv)
          g.setAttribute(
            'uv',
            new T.BufferAttribute(
              new Float32Array(g.attributes.position.count * 2),
              2,
            ),
          );
        const nonIdx = g.index ? g.toNonIndexed() : g;
        if (solidStaticMats.has(mat)) {
          const n = nonIdx.attributes.position.count;
          const col = new Float32Array(n * 3);
          const pbr = new Float32Array(n * 2);
          const emi = new Float32Array(n * 3);
          const { r, g: cg, b } = mat.color;
          const er = (mat.emissive?.r || 0) * (mat.emissiveIntensity || 0);
          const eg = (mat.emissive?.g || 0) * (mat.emissiveIntensity || 0);
          const eb = (mat.emissive?.b || 0) * (mat.emissiveIntensity || 0);
          const rough = mat.roughness, met = mat.metalness;
          for (let i = 0; i < n; i++) {
            col[3 * i] = r; col[3 * i + 1] = cg; col[3 * i + 2] = b;
            pbr[2 * i] = rough; pbr[2 * i + 1] = met;
            emi[3 * i] = er; emi[3 * i + 1] = eg; emi[3 * i + 2] = eb;
          }
          nonIdx.setAttribute('color', new T.BufferAttribute(col, 3));
          nonIdx.setAttribute('aPbr', new T.BufferAttribute(pbr, 2));
          nonIdx.setAttribute('aEmissive', new T.BufferAttribute(emi, 3));
        }
        return nonIdx;
      });
      if (solidStaticMats.has(mat)) {
        solidBatch.push(...components);
        for (const piece of geos) if (!components.includes(piece)) piece.dispose();
        continue;
      }
      const g = mergeGeometries(components, false);
      if (!g) throw new Error('车辆网格合并失败：' + kind);
      const isLamp = [front, tail, beamMaterial, tailPoolMaterial].includes(mat);
      // The proxy reuses the hero lighting. Supply a rear lamp if the hero's is on its hidden rig.
      const partHasFallback = hasHeroFallback && (!isLamp || (mat === tail && nativeRearLamp));
      const partIds = partHasFallback ? ids : fleetIds;
      if (!partIds.length) {
        for (const piece of new Set([g, ...geos, ...components])) piece.dispose();
        continue;
      }
      const ob = instantiate(
        mat,
        g,
        partIds.length,
        kind +
          ' · ' +
          (mat === tail
            ? '高亮尾灯'
            : mat === front
              ? '近光灯'
              : mat === beamMaterial
                ? '前灯光锥'
                : mat === tailPoolMaterial
                  ? '尾光反射'
                  : '车体'),
      );
      if (isLamp) {
        ob.material=mat.clone();
        lamps.push({kind,mat:ob.material,base:mat,texture:mat===beamMaterial || mat===tailPoolMaterial});
      }
      if (mat === coat)
        partIds.forEach((id, k) => ob.setColorAt(k, cars[id].color));
      instances.push({ ob, ids: partIds, hasHeroFallback: partHasFallback });
      for (const piece of new Set([...geos, ...components])) piece.dispose();
    }
    if (solidBatch.length) {
      const mergedSolid = mergeGeometries(solidBatch, false);
      if (!mergedSolid) throw new Error('车辆静态部件合并失败：' + kind);
      const ob = instantiate(fleetSolidMat, mergedSolid, ids.length, kind + ' · 车体');
      instances.push({ ob, ids, hasHeroFallback });
      for (const piece of solidBatch) piece.dispose();
    }
    if (!sp.axles.length) continue;
    const tireGeo = new T.CylinderGeometry(sp.radius, sp.radius, 0.198, 14);
    tireGeo.rotateZ(Math.PI * 0.5);
    const tireOb = instantiate(
      rubber,
      tireGeo,
      ids.length * 4,
      kind + ' · 轮胎',
    );
    const hubPieces = [];
    const hub = new T.CylinderGeometry(
      sp.radius * 0.6,
      sp.radius * 0.6,
      0.207,
      14,
    );
    hub.rotateZ(Math.PI * 0.5);
    hubPieces.push(hub.toNonIndexed());
    for (let a = 0; a < 6; a++)
      for (const side of [-1, 1]) {
        const shadeGeo = new T.BoxGeometry(0.027, 0.043, sp.radius * 0.43);
        const angle = (a * Math.PI) / 3;
        shadeGeo.rotateX(angle);
        shadeGeo.translate(
          side * 0.116,
          -Math.sin(angle) * sp.radius * 0.37,
          Math.cos(angle) * sp.radius * 0.37,
        );
        hubPieces.push(shadeGeo.toNonIndexed());
        shadeGeo.dispose();
      }
    const hubGeometry = mergeGeometries(hubPieces);
    hub.dispose();
    hubPieces.forEach((g) => g.dispose());
    const hubOb = instantiate(
      metal,
      hubGeometry,
      ids.length * 4,
      kind + ' · 转动轮辐',
    );
    wheels.push({ ids, sp, tireOb, hubOb, hasHeroFallback });
  }
  // The hero lights also illuminate nearby vertical surfaces. All cars retain a separate low-beam footprint.
  const leading = new T.SpotLight(0xffe5bb, 59, 25, 0.24, 0.76, 2);
  leading.name = '跟车近光灯';
  group.add(leading, leading.target);
  const vehicleMats = cars.map(() => new T.Matrix4());
  let lastNight=-1,lastWet=-1;
  return function updateFleet(t, poseList, night, wet, showWheels = true, heroFallback = false) {
    if(night!==lastNight || wet!==lastWet){
      leading.intensity=59*night*vehicleLamp('hero',night);
      for(const {kind,mat,base,texture} of lamps){
        const gain=vehicleLamp(kind,night);
        if(texture){
          mat.opacity=base.opacity*gain*night*(base===tailPoolMaterial?wet:1);
          mat.visible=mat.opacity>0;
        }else mat.emissiveIntensity=base.emissiveIntensity*gain;
      }
      lastNight=night;lastWet=wet;
    }
    for (let i = 0; i < poseList.length; i++) {
      const pose = poseList[i];
      if (!pose) continue;
      vehicleMats[i].makeRotationY(pose[2]).setPosition(pose[0], pose[3], pose[1]);
    }
    for (const { ids, ob, hasHeroFallback } of instances) {
      ob.count = ids.length - Number(hasHeroFallback && !heroFallback);
      const arr = ob.instanceMatrix.array;
      for (let k = 0; k < ob.count; k++) {
        vehicleMats[ids[k]].toArray(arr, k * 16);
      }
      ob.instanceMatrix.needsUpdate = true;
    }
    for (const { ids, sp, tireOb, hubOb, hasHeroFallback } of wheels) {
      tireOb.visible = hubOb.visible = showWheels;
      if (!showWheels) continue;
      const count = ids.length - Number(hasHeroFallback && !heroFallback);
      tireOb.count = hubOb.count = count * 4;
      const tireArr = tireOb.instanceMatrix.array;
      const hubArr = hubOb.instanceMatrix.array;
      for (let k = 0; k < count; k++) {
        const id = ids[k],
          pose = poseList[id];
        if (!pose) continue;
        base.copy(vehicleMats[id]);
        const angle = pose[4] / sp.radius;
        let j = 4 * k;
        for (const z of sp.axles)
          for (const s of [-1, 1]) {
            wheelObj.position.set(s * sp.track, sp.radius + 0.012, z);
            wheelObj.rotation.set(0, 0, 0);
            wheelObj.updateMatrix();
            wheelMatrix.multiplyMatrices(base, wheelObj.matrix);
            wheelMatrix.toArray(tireArr, j * 16);
            wheelObj.rotation.x = angle;
            wheelObj.updateMatrix();
            wheelMatrix.multiplyMatrices(base, wheelObj.matrix);
            wheelMatrix.toArray(hubArr, j * 16);
            j++;
          }
      }
      tireOb.instanceMatrix.needsUpdate = true;
      hubOb.instanceMatrix.needsUpdate = true;
    }
    const p = poseList[0];
    if (p) {
      const x = Math.sin(p[2]),
        z = Math.cos(p[2]);
      leading.position.set(p[0] + 2.19 * x, p[3] + 0.65, p[1] + 2.19 * z);
      leading.target.position.set(p[0] + 19 * x, p[3] + 0.05, p[1] + 19 * z);
    }
  };
}
