// Nearby context comes from mapped footprint rings in metre coordinates. At this scale heights are illustrative when unavailable.
import { fringeNature } from './fringe-nature.js';
import { getContextDataSync } from './context-loader.js';

function triangulateRing(T, ring) {
  if (ring.length === 3) return [[0, 1, 2]];
  if (ring.length === 4) {
    const turn = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    const [a, b, c, d] = ring;
    const sign = Math.sign(turn(a, b, c));
    if (sign && Math.sign(turn(b, c, d)) === sign &&
        Math.sign(turn(c, d, a)) === sign && Math.sign(turn(d, a, b)) === sign) {
      return [[0, 1, 2], [0, 2, 3]];
    }
  }
  return T.ShapeUtils.triangulateShape(ring, []);
}

function contextWindows(T) {
  const width = 384,
    height = 256,
    tiles = 8;
  function makeMap(emit) {
    const cv = document.createElement('canvas');
    cv.width = width;
    cv.height = height;
    const c = cv.getContext('2d');
    c.fillStyle = emit ? '#000' : '#939898';
    c.fillRect(0, 0, width, height);
    for (let f = 0; f < 8; f++)
      for (let j = 0; j < tiles; j++) {
        const x = j * 48,
          y = f * 32;
        const band = f % 4 === 0 && j <= 4,
          pair = Math.floor(j / 2),
          lot = (f >> 1) * 7 + pair * 13;
        const light = band || lot % 8 < 3,
          cool = lot % 5 === 3;
        c.fillStyle = emit
          ? light
            ? cool
              ? '#a8d2e6'
              : '#ffcc82'
            : '#090d14'
          : light
            ? '#bbb5a8'
            : '#697682';
        const paneWidth = j % 4 === 3 ? 24 : 35;
        c.fillRect(x + 6, y + 5, paneWidth, 20);
        c.fillStyle = emit ? 'rgba(12,17,19,.48)' : '#778388';
        c.fillRect(x + 6 + paneWidth * 0.51, y + 5, 1.8, 20);
        c.fillRect(x + 7, y + 17, paneWidth - 1, 1);
        if ((j + f) % 3 === 0) {
          c.fillStyle = emit ? 'rgba(12,17,19,.64)' : '#8d9396';
          c.fillRect(x + 6, y + 5, paneWidth, 5 + ((j + f) % 8));
        }
        c.fillStyle = emit ? '#000' : '#9ea3a2';
        c.fillRect(x + 4, y + 26, paneWidth + 4, 1.5);
      }
    const map = new T.CanvasTexture(cv);
    map.colorSpace = T.SRGBColorSpace;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = 4;
    return map;
  }
  return [makeMap(false), makeMap(true)];
}

export function createCityFringeStepper(T, scene, data = getContextDataSync()) {
  if (!data || !Array.isArray(data.fringeBuildings) || !Array.isArray(data.fringeWays)) {
    throw new Error('Context data missing fringe layout for city fringe');
  }
  const radius = 2350,
    dim = 1024,
    textureScale = dim / 2048,
    k = dim / (2 * radius);
  const coord = (v) => (0.5 + v / (2 * radius)) * dim;
  const added = [];
  let stage = '0a';
  let canvas, ctx, glow, emit;
  let tiles, ordered, rnd, grid, corridor;
  let arterialStamp, localStamp;
  let wayIdx = 0;
  let buildingIdx = 0;
  let stage2Mats, stage2Queue, stage2Idx = 0;
  const wall = new T.Color(),
    roof = new T.Color();

  const inZoo = (x, z) => x > 375 && x < 910 && z > -310 && z < 322 &&
    ((x - 605) / 327) ** 2 + ((z - 5) / 365) ** 2 < 1;

  function path(points) {
    ctx.beginPath();
    points.forEach(([x, z], i) => {
      if (i) ctx.lineTo(coord(x), coord(z));
      else ctx.moveTo(coord(x), coord(z));
    });
  }

  function drawEllipseBatch(style, list) {
    ctx.fillStyle = style;
    ctx.beginPath();
    for (let i = 0; i < list.length; i += 5) {
      const x = list[i], y = list[i + 1], rx = list[i + 2], ry = list[i + 3], rot = list[i + 4];
      ctx.moveTo(x + rx * Math.cos(rot), y + rx * Math.sin(rot));
      ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  function tileAt(x, z) {
    const cell = Math.floor(x / 2400) + ':' + Math.floor(z / 2400);
    if (!tiles.has(cell)) {
      tiles.set(cell, { positions: [[], []], uvs: [[], []], colors: [[], []], lightLevels: [] });
    }
    return tiles.get(cell);
  }

  function vertex(tile, which, x, y, z, u, v, color) {
    const { positions, uvs, colors } = tile;
    positions[which].push(x, y, z);
    uvs[which].push(u, v);
    colors[which].push(color.r, color.g, color.b);
  }

  function runStage0a() {
    canvas = document.createElement('canvas');
    canvas.width = canvas.height = dim;
    ctx = canvas.getContext('2d');
    glow = document.createElement('canvas');
    glow.width = glow.height = dim;
    emit = glow.getContext('2d');
    emit.fillStyle = '#000';
    emit.fillRect(0, 0, dim, dim);
    ctx.fillStyle = '#414b51';
    ctx.fillRect(0, 0, dim, dim);

    // Positions stay in world coordinates so window patterns repeat across tile edges.
    tiles = new Map();
    const outside = ([x, z]) => Math.max(0, Math.abs(x) - 375, Math.abs(z) - 955);
    const sortKeys = data.fringeBuildings.map((b, idx) => [outside(b[1][0]), idx]);
    sortKeys.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    ordered = sortKeys.map(([, idx]) => data.fringeBuildings[idx]);

    let seed = 932173;
    rnd = () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const specklesA = [], specklesB = [];
    for (let i = 0; i < 6800; i++) {
      const x = rnd() * dim,
        y = rnd() * dim,
        r = (2 + rnd() * 13) * textureScale,
        groupA = rnd() > 0.35,
        rot = rnd();
      (groupA ? specklesA : specklesB).push(x, y, r, r * 0.64, rot);
    }
    drawEllipseBatch('rgba(52,66,56,.21)', specklesA);
    drawEllipseBatch('rgba(108,108,88,.13)', specklesB);
  }

  function runStage0b() {
    // Canopy groups in the zoo east of Huayuan Road, under the mapped water,
    // buildings and paths drawn below. Heights and planting are illustrative.
    let parkSeed = 41209;
    const parkRandom = () => ((parkSeed = Math.imul(parkSeed, 1664525) + 1013904223 >>> 0) / 4294967296);
    const zooA = [], zooB = [], zooHi = [];
    for (let i = 0; i < 5600; i++) {
      const x = 375 + 535 * parkRandom(), z = -310 + 632 * parkRandom();
      if (!inZoo(x, z)) continue;
      const r = (2.8 + parkRandom() * 6.3) * dim / (2 * radius);
      const dark = parkRandom() < 0.52;
      const rot = parkRandom() * 2;
      const cx = coord(x), cy = coord(z);
      (dark ? zooA : zooB).push(cx, cy, r, r * 0.74, rot);
      zooHi.push(cx - r * 0.30, cy - r * 0.20, r * 0.50, r * 0.34, 0);
    }
    drawEllipseBatch('#344d46', zooA);
    drawEllipseBatch('#465e4e', zooB);
    drawEllipseBatch('rgba(122,143,112,.28)', zooHi);

    for (const layer of ['park', 'water'])
      for (const [kind, rings] of fringeNature) {
        if (kind !== layer) continue;
        ctx.beginPath();
        for (const ring of rings) {
          ring.forEach(([x, z], i) => {
            if (i === 0) ctx.moveTo(coord(x), coord(z));
            else ctx.lineTo(coord(x), coord(z));
          });
          ctx.closePath();
        }
        ctx.fillStyle = kind === 'water' ? '#364d5c' : '#424f48';
        ctx.fill('evenodd');
      }

    function makeLampStamp(center) {
      const stamp = document.createElement('canvas');
      stamp.width = stamp.height = 64;
      const stampCtx = stamp.getContext('2d');
      const shade = stampCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
      shade.addColorStop(0, center);
      shade.addColorStop(0.39, 'rgba(172,125,81,.33)');
      shade.addColorStop(1, 'rgba(98,103,102,0)');
      stampCtx.fillStyle = shade;
      stampCtx.fillRect(0, 0, 64, 64);
      return stamp;
    }
    arterialStamp = makeLampStamp('rgba(245,182,106,.83)');
    localStamp = makeLampStamp('rgba(190,167,132,.49)');

    // Measure each building's proximity to the mapped arterial segments, indexing a 100 m neighborhood.
    grid = new Map();
    const gridStep = 100;
    const key = (i, j) => i + ':' + j;
    for (const [w, pts] of data.fringeWays) {
      if (w < 8) continue;
      for (let i = 1; i < pts.length; i++) {
        const [ax, az] = pts[i - 1],
          [bx, bz] = pts[i],
          dx = bx - ax,
          dz = bz - az,
          l2 = dx * dx + dz * dz;
        if (l2 < 1) continue;
        const segment = { ax, az, dx, dz, l2, w };
        for (
          let gx = Math.floor((Math.min(ax, bx) - 110) / gridStep);
          gx <= Math.floor((Math.max(ax, bx) + 110) / gridStep);
          gx++
        )
          for (
            let gz = Math.floor((Math.min(az, bz) - 110) / gridStep);
            gz <= Math.floor((Math.max(az, bz) + 110) / gridStep);
            gz++
          ) {
            const cell = key(gx, gz);
            if (!grid.has(cell)) grid.set(cell, []);
            grid.get(cell).push(segment);
          }
      }
    }
    corridor = function (x, z) {
      let level = 0;
      for (const q of grid.get(
        key(Math.floor(x / gridStep), Math.floor(z / gridStep)),
      ) || []) {
        const u = Math.min(
          1,
          Math.max(0, ((x - q.ax) * q.dx + (z - q.az) * q.dz) / q.l2),
        );
        const dist = Math.hypot(x - q.ax - q.dx * u, z - q.az - q.dz * u);
        level = Math.max(
          level,
          Math.exp(-dist / (q.w >= 10 ? 35 : 23)) * (q.w >= 10 ? 1 : 0.53),
        );
      }
      return level;
    };

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }

  function lampPool(x, z, angle, arterial) {
    const stamp = arterial ? arterialStamp : localStamp;
    emit.save();
    emit.translate(coord(x), coord(z));
    emit.rotate(angle);
    emit.scale((arterial ? 6.4 : 3.8) * textureScale, (arterial ? 2.15 : 1.35) * textureScale);
    emit.drawImage(stamp, -1, -1, 2, 2);
    emit.restore();
  }

  function runStage0c(maxBuildings) {
    const ways = data.fringeWays;
    const opsBudget = maxBuildings < Infinity ? 1000 : Infinity;
    let ops = 0;
    while (wayIdx < ways.length && ops < opsBudget) {
      const [width, points] = ways[wayIdx++];
      if (points.length < 2) continue;
      const major = width >= 10,
        collector = width >= 6;
      ops += 2 + (major ? 1 : 0) + (width >= 8 ? 2 : 0) + points.length * 0.25;
      path(points);
      ctx.strokeStyle = major ? '#978d76' : collector ? '#727675' : '#5c6260';
      ctx.lineWidth = ((width + 3) * dim) / (2 * radius);
      ctx.stroke();
      ctx.strokeStyle = major ? '#39404b' : collector ? '#444c54' : '#50585a';
      ctx.lineWidth = (width * dim) / (2 * radius);
      ctx.stroke();
      if (major) {
        ctx.save();
        ctx.setLineDash([k * 4.3, k * 7]);
        ctx.strokeStyle = '#777566';
        ctx.lineWidth = 0.47 * textureScale;
        ctx.stroke();
        ctx.restore();
      }
      if (width >= 8) {
        emit.save();
        emit.lineCap = 'round';
        emit.lineJoin = 'round';
        emit.beginPath();
        points.forEach(([x, z], i) =>
          i ? emit.lineTo(coord(x), coord(z)) : emit.moveTo(coord(x), coord(z)),
        );
        const cycle =
          (Math.floor(Math.abs(points[0][0] + points[0][1]) * 0.21) % 55) * k;
        emit.setLineDash([k * 102, k * 21, k * 44, k * 16]);
        emit.lineDashOffset = cycle;
        emit.strokeStyle = major
          ? 'rgba(124,117,98,.35)'
          : 'rgba(93,105,106,.25)';
        emit.lineWidth = width * k * 1.11;
        emit.stroke();
        emit.strokeStyle = major
          ? 'rgba(170,143,100,.39)'
          : 'rgba(112,115,110,.29)';
        emit.lineWidth = width * k * 0.28;
        emit.stroke();
        emit.restore();
      }
      const parkPath = width < 6 && points.some(([x, z]) => inZoo(x, z));
      if (width >= 6 || parkPath) {
        const pitch = parkPath ? 36 : major ? 29 : 48;
        let acc = 0;
        for (let i = 1; i < points.length; i++) {
          const a = points[i - 1],
            b = points[i],
            dx = b[0] - a[0],
            dz = b[1] - a[1],
            L = Math.hypot(dx, dz);
          if (L < 0.01) continue;
          for (let t = pitch - (acc % pitch); t <= L; t += pitch) {
            const side = Math.floor((acc + t) / pitch) % 2 === 0 ? 1 : -1;
            lampPool(
              a[0] + (dx * t) / L - (dz / L) * (width * 0.43 + 1) * side,
              a[1] + (dz * t) / L + (dx / L) * (width * 0.43 + 1) * side,
              Math.atan2(dz, dx),
              major,
            );
            ops++;
          }
          acc += L;
        }
      }
    }
    if (wayIdx < ways.length) return false;
    emit = null;
    arterialStamp = null;
    localStamp = null;
    stage = '1';
    return maxBuildings === Infinity;
  }

  function runStage1(maxBuildings) {
    let processed = 0;
    while (buildingIdx < ordered.length && processed < maxBuildings) {
      const [recordedHeight, points] = ordered[buildingIdx++];
      processed++;
      if (points.length < 3) continue;
      const ring = points.map(([x, z]) => new T.Vector2(x, z));
      const area = Math.abs(T.ShapeUtils.area(ring));
      if (area < 25) continue;
      const cx = ring.reduce((sum, p) => sum + p.x, 0) / ring.length,
        cz = ring.reduce((sum, p) => sum + p.y, 0) / ring.length;
      const tile = tileAt(cx, cz);
      const seed = rnd();
      const h =
        recordedHeight > 0
          ? recordedHeight
          : Math.min(
              49,
              Math.max(4.5, 4 + Math.sqrt(area) * (0.35 + seed * 0.42)) +
                (area > 380 && seed > 0.77 ? 12 : 0),
            );
      const blockX = Math.floor(points[0][0] / 82),
        blockZ = Math.floor(points[0][1] / 79);
      const district = 0.5 + 0.5 * Math.sin(blockX * 4.35 + blockZ * 7.1);
      wall.setHSL(
        0.08 + district * 0.45,
        0.04 + seed * 0.07,
        0.42 + district * 0.14 + seed * 0.08,
      );
      roof.setHSL(
        0.053 + district * 0.47,
        0.062 + seed * 0.08,
        0.095 + district * 0.075 + seed * 0.076,
      );
      ctx.fillStyle = 'rgba(24,30,34,.24)';
      ctx.beginPath();
      points.forEach(([px, pz], idx) => {
        if (idx) ctx.lineTo(coord(px) + textureScale, coord(pz) + textureScale);
        else ctx.moveTo(coord(px) + textureScale, coord(pz) + textureScale);
      });
      ctx.closePath();
      ctx.fill();
      path(points);
      ctx.closePath();
      ctx.fillStyle = 'rgba(33,40,44,.35)';
      ctx.fill();
      for (const tri of triangulateRing(T, ring)) {
        const a = ring[tri[0]],
          b = ring[tri[1]],
          c = ring[tri[2]];
        const points3 =
          (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0
            ? [a, c, b]
            : [a, b, c];
        for (const q of points3) vertex(tile, 1, q.x, h, q.y, q.x / 8, q.y / 8, roof);
      }
      const winding = T.ShapeUtils.area(ring) > 0;
      const texScale = 22 + seed * 9,
        floorSpacing = h > 22 ? 3.3 : 3.04;
      const texU = Math.floor(seed * 8) / 8,
        texV = Math.floor(district * 7) / 8;
      const access = corridor(cx, cz);
      const toCore = Math.max(0, Math.abs(cx) - 375, Math.abs(cz) - 955);
      const near = 1 - T.MathUtils.smoothstep(toCore, 0, 340);
      const activity =
        (0.23 + 0.67 * access + 0.3 * district * district + 0.24 * near) *
        (0.8 + 0.2 * seed);
      const streetWarmth = 0.24 + 0.55 * access + 0.2 * district;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i],
          b = ring[(i + 1) % ring.length];
        const l = a.distanceTo(b) / texScale;
        const verts = [
          [a.x, 0, a.y, texU, texV],
          [b.x, 0, b.y, l + texU, texV],
          [b.x, h, b.y, l + texU, h / (floorSpacing * 8) + texV],
          [a.x, h, a.y, texU, h / (floorSpacing * 8) + texV],
        ];
        for (const id of winding ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
          vertex(tile, 0, ...verts[id], wall);
          tile.lightLevels.push(activity, streetWarmth);
        }
      }
    }
    if (buildingIdx < ordered.length) return false;
    ordered = null;
    grid = null;
    corridor = null;
    stage = '2a';
    return !(maxBuildings < Infinity && processed > 0);
  }

  function initStage2() {
    const win = contextWindows(T);
    stage2Mats = [0, 1].map((part) => {
      const mat = new T.MeshStandardMaterial({
        vertexColors: true,
        map: part === 0 ? win[0] : null,
        emissive: part === 0 ? 0xfff7e7 : 0x000000,
        emissiveMap: part === 0 ? win[1] : null,
        emissiveIntensity: 0.74,
        roughness: 0.88,
      });
      if (part === 0) {
        mat.onBeforeCompile = (shader) => {
          shader.vertexShader =
            'attribute vec2 urbanLight;varying vec2 vUrbanLight;varying vec3 districtPos;\n' +
            shader.vertexShader.replace(
              '#include <begin_vertex>',
              '#include <begin_vertex>\n districtPos=position;vUrbanLight=urbanLight;',
            );
          shader.fragmentShader =
            'varying vec2 vUrbanLight;varying vec3 districtPos;\n' +
            shader.fragmentShader.replace(
              '#include <emissivemap_fragment>',
              `#include <emissivemap_fragment>
          vec2 block=floor(districtPos.xz/79.);
          float district=fract(sin(dot(block,vec2(23.67,63.71)))*4537.3);
          float rooms=fract(sin(dot(floor(districtPos.xz/12.4),vec2(19.51,38.21))+floor(districtPos.y/6.3)*7.91)*1637.1);
          float lamp=smoothstep(.16,.82,rooms*.61+district*.39);
          vec3 warmth=mix(vec3(.35,.59,.98),vec3(1.,.82,.59),vUrbanLight.y);
          totalEmissiveRadiance*=warmth*(.07+2.06*lamp*lamp)*vUrbanLight.x;
          totalEmissiveRadiance+=vec3(.21,.12,.053)*(1.-smoothstep(1.1,3.3,districtPos.y))*lamp*vUrbanLight.x;
        `,
            );
        };
        mat.customProgramCacheKey = () => 'metropolitan-occupied-rooms-2';
      }
      return mat;
    });
    stage2Queue = [];
    for (const part of [0, 1]) {
      for (const [cell, tile] of tiles) {
        stage2Queue.push([part, cell, tile]);
      }
    }
    stage2Idx = 0;
  }

  function runStage2a(maxBuildings) {
    let vertBudget = 0;
    if (!stage2Queue) {
      initStage2();
      vertBudget = 25000;
    }
    const vertLimit = maxBuildings < Infinity ? 95000 : Infinity;
    let built = 0;
    while (stage2Idx < stage2Queue.length) {
      const [part, cell, tile] = stage2Queue[stage2Idx];
      const nextVerts = tile.positions[part].length / 3;
      if (built > 0 && vertBudget + nextVerts > vertLimit) {
        return false;
      }
      stage2Idx++;
      built++;
      vertBudget += nextVerts;
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.Float32BufferAttribute(tile.positions[part], 3));
      geometry.setAttribute('uv', new T.Float32BufferAttribute(tile.uvs[part], 2));
      geometry.setAttribute('color', new T.Float32BufferAttribute(tile.colors[part], 3));
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      if (part === 0) {
        geometry.setAttribute('urbanLight', new T.Float32BufferAttribute(tile.lightLevels, 2));
      }
      tile.positions[part] = null;
      tile.uvs[part] = null;
      tile.colors[part] = null;
      if (part === 0) tile.lightLevels = null;
      const mesh = new T.Mesh(geometry, stage2Mats[part]);
      mesh.name = '研究区外 · 测绘轮廓简模 ' + cell;
      mesh.matrixAutoUpdate = false;
      scene.add(mesh);
      added.push(mesh);
    }
    stage2Queue = null;
    stage2Mats = null;
    tiles.clear();
    tiles = null;
    stage = '2b';
    return !(maxBuildings < Infinity && built > 0);
  }

  function runStage2b() {
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const roadGlow = new T.CanvasTexture(glow);
    roadGlow.colorSpace = T.SRGBColorSpace;
    roadGlow.anisotropy = 4;
    canvas = null;
    ctx = null;
    glow = null;
    const plane = new T.PlaneGeometry(2 * radius, 2 * radius).rotateX(
      -Math.PI / 2,
    );
    const ground = new T.Mesh(
      plane,
      new T.MeshStandardMaterial({
        map,
        emissiveMap: roadGlow,
        emissive: 0xffe7b2,
        emissiveIntensity: 1.13,
        roughness: 0.92,
        color: 0xacb3bb,
      }),
    );
    ground.position.y = -0.16;
    ground.name = '范围外 · 街区地面';
    ground.userData.fringeTerrain = true;
    scene.userData.fringeRoadGlow = roadGlow;
    scene.userData.fringeRadius = radius;
    scene.add(ground);
    added.push(ground);
    stage = 'done';
  }

  function step(maxBuildings = Infinity) {
    if (stage === 'done') return true;
    if (stage === '0a') {
      runStage0a();
      stage = '0b';
      if (maxBuildings < Infinity) return false;
    }
    if (stage === '0b') {
      runStage0b();
      stage = '0c';
      if (maxBuildings < Infinity) return false;
    }
    if (stage === '0c') {
      if (!runStage0c(maxBuildings)) return false;
    }
    if (stage === '1') {
      if (!runStage1(maxBuildings)) return false;
    }
    if (stage === '2a') {
      if (!runStage2a(maxBuildings)) return false;
    }
    if (stage === '2b') {
      runStage2b();
      return true;
    }
    return true;
  }

  function finish() {
    while (!step(Infinity)) {}
    return added;
  }

  return { step, finish, added };
}

export function addCityFringe(T, scene, data) {
  return createCityFringeStepper(T, scene, data).finish();
}
