import * as THREE from 'three';
import { EDGE_MAP, NETWORK_NODES, groundYAt, sampleEdgePose } from './network.js';
import { buildRoutePolyline3D } from './routing.js';

const EPSILON = 0.00001;
const JOIN_TOLERANCE = 0.25;

export function guideDisplayY(x, y, z, edgeId) {
  // The schematic B1 transfer is depicted in the modeled Guomao ground-floor hall.
  return EDGE_MAP[edgeId]?.pairId === 'E_A13_A14' ? groundYAt(x, z) : y;
}

function vector(point) {
  return Array.isArray(point)
    ? new THREE.Vector3(...point)
    : new THREE.Vector3(point.x, point.y, point.z);
}

function expandRoute(route, startNodeId) {
  if (Array.isArray(route)) {
    return route.map((point) => ({
      position: vector(point),
      edgeId: point.edgeId,
      edgeDistM: point.edgeDistM,
      nodeId: point.nodeId,
    }));
  }
  if (!route?.feasible) return [];

  const spans = (route.edges ?? []).map(edgeId => ({ edgeId, startDistM: 0 }));
  if (route.transitPrefix) spans.unshift(route.transitPrefix);
  if (!spans.length) {
    const node = NETWORK_NODES[route.nodeId ?? startNodeId];
    return node ? [{ position: new THREE.Vector3(node.x, groundYAt(node.x, node.z, node.layer), node.z), nodeId: node.id }] : [];
  }

  const result = [];
  for (const { edgeId, startDistM, endDistM } of spans) {
    const edge = EDGE_MAP[edgeId];
    if (!edge) return [];
    const end = Math.min(edge.lengthM, endDistM ?? edge.lengthM);
    const start = Math.min(end, Math.max(0, startDistM));
    const span = { edgeId, startDistM: start, endDistM: end };
    const distances = buildRoutePolyline3D({ feasible: true, transitPrefix: span })
      .map(point => point.edgeDistM).filter(distance => distance > start && distance < end);

    // Keep every bend in addition to the renderer's regular samples.
    const cornerDistances = [0];
    for (let i = 1; i < edge.polyline.length; i++) {
      const [ax, az] = edge.polyline[i - 1];
      const [bx, bz] = edge.polyline[i];
      cornerDistances.push(cornerDistances[i - 1] + Math.hypot(bx - ax, bz - az));
    }
    const geometryLength = cornerDistances.at(-1);
    for (const corner of cornerDistances.slice(1, -1)) {
      const distance = corner / geometryLength * edge.lengthM;
      if (distance > start && distance < end) distances.push(distance);
    }
    distances.sort((a, b) => a - b);
    let previous = -Infinity;
    for (const distance of [start, ...distances, end]) {
      if (distance - previous < EPSILON) continue;
      result.push({
        position: vector(sampleEdgePose(edge, distance)),
        edgeId,
        edgeDistM: distance,
        nodeId: distance === 0 ? edge.from : distance === edge.lengthM ? edge.to : undefined,
      });
      previous = distance;
    }
  }
  return result;
}

function measurePath(points) {
  let length = 0;
  let lastNodeId;
  const segments = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    lastNodeId = a.nodeId ?? lastNodeId;
    const b = points[i + 1];
    if (!b) break;
    const meters = a.position.distanceTo(b.position);
    if (meters < EPSILON) continue;
    segments.push({ a, b, meters, start: length, end: length + meters, lastNodeId });
    length += meters;
  }
  return { points, segments, length, endNodeId: lastNodeId };
}

function segmentAt(path, meters) {
  let lo = 0, hi = path.segments.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (path.segments[mid].end <= meters + EPSILON) lo = mid + 1;
    else hi = mid;
  }
  return path.segments[Math.min(lo, path.segments.length - 1)];
}

function attachReroute(points, position, currentEdge, edgeProgressM, currentNodeId) {
  const first = points[0];
  if (position.distanceTo(first.position) < EPSILON) {
    return [{ ...first, position: position.clone(), nodeId: first.nodeId ?? currentNodeId }, ...points.slice(1)];
  }

  if (currentEdge && first.nodeId && (first.nodeId === currentEdge.from || first.nodeId === currentEdge.to)) {
    // Walk to the new route's junction along the current edge, in either direction.
    const reverse = first.nodeId === currentEdge.from;
    const edgeId = reverse
      ? currentEdge.id.replace(/_[FR]$/, suffix => suffix === '_F' ? '_R' : '_F')
      : currentEdge.id;
    if (!EDGE_MAP[edgeId]) return null;
    const startDistM = reverse ? currentEdge.lengthM - edgeProgressM : edgeProgressM;
    const prefix = expandRoute({ feasible: true, transitPrefix: { edgeId, startDistM } });
    prefix[0].position.copy(position);
    prefix[0].nodeId ??= currentNodeId;
    return [...prefix, ...points];
  }

  let join = null;
  const direction = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const projected = new THREE.Vector3();
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    if (currentEdge && EDGE_MAP[b.edgeId]?.pairId !== currentEdge.pairId) continue;
    direction.subVectors(b.position, a.position);
    if (direction.lengthSq() < EPSILON) continue;
    const t = THREE.MathUtils.clamp(offset.subVectors(position, a.position).dot(direction) / direction.lengthSq(), 0, 1);
    projected.copy(a.position).addScaledVector(direction, t);
    const distance = projected.distanceTo(position);
    if (distance > JOIN_TOLERANCE || (join && join.distance <= distance)) continue;
    join = {
      i,
      distance,
      point: {
        position: position.clone(),
        edgeId: b.edgeId,
        edgeDistM: THREE.MathUtils.lerp(a.edgeDistM ?? 0, b.edgeDistM ?? 0, t),
        nodeId: currentNodeId,
      },
    };
  }
  if (join) return [join.point, ...points.slice(join.i)];
  // Raw point arrays can start at a nearby pose. Keep the join local and layer-safe.
  if (position.distanceTo(first.position) <= JOIN_TOLERANCE && !first.edgeId) {
    return [{ position: position.clone(), nodeId: currentNodeId }, ...points];
  }
  return null;
}

export function createStreetGuide(scene, camera, controlsBridge) {
  const group = new THREE.Group();
  group.name = 'TwinFlow_StreetGuide';
  group.visible = false;
  const beacon = new THREE.Mesh(
    new THREE.CircleGeometry(0.88, 32).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: {
        cobalt: { value: new THREE.Color(0x1559dd) },
        rim: { value: new THREE.Color(0x69c8ff) },
      },
      toneMapped: false,
      vertexShader: 'varying vec2 mark; void main() { mark = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform vec3 cobalt, rim;
        varying vec2 mark;
        void main() {
          vec2 p = 2.0 * mark - 1.0;
          float r = length(p);
          float bevel = smoothstep(0.78, 0.98, r);
          float arm = abs(p.y - (0.38 - 1.18 * abs(p.x)));
          float aa = clamp(fwidth(arm), 0.015, 0.13);
          float arrow = (1.0 - smoothstep(0.112, 0.112 + aa, arm))
            * (1.0 - smoothstep(0.48, 0.54, abs(p.x)));
          vec3 color = mix(cobalt * (1.0 + 0.28 * p.y), rim, bevel * 0.84);
          color += rim * exp(-arm * arm * 25.0) * 0.26;
          gl_FragColor = vec4(mix(color, vec3(1.35), arrow), 1.0);
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  beacon.position.y = 0.28;
  const pulse = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, tint: { value: new THREE.Color(0x1a73e8) } },
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      vertexShader: 'varying vec2 mark; void main() { mark = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform float time;
        uniform vec3 tint;
        varying vec2 mark;
        void main() {
          float radius = length(mark - 0.5) * 2.0;
          float phase = fract(time * 0.7);
          float wave = exp(-pow((radius - 0.28 - 0.64 * phase) / 0.078, 2.0)) * (1.0 - phase);
          float soft = exp(-radius * radius * 5.0) * 0.18;
          gl_FragColor = vec4(tint, (soft + wave * 0.46) * (1.0 - smoothstep(0.84, 1.0, radius)));
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  pulse.position.y = 0.08;
  beacon.frustumCulled = pulse.frustumCulled = false;
  group.add(beacon, pulse);
  scene.add(group);

  const position = new THREE.Vector3();
  const tangent = new THREE.Vector3(0, 0, 1);
  const heading = new THREE.Vector3(0, 0, 1);
  const eye = new THREE.Vector3(), aim = new THREE.Vector3();
  const targetEye = new THREE.Vector3(), targetAim = new THREE.Vector3();
  let path = measurePath([]);
  let active = false, paused = false, ownsCamera = false;
  let speedMps = 1.25, traveled = 0, walkedBeforeReroute = 0;
  let currentEdgeId = null, currentNodeId = null, edgeProgressM = 0;

  function releaseCamera() {
    if (!ownsCamera) return;
    ownsCamera = false;
    controlsBridge.releaseControl();
  }

  function sample() {
    const segment = segmentAt(path, traveled);
    if (segment) {
      const { a, b, meters, start, lastNodeId } = segment;
      const t = THREE.MathUtils.clamp((traveled - start) / meters, 0, 1);
      position.copy(a.position).lerp(b.position, t);
      currentEdgeId = b.edgeId ?? a.edgeId ?? null;
      edgeProgressM = THREE.MathUtils.lerp(a.edgeId === currentEdgeId ? a.edgeDistM ?? 0 : 0, b.edgeDistM ?? 0, t);
      currentNodeId = (traveled >= path.length ? path.endNodeId : lastNodeId) ?? EDGE_MAP[currentEdgeId]?.from ?? null;
      tangent.subVectors(b.position, a.position);
      tangent.y = 0;
      if (tangent.lengthSq() > EPSILON) tangent.normalize();
      else tangent.copy(heading);
    } else if (path.points.length) {
      position.copy(path.points[0].position);
      currentNodeId = path.points[0].nodeId ?? null;
    }
    group.position.copy(position);
    group.position.y = guideDisplayY(position.x, position.y, position.z, currentEdgeId);
    beacon.rotation.y = Math.atan2(-tangent.x, -tangent.z);
  }

  function stop() {
    active = paused = group.visible = false;
    releaseCamera();
    path = measurePath([]);
    traveled = walkedBeforeReroute = edgeProgressM = 0;
    currentEdgeId = currentNodeId = null;
    position.set(0, 0, 0);
  }

  return {
    startRoute(route, options = {}) {
      const points = expandRoute(route, options.startNodeId);
      if (!points.length || points.some(point => !point.position.toArray().every(Number.isFinite))) return false;
      stop();
      path = measurePath(points);
      const requestedSpeed = options.speedMps ?? options.walkSpeedMps;
      speedMps = Number.isFinite(requestedSpeed) && requestedSpeed > 0 ? requestedSpeed : 1.25;
      active = group.visible = path.length > EPSILON;
      paused = Boolean(options.paused);
      camera.getWorldDirection(heading);
      heading.y = 0;
      if (heading.lengthSq() < EPSILON) heading.set(0, 0, 1);
      else heading.normalize();
      sample();
      return true;
    },

    updateRouteFromCurrentPos(newRoute) {
      if (!active) return false;
      const points = expandRoute(newRoute, currentNodeId);
      if (!points.length || points.some(point => !point.position.toArray().every(Number.isFinite))) return false;
      const replacement = attachReroute(points, position, EDGE_MAP[currentEdgeId], edgeProgressM, currentNodeId);
      if (!replacement) return false;
      walkedBeforeReroute += traveled;
      traveled = 0;
      path = measurePath(replacement);
      sample();
      return true;
    },

    setPaused(flag) { paused = Boolean(flag); },
    stop,

    isActive() { return active; },

    getProgressState() {
      const walkedMeters = walkedBeforeReroute + traveled;
      const remainingMeters = Math.max(0, path.length - traveled);
      const totalMeters = walkedMeters + remainingMeters;
      return {
        active,
        progress: totalMeters > 0 ? walkedMeters / totalMeters : Number(path.points.length > 0),
        walkedMeters,
        totalMeters,
        remainingMeters,
        currentEdgeId,
        currentNodeId,
        edgeProgressM,
        position: { x: position.x, y: position.y, z: position.z },
      };
    },

    update(dt) {
      if (!active) return;
      const elapsed = Number.isFinite(dt) ? Math.max(0, dt) : 0;
      pulse.material.uniforms.time.value += elapsed;
      beacon.position.y = 0.28 + 0.035 * Math.sin(pulse.material.uniforms.time.value * 3.2);
      if (!paused) traveled = Math.min(path.length, traveled + elapsed * speedMps);
      sample();
      if (traveled >= path.length) {
        active = group.visible = false;
        releaseCamera();
        return;
      }
      if (controlsBridge.isDragging()) {
        releaseCamera();
        return;
      }

      if (!ownsCamera) {
        camera.getWorldPosition(eye);
        camera.getWorldDirection(aim).multiplyScalar(20).add(eye);
        ownsCamera = true;
      }
      const blend = 1 - Math.exp(-elapsed * 5);
      heading.lerp(tangent, blend);
      if (heading.lengthSq() < EPSILON) heading.copy(tangent);
      heading.normalize();
      targetEye.copy(group.position).addScaledVector(heading, -8.8);
      targetEye.y += 3.5;
      targetAim.copy(group.position).addScaledVector(heading, 16);
      targetAim.y += 1.45;
      const cameraBlend = 1 - Math.exp(-elapsed * 9);
      eye.lerp(targetEye, cameraBlend);
      aim.lerp(targetAim, cameraBlend);
      controlsBridge.setExternalPose(eye, aim, 44);
    },

    dispose() {
      stop();
      group.removeFromParent();
      for (const mesh of group.children) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
