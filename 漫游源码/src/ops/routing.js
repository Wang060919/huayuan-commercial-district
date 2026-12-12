/**
 * @fileoverview 分层有向图上的（到达时间 × 雨雪露天秒数）多目标非支配路径搜索与可解释排除诊断。
 */

import { ADJACENCY, EDGE_MAP, NETWORK_NODES, isEdgeOpen, sampleEdgePose } from './network.js';
import { isPrecipitating } from './scenarios.js';

export const EXCLUSION_REASONS = {
  CORRIDOR_CLOSED: { code: 'CORRIDOR_CLOSED', label: '通道封闭/未核验' },
  RAIN_LIMIT_EXCEEDED: { code: 'RAIN_LIMIT_EXCEEDED', label: '雨中露天超限' },
  ACCESSIBILITY_BLOCKED: { code: 'ACCESSIBILITY_BLOCKED', label: '无障碍路径受阻' },
  WALK_TOO_FAR: { code: 'WALK_TOO_FAR', label: '步行超耐心上限' },
  STORE_CLOSED: { code: 'STORE_CLOSED', label: '超门店最晚取号/营业窗' },
  TABLE_TYPE_MISMATCH: { code: 'TABLE_TYPE_MISMATCH', label: '桌型人数不匹配' },
  PAST_PATIENCE: { code: 'PAST_PATIENCE', label: '预计入座晚于等位耐心' },
  NO_AVAILABLE_TABLE: { code: 'NO_AVAILABLE_TABLE', label: '门店暂无可用余桌' },
};

const routeCache = new Map();
const ROUTE_CACHE_LIMIT = 4096;

function cloneRoute(route) {
  const clone = { ...route };
  if (route.edges) clone.edges = [...route.edges];
  if (route.diagnostic) {
    clone.diagnostic = { ...route.diagnostic, edges: [...route.diagnostic.edges] };
  }
  return clone;
}

// Keep the public reason code stable for all weather-dependent exposure limits.
export function outdoorExclusion(weather, seconds, limit) {
  const exposure = weather === 'snow' ? '雪中露天' : '雨中露天';
  return {
    reasonCode: 'RAIN_LIMIT_EXCEEDED',
    reasonLabel: exposure + '超限',
    reasonDetail: `${exposure} ${seconds} 秒 > 本组上限 ${limit} 秒`,
  };
}

function speedFactorForWeather(weather) {
  if (isPrecipitating(weather)) return 0.88;
  if (weather === 'wet') return 0.96;
  return 1.0;
}

function evaluateEdgeCost(edge, effSpeed, weather) {
  const walkSec = Math.max(1, Math.round(edge.lengthM / effSpeed));
  const totalSec = walkSec + (edge.signalWaitSec || 0) + (edge.transferSec || 0);
  const openWalkSec = Math.round(walkSec * (edge.openRatio ?? 1));
  const openSignalSec = (edge.openRatio ?? 1) > 0.7 ? Math.round((edge.signalWaitSec || 0) * edge.openRatio) : 0;
  const openAirSec = openWalkSec + openSignalSec;
  const outdoorSec = isPrecipitating(weather) ? openAirSec : 0;
  const outdoorM = Math.round(edge.lengthM * (edge.openRatio ?? 1));
  return { totalSec, outdoorSec, openAirSec, outdoorM, walkSec };
}

function dominates(a, b) {
  return a.totalSec <= b.totalSec && a.outdoorSec <= b.outdoorSec;
}

function runLabelSearch({
  startStates,
  targetNodeId,
  effSpeed,
  weather,
  netState,
  needsAccessible,
  maxWalkSec,
  maxOutdoorSec,
  ignoreClosed = false,
  ignoreAccessible = false,
}) {
  const labelsByNode = {};
  for (const id of Object.keys(NETWORK_NODES)) labelsByNode[id] = [];

  const queue = [];
  for (const st of startStates) {
    if (st.totalSec > maxWalkSec || st.outdoorSec > maxOutdoorSec) continue;
    labelsByNode[st.nodeId].push(st);
    queue.push(st);
  }

  let bestTarget = null;
  const scoreLabel = (lbl) => lbl.totalSec + lbl.outdoorSec * 0.35;

  while (queue.length > 0) {
    queue.sort((a, b) => scoreLabel(a) - scoreLabel(b) || a.nodeId.localeCompare(b.nodeId));
    const cur = queue.shift();
    if (!labelsByNode[cur.nodeId].includes(cur)) continue;

    if (cur.nodeId === targetNodeId) {
      if (!bestTarget || scoreLabel(cur) < scoreLabel(bestTarget)) {
        bestTarget = cur;
      }
      continue;
    }
    if (bestTarget && cur.totalSec >= bestTarget.totalSec && cur.outdoorSec >= bestTarget.outdoorSec) {
      continue;
    }

    const outEdges = ADJACENCY[cur.nodeId] || [];
    for (const edge of outEdges) {
      if (!ignoreClosed && !isEdgeOpen(edge, netState)) continue;
      if (!ignoreAccessible && needsAccessible && (!edge.accessible || edge.hasStairs)) continue;

      const cost = evaluateEdgeCost(edge, effSpeed, weather);
      const nextTotal = cur.totalSec + cost.totalSec;
      const nextOutdoor = cur.outdoorSec + cost.outdoorSec;
      if (nextTotal > maxWalkSec || nextOutdoor > maxOutdoorSec) continue;

      const nextLabel = {
        nodeId: edge.to,
        totalSec: nextTotal,
        outdoorSec: nextOutdoor,
        openAirSec: cur.openAirSec + cost.openAirSec,
        outdoorM: cur.outdoorM + cost.outdoorM,
        lengthM: cur.lengthM + edge.lengthM,
        transfers: cur.transfers + (edge.layer === 'TRANSFER' ? 1 : 0),
        edges: [...cur.edges, edge.id],
        hasCrosswalk: cur.hasCrosswalk || edge.isCrosswalk,
        usedB1: cur.usedB1 || edge.layer === 'B1',
        usedClosedBypass: cur.usedClosedBypass || !isEdgeOpen(edge, netState),
      };

      const existing = labelsByNode[edge.to];
      if (existing.some((lbl) => dominates(lbl, nextLabel))) continue;
      const filtered = existing.filter((lbl) => !dominates(nextLabel, lbl));
      filtered.push(nextLabel);
      labelsByNode[edge.to] = filtered;
      queue.push(nextLabel);
    }
  }

  const targetLabels = labelsByNode[targetNodeId] || [];
  if (targetLabels.length === 0) return null;
  targetLabels.sort((a, b) => scoreLabel(a) - scoreLabel(b) || a.edges.join(',').localeCompare(b.edges.join(',')));
  return targetLabels[0];
}

/**
 * 求解从起点节点到目标节点的最优可行步行路线，若不可达则返回精确排除原因码。
 */
export function findBestRoute({
  fromNodeId,
  toNodeId,
  weather = 'wet',
  netState = {},
  walkSpeedMps = 1.25,
  maxWalkSec = 1080,
  maxOutdoorSec = 360,
  needsAccessible = false,
  zeroOutdoorOnRain = false,
  transit = null,
}) {
  const effSpeed = Math.max(0.6, walkSpeedMps * speedFactorForWeather(weather));
  const outdoorLimit = zeroOutdoorOnRain && isPrecipitating(weather) ? 0 : maxOutdoorSec;

  const args = { fromNodeId, toNodeId, weather, netState, effSpeed, maxWalkSec, outdoorLimit, needsAccessible, transit };
  if (transit) return solveRoute(args);

  const key = JSON.stringify([
    fromNodeId, toNodeId, weather, Boolean(netState.jhClosed), Boolean(netState.nongyeClosed),
    Boolean(netState.fieldVerifiedOnly), effSpeed.toFixed(4), String(maxWalkSec),
    String(outdoorLimit), Boolean(needsAccessible),
  ]);
  const cached = routeCache.get(key);
  // Speeds in the same rounded bucket can cross an edge's integer travel-time boundary.
  if (cached?.effSpeed === effSpeed) return cloneRoute(cached.route);

  const route = solveRoute(args);
  if (!cached && routeCache.size >= ROUTE_CACHE_LIMIT) {
    routeCache.delete(routeCache.keys().next().value);
  }
  routeCache.set(key, { effSpeed, route });
  return cloneRoute(route);
}

function solveRoute({
  fromNodeId, toNodeId, weather, netState, effSpeed, maxWalkSec, outdoorLimit, needsAccessible, transit,
}) {
  const startStates = buildStartStates(fromNodeId, transit, effSpeed, weather, netState);

  if (!transit && fromNodeId === toNodeId) {
    return {
      feasible: true,
      totalSec: 0,
      outdoorSec: 0,
      openAirSec: 0,
      outdoorM: 0,
      lengthM: 0,
      transfers: 0,
      edges: [],
      hasCrosswalk: false,
      usedB1: NETWORK_NODES[toNodeId]?.layer === 'B1',
      transitPrefix: null,
      reasonCode: null,
      reasonDetail: '同节点步行 0 分钟',
    };
  }

  const feasible = runLabelSearch({
    startStates,
    targetNodeId: toNodeId,
    effSpeed,
    weather,
    netState,
    needsAccessible,
    maxWalkSec,
    maxOutdoorSec: outdoorLimit,
  });

  if (feasible) {
    return {
      feasible: true,
      ...feasible,
      reasonCode: null,
      reasonDetail: `${Math.round(feasible.lengthM)}m · 步行 ${(feasible.totalSec / 60).toFixed(1)}分 · 露天 ${feasible.outdoorSec}秒`,
    };
  }

  // 逐项松弛诊断不可达的精确原因
  const relaxedRain = runLabelSearch({
    startStates,
    targetNodeId: toNodeId,
    effSpeed,
    weather,
    netState,
    needsAccessible,
    maxWalkSec,
    maxOutdoorSec: Infinity,
  });
  if (relaxedRain) {
    return {
      feasible: false,
      ...outdoorExclusion(weather, relaxedRain.outdoorSec, outdoorLimit),
      diagnostic: relaxedRain,
    };
  }

  const relaxedAccess = runLabelSearch({
    startStates,
    targetNodeId: toNodeId,
    effSpeed,
    weather,
    netState,
    needsAccessible,
    maxWalkSec,
    maxOutdoorSec: Infinity,
    ignoreAccessible: true,
  });
  if (relaxedAccess && needsAccessible) {
    return {
      feasible: false,
      reasonCode: 'ACCESSIBILITY_BLOCKED',
      reasonDetail: '可行路径含台阶/未核验无障碍设施',
      diagnostic: relaxedAccess,
    };
  }

  const relaxedClosed = runLabelSearch({
    startStates,
    targetNodeId: toNodeId,
    effSpeed,
    weather,
    netState,
    needsAccessible,
    maxWalkSec,
    maxOutdoorSec: Infinity,
    ignoreClosed: true,
    ignoreAccessible: true,
  });
  if (relaxedClosed) {
    return {
      feasible: false,
      reasonCode: 'CORRIDOR_CLOSED',
      reasonDetail: netState.fieldVerifiedOnly
        ? '需经未核验通道（如 J/H 口），现场模式默认禁用'
        : '18:50 J/H 或农业路通道封闭，且绕行超出步行/露天约束',
      diagnostic: relaxedClosed,
    };
  }

  return {
    feasible: false,
    reasonCode: 'WALK_TOO_FAR',
    reasonDetail: `步行耗时超出上限 ${Math.round(maxWalkSec / 60)} 分钟`,
    diagnostic: null,
  };
}

function buildStartStates(fromNodeId, transit, effSpeed, weather, netState) {
  if (!transit || !transit.edgeId) {
    return [{
      nodeId: fromNodeId,
      totalSec: 0,
      outdoorSec: 0,
      openAirSec: 0,
      outdoorM: 0,
      lengthM: 0,
      transfers: 0,
      edges: [],
      hasCrosswalk: false,
      usedB1: NETWORK_NODES[fromNodeId]?.layer === 'B1',
      transitPrefix: null,
    }];
  }

  const edge = EDGE_MAP[transit.edgeId];
  if (!edge) {
    return [{
      nodeId: fromNodeId,
      totalSec: 0,
      outdoorSec: 0,
      openAirSec: 0,
      outdoorM: 0,
      lengthM: 0,
      transfers: 0,
      edges: [],
      hasCrosswalk: false,
      usedB1: NETWORK_NODES[fromNodeId]?.layer === 'B1',
      transitPrefix: null,
    }];
  }

  const progressM = Math.max(0, Math.min(edge.lengthM, transit.edgeProgressM || 0));
  const pose = sampleEdgePose(edge, progressM);
  const edgeOpen = isEdgeOpen(edge, netState);
  const states = [];

  // 前向到 edge.to：仅在当前边未封闭或即将脱离最后 12m 时允许前行到安全出口，否则退回当前安全节点 edge.from
  if (edgeOpen || edge.lengthM - progressM <= 12) {
    const remM = Math.max(0, edge.lengthM - progressM);
    const remRatio = edge.lengthM > 0 ? remM / edge.lengthM : 0;
    const cost = evaluateEdgeCost({ ...edge, lengthM: remM, signalWaitSec: Math.round((edge.signalWaitSec || 0) * remRatio), transferSec: Math.round((edge.transferSec || 0) * remRatio) }, effSpeed, weather);
    states.push({
      nodeId: edge.to,
      totalSec: cost.totalSec,
      outdoorSec: cost.outdoorSec,
      openAirSec: cost.openAirSec,
      outdoorM: cost.outdoorM,
      lengthM: remM,
      transfers: edge.layer === 'TRANSFER' ? 1 : 0,
      edges: [],
      hasCrosswalk: Boolean(edge.isCrosswalk),
      usedB1: edge.layer === 'B1',
      transitPrefix: { edgeId: edge.id, startDistM: progressM, endDistM: edge.lengthM, startPose: pose },
    });
  }

  // 安全退回 edge.from（仅当已在途或通道突然封闭时可从当前边安全撤回入口节点，绝不瞬移回原店）
  if (!edgeOpen || progressM > 5) {
    const revEdge = EDGE_MAP[edge.id.endsWith('_F') ? edge.id.replace(/_F$/, '_R') : edge.id.replace(/_R$/, '_F')];
    const backM = progressM;
    const backRatio = edge.lengthM > 0 ? backM / edge.lengthM : 0;
    const cost = evaluateEdgeCost({ ...edge, lengthM: backM, signalWaitSec: 0, transferSec: Math.round((edge.transferSec || 0) * backRatio) }, effSpeed, weather);
    states.push({
      nodeId: edge.from,
      totalSec: cost.totalSec,
      outdoorSec: cost.outdoorSec,
      openAirSec: cost.openAirSec,
      outdoorM: cost.outdoorM,
      lengthM: backM,
      transfers: edge.layer === 'TRANSFER' ? 1 : 0,
      edges: [],
      hasCrosswalk: Boolean(edge.isCrosswalk),
      usedB1: edge.layer === 'B1',
      transitPrefix: revEdge
        ? { edgeId: revEdge.id, startDistM: Math.max(0, edge.lengthM - progressM), endDistM: edge.lengthM, startPose: pose }
        : null,
    });
  }

  return states;
}

/**
 * 将路径展开为连续三维折线采样点数组（用于 3D 路径渲染与 C 端沿街弧长跟拍）。
 */
export function buildRoutePolyline3D(route) {
  if (!route || !route.feasible) return [];
  const segments = [];
  if (route.transitPrefix) {
    const e = EDGE_MAP[route.transitPrefix.edgeId];
    if (e) segments.push({ edge: e, startM: route.transitPrefix.startDistM, endM: route.transitPrefix.endDistM });
  }
  for (const edgeId of route.edges || []) {
    const e = EDGE_MAP[edgeId];
    if (e) segments.push({ edge: e, startM: 0, endM: e.lengthM });
  }

  const samples = [];
  let accumM = 0;
  for (const seg of segments) {
    const spanM = Math.max(0.5, seg.endM - seg.startM);
    const steps = Math.max(2, Math.ceil(spanM / 6));
    for (let i = 0; i <= steps; i++) {
      if (samples.length > 0 && i === 0) continue;
      const distM = seg.startM + (spanM * i) / steps;
      const pose = sampleEdgePose(seg.edge, distM);
      if (samples.length > 0) {
        const prev = samples[samples.length - 1];
        accumM += Math.hypot(pose.x - prev.x, pose.z - prev.z);
      }
      samples.push({
        x: pose.x,
        y: pose.y,
        z: pose.z,
        heading: pose.heading,
        layer: seg.edge.layer,
        shelterType: seg.edge.shelterType,
        openRatio: seg.edge.openRatio,
        edgeId: seg.edge.id,
        edgeDistM: distM,
        cumDistM: accumM,
      });
    }
  }
  return samples;
}
