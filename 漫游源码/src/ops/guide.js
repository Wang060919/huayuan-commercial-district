import * as THREE from 'three';
import { EDGE_MAP, NETWORK_NODES, groundYAt, sampleEdgePose } from './network.js';
import { buildRoutePolyline3D } from './routing.js';

const EPSILON = 0.00001;
const JOIN_TOLERANCE = 0.25;

export function guideDisplayY(x, y, z, edgeId) {
  const floorY = groundYAt(x, z, 'L0');
  const layer = EDGE_MAP[edgeId]?.layer;
  if (layer === 'B1' || layer === 'TRANSFER') return floorY;
  return Math.max(Number.isFinite(y) ? y : floorY, floorY);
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
    return node ? [{ position: new THREE.Vector3(node.x, groundYAt(node.x, node.z, 'L0'), node.z), nodeId: node.id }] : [];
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

function groundPoints(points) {
  for (const { position, edgeId } of points) {
    position.y = guideDisplayY(position.x, position.y, position.z, edgeId);
  }
  return points;
}

function routeGuidePoints(route, startNodeId, visualPoints) {
  const source = Array.isArray(visualPoints) && visualPoints.length >= 2 ? visualPoints : route;
  return groundPoints(expandRoute(source, startNodeId));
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

function attachReroute(points, position, currentEdge, edgeProgressM, currentNodeId, buildPrefixPoints) {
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
    const route = { feasible: true, transitPrefix: { edgeId, startDistM, endDistM: EDGE_MAP[edgeId].lengthM } };
    const prefix = routeGuidePoints(route, currentNodeId, buildPrefixPoints?.(route, { startNodeId: currentNodeId }));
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

function samplePositionAt(path, meters, out) {
  if (!path.segments.length) return path.points[0] ? out.copy(path.points[0].position) : out.set(0, 0, 0);
  const clamped = THREE.MathUtils.clamp(meters, 0, path.length);
  const segment = segmentAt(path, clamped);
  if (!segment) return out.copy(path.points[0].position);
  const t = THREE.MathUtils.clamp((clamped - segment.start) / segment.meters, 0, 1);
  return out.copy(segment.a.position).lerp(segment.b.position, t);
}

function isObjectVisible(object) {
  for (let cur = object; cur; cur = cur.parent) {
    if (!cur.visible) return false;
  }
  return true;
}

export function createStreetGuide(scene, camera, controlsBridge, { obstructors = [] } = {}) {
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
      uniforms: { time: { value: 0 }, tint: { value: new THREE.Color(0x1a73e8) }, intensity: { value: 1 } },
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      vertexShader: 'varying vec2 mark; void main() { mark = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform float time;
        uniform vec3 tint;
        uniform float intensity;
        varying vec2 mark;
        void main() {
          float radius = length(mark - 0.5) * 2.0;
          float phase = fract(time * 0.7);
          float wave = exp(-pow((radius - 0.28 - 0.64 * phase) / 0.078, 2.0)) * (1.0 - phase);
          float soft = exp(-radius * radius * 5.0) * 0.18;
          gl_FragColor = vec4(tint, intensity * (soft + wave * 0.46) * (1.0 - smoothstep(0.84, 1.0, radius)));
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
  const raycaster = new THREE.Raycaster();
  const probeOrigin = new THREE.Vector3();
  const probeDir = new THREE.Vector3();
  const candDir = new THREE.Vector3();
  const candEye = new THREE.Vector3();
  const candPoint = new THREE.Vector3();
  const overheadOrigin = new THREE.Vector3();
  const downDir = new THREE.Vector3(0, -1, 0);
  const lookAheadPos = new THREE.Vector3();
  let path = measurePath([]);
  let active = false, arrived = false, paused = false, ownsCamera = false;
  let baseSpeedMps = 1.25, speedMultiplier = 1, traveled = 0, walkedBeforeReroute = 0;
  let currentEdgeId = null, currentNodeId = null, edgeProgressM = 0;
  let clearYawOffset = 0, clearProbeCooldown = 0;
  let targetFacade, onArrive, rerouteVisualPoints;

  const YAW_SWEEP = [0, 0.55, -0.55, 1.05, -1.05, 1.55, -1.55, 2.1, -2.1, Math.PI];

  function firstVisibleHitDist(origin, dir, maxDist) {
    raycaster.set(origin, dir);
    raycaster.near = 0.2;
    raycaster.far = maxDist;
    const hits = raycaster.intersectObjects(obstructors, true);
    for (const hit of hits) {
      if (isObjectVisible(hit.object)) return hit.distance;
    }
    return Infinity;
  }

  function isOverheadBlocked(point) {
    overheadOrigin.set(point.x, point.y + 12, point.z);
    return firstVisibleHitDist(overheadOrigin, downDir, 11.6) < Infinity;
  }

  function resolveClearEye(pivot, desiredEye, out, forceProbe = false) {
    if (!obstructors.length) {
      clearYawOffset = 0;
      return out.copy(desiredEye);
    }
    if (!forceProbe && clearProbeCooldown > 0) {
      candDir.subVectors(desiredEye, pivot);
      if (clearYawOffset !== 0) candDir.applyAxisAngle(THREE.Object3D.DEFAULT_UP, clearYawOffset);
      return out.copy(pivot).add(candDir);
    }
    clearProbeCooldown = 0.12;
    probeDir.subVectors(desiredEye, pivot);
    const totalLen = probeDir.length();
    if (totalLen < EPSILON) return out.copy(desiredEye);
    probeDir.divideScalar(totalLen);

    const pivotOpenSky = !isOverheadBlocked(pivot);
    const directHit = firstVisibleHitDist(pivot, probeDir, totalLen);
    if (directHit >= totalLen - 0.45 && (!pivotOpenSky || !isOverheadBlocked(desiredEye))) {
      clearYawOffset = 0;
      return out.copy(desiredEye);
    }

    const baseVec = candEye.subVectors(desiredEye, pivot);
    let bestAngle = 0;
    let bestHit = directHit;
    for (const angle of YAW_SWEEP) {
      if (angle === 0) continue;
      candDir.copy(baseVec).applyAxisAngle(THREE.Object3D.DEFAULT_UP, angle).normalize();
      const hit = firstVisibleHitDist(pivot, candDir, totalLen);
      candPoint.copy(pivot).addScaledVector(candDir, totalLen);
      if (hit >= totalLen - 0.45 && (!pivotOpenSky || !isOverheadBlocked(candPoint))) {
        clearYawOffset = angle;
        return out.copy(candPoint);
      }
      if (hit > bestHit) {
        bestHit = hit;
        bestAngle = angle;
      }
    }
    clearYawOffset = bestAngle;
    candDir.copy(baseVec).applyAxisAngle(THREE.Object3D.DEFAULT_UP, bestAngle).normalize();
    const safeLen = Number.isFinite(bestHit) ? Math.max(2.2, bestHit - 0.85) : totalLen;
    return out.copy(pivot).addScaledVector(candDir, safeLen);
  }

  const setPose = (eye, aim, fov, options) => {
    if (controlsBridge.setPose) controlsBridge.setPose(eye, aim, fov, options);
    else controlsBridge.setExternalPose(eye, aim, fov);
  };

  function setSpeedMultiplier(mult) {
    if (Number.isFinite(mult) && mult > 0) speedMultiplier = THREE.MathUtils.clamp(mult, 1, 8);
  }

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
      currentEdgeId = b.edgeId ?? null;
      edgeProgressM = THREE.MathUtils.lerp(a.edgeId === currentEdgeId ? a.edgeDistM ?? 0 : 0, b.edgeDistM ?? 0, t);
      currentNodeId = (traveled >= path.length ? path.endNodeId : lastNodeId) ?? EDGE_MAP[currentEdgeId]?.from ?? null;
      tangent.subVectors(b.position, a.position);
      tangent.y = 0;
      if (tangent.lengthSq() > EPSILON) tangent.normalize();
      else tangent.copy(heading);
    } else if (path.points.length) {
      position.copy(path.points[0].position);
      currentNodeId = path.endNodeId ?? null;
      tangent.copy(heading);
    }
    position.y = guideDisplayY(position.x, position.y, position.z, currentEdgeId);
    group.position.copy(position);
    beacon.rotation.y = Math.atan2(-tangent.x, -tangent.z);
  }

  function arrive() {
    active = paused = false;
    arrived = true;
    pulse.material.uniforms.intensity.value = 0.58;
    if (targetFacade?.arrival) {
      const [x, z] = targetFacade.arrival;
      position.set(x, targetFacade.arrivalGroundY ?? groundYAt(x, z, 'L0'), z);
      group.position.copy(position);
    }
    if (!controlsBridge.isDragging()) {
      if (targetFacade) {
        const { facade: [x, z], yaw, groundY, style } = targetFacade;
        const isTotem = style === 'b1-totem';
        const dist = isTotem ? 7.5 : 10.0;
        const eyeY = groundY + (isTotem ? 2.6 : 3.4);
        const aimY = groundY + (isTotem ? 2.1 : 3.1);
        targetEye.set(x + Math.sin(yaw) * dist, eyeY, z + Math.cos(yaw) * dist);
        targetAim.set(x, aimY, z);
        probeOrigin.set(x + Math.sin(yaw) * 1.5, aimY, z + Math.cos(yaw) * 1.5);
      } else {
        targetEye.copy(position).addScaledVector(tangent, -8.8);
        targetEye.y += 4;
        targetAim.copy(position);
        targetAim.y += 2.2;
        probeOrigin.copy(targetAim);
      }
      resolveClearEye(probeOrigin, targetEye, targetEye, true);
      ownsCamera = true;
      setPose(targetEye, targetAim, 44, { smooth: true });
    }
    releaseCamera();
    const callback = onArrive;
    onArrive = undefined;
    callback?.();
  }

  function stop() {
    active = arrived = paused = group.visible = false;
    releaseCamera();
    path = measurePath([]);
    traveled = walkedBeforeReroute = edgeProgressM = clearYawOffset = clearProbeCooldown = 0;
    speedMultiplier = 1;
    currentEdgeId = currentNodeId = null;
    targetFacade = onArrive = rerouteVisualPoints = undefined;
    position.set(0, 0, 0);
  }

  return {
    startRoute(route, options = {}) {
      const points = routeGuidePoints(route, options.startNodeId, options.visualPoints);
      if (!points.length || points.some(point => !point.position.toArray().every(Number.isFinite))) return false;
      stop();
      path = measurePath(points);
      const requestedSpeed = options.speedMultiplier == null ? options.speedMps ?? options.walkSpeedMps : undefined;
      baseSpeedMps = Number.isFinite(requestedSpeed) && requestedSpeed > 0 ? requestedSpeed : 1.25;
      setSpeedMultiplier(options.speedMultiplier);
      ({ targetFacade, onArrive, rerouteVisualPoints } = options);
      active = group.visible = true;
      pulse.material.uniforms.intensity.value = 1;
      paused = Boolean(options.paused);
      camera.getWorldDirection(heading);
      heading.y = 0;
      if (heading.lengthSq() < EPSILON) heading.set(0, 0, 1);
      else heading.normalize();
      sample();
      const startGroundY = groundYAt(position.x, position.z, 'L0');
      samplePositionAt(path, Math.min(path.length, 16), lookAheadPos);
      lookAheadPos.sub(position);
      lookAheadPos.y = 0;
      if (lookAheadPos.lengthSq() > EPSILON) {
        heading.copy(lookAheadPos).normalize();
      } else if (targetFacade?.arrival) {
        lookAheadPos.set(targetFacade.arrival[0] - position.x, 0, targetFacade.arrival[1] - position.z);
        heading.copy(lookAheadPos.lengthSq() > EPSILON ? lookAheadPos.normalize() : tangent);
      } else {
        heading.copy(tangent);
      }
      if (camera.position.y > startGroundY + 26 ||
          Math.hypot(camera.position.x - position.x, camera.position.z - position.z) > 12) {
        eye.copy(position).addScaledVector(heading, -8.8);
        eye.y = startGroundY + 3.8;
        probeOrigin.set(position.x, startGroundY + 1.75, position.z);
        resolveClearEye(probeOrigin, eye, eye, true);
        aim.copy(position).addScaledVector(heading, 16);
        aim.y = startGroundY + 1.45;
        ownsCamera = true;
        setPose(eye, aim, 44);
      }
      if (path.length <= EPSILON) arrive();
      return true;
    },

    updateRouteFromCurrentPos(newRoute, options = {}) {
      if (!active) return false;
      const context = { startNodeId: currentNodeId, ...options };
      const buildPoints = options.rerouteVisualPoints ?? rerouteVisualPoints;
      const points = routeGuidePoints(newRoute, context.startNodeId,
        options.visualPoints ?? buildPoints?.(newRoute, context));
      if (!points.length || points.some(point => !point.position.toArray().every(Number.isFinite))) return false;
      const replacement = attachReroute(points, position, EDGE_MAP[currentEdgeId], edgeProgressM, currentNodeId, buildPoints);
      if (!replacement) return false;
      walkedBeforeReroute += traveled;
      traveled = 0;
      path = measurePath(replacement);
      setSpeedMultiplier(options.speedMultiplier);
      if ('targetFacade' in options) targetFacade = options.targetFacade;
      if ('onArrive' in options) onArrive = options.onArrive;
      if ('rerouteVisualPoints' in options) rerouteVisualPoints = options.rerouteVisualPoints;
      sample();
      if (path.length <= EPSILON) arrive();
      return true;
    },

    setPaused(flag) { paused = active && Boolean(flag); },
    setSpeedMultiplier,
    getSpeedMultiplier() { return speedMultiplier; },
    addObstructor(object) {
      if (object && !obstructors.includes(object)) obstructors.push(object);
    },
    setObstructors(list = []) {
      obstructors.length = 0;
      for (const item of list) if (item) obstructors.push(item);
    },
    stop,

    isActive() { return active; },

    getVisualPoints() {
      return path.points.map(({ position: { x, y, z }, edgeId, edgeDistM, nodeId }) =>
        ({ x, y, z, edgeId, edgeDistM, nodeId }));
    },

    getProgressState() {
      const walkedMeters = walkedBeforeReroute + traveled;
      const remainingMeters = Math.max(0, path.length - traveled);
      const totalMeters = walkedMeters + remainingMeters;
      const ratio = totalMeters > 0 ? walkedMeters / totalMeters : Number(arrived);
      return {
        active,
        arrived,
        paused,
        speedMultiplier,
        remainingM: remainingMeters,
        totalM: totalMeters,
        ratio,
        progress: ratio,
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
      if (!group.visible) return;
      const elapsed = Number.isFinite(dt) ? Math.max(0, dt) : 0;
      pulse.material.uniforms.time.value += elapsed;
      if (!active) return;
      beacon.position.y = 0.28 + 0.035 * Math.sin(pulse.material.uniforms.time.value * 3.2);
      if (!paused) traveled = Math.min(path.length, traveled + elapsed * baseSpeedMps * speedMultiplier);
      sample();
      if (traveled >= path.length) {
        arrive();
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
      clearProbeCooldown = Math.max(0, clearProbeCooldown - elapsed);
      const blend = 1 - Math.exp(-elapsed * 5);
      heading.lerp(tangent, blend);
      if (heading.lengthSq() < EPSILON) heading.copy(tangent);
      heading.normalize();
      targetEye.copy(group.position).addScaledVector(heading, -8.8);
      targetEye.y += 3.4;
      probeOrigin.set(group.position.x, group.position.y + 1.75, group.position.z);
      resolveClearEye(probeOrigin, targetEye, targetEye, false);
      targetAim.copy(group.position).addScaledVector(heading, 16);
      targetAim.y += 1.45;
      const cameraBlend = 1 - Math.exp(-elapsed * 9);
      eye.lerp(targetEye, cameraBlend);
      aim.lerp(targetAim, cameraBlend);
      setPose(eye, aim, 44);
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
