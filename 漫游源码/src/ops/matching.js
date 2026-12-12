/**
 * @fileoverview 离线确定性整数最小费用最大流求解器（Johnson 势能 + 最短增广路）、
 * 三层策略同源对照（人工基线 / 规则贪心 / AI 全局匹配）、真实增广置换链提取与反事实重算。
 */

import {
  LOCK_HOLD_SEC,
  OBJECTIVE_PRESETS,
  ON_TIME_LIMIT_SEC,
  STORES,
  STORE_MAP,
  getStoreSchedule,
  isPrecipitating,
} from './scenarios.js';
import { EXCLUSION_REASONS, findBestRoute } from './routing.js';

/** 人工迎宾熟悉邻近口头推荐映射（仅知晓同楼层/门前邻店，无 B1 与全商圈余桌全局视野） */
export const BASELINE_FAMILIAR_TARGETS = {
  S01: ['S01', 'S02'],
  S11: ['S11', 'S12'],
};

/**
 * 为单个未承诺客组生成统一的可行桌位候选与不可行门店排除原因清单。
 * 三套策略共享同一套候选生成器与硬约束判定，确保对比公平。
 */
export function generateCandidatesForParty({
  party,
  tokensByStore,
  nowSec,
  weather,
  netState,
  events,
  objectiveId = 'max_seated',
}) {
  const objective = OBJECTIVE_PRESETS[objectiveId] || OBJECTIVE_PRESETS.max_seated;
  const zeroOutdoorOnRain = Boolean(objective.zeroOutdoorOnRain);
  const feasibleOffers = [];
  const excludedStores = [];
  const routeCache = new Map();

  for (const store of STORES) {
    const sched = getStoreSchedule(store, events);
    // 原店如已超停取号窗，只有已取号在排队者可继续等待原店现有承诺；新分流门店必须未过最晚取号与营业窗
    const isOrigin = store.id === party.originStoreId;
    if (!isOrigin && nowSec > sched.lastCallSec) {
      excludedStores.push({
        storeId: store.id,
        storeName: store.shortName,
        reasonCode: 'STORE_CLOSED',
        reasonLabel: EXCLUSION_REASONS.STORE_CLOSED.label,
        reasonDetail: `已过门店最晚取号窗 (${Math.floor(sched.lastCallSec / 3600)}:${String(Math.floor((sched.lastCallSec % 3600) / 60)).padStart(2, '0')})`,
      });
      continue;
    }

    if (!isOrigin && store.isHotHub) {
      // 不会把溢出的客流互相踢给另一个同样过载的热店中心（除非该热店罕见出现空闲余桌）
      const storeTokens = tokensByStore[store.id] || [];
      if (storeTokens.length <= 1) {
        excludedStores.push({
          storeId: store.id,
          storeName: store.shortName,
          reasonCode: 'NO_AVAILABLE_TABLE',
          reasonLabel: EXCLUSION_REASONS.NO_AVAILABLE_TABLE.label,
          reasonDetail: '同属排队溢出核心门店，无余桌可承接',
        });
        continue;
      }
    }

    // 匹配满足人数的物理桌令牌（选最早就绪且最小合适桌型）
    const storeTokens = (tokensByStore[store.id] || []).filter((t) => !t.lockedByPartyId && !t.paused);
    const compatibleTokens = storeTokens.filter(
      (t) => t.capacity >= party.size && t.capacity <= party.size + 2,
    );

    if (storeTokens.length === 0) {
      excludedStores.push({
        storeId: store.id,
        storeName: store.shortName,
        reasonCode: 'NO_AVAILABLE_TABLE',
        reasonLabel: EXCLUSION_REASONS.NO_AVAILABLE_TABLE.label,
        reasonDetail: '当前窗口暂无已释放可兑现余桌',
      });
      continue;
    }

    if (compatibleTokens.length === 0) {
      excludedStores.push({
        storeId: store.id,
        storeName: store.shortName,
        reasonCode: 'TABLE_TYPE_MISMATCH',
        reasonLabel: EXCLUSION_REASONS.TABLE_TYPE_MISMATCH.label,
        reasonDetail: `仅剩与 ${party.size} 人不匹配的桌型`,
      });
      continue;
    }

    let route = routeCache.get(store.nodeId);
    if (!route) {
      route = findBestRoute({
        fromNodeId: party.currentNodeId,
        toNodeId: store.nodeId,
        weather,
        netState,
        walkSpeedMps: party.walkSpeedMps,
        maxWalkSec: party.maxWalkSec,
        maxOutdoorSec: party.maxOutdoorSec,
        needsAccessible: party.needsAccessible,
        zeroOutdoorOnRain,
        transit: party.transit || null,
      });
      routeCache.set(store.nodeId, route);
    }

    if (!route.feasible) {
      excludedStores.push({
        storeId: store.id,
        storeName: store.shortName,
        reasonCode: route.reasonCode,
        reasonLabel: route.reasonLabel || EXCLUSION_REASONS[route.reasonCode]?.label || '路径不可达',
        reasonDetail: route.reasonDetail,
      });
      continue;
    }

    const arriveSec = nowSec + route.totalSec;
    if (!isOrigin && arriveSec > sched.lastCallSec) {
      excludedStores.push({
        storeId: store.id,
        storeName: store.shortName,
        reasonCode: 'STORE_CLOSED',
        reasonLabel: EXCLUSION_REASONS.STORE_CLOSED.label,
        reasonDetail: '预计到店晚于门店停止接待时刻',
      });
      continue;
    }

    // 选择该门店最早可用且桌型最紧凑的令牌（如有多张可用桌，最多保留前 2 张最早的进入匹配图避免冗余）
    compatibleTokens.sort((a, b) => a.readyAtSec - b.readyAtSec || a.capacity - b.capacity || a.id.localeCompare(b.id));
    let addedForStore = false;
    let earliestRejectedReason = null;

    for (const token of compatibleTokens.slice(0, 2)) {
      const seatSec = Math.max(arriveSec, token.readyAtSec);
      const waitFromFirstSec = seatSec - party.firstTicketSec;
      const onTime = waitFromFirstSec <= ON_TIME_LIMIT_SEC;
      // 耐心容限：允许略超 25 分但在顾客个人耐心上限内入座，并标记 onTime=false
      if (seatSec > party.patienceDeadlineSec || seatSec + store.avgMealMin * 60 > sched.closeSec + 900) {
        earliestRejectedReason = {
          code: 'PAST_PATIENCE',
          label: EXCLUSION_REASONS.PAST_PATIENCE.label,
          detail: `预计入座耗时 ${Math.round(waitFromFirstSec / 60)} 分 > 本组耐心上限 ${Math.round((party.patienceDeadlineSec - party.firstTicketSec) / 60)} 分`,
        };
        continue;
      }
      if (seatSec > token.validUntilSec) {
        earliestRejectedReason = {
          code: 'NO_AVAILABLE_TABLE',
          label: EXCLUSION_REASONS.NO_AVAILABLE_TABLE.label,
          detail: '到店时间超过该桌令牌有效核销窗',
        };
        continue;
      }

      const isDiverted = store.id !== party.originStoreId;
      // 若不愿换店，只允许原店候选
      if (isDiverted && !party.willingToDivert) {
        earliestRejectedReason = {
          code: 'PREFERENCE_ORIGIN_ONLY',
          label: '顾客仅等原店',
          detail: '该客组当前未勾选愿意换店分流',
        };
        continue;
      }

      const normWait = Math.min(1.6, Math.max(0, waitFromFirstSec) / ON_TIME_LIMIT_SEC);
      const normOutdoor = Math.min(1.6, route.outdoorSec / 300);
      const cuisineDev = party.preferredCuisine && store.cuisine !== party.preferredCuisine ? 0.55 : 0;
      const divertDev = isDiverted ? 0.25 : 0;
      const normPref = cuisineDev + divertDev;
      const normChurn =
        party.pendingSuggestedStoreId && party.pendingSuggestedStoreId !== store.id ? 1.0 : 0;

      const w = objective.weights;
      const secCost = w.w * normWait + w.e * normOutdoor + w.p * normPref + w.r * normChurn;
      // 跨窗期权成本（仅 AI 全局策略感知）：雨雪时带伞/耐露天客组占用 0 露天稀缺桌位会产生稀缺机会成本
      const scarceOpportunityPenalty =
        store.isZeroOutdoorScarce && isPrecipitating(weather) && party.maxOutdoorSec >= 120 ? 0.28 : 0;

      feasibleOffers.push({
        offerKey: `${party.id}->${token.id}`,
        partyId: party.id,
        storeId: store.id,
        storeName: store.shortName,
        storeFullName: store.name,
        anchorId: store.anchorId,
        nodeId: store.nodeId,
        tokenId: token.id,
        tableType: token.tableType,
        tableVersion: token.version,
        walkSec: route.totalSec,
        outdoorSec: route.outdoorSec,
        openAirSec: route.openAirSec,
        outdoorM: route.outdoorM,
        lengthM: route.lengthM,
        transfers: route.transfers,
        usedB1: route.usedB1,
        arriveSec,
        readyAtSec: token.readyAtSec,
        seatSec,
        waitFromFirstSec,
        onTime,
        lockDeadlineSec: Math.min(sched.closeSec, Math.max(arriveSec + 240, nowSec + LOCK_HOLD_SEC)),
        isDiverted,
        route,
        secCost,
        scarceOpportunityPenalty,
        scoreParts: { normWait, normOutdoor, normPref, normChurn, secCost, scarceOpportunityPenalty },
      });
      addedForStore = true;
    }

    if (!addedForStore && earliestRejectedReason) {
      excludedStores.push({
        storeId: store.id,
        storeName: store.shortName,
        reasonCode: earliestRejectedReason.code,
        reasonLabel: earliestRejectedReason.label,
        reasonDetail: earliestRejectedReason.detail,
      });
    }
  }

  feasibleOffers.sort(
    (a, b) =>
      Number(b.onTime) - Number(a.onTime) ||
      a.secCost - b.secCost ||
      a.seatSec - b.seatSec ||
      a.storeId.localeCompare(b.storeId),
  );

  return { feasibleOffers, excludedStores };
}

/**
 * 确定性整数最小费用最大流（SPFA 初始化势能 + Dijkstra 连续最短增广路）。
 */
export class IntMinCostMaxFlow {
  constructor(n) {
    this.n = n;
    this.adj = Array.from({ length: n }, () => []);
    this.edges = [];
  }

  addEdge(u, v, cap, cost, meta = null) {
    const fwdIdx = this.edges.length;
    const revIdx = fwdIdx + 1;
    this.edges.push({ u, v, cap, flow: 0, cost: Math.round(cost), rev: revIdx, meta });
    this.edges.push({ u: v, v: u, cap: 0, flow: 0, cost: -Math.round(cost), rev: fwdIdx, meta: null });
    this.adj[u].push(fwdIdx);
    this.adj[v].push(revIdx);
    return fwdIdx;
  }

  solve(source, sink, maxFlowLimit = Infinity) {
    const n = this.n;
    const INF = 1e15;
    const pot = new Float64Array(n);
    const dist = new Float64Array(n);
    const parentEdge = new Int32Array(n);
    const inQueue = new Uint8Array(n);

    // 初始 SPFA 处理可能存在的负权边（无负环 DAG/有界边）
    pot.fill(INF);
    pot[source] = 0;
    const spfaQ = [source];
    inQueue[source] = 1;
    let head = 0;
    while (head < spfaQ.length) {
      const u = spfaQ[head++];
      inQueue[u] = 0;
      for (const eIdx of this.adj[u]) {
        const e = this.edges[eIdx];
        if (e.cap - e.flow > 0 && pot[u] + e.cost < pot[e.v]) {
          pot[e.v] = pot[u] + e.cost;
          if (!inQueue[e.v]) {
            spfaQ.push(e.v);
            inQueue[e.v] = 1;
          }
        }
      }
    }
    for (let i = 0; i < n; i++) {
      if (pot[i] >= INF / 2) pot[i] = 0;
    }

    let totalFlow = 0;
    let totalCost = 0;
    const augmentationLog = [];
    const visited = new Uint8Array(n);

    while (totalFlow < maxFlowLimit) {
      dist.fill(INF);
      visited.fill(0);
      parentEdge.fill(-1);
      dist[source] = 0;

      // 确定性小规模优先扫描 Dijkstra（顶点数一般 < 400）
      while (true) {
        let u = -1;
        let bestD = INF;
        for (let i = 0; i < n; i++) {
          if (!visited[i] && dist[i] < bestD) {
            bestD = dist[i];
            u = i;
          }
        }
        if (u === -1 || u === sink) break;
        visited[u] = 1;
        for (const eIdx of this.adj[u]) {
          const e = this.edges[eIdx];
          if (e.cap - e.flow <= 0) continue;
          const rCost = e.cost + pot[u] - pot[e.v];
          const nd = dist[u] + rCost;
          if (nd < dist[e.v] - 1e-9) {
            dist[e.v] = nd;
            parentEdge[e.v] = eIdx;
          }
        }
      }

      if (parentEdge[sink] === -1 || dist[sink] >= INF / 2) break;

      for (let i = 0; i < n; i++) {
        if (dist[i] < INF / 2) pot[i] += dist[i];
      }

      let push = maxFlowLimit - totalFlow;
      const pathEdges = [];
      for (let v = sink; v !== source; ) {
        const eIdx = parentEdge[v];
        const e = this.edges[eIdx];
        push = Math.min(push, e.cap - e.flow);
        pathEdges.push(eIdx);
        v = e.u;
      }
      pathEdges.reverse();

      for (const eIdx of pathEdges) {
        const e = this.edges[eIdx];
        e.flow += push;
        this.edges[e.rev].flow -= push;
      }

      totalFlow += push;
      totalCost += push * pot[sink];
      augmentationLog.push(pathEdges.map((idx) => this.edges[idx]));
    }

    return { totalFlow, totalCost, augmentationLog };
  }
}

/**
 * 构建本轮全局求解的客组候选集合，并允许固定某些约束（用于反事实）。
 */
export function buildRoundContext({
  parties,
  tokens,
  nowSec,
  weather,
  netState,
  events,
  objectiveId = 'max_seated',
  forcedAssignments = null,
}) {
  const tokensByStore = {};
  for (const s of STORES) tokensByStore[s.id] = [];
  for (const t of tokens) {
    if (!t.lockedByPartyId && !t.paused && tokensByStore[t.storeId]) {
      tokensByStore[t.storeId].push(t);
    }
  }

  const orderedParties = [...parties].sort(
    (a, b) => a.firstTicketSec - b.firstTicketSec || a.id.localeCompare(b.id),
  );

  const partyCandidates = new Map();
  const reservedForcedTokens = new Map(); // tokenId -> partyId

  for (const party of orderedParties) {
    const res = generateCandidatesForParty({
      party,
      tokensByStore,
      nowSec,
      weather,
      netState,
      events,
      objectiveId,
    });
    if (forcedAssignments && forcedAssignments[party.id]) {
      const forcedStoreId = forcedAssignments[party.id];
      const forcedOffer = res.feasibleOffers.find((o) => o.storeId === forcedStoreId);
      res.feasibleOffers = forcedOffer ? [forcedOffer] : [];
      if (forcedOffer) reservedForcedTokens.set(forcedOffer.tokenId, party.id);
    }
    partyCandidates.set(party.id, res);
  }

  // 反事实强绑定：被强制分配给某客组的桌位令牌不再供其他客组抢占
  if (reservedForcedTokens.size > 0) {
    for (const party of orderedParties) {
      const res = partyCandidates.get(party.id);
      const blocked = [];
      const kept = [];
      for (const offer of res.feasibleOffers) {
        const owner = reservedForcedTokens.get(offer.tokenId);
        if (owner && owner !== party.id) {
          blocked.push(offer);
        } else {
          kept.push(offer);
        }
      }
      if (blocked.length > 0 && kept.length === 0) {
        for (const b of blocked) {
          res.excludedStores.unshift({
            storeId: b.storeId,
            storeName: b.storeName,
            reasonCode: 'NO_AVAILABLE_TABLE',
            reasonLabel: EXCLUSION_REASONS.NO_AVAILABLE_TABLE.label,
            reasonDetail: `反事实约束：唯一可达桌位已被 ${reservedForcedTokens.get(b.tokenId)} 强制占满`,
          });
        }
      }
      res.feasibleOffers = kept;
    }
  }

  return { orderedParties, tokensByStore, partyCandidates, nowSec, weather, netState, events, objectiveId };
}

/**
 * 策略 1：人工经验基线（仅看熟悉邻近 1~2 店 + 原店 FIFO）。
 */
export function solveBaseline(ctx) {
  const assignments = new Map();
  const usedTokens = new Set();

  for (const party of ctx.orderedParties) {
    const cand = ctx.partyCandidates.get(party.id);
    const familiar = BASELINE_FAMILIAR_TARGETS[party.originStoreId] || [party.originStoreId];
    // 人工迎宾只在预估等待 > 15 分钟时才凭印象按顺位口头推荐附近熟悉点
    const originOffer = cand.feasibleOffers.find(
      (o) => o.storeId === party.originStoreId && !usedTokens.has(o.tokenId),
    );
    let chosen = null;
    if (originOffer && originOffer.waitFromFirstSec <= 18 * 60) {
      chosen = originOffer;
    } else {
      for (const targetId of familiar) {
        const hit = cand.feasibleOffers.find(
          (o) => o.storeId === targetId && !usedTokens.has(o.tokenId),
        );
        if (hit) {
          chosen = hit;
          break;
        }
      }
    }
    if (chosen) {
      usedTokens.add(chosen.tokenId);
      assignments.set(party.id, chosen);
    }
  }

  return summarizeAllocation('baseline', ctx, assignments, []);
}

/**
 * 策略 2：同信息规则贪心（按取号顺序为每组选当下个体代价最低的可用桌令牌，不可回退）。
 */
export function solveGreedy(ctx) {
  const assignments = new Map();
  const usedTokens = new Set();

  for (const party of ctx.orderedParties) {
    const cand = ctx.partyCandidates.get(party.id);
    const available = cand.feasibleOffers.filter((o) => !usedTokens.has(o.tokenId));
    if (available.length > 0) {
      // 个体贪心打分：优先 25 分钟内有座，再按 secCost 最小
      available.sort(
        (a, b) =>
          Number(b.onTime) - Number(a.onTime) ||
          a.secCost - b.secCost ||
          a.seatSec - b.seatSec ||
          a.tokenId.localeCompare(b.tokenId),
      );
      const best = available[0];
      usedTokens.add(best.tokenId);
      assignments.set(party.id, best);
    }
  }

  return summarizeAllocation('greedy', ctx, assignments, []);
}

/**
 * 策略 3：AI 滚动全局匹配（整数最小费用最大流：Source -> Party -> Token -> Merchant(凸边际公平) -> Sink）。
 */
export function solveGlobalMCMF(ctx, merchantLoadState = {}) {
  const objective = OBJECTIVE_PRESETS[ctx.objectiveId] || OBJECTIVE_PRESETS.max_seated;
  const parties = ctx.orderedParties;
  const tokens = [];
  const tokenIndex = new Map();

  for (const party of parties) {
    const cand = ctx.partyCandidates.get(party.id);
    for (const offer of cand.feasibleOffers) {
      if (!tokenIndex.has(offer.tokenId)) {
        tokenIndex.set(offer.tokenId, tokens.length);
        tokens.push({ id: offer.tokenId, storeId: offer.storeId });
      }
    }
  }

  const storesList = STORES.map((s) => s.id);
  const storeIdxMap = new Map(storesList.map((id, i) => [id, i]));

  // 节点布局: SOURCE=0, SINK=1, PARTIES=[2..2+P), TOKENS=[..), MERCHANTS=[..)
  const SOURCE = 0;
  const SINK = 1;
  const partyOffset = 2;
  const tokenOffset = partyOffset + parties.length;
  const merchantOffset = tokenOffset + tokens.length;
  const totalNodes = merchantOffset + storesList.length;

  const mcmf = new IntMinCostMaxFlow(totalNodes);
  const offerEdgeRefs = [];

  // 若是 max_seated 预设，采用严格词典序上界权值确保最大化 Q
  const qReward = ctx.objectiveId === 'max_seated' ? 120000 : Math.round(objective.qBonus * 1000);
  const zReward = ctx.objectiveId === 'max_seated' ? 14000 : Math.round(objective.zBonus * 1000);
  const fScale = objective.weights.f * 1000;

  for (let i = 0; i < parties.length; i++) {
    const party = parties[i];
    const pNode = partyOffset + i;
    mcmf.addEdge(SOURCE, pNode, 1, 0, { type: 'source_party', partyId: party.id });
    // 不分配/继续等旁路边（成本 0）
    mcmf.addEdge(pNode, SINK, 1, 0, { type: 'wait_bypass', partyId: party.id });

    const cand = ctx.partyCandidates.get(party.id);
    for (const offer of cand.feasibleOffers) {
      const tIdx = tokenIndex.get(offer.tokenId);
      const tNode = tokenOffset + tIdx;
      const edgeCost =
        Math.round((offer.secCost + (offer.scarceOpportunityPenalty || 0)) * 1000) -
        (offer.onTime ? qReward : 0) -
        zReward;
      const eIdx = mcmf.addEdge(pNode, tNode, 1, edgeCost, {
        type: 'party_offer',
        partyId: party.id,
        tokenId: offer.tokenId,
        storeId: offer.storeId,
        offer,
      });
      offerEdgeRefs.push({ eIdx, offer });
    }
  }

  const storeTokenCount = Object.fromEntries(storesList.map((id) => [id, 0]));
  for (let j = 0; j < tokens.length; j++) {
    const t = tokens[j];
    const tNode = tokenOffset + j;
    const mNode = merchantOffset + storeIdxMap.get(t.storeId);
    storeTokenCount[t.storeId] += 1;
    mcmf.addEdge(tNode, mNode, 1, 0, { type: 'token_merchant', tokenId: t.id, storeId: t.storeId });
  }

  for (let m = 0; m < storesList.length; m++) {
    const storeId = storesList[m];
    const mNode = merchantOffset + m;
    const count = storeTokenCount[storeId];
    if (count === 0) continue;
    const Lm = merchantLoadState[storeId]?.assigned ?? 0;
    const Cm = Math.max(1, merchantLoadState[storeId]?.capacityTotal ?? count + Lm);
    // 凸边际递增费用：[(Lm + k + 1)^2 - (Lm + k)^2] / (2 * Cm)
    for (let k = 0; k < count; k++) {
      const marginalF = (2 * (Lm + k) + 1) / (2 * Cm);
      mcmf.addEdge(mNode, SINK, 1, Math.round(marginalF * fScale), {
        type: 'merchant_sink',
        storeId,
        slot: k,
      });
    }
  }

  const res = mcmf.solve(SOURCE, SINK, parties.length);

  const assignments = new Map();
  for (const { eIdx, offer } of offerEdgeRefs) {
    if (mcmf.edges[eIdx].flow > 0) {
      assignments.set(offer.partyId, offer);
    }
  }

  // 提取求解器内部真实记录到的残量反边增广链（真实置换链）
  const solverAugmentChains = [];
  for (const path of res.augmentationLog) {
    const revSteps = [];
    const fwdSteps = [];
    for (const edge of path) {
      if (edge.cap === 0 && edge.meta === null) {
        // 反向残量边，反查正向边
        const fwd = mcmf.edges[edge.rev];
        if (fwd?.meta?.type === 'party_offer') {
          revSteps.push({
            fromTokenId: fwd.meta.tokenId,
            fromStoreId: fwd.meta.storeId,
            displacedPartyId: fwd.meta.partyId,
          });
        }
      } else if (edge.meta?.type === 'party_offer') {
        fwdSteps.push({
          partyId: edge.meta.partyId,
          storeId: edge.meta.storeId,
          tokenId: edge.meta.tokenId,
          offer: edge.meta.offer,
        });
      }
    }
    if (revSteps.length > 0 && fwdSteps.length >= 2) {
      solverAugmentChains.push({
        kind: 'solver_augmenting_path',
        label: '求解器增广置换链',
        steps: fwdSteps,
        displaced: revSteps,
      });
    }
  }

  return summarizeAllocation('mcmf', ctx, assignments, solverAugmentChains);
}

function summarizeAllocation(strategyId, ctx, assignments, solverAugmentChains) {
  let onTimeCount = 0;
  let seatedCount = 0;
  let totalWalkSec = 0;
  let totalOutdoorSec = 0;
  let divertedCount = 0;
  const byParty = {};

  for (const party of ctx.orderedParties) {
    const offer = assignments.get(party.id) || null;
    byParty[party.id] = offer;
    if (offer) {
      seatedCount += 1;
      if (offer.onTime) onTimeCount += 1;
      if (offer.isDiverted) divertedCount += 1;
      totalWalkSec += offer.walkSec;
      totalOutdoorSec += offer.outdoorSec;
    }
  }

  return {
    strategyId,
    partyCount: ctx.orderedParties.length,
    seatedCount,
    onTimeCount,
    divertedCount,
    onTimeRate: ctx.orderedParties.length > 0 ? onTimeCount / ctx.orderedParties.length : 0,
    avgWalkMin: seatedCount > 0 ? totalWalkSec / seatedCount / 60 : 0,
    totalOutdoorSec,
    assignments: byParty,
    solverAugmentChains,
  };
}

/**
 * 从两套分配结果中重构策略分配差异链（如 Greedy vs MCMF），严格标为「策略分配差异」。
 */
export function reconstructPolicyDiffChains(greedyResult, mcmfResult, ctx) {
  const diffs = [];
  const gAssign = greedyResult.assignments;
  const mAssign = mcmfResult.assignments;

  // 寻找被 MCMF 新救回的客组 B（Greedy 未服务或超时，MCMF 25 分钟内入座）
  for (const party of ctx.orderedParties) {
    const g = gAssign[party.id];
    const m = mAssign[party.id];
    if (m && m.onTime && (!g || !g.onTime)) {
      // 查找在 Greedy 中是谁占用了 m.tokenId（或 m.storeId）
      const holderEntry = Object.entries(gAssign).find(
        ([pid, offer]) => pid !== party.id && offer && offer.tokenId === m.tokenId,
      );
      if (holderEntry) {
        const [holderId, holderGreedyOffer] = holderEntry;
        const holderMcmfOffer = mAssign[holderId];
        if (holderMcmfOffer && holderMcmfOffer.storeId !== holderGreedyOffer.storeId) {
          diffs.push({
            kind: 'policy_diff',
            label: '策略分配差异（置换让渡）',
            beneficiaryPartyId: party.id,
            beneficiaryOffer: m,
            displacedPartyId: holderId,
            displacedGreedyOffer: holderGreedyOffer,
            displacedMcmfOffer: holderMcmfOffer,
            summary: `${party.id} 接手 ${m.storeName}（原被 ${holderId} 贪心先占），${holderId} 平滑让渡至 ${holderMcmfOffer.storeName}，实现 25 分钟内入座 +1 组。`,
          });
        }
      }
    }
  }
  return diffs;
}

/**
 * 构建内置冻结快照「A/B 雨峰稀缺桌置换证明夹具」，确保现场评委质询可随时复现并跑反事实。
 */
export function buildShowcaseSwapSnapshot(weather = 'drizzle', jhClosed = true) {
  const nowSec = 18 * 3600 + 40 * 60; // 18:40 细雨晚高峰
  const netState = { jhClosed, nongyeClosed: false, fieldVerifiedOnly: false };
  const parties = [
    {
      id: 'G_SHOW_A',
      label: '客组 A（2人·带伞·耐露天）',
      originStoreId: 'S01',
      currentNodeId: 'A02',
      firstTicketSec: nowSec - 480,
      patienceDeadlineSec: nowSec + 1020,
      size: 2,
      walkSpeedMps: 1.25,
      maxWalkSec: 900,
      maxOutdoorSec: 260,
      needsAccessible: false,
      preferredCuisine: '正餐',
      willingToDivert: true,
    },
    {
      id: 'G_SHOW_B',
      label: '客组 B（2人·未带伞·要求 0 露天）',
      originStoreId: 'S01',
      currentNodeId: 'A02',
      firstTicketSec: nowSec - 440,
      patienceDeadlineSec: nowSec + 1060,
      size: 2,
      walkSpeedMps: 1.20,
      maxWalkSec: 900,
      maxOutdoorSec: 0,
      needsAccessible: true,
      preferredCuisine: '简餐',
      willingToDivert: true,
    },
  ];

  // 只开放两张稀缺可用桌令牌：S03 正弘 B1（0露天干路）与 S05 万达坊（有部分露天沿街）
  const tokens = [
    {
      id: 'T_SHOW_S03_1',
      storeId: 'S03',
      tableType: '2p',
      capacity: 2,
      readyAtSec: nowSec + 320,
      validUntilSec: nowSec + 1500,
      version: 1,
      lockedByPartyId: null,
      paused: false,
    },
    {
      id: 'T_SHOW_S05_1',
      storeId: 'S05',
      tableType: '2p',
      capacity: 2,
      readyAtSec: nowSec + 280,
      validUntilSec: nowSec + 1500,
      version: 1,
      lockedByPartyId: null,
      paused: false,
    },
  ];

  const ctx = buildRoundContext({
    parties,
    tokens,
    nowSec,
    weather,
    netState,
    events: {},
    objectiveId: 'max_seated',
  });
  const greedy = solveGreedy(ctx);
  const mcmf = solveGlobalMCMF(ctx);
  const diffChains = reconstructPolicyDiffChains(greedy, mcmf, ctx);

  return {
    nowSec,
    weather,
    netState,
    parties,
    tokens,
    ctx,
    greedy,
    mcmf,
    diffChains,
    bExclusions: ctx.partyCandidates.get('G_SHOW_B')?.excludedStores || [],
    aCandidates: ctx.partyCandidates.get('G_SHOW_A')?.feasibleOffers || [],
  };
}

/**
 * 反事实求解：强制将客组 A 绑定到指定门店（如 S03 正弘 B1），验证剩余客组真实损失。
 */
export function runCounterfactualCase(snapshot, forcedPartyId = 'G_SHOW_A', forcedStoreId = 'S03') {
  const cfCtx = buildRoundContext({
    parties: snapshot.parties,
    tokens: snapshot.tokens,
    nowSec: snapshot.nowSec,
    weather: snapshot.weather,
    netState: snapshot.netState,
    events: {},
    objectiveId: 'max_seated',
    forcedAssignments: { [forcedPartyId]: forcedStoreId },
  });
  const cfMcmf = solveGlobalMCMF(cfCtx);
  const lostParties = snapshot.parties
    .filter((p) => snapshot.mcmf.assignments[p.id]?.onTime && !cfMcmf.assignments[p.id]?.onTime)
    .map((p) => ({
      partyId: p.id,
      label: p.label,
      exclusions: cfCtx.partyCandidates.get(p.id)?.excludedStores || [],
    }));

  return {
    forcedPartyId,
    forcedStoreId,
    forcedStoreName: STORE_MAP[forcedStoreId]?.shortName || forcedStoreId,
    beforeOnTime: snapshot.mcmf.onTimeCount,
    afterOnTime: cfMcmf.onTimeCount,
    deltaOnTime: cfMcmf.onTimeCount - snapshot.mcmf.onTimeCount,
    result: cfMcmf,
    lostParties,
  };
}
