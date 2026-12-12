import * as THREE from 'three';
import { ANCHORS, STORES, ANCHOR_MAP, STORE_MAP, DEFAULT_EVENTS } from './scenarios.js';
import { NETWORK_EDGES, EDGE_MAP, groundYAt, isEdgeOpen } from './network.js';
import { buildRoutePolyline3D, findBestRoute } from './routing.js';
import { guideDisplayY } from './guide.js';
import { getStorePose } from './storefronts.js';

const LANDMARKS = { S01: '正弘城', S05: '万达坊餐吧', S11: '国贸360' };
const JH_EDGES = NETWORK_EDGES.filter(edge =>
  (edge.id.startsWith('E_JH_') || edge.closeableBy === 'jhClosure' || edge.tags?.includes('jhClosure'))
    && !edge.id.endsWith('_R'));
const BADGE_OFFSETS = { S01: [22, 92], S05: [53, 36], S11: [-20, 66], S03: [-22, 42] };
const CORRIDOR_EDGES = [
  'E_A02_A05_F', 'E_A05_A06_F', 'E_A06_A07W_F', 'E_A07W_A12_F', 'E_A12_A11_F',
  'E_A11_A13_F', 'E_A07E_A08_F',
].map(id => EDGE_MAP[id]).filter(Boolean);
const SVG_NS = 'http://www.w3.org/2000/svg';
const LEADER_COORDS = ['x1', 'y1', 'x2', 'y2'];

const vertexShader = `
  attribute vec3 tint;
  attribute vec2 mark;
  attribute float strength;
  varying vec3 vTint;
  varying vec2 vMark;
  varying float vStrength;
  void main() {
    vTint = tint;
    vMark = mark;
    vStrength = strength;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

function makeBatch(name, fragmentShader, time, renderOrder, opacity = { value: 1 }) {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    uniforms: { time, opacity },
    vertexShader,
    fragmentShader: `
      uniform float time;
      uniform float opacity;
      varying vec3 vTint;
      varying vec2 vMark;
      varying float vStrength;
      void main() {
        ${fragmentShader}
        gl_FragColor.a *= opacity;
        #include <colorspace_fragment>
      }
    `,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  }));
  mesh.name = `TwinFlow_${name}`;
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = renderOrder;
  return mesh;
}

function geometryBuilder() {
  const position = [], tint = [], mark = [], strength = [], index = [];
  return {
    vertex(x, y, z, u, v, color, intensity) {
      position.push(x, y, z);
      tint.push(color.r, color.g, color.b);
      mark.push(u, v);
      strength.push(intensity);
      return strength.length - 1;
    },
    quad(a, b, c, d) { index.push(a, b, c, b, d, c); },
    apply(mesh) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      geometry.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 3));
      geometry.setAttribute('mark', new THREE.Float32BufferAttribute(mark, 2));
      geometry.setAttribute('strength', new THREE.Float32BufferAttribute(strength, 1));
      geometry.setIndex(index);
      mesh.geometry.dispose();
      mesh.geometry = geometry;
      mesh.visible = index.length > 0;
    },
  };
}

function routePoints(route) {
  if (Array.isArray(route)) {
    return typeof route[0] === 'string' ? buildRoutePolyline3D({ feasible: true, edges: route }) : route;
  }
  return buildRoutePolyline3D(route?.route ?? (route?.routeEdges ? { feasible: true, edges: route.routeEdges } : route));
}

function addRibbon(batch, route, width, colorHex, lift, strength = 1, surfacePreview = false) {
  const points = routePoints(route).map(point => Array.isArray(point)
    ? { x: point[0], y: point[1], z: point[2] }
    : point).filter((point, i, list) => i === 0 || Math.hypot(point.x - list[i - 1].x, point.z - list[i - 1].z) > 0.001);
  if (points.length < 2) return null;
  const color = new THREE.Color(colorHex);
  let length = 0, previous;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
    length += Math.hypot(p.x - a.x, p.z - a.z);
    let dx = b.x - a.x, dz = b.z - a.z;
    if (Math.hypot(dx, dz) < 0.001) {
      dx = p.x - a.x;
      dz = p.z - a.z;
    }
    const scale = width * 0.5 / Math.hypot(dx, dz);
    const ground = groundYAt(p.x, p.z);
    const y = (surfacePreview ? Math.max(p.y ?? ground, ground) : p.y ?? ground) + lift;
    const left = batch.vertex(p.x - dz * scale, y, p.z + dx * scale, length, -1, color, strength);
    const right = batch.vertex(p.x + dz * scale, y, p.z - dx * scale, length, 1, color, strength);
    if (previous) batch.quad(previous[0], previous[1], left, right);
    previous = [left, right];
  }
  return points.at(-1);
}

function addRing(batch, entity, radius, colorHex, strength, lift = 0.18) {
  const { x, z } = entity;
  const color = new THREE.Color(colorHex);
  const ids = [];
  for (const v of [-1, 1]) {
    for (const u of [-1, 1]) {
      const px = x + u * radius, pz = z + v * radius;
      ids.push(batch.vertex(px, groundYAt(px, pz) + lift, pz, u, v, color, strength));
    }
  }
  batch.quad(...ids);
}

function addBarrier(batch) {
  const red = new THREE.Color(0xea4335);
  for (const edge of JH_EDGES) {
    let meters = 0;
    for (let i = 1; i < edge.polyline.length; i++) {
      let [ax, az] = edge.polyline[i - 1], [bx, bz] = edge.polyline[i];
      if (Math.hypot(bx - ax, bz - az) < 0.01) {
        az -= 4;
        bz += 4;
      }
      const end = meters + Math.hypot(bx - ax, bz - az);
      const ay = groundYAt(ax, az), by = groundYAt(bx, bz);
      batch.quad(
        batch.vertex(ax, ay + 0.3, az, meters, 0, red, 1),
        batch.vertex(bx, by + 0.3, bz, end, 0, red, 1),
        batch.vertex(ax, ay + 4.3, az, meters, 1, red, 1),
        batch.vertex(bx, by + 4.3, bz, end, 1, red, 1),
      );
      meters = end;
    }
  }
}

function snapshotAt(snapshot, strategyId, simSec) {
  const strategy = strategyId ?? snapshot?.config?.strategyId ?? 'mcmf';
  const result = snapshot?.suite?.[strategy] ?? snapshot?.[strategy] ?? snapshot;
  const frame = result?.timelineSeries?.findLast(point => point.sec <= simSec);
  return { result, frame: frame ?? result };
}

export function getMerchantPressure({ snapshot, strategyId, simSec = Infinity } = {}) {
  const { result, frame } = snapshotAt(snapshot, strategyId, simSec);
  const baseline = snapshotAt(snapshot, 'baseline', simSec).frame;
  return Object.fromEntries(STORES.map(({ id }) => {
    // Baseline demand exposes the pressure the diversion policy is absorbing at this instant.
    const baselineQueue = baseline?.activeQueues?.[id] ?? frame?.activeQueues?.[id] ?? 0;
    const baselineTables = baseline?.availTables?.[id] ?? frame?.availTables?.[id] ?? 0;
    const activeQueue = frame?.activeQueues?.[id] ?? 0;
    const availableTables = frame?.availTables?.[id] ?? 0;
    return [id, {
      baselineQueue, baselineTables, activeQueue, availableTables,
      queueGap: Math.max(0, baselineQueue - baselineTables, activeQueue - availableTables),
      freeTables: Math.max(0, availableTables - activeQueue),
      capacity: result?.merchantLoadState?.[id]?.capacityTotal ?? 0,
    }];
  }));
}

function segmentsCross([ax, ay, bx, by], [cx, cy, dx, dy]) {
  const side = (x, y, u, v, p, q) => (u - x) * (q - y) - (v - y) * (p - x);
  return side(ax, ay, bx, by, cx, cy) * side(ax, ay, bx, by, dx, dy) <= 0 &&
    side(cx, cy, dx, dy, ax, ay) * side(cx, cy, dx, dy, bx, by) <= 0 &&
    Math.max(Math.min(ax, bx), Math.min(cx, dx)) <= Math.min(Math.max(ax, bx), Math.max(cx, dx)) &&
    Math.max(Math.min(ay, by), Math.min(cy, dy)) <= Math.min(Math.max(ay, by), Math.max(cy, dy));
}

function rectsOverlap(a, b) {
  return a.left < b.right + 6 && a.right > b.left - 6 && a.top < b.bottom + 6 && a.bottom > b.top - 6;
}

function lineHitsRect(line, { left, right, top, bottom }) {
  const [x1, y1, x2, y2] = line;
  const inside = (x, y) => x >= left && x <= right && y >= top && y <= bottom;
  return inside(x1, y1) || inside(x2, y2) ||
    [[left, top, right, top], [left, bottom, right, bottom],
      [left, top, left, bottom], [right, top, right, bottom]].some(edge => segmentsCross(line, edge));
}

function destinationId(route) {
  if (route?.storeId || route?.targetStoreId) return route.storeId ?? route.targetStoreId;
  const path = route?.route ?? route;
  const edgeIds = path?.edges ?? path?.routeEdges ?? (typeof path?.[0] === 'string' ? path : undefined);
  const end = EDGE_MAP[edgeIds?.at(-1) ?? path?.transitPrefix?.edgeId]?.to;
  if (end) return STORES.find(store => store.nodeId === end)?.id ?? ANCHORS.find(anchor => anchor.id === end)?.id;
  return undefined;
}

const ribbonShader = `
  float w = abs(vMark.y);
  float glow = 1.0 - smoothstep(0.38, 1.0, w);
  float core = 1.0 - smoothstep(0.12, 0.34, w);
  float phase = fract((vMark.x - time * 29.0) / 52.0);
  float arrow = (1.0 - smoothstep(0.021, 0.07, abs(phase - 0.54 + w * 0.19))) * glow;
  gl_FragColor = vec4(mix(vTint, vec3(0.84, 0.97, 1.0), core * 0.27 + arrow * 0.65),
    min(1.0, glow * 0.31 + core * 0.60 + arrow * 0.57) * vStrength);
`;

export function createOpsOverlay(scene, camera, { labelsLayer, leaderSvg, tagList, onSelectEntity } = {}) {
  const root = new THREE.Group();
  root.name = 'TwinFlow_OpsOverlay';
  const time = { value: 0 };
  const aerial = { value: 1 };
  const flows = makeBatch('Diversion', ribbonShader, time, 11, aerial);
  const rings = makeBatch('HubRipples', `
    float r = length(vMark);
    float phase = fract(time * 0.54);
    float wave = exp(-pow((r - 0.38 - 0.52 * phase) / 0.036, 2.0)) * (1.0 - phase);
    float bands = exp(-pow((r - 0.49) / 0.026, 2.0)) + 0.64 * exp(-pow((r - 0.73) / 0.034, 2.0));
    float dot = 1.0 - smoothstep(0.047, 0.115, r);
    gl_FragColor = vec4(mix(vTint, vec3(1.0), dot * 0.65),
      min(1.0, bands * 0.52 + wave * 0.63 + dot) * vStrength);
  `, time, 12, aerial);
  const barrier = makeBatch('JHClosure', `
    float stripe = step(0.52, fract(vMark.x / 5.0 + vMark.y * 0.85));
    float rail = step(vMark.y, 0.14) + step(0.86, vMark.y);
    float pulse = 0.88 + 0.12 * sin(time * 4.0);
    gl_FragColor = vec4(mix(vTint, vec3(1.0, 0.76, 0.68), stripe * 0.38),
      min(1.0, 0.54 + stripe * 0.23 + rail * 0.3) * pulse);
  `, time, 13, aerial);
  const swap = makeBatch('AugmentingPaths', ribbonShader, time, 14, aerial);
  const swapTransfer = makeBatch('AugmentingTransfer', ribbonShader, time, 15, aerial);
  // Show the underground swap link through the podium in the B-side proof view.
  swapTransfer.material.depthTest = false;
  const highlight = makeBatch('HighlightedRoute', `
    float w = abs(vMark.y);
    float aa = clamp(fwidth(w), 0.015, 0.16);
    float edge = 1.0 - smoothstep(1.0 - aa, 1.0, w);
    float border = smoothstep(0.76 - aa, 0.86 + aa, w);
    float phase = mod(vMark.x - time * 8.0, 2.6);
    float arms = abs(phase - (1.54 - w * 0.91));
    float lineAA = clamp(fwidth(vMark.x) * 0.6 + aa * 0.5, 0.016, 0.32);
    float chevron = (1.0 - smoothstep(0.085, 0.085 + lineAA, arms)) *
      (1.0 - smoothstep(0.58, 0.69 + aa, w));
    vec3 ribbon = mix(vTint, vec3(0.117, 0.376, 0.956), border);
    gl_FragColor = vec4(mix(ribbon, vec3(1.25), chevron), edge * vStrength);
  `, time, 15);
  root.add(flows, rings, barrier, swap, swapTransfer, highlight);
  scene.add(root);
  const closureBatch = geometryBuilder();
  addBarrier(closureBatch);
  closureBatch.apply(barrier);
  barrier.visible = false;

  const badges = new Map();
  const timeline = tagList?.ownerDocument.getElementById('opsTimeline');
  let timelineRect = null, lastW = 0, lastH = 0;
  const projected = new THREE.Vector3(), inCamera = new THREE.Vector3();
  let focusId, activeDestination, swapEndpoints = [];
  let merchants = {}, jhClosed = false;
  let lastFlowKey = '', lastRingKey = '';

  const getEntity = id => STORE_MAP[id] ?? ANCHOR_MAP[id];
  const activity = id => merchants[id]?.queueGap > 0 ? 'is-hot' : merchants[id]?.freeTables > 0 ? 'is-ok' : 'is-primary';

  function refreshBadges() {
    if (!tagList || !leaderSvg) return;
    const ids = [...new Set([focusId, activeDestination, ...swapEndpoints.map(endpoint => endpoint.id), ...Object.keys(LANDMARKS)])].filter(id => getEntity(id));
    for (const [id, badge] of badges) {
      if (ids.includes(id)) continue;
      badge.button.remove();
      badge.line.remove();
      badges.delete(id);
    }
    const document = tagList.ownerDocument;
    const toMeasure = [];
    for (const id of ids) {
      const entity = getEntity(id);
      let badge = badges.get(id);
      if (!badge) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'ops-tag';
        const dot = document.createElement('span');
        const text = document.createTextNode('');
        button.append(dot, text);
        button.addEventListener('click', () => onSelectEntity?.(entity));
        const line = document.createElementNS(SVG_NS, 'line');
        line.setAttribute('stroke', 'rgba(255,255,255,0.88)');
        line.setAttribute('stroke-width', '1.5');
        tagList.append(button);
        leaderSvg.append(line);
        const badgeWorld = getStorePose(id)?.badgeWorld;
        badge = { button, dot, text, line, entity, badgeWorld, width: 0, height: 0, needsMeasure: true,
          lastX: Infinity, lastY: Infinity, lastLeader: [Infinity, Infinity, Infinity, Infinity] };
        setBadgeHidden(badge, true);
        badges.set(id, badge);
      } else {
        badge.badgeWorld = getStorePose(id)?.badgeWorld;
      }
      const state = jhClosed && id === 'A07' ? 'is-hot' : activity(id);
      const status = state === 'is-hot' ? id === 'A07' ? '通道封控' : '排队预警' : state === 'is-ok' ? id === 'S05' ? '接力中' : '余桌可承接' : '';
      const merchant = merchants[id];
      badge.button.title = merchant
        ? `基线 · 等位 ${merchant.baselineQueue} 组，近期可用 ${merchant.baselineTables} 张桌；当前策略 · 等位 ${merchant.activeQueue} 组，近期可用 ${merchant.availableTables} 张桌`
        : '';
      const content = [LANDMARKS[id] ?? entity.shortName ?? entity.name, status].filter(Boolean).join(' · ');
      const dotClass = `ops-dot ${state}`;
      const focused = id === focusId || id === activeDestination;
      const changed = badge.text.nodeValue !== content || badge.dot.className !== dotClass
        || badge.button.classList.contains('is-focused') !== focused;
      if (changed) {
        badge.dot.className = dotClass;
        badge.text.nodeValue = content;
        badge.button.classList.toggle('is-focused', focused);
      }
      badge.needsMeasure ||= changed;
      if (root.visible && badge.needsMeasure) {
        toMeasure.push(badge);
      }
    }
    if (toMeasure.length) {
      for (const badge of toMeasure) {
        setBadgeHidden(badge, false);
      }
      for (const badge of toMeasure) {
        badge.width = badge.button.offsetWidth;
        badge.height = badge.button.offsetHeight;
        badge.needsMeasure = badge.width === 0;
      }
      for (const badge of toMeasure) {
        setBadgeHidden(badge, true);
      }
    }
  }

  function setBadgeHidden(badge, hidden) {
    if (badge.hidden === hidden) return;
    badge.hidden = hidden;
    const { button, line } = badge;
    button.hidden = hidden;
    button.style.display = hidden ? 'none' : '';
    line.setAttribute('visibility', hidden ? 'hidden' : 'visible');
  }

  function refreshRings() {
    const ids = [...new Set([...Object.keys(LANDMARKS), focusId, activeDestination])];
    const batch = geometryBuilder();
    for (const id of ids) {
      const entity = getEntity(id);
      if (!entity) continue;
      const { queueGap: pressure = 0, freeTables: surplus = 0 } = merchants[id] ?? {};
      const focused = id === activeDestination || id === focusId;
      const color = focused ? 0x1a73e8 : pressure > 0 ? 0xfbbf24 : surplus > 0 ? 0x34d399 : 0x38bdf8;
      addRing(batch, entity, LANDMARKS[id] ? 23 : 10, color,
        Math.min(1, 0.55 + pressure * 0.09 + surplus * 0.045 + Number(focused) * 0.3));
    }
    for (const { point, color } of swapEndpoints) addRing(batch, point, 13, color, 1, 0.45);
    batch.apply(rings);
  }

  function refreshFlows(frame, overrides) {
    const batch = geometryBuilder();
    const weather = overrides.weatherOverride ?? frame?.weather ?? 'wet';
    const netState = {
      jhClosed,
      nongyeClosed: overrides.nongyeClosedOverride ?? frame?.netState?.nongyeClosed ?? false,
      fieldVerifiedOnly: overrides.fieldVerifiedOnly ?? frame?.netState?.fieldVerifiedOnly ?? false,
    };
    const sources = STORES.filter(store => merchants[store.id]?.queueGap > 0)
      .sort((a, b) => merchants[b.id].queueGap - merchants[a.id].queueGap).slice(0, 3);
    const receivers = STORES.filter(store => merchants[store.id]?.freeTables > 0 && !merchants[store.id].queueGap);
    // Highlight the open street network behind the computed diversion choices.
    if (sources.length && receivers.length) {
      for (const edge of CORRIDOR_EDGES) {
        if (!isEdgeOpen(edge, netState)) continue;
        const points = edge.polyline.map(([x, z]) => ({
          x: edge.id === 'E_A07E_A08_F' ? x : THREE.MathUtils.lerp(x, 239, 0.66),
          z,
        }));
        addRibbon(batch, points, 11, 0x38bdf8, 1.05, 0.74);
      }
    }
    const colors = [0x34d399, 0x38bdf8];
    let count = 0;
    for (const source of sources) {
      const choices = receivers.map(receiver => ({
        receiver,
        route: findBestRoute({
          fromNodeId: source.nodeId, toNodeId: receiver.nodeId, weather, netState,
        }),
      })).filter(({ route }) => route.feasible && route.edges.length)
        .sort((a, b) => a.route.totalSec - b.route.totalSec ||
          merchants[b.receiver.id].freeTables - merchants[a.receiver.id].freeTables);
      const relays = [choices.find(({ receiver }) => receiver.id === 'S05'),
        choices.find(({ receiver }) => receiver.nodeId === 'A08')].filter(Boolean);
      for (const { route } of [...relays, ...choices.filter(choice => !relays.includes(choice))].slice(0, 2).reverse()) {
        addRibbon(batch, route, 12, colors[count % colors.length], 1.28 + count * 0.06, 0.93, true);
        count++;
      }
    }
    batch.apply(flows);
  }

  function syncBadgeAnchors() {
    for (const [id, badge] of badges) {
      badge.badgeWorld = getStorePose(id)?.badgeWorld;
    }
  }

  refreshBadges();
  refreshRings();

  return {
    root,
    syncBadgeAnchors,
    syncSnapshot(payload = {}) {
      let { snapshot, strategyId, simSec, events, overrides, focusedId } = payload;
      const { result, frame } = snapshotAt(snapshot, strategyId, simSec ?? Infinity);
      events ??= snapshot?.config?.events ?? DEFAULT_EVENTS;
      overrides ??= snapshot?.config?.overrides ?? {};
      focusId = focusedId;
      merchants = payload.merchants ?? getMerchantPressure(payload);
      jhClosed = overrides.jhClosedOverride ?? frame?.netState?.jhClosed ?? frame?.jhClosed
        ?? Boolean(events.jhClosure?.enabled && simSec >= events.jhClosure.timeSec);
      barrier.visible = jhClosed;
      const flowKey = JSON.stringify([result?.meta?.strategyId ?? strategyId, merchants,
        frame?.weather, frame?.netState, jhClosed, overrides.weatherOverride,
        overrides.nongyeClosedOverride, overrides.fieldVerifiedOnly]);
      if (flowKey !== lastFlowKey) {
        lastFlowKey = flowKey;
        refreshFlows(frame, overrides);
      }
      const ringKey = JSON.stringify([focusId, merchants, jhClosed]);
      if (ringKey !== lastRingKey) {
        lastRingKey = ringKey;
        refreshRings();
        refreshBadges();
      }
    },

    setSwapShowcase(showcase, active) {
      const batch = geometryBuilder();
      const transfer = geometryBuilder();
      swapEndpoints = [];
      if (active && showcase) {
        const chain = showcase.diffChains?.[0];
        const offers = [
          [chain?.displacedMcmfOffer ?? showcase.mcmf?.assignments?.G_SHOW_A, 0xfde047, 2.0, 1],
          [chain?.beneficiaryOffer ?? showcase.mcmf?.assignments?.G_SHOW_B, 0x34d399, 3.5, 1],
        ];
        for (const [offer, color, lift, intensity] of offers) {
          if (!offer) continue;
          const routeBatch = STORE_MAP[offer.storeId]?.layer === 'B1' ? transfer : batch;
          const point = addRibbon(routeBatch, offer.route, 5.8, color, lift, intensity, true);
          if (point && !swapEndpoints.some(endpoint => endpoint.id === offer.storeId)) {
            swapEndpoints.push({ id: offer.storeId, point, color });
          }
        }
      }
      batch.apply(swap);
      transfer.apply(swapTransfer);
      refreshRings();
      refreshBadges();
    },

    setHighlightedRoute(route, label, visualPoints = null) {
      const batch = geometryBuilder();
      const source = Array.isArray(visualPoints) && visualPoints.length >= 2 ? visualPoints : routePoints(route);
      const points = source.map(point => {
        const { x, y, z, edgeId } = Array.isArray(point)
          ? { x: point[0], y: point[1], z: point[2] }
          : point;
        return { x, y: guideDisplayY(x, y, z, edgeId), z };
      });
      addRibbon(batch, points, 1.4, 0x1a73e8, 0.25);
      batch.apply(highlight);
      highlight.userData.label = typeof label === 'string' ? label : label?.text ?? '';
      const namedStore = typeof label === 'string'
        ? STORES.find(store => label === store.name || label === store.shortName || label.endsWith(` · ${store.shortName}`))
        : undefined;
      activeDestination = route ? label?.destinationId ?? namedStore?.id ?? destinationId(route) : undefined;
      refreshRings();
      refreshBadges();
    },

    setVisible(flag) {
      root.visible = Boolean(flag);
      if (labelsLayer) labelsLayer.hidden = !flag;
      if (!flag) for (const badge of badges.values()) setBadgeHidden(badge, true);
      else refreshBadges();
    },

    update(nowSec, viewportW, viewportH, guiding = false) {
      time.value = nowSec;
      const altitude = camera.position.y;
      const hasSwap = swap.geometry.index?.count > 0;
      const hasTransfer = swapTransfer.geometry.index?.count > 0;
      const swapping = (hasSwap || hasTransfer) && !guiding;
      highlight.visible = !swapping && highlight.geometry.index?.count > 0;
      const navigating = guiding || highlight.visible;
      const street = altitude < 65 || navigating;
      aerial.value = navigating ? 0 : THREE.MathUtils.smoothstep(altitude, 40, 120) *
        THREE.MathUtils.smoothstep(altitude, 65, 88);
      swap.visible = aerial.value > 0 && swapping && hasSwap;
      swapTransfer.visible = aerial.value > 0 && swapping && hasTransfer;
      flows.visible = aerial.value > 0 && !swapping && flows.geometry.index?.count > 0;
      rings.visible = aerial.value > 0 && rings.geometry.index?.count > 0;
      barrier.visible = aerial.value > 0 && jhClosed;
      if (!root.visible || !tagList || !leaderSvg) return;
      if (!(viewportW > 0 && viewportH > 0)) return;
      camera.updateWorldMatrix(true, false);
      if (viewportW !== lastW || viewportH !== lastH) {
        lastW = viewportW;
        lastH = viewportH;
        timelineRect = timeline?.getBoundingClientRect() ?? null;
        leaderSvg.setAttribute('viewBox', `0 0 ${viewportW} ${viewportH}`);
      }
      const placed = [];
      const destination = guiding && activeDestination ? getEntity(activeDestination) : null;
      const ids = [...new Set([activeDestination, focusId, ...badges.keys()])];
      for (const id of ids) {
        const badge = badges.get(id);
        if (!badge) continue;
        const badgeWorld = getStorePose(id)?.badgeWorld ?? badge.badgeWorld;
        badge.badgeWorld = badgeWorld;
        const { entity, button, line, width, height } = badge;
        if (!width || (destination && id !== activeDestination &&
          (entity.x - destination.x) ** 2 + (entity.z - destination.z) ** 2 <= 70 ** 2)) {
          setBadgeHidden(badge, true);
          continue;
        }
        const ground = groundYAt(entity.x, entity.z, entity.layer);
        const displayY = id === activeDestination && entity.nodeId === 'A14'
          ? groundYAt(entity.x, entity.z) : ground;
        if (badgeWorld) projected.set(...badgeWorld);
        else projected.set(entity.x, ground + 0.25, entity.z);
        if (street && id !== activeDestination && camera.position.distanceToSquared(projected) > 220 ** 2) {
          setBadgeHidden(badge, true);
          continue;
        }
        if (!badgeWorld) {
          projected.y = (street ? displayY : Math.max(ground, groundYAt(entity.x, entity.z))) + 0.25;
          if (!street && !swapping && id === 'S01') projected.set(167, 34, -684);
        }
        inCamera.copy(projected).applyMatrix4(camera.matrixWorldInverse);
        projected.project(camera);
        if (inCamera.z >= 0 || Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1 || Math.abs(projected.z) > 1) {
          setBadgeHidden(badge, true);
          continue;
        }
        const x = (projected.x + 1) * viewportW / 2;
        const y = (1 - projected.y) * viewportH / 2;
        const [offset, lift] = street ? [14, 24] : BADGE_OFFSETS[id] ?? [20, 48];
        let placement;
        for (const [dx, dy] of [[offset, lift], [offset, lift + 30], [-offset, lift], [-offset, lift + 30]]) {
          const left = THREE.MathUtils.clamp(x + dx - (dx < 0 ? width : 0), 8, Math.max(8, viewportW - width - 8));
          const top = y - height - dy;
          const rect = { left, top, right: left + width, bottom: top + height };
          const lineStart = THREE.MathUtils.clamp(x, left + 10, rect.right - 10);
          const leader = [lineStart, rect.bottom, x, y];
          const overlapsTimeline = timelineRect?.height > 0 && rectsOverlap(rect, timelineRect);
          const overlaps = overlapsTimeline || placed.some(({ rect: p, leader: other }) =>
            rectsOverlap(rect, p) || lineHitsRect(leader, p) || lineHitsRect(other, rect) || segmentsCross(leader, other));
          if (top >= 64 && !overlaps) {
            placement = { rect, leader };
            break;
          }
        }
        if (!placement) {
          setBadgeHidden(badge, true);
          continue;
        }
        placed.push(placement);
        setBadgeHidden(badge, false);
        const { rect, leader } = placement;
        if (Math.abs(rect.left - badge.lastX) >= 0.2 || Math.abs(rect.top - badge.lastY) >= 0.2) {
          badge.lastX = rect.left;
          badge.lastY = rect.top;
          button.style.transform = `translate3d(${rect.left.toFixed(1)}px, ${rect.top.toFixed(1)}px, 0)`;
        }
        for (let i = 0; i < LEADER_COORDS.length; i++) {
          if (Math.abs(leader[i] - badge.lastLeader[i]) < 0.2) continue;
          badge.lastLeader[i] = leader[i];
          line.setAttribute(LEADER_COORDS[i], leader[i].toFixed(1));
        }
      }
    },

    dispose() {
      root.removeFromParent();
      for (const mesh of root.children) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      for (const { button, line } of badges.values()) {
        button.remove();
        line.remove();
      }
      badges.clear();
    },
  };
}
