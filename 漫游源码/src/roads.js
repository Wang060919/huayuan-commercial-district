import { roadLayout } from './road-layout.js';
import { bindWetSurface, ensureRainTexture } from './wet-reflections.js';

// Albedo, microsurface and height derive from the same 512 px aggregate field. The maps repeat in model-space metres through the source UVs.
function surfaceMaps(T, type, sample, nativeNormal) {
  const n = 512,
    w = type === 'asphalt',
    pixels = n * n * 4;
  let photo = null,
    original = null;
  if (sample?.image || nativeNormal?.image) {
    const scratch = document.createElement('canvas');
    scratch.width = scratch.height = n;
    const cs = scratch.getContext('2d', { willReadFrequently: true });
    if (sample?.image) {
      try {
        cs.drawImage(sample.image, 0, 0, n, n);
        photo = cs.getImageData(0, 0, n, n).data;
      } catch {}
    }
    if (nativeNormal?.image) {
      try {
        cs.clearRect(0, 0, n, n);
        cs.drawImage(nativeNormal.image, 0, 0, n, n);
        original = cs.getImageData(0, 0, n, n).data;
      } catch {}
    }
  }
  const alData = new Uint8Array(pixels),
    roughData = new Uint8Array(pixels),
    reliefData = new Uint8Array(pixels),
    normData = new Uint8Array(pixels);
  let rng = 411257;
  const random = () => {
    rng ^= rng << 13;
    rng ^= rng >>> 17;
    rng ^= rng << 5;
    return (rng >>> 0) / 4294967296;
  };
  const sine = new Float64Array(n),
    sine18 = new Int32Array(n),
    sine29 = new Int32Array(n),
    cos4x = new Float64Array(n),
    sin4x = new Float64Array(n),
    cosSy = new Float64Array(n),
    sinSy = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n;
    const s = Math.sin(a);
    sine[i] = s;
    sine18[i] = Math.round(9 * s) + n;
    sine29[i] = Math.round(14.5 * s) + n;
    if (w) {
      cos4x[i] = Math.cos(2 * a);
      sin4x[i] = Math.sin(2 * a);
      cosSy[i] = Math.cos(0.14 * s);
      sinSy[i] = Math.sin(0.14 * s);
    }
  }
  const baseR = w ? 84 : 145,
    baseG = w ? 86 : 143,
    baseB = w ? 87 : 137,
    alScale = w ? 0.97 : 0.99,
    fleckScale = w ? 0.43 : 0.52;
  for (let y = 0; y < n; y++) {
    const rowOff = y * n,
      s18y = sine18[y],
      cSy = cosSy[y],
      sSy = sinSy[y],
      yTileBand = y % 256 < 2,
      yTileShiftBand = (y + 128) % 256 < 2;
    for (let x = 0; x < n; x++) {
      const k = (rowOff + x) * 4,
        noise = random(),
        q = random(),
        fleck = (noise - 0.5) * 20 + (q - 0.48) * 7;
      const veins =
        sine[(x * 2 + s18y) & 511] * 0.58 +
        sine[(y + sine29[x]) & 511] * 0.42;
      let track = 0;
      if (w) {
        const c = cos4x[x] * cSy - sin4x[x] * sSy;
        if (c > 0.52) track = (c - 0.52) / 0.48;
      }
      const tileLine = !w && (x % 256 < 2 || (x > 255 ? yTileShiftBand : yTileBand));
      const delta =
        fleck * fleckScale +
        veins * 2.5 -
        track * 2.1 -
        (tileLine ? 22 : 0);
      if (photo) {
        alData[k] = Math.max(0, Math.min(255, (photo[k] * alScale + delta) | 0));
        alData[k + 1] = Math.max(0, Math.min(255, (photo[k + 1] * alScale + delta) | 0));
        alData[k + 2] = Math.max(0, Math.min(255, (photo[k + 2] * alScale + delta) | 0));
      } else {
        alData[k] = Math.max(0, Math.min(255, (baseR * alScale + delta) | 0));
        alData[k + 1] = Math.max(0, Math.min(255, (baseG * alScale + delta) | 0));
        alData[k + 2] = Math.max(0, Math.min(255, (baseB * alScale + delta) | 0));
      }
      const rVal = Math.max(
        0,
        Math.min(
          255,
          ((w
            ? (0.721 - 0.142 * track + 0.034 * (noise - 0.5)) / 0.75
            : 0.725 + 0.036 * veins) *
            255) |
            0,
        ),
      );
      const hVal = Math.max(
        0,
        Math.min(
          255,
          (129 +
            fleck * 2.05 +
            (q > 0.993 ? 24 : 0) -
            (noise < 0.023 ? 17 : 0) -
            (tileLine ? 34 : 0)) |
            0,
        ),
      );
      roughData[k] = roughData[k + 1] = roughData[k + 2] = rVal;
      reliefData[k] = reliefData[k + 1] = reliefData[k + 2] = hVal;
      alData[k + 3] = roughData[k + 3] = reliefData[k + 3] = 255;
    }
  }
  const gradientScale = n / (1024 * 222),
    inv127 = 1 / 127.5;
  for (let y = 0; y < n; y++) {
    const rowOff = y * n,
      nextRowOff = ((y + 1) & 511) * n;
    for (let x = 0; x < n; x++) {
      const k = (rowOff + x) * 4,
        kx = (rowOff + ((x + 1) & 511)) * 4,
        ky = (nextRowOff + x) * 4,
        hk = reliefData[k];
      const nx = (original ? original[k] * inv127 - 1 : 0) + (hk - reliefData[kx]) * gradientScale;
      const ny = (original ? original[k + 1] * inv127 - 1 : 0) + (hk - reliefData[ky]) * gradientScale;
      const nz = original ? Math.max(0.14, original[k + 2] * inv127 - 1) : 1;
      const inv = 1 / Math.hypot(nx, ny, nz);
      normData[k] = ((nx * inv + 1) * 127.5) | 0;
      normData[k + 1] = ((ny * inv + 1) * 127.5) | 0;
      normData[k + 2] = ((nz * inv + 1) * 127.5) | 0;
      normData[k + 3] = 255;
    }
  }
  const textures = [alData, roughData, reliefData, normData].map((buf) => {
    const tex = new T.DataTexture(buf, n, n, T.RGBAFormat);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.magFilter = T.LinearFilter;
    tex.minFilter = T.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.colorSpace = T.NoColorSpace;
    tex.anisotropy = 8;
    tex.flipY = sample?.flipY ?? false;
    tex.channel = sample?.channel ?? 0;
    if (sample) {
      tex.repeat.copy(sample.repeat);
      tex.offset.copy(sample.offset);
      tex.rotation = sample.rotation;
      tex.center.copy(sample.center);
      tex.updateMatrix();
    }
    tex.needsUpdate = true;
    return tex;
  });
  textures[0].colorSpace = T.SRGBColorSpace;
  return textures;
}
export function addRoads(T, asset, scene, { deferDetail = false } = {}) {
  if (scene.userData.huayuanRoads) return scene.userData.huayuanRoads;

  const oldToNew = new Map(),
    cache = new Map();

  function upgradeSurfaceMaterial(old, road, targetScene) {
    const key = (road ? 'road' : 'stone') + '-' + (old.map?.source?.uuid || 'plain') + '-' + (old.normalMap?.source?.uuid || 'plain');
    const maps = cache.get(key) || surfaceMaps(T, road ? 'asphalt' : 'granite', old.map, old.normalMap);
    cache.set(key, maps);
    const m = new T.MeshPhysicalMaterial();
    T.MeshStandardMaterial.prototype.copy.call(m, old);
    m.onBeforeCompile = old.onBeforeCompile;
    m.customProgramCacheKey = old.customProgramCacheKey;
    m.defines = { STANDARD: '', PHYSICAL: '' };
    m.clearcoat = road ? 0.57 : 0.48;
    m.clearcoatRoughness = road ? 0.21 : 0.18;
    m.name = old.name + ' · 雨后微表面';
    // Cloned samplers share the four generated image sources and GPU uploads.
    if (old.map?.matrixAutoUpdate) old.map.updateMatrix();
    const separateSampler = old.map && (maps[0].channel !== old.map.channel || !maps[0].matrix.equals(old.map.matrix));
    const sampledMaps = separateSampler ? maps.map((map) => {
      const sampler = map.clone();
      sampler.channel = old.map.channel;
      sampler.repeat.copy(old.map.repeat);
      sampler.offset.copy(old.map.offset);
      sampler.center.copy(old.map.center);
      sampler.rotation = old.map.rotation;
      sampler.updateMatrix();
      return sampler;
    }) : maps;
    m.map = sampledMaps[0];
    m.roughnessMap = sampledMaps[1];
    m.roughness = road ? 0.75 : 1;
    // Include the procedural microheight in the tangent-space normal used by WebGL.
    m.bumpMap = sampledMaps[2];
    m.bumpScale = road ? 0.012 : 0.007;
    m.normalMap = sampledMaps[3];
    m.normalScale.multiplyScalar(road ? 0.66 : 0.55);
    if (!old.map) m.color.setRGB(0.83, 0.87, 0.9);
    if (!old.userData.wetUpgraded) {
      bindWetSurface(T, targetScene, m, road, Boolean(old.userData.pavementForecourt));
    }
    m.userData.pavementReceiver = true;
    m.userData.pavementRoad = road;
    m.userData.pavementSurface = true;
    m.userData.wetUpgraded = true;
    m.needsUpdate = true;
    return m;
  }

  function prepareSurfaces() {
    const root = asset.scene || asset,
      v = new T.Vector3();
    let rainReady = false;
    root.traverse((ob) => {
      if (!ob.isMesh || !ob.geometry?.attributes?.position) return;
      const multi = Array.isArray(ob.material),
        current = multi ? ob.material : [ob.material];
      let changed = false;
      const replaced = current.map((old) => {
        if (!old) return old;
        const road = ['road', 'artery', 'bridge'].includes(old.name);
        const owner = (ob.name || '') + ' ' + (ob.parent?.name || '');
        const stone =
          /广场.*花岗|北广场.*花岗|细粒花岗石|人行广场石材|广场嵌带/.test(old.name) &&
          /广场|铺装|铺地|步道|排水|通廊|缘石坡道/.test(owner) && !/屋面/.test(owner);
        if (!road && !stone) return old;
        if (stone) {
          const bb = new T.Box3().setFromObject(ob);
          if (bb.min.y > 1.5 || (bb.max.y > 4.0 && !/细粒花岗石/.test(old.name))) return old;
        }
        const requested = old.map?.channel ?? 0,
          uvName = requested === 0 ? 'uv' : 'uv' + requested;
        if (!ob.geometry.getAttribute(uvName)) {
          ob.geometry = ob.geometry.clone();
          const pos = ob.geometry.attributes.position,
            uv = new Float32Array(pos.count * 2),
            tile = road ? 4.04 : 2.0;
          for (let i = 0; i < pos.count; i++) {
            v.fromBufferAttribute(pos, i).applyMatrix4(ob.matrixWorld);
            uv[i * 2] = v.x / tile;
            uv[i * 2 + 1] = -v.z / tile;
          }
          ob.geometry.setAttribute(uvName, new T.BufferAttribute(uv, 2));
        }
        old.userData.pavementReceiver = true;
        old.userData.pavementRoad = road;
        old.userData.pavementSurface = true;
        if (deferDetail) return old;
        if (oldToNew.has(old)) {
          changed = true;
          return oldToNew.get(old);
        }
        if (!rainReady) {
          ensureRainTexture(T, scene);
          rainReady = true;
        }
        const m = upgradeSurfaceMaterial(old, road, scene);
        oldToNew.set(old, m);
        changed = true;
        return m;
      });
      if (changed) ob.material = multi ? replaced : replaced[0];
    });
  }

  prepareSurfaces();

  let latestNight = 1;
  let pools = null;
  let furnitureBuilt = false;

  function setRoadLights(night) {
    latestNight = night;
    if (pools) {
      pools.opacity = 0.4 * night;
      pools.visible = night > 0;
    }
  }

  setRoadLights.upgradeSurfaces = (targetScene, onNewMaterial, maxKeys = Infinity) => {
    const activeKeys = new Set();
    let remaining = false;
    let rainReady = false;
    targetScene.traverse((ob) => {
      if (!ob.isMesh || !ob.material) return;
      const multi = Array.isArray(ob.material),
        current = multi ? ob.material : [ob.material];
      let changed = false;
      const replaced = current.map((old) => {
        if (!old?.userData?.pavementReceiver || old.userData.wetUpgraded) return old;
        if (oldToNew.has(old)) {
          changed = true;
          return oldToNew.get(old);
        }
        const road = Boolean(old.userData.pavementRoad);
        const key = old.userData.pavementSurface
          ? (road ? 'road' : 'stone') + '-' + (old.map?.source?.uuid || 'plain') + '-' + (old.normalMap?.source?.uuid || 'plain')
          : 'forecourt-' + old.uuid;
        if (!activeKeys.has(key)) {
          if (activeKeys.size >= maxKeys) {
            remaining = true;
            return old;
          }
          activeKeys.add(key);
        }
        if (!rainReady) {
          ensureRainTexture(T, targetScene);
          rainReady = true;
        }
        let nextMat;
        if (old.userData.pavementSurface) {
          nextMat = upgradeSurfaceMaterial(old, road, targetScene);
        } else {
          bindWetSurface(T, targetScene, old, road, Boolean(old.userData.pavementForecourt));
          old.userData.wetUpgraded = true;
          old.needsUpdate = true;
          nextMat = old;
        }
        onNewMaterial?.(nextMat);
        oldToNew.set(old, nextMat);
        changed = true;
        return nextMat;
      });
      if (changed) ob.material = multi ? replaced : replaced[0];
    });
    return !remaining;
  };

  setRoadLights.buildFurniture = (onAdded) => {
    if (furnitureBuilt) return;
    furnitureBuilt = true;
    const group = new T.Group();
    group.name = '花园路 · 交通设施及地铁入口示意';
    group.userData.detailTier = 'micro';
    scene.add(group);
  const mk = (color, roughness = 0.65, metalness = 0.12, extra = {}) =>
    new T.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const paint = [mk(0xe4e6d9, 0.89, 0.02), mk(0xdfad47, 0.76, 0.04)],
    iron = mk(0x4e565b, 0.48, 0.52),
    steel = mk(0x9ea9a9, 0.31, 0.72),
    stone = mk(0x998f7f, 0.82, 0.04),
    dark = mk(0x222a30, 0.5, 0.34);
  const warm = mk(0xffd9a2, 0.35, 0.09, {
      emissive: 0xffd3aa,
      emissiveIntensity: 2.0,
    }),
    chrome = mk(0x6d8284, 0.32, 0.66);
  const clear = mk(0x9dbbb9, 0.17, 0.3, {
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      side: T.DoubleSide,
    }),
    metroRoof = mk(0x76a1aa, 0.28, 0.43, {
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      side: T.DoubleSide,
    });
  const lens = [0xd33838, 0xd59c35, 0x53c57c].map((c) =>
      mk(c, 0.23, 0.12, { emissive: c, emissiveIntensity: 0.76 }),
    ),
    off = mk(0x262c2c, 0.37, 0.14);
  const cube = new T.BoxGeometry(1, 1, 1),
    pole = new T.CylinderGeometry(0.5, 0.55, 1, 10),
    tube = new T.CylinderGeometry(0.5, 0.5, 1, 7),
    lampcap = new T.SphereGeometry(0.5, 10, 7),
    flat = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const store = new Map(),
    M = new T.Matrix4(),
    qq = new T.Quaternion(),
    Y = new T.Vector3(0, 1, 0);
  const cacheGeom = (geom, m, mat) => {
    const key = geom.uuid + '/' + m.uuid;
    if (!store.has(key)) store.set(key, [geom, m, []]);
    store.get(key)[2].push(mat.clone());
  };
  function place(geom, m, x, y, z, w, h, l, a = 0) {
    qq.setFromAxisAngle(Y, a);
    M.compose(new T.Vector3(x, y, z), qq, new T.Vector3(w, h, l));
    cacheGeom(geom, m, M);
  }
  function beam(m, p, q, w, geo = tube) {
    const a = new T.Vector3(...p),
      b = new T.Vector3(...q),
      d = b.clone().sub(a),
      len = d.length();
    if (len < 0.01) return;
    qq.setFromUnitVectors(Y, d.multiplyScalar(1 / len));
    M.compose(a.add(b).multiplyScalar(0.5), qq, new T.Vector3(w, len, w));
    cacheGeom(geo, m, M);
  }
  const pos = (x, z, a, l, d, h) => [
    x + Math.cos(a) * l + Math.sin(a) * d,
    h,
    z - Math.sin(a) * l + Math.cos(a) * d,
  ];
  for (const [x, z, a, L, k] of roadLayout.paint)
    place(cube, paint[k], x, 0.802, z, k ? 0.135 : 0.123, 0.013, L, a);
  function arrowMap(kind) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#e5e3d4';
    const shape = (points) => {
      g.beginPath();
      points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.fill();
    };
    shape([
      [56, 246],
      [71, 246],
      [71, 53],
      [88, 62],
      [64, 9],
      [39, 62],
      [56, 53],
    ]);
    if (kind) {
      g.save();
      if (kind === 2) {
        g.translate(128, 0);
        g.scale(-1, 1);
      }
      shape([
        [62, 172],
        [61, 142],
        [33, 112],
        [43, 108],
        [6, 87],
        [11, 130],
        [19, 120],
      ]);
      g.restore();
    }
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 8;
    return new T.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
  }
  const arrows = [0, 1, 2].map(arrowMap);
  for (const [x, z, a, k] of roadLayout.arrows)
    place(flat, arrows[k], x, 0.815, z, 2.04, 1, 5.5, a + Math.PI);
  // Cast kerb with bevelled upper arrises, open at junctions and metro/vehicle access.
  const kerbShape = new T.Shape();
  kerbShape.moveTo(-0.13, 0);
  kerbShape.lineTo(0.13, 0);
  kerbShape.lineTo(0.13, 0.13);
  kerbShape.lineTo(0.085, 0.185);
  kerbShape.lineTo(-0.085, 0.185);
  kerbShape.lineTo(-0.13, 0.13);
  kerbShape.closePath();
  const kerb = new T.ExtrudeGeometry(kerbShape, {
    depth: 1,
    bevelEnabled: false,
  }).translate(0, 0, -0.5);
  let nativeKerbs = false;
  (asset.scene || asset).traverse(node => { if (node.userData.nativeStreetKerbs) nativeKerbs = true; });
  if (!nativeKerbs) {
    for (const [x, z, a, l] of roadLayout.curb)
      place(kerb, stone, x, 0.48, z, 1, 1, l, a);
  }
  const medianPaver = mk(0x79796e, 0.91, 0.04);
  for (const [x, z, a, l, width] of roadLayout.rail) {
    place(cube, medianPaver, x, 0.308, z, width, 0.748, l + 0.008, a);
    for (const h of [1.15, 1.49])
      beam(
        steel,
        pos(x, z, a, 0, -l / 2, h),
        pos(x, z, a, 0, l / 2, h),
        h > 1.4 ? 0.087 : 0.059,
      );
    const p = pos(x, z, a, 0, -l * 0.47, 0);
    place(pole, iron, p[0], 1.04, p[2], 0.104, 1.02, 0.104);
    place(cube, stone, p[0], 0.51, p[2], 0.27, 0.45, 0.24, a);
    for (let i = 0; i < 4; i++) {
      const b = pos(x, z, a, 0, -l * 0.36 + i * l * 0.23, 1.11);
      place(tube, chrome, b[0], 1.08, b[2], 0.037, 0.68, 0.037);
    }
  }
  const glow = document.createElement('canvas');
  glow.width = glow.height = 128;
  const gc = glow.getContext('2d');
  const grad = gc.createRadialGradient(64, 64, 2, 64, 64, 63);
  grad.addColorStop(0, 'rgba(255,188,117,.19)');
  grad.addColorStop(0.49, 'rgba(250,170,94,.10)');
  grad.addColorStop(1, 'rgba(250,170,94,0)');
  gc.fillStyle = grad;
  gc.fillRect(0, 0, 128, 128);
  pools = new T.MeshBasicMaterial({
    map: new T.CanvasTexture(glow),
    transparent: true,
    fog: false,
    blending: T.AdditiveBlending,
    depthWrite: false,
    color: 0xffdfac,
    opacity: 0.4,
  });
  for (const [x, z, a] of roadLayout.lamps) {
    place(pole, chrome, x, 5.46, z, 0.245, 10.08, 0.245);
    place(pole, iron, x, 0.55, z, 0.39, 1.48, 0.39);
    for (const s of [-1, 1]) {
      const q = pos(x, z, a, s * 3.0, 0, 11.49),
        r = pos(x, z, a, s * 6.62, 0.07, 11.53);
      beam(chrome, [x, 9.44, z], q, 0.175);
      beam(chrome, q, r, 0.137);
      place(lampcap, iron, r[0], 11.49, r[2], 1.3, 0.24, 0.47, a);
      place(cube, warm, r[0], 11.38, r[2], 1.01, 0.045, 0.29, a);
      const hit = pos(x, z, a, s * 7.2, 0, 0.807);
      place(flat, pools, hit[0], 0.806, hit[2], 9.2, 1, 12.2, a);
    }
  }
  for (const [x, z, a, side, reach] of roadLayout.signals) {
    place(pole, chrome, x, 3.9, z, 0.3, 7.04, 0.3);
    place(pole, iron, x, 0.72, z, 0.42, 1.57, 0.42);
    const cap = pos(x, z, a, reach * 1.48 * side, 0, 7.43);
    beam(steel, [x, 7.43, z], cap, 0.18);
    beam(steel, [x, 6.47, z], pos(x, z, a, reach * 0.55 * side, 0, 7.43), 0.12);
    for (const [j, u] of [reach * 0.61, reach * 1.31].entries()) {
      const p = pos(x, z, a, u * side, 0, 6.86);
      place(cube, dark, p[0], p[1], p[2], 1.42, 0.52, 0.22, a);
      for (let k = 0; k < 3; k++) {
        const q = pos(p[0], p[2], a, (k - 1) * 0.41, -0.129, 6.87);
        place(
          lampcap,
          k === (a > 2 ? 0 : 2) ? lens[k] : off,
          q[0],
          q[1],
          q[2],
          0.295,
          0.295,
          0.1,
          a,
        );
      }
    }
  }
  const signWidth = 512, signRowHeight = 64;
  const signAtlas = document.createElement('canvas');
  signAtlas.width = signWidth;
  signAtlas.height = signRowHeight * roadLayout.subway.length;
  const signContext = signAtlas.getContext('2d');
  signContext.font = 'bold 35px "Microsoft YaHei",sans-serif';
  signContext.textAlign = 'center';
  signContext.textBaseline = 'middle';
  for (const [row, [, , , name, ref]] of roadLayout.subway.entries()) {
    const y = row * signRowHeight;
    const g = signContext;
    g.fillStyle = '#264059';
    g.fillRect(0, y, signWidth, signRowHeight);
    g.fillStyle = '#d44846';
    g.fillRect(0, y, 12, signRowHeight);
    g.fillStyle = '#e6f1f0';
    g.fillText(name + '  ' + ref + '口', 261, y + 32.5, 481);
  }
  const signTexture = new T.CanvasTexture(signAtlas);
  signTexture.colorSpace = T.SRGBColorSpace;
  const signMaterial = mk(0xffffff, 0.51, 0.1, {
    map: signTexture,
    emissive: 0x5b6768,
    emissiveMap: signTexture,
    emissiveIntensity: 0.51,
  });
  for (const [row, [x, z, a]] of roadLayout.subway.entries()) {
    const H = 3.62,
      W = 3.29,
      L = 7.84,
      f = (l, d, h) => pos(x, z, a, l, d, h);
    place(cube, stone, x, 0.63, z, W + 0.12, 0.48, L + 0.18, a);
    place(cube, dark, x, 0.878, z, W - 0.38, 0.03, L - 0.35, a);
    for (let k = 0; k < 12; k++) {
      const p = f(0, -3.36 + 0.455 * k, 1.13 - 0.02 * k);
      place(cube, iron, p[0], p[1], p[2], W - 0.6, 0.095, 0.475, a);
      const q = f(0, -3.53 + 0.455 * k, 1.188 - 0.02 * k);
      place(cube, steel, q[0], q[1], q[2], W - 0.62, 0.019, 0.038, a);
    }
    for (const side of [-1, 1]) {
      for (const t of [-3.6, -1.22, 1.2, 3.6])
        beam(steel, f(side * 1.48, t, 0.9), f(side * 1.48, t, H + 0.09), 0.112);
      const q = f(side * 1.49, 0, 1.74);
      place(cube, clear, q[0], q[1], q[2], 0.055, 1.63, L - 0.39, a);
      beam(steel, f(side * 1.5, -3.74, 2.57), f(side * 1.5, 3.74, 2.57), 0.086);
      const mid = f(side * 0.8, 0, H + 0.11);
      place(cube, metroRoof, mid[0], mid[1], mid[2], W * 0.5, 0.119, L, a);
      beam(
        steel,
        f(side * 1.65, -3.92, H + 0.14),
        f(side * 1.65, 3.92, H + 0.14),
        0.12,
      );
    }
    for (const d of [-3.86, -1.92, 0, 1.92, 3.86])
      beam(chrome, f(-1.64, d, H + 0.18), f(1.64, d, H + 0.18), 0.102);
    const q = f(0, -3.87, H - 0.22);
    place(cube, iron, q[0], q[1], q[2], W, 0.46, 0.13, a);
    const panel = new T.PlaneGeometry(3.07, 0.44);
    const uv = panel.attributes.uv;
    const vMin = 1 - ((row + 1) * signRowHeight - 0.5) / signAtlas.height;
    const vMax = 1 - (row * signRowHeight + 0.5) / signAtlas.height;
    for (let i = 0; i < uv.count; i++) {
      uv.setY(i, uv.getY(i) * (vMax - vMin) + vMin);
    }
    for (const end of [-1, 1]) {
      const sign = new T.Mesh(panel, signMaterial);
      sign.userData.detailTier = 'micro';
      const c = f(0, end * 3.96, H - 0.22);
      sign.position.set(...c);
      sign.rotation.y = a + (end < 0 ? Math.PI : 0);
      group.add(sign);
      const b = f(0, 3.87 * end, H - 0.22);
      place(cube, iron, b[0], b[1], b[2], W, 0.46, 0.13, a);
    }
  }

  for (const [geo, m, ms] of store.values()) {
    const mesh = new T.InstancedMesh(geo, m, ms.length);
    for (let i = 0; i < ms.length; i++) mesh.setMatrixAt(i, ms[i]);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.userData.detailTier = 'micro';
    mesh.castShadow = geo === pole && m === chrome;
    mesh.receiveShadow = !m.transparent;
    group.add(mesh);
  }
  group.userData.provenance =
    '道路与地铁口参考 OSM 现有几何。车道箭头、灯控、护栏与罩棚形制为可视化推定。';
    setRoadLights(latestNight);
    onAdded?.(group);
    return group;
  };

  if (!deferDetail) {
    setRoadLights.buildFurniture();
  }
  scene.userData.huayuanRoads = setRoadLights;
  return setRoadLights;
}
