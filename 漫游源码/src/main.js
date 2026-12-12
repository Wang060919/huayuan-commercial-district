import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { setupAtmosphere, buildPipeline } from './atmosphere.js';
import { times, weatherPresets, transition } from './environment.js';
import { createWeather } from './weather.js';
import { addBankLighting } from './bank-lighting.js';
import { applyColabUpgrade } from './colab-upgrade.js';
import { addSouthFinishes } from './south-finishes.js';
import { addLandmarkFinishes } from './landmarks.js';
import { addRoads } from './roads.js';
import { createEntranceProbeStepper, prepareEntranceProbes } from './plaza-probe.js';
import { createWetReflections, rainCoverUniforms } from './wet-reflections.js';
import { addBlocks } from './blocks.js';
import { addPlants } from './plants.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createOpsController } from './ops/controller.js';
import { createStreetGuide } from './ops/guide.js';
import { createOpsOverlay, getMerchantPressure } from './ops/overlay.js';
import { BUILDING_HEAT_ZONES, classifyCloudSurface, createPointCloudController } from './ops/pointcloud.js';
import { ANCHOR_MAP, STORES, STORE_MAP, simSecToEnvKey } from './ops/scenarios.js';
import { getEnvAtTime } from './ops/simulation.js';
import * as StorefrontsMod from './ops/storefronts.js';

const { createStorefrontsStepper, buildVisualGuidePoints, getStorePose, prepareStorefrontGlb, ensureStorefrontTextureLoaded, STOREFRONT_POSES } = StorefrontsMod;

const byId = (id) => document.getElementById(id);
const vec = (values) => new THREE.Vector3(...values);
import { viewports, pose, filmPose, filmDuration } from './tour.js';
const filmMode = new URLSearchParams(location.search).get('film') === '1';
const MACRO_DETAIL = /地面|地坪|铺装|地形|路面|道路|广场|塔楼|双塔|北塔|南塔|钟楼|主楼|大屏|媒体|幕墙|terrain|pavement|plaza|tower|media/i;
const MICRO_DETAIL = /展厅|橱窗|室内|桌椅|陈列|扶梯|书架|吊灯|踢脚|倒角|座椅|排水|路缘|填缝|嵌缝|轮胎|内饰|正弘展车|interior|trim|furniture|drain|curb/i;
document.body.classList.toggle('film', filmMode);
import { hideOfflineTraffic, makeStreetLife } from './street-life.js';

function decodeBase64Bytes(b64) {
  if (typeof Uint8Array.fromBase64 === 'function') {
    return Uint8Array.fromBase64(b64);
  }
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function takePayloadBytes(id) {
  const el = byId(id);
  if (!el) throw new Error('Missing payload element #' + id);
  const compression = el.dataset.compression || '';
  const b64 = el.textContent.trim();
  el.textContent = '';
  el.remove();
  return { rawBytes: decodeBase64Bytes(b64), compression };
}

function isIdentityMatrix(mat) {
  const e = mat.elements;
  return (
    e[0] === 1 && e[5] === 1 && e[10] === 1 && e[15] === 1 &&
    Math.abs(e[1]) < 1e-6 && Math.abs(e[2]) < 1e-6 && Math.abs(e[3]) < 1e-6 &&
    Math.abs(e[4]) < 1e-6 && Math.abs(e[6]) < 1e-6 && Math.abs(e[7]) < 1e-6 &&
    Math.abs(e[8]) < 1e-6 && Math.abs(e[9]) < 1e-6 && Math.abs(e[11]) < 1e-6 &&
    Math.abs(e[12]) < 1e-6 && Math.abs(e[13]) < 1e-6 && Math.abs(e[14]) < 1e-6
  );
}

const cachedDecoderBuffers = new Map();
function releaseDracoCache() {
  cachedDecoderBuffers.clear();
}

function waitForDomReady() {
  if (document.readyState !== 'loading') return Promise.resolve();
  return window.__twinPreload?.domReady ?? new Promise((resolve) => {
    document.addEventListener('DOMContentLoaded', resolve, { once: true });
  });
}

function bytesAsync(id) {
  const isDraco = id === 'dracoJS' || id === 'dracoWASM';
  if (isDraco && cachedDecoderBuffers.has(id)) {
    return cachedDecoderBuffers.get(id);
  }
  if (isDraco || id === 'modelbytes') {
    const preloaded = window.__twinPreload?.[id];
    if (preloaded) {
      delete window.__twinPreload[id];
      const promise = Promise.resolve(preloaded);
      if (isDraco) cachedDecoderBuffers.set(id, promise);
      return promise;
    }
  }
  const promise = (async () => {
    if (!byId(id) || document.readyState === 'loading') {
      await waitForDomReady();
    }
    const { rawBytes, compression } = takePayloadBytes(id);
    return compression
      ? new Response(new Blob([rawBytes]).stream().pipeThrough(new DecompressionStream(compression))).arrayBuffer()
      : rawBytes.buffer;
  })();
  if (isDraco) {
    cachedDecoderBuffers.set(id, promise);
  }
  return promise;
}

function connectOpsWorker(worker) {
  const pending = new Map();
  let nextId = 0, failure = null;
  worker.onmessage = ({ data: { id, ok, result, error } }) => {
    const request = pending.get(id);
    if (!request) return;
    pending.delete(id);
    if (ok) request.resolve(result);
    else request.reject(new Error(error));
  };
  function fail(event) {
    event?.preventDefault?.();
    failure = new Error(event?.message || '运营 Worker 通信中断');
    for (const request of pending.values()) request.reject(failure);
    pending.clear();
    worker.terminate();
  }
  worker.onerror = worker.onmessageerror = fail;
  return {
    dispatch(action, payload) {
      return new Promise((resolve, reject) => {
        if (failure) {
          reject(failure);
          return;
        }
        const id = ++nextId;
        pending.set(id, { resolve, reject });
        try {
          worker.postMessage({ id, action, payload });
        } catch (err) {
          pending.delete(id);
          reject(err);
        }
      });
    },
  };
}

function createInlineOpsWorker(workerCode) {
  let onWorkerMessage = null;
  const fakeSelf = {
    onmessage: null,
    postMessage(data) {
      const cloned = structuredClone(data);
      queueMicrotask(() => onWorkerMessage?.({ data: cloned }));
    },
  };
  new Function('self', 'window', workerCode)(fakeSelf, undefined);
  if (typeof fakeSelf.onmessage !== 'function') {
    throw new Error('内联运营 Worker 初始化失败');
  }
  return {
    postMessage(data) {
      const cloned = structuredClone(data);
      queueMicrotask(() => fakeSelf.onmessage?.({ data: cloned }));
    },
    set onmessage(handler) {
      onWorkerMessage = handler;
    },
    get onmessage() {
      return onWorkerMessage;
    },
    terminate() {
      onWorkerMessage = null;
      fakeSelf.onmessage = null;
    },
  };
}

async function createOpsEngineClient(workerCode) {
  let worker, workerURL;
  try {
    workerURL = URL.createObjectURL(new Blob([workerCode], { type: 'text/javascript' }));
    worker = new Worker(workerURL);
    const client = connectOpsWorker(worker);
    return { client, initialSnapshot: await client.dispatch('INIT') };
  } catch {
    worker?.terminate();
    const client = connectOpsWorker(createInlineOpsWorker(workerCode));
    return { client, initialSnapshot: await client.dispatch('INIT') };
  } finally {
    if (workerURL) URL.revokeObjectURL(workerURL);
  }
}

function getHeatNodes({ merchants, simSec, events, overrides }) {
  const nodes = BUILDING_HEAT_ZONES.map((zone, index) => {
    let maxGap = 0;
    let maxSurplusRatio = 0;
    let isHotHub = false;
    for (const id of zone.storeIds) {
      const m = merchants[id];
      if (!m) continue;
      if (m.queueGap > maxGap) maxGap = m.queueGap;
      if (STORE_MAP[id]?.isHotHub) isHotHub = true;
      const ratio = m.freeTables / Math.max(1, m.capacity / 4);
      if (ratio > maxSurplusRatio) maxSurplusRatio = ratio;
    }
    const pressure = maxGap > 0
      ? Math.min(1, 0.45 + 0.55 * (maxGap / (isHotHub ? 8 : 4)))
      : 0;
    const surplus = maxGap > 0 || maxSurplusRatio <= 0
      ? 0
      : Math.min(1, 0.38 + 0.62 * Math.min(1, maxSurplusRatio));
    return {
      kind: 'building',
      x: (zone.x0 + zone.x1) / 2,
      baseY: zone.baseY,
      z: (zone.z0 + zone.z1) / 2,
      topY: zone.topY,
      halfX: (zone.x1 - zone.x0) / 2,
      halfZ: (zone.z1 - zone.z0) / 2,
      feather: zone.feather,
      pressure,
      surplus,
      phase: index * 1.17,
    };
  });
  const { netState } = getEnvAtTime(simSec, events, overrides);
  if (netState.jhClosed) {
    const { x, z, eastX, eastZ } = ANCHOR_MAP.A07;
    nodes.push({
      kind: 'closure',
      x: (x + eastX) / 2,
      z: (z + eastZ) / 2,
      radius: 28,
      height: 16,
      closure: 1,
    });
  }
  if (netState.nongyeClosed) {
    const { x, z, eastX, eastZ } = ANCHOR_MAP.A11;
    nodes.push({
      kind: 'closure',
      x: (x + eastX) / 2,
      z: (z + eastZ) / 2,
      radius: 26,
      height: 14,
      closure: 1,
    });
  }
  return nodes;
}

async function main() {
  const loadStartedAt = performance.now();
  const workerPayload = byId('opsWorkerJS');
  const workerCode = workerPayload.textContent;
  workerPayload.textContent = '';
  workerPayload.remove();
  const opsBoot = filmMode ? null : createOpsEngineClient(workerCode);
  // The boot promise is awaited during UI setup after decoding and assembling the world.
  void opsBoot?.catch(() => {});
  const decoderBootPromise = Promise.all([
    bytesAsync('dracoJS'),
    bytesAsync('dracoWASM'),
  ]).then(([jsBuf, wasmBuf]) => {
    const decoderURLs = [jsBuf, wasmBuf].map((buf, i) =>
      URL.createObjectURL(new Blob([buf], { type: i ? 'application/wasm' : 'text/javascript' })),
    );
    const draco = new DRACOLoader()
      .setDecoderPath({ js: decoderURLs[0], wasm: decoderURLs[1] })
      .setWorkerLimit(Math.min(8, Math.max(4, (navigator.hardwareConcurrency || 4) - 1)))
      .preload();
    return { draco, decoderURLs };
  });
  const modelBytesPromise = bytesAsync('modelbytes');
  const carBytesPromise = filmMode ? bytesAsync('carbytes') : null;
  const heroPromise = filmMode
    ? Promise.all([decoderBootPromise, carBytesPromise]).then(([{ draco }, carBuf]) =>
        new GLTFLoader().setDRACOLoader(draco).parseAsync(carBuf, ''),
      )
    : null;
  const modelPromise = Promise.all([decoderBootPromise, modelBytesPromise]).then(([{ draco }, modelBuf]) =>
    new GLTFLoader().setDRACOLoader(draco).parseAsync(modelBuf, ''),
  );
  void heroPromise?.catch(() => {});
  void modelPromise.catch(() => {});
  const canvas = byId('canvas');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    // The HDR scene target already uses MSAA. The screen receives an opaque fullscreen pass.
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: filmMode,
  });
  renderer.debug.checkShaderErrors = new URLSearchParams(location.search).has('debugShaders');
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x293c4b);
  renderer.transmissionResolutionScale = 0.4;
  const camera = new THREE.PerspectiveCamera(42, 1, 0.25, 26000);
  const lookReference = new THREE.Vector3();
  const atmosphere = setupAtmosphere(renderer, scene);
  if (filmMode) atmosphere.preloadContext();
  const initial = times[2];
  const hemisphere = new THREE.HemisphereLight(initial.hemi, initial.ground, initial.skylight);
  scene.add(hemisphere);
  const sun = new THREE.DirectionalLight(initial.sun, initial.sunlight);
  sun.position.copy(atmosphere.direction).multiplyScalar(Math.hypot(1050, 151, 368));
  sun.castShadow = true;
  const sv = sun.shadow.camera;
  sv.left = -780;
  sv.right = 780;
  sv.top = 1050;
  sv.bottom = -1050;
  sv.far = 2800;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.00008;
  sun.shadow.normalBias = 0.6;
  scene.add(sun);
  scene.add(sun.target);
  const lightDirection = sun.position.clone();
  const lastShadowTarget = new THREE.Vector3(Infinity, Infinity, Infinity);
  const shadowTargetTmp = new THREE.Vector3();
  let lastShadowExtent = 0;
  const shadowDirection=lightDirection.clone();
  const closeViews = new Set(['entry', 'dongfeng', 'guanhutun', 'shixiStreet', 'facade', 'streetCorner', 'drive', 'bank', 'bankReflection', 'corner', 'guomaoArc', 'wanda']);
  function updateShadows() {
    const extent =
      selected === 'free'
        ? THREE.MathUtils.clamp(
            Math.max(camera.position.y * 0.98, 42),
            42,
            1000,
          )
        : selected === 'all'
          ? 1075
          : closeViews.has(selected)
            ? 63
            : selected === 'south' && camera.position.y < 38
              ? 78
              : 275;
    if (extent > 1000) shadowTargetTmp.set(0, 20, 0);
    else shadowTargetTmp.copy(lookReference);
    const stride = extent * 0.34;
    // Leave a dead band around the snapped shadow cell during small free-look movements.
    const directionChanged=shadowDirection.distanceToSquared(lightDirection)>36;
    if (!directionChanged && extent === lastShadowExtent && Math.max(
      Math.abs(shadowTargetTmp.x - lastShadowTarget.x),
      Math.abs(shadowTargetTmp.y - lastShadowTarget.y),
      Math.abs(shadowTargetTmp.z - lastShadowTarget.z)
    ) < stride * .72) return;
    shadowTargetTmp.set(
      Math.round(shadowTargetTmp.x / stride) * stride,
      Math.round(shadowTargetTmp.y / stride) * stride,
      Math.round(shadowTargetTmp.z / stride) * stride,
    );
    if (!directionChanged && extent === lastShadowExtent && lastShadowTarget.equals(shadowTargetTmp)) return;
    shadowDirection.copy(lightDirection);
    lastShadowExtent = extent;
    lastShadowTarget.copy(shadowTargetTmp);
    sun.position.copy(shadowTargetTmp).add(lightDirection);
    sun.target.position.copy(shadowTargetTmp);
    sun.target.updateMatrixWorld();
    sv.left = -extent;
    sv.right = extent;
    sv.top = extent;
    sv.bottom = -extent;
    sun.shadow.normalBias = extent > 1000 ? 0.27 : extent > 100 ? 0.1 : 0.017;
    sun.shadow.bias = -0.000055;
    sv.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
  }

  const rim = new THREE.DirectionalLight(0x839bd3, initial.rim);
  rim.position.set(620, 410, 970);
  scene.add(rim);
  let asset, updateLandmarks, washers, updateColabGI, setRoadLights;
  let dracoHandle = null;
  const groundCandidates = [];
  const walkingGroundRe = /研究范围|地块|用地|步面|步行道|铺装|铺地|花岗|人行道|草坪|低矮地被|台阶|缘石|\b(road|artery|bridge)\b/;
  const walkingGroundSkipRe = /座凳|种植|花池|树池/;
  const storefrontGroundRe = /研究范围|地块|用地|步面|步行道|铺装|铺地|花岗|人行道|广场|ground|plaza|sidewalk|site|\b(road|artery)\b/i;
  const storefrontGroundSkipRe = /座凳|种植|花池|树池|屋面|桥面|高架|roof/i;
  try {
    dracoHandle = await decoderBootPromise;
    asset = await modelPromise;
    if (filmMode) await heroPromise;
    asset.scene.updateMatrixWorld(true);
    hideOfflineTraffic(asset.scene);
    updateLandmarks = addLandmarkFinishes(THREE, asset, scene);
    addSouthFinishes(asset);
    washers = addBankLighting(THREE, asset, scene, { deferDetail: !filmMode });
    updateColabGI = applyColabUpgrade(THREE, asset, scene);
    setRoadLights = addRoads(THREE, asset, scene, { deferDetail: !filmMode });
    addBlocks(THREE, asset, scene);
    asset.scene.traverseVisible((o) => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry?.attributes?.position) return;
      const mats = [o.material].flat();
      const label = [o.name, o.parent?.name, ...mats.map((m) => m?.name || '')].join(' ');
      const isWalkingGround = !walkingGroundSkipRe.test(label) && walkingGroundRe.test(label);
      const isPavement = mats.some((m) => m?.userData?.pavementReceiver);
      const isStorefrontGround = (isPavement || storefrontGroundRe.test(label)) && !storefrontGroundSkipRe.test(label);
      if (isWalkingGround || isStorefrontGround) {
        groundCandidates.push({
          mesh: o,
          matrixWorld: o.matrixWorld.clone(),
          isWalkingGround,
          isStorefrontGround,
        });
      }
    });
    prepareStorefrontGlb?.(asset.scene, { deferTexture: !filmMode, onTextureReady: () => { dirty = true; } });
  } finally {
    if (dracoHandle) {
      dracoHandle.draco.dispose();
      dracoHandle.decoderURLs.forEach((u) => URL.revokeObjectURL(u));
      dracoHandle = null;
    }
    if (filmMode) releaseDracoCache();
  }
  let groundEntries = null, pendingGroundGrids = null, groundGridsDone = false;
  function ensureGroundEntries() {
    if (groundEntries) return groundEntries;
    groundEntries = [];
    const box = new THREE.Box3();
    for (const item of groundCandidates) {
      if (!item.isStorefrontGround) continue;
      const g = item.mesh.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      box.copy(g.boundingBox).applyMatrix4(item.matrixWorld);
      if (box.min.y > 3.5 || box.max.y < -3.0) continue;
      const { index, attributes: { position } } = g;
      const triCount = (index ? index.count : position.count) / 3;
      groundEntries.push({
        mesh: item.mesh,
        matrixWorld: item.matrixWorld,
        minX: box.min.x - 0.05,
        maxX: box.max.x + 0.05,
        minZ: box.min.z - 0.05,
        maxZ: box.max.z + 0.05,
        triCount,
        cells: null,
        wideTris: null,
      });
    }
    return groundEntries;
  }
  function stepGroundGrids() {
    if (groundGridsDone) return true;
    const entries = ensureGroundEntries();
    if (!pendingGroundGrids) {
      const queries = [];
      for (const pose of STOREFRONT_POSES) {
        const [x, z] = pose.facade;
        queries.push([x, z], pose.arrival);
        if (pose.style === 'streetfront') {
          queries.push([x + Math.sin(pose.yaw) * 0.55, z + Math.cos(pose.yaw) * 0.55]);
        }
      }
      pendingGroundGrids = entries.filter((entry) =>
        entry.triCount > 256 &&
        !entry.cells &&
        queries.some(([qx, qz]) => qx >= entry.minX && qx <= entry.maxX && qz >= entry.minZ && qz <= entry.maxZ),
      );
    }
    const start = performance.now();
    while (pendingGroundGrids.length) {
      const entry = pendingGroundGrids.shift();
      if (!entry.cells) buildGroundMeshGrid(entry);
      if (performance.now() - start >= 8) break;
    }
    if (!pendingGroundGrids.length) groundGridsDone = true;
    return groundGridsDone;
  }
  function buildGroundMeshGrid(entry) {
    const { mesh, matrixWorld } = entry;
    const { index, attributes: { position } } = mesh.geometry;
    const count = index ? index.count : position.count;
    const e = matrixWorld.elements;
    const cells = new Map();
    const wideTris = [];
    for (let i = 0; i < count; i += 3) {
      const i0 = index ? index.getX(i) : i;
      const i1 = index ? index.getX(i + 1) : i + 1;
      const i2 = index ? index.getX(i + 2) : i + 2;
      const lx0 = position.getX(i0), ly0 = position.getY(i0), lz0 = position.getZ(i0);
      const lx1 = position.getX(i1), ly1 = position.getY(i1), lz1 = position.getZ(i1);
      const lx2 = position.getX(i2), ly2 = position.getY(i2), lz2 = position.getZ(i2);
      const ax = e[0] * lx0 + e[4] * ly0 + e[8] * lz0 + e[12];
      const ay = e[1] * lx0 + e[5] * ly0 + e[9] * lz0 + e[13];
      const az = e[2] * lx0 + e[6] * ly0 + e[10] * lz0 + e[14];
      const bx = e[0] * lx1 + e[4] * ly1 + e[8] * lz1 + e[12];
      const by = e[1] * lx1 + e[5] * ly1 + e[9] * lz1 + e[13];
      const bz = e[2] * lx1 + e[6] * ly1 + e[10] * lz1 + e[14];
      const cx = e[0] * lx2 + e[4] * ly2 + e[8] * lz2 + e[12];
      const cy = e[1] * lx2 + e[5] * ly2 + e[9] * lz2 + e[13];
      const cz = e[2] * lx2 + e[6] * ly2 + e[10] * lz2 + e[14];
      if (Math.max(ay, by, cy) < -3.0 || Math.min(ay, by, cy) > 3.5) continue;
      const gx0 = Math.floor(Math.min(ax, bx, cx) / 24);
      const gx1 = Math.floor(Math.max(ax, bx, cx) / 24);
      const gz0 = Math.floor(Math.min(az, bz, cz) / 24);
      const gz1 = Math.floor(Math.max(az, bz, cz) / 24);
      if ((gx1 - gx0 + 1) * (gz1 - gz0 + 1) > 64) {
        wideTris.push(i);
        continue;
      }
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const key = (gx + 2048) * 4096 + (gz + 2048);
          let bucket = cells.get(key);
          if (!bucket) {
            bucket = [];
            cells.set(key, bucket);
          }
          bucket.push(i);
        }
      }
    }
    entry.cells = cells;
    entry.wideTris = wideTris;
  }
  function sampleGlbGroundY(x, z, fallbackY = 0.82) {
    const entries = ensureGroundEntries();
    let bestY = -Infinity;
    const gx = Math.floor(x / 24);
    const gz = Math.floor(z / 24);
    const cellKey = (gx + 2048) * 4096 + (gz + 2048);
    function testTriList(mesh, matrixWorld, triStarts, isAll) {
      const { index, attributes: { position } } = mesh.geometry;
      const e = matrixWorld.elements;
      const len = isAll ? (index ? index.count : position.count) : triStarts.length;
      const step = isAll ? 3 : 1;
      for (let k = 0; k < len; k += step) {
        const i = isAll ? k : triStarts[k];
        const i0 = index ? index.getX(i) : i;
        const i1 = index ? index.getX(i + 1) : i + 1;
        const i2 = index ? index.getX(i + 2) : i + 2;
        const lx0 = position.getX(i0), ly0 = position.getY(i0), lz0 = position.getZ(i0);
        const lx1 = position.getX(i1), ly1 = position.getY(i1), lz1 = position.getZ(i1);
        const lx2 = position.getX(i2), ly2 = position.getY(i2), lz2 = position.getZ(i2);
        const ax = e[0] * lx0 + e[4] * ly0 + e[8] * lz0 + e[12];
        const az = e[2] * lx0 + e[6] * ly0 + e[10] * lz0 + e[14];
        const bx = e[0] * lx1 + e[4] * ly1 + e[8] * lz1 + e[12];
        const bz = e[2] * lx1 + e[6] * ly1 + e[10] * lz1 + e[14];
        const cx = e[0] * lx2 + e[4] * ly2 + e[8] * lz2 + e[12];
        const cz = e[2] * lx2 + e[6] * ly2 + e[10] * lz2 + e[14];
        if (Math.max(ax, bx, cx) < x || Math.min(ax, bx, cx) > x ||
            Math.max(az, bz, cz) < z || Math.min(az, bz, cz) > z) continue;
        const abx = bx - ax, abz = bz - az;
        const acx = cx - ax, acz = cz - az;
        const det = abx * acz - abz * acx;
        if (Math.abs(det) < 1e-8) continue;
        const apx = x - ax, apz = z - az;
        const invDet = 1 / det;
        const u = (apx * acz - apz * acx) * invDet;
        if (u < -1e-5 || u > 1 + 1e-5) continue;
        const v = (abx * apz - abz * apx) * invDet;
        if (v < -1e-5 || u + v > 1 + 1e-5) continue;
        const ay = e[1] * lx0 + e[5] * ly0 + e[9] * lz0 + e[13];
        const by = e[1] * lx1 + e[5] * ly1 + e[9] * lz1 + e[13];
        const cy = e[1] * lx2 + e[5] * ly2 + e[9] * lz2 + e[13];
        const aby = by - ay, acy = cy - ay;
        const nx = aby * acz - abz * acy;
        const ny = det;
        const nz = abx * acy - aby * acx;
        if (ny * ny < 0.4225 * (nx * nx + ny * ny + nz * nz)) continue;
        const y = ay + u * aby + v * acy;
        if (y >= -3.0 && y <= 3.5 && y > bestY) bestY = y;
      }
    }
    for (const entry of entries) {
      if (x < entry.minX || x > entry.maxX || z < entry.minZ || z > entry.maxZ) continue;
      const { index, attributes: { position } } = entry.mesh.geometry;
      const triCount = (index ? index.count : position.count) / 3;
      if (triCount <= 256) {
        testTriList(entry.mesh, entry.matrixWorld, null, true);
      } else {
        if (!entry.cells) buildGroundMeshGrid(entry);
        const bucket = entry.cells.get(cellKey);
        if (bucket) testTriList(entry.mesh, entry.matrixWorld, bucket, false);
        if (entry.wideTris.length) testTriList(entry.mesh, entry.matrixWorld, entry.wideTris, false);
      }
    }
    return Number.isFinite(bestY) ? bestY : fallbackY;
  }
  let streetTime = 0,
    liveClock = performance.now();
  function tagMirrorFlags(m) {
    if (!m || m.userData.mirrorTagged) return;
    m.userData.mirrorTagged = true;
    const id = m.name || '';
    if (/填缝|排水|嵌缝/.test(id)) {
      m.userData.mirrorSkip = true;
      return;
    }
    if (!m.transparent && (m.userData.mirrorOccluder || /石灰岩|洞石层间|住宅分户窗与窗间墙|橱窗玻璃与楼板|广场嵌带|办公夹层玻璃及套间|幕墙样板[0-4]|暖砂岩竖脊|入口背衬|米灰吊顶|细粒花岗石|氟碳玻璃裙墙|银灰金属包板|灰色机房屋面|深窗办公层|混凝土柱/.test(id))) {
      m.userData.mirrorOccluder = true;
    }
    const radiance = m.emissive ? m.emissiveIntensity * Math.max(m.emissive.r, m.emissive.g, m.emissive.b) : 0;
    if (m.emissive && (m.userData.bloom || m.userData.mirrorEmitter || m.userData.mirrorDiffuseSource || radiance > 0.235)) {
      m.userData.mirrorEmitter = true;
    }
    if (/入口艺术.*(绯红烤漆|暗红内折)|商廊暖白线光|冠环内置灯|琥珀灯窗/.test(id)) {
      m.userData.mirrorAccent = true;
    }
  }
  function isMergeableSolid(m) {
    return (
      m?.isMeshStandardMaterial &&
      !m.isMeshPhysicalMaterial &&
      !m.transparent &&
      !m.alphaTest &&
      !m.map &&
      !m.normalMap &&
      !m.roughnessMap &&
      !m.metalnessMap &&
      !m.emissiveMap &&
      !m.bumpMap &&
      !m.alphaMap &&
      !m.envMap &&
      !m.userData.pavementReceiver &&
      !m.userData.mirrorDiffuseSource &&
      !m.wireframe &&
      m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile
    );
  }
  const mergedSolidCache = new Map();
  function getMergedSolidMaterial(m, hasEmissive, colabAtlas) {
    const aoMapIntensity = Math.round((m.aoMapIntensity ?? 1) * 20) / 20;
    const lightMapIntensity = Math.round((m.lightMapIntensity ?? 1) * 20) / 20;
    const envMapIntensity = Math.round((m.envMapIntensity ?? 1) * 10) / 10;
    const key = [
      m.side,
      m.aoMap?.uuid || '',
      m.aoMap?.channel ?? 0,
      m.lightMap?.uuid || '',
      m.lightMap?.channel ?? 0,
      aoMapIntensity,
      lightMapIntensity,
      colabAtlas || '',
      Boolean(m.userData.retailLight),
      m.userData.landmarkEmitter || '',
      Boolean(m.userData.daylightSignal),
      Boolean(m.userData.mirrorOccluder),
      Boolean(m.userData.mirrorEmitter),
      Boolean(m.userData.mirrorAccent),
      Boolean(m.userData.mirrorSkip),
      Boolean(m.userData.bloom),
      envMapIntensity,
      Boolean(m.toneMapped),
      Boolean(m.fog),
      hasEmissive,
    ].join('|');
    if (mergedSolidCache.has(key)) return mergedSolidCache.get(key);
    const sharedMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 1,
      metalness: 1,
      emissive: hasEmissive ? new THREE.Color(0xffffff) : new THREE.Color(0x000000),
      emissiveIntensity: hasEmissive ? 1 : 0,
      vertexColors: true,
      side: m.side,
      aoMap: m.aoMap,
      aoMapIntensity,
      lightMap: m.lightMap,
      lightMapIntensity,
      envMapIntensity,
      toneMapped: m.toneMapped,
      fog: m.fog,
    });
    sharedMat.userData = {
      retailLight: Boolean(m.userData.retailLight),
      landmarkEmitter: m.userData.landmarkEmitter || '',
      daylightSignal: Boolean(m.userData.daylightSignal),
      mirrorOccluder: Boolean(m.userData.mirrorOccluder),
      mirrorEmitter: Boolean(m.userData.mirrorEmitter),
      mirrorAccent: Boolean(m.userData.mirrorAccent),
      mirrorSkip: Boolean(m.userData.mirrorSkip),
      bloom: Boolean(m.userData.bloom),
      mergedVertexEmissive: hasEmissive,
    };
    sharedMat.onBeforeCompile = (shader) => {
      shader.vertexShader =
        (hasEmissive
          ? 'attribute vec2 aPbr; attribute vec3 aEmissive; varying vec2 vPbr; varying vec3 vMergeEmissive;\n'
          : 'attribute vec2 aPbr; varying vec2 vPbr;\n') +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n vPbr = aPbr;' + (hasEmissive ? ' vMergeEmissive = aEmissive;' : ''),
        );
      shader.fragmentShader =
        (hasEmissive ? 'varying vec2 vPbr; varying vec3 vMergeEmissive;\n' : 'varying vec2 vPbr;\n') +
        shader.fragmentShader
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = vPbr.x;')
          .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = vPbr.y;')
          .replace(
            '#include <emissivemap_fragment>',
            hasEmissive
              ? '#include <emissivemap_fragment>\n totalEmissiveRadiance = vMergeEmissive;'
              : '#include <emissivemap_fragment>',
          );
    };
    sharedMat.customProgramCacheKey = () => 'merged-solid-pbr-' + (hasEmissive ? 'em' : 'noem');
    if (colabAtlas) updateColabGI.track?.(sharedMat, colabAtlas);
    mergedSolidCache.set(key, sharedMat);
    return sharedMat;
  }
  function buildBatchedEntryGeometry(o, m, matrixWorld) {
    const g = o.geometry.clone();
    if (!isIdentityMatrix(matrixWorld)) g.applyMatrix4(matrixWorld);
    const usedUVs = new Set([0]);
    for (const map of [m.map, m.roughnessMap, m.normalMap, m.bumpMap, m.emissiveMap, m.aoMap, m.lightMap, m.alphaMap, m.metalnessMap]) {
      if (map) usedUVs.add(map.channel ?? 0);
    }
    if (!m.normalMap && g.attributes.tangent) g.deleteAttribute('tangent');
    for (const k of [1, 2, 3]) {
      const uvName = 'uv' + k;
      if (!usedUVs.has(k) && g.attributes[uvName]) g.deleteAttribute(uvName);
    }

    let batchMat = m;
    if (isMergeableSolid(m)) {
      const rad = m.emissive ? m.emissiveIntensity * Math.max(m.emissive.r, m.emissive.g, m.emissive.b) : 0;
      const hasEmissive = rad > 0;
      const colabAtlas = o.userData?.colab_atlas || '';
      batchMat = getMergedSolidMaterial(m, hasEmissive, colabAtlas);
      const count = g.attributes.position.count;
      const col = new Float32Array(count * 3);
      const pbr = new Float32Array(count * 2);
      const existingCol = m.vertexColors && g.attributes.color ? g.attributes.color : null;
      const { r, g: cg, b } = m.color;
      const rough = m.roughness, met = m.metalness;
      for (let i = 0; i < count; i++) {
        if (existingCol) {
          col[3 * i] = r * existingCol.getX(i);
          col[3 * i + 1] = cg * existingCol.getY(i);
          col[3 * i + 2] = b * existingCol.getZ(i);
        } else {
          col[3 * i] = r; col[3 * i + 1] = cg; col[3 * i + 2] = b;
        }
        pbr[2 * i] = rough;
        pbr[2 * i + 1] = met;
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setAttribute('aPbr', new THREE.BufferAttribute(pbr, 2));
      if (hasEmissive) {
        const emi = new Float32Array(count * 3);
        const er = m.emissive.r * m.emissiveIntensity,
          eg = m.emissive.g * m.emissiveIntensity,
          eb = m.emissive.b * m.emissiveIntensity;
        for (let i = 0; i < count; i++) {
          emi[3 * i] = er; emi[3 * i + 1] = eg; emi[3 * i + 2] = eb;
        }
        g.setAttribute('aEmissive', new THREE.BufferAttribute(emi, 3));
      }
    }
    return { g, batchMat };
  }
  function flushBatches(batchMap, { onMesh } = {}) {
    for (const bucket of batchMap.values()) {
      const { m, tier, cloudClass, hasIdx, hasNonIdx } = bucket;
      let { gs } = bucket;
      const castsShadow = tier === 'macro' && !m.transparent && !m.userData.pavementReceiver;
      if (hasIdx && hasNonIdx) {
        gs = gs.map((g) => {
          if (!g.index) return g;
          const ni = g.toNonIndexed();
          g.dispose();
          return ni;
        });
      }
      const merged = gs.length === 1 ? gs[0] : mergeGeometries(gs, false);
      for (const geometry of merged ? [merged] : gs) {
        geometry.computeBoundingSphere();
        const ob = new THREE.Mesh(geometry, m);
        ob.matrixAutoUpdate = false;
        ob.castShadow = castsShadow;
        ob.receiveShadow = true;
        ob.userData.detailTier = tier;
        ob.userData.cloudClass = cloudClass;
        scene.add(ob);
        onMesh?.(ob);
      }
      if (merged && gs.length > 1) for (const g of gs) g.dispose();
    }
  }
  const deferMicro = !filmMode;
  const deferredMicroEntries = [];
  const batches = new Map(),
    others = [];
  const batchBox = new THREE.Box3(),
    batchSize = new THREE.Vector3(),
    batchCenter = new THREE.Vector3();
  asset.scene.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    const materials = [o.material].flat();
    for (const material of materials) tagMirrorFlags(material);
    const name = [o.name, ...materials.map(m => m.name)].join(' ');
    let cloudName = name;
    for (let p = o.parent; p && p !== asset.scene; p = p.parent) cloudName += ' ' + p.name;
    const pavement = materials.some(m => m.userData.pavementReceiver);
    if (o.isInstancedMesh) {
      if (!o.boundingBox) o.computeBoundingBox();
    } else if (!o.geometry.boundingBox) {
      o.geometry.computeBoundingBox();
    }
    batchBox.copy(o.boundingBox ?? o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    batchBox.getSize(batchSize);
    batchBox.getCenter(batchCenter);
    const protect = pavement || MACRO_DETAIL.test(name) || materials.some(m => m.userData.landmarkEmitter);
    const small = Math.max(batchSize.x, batchSize.y, batchSize.z) < 4.2 && batchSize.y < 5.5;
    const tier = !protect && (small || MICRO_DETAIL.test(name)) ? 'micro' : 'macro';
    const cloudClass = classifyCloudSurface(cloudName, batchBox, pavement);
    o.userData.detailTier = tier;
    o.userData.cloudClass = cloudClass;
    if (Array.isArray(o.material) || o.isInstancedMesh || o.isSkinnedMesh) {
      others.push(o);
      return;
    }
    const m = o.material;
    const zone =
      tier === 'micro'
        ? `${Math.floor(batchCenter.x / 130)},${Math.floor(batchCenter.z / 130)}`
        : Math.max(batchSize.x, batchSize.z) > 550
        ? 'global'
        : batchCenter.z < -250
          ? 'north'
          : batchCenter.z > 350
            ? 'south'
            : 'mid';

    if (deferMicro && tier === 'micro') {
      deferredMicroEntries.push({ o, m, zone, tier, cloudClass, matrixWorld: o.matrixWorld.clone() });
      return;
    }
    const { g, batchMat } = buildBatchedEntryGeometry(o, m, o.matrixWorld);
    const key = [zone, tier, cloudClass, batchMat.uuid, Object.keys(g.attributes).sort().join(',')].join('|');
    if (!batches.has(key)) batches.set(key, { m: batchMat, gs: [], tier, cloudClass, hasIdx: false, hasNonIdx: false });
    const bucket = batches.get(key);
    if (g.index) bucket.hasIdx = true;
    else bucket.hasNonIdx = true;
    bucket.gs.push(g);
  });
  flushBatches(batches);
  for (const o of others) {
    scene.attach(o);
    const ms = [o.material].flat();
    o.castShadow = o.userData.detailTier === 'macro' && ms.some((m) => !m.transparent && !m.userData.pavementReceiver);
    o.receiveShadow = true;
  }
  renderer.shadowMap.needsUpdate = true;
  // Free redundant CPU vertex attributes on asset.scene geometries kept only for picking/grounding.
  {
    const activeGeometries = new Set();
    scene.traverse((o) => { if (o.isMesh && o.geometry) activeGeometries.add(o.geometry); });
    for (const entry of deferredMicroEntries) {
      if (entry.o.geometry) activeGeometries.add(entry.o.geometry);
    }
    asset.scene.traverse((o) => {
      if (!o.isMesh || !o.geometry || activeGeometries.has(o.geometry)) return;
      const attrs = o.geometry.attributes;
      for (const name of Object.keys(attrs)) {
        if (name !== 'position') o.geometry.deleteAttribute(name);
      }
    });
  }
  let selected = 'north',
    lastLabel = '',
    playStart = null,
    move = null,
    dirty = true,
    external = false;
  let prevRender = 0;
  let opsController, opsOverlay, pointCloud, streetGuide;
  const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const prepared = new Set();
  const microMeshes = [];
  function bindSingleMaterial(material) {
    if (!material || prepared.has(material)) return;
    prepared.add(material);
    for (const map of [material.map, material.roughnessMap, material.normalMap, material.bumpMap, material.emissiveMap, material.aoMap, material.lightMap]) {
      if (map?.isTexture && !map.isRenderTargetTexture) map.anisotropy = maxAnisotropy;
    }
    atmosphere.bind(material);
  }
  function updateMicroVisibility(altitude, forceFullDetail) {
    for (const { object, sphere, visible } of microMeshes) {
      const nearby = altitude > 50 || sphere.center.distanceToSquared(camera.position) < (260 + sphere.radius) ** 2;
      const show = visible && (forceFullDetail || (altitude < 110 && nearby));
      if (object.visible !== show) object.visible = show;
    }
  }
  function prepareSceneObject(root, { trackMicro = false } = {}) {
    if (!root) return;
    root.traverse((object) => {
      if (!object.isMesh) return;
      if (trackMicro && object.userData.detailTier === 'micro') {
        const source = object.isInstancedMesh ? object : object.geometry;
        if (!source.boundingSphere) source.computeBoundingSphere();
        const sphere = source.boundingSphere.clone().applyMatrix4(object.matrixWorld);
        microMeshes.push({ object, sphere, visible: object.visible });
      }
      for (const material of [object.material].flat()) {
        bindSingleMaterial(material);
      }
    });
  }
  prepareEntranceProbes(scene);
  const streetLife = await makeStreetLife(scene, bytesAsync, asset, heroPromise, {
    lazyDetail: !filmMode,
    groundCandidates,
    onHydrated(added) {
      for (const obj of added) prepareSceneObject(obj);
      dirty = true;
    },
  });
  scene.updateMatrixWorld(true);
  prepareSceneObject(scene, { trackMicro: true });
  const weather = createWeather(scene, washers, rainCoverUniforms(THREE, scene));
  const rainCover = [];
  let rainCoverCollected = false, weatherCoverReady = false;
  function ensureRainCoverList() {
    if (rainCoverCollected) return rainCover;
    rainCoverCollected = true;
    scene.traverse((o) => {
      if (!o.isMesh || !o.visible || o.userData.detailTier !== 'macro') return;
      const ms = [o.material].flat();
      if (ms.every((m) => m.blending === THREE.AdditiveBlending)) return;
      // Tree canopies would leave blotchy dry patches; only built roofs, arcades and canopies shelter.
      if (ms.every((m) => /树|叶|tree|leaf|foliage|灌木|plant/i.test(m.name || ''))) return;
      rainCover.push(o);
    });
    return rainCover;
  }
  function ensureWeatherCover() {
    if (weatherCoverReady) return;
    weatherCoverReady = true;
    ensureRainCoverList();
    weather.setCoverage(renderer, rainCover);
    dirty = true;
  }
  let microBatchesReady = !deferMicro;
  function ensureMicroBatches() {
    if (microBatchesReady) return;
    microBatchesReady = true;
    if (!deferredMicroEntries.length) return;
    const microBatches = new Map();
    const strippedCandidates = [];
    for (const { o, m, zone, tier, cloudClass, matrixWorld } of deferredMicroEntries) {
      if (o.geometry) strippedCandidates.push(o.geometry);
      const { g, batchMat } = buildBatchedEntryGeometry(o, m, matrixWorld);
      const key = [zone, tier, cloudClass, batchMat.uuid, Object.keys(g.attributes).sort().join(',')].join('|');
      if (!microBatches.has(key)) microBatches.set(key, { m: batchMat, gs: [], tier, cloudClass, hasIdx: false, hasNonIdx: false });
      const bucket = microBatches.get(key);
      if (g.index) bucket.hasIdx = true;
      else bucket.hasNonIdx = true;
      bucket.gs.push(g);
    }
    const altitude = camera.position.y;
    const forceFullDetail = filmMode || external;
    flushBatches(microBatches, {
      onMesh(ob) {
        prepareSceneObject(ob, { trackMicro: true });
        const sphere = ob.geometry.boundingSphere;
        const nearby = altitude > 50 || sphere.center.distanceToSquared(camera.position) < (260 + sphere.radius) ** 2;
        ob.visible = forceFullDetail || (altitude < 110 && nearby);
      },
    });
    const activeGeometries = new Set();
    scene.traverse((o) => { if (o.isMesh && o.geometry) activeGeometries.add(o.geometry); });
    for (const geo of strippedCandidates) {
      if (activeGeometries.has(geo)) continue;
      const attrs = geo.attributes;
      for (const name of Object.keys(attrs)) {
        if (name !== 'position') geo.deleteAttribute(name);
      }
    }
    deferredMicroEntries.length = 0;
    if (forceFullDetail || altitude < 110) dirty = true;
  }
  let roadFurnitureReady = !deferMicro;
  function ensureRoadFurniture() {
    if (roadFurnitureReady) return;
    roadFurnitureReady = true;
    setRoadLights.buildFurniture((group) => {
      group.updateMatrixWorld(true);
      prepareSceneObject(group, { trackMicro: true });
      updateMicroVisibility(camera.position.y, filmMode || external);
      if (filmMode || external || camera.position.y < 110) dirty = true;
    });
  }
  const guideObstructors = [];
  let guideObstructorsReady = false;
  function isDescendantOf(obj, root) {
    for (let cur = obj; cur; cur = cur.parent) {
      if (cur === root) return true;
    }
    return false;
  }
  function ensureGuideObstructors() {
    if (guideObstructorsReady) return guideObstructors;
    guideObstructorsReady = true;
    const box = new THREE.Box3();
    const skipName = /树|叶|tree|leaf|foliage|灌木|plant|car|auto|ferrari|sedan|wheel|person|walker|pedestrian|ground|road|curb|floor|plaza|water|puddle|wet/i;
    scene.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh) return;
      if (!o.visible && o.userData?.detailTier !== 'micro') return;
      if (storefronts?.root && isDescendantOf(o, storefronts.root)) return;
      const ms = [o.material].flat();
      if (ms.every((m) => m.blending === THREE.AdditiveBlending || m.userData?.pavementReceiver)) return;
      if (skipName.test(o.name || '') || ms.every((m) => skipName.test(m.name || ''))) return;
      const g = o.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      box.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
      if (box.max.y - box.min.y > 1.5) guideObstructors.push(o);
    });
    if (storefronts?.root && !guideObstructors.includes(storefronts.root)) {
      guideObstructors.push(storefronts.root);
    }
    return guideObstructors;
  }
  function wireContextRoots(added) {
    if (!added?.length) return;
    for (const root of added) {
      root.traverse((obj) => {
        if (!obj.isMesh) return;
        for (const mat of [obj.material].flat()) {
          for (const tex of [mat?.map, mat?.emissiveMap]) {
            const img = tex?.image;
            if (img && img.complete === false && typeof img.addEventListener === 'function') {
              img.addEventListener('load', () => { dirty = true; }, { once: true });
            }
          }
        }
      });
    }
    dirty = true;
  }
  let contextReady = false;
  function ensureContext() {
    if (contextReady) return;
    contextReady = true;
    wireContextRoots(atmosphere.initContext(wireContextRoots));
  }
  let probeStepper = null, guomaoProbeDone = false, entranceProbeDone = false, probesReady = false;
  function ensureProbeStepper() {
    return (probeStepper ??= createEntranceProbeStepper(THREE, renderer, scene, {
      pmremGenerator: atmosphere.getPMREMGenerator(),
    }));
  }
  function ensureGuomaoProbe() {
    if (guomaoProbeDone) return;
    guomaoProbeDone = true;
    const guomao = ensureProbeStepper().bakeGuomao();
    atmosphere.setEntrance({ guomao }, { done: entranceProbeDone });
    if (filmMode || external || camera.position.y < 110) dirty = true;
  }
  function ensureEntranceProbe() {
    if (entranceProbeDone) return;
    entranceProbeDone = true;
    const entrance = ensureProbeStepper().bakeEntrance();
    atmosphere.setEntrance({ entrance }, { done: true });
    probesReady = true;
    dirty = true;
  }
  function ensureProbes() {
    if (probesReady) return;
    ensureGuomaoProbe();
    ensureEntranceProbe();
  }
  let plantsReady = false, setTreeLights = null;
  function ensurePlants() {
    if (plantsReady) return;
    plantsReady = true;
    const startIndex = scene.children.length;
    setTreeLights = addPlants(THREE, scene, asset);
    for (let i = startIndex; i < scene.children.length; i++) {
      const child = scene.children[i];
      child.updateMatrixWorld(true);
      prepareSceneObject(child, { trackMicro: true });
      if (pickBoundsReady && child.name === '行道树 · 石材树池') {
        child.traverseVisible(collectPickBounds);
      }
    }
    updateMicroVisibility(camera.position.y, filmMode || external);
    setTreeLights(atmosphere.night.value);
    if (filmMode || external || camera.position.y < 110) dirty = true;
  }
  let storefronts = null, storefrontStepper = null, storefrontsDone = false;
  function attachStorefrontsObstructor() {
    if (!storefronts || !guideObstructorsReady) return;
    if (streetGuide) {
      if (typeof streetGuide.addObstructor === 'function') {
        streetGuide.addObstructor(storefronts.root);
      } else if (!guideObstructors.includes(storefronts.root)) {
        guideObstructors.push(storefronts.root);
      }
    } else if (!guideObstructors.includes(storefronts.root)) {
      guideObstructors.push(storefronts.root);
    }
  }
  function stepStorefronts(maxStores = 2) {
    void ensureStorefrontTextureLoaded?.();
    if (storefrontsDone) return true;
    if (!storefrontStepper) {
      storefrontStepper = createStorefrontsStepper(THREE, scene, {
        sampleGroundY: sampleGlbGroundY,
        onTextureReady: () => { dirty = true; },
        onStoreAdded: (group) => prepareSceneObject(group),
      });
      storefronts = storefrontStepper.storefronts;
      prepareSceneObject(storefronts.root);
      attachStorefrontsObstructor();
      const forceFullDetail = filmMode || external;
      storefronts.root.visible = forceFullDetail || camera.position.y - 0.8 <= 145;
    }
    storefrontsDone = maxStores === Infinity
      ? (storefrontStepper.finish(), true)
      : storefrontStepper.step(maxStores);
    if (storefronts.root.visible) dirty = true;
    return storefrontsDone;
  }
  function ensureStorefronts() {
    stepStorefronts(Infinity);
    return storefronts;
  }
  let pedestriansReady = !filmMode ? false : streetLife.isPedestriansReady();
  function ensurePedestrians() {
    if (pedestriansReady) return;
    pedestriansReady = true;
    streetLife.hydratePedestrians();
    dirty = true;
  }
  let heroSyncPromise = null;
  function ensureHero() {
    if (heroSyncPromise) return heroSyncPromise;
    heroSyncPromise = streetLife.hydrateHero().finally(releaseDracoCache);
    return heroSyncPromise;
  }
  let wet = null;
  function ensureWet() {
    if (wet) return wet;
    ensureMicroBatches();
    setRoadLights.upgradeSurfaces(scene, bindSingleMaterial, Infinity);
    ensureRoadFurniture();
    ensureContext();
    ensurePlants();
    ensurePedestrians();
    wet = createWetReflections(THREE, scene, renderer, filmMode);
    dirty = true;
    return wet;
  }
  let streetDetailSynced = false;
  function ensureStreetDetailSync() {
    if (streetDetailSynced) return;
    streetDetailSynced = true;
    ensureMicroBatches();
    setRoadLights.upgradeSurfaces(scene, bindSingleMaterial, Infinity);
    ensureRoadFurniture();
    ensureContext();
    ensurePlants();
    ensureStorefronts();
    void ensureStorefrontTextureLoaded?.();
    ensurePedestrians();
    ensureProbes();
    ensureWeatherCover();
    ensureWet();
    ensurePickBounds();
    void ensureHero();
  }
  async function ensureStreetDetail() {
    wireContextRoots(await atmosphere.initContextAsync());
    contextReady = true;
    ensureStreetDetailSync();
    await ensureHero();
  }
  const timeControl=transition([2]), weatherControl=transition(weatherPresets.wet);
  const fogColors=[0xa3bfd5,0xb68e8a,0x364665,0x1d2942].map(hex=>new THREE.Color(hex));
  const sunRange=lightDirection.length();
  let lastTimeKey=2, lastFogTimeKey=2, targetTimeKey=2;
  let wetness=1, drizzle=0, snow=0, primingWeather=true, weatherKey='wet';
  function updateEnvironment(now) {
    const [key]=timeControl.sample(now);
    const state=weatherControl.sample(now);
    if(key!==lastTimeKey || state[3]!==snow){
      const i=Math.floor(key),j=Math.min(i+1,3),f=key-i;
      const a=times[i],b=times[j],mix=THREE.MathUtils.lerp;
      if (key!==lastTimeKey) atmosphere.setTime(key);
      lightDirection.copy(atmosphere.direction).multiplyScalar(sunRange);
      sun.position.copy(sun.target.position).add(lightDirection);
      if(key!==lastTimeKey && Number.isInteger(key)) shadowDirection.set(0,0,0);
      sun.color.copy(a.sun).lerp(b.sun,f);sun.intensity=mix(a.sunlight,b.sunlight,f)*(1-.69*state[3]);
      hemisphere.color.copy(a.hemi).lerp(b.hemi,f);hemisphere.groundColor.copy(a.ground).lerp(b.ground,f);
      hemisphere.intensity=mix(a.skylight,b.skylight,f)+.18*state[3];rim.intensity=mix(a.rim,b.rim,f);
      setRoadLights(atmosphere.night.value);
      setTreeLights?.(atmosphere.night.value);
      lastTimeKey=key;
    }
    if (key !== lastFogTimeKey) {
      const i = Math.floor(key);
      scene.fog.color.copy(fogColors[i]).lerp(fogColors[Math.min(i + 1, 3)], key - i);
      lastFogTimeKey = key;
    }
    wetness=state[0]; drizzle=state[1]; snow=state[3];
    atmosphere.setSnow(snow);
    scene.fog.density=.00034*state[2];
  }
  for(const group of document.querySelectorAll('.env-group')){
    group.addEventListener('click',event=>{
      const button=event.target.closest('button');
      if(!button || button.getAttribute('aria-pressed')==='true')return;
      const now=performance.now();
      // The Ops popover owns these buttons when its simulation clock is running.
      if (!filmMode && group.closest('#opsEnvPopover')) return;
      if(button.dataset.time!==undefined) {
        targetTimeKey = Number(button.dataset.time);
        timeControl.select([targetTimeKey],now);
      }
      else {
        weatherKey=button.dataset.weather;
        weatherControl.select(weatherPresets[weatherKey],now);
        ensureWeatherCover();
        if(selected==='bankReflection'){ lastLabel='';label(selected); }
      }
      for(const option of group.children) option.setAttribute('aria-pressed',String(option===button));
      external=false; liveClock=now; dirty=true;
    });
  }
  const { composer, renderPass, scanPass, ao, bloom } = buildPipeline(renderer, scene, camera);
  const profile = new URLSearchParams(location.search).has('profile');
  if (profile) {
    renderer.info.autoReset = false;
    window.twinBench = {
      frames: [],
      get renderer() {
        return renderer
          .getContext()
          .getParameter(renderer.getContext().RENDERER);
      },
      get renderScale() { return composer.renderTarget1.width / renderer.domElement.width; },
      get mode() { return !renderPass.enabled ? 'pointcloud' : scanPass.enabled ? 'sweep' : 'cinema'; },
      loadMs: null,
      get environment() { return {time:lastTimeKey,night:atmosphere.night.value,wet:wetness,rain:drizzle,snow,flakes:weather.snowCount,density:scene.fog.density,mirror:wet?.mix ?? 0,captures:wet?.captures ?? 0,drops:weather.count,programs:renderer.info.programs.length}; },
      ao,
      bloom,
      weather,
      // Debug: first sheltering surface above a world point, and the camera pose.
      probeShelter(x, y, z) {
        ensureRainCoverList();
        const hit = new THREE.Raycaster(new THREE.Vector3(x, y, z), new THREE.Vector3(0, 1, 0)).intersectObjects(rainCover, false)[0];
        return hit ? { y: +hit.point.y.toFixed(2), name: hit.object.name || hit.object.material?.name } : null;
      },
      get cameraPose() { return camera.position.toArray().map(v => +v.toFixed(2)); },
    };
  }
  const pins = [
    ['north', [133, 183, -579]],
    ['south', [155, 82, 552]],
    ['bank', [307.5, 59.82, -705.54]],
  ].map(([id, pt]) => {
    const el = byId('pin-' + id);
    el.onclick = () => preset(id);
    return { id, el, p: vec(pt) };
  });
  const fullAO = ao.blendIntensity;
  let aoTarget = fullAO, lastAOTime = performance.now(), scaleTarget = 1, currentScale = 1;
  const pinPosTmp = new THREE.Vector3();
  let opsVisible = true;
  function draw() {
    if (profile) renderer.info.reset();
    const now=performance.now();
    updateEnvironment(now);
    const night=atmosphere.night.value;
    const altitude = camera.position.y;
    const forceFullDetail = filmMode || external;
    if (!streetDetailSynced && (forceFullDetail || altitude < 180)) {
      ensureStreetDetailSync();
    }
    if (!heroSyncPromise && (forceFullDetail || altitude < 120)) {
      void ensureHero();
    }
    const cloudMode = forceFullDetail ? 'off'
      : pointCloud?.isFullyActive() ? 'direct' : pointCloud?.isSweeping() ? 'sweep' : 'off';
    if (storefronts) {
      storefronts.root.visible = cloudMode === 'off' && (forceFullDetail || altitude - 0.8 <= 145);
      if (storefronts.root.visible) {
        storefronts.update(now / 1000, camera.position, { maxDist: 320, isFullDetail: forceFullDetail });
      }
    }
    updateMicroVisibility(altitude, forceFullDetail);
    streetLife.update(streetTime, night, wetness, drizzle, camera.position, forceFullDetail);
    updateLandmarks(streetTime,night);
    updateColabGI(night);
    atmosphere.update(camera);
    // At aerial distance the road, paint and reflection layers are centimetres apart.
    // Tighten depth precision only once the viewer has cleared the tallest core roof.
    const nearest=Math.min(24,Math.max(.025,Math.min(.32,lastRange/1050),(altitude-210)*.037));
    const targetFar = forceFullDetail ? 26000 : altitude < 35 ? 4200 : altitude < 140 ? 9500 : 18000;
    if (Math.abs(camera.near - nearest) > .002 || Math.abs(camera.far - targetFar) > 500) {
      camera.near = nearest;
      camera.far = targetFar;
      camera.updateProjectionMatrix();
    }
    renderer.toneMappingExposure=1.02+.25*THREE.MathUtils.smoothstep(altitude,180,800);
    camera.updateMatrixWorld();
    const blend=1-Math.exp(-Math.min(80,now-lastAOTime)/95);
    lastAOTime=now;
    ao.blendIntensity=external ? fullAO : THREE.MathUtils.lerp(ao.blendIntensity,aoTarget,blend);
    if(Math.abs(ao.blendIntensity-aoTarget)<.002) ao.blendIntensity=aoTarget;
    ao.enabled = altitude < 135 && ao.blendIntensity > .002 &&
      (forceFullDetail || !pointCloud?.isEffectivelyActive());
    scanPass.setState({ mode: cloudMode, pointCloud, camera });
    if (cloudMode !== 'direct') {
      updateShadows();
      const weatherTime = external || playStart !== null ? streetTime : now / 1000;
      const aerial = altitude > 120 || cloudMode === 'sweep';
      const flakes = cloudMode === 'sweep' ? 0 : snow * (1-.68*THREE.MathUtils.smoothstep(altitude,125,300));
      weather.update(weatherTime, aerial ? 0 : drizzle, night, primingWeather && !aerial, flakes);
      wet?.update(camera, streetTime, streetLife.vehiclePoses, wetness, drizzle, night, weatherTime);
    }
    for (const { id, el, p } of pins) {
      el.hidden = selected !== 'all';
      if (el.hidden) continue;
      pinPosTmp.copy(p).project(camera);
      const x = ((pinPosTmp.x + 1) * innerWidth) / 2,
        y = ((1 - pinPosTmp.y) * innerHeight) / 2;
      el.hidden =
        pinPosTmp.z < -1 ||
        pinPosTmp.z > 1 ||
        x < 14 ||
        x > innerWidth - 14 ||
        y < 35 ||
        y > innerHeight - 40;
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      el.classList.toggle('label-left', id === 'north' || (id === 'south' && x > innerWidth * .64));
    }
    if (opsOverlay) {
      const visible = !document.body.classList.contains('ops-clean');
      if (visible !== opsVisible) {
        opsVisible = visible;
        opsOverlay.setVisible(visible);
      }
      const guide = streetGuide.getProgressState();
      opsOverlay.update(now / 1000, innerWidth, innerHeight, guide.active || guide.arrived);
    }
    composer.render();
    primingWeather=false;
    if (profile) {
      const frames = window.twinBench.frames;
      frames.push([
        performance.now(),
        renderer.info.render.calls,
        renderer.info.render.triangles,
      ]);
      if (frames.length > 2400) frames.shift();
    }
  }

  const reduceMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches;
  function setLivePose(p) {
    if (camera.fov !== p.fov) {
      camera.fov = p.fov;
      camera.updateProjectionMatrix();
    }
    camera.position.copy(p.eye);
    lookReference.copy(p.aim);
    camera.lookAt(p.aim);
    lastRange = camera.position.distanceTo(p.aim);
    dirty = true;
  }
  function label(id) {
    if (lastLabel === id) return;
    lastLabel = id;
    const d =
      id === 'free'
        ? { title: '花园路商圈', desc: '' }
        : id === 'drive'
          ? { title: '花园路', desc: '正弘城东侧 · 沿街视角' }
          : viewports[id];
    const courtyard = id === 'bankReflection' && weatherKey !== 'wet';
    const courtyardTitle = { clear: '街角前庭', drizzle: '细雨倒影', snow: '雪中前庭' };
    byId('name').textContent = courtyard ? '交行钟楼 · ' + courtyardTitle[weatherKey] : d.title;
    byId('desc').textContent = courtyard && weatherKey !== 'drizzle' ? '花园路与东风路 · 柱廊与四面钟' : d.desc;
    for (const k of Object.keys(viewports))
      byId(k).setAttribute('aria-pressed', String(k === id));
  }
  function stop() {
    playStart = null;
    external = false;
    move = null;
    liveClock = performance.now();
    byId('playText').textContent = '播放巡游';
    byId('playIcon').setAttribute('d', 'M2 1l9 5-9 5z');
    byId('line').hidden = true;
  }
  function preset(key, animate = true) {
    stop();
    selected = key;
    label(key);
    byId('jumps').open = false;
    if (key !== 'all') ensureStreetDetailSync();
    const v = viewports[key];
    const p = pose(key, vec(v.eye), vec(v.aim), v.fov, false);
    if (!animate || reduceMotion) {
      setLivePose(p);
      return;
    }
    const far =
      camera.position.distanceTo(p.eye) > 520 ||
      key === 'corner' ||
      (key === 'south' && camera.position.y < 20);
    if (far && byId('canvas').animate) {
      byId('canvas').animate([{ opacity: 0.3 }, { opacity: 1 }], {
        duration: 260,
        easing: 'ease-out',
      });
      setLivePose(p);
      return;
    }
    transitionToPose(p);
  }
  function transitionToPose(p, duration = 1200) {
    if (reduceMotion) {
      setLivePose(p);
      return;
    }
    move = {
      start: performance.now(),
      fromEye: camera.position.clone(),
      fromAim: lookReference.clone(),
      fromFov: camera.fov,
      duration,
      ...p,
    };
  }
  function render(t) {
    if (!window.modelReady) return;
    ensureStreetDetailSync();
    const time = THREE.MathUtils.clamp(t, 0, filmDuration);
    streetTime = time;
    const path = filmPose(time);
    if (path.id === 'drive') {
      const [x, z] = streetLife.track(time);
      const portrait = THREE.MathUtils.smoothstep(
        1 - innerWidth / innerHeight,
        0,
        0.55,
      );
      path.eye.set(x + 4.2, 3.09 + portrait * 0.8, z - 7.8 - portrait * 3);
      path.aim.set(x - 3.4, 2.94, z + 3.0);
    }
    selected = path.id;
    label(selected);
    setLivePose(path);
    byId('line').hidden = filmMode;
    byId('line').style.width = (100 * time) / filmDuration + '%';
    draw();
    dirty = false;
  }
  function size() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false);
    const pixelRatio = Math.min(devicePixelRatio, 2) * currentScale;
    composer.setPixelRatio(pixelRatio);
    composer.setSize(innerWidth, innerHeight);
    pointCloud?.setRenderQuality({ pixelRatio });
    dirty = true;
    if (external && window.modelReady) {
      render(streetTime);
    } else if (playStart !== null) {
      render((performance.now()-playStart)/1000);
    } else if (!initialized) {
      preset(filmMode ? 'north' : 'all', false);
      initialized = true;
    } else {
      const v = viewports[selected];
      if (v) {
        move=null;
        setLivePose(pose(selected,vec(v.eye),vec(v.aim),v.fov,false));
      }
      if (firstFrameReady) draw();
    }
  }
  // Movement is derived from the camera pose. A surface picked on mouse-down exists only for that gesture.
  const picker = new THREE.Raycaster();
  const pickBounds=[], partTransform=new THREE.Matrix4(), extent=new THREE.Vector3();
  let pickBoundsReady = false;
  function collectPickBounds(o) {
    if(!o.isMesh || [o.material].flat().every(m=>m.transparent)) return;
    if(!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const box=o.geometry.boundingBox;
    const road=[o.material].flat().some(m=>/^(?:road|artery|bridge)(?:$| ·)/.test(m.name));
    for(let i=0;i<(o.isInstancedMesh?o.count:1);i++){
      if(o.isInstancedMesh) {
        o.getMatrixAt(i,partTransform);
        partTransform.premultiply(o.matrixWorld);
      } else partTransform.copy(o.matrixWorld);
      const worldBox = box.clone().applyMatrix4(partTransform);
      worldBox.getSize(extent);
      if(Math.max(extent.x,extent.z)>235 && !road && !/研究范围|高架|桥面/.test(o.name)) continue;
      pickBounds.push({box,worldBox,world:partTransform.clone(),inverse:partTransform.clone().invert(),mesh:o});
    }
  }
  function ensurePickBounds() {
    if (pickBoundsReady) return;
    pickBoundsReady = true;
    asset.scene.traverseVisible(collectPickBounds);
    for (const o of others) collectPickBounds(o);
    scene.getObjectByName('行道树 · 石材树池')?.traverseVisible(collectPickBounds);
  }
  const normalMatrix=new THREE.Matrix3();
  const localRay=new THREE.Ray(), pickPoint=new THREE.Vector3(), boxHits=[];
  const precisionMesh=new THREE.Mesh(), hits=[], surfaceNormal=new THREE.Vector3();
  const carBox=new THREE.Box3(), carTransform=new THREE.Object3D(), carInverse=new THREE.Matrix4();
  let handling = null,
    lastRange = 48,
    initialized = false,
    firstFrameReady = false;
  const upAxis = new THREE.Vector3(0, 1, 0);
  const groundPoint = new THREE.Vector3(), gestureAnchor = new THREE.Vector3(), eyeDirection = new THREE.Vector3();
  const gesturePlane = new THREE.Plane();
  function cast(x, y) {
    const rect = canvas.getBoundingClientRect();
    camera.updateMatrixWorld();
    picker.setFromCamera(
      new THREE.Vector2(
        ((x - rect.left) / rect.width) * 2 - 1,
        1 - ((y - rect.top) / rect.height) * 2,
      ),
      camera,
    );
    return picker.ray;
  }
  function groundHit(x, y) {
    ensurePickBounds();
    cast(x, y);
    let nearest=Infinity, upward=false;
    function intersect(box,world,inverse,mesh) {
      localRay.copy(picker.ray).applyMatrix4(inverse);
      if(!localRay.intersectBox(box,pickPoint)) return;
      if(mesh){
        // Several façades already have survey coordinates baked into their vertices.
        // Test the real triangles inside the local bounds, including sloping bridge decks.
        precisionMesh.geometry=mesh.geometry;
        precisionMesh.material=mesh.material;
        precisionMesh.matrixWorld.copy(world);
        hits.length=0;
        precisionMesh.raycast(picker,hits);
        for(const hit of hits){
          if(hit.distance<=.035 || hit.distance>=nearest) continue;
          nearest=hit.distance;
          upward=surfaceNormal.copy(hit.face.normal).applyNormalMatrix(normalMatrix.getNormalMatrix(world)).y>.72;
        }
      } else {
        const top=Math.abs(pickPoint.y-box.max.y)<.0001;
        const distance=pickPoint.applyMatrix4(world).distanceTo(picker.ray.origin);
        if(distance>.035 && distance<nearest){nearest=distance;upward=top;}
      }
    }
    boxHits.length=0;
    for(let i=0;i<pickBounds.length;i++){
      const entry=pickBounds[i];
      const hitPt=picker.ray.intersectBox(entry.worldBox,pickPoint);
      if(hitPt){
        const distSq=entry.worldBox.containsPoint(picker.ray.origin)?0:picker.ray.origin.distanceToSquared(hitPt);
        boxHits.push({entry,distSq});
      }
    }
    boxHits.sort((a,b)=>a.distSq-b.distSq);
    for(let i=0;i<boxHits.length;i++){
      if(boxHits[i].distSq>=nearest*nearest) break;
      const {box,world,inverse,mesh}=boxHits[i].entry;
      intersect(box,world,inverse,mesh);
    }
    for(const [x,z,heading,y,,,length] of streetLife.vehiclePoses){
      const bus=length>7,width=bus?1.16:.91;
      carBox.min.set(-width,0,-length/2);
      carBox.max.set(width,bus?3:1.55,length/2);
      carTransform.position.set(x,y,z);
      carTransform.rotation.y=heading;
      carTransform.updateMatrix();
      intersect(carBox,carTransform.matrix,carInverse.copy(carTransform.matrix).invert(),null);
    }
    return Number.isFinite(nearest)
      ? {point:picker.ray.at(nearest,groundPoint),distance:nearest,upward}
      : null;
  }
  function updateManual() {
    const referenceDistance = Math.min(600, Math.max(0.1, lastRange));
    camera.getWorldDirection(lookReference)
      .multiplyScalar(referenceDistance)
      .add(camera.position);
    const nextNear = THREE.MathUtils.clamp(
      referenceDistance / 1050,
      0.025,
      0.32,
    );
    if (Math.abs(camera.near - nextNear) > 0.002) {
      camera.near = nextNear;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    dirty = true;
  }
  function takeOver() {
    stop();
    selected = 'free';
    label('free');
    byId('jumps').open = false;
  }
  function shiftCamera(delta) {
    const next = camera.position.add(delta);
    next.y = Math.max(0.17, Math.min(8400, next.y));
    next.x = THREE.MathUtils.clamp(next.x, -10500, 10500);
    next.z = THREE.MathUtils.clamp(next.z, -10500, 10500);
    updateManual();
  }
  function anchorAt(e, kind) {
    const hit = groundHit(e.clientX, e.clientY);
    const dist = hit ? hit.distance : lastRange;
    const anchor = hit ? gestureAnchor.copy(hit.point) : picker.ray.at(dist, gestureAnchor);
    const horizontalPan = kind === 'pan' && hit?.upward && Math.abs(picker.ray.direction.y) > .19;
    const normal = horizontalPan ? upAxis : camera.getWorldDirection(eyeDirection);
    return {
      kind,
      anchor,
      plane: gesturePlane.setFromNormalAndCoplanarPoint(normal, anchor),
      dist,
      x: e.clientX,
      y: e.clientY,
      id: e.pointerId,
    };
  }
  const touches=new Map();
  function touchPair() {
    const [a,b]=touches.values();
    return {clientX:(a.clientX+b.clientX)/2,clientY:(a.clientY+b.clientY)/2,
            span:Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))};
  }
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (filmMode || e.button > 2) return;
    if(e.pointerType==='touch') {
      if(touches.size>=2 || (handling && !touches.size)) return;
      touches.set(e.pointerId,e);
      if(touches.size===2){
        const pair=touchPair();
        handling={...anchorAt(pair,'pan'),kind:'pinch',span:pair.span};
        canvas.setPointerCapture(e.pointerId);
        e.preventDefault();
        return;
      }
    } else if(handling) return;
    const kind =
      e.pointerType === 'touch' || e.button === 2 || e.shiftKey ? 'look' : e.altKey ? 'orbit' : 'pan';
    if (playStart !== null || external || move) {
      stop();
    }
    handling = anchorAt(e, kind);
    lastRange = handling.dist;
    canvas.setPointerCapture(e.pointerId);
    canvas.focus({ preventScroll: true });
    document.body.classList.add('held');
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    if(touches.has(e.pointerId)) {
      touches.set(e.pointerId,e);
      if(touches.size===2 && handling?.kind==='pinch'){
        const pair=touchPair(), h=handling;
        if(selected!=='free') takeOver();
        const distance=camera.position.distanceTo(h.anchor);
        const next=Math.max(.12,Math.min(12000,distance*h.span/pair.span));
        lastRange=next;
        shiftCamera(camera.position.clone().sub(h.anchor).setLength(next).add(h.anchor).sub(camera.position));
        const normal=camera.getWorldDirection(new THREE.Vector3());
        h.plane.setFromNormalAndCoplanarPoint(normal,h.anchor);
        const point=cast(pair.clientX,pair.clientY).intersectPlane(h.plane,new THREE.Vector3());
        if(point) shiftCamera(h.anchor.clone().sub(point));
        h.span=pair.span;
        return;
      }
    }
    if (!handling || e.pointerId !== handling.id) return;
    const h = handling,
      dx = e.clientX - h.x,
      dy = e.clientY - h.y;
    if (!dx && !dy) return;
    if (selected !== 'free') takeOver();
    if (h.kind === 'look') {
      const rot = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
      rot.y -= dx * 0.0034;
      rot.x = THREE.MathUtils.clamp(
        rot.x - dy * 0.0034,
        -Math.PI * 0.4995,
        Math.PI * 0.4995,
      );
      rot.z = 0;
      camera.quaternion.setFromEuler(rot);
      updateManual();
    } else if (h.kind === 'orbit') {
      const offset = camera.position.clone().sub(h.anchor),
        before = offset.clone();
      const spherical = new THREE.Spherical().setFromVector3(offset);
      spherical.theta -= dx * 0.005;
      spherical.phi = THREE.MathUtils.clamp(
        spherical.phi - dy * 0.005,
        0.01,
        Math.PI - 0.01,
      );
      offset.setFromSpherical(spherical);
      const qYaw = new THREE.Quaternion().setFromAxisAngle(upAxis, -dx * 0.005);
      const yawed = before.clone().applyQuaternion(qYaw);
      const qPitch = new THREE.Quaternion().setFromUnitVectors(
        yawed.normalize(),
        offset.clone().normalize(),
      );
      const newEye = h.anchor.clone().add(offset);
      if (newEye.y >= 0.17) {
        camera.position.copy(newEye);
        camera.quaternion.premultiply(qYaw).premultiply(qPitch);
        updateManual();
      }
    } else {
      const ray = cast(e.clientX, e.clientY);
      const next = ray.intersectPlane(h.plane, new THREE.Vector3());
      const span =
        (2 * h.dist * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5))) /
        canvas.clientHeight;
      if (
        next &&
        h.anchor.distanceTo(next) <
          (Math.abs(dx) + Math.abs(dy) + 1) * span * 13
      ) {
        shiftCamera(h.anchor.clone().sub(next));
      } else {
        const right = new THREE.Vector3().setFromMatrixColumn(
          camera.matrixWorld,
          0,
        );
        const top = new THREE.Vector3().setFromMatrixColumn(
          camera.matrixWorld,
          1,
        );
        shiftCamera(
          right.multiplyScalar(-dx * span).addScaledVector(top, dy * span),
        );
        h.plane.setFromNormalAndCoplanarPoint(
          camera.getWorldDirection(new THREE.Vector3()),
          h.anchor,
        );
        const fallback = cast(e.clientX, e.clientY).intersectPlane(
          h.plane,
          new THREE.Vector3(),
        );
        if (fallback) h.anchor.copy(fallback);
      }
    }
    h.x = e.clientX;
    h.y = e.clientY;
  });
  function release(e) {
    if(!e) {
      const ids=[...touches.keys()];
      touches.clear();
      for(const id of ids) if(canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    } else if(touches.delete(e.pointerId)){
      if(canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      if(touches.size){
        handling=anchorAt(touches.values().next().value,'look');
        return;
      }
    }
    if (
      !handling ||
      (e && e.pointerId !== undefined && e.pointerId !== handling.id)
    )
      return;
    const id = handling.id;
    handling = null;
    document.body.classList.remove('held');
    if (id!==undefined && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('lostpointercapture', release);
  window.addEventListener('blur', () => release());
  const lastWheelHit = { t: -Infinity, x: 0, y: 0, point: new THREE.Vector3(), hasPoint: false };
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (filmMode) return;
      e.preventDefault();
      takeOver();
      const now = performance.now();
      let d;
      if (lastWheelHit.hasPoint && now - lastWheelHit.t < 120 && Math.hypot(e.clientX - lastWheelHit.x, e.clientY - lastWheelHit.y) < 6) {
        cast(e.clientX, e.clientY);
        d = Math.max(0.055, picker.ray.origin.distanceTo(lastWheelHit.point));
      } else {
        const hit = groundHit(e.clientX, e.clientY);
        if (hit) {
          d = hit.distance;
          lastWheelHit.point.copy(hit.point);
          lastWheelHit.hasPoint = true;
        } else {
          d = Math.max(2, lastRange);
          lastWheelHit.hasPoint = false;
        }
      }
      lastWheelHit.t = now;
      lastWheelHit.x = e.clientX;
      lastWheelHit.y = e.clientY;
      const units =
        e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1;
      const change =
        d *
        (1 -
          Math.exp(
            THREE.MathUtils.clamp(e.deltaY * units * 0.00165, -1.2, 0.8),
          ));
      lastRange = Math.max(0.055, d - change);
      shiftCamera(
        picker.ray.direction
          .clone()
          .multiplyScalar(Math.min(change, Math.max(0, d - 0.055))),
      );
    },
    { passive: false },
  );
  const viewKey = 'twinflow-huayuan-user-camera-v1';
  let savedViews = [];
  try {
    const raw = JSON.parse(localStorage.getItem(viewKey) || '[]');
    if (Array.isArray(raw)) savedViews = raw.filter(validView).slice(-8);
  } catch {}
  function validView(v) {
    return (
      v &&
      Array.isArray(v.p) &&
      v.p.length === 3 &&
      Array.isArray(v.q) &&
      v.q.length === 4 &&
      [...v.p, ...v.q, v.f, v.d].every(Number.isFinite) &&
      v.f >= 12 &&
      v.f <= 135 &&
      Math.abs(Math.hypot(...v.q) - 1) < 0.03
    );
  }
  function snapshot() {
    return {
      p: camera.position.toArray(),
      q: camera.quaternion.toArray(),
      f: camera.fov,
      d: lastRange,
    };
  }
  function remember() {
    try {
      localStorage.setItem(viewKey, JSON.stringify(savedViews));
    } catch {}
  }
  function renderSaved() {
    const panel = byId('saved');
    panel.replaceChildren();
    savedViews.forEach((v, i) => {
      const row = document.createElement('div');
      row.className = 'viewRow';
      const restore = document.createElement('button');
      restore.textContent = v.label || '视角 ' + (i + 1);
      restore.onclick = () => {
        takeOver();
        if (v.p[1] < 180) ensureStreetDetailSync();
        camera.position.fromArray(v.p);
        camera.quaternion.fromArray(v.q).normalize();
        camera.fov = v.f;
        lastRange = v.d;
        camera.updateProjectionMatrix();
        updateManual();
      };
      const remove = document.createElement('button');
      remove.textContent = '×';
      remove.setAttribute('aria-label', '移除' + restore.textContent);
      remove.onclick = () => {
        savedViews.splice(i, 1);
        remember();
        renderSaved();
      };
      row.append(restore, remove);
      panel.append(row);
    });
    byId('saveView').disabled = savedViews.length >= 8;
  }
  renderSaved();
  byId('saveView').onclick = () => {
    if (savedViews.length >= 8) return;
    const n =
      Math.max(
        0,
        ...savedViews.map(
          (v) => Number(String(v.label || '').match(/\d+/)?.[0]) || 0,
        ),
      ) + 1;
    savedViews.push({ ...snapshot(), label: '视角 ' + n });
    remember();
    renderSaved();
  };
  document.addEventListener('pointerdown', (e) => {
    if (!byId('jumps').contains(e.target)) byId('jumps').open = false;
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') byId('jumps').open = false;
  });

  if (filmMode) await ensureStreetDetail();
  size();
  let opsInitialized = false;
  let cloudWarmedUp = false;
  function warmupPointCloud() {
    if (cloudWarmedUp || !pointCloud) return;
    cloudWarmedUp = true;
    ensureContext();
    try {
      pointCloud.warmup(renderer, camera, composer.readBuffer);
      scanPass.warmup(renderer, composer.writeBuffer, composer.readBuffer, camera);
    } catch (error) {
      console.warn('点云预热失败', error);
    }
  }
  if (!filmMode) {
    const { client: engineClient, initialSnapshot } = await opsBoot;
    pointCloud = createPointCloudController(scene, () => scene.children.filter(root => root !== storefronts?.root));
    opsOverlay = createOpsOverlay(scene, camera, {
      labelsLayer: byId('opsLabelsLayer'),
      leaderSvg: byId('opsLeaderSvg'),
      tagList: byId('opsTagList'),
      onSelectEntity: ({ id }) => opsController.selectEntity(id),
    });
    pointCloud.setOverlayRoot(opsOverlay.root);
    streetGuide = createStreetGuide(scene, camera, {
      isDragging: () => Boolean(handling) || selected !== 'free' || playStart !== null,
      setPose(eye, aim, fov, { smooth = false } = {}) {
        if (smooth) transitionToPose({ eye, aim, fov }, 650);
        else setLivePose({ eye, aim, fov });
      },
      releaseControl: () => { dirty = true; },
    }, { obstructors: guideObstructors });
    attachStorefrontsObstructor();
    const renderModeBtn = byId('opsRenderModeBtn');
    if (renderModeBtn) {
      renderModeBtn.addEventListener('pointerenter', warmupPointCloud, { once: true, passive: true });
      renderModeBtn.addEventListener('focus', warmupPointCloud, { once: true, passive: true });
    }
    let highlightedRoute, highlightedLabel;
    function highlightRoute(route, label, visualPoints, destinationId) {
      highlightedRoute = route;
      highlightedLabel = label;
      opsOverlay.setHighlightedRoute(route, destinationId ? { destinationId, text: label } : label, visualPoints);
      dirty = true;
    }
    function resolveGuideOptions(route, options) {
      const label = options.targetLabel ?? options.label ?? (route === highlightedRoute ? highlightedLabel : null);
      const targetStoreId = options.targetStoreId ?? route?.targetStoreId ?? label?.destinationId ??
        STORES.find(store => label === store.shortName || label === store.name)?.id;
      return {
        ...options,
        targetStoreId,
        targetLabel: label ?? STORES.find(store => store.id === targetStoreId)?.shortName ?? null,
        targetFacade: options.targetFacade ?? (targetStoreId ? getStorePose(targetStoreId) : null),
      };
    }
    opsController = createOpsController({
      engineClient,
      hooks: {
        focusWorldPoint({ x, y, z, radius, name, kind }) {
          takeOver();
          ensureStreetDetailSync();
          const span = radius * (kind === 'route' ? 1.7 : 1);
          setLivePose({
            eye: new THREE.Vector3(x + span * 0.9, y + span * 1.25, z + span * 0.8),
            aim: new THREE.Vector3(x, y, z),
            fov: 42,
          });
          byId('name').textContent = name;
          lastLabel = '';
        },
        setEnvTimeAndWeather(simSec, nextWeather) {
          const envKey = simSecToEnvKey(simSec);
          const now = performance.now();
          const selectAt = opsInitialized ? now : -1e6;
          if (envKey !== targetTimeKey) {
            targetTimeKey = envKey;
            timeControl.select([envKey], selectAt);
            for (const button of document.querySelectorAll('.env-group button[data-time]')) {
              button.setAttribute('aria-pressed', String(Number(button.dataset.time) === Math.round(envKey)));
            }
          }
          if (nextWeather !== weatherKey) {
            weatherKey = nextWeather;
            weatherControl.select(weatherPresets[weatherKey], selectAt);
            for (const button of document.querySelectorAll('.env-group button[data-weather]')) {
              button.setAttribute('aria-pressed', String(button.dataset.weather === weatherKey));
            }
            if (initialized && camera.position.y < 180) ensureWeatherCover();
            if (selected === 'bankReflection') { lastLabel = ''; label(selected); }
          }
          if (external) {
            external = false;
            liveClock = now;
          }
          dirty = true;
        },
        setPointCloudMode(enabled) {
          if (enabled) {
            ensureContext();
            warmupPointCloud();
          }
          pointCloud.setEnabled(enabled);
        },
        setForceCinema: (flag) => pointCloud.setForceCinema(flag),
        isPointCloudEffectivelyActive: () => pointCloud.isEffectivelyActive(),
        syncOverlay(payload) {
          const merchants = getMerchantPressure(payload);
          opsOverlay.syncSnapshot({ ...payload, merchants });
          pointCloud.updateHeatNodes(getHeatNodes({ ...payload, merchants }));
          dirty = true;
        },
        setSwapShowcase(showcase, active, frameCamera) {
          if (active) ensureContext();
          opsOverlay.setSwapShowcase(showcase, active);
          if (frameCamera && active && !handling) {
            takeOver();
            transitionToPose({
              eye: vec([535, 285, -300]),
              aim: vec([197, 42, -575]),
              fov: 45,
            });
          }
          dirty = true;
        },
        setHighlightedRoute: highlightRoute,
        startGuide(route, options = {}) {
          takeOver();
          ensureStreetDetailSync();
          ensureGuideObstructors();
          const guideOptions = resolveGuideOptions(route, options);
          const visualPoints = options.visualPoints ?? buildVisualGuidePoints(route, guideOptions);
          storefronts.setActiveStore(guideOptions.targetStoreId ?? null);
          highlightRoute(route, guideOptions.targetLabel, visualPoints, guideOptions.targetStoreId);
          return streetGuide.startRoute(route, {
            ...guideOptions,
            visualPoints,
            rerouteVisualPoints: options.rerouteVisualPoints ?? buildVisualGuidePoints,
          });
        },
        rerouteGuide(route, options = {}) {
          ensureStreetDetailSync();
          ensureGuideObstructors();
          const guideOptions = resolveGuideOptions(route, {
            startNodeId: streetGuide.getProgressState().currentNodeId,
            ...options,
          });
          if (!streetGuide.updateRouteFromCurrentPos(route, guideOptions)) return false;
          storefronts.setActiveStore(guideOptions.targetStoreId ?? null);
          highlightRoute(route, guideOptions.targetLabel, streetGuide.getVisualPoints(), guideOptions.targetStoreId);
          return true;
        },
        stopGuide() {
          streetGuide.stop();
          storefronts?.setActiveStore(null);
          highlightRoute(null);
        },
        setGuideSpeed: (mult) => streetGuide.setSpeedMultiplier(mult),
        setActiveStore(storeId) {
          ensureStreetDetailSync();
          storefronts.setActiveStore(storeId ?? null);
          dirty = true;
        },
        getGuideState: () => streetGuide.getProgressState(),
        setGuidePaused: (flag) => streetGuide.setPaused(flag),
        toggleGuidePause() {
          streetGuide.setPaused(!streetGuide.getProgressState().paused);
          return streetGuide.getProgressState().paused;
        },
      },
    });
    await opsController.init(initialSnapshot);
    opsInitialized = true;
  }
  window.addEventListener('pagehide', ({ persisted }) => {
    if (persisted) return;
    releaseDracoCache();
    opsController?.dispose();
    streetGuide?.dispose();
    storefronts?.dispose?.();
    opsOverlay?.dispose();
    pointCloud?.dispose();
  });
  for (const k of Object.keys(viewports)) byId(k).onclick = () => preset(k);

  byId('play').onclick = () => {
    if (playStart !== null) {
      stop();
      return;
    }
    ensureStreetDetailSync();
    move = null;
    external = false;
    playStart = performance.now();
    byId('playText').textContent = '停止巡游';
    byId('playIcon').setAttribute('d', 'M2 2h8v8H2z');
  };
  window.addEventListener('resize', size);
  let movingAt = 0, elapsed = 0, measured = 0;
  function applyComposerScale(nextScale) {
    if (nextScale === currentScale) return;
    currentScale = nextScale;
    const pixelRatio = Math.min(devicePixelRatio, 2) * currentScale;
    composer.setPixelRatio(pixelRatio);
    composer.setSize(innerWidth, innerHeight);
    pointCloud?.setRenderQuality({ pixelRatio });
    dirty = true;
  }
  function motionBudget(now, moving) {
    if (filmMode || reduceMotion || document.hidden) return;
    if (!moving) {
      elapsed = measured = 0;
      if ((aoTarget !== fullAO || scaleTarget !== 1) && now - movingAt > 260) {
        aoTarget = fullAO;
        scaleTarget = 1;
        applyComposerScale(1);
        dirty = true;
      }
      return;
    }
    const delta = now - movingAt;
    movingAt = now;
    if (delta <= 0 || delta > 80) {
      elapsed = measured = 0;
      return;
    }
    elapsed += delta;
    if (++measured < 22) return;
    const avg = elapsed / measured;
    if (avg > 28 && aoTarget === 0) scaleTarget = 0.8;
    else if (avg > 17.8) aoTarget = 0;
    applyComposerScale(scaleTarget);
    elapsed = measured = 0;
  }
  function updateOps(now, dt) {
    if (!opsController) return;
    opsController.tick(dt);
    const wasMoving = streetGuide.isActive() || pointCloud.isSweeping();
    streetGuide.update(dt);
    pointCloud.update(now / 1000, camera);
    if (wasMoving || pointCloud.isSweeping()) dirty = true;
  }
  let lastOpsNow = performance.now();
  let idleDeadline = 0;
  const minInterval = 41;
  const transitionPose = { eye: new THREE.Vector3(), aim: new THREE.Vector3(), fov: camera.fov };
  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.1, Math.max(0, (now - lastOpsNow) / 1000));
    lastOpsNow = now;
    if (external) return;
    if (playStart !== null) {
      motionBudget(now, true);
      if (!document.hidden) updateOps(now, dt);
      const t = (now - playStart) / 1000;
      if (t >= filmDuration) {
        render(filmDuration);
        stop();
        return;
      }
      render(t);
      return;
    }
    if (move) {
      const t = THREE.MathUtils.clamp((now - move.start) / move.duration, 0, 1);
      const s = t * t * (3 - 2 * t);
      transitionPose.eye.lerpVectors(move.fromEye, move.eye, s);
      transitionPose.aim.lerpVectors(move.fromAim, move.aim, s);
      transitionPose.fov = THREE.MathUtils.lerp(move.fromFov, move.fov, s);
      setLivePose(transitionPose);
      if (t >= 1) move = null;
    }
    if (document.hidden) {
      liveClock = now;
      return;
    }
    updateOps(now, dt);
    if (!reduceMotion) {
      // Keep traffic and media in real time even during an uninterrupted drag.
      streetTime += Math.max(0, Math.min((now - liveClock) / 1000, 0.25));
      liveClock = now;
    }
    const moving = handling || move || timeControl.active(now) || weatherControl.active(now) ||
      streetGuide?.isActive() || pointCloud?.isSweeping();
    motionBudget(now, moving);
    // Sample the settling frame even after the transition deadline or in reduced-motion mode.
    const environmentMoving = timeControl.active(prevRender) || weatherControl.active(prevRender);
    if (moving || (now >= idleDeadline && (dirty || !reduceMotion || environmentMoving))) {
      draw();
      prevRender = now;
      dirty = false;
      // Keep the idle phase across display refreshes so a 60 Hz panel averages 24 Hz.
      idleDeadline = moving || now - idleDeadline > minInterval ? now + minInterval : idleDeadline + minInterval;
    }
  }
  function compileSceneObjectAsync(targetObject) {
    if (typeof renderer.compileAsync !== 'function' || !targetObject) return Promise.resolve();
    const prevTarget = renderer.getRenderTarget();
    let promise;
    renderer.setRenderTarget(composer.readBuffer);
    try {
      promise = renderer.compileAsync(targetObject, camera, scene);
    } finally {
      renderer.setRenderTarget(prevTarget);
    }
    return promise;
  }
  updateMicroVisibility(camera.position.y, filmMode || external);
  updateEnvironment(performance.now());
  {
    const altitude = camera.position.y;
    const forceFullDetail = filmMode || external;
    const nearest = Math.min(24, Math.max(0.025, Math.min(0.32, lastRange / 1050), (altitude - 210) * 0.037));
    const targetFar = forceFullDetail ? 26000 : altitude < 35 ? 4200 : altitude < 140 ? 9500 : 18000;
    if (Math.abs(camera.near - nearest) > 0.002 || Math.abs(camera.far - targetFar) > 500) {
      camera.near = nearest;
      camera.far = targetFar;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    streetLife.update(streetTime, atmosphere.night.value, wetness, drizzle, camera.position, forceFullDetail);
    updateLandmarks(streetTime, atmosphere.night.value);
    updateColabGI(atmosphere.night.value);
    opsOverlay?.update(performance.now() / 1000, innerWidth, innerHeight, false);
  }
  updateShadows();
  atmosphere.update(camera);
  if (typeof renderer.compileAsync === 'function') {
    const visibleOnly = {
      traverse(cb) { scene.traverseVisible(cb); },
      traverseVisible() {},
    };
    await compileSceneObjectAsync(visibleOnly);
  }
  firstFrameReady = true;
  draw();
  if (filmMode) {
    await new Promise((done) =>
      requestAnimationFrame(() => requestAnimationFrame(done)),
    );
    draw();
  } else {
    await new Promise((done) => requestAnimationFrame(done));
  }
  byId('loading').hidden = true;
  window.renderFilm = (t) => {
    aoTarget = fullAO;
    external = true;
    move = null;
    playStart = null;
    render(t);
  };
  window.renderStill = (key, seconds = 0) => {
    ensureStreetDetailSync();
    preset(key, false);
    external = true;
    aoTarget = fullAO;
    streetTime = seconds;
    draw();
    dirty = false;
  };
  if(filmMode) window.renderDetail = (eye,aim,fov,seconds=2.5) => {
    external=true;
    selected='free';
    aoTarget=fullAO;
    streetTime=seconds;
    setLivePose({eye:vec(eye),aim:vec(aim),fov});
    draw();
    dirty=false;
  };
  window.filmDuration = filmDuration;
  if (profile) window.twinBench.loadMs = performance.now() - loadStartedAt;
  window.modelReady = true;
  if (filmMode) window.renderFilm(0);
  else {
    const WAIT_ASYNC = Symbol('wait-async');
    let contextPreloadStarted = false, contextPreloadDone = false, contextPreloadError = null;
    let storefrontsCompileStarted = false, storefrontsCompileDone = false;
    let idleScheduled = false;
    const idle = globalThis.requestIdleCallback
      ? callback => requestIdleCallback(callback, { timeout: 350 })
      : callback => setTimeout(callback, 16);
    function scheduleWarmNext() {
      if (idleScheduled || !warmups.length) return;
      idleScheduled = true;
      idle(warmNext);
    }
    const warmups = [
      () => {
        if (contextPreloadDone) return true;
        if (!contextPreloadStarted) {
          contextPreloadStarted = true;
          atmosphere.preloadContext()
            .catch((error) => {
              contextPreloadError = error;
              console.warn('背景上下文加载失败', error);
            })
            .finally(() => {
              contextPreloadDone = true;
              scheduleWarmNext();
            });
        }
        return WAIT_ASYNC;
      },
      () => {
        if (contextPreloadError) return true;
        const { done, waiting, added } = atmosphere.stepContext(1500);
        wireContextRoots(added);
        if (waiting) {
          atmosphere.preloadContext()
            .catch((error) => {
              contextPreloadError = error;
              console.warn('背景上下文加载失败', error);
            })
            .finally(scheduleWarmNext);
          return WAIT_ASYNC;
        }
        return done;
      },
      () => { ensureMicroBatches(); return true; },
      () => setRoadLights.upgradeSurfaces(scene, bindSingleMaterial, 1),
      () => { ensureRoadFurniture(); return true; },
      () => { ensurePlants(); return true; },
      () => stepGroundGrids(),
      () => stepStorefronts(2),
      () => {
        if (storefrontsCompileDone || !storefronts?.root) return true;
        if (!storefrontsCompileStarted) {
          storefrontsCompileStarted = true;
          compileSceneObjectAsync(storefronts.root)
            .catch(() => {})
            .finally(() => {
              storefrontsCompileDone = true;
              scheduleWarmNext();
            });
        }
        return WAIT_ASYNC;
      },
      () => { ensurePedestrians(); return true; },
      () => { ensureGuomaoProbe(); return true; },
      () => { ensureEntranceProbe(); return true; },
      () => { ensurePickBounds(); return true; },
      () => { if (weatherKey !== 'clear') ensureWeatherCover(); return true; },
      () => { ensureWet(); return true; },
      () => atmosphere.warmupMaps(1),
      () => { ensureWet().warmup(); return true; },
    ];
    function warmNext() {
      idleScheduled = false;
      if (!warmups.length) return;
      const now = performance.now();
      if (handling || move || playStart !== null || timeControl.active(now) || weatherControl.active(now)) {
        setTimeout(() => { idleScheduled = true; idle(warmNext); }, 180);
        return;
      }
      try {
        const status = warmups[0]();
        if (status === WAIT_ASYNC) return;
        if (status) warmups.shift();
      } catch (error) {
        warmups.shift();
        console.warn('漫游预热失败', error);
      }
      scheduleWarmNext();
    }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      setTimeout(() => { scheduleWarmNext(); }, 180);
    }));
  }
  requestAnimationFrame(animate);
}
window.modelReady = false;
byId('sourceButton').onclick = () => byId('info').showModal();
byId('info').addEventListener('click', (e) => {
  if (e.target === byId('info')) byId('info').close();
});
main().catch((e) => {
  console.error(e);
  byId('loadingText').textContent =
    '模型未能载入。请使用支持 WebGL 2 的桌面浏览器，或在 Blender 中打开随附的 GLB 文件。';
});
