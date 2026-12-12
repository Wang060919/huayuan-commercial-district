import * as THREE from 'three';
import { EDGE_MAP, NETWORK_NODES, groundYAt } from './network.js';
import { STORE_MAP } from './scenarios.js';

export const STOREFRONT_POSES = [
  { storeId: 'S01', facade: [179.93, -732.70], yaw: 2.899, arrival: [181.92, -740.74], style: 'native-fascia', width: 5.4, signH: 0.68, signY: 4.905, title: '北核川渝正餐', subtitle: '模拟 · 正弘 1F 北侧沿街 · 营业中', accent: '#f59e0b' },
  { storeId: 'S02', facade: [170.71, -734.98], yaw: 2.899, arrival: [172.0, -740.3], style: 'native-fascia', width: 5.4, signH: 0.68, signY: 4.905, title: '正弘首层轻食', subtitle: '模拟 · 正弘 1F 西侧橱窗 · 营业中', accent: '#38bdf8' },
  { storeId: 'S03', facade: [191.2, -738.8], yaw: 2.899, arrival: [192.4, -743.5], style: 'b1-totem', width: 0.95, signH: 0.96, title: '正弘 B1 暖食 · B1 直达 ↓', subtitle: '模拟 · 地下 B1 扶梯直达', accent: '#34d399' },
  { storeId: 'S04', facade: [205.34, -461.6], yaw: Math.PI / 2, arrival: [211.5, -461.6], style: 'streetfront', width: 5.4, title: '科源路手打面', subtitle: '模拟 · 科源路口南湾 · 营业中', accent: '#f97316' },
  { storeId: 'S05', facade: [220.88, -355.0], yaw: Math.PI / 2, arrival: [225.5, -355.0], style: 'streetfront', width: 5.9, title: '万达坊特色餐吧', subtitle: '模拟 · 农科北沿街 · 营业中', accent: '#eab308' },
  { storeId: 'S06', facade: [206.27, -237.85], yaw: 1.5708, arrival: [213.0, -237.85], style: 'streetfront', width: 5.8, title: '农科西风味馆', subtitle: '模拟 · 农科西沿街 · 营业中', accent: '#fb7185' },
  { storeId: 'S07', facade: [306.0, -245.45], yaw: -3.1378, arrival: [306.0, -251.5], style: 'streetfront', width: 5.9, title: '农科东口简餐', subtitle: '模拟 · 农科路南侧 · 营业中', accent: '#22d3ee' },
  { storeId: 'S08', facade: [326.0, -245.52], yaw: -3.1378, arrival: [326.0, -251.5], style: 'streetfront', width: 5.9, title: '农科夜宵酒馆', subtitle: '模拟 · 农科东段 · 营业中', accent: '#a855f7' },
  { storeId: 'S09', facade: [273.94, 178.57], yaw: -0.0711, arrival: [273.95, 184.0], style: 'streetfront', width: 5.2, title: '关虎屯轻食茶饮', subtitle: '模拟 · 关虎屯南向临街 · 营业中', accent: '#10b981' },
  { storeId: 'S10', facade: [284.84, 300.0], yaw: -1.5748, arrival: [278.5, 300.0], style: 'streetfront', width: 5.9, title: '丹尼斯沿街餐厅', subtitle: '模拟 · 丹尼斯西门 · 营业中', accent: '#f59e0b' },
  { storeId: 'S11', facade: [214.85, 596.705], yaw: 0, arrival: [214.85, 603.5], style: 'native-fascia', width: 6.6, signH: 0.70, signY: 5.18, title: '国贸粤川正餐', subtitle: '模拟 · 国贸 1F 东翼 · 营业中', accent: '#38bdf8' },
  { storeId: 'S12', facade: [188.8, 596.4], yaw: 0, arrival: [188.8, 603.0], style: 'b1-totem', width: 0.95, signH: 0.96, title: '国贸 B1 简餐 · B1 直达 ↓', subtitle: '模拟 · 国贸 B1 扶梯直达', accent: '#34d399' },
];

export const STOREFRONT_POSE_MAP = Object.fromEntries(STOREFRONT_POSES.map((pose) => [pose.storeId, pose]));

let activeSampleGroundY = null;
const sampledPoseCache = new Map();

const SOUTH_BAY_STRIP_BOX = {
  minX: 203.0,
  maxX: 208.0,
  minY: 3.2,
  maxY: 4.3,
  minZ: -474.9,
  maxZ: -464.8,
};

const S04_BAY1_BOX = {
  minX: 203.5,
  maxX: 205.0,
  minY: 0.2,
  maxY: 3.7,
  minZ: -470.3,
  maxZ: -465.0,
};

const S04_BAY2_BOX = {
  minX: 204.5,
  maxX: 205.8,
  minY: 0.2,
  maxY: 3.7,
  minZ: -475.5,
  maxZ: -470.2,
};

const S01_POSTER_BOX = {
  minX: 177.0,
  maxX: 183.2,
  minY: 0.8,
  maxY: 6.2,
  minZ: -730.0,
  maxZ: -727.8,
};

const ZHENGHONG_MANNEQUIN_BOX = {
  minX: 165.0,
  maxX: 184.5,
  minY: 0.8,
  maxY: 3.3,
  minZ: -737.0,
  maxZ: -727.5,
};

const ATLAS_COLS = 5;
const ATLAS_ROWS = 2;
const ATLAS_PAD_U = 0.004;
const ATLAS_PAD_V = 0.004;

const INTERIOR_TILES = {
  S04: [0, 0],
  S04_BAY1: [0, 0],
  S04_BAY2: [1, 0],
  S05: [2, 0],
  S06: [3, 0],
  S01: [4, 0],
  S07: [0, 1],
  S08: [1, 1],
  S09: [2, 1],
  S10: [3, 1],
  S02: [4, 1],
};

function tileUvBounds(tile) {
  const [col, row] = tile;
  return {
    u0: col / ATLAS_COLS + ATLAS_PAD_U,
    u1: (col + 1) / ATLAS_COLS - ATLAS_PAD_U,
    v0: row / ATLAS_ROWS + ATLAS_PAD_V,
    v1: (row + 1) / ATLAS_ROWS - ATLAS_PAD_V,
  };
}

let sharedAtlasState = null;
let storefrontTexLoadPromise = null;

export async function ensureStorefrontTextureLoaded() {
  if (!sharedAtlasState || sharedAtlasState.loaded) return;
  if (storefrontTexLoadPromise) return storefrontTexLoadPromise;
  storefrontTexLoadPromise = (async () => {
    if (typeof document === 'undefined') {
      sharedAtlasState.loaded = true;
      return;
    }
    if (document.readyState === 'loading') {
      await (globalThis.window?.__twinPreload?.domReady ?? new Promise((resolve) => {
        document.addEventListener('DOMContentLoaded', resolve, { once: true });
      }));
    }
    if (!sharedAtlasState || sharedAtlasState.loaded) return;
    sharedAtlasState.loaded = true;
    const el = document.getElementById('storefrontTex');
    const b64 = el?.textContent?.trim();
    if (el) {
      el.textContent = '';
      el.remove();
    }
    if (!b64) return;
    const u8 = typeof Uint8Array.fromBase64 === 'function'
      ? Uint8Array.fromBase64(b64)
      : Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([u8], { type: 'image/webp' }));
    const { THREE: T, tex, readyCallbacks } = sharedAtlasState;
    await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        tex.image = img;
        tex.colorSpace = T.SRGBColorSpace;
        tex.flipY = false;
        tex.anisotropy = 4;
        tex.minFilter = T.LinearMipmapLinearFilter;
        tex.magFilter = T.LinearFilter;
        tex.generateMipmaps = true;
        tex.needsUpdate = true;
        URL.revokeObjectURL(url);
        for (const cb of readyCallbacks) cb();
        resolve();
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve();
      };
      img.src = url;
    });
  })();
  return storefrontTexLoadPromise;
}

function getSharedInteriorMaterial(THREE, onTextureReady = null, { deferTexture = false } = {}) {
  if (!sharedAtlasState) {
    let tex;
    const readyCallbacks = new Set();
    if (typeof document === 'undefined') {
      tex = new THREE.DataTexture(new Uint8Array([42, 34, 28, 255]), 1, 1);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.flipY = false;
      tex.needsUpdate = true;
    } else {
      const placeholderCanvas = document.createElement('canvas');
      placeholderCanvas.width = 1;
      placeholderCanvas.height = 1;
      const pctx = placeholderCanvas.getContext('2d');
      if (pctx) {
        pctx.fillStyle = '#30241a';
        pctx.fillRect(0, 0, 1, 1);
      }
      tex = new THREE.Texture(placeholderCanvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.flipY = false;
      tex.anisotropy = 4;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = true;
      tex.needsUpdate = true;
    }
    const material = new THREE.MeshStandardMaterial({
      name: 'ops-storefront-interior-atlas',
      map: tex,
      emissiveMap: tex,
      color: 0xffffff,
      emissive: 0xffe4c2,
      emissiveIntensity: 0.68,
      roughness: 0.28,
      metalness: 0.12,
    });
    material.userData.sharedAtlas = true;
    sharedAtlasState = { THREE, material, tex, readyCallbacks, loaded: typeof document === 'undefined' };
  }
  if (typeof onTextureReady === 'function') {
    sharedAtlasState.readyCallbacks.add(onTextureReady);
  }
  if (!deferTexture) {
    void ensureStorefrontTextureLoaded();
  }
  return sharedAtlasState.material;
}

function buildTrimmedMeshGeometry(src, keepRuns, allKept) {
  const pos = src.getAttribute('position');
  const index = src.getIndex();
  const geometry = src.clone();
  if (index) {
    const TypedArray = pos.count > 65535 ? Uint32Array : Uint16Array;
    geometry.setIndex(new THREE.BufferAttribute(new TypedArray(allKept), 1));
  } else {
    for (const [attrName, attr] of Object.entries(geometry.attributes)) {
      const itemSize = attr.itemSize;
      const isInterleaved = Boolean(attr.isInterleavedBufferAttribute);
      const TypedArray = isInterleaved ? Float32Array : attr.array.constructor;
      const nextArray = new TypedArray(allKept.length * itemSize);
      for (let outIdx = 0; outIdx < allKept.length; outIdx++) {
        const srcIdx = allKept[outIdx];
        const dstBase = outIdx * itemSize;
        if (isInterleaved) {
          if (itemSize >= 1) nextArray[dstBase] = attr.getX(srcIdx);
          if (itemSize >= 2) nextArray[dstBase + 1] = attr.getY(srcIdx);
          if (itemSize >= 3) nextArray[dstBase + 2] = attr.getZ(srcIdx);
          if (itemSize >= 4) nextArray[dstBase + 3] = attr.getW(srcIdx);
        } else {
          const srcBase = srcIdx * itemSize;
          for (let k = 0; k < itemSize; k++) nextArray[dstBase + k] = attr.array[srcBase + k];
        }
      }
      geometry.setAttribute(attrName, new THREE.BufferAttribute(nextArray, itemSize, isInterleaved ? false : attr.normalized));
    }
  }
  if (src.groups?.length) {
    geometry.clearGroups();
    for (const run of keepRuns) {
      if (run.count > 0) geometry.addGroup(run.start, run.count, run.materialIndex);
    }
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function splitTrianglesInWorldBox(mesh, box) {
  const src = mesh.geometry;
  const pos = src?.getAttribute?.('position');
  if (!pos) return { stripped: 0, extractedVertIndices: [] };

  const m = mesh.matrixWorld.elements;
  const m0 = m[0], m1 = m[1], m2 = m[2];
  const m4 = m[4], m5 = m[5], m6 = m[6];
  const m8 = m[8], m9 = m[9], m10 = m[10];
  const m12 = m[12], m13 = m[13], m14 = m[14];

  const inBox = (i0, i1, i2) => {
    const x0 = pos.getX(i0), y0 = pos.getY(i0), z0 = pos.getZ(i0);
    const x1 = pos.getX(i1), y1 = pos.getY(i1), z1 = pos.getZ(i1);
    const x2 = pos.getX(i2), y2 = pos.getY(i2), z2 = pos.getZ(i2);
    const wx0 = m0 * x0 + m4 * y0 + m8 * z0 + m12;
    const wy0 = m1 * x0 + m5 * y0 + m9 * z0 + m13;
    const wz0 = m2 * x0 + m6 * y0 + m10 * z0 + m14;
    const wx1 = m0 * x1 + m4 * y1 + m8 * z1 + m12;
    const wy1 = m1 * x1 + m5 * y1 + m9 * z1 + m13;
    const wz1 = m2 * x1 + m6 * y1 + m10 * z1 + m14;
    const wx2 = m0 * x2 + m4 * y2 + m8 * z2 + m12;
    const wy2 = m1 * x2 + m5 * y2 + m9 * z2 + m13;
    const wz2 = m2 * x2 + m6 * y2 + m10 * z2 + m14;
    const cx = (wx0 + wx1 + wx2) / 3;
    const cy = (wy0 + wy1 + wy2) / 3;
    const cz = (wz0 + wz1 + wz2) / 3;
    return (
      cx >= box.minX && cx <= box.maxX &&
      cy >= box.minY && cy <= box.maxY &&
      cz >= box.minZ && cz <= box.maxZ
    );
  };

  const index = src.getIndex();
  const triVertexCount = index ? index.count : pos.count;
  const groups = src.groups?.length ? src.groups : [{ start: 0, count: triVertexCount, materialIndex: 0 }];
  const keepRuns = [];
  const extractedVertIndices = [];
  let stripped = 0;

  for (const group of groups) {
    const end = Math.min(triVertexCount, group.start + group.count);
    const newStart = keepRuns.reduce((sum, run) => sum + run.indices.length, 0);
    const kept = [];
    for (let t = group.start; t + 2 < end; t += 3) {
      const i0 = index ? index.getX(t) : t;
      const i1 = index ? index.getX(t + 1) : t + 1;
      const i2 = index ? index.getX(t + 2) : t + 2;
      if (inBox(i0, i1, i2)) {
        stripped++;
        extractedVertIndices.push(i0, i1, i2);
      } else {
        kept.push(i0, i1, i2);
      }
    }
    keepRuns.push({ start: newStart, count: kept.length, materialIndex: group.materialIndex, indices: kept });
  }

  if (!stripped) return { stripped: 0, extractedVertIndices: [] };

  const allKept = keepRuns.flatMap((run) => run.indices);
  if (allKept.length === 0) {
    mesh.visible = false;
  } else {
    mesh.geometry = buildTrimmedMeshGeometry(src, keepRuns, allKept);
  }
  return { stripped, extractedVertIndices };
}

function stripTrianglesInWorldBox(mesh, box) {
  return splitTrianglesInWorldBox(mesh, box).stripped;
}

function extractTrianglesInWorldBox(mesh, box, tile, srcUvRange) {
  const src = mesh.geometry;
  const srcPos = src?.getAttribute?.('position');
  const srcNorm = src?.getAttribute?.('normal');
  const srcUv = src?.getAttribute?.('uv');
  if (!srcPos) return null;

  const { stripped, extractedVertIndices } = splitTrianglesInWorldBox(mesh, box);
  if (!stripped) return null;

  const vertCount = extractedVertIndices.length;
  const positions = new Float32Array(vertCount * 3);
  const normals = srcNorm ? new Float32Array(vertCount * 3) : null;
  const uvs = new Float32Array(vertCount * 2);

  const [su0, su1, sv0, sv1] = srcUvRange;
  const { u0, u1, v0, v1 } = tileUvBounds(tile);
  const clamp01 = (v) => Math.max(0, Math.min(1, v));

  for (let i = 0; i < vertCount; i++) {
    const vi = extractedVertIndices[i];
    positions[i * 3] = srcPos.getX(vi);
    positions[i * 3 + 1] = srcPos.getY(vi);
    positions[i * 3 + 2] = srcPos.getZ(vi);
    if (normals) {
      normals[i * 3] = srcNorm.getX(vi);
      normals[i * 3 + 1] = srcNorm.getY(vi);
      normals[i * 3 + 2] = srcNorm.getZ(vi);
    }
    const rawU = srcUv ? srcUv.getX(vi) : 0;
    const rawV = srcUv ? srcUv.getY(vi) : 0;
    const tu = su1 !== su0 ? clamp01((rawU - su0) / (su1 - su0)) : 0.5;
    const tv = sv1 !== sv0 ? clamp01((rawV - sv0) / (sv1 - sv0)) : 0.5;
    uvs[i * 2] = u0 + tu * (u1 - u0);
    uvs[i * 2 + 1] = v0 + tv * (v1 - v0);
  }

  const extractedGeo = new THREE.BufferGeometry();
  extractedGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  if (normals) {
    extractedGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  } else {
    extractedGeo.computeVertexNormals();
  }
  extractedGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  extractedGeo.computeBoundingBox();
  extractedGeo.computeBoundingSphere();
  return { stripped, geometry: extractedGeo };
}

function makeInteriorTilePlaneGeometry(width, height, tile) {
  const geo = new THREE.PlaneGeometry(width, height);
  const uv = geo.getAttribute('uv');
  const { u0, u1, v0, v1 } = tileUvBounds(tile);
  for (let i = 0; i < uv.count; i++) {
    const origU = uv.getX(i);
    const origV = uv.getY(i);
    // PlaneGeometry has v=1 at top and v=0 at bottom; atlas uses flipY=false (v0=top, v1=bottom).
    uv.setXY(i, u0 + origU * (u1 - u0), v1 - origV * (v1 - v0));
  }
  uv.needsUpdate = true;
  return geo;
}

export function prepareStorefrontGlb(assetScene, { deferTexture = false, onTextureReady } = {}) {
  const root = assetScene?.scene || assetScene;
  if (!root?.traverse) {
    return { hiddenNodes: 0, strippedTriangles: 0, replacedInteriorTriangles: 0, strippedMannequinTriangles: 0 };
  }

  let hiddenNodes = 0;
  let strippedTriangles = 0;
  let replacedInteriorTriangles = 0;
  let strippedMannequinTriangles = 0;
  const pendingAdditions = [];
  let interiorMat = null;
  const ensureInteriorMat = () => (interiorMat ??= getSharedInteriorMaterial(THREE, onTextureReady, { deferTexture }));

  const queueExtractedMesh = (srcObj, res, name) => {
    if (!res) return;
    replacedInteriorTriangles += res.stripped;
    const replacement = micro(new THREE.Mesh(res.geometry, ensureInteriorMat()));
    replacement.name = name;
    replacement.position.copy(srcObj.position);
    replacement.quaternion.copy(srcObj.quaternion);
    replacement.scale.copy(srcObj.scale);
    pendingAdditions.push({ parent: srcObj.parent || root, mesh: replacement });
  };

  root.traverse((object) => {
    const name = object.name || '';
    const parentName = object.parent?.name || '';
    const matName = object.material?.name || '';
    if (name.includes('甜品') && name.includes('独立店招')) {
      object.visible = false;
      object.traverse((child) => { child.visible = false; });
      hiddenNodes++;
      return;
    }
    if (!object.isMesh) return;
    const label = `${name} ${parentName} ${matName}`;
    if (label.includes('北段') && label.includes('分类店招')) {
      strippedTriangles += stripTrianglesInWorldBox(object, SOUTH_BAY_STRIP_BOX);
    }
    if (label.includes('北段') && label.includes('橱窗内部陈列图集')) {
      queueExtractedMesh(
        object,
        extractTrianglesInWorldBox(object, S04_BAY1_BOX, INTERIOR_TILES.S04_BAY1, [0.502, 0.748, 0.004, 0.996]),
        'ops-storefront-interior-S04-bay1'
      );
      queueExtractedMesh(
        object,
        extractTrianglesInWorldBox(object, S04_BAY2_BOX, INTERIOR_TILES.S04_BAY2, [0.502, 0.748, 0.004, 0.996]),
        'ops-storefront-interior-S04-bay2'
      );
    }
    if (label.includes('北侧陈列橱窗') && label.includes('橱窗画稿0')) {
      queueExtractedMesh(
        object,
        extractTrianglesInWorldBox(object, S01_POSTER_BOX, INTERIOR_TILES.S01, [0, 1, 0, 1]),
        'ops-storefront-interior-S01'
      );
    }
    if (label.includes('北侧陈列橱窗') && /陈列人台|暖白布料|深蓝细纹布料|赤陶色布料/.test(label)) {
      strippedMannequinTriangles += stripTrianglesInWorldBox(object, ZHENGHONG_MANNEQUIN_BOX);
    }
  });

  // Add S02 recessed showcase backdrop inside 正弘首层轻食
  const s02Pose = STOREFRONT_POSE_MAP.S02;
  if (s02Pose) {
    const [fx, fz] = s02Pose.facade;
    const depthOffset = -3.35;
    const s02Plane = micro(new THREE.Mesh(
      makeInteriorTilePlaneGeometry(4.6, 4.2, INTERIOR_TILES.S02),
      ensureInteriorMat()
    ));
    s02Plane.name = 'ops-storefront-interior-S02';
    s02Plane.position.set(
      fx + Math.sin(s02Pose.yaw) * depthOffset,
      3.1,
      fz + Math.cos(s02Pose.yaw) * depthOffset
    );
    s02Plane.rotation.y = s02Pose.yaw;
    pendingAdditions.push({ parent: root, mesh: s02Plane });
  }

  for (const { parent, mesh } of pendingAdditions) {
    parent.add(mesh);
    mesh.updateMatrixWorld(true);
  }

  return { hiddenNodes, strippedTriangles, replacedInteriorTriangles, strippedMannequinTriangles };
}

function resolveStorePose(pose, sampleGroundY = null) {
  const sampler = sampleGroundY ?? activeSampleGroundY;
  const [x, z] = pose.facade;
  const [ax, az] = pose.arrival;
  const fallbackGroundY = groundYAt(x, z, 'L0');
  const fallbackArrivalY = groundYAt(ax, az, 'L0');
  const rawGroundY = sampler ? sampler(x, z, fallbackGroundY) : fallbackGroundY;
  // For streetfront walls sitting on 0.30m plinth slabs or recessed behind courtyard paving,
  // sample 0.55m in front of the wall so the storefront sits cleanly on the exterior paving.
  let groundY = rawGroundY;
  if (sampler && pose.style === 'streetfront') {
    const fx = x + Math.sin(pose.yaw) * 0.55;
    const fz = z + Math.cos(pose.yaw) * 0.55;
    const frontGroundY = sampler(fx, fz, rawGroundY);
    if (Number.isFinite(frontGroundY)) groundY = frontGroundY;
  }
  const arrivalGroundY = sampler ? sampler(ax, az, fallbackArrivalY) : fallbackArrivalY;
  const signY = pose.signY ?? (pose.style === 'b1-totem' ? groundY + 2.68 : groundY + 3.84);
  const signHeight = signY - groundY;
  const badgeY = pose.style === 'b1-totem'
    ? groundY + 4.25
    : pose.style === 'native-fascia'
      ? signY + 1.05
      : groundY + 5.1;
  return {
    ...pose,
    groundY,
    arrivalGroundY,
    signY,
    signHeight,
    badgeWorld: [x, badgeY, z],
  };
}

export function getStorePose(storeId, sampleGroundY = null) {
  if (!Object.hasOwn(STOREFRONT_POSE_MAP, storeId)) return null;
  if (!sampleGroundY && sampledPoseCache.has(storeId)) return sampledPoseCache.get(storeId);
  const resolved = resolveStorePose(STOREFRONT_POSE_MAP[storeId], sampleGroundY);
  if (!sampleGroundY && activeSampleGroundY) sampledPoseCache.set(storeId, resolved);
  return resolved;
}

const WEST_X = 224;
const EAST_X = 264;
const ZHENGHONG_Z = -744.0;
const NONGKE_Z = -254.0;
const GUOMAO_Z = 603.5;

// The operational graph includes abstract indoor nodes. Its outdoor equivalents
// and turns are in world metres, with the crossing kept between the same sides.
const OUTDOOR_NODES = {
  A02: [205, ZHENGHONG_Z],
  A03: [192.4, ZHENGHONG_Z],
  A04: [276, ZHENGHONG_Z],
  A05: [WEST_X, -498],
  A06: [WEST_X, -355],
  // The H and J portals use their L0 and B1 network positions directly.
  A08: [306, NONGKE_Z],
  A09: [264, 178.5],
  A10: [275, 300],
  A11: [223, 379],
  A11E: [EAST_X, 379],
  A12: [WEST_X, 345],
  A13: [195, 609],
  A13E: [277, 609],
  A14: [188.8, GUOMAO_Z],
};

const OUTDOOR_TURNS = {
  E_A01_A02: [[186, -774]],
  E_A01_A03: [[186, -774], [186, ZHENGHONG_Z]],
  E_A02_A05: [[WEST_X, ZHENGHONG_Z], [224, -714], [226.9, -660], [226.9, -583], [224, -515]],
  E_A06_A07W: [[WEST_X, -250], [222, -250]],
  E_A09_A10: [[264, 219], [275, 232]],
  E_A10_A11E: [[275, 362], [266, 370]],
  E_A07E_A08: [[267, NONGKE_Z]],
  E_A04_A07E: [[EAST_X, ZHENGHONG_Z]],
  // Keep turns outside the bridge pier and clear the line of street trees.
  E_A11E_A13E: [[EAST_X, 390], [268, 390], [268, 485], [275, 574]],
  E_A11_A13: [[WEST_X, 431], [228, 482], [231, 560], [231, 585], [231, 609]],
  E_A13_CROSS_L0: [[231, 609], [231, 614], [277, 614]],
  E_A13_A14: [[195, GUOMAO_Z]],
};

const LOCAL_PROMENADES = {
  A02: ZHENGHONG_Z, A03: ZHENGHONG_Z,
  A08: NONGKE_Z,
  A13: GUOMAO_Z, A14: GUOMAO_Z,
};

function outdoorNode(nodeId) {
  const node = NETWORK_NODES[nodeId];
  return OUTDOOR_NODES[nodeId] ?? (node && [node.x, node.z]);
}

function storeApproach(pose, nodeId) {
  const [x, z] = pose.arrival;
  const [nodeX, nodeZ] = outdoorNode(nodeId);
  const promenade = LOCAL_PROMENADES[nodeId];
  return promenade === undefined
    ? [[nodeX, z], [nodeX, nodeZ]]
    : [[x, promenade], [nodeX, promenade], [nodeX, nodeZ]];
}

const distanceXZ = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const VISUAL_POINT_SPACING = 5;
const MIN_POINT_SPACING = 0.4;

function outdoorEdge(edge) {
  const turns = OUTDOOR_TURNS[edge.pairId] ?? [];
  return [outdoorNode(edge.from), ...(edge.id.endsWith('_R') ? turns.slice().reverse() : turns), outdoorNode(edge.to)];
}

export function buildVisualGuidePoints(route, { originStoreId, targetStoreId, startNodeId } = {}) {
  if (!route || route.feasible === false) return [];

  const origin = getStorePose(originStoreId);
  const target = getStorePose(targetStoreId);
  const originNodeId = origin && STORE_MAP[originStoreId].nodeId;
  const targetNodeId = target && STORE_MAP[targetStoreId].nodeId;
  const prefix = route.transitPrefix;
  const spans = (route.edges ?? []).map((edgeId) => ({ edgeId }));
  if (prefix) spans.unshift(prefix);
  if (spans.some(({ edgeId }) => !EDGE_MAP[edgeId])) return [];

  const firstNodeId = startNodeId ?? EDGE_MAP[spans[0]?.edgeId]?.from ?? originNodeId ?? route.nodeId ?? targetNodeId;
  const points = [];

  function addPoint([x, z], { edgeId, edgeDistM, nodeId, final = false } = {}) {
    const point = { x, y: groundYAt(x, z, 'L0'), z, edgeId, edgeDistM, nodeId };
    const previous = points.at(-1);
    if (previous && Math.hypot(x - previous.x, z - previous.z) < MIN_POINT_SPACING) {
      if (final && points.length > 1) {
        points[points.length - 1] = { ...point, edgeId: edgeId ?? previous.edgeId, edgeDistM: edgeDistM ?? previous.edgeDistM };
      } else {
        previous.nodeId = nodeId ?? previous.nodeId;
      }
      return;
    }
    points.push(point);
  }

  function addSegment(a, b, edgeId, fromM, toM, nodeId, final = false) {
    const steps = Math.max(1, Math.ceil(distanceXZ(a, b) / VISUAL_POINT_SPACING));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const atEnd = i === steps;
      const position = atEnd ? b : [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
      addPoint(position, {
        edgeId,
        edgeDistM: edgeId ? fromM + t * (toM - fromM) : undefined,
        nodeId: atEnd ? nodeId : undefined,
        final: atEnd && final,
      });
    }
  }

  function addConnector(path, nodeId, final = false) {
    for (let i = 1; i < path.length; i++) {
      const atEnd = i === path.length - 1;
      addSegment(path[i - 1], path[i], undefined, undefined, undefined, atEnd ? nodeId : undefined, atEnd && final);
    }
  }

  const promenade = LOCAL_PROMENADES[originNodeId];
  if (!prefix && origin && target && (originStoreId === targetStoreId || (
    promenade !== undefined && promenade === LOCAL_PROMENADES[targetNodeId]
  ))) {
    addPoint(origin.arrival, { nodeId: originNodeId });
    if (originStoreId !== targetStoreId) {
      addConnector([origin.arrival, target.arrival], targetNodeId, true);
    }
    return points;
  }

  if (!prefix) {
    const start = origin?.arrival ?? outdoorNode(firstNodeId);
    if (!start) return points;
    addPoint(start, { nodeId: originNodeId ?? firstNodeId });
    if (origin) addConnector([start, ...storeApproach(origin, originNodeId)], originNodeId);
  }

  for (const { edgeId, startDistM = 0, endDistM } of spans) {
    const edge = EDGE_MAP[edgeId];
    const vertices = outdoorEdge(edge);
    const lengths = vertices.slice(1).map((vertex, i) => distanceXZ(vertices[i], vertex));
    const length = lengths.reduce((total, meters) => total + meters, 0);
    const endM = Math.max(0, Math.min(edge.lengthM, endDistM ?? edge.lengthM));
    const startM = Math.max(0, Math.min(endM, startDistM));
    if (length === 0) {
      addPoint(vertices[0], { edgeId, edgeDistM: endM, nodeId: edge.to });
      continue;
    }

    // Keep the simulation's edge distance for rerouting while sampling the
    // alternate outdoor geometry in the same direction, including every turn.
    let fromM = 0;
    for (let i = 0; i < lengths.length; i++) {
      const toM = i === lengths.length - 1 ? edge.lengthM : fromM + lengths[i] / length * edge.lengthM;
      if (toM > fromM && toM >= startM && fromM <= endM) {
        const a = vertices[i];
        const b = vertices[i + 1];
        const lo = Math.max(startM, fromM);
        const hi = Math.min(endM, toM);
        const at = (meters) => {
          if (meters === fromM) return a;
          if (meters === toM) return b;
          const t = (meters - fromM) / (toM - fromM);
          return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
        };
        addPoint(at(lo), {
          edgeId, edgeDistM: lo, nodeId: lo === 0 ? edge.from : lo === edge.lengthM ? edge.to : undefined,
        });
        addSegment(at(lo), at(hi), edgeId, lo, hi, hi === edge.lengthM ? edge.to : undefined);
      }
      fromM = toM;
    }
  }

  if (target && points.length) {
    const last = points.at(-1);
    addConnector([[last.x, last.z], ...storeApproach(target, targetNodeId).reverse(), target.arrival], targetNodeId, true);
  }
  return points;
}

function micro(object) {
  object.userData.detailTier = 'micro';
  return object;
}

function canvasTexture(THREE, width, height, draw) {
  if (typeof document === 'undefined') {
    const tex = new THREE.DataTexture(new Uint8Array([32, 40, 48, 255]), 1, 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function signTexture(THREE, pose) {
  return canvasTexture(THREE, 1536, 384, (ctx, width, height) => {
    const portal = pose.style === 'b1-totem';
    const background = ctx.createLinearGradient(0, 0, width, height);
    background.addColorStop(0, portal ? '#133b36' : '#242e36');
    background.addColorStop(1, '#0e161d');
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#ffffff2a';
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, width - 28, height - 28);
    ctx.fillStyle = pose.accent;
    ctx.fillRect(0, height - 14, width, 14);
    ctx.fillRect(58, 58, 10, 264);

    const font = '"Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${portal ? 89 : 114}px ${font}`;
    ctx.fillStyle = '#fff8ec';
    ctx.fillText(pose.title, 108, 148, 1260);

    ctx.font = `500 50px ${font}`;
    ctx.fillStyle = '#d4e0e0';
    ctx.fillText(pose.subtitle, 111, 268, 920);

    ctx.fillStyle = '#09151bc9';
    ctx.fillRect(1268, 224, 194, 91);
    ctx.strokeStyle = pose.accent;
    ctx.strokeRect(1268, 224, 194, 91);
    ctx.font = `600 46px ${font}`;
    ctx.fillStyle = '#e8f1ed';
    ctx.textAlign = 'center';
    ctx.fillText('模拟', 1365, 270);
  });
}

function totemSignTexture(THREE, pose) {
  return canvasTexture(THREE, 512, 576, (ctx, width, height) => {
    const background = ctx.createLinearGradient(0, 0, 0, height);
    background.addColorStop(0, '#133f39');
    background.addColorStop(1, '#0d1b20');
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#ffffff2e';
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, width - 28, height - 28);
    ctx.fillStyle = pose.accent;
    ctx.fillRect(14, 14, width - 28, 16);

    const font = '"Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = pose.accent;
    ctx.font = `800 96px ${font}`;
    ctx.fillText('B1 ↓', width / 2, 112);

    const shortTitle = pose.title.replace(/\s*·\s*B1\s*直达\s*↓?$/, '');
    ctx.fillStyle = '#fff8ec';
    ctx.font = `700 58px ${font}`;
    ctx.fillText(shortTitle, width / 2, 244, width - 64);

    ctx.fillStyle = '#cbe0dc';
    ctx.font = `500 32px ${font}`;
    ctx.fillText(pose.subtitle, width / 2, 344, width - 64);

    ctx.fillStyle = '#08151ad9';
    ctx.fillRect(width / 2 - 88, 434, 176, 74);
    ctx.strokeStyle = pose.accent;
    ctx.lineWidth = 4;
    ctx.strokeRect(width / 2 - 88, 434, 176, 74);
    ctx.fillStyle = '#e8f1ed';
    ctx.font = `600 36px ${font}`;
    ctx.fillText('模拟', width / 2, 472);
  });
}

function addMesh(THREE, group, geometry, material, x, y, z) {
  const mesh = micro(new THREE.Mesh(geometry, material));
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

function addBoxes(THREE, group, material, boxes) {
  const mesh = micro(new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, boxes.length));
  const transform = new THREE.Object3D();
  boxes.forEach(([x, y, z, width, height, depth, pitch = 0], i) => {
    transform.position.set(x, y, z);
    transform.scale.set(width, height, depth);
    transform.rotation.x = pitch;
    transform.updateMatrix();
    mesh.setMatrixAt(i, transform.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  group.add(mesh);
  return mesh;
}

function addNativeFascia(THREE, group, pose, frame) {
  const width = pose.width ?? 5.4;
  const signH = pose.signH ?? 0.68;
  const y = pose.signHeight;
  // Tier 1: slim 0.14m illuminated fascia only, no backing box or fake glass.
  addMesh(THREE, group, new THREE.BoxGeometry(width + 0.16, signH + 0.08, 0.14), frame, 0, y, 0.07);
  const sign = new THREE.MeshBasicMaterial({ map: signTexture(THREE, pose), color: 0xe3e3e3, toneMapped: false });
  addMesh(THREE, group, new THREE.PlaneGeometry(width, signH), sign, 0, y, 0.142);
  const trim = new THREE.MeshStandardMaterial({
    color: pose.accent, emissive: pose.accent, emissiveIntensity: 0.27, roughness: 0.46,
  });
  addMesh(THREE, group, new THREE.BoxGeometry(width, 0.032, 0.032), trim, 0, y - signH / 2 - 0.024, 0.128);
  return { sign, trim, portal: null };
}

function addB1Totem(THREE, group, pose, frame, chevronTexture) {
  // Tier 2: 0.95m x 0.24m x 3.35m illuminated wayfinding totem with grounded -0.18m plinth and cap.
  addMesh(THREE, group, new THREE.BoxGeometry(1.06, 0.30, 0.36), frame, 0, -0.03, 0);
  addMesh(THREE, group, new THREE.BoxGeometry(0.95, 3.35, 0.24), frame, 0, 1.675, 0);
  addMesh(THREE, group, new THREE.BoxGeometry(1.12, 0.08, 0.48), frame, 0, 3.39, 0.08);

  const trim = new THREE.MeshStandardMaterial({
    color: pose.accent, emissive: pose.accent, emissiveIntensity: 0.27, roughness: 0.42,
  });
  addBoxes(THREE, group, trim, [
    [-0.465, 1.675, 0, 0.036, 3.16, 0.256],
    [0.465, 1.675, 0, 0.036, 3.16, 0.256],
  ]);

  const sign = new THREE.MeshBasicMaterial({ map: totemSignTexture(THREE, pose), color: 0xe3e3e3, toneMapped: false });
  addMesh(THREE, group, new THREE.PlaneGeometry(0.86, 0.96), sign, 0, 2.68, 0.123);
  const backSign = addMesh(THREE, group, new THREE.PlaneGeometry(0.86, 0.96), sign, 0, 2.68, -0.123);
  backSign.rotation.y = Math.PI;

  const slotMat = new THREE.MeshBasicMaterial({ color: '#0d2224', toneMapped: false });
  addMesh(THREE, group, new THREE.PlaneGeometry(0.68, 1.48), slotMat, 0, 1.24, 0.122);

  const chevron = new THREE.MeshBasicMaterial({
    map: chevronTexture, color: pose.accent, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false,
  });
  const marker = addMesh(THREE, group, new THREE.PlaneGeometry(0.58, 0.44), chevron, 0, 1.72, 0.126);
  return { sign, trim, portal: { marker, chevron } };
}

function addStreetfrontShop(THREE, group, pose, frame, interiorMaterial, pavement) {
  const width = pose.width ?? 5.8;
  // Tier 3: thin 0.36m box embedded -0.14m into wall (z in [-0.14, 0.22]) and skirt to -0.38m below groundY.
  addMesh(THREE, group, new THREE.BoxGeometry(width, 3.88, 0.36), frame, 0, 1.56, 0.04);
  const windowWidth = width - 0.40;
  const tile = INTERIOR_TILES[pose.storeId];
  const glzGeo = tile
    ? makeInteriorTilePlaneGeometry(windowWidth, 2.72, tile)
    : new THREE.PlaneGeometry(windowWidth, 2.72);
  addMesh(THREE, group, glzGeo, interiorMaterial, 0, 1.86, 0.223);

  const bays = 3;
  const mullions = [
    [0, 0.06, 0.235, width - 0.12, 0.88, 0.06],
    [0, 2.58, 0.235, windowWidth, 0.08, 0.05],
    [0, 3.22, 0.235, windowWidth, 0.10, 0.05],
  ];
  for (let i = 0; i <= bays; i++) {
    mullions.push([windowWidth * (i / bays - 0.5), 1.56, 0.235, 0.085, 3.88, 0.05]);
  }
  addBoxes(THREE, group, frame, mullions);

  const spill = addMesh(THREE, group, new THREE.PlaneGeometry(width + 0.6, 1.10), pavement, 0, 0.025, 0.77);
  spill.rotation.x = -Math.PI / 2;

  // Slim awning brow & fascia embedded -0.14m into wall.
  addMesh(THREE, group, new THREE.BoxGeometry(width + 0.16, 0.055, 0.42), frame, 0, 3.44, 0.16);
  addMesh(THREE, group, new THREE.BoxGeometry(width + 0.16, 0.78, 0.38), frame, 0, pose.signHeight, 0.05);
  const sign = new THREE.MeshBasicMaterial({ map: signTexture(THREE, pose), color: 0xe3e3e3, toneMapped: false });
  addMesh(THREE, group, new THREE.PlaneGeometry(width, 0.70), sign, 0, pose.signHeight, 0.242);
  const trim = new THREE.MeshStandardMaterial({
    color: pose.accent, emissive: pose.accent, emissiveIntensity: 0.27, roughness: 0.46,
  });
  addMesh(THREE, group, new THREE.BoxGeometry(width, 0.036, 0.036), trim, 0, pose.signHeight - 0.39, 0.232);
  return { sign, trim, portal: null };
}

export function createStorefrontsStepper(THREE, scene, { sampleGroundY, onTextureReady, onStoreAdded } = {}) {
  activeSampleGroundY = sampleGroundY ?? null;
  sampledPoseCache.clear();

  const root = micro(new THREE.Group());
  root.name = 'ops-storefronts';
  const frame = new THREE.MeshStandardMaterial({ color: '#30383a', metalness: 0.62, roughness: 0.39 });
  const interiorMaterial = getSharedInteriorMaterial(THREE, onTextureReady);
  void ensureStorefrontTextureLoaded();
  const pavementTexture = canvasTexture(THREE, 128, 64, (ctx, width, height) => {
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(width / 2, height / 2);
    const glow = ctx.createRadialGradient(0, 0, 0.12, 0, 0, 1);
    glow.addColorStop(0, '#ffd59c7a');
    glow.addColorStop(1, '#ffd59c00');
    ctx.fillStyle = glow;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  });
  const pavement = new THREE.MeshBasicMaterial({
    map: pavementTexture, transparent: true, opacity: 0.58, depthWrite: false, toneMapped: false,
  });
  const chevronTexture = canvasTexture(THREE, 128, 96, (ctx) => {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = '#ffffff96';
    ctx.shadowBlur = 12;
    // Downward pointing chevrons for B1 ↓
    for (const y of [22, 55]) {
      ctx.beginPath();
      ctx.moveTo(25, y);
      ctx.lineTo(64, y + 24);
      ctx.lineTo(103, y);
      ctx.stroke();
    }
  });

  const stores = new Map();
  let nextStoreIdx = 0;

  function buildStoreAt(idx) {
    const { storeId } = STOREFRONT_POSES[idx];
    const pose = getStorePose(storeId, activeSampleGroundY);
    const group = micro(new THREE.Group());
    group.name = `ops-storefront-${storeId}`;
    group.position.set(pose.facade[0], pose.groundY, pose.facade[1]);
    group.rotation.y = pose.yaw;
    group.userData.storeId = storeId;

    const parts = pose.style === 'native-fascia'
      ? addNativeFascia(THREE, group, pose, frame)
      : pose.style === 'b1-totem'
        ? addB1Totem(THREE, group, pose, frame, chevronTexture)
        : addStreetfrontShop(THREE, group, pose, frame, interiorMaterial, pavement);

    stores.set(storeId, { pose, group, ...parts });
    root.add(group);
    onStoreAdded?.(group);
  }

  const beacon = micro(new THREE.Group());
  beacon.name = 'ops-storefront-beacon';
  beacon.visible = false;
  const haloMaterial = new THREE.MeshBasicMaterial({
    transparent: true, opacity: 0.82, depthWrite: false, toneMapped: false,
  });
  const halo = addMesh(THREE, beacon, new THREE.RingGeometry(0.82, 1.03, 40), haloMaterial, 0, 0, 0);
  halo.rotation.x = -Math.PI / 2;
  const shaft = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { tint: { value: new THREE.Color() }, intensity: { value: 0.10 } },
    vertexShader: `
      varying vec2 uvCoord;
      varying vec3 normalView;
      varying vec3 eyeView;
      void main() {
        uvCoord = uv;
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        normalView = normalMatrix * normal;
        eyeView = -p.xyz;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 uvCoord;
      varying vec3 normalView;
      varying vec3 eyeView;
      uniform vec3 tint;
      uniform float intensity;
      void main() {
        float fade = 1.0 - smoothstep(0.03, 1.0, uvCoord.y);
        float edge = abs(dot(normalize(normalView), normalize(eyeView)));
        gl_FragColor = vec4(tint, fade * smoothstep(0.0, 0.7, edge) * intensity);
        #include <colorspace_fragment>
      }`,
  });
  addMesh(THREE, beacon, new THREE.CylinderGeometry(0.95, 0.80, 0.55, 32, 1, true), shaft, 0, 0.28, 0);
  root.add(beacon);
  scene.add(root);

  let activeStore = null;

  function setActiveStore(storeId) {
    if (activeStore) {
      activeStore.sign.color.setHex(0xe3e3e3);
      activeStore.trim.emissiveIntensity = 0.27;
    }
    activeStore = stores.get(storeId) ?? null;
    beacon.visible = activeStore !== null;
    if (!activeStore) return;
    const { pose, sign, trim } = activeStore;
    beacon.position.set(pose.arrival[0], pose.arrivalGroundY + 0.08, pose.arrival[1]);
    haloMaterial.color.set(pose.accent);
    shaft.uniforms.tint.value.set(pose.accent);
    sign.color.setHex(0xffffff);
    trim.emissiveIntensity = 0.68;
  }

  function update(nowSec, cameraPos = null, { maxDist = 320, isFullDetail = false } = {}) {
    for (const { group, portal } of stores.values()) {
      group.visible = !cameraPos || isFullDetail
        || Math.hypot(group.position.x - cameraPos.x, group.position.z - cameraPos.z) <= maxDist;
      if (group.visible && portal) {
        const phase = (nowSec * 0.64) % 1;
        portal.marker.position.y = 1.72 - 0.96 * phase;
        portal.chevron.opacity = 0.28 + 0.68 * Math.sin(Math.PI * phase);
      }
    }
    if (beacon.visible) {
      const pulse = (1 + Math.sin(nowSec * 2.5)) / 2;
      halo.scale.setScalar(1 + pulse * 0.16);
      haloMaterial.opacity = 0.57 + pulse * 0.26;
      shaft.uniforms.intensity.value = 0.09 + pulse * 0.045;
    }
  }

  function dispose() {
    root.removeFromParent();
    const materials = new Set();
    const textures = new Set();
    root.traverse((object) => {
      if (!object.isMesh) return;
      if (object.isInstancedMesh) object.dispose();
      object.geometry.dispose();
      if (!object.material?.userData?.sharedAtlas) {
        materials.add(object.material);
        if (object.material?.map) textures.add(object.material.map);
      }
    });
    for (const material of materials) material.dispose();
    for (const texture of textures) texture.dispose();
  }

  const api = { root, setActiveStore, update, getStorePose, getAllPoses: () => STOREFRONT_POSES, dispose };
  function step(maxStores = Infinity) {
    let built = 0;
    const start = typeof performance !== 'undefined' ? performance.now() : 0;
    while (nextStoreIdx < STOREFRONT_POSES.length && built < maxStores) {
      buildStoreAt(nextStoreIdx++);
      built++;
      if (maxStores < Infinity && typeof performance !== 'undefined' && performance.now() - start >= 12) {
        break;
      }
    }
    return nextStoreIdx >= STOREFRONT_POSES.length;
  }
  function finish() {
    step(Infinity);
    return api;
  }
  return { storefronts: api, step, finish };
}

export function createStorefronts(THREE, scene, options = {}) {
  return createStorefrontsStepper(THREE, scene, options).finish();
}
