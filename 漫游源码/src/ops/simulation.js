/**
 * @fileoverview 16:00–23:25 整数秒离散事件仿真引擎、严格库存守恒与 C 端原子交易状态机、
 * 15 分钟检查点时间轴快照、全量可审计台账及多参数敏感性矩阵。
 */

import {
  ARRIVAL_END_SEC,
  DEFAULT_EVENTS,
  LOCK_HOLD_SEC,
  NETWORK_VERSION,
  OBJECTIVE_PRESETS,
  ON_TIME_LIMIT_SEC,
  POLICY_VERSION,
  SCENARIO_VERSION,
  SETTLE_END_SEC,
  SIM_START_SEC,
  STORES,
  STORE_MAP,
  formatSimClock,
  getStoreSchedule,
} from './scenarios.js';
import {
  buildRoundContext,
  reconstructPolicyDiffChains,
  solveBaseline,
  solveGlobalMCMF,
  solveGreedy,
} from './matching.js';

/** 确定性 32 位种子 PRNG */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 根据客组 ID 与报价键派生独立确定性接受随机数，消除策略执行顺序偏置 */
export function hashChance(seed, partyId, key) {
  let h = (2166136261 ^ seed) >>> 0;
  const str = `${partyId}|${key}`;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h >>> 0) / 4294967296;
}

/** 计算规范化台账确定性摘要哈希（用于可复现校验） */
export function computeCanonicalDigest(records) {
  const canonical = [...records]
    .sort((a, b) => a.partyId.localeCompare(b.partyId))
    .map((r) =>
      [
        r.partyId,
        r.originStoreId,
        r.targetStoreId || '-',
        r.firstTicketSec,
        r.seatedAtSec ?? -1,
        r.status,
        r.onTime ? 1 : 0,
        r.walkSec || 0,
        r.outdoorSec || 0,
      ].join(':'),
    )
    .join('|');
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < canonical.length; i++) {
    const c = canonical.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 2246822519) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}-${h2.toString(16).padStart(8, '0')}`;
}

export function cloneEvents(events = DEFAULT_EVENTS) {
  return JSON.parse(JSON.stringify(events));
}

export function getEnvAtTime(sec, events, overrides = {}) {
  const drizzleActive =
    overrides.weatherOverride != null
      ? overrides.weatherOverride === 'drizzle'
      : Boolean(events.drizzle?.enabled && sec >= events.drizzle.timeSec);
  const weather =
    overrides.weatherOverride != null
      ? overrides.weatherOverride
      : drizzleActive
        ? 'drizzle'
        : 'wet';

  const jhClosed =
    overrides.jhClosedOverride != null
      ? overrides.jhClosedOverride
      : Boolean(events.jhClosure?.enabled && sec >= events.jhClosure.timeSec);

  const nongyeClosed = Boolean(overrides.nongyeClosedOverride);
  const fieldVerifiedOnly = Boolean(overrides.fieldVerifiedOnly);

  return {
    weather,
    netState: {
      jhClosed,
      nongyeClosed,
      fieldVerifiedOnly,
    },
  };
}

/**
 * 生成 16:00–23:00 确定性到客流（按 5 分钟需求强度积分分桶 + 种子分配，支持 19:20 脉冲与同总量消融）。
 */
export function generateDemandStream({
  seed = 20261206,
  totalParties = 240,
  events = DEFAULT_EVENTS,
  willingRate = 0.72,
  rainToleranceScale = 1.0,
} = {}) {
  const rng = mulberry32(seed);
  const bucketCount = (ARRIVAL_END_SEC - SIM_START_SEC) / 300; // 84 buckets
  const weights = new Float64Array(bucketCount);

  for (let b = 0; b < bucketCount; b++) {
    const tSec = SIM_START_SEC + b * 300 + 150;
    const hour = tSec / 3600;
    // 集中晚高峰双波峰 (18:20-20:45 强晚峰) + 21:30 后夜宵尾流
    const dinnerPeak = Math.exp(-((hour - 18.75) ** 2) / (2 * 0.68 ** 2)) * 7.2;
    const nightTail = Math.exp(-((hour - 21.80) ** 2) / (2 * 0.55 ** 2)) * 1.45;
    let w = 0.25 + dinnerPeak + nightTail;

    // 19:20–19:35 地铁脉冲权重提升（同总量消融时直接加在分布权重中保持总量不变）
    const pulse = events.metroPulse;
    if (pulse?.enabled && pulse.sameTotalAblation) {
      const pStart = pulse.timeSec;
      if (tSec >= pStart && tSec < pStart + 900) w *= 2.6;
    }
    weights[b] = w;
  }

  let wSum = 0;
  for (let b = 0; b < bucketCount; b++) wSum += weights[b];

  const baseTotal = totalParties;
  const bucketCounts = new Int32Array(bucketCount);
  let assigned = 0;
  for (let b = 0; b < bucketCount; b++) {
    const exact = (weights[b] / wSum) * baseTotal;
    bucketCounts[b] = Math.floor(exact);
    assigned += bucketCounts[b];
  }
  while (assigned < baseTotal) {
    const pick = Math.floor(rng() * bucketCount);
    if (weights[pick] > 0.7) {
      bucketCounts[pick] += 1;
      assigned += 1;
    }
  }

  const rawArrivals = [];
  for (let b = 0; b < bucketCount; b++) {
    const bStart = SIM_START_SEC + b * 300;
    for (let k = 0; k < bucketCounts[b]; k++) {
      const sec = bStart + Math.floor(rng() * 300);
      rawArrivals.push({ sec, isPulse: false });
    }
  }

  // 若启用 19:20 脉冲且非同总量消融，额外注入 18 组北核地铁脉冲需求
  if (events.metroPulse?.enabled && !events.metroPulse.sameTotalAblation) {
    const extra = events.metroPulse.extraGroups ?? 18;
    const pStart = events.metroPulse.timeSec;
    for (let k = 0; k < extra; k++) {
      rawArrivals.push({
        sec: pStart + Math.floor(rng() * 900),
        isPulse: true,
        forceNorth: true,
      });
    }
  }

  rawArrivals.sort((a, b) => a.sec - b.sec);

  return rawArrivals.map((item, idx) => {
    const id = `P${String(idx + 1).padStart(3, '0')}`;
    const rNorth = item.forceNorth ? 0.0 : rng();
    const isNightLate = item.sec >= 21 * 3600 + 25 * 60;
    // 78% 晚高峰取号集中在南北双核热店 (S01 正弘 / S11 国贸)，夜间转向农科路或双核收口前尾部
    let originStoreId = 'S01';
    let currentNodeId = 'A02';
    if (item.forceNorth) {
      originStoreId = 'S01';
      currentNodeId = rng() < 0.6 ? 'A01' : 'A02';
    } else if (isNightLate && rng() < 0.56) {
      originStoreId = rng() < 0.68 ? 'S08' : 'S07';
      currentNodeId = 'A08';
    } else if (rNorth < 0.46) {
      originStoreId = 'S01';
      currentNodeId = 'A02';
    } else if (rNorth < 0.80) {
      originStoreId = 'S11';
      currentNodeId = 'A13';
    } else {
      const altStores = ['S04', 'S05', 'S06', 'S09', 'S10'];
      originStoreId = altStores[Math.floor(rng() * altStores.length)];
      currentNodeId = STORE_MAP[originStoreId].nodeId;
    }

    const rSize = rng();
    const size = rSize < 0.54 ? 2 : rSize < 0.88 ? 4 : 6;
    const hasUmbrella = rng() < 0.46;
    const needsAccessible = rng() < 0.26;
    const baseOutdoor = hasUmbrella ? 240 + Math.floor(rng() * 140) : rng() < 0.72 ? 0 : 75;
    const maxOutdoorSec = Math.round(baseOutdoor * rainToleranceScale);
    const walkSpeedMps = 1.12 + rng() * 0.24;
    const maxWalkSec = 780 + Math.floor(rng() * 300); // 13-18 分钟最大步行耐受
    const patienceMin = 21 + Math.floor(rng() * 7); // 21-27 分钟总体等位耐心
    const willingToDivert = rng() < willingRate;
    const cuisines = ['正餐', '简餐', '轻食', '夜宵'];
    const preferredCuisine = isNightLate ? '夜宵' : cuisines[Math.floor(rng() * 2)];

    return {
      id,
      firstTicketSec: item.sec,
      originStoreId,
      currentNodeId,
      size,
      hasUmbrella,
      needsAccessible,
      maxOutdoorSec,
      walkSpeedMps,
      maxWalkSec,
      patienceDeadlineSec: item.sec + patienceMin * 60,
      willingToDivert,
      preferredCuisine,
      isPulse: item.isPulse,
      acceptSeed: hashChance(seed, id, 'divert-accept'),
    };
  });
}

/**
 * 构建 12 家商铺的初始物理桌位状态（16:00 初始化，热店天然高负荷占用）。
 */
function buildInitialTables(seed, turnoverScale = 1.0) {
  const rng = mulberry32(seed ^ 0x5f3759df);
  const tables = [];
  const storePaused = {};

  for (const store of STORES) {
    storePaused[store.id] = false;
    let seq = 1;
    for (const mix of store.tableMix) {
      for (let i = 0; i < mix.count; i++) {
        const id = `${store.id}-${mix.type}-${String(seq++).padStart(2, '0')}`;
        // 热店在晚高峰期间天然高占用且初始带排队压力
        const initialBusy = store.isHotHub ? rng() < 0.85 : rng() < 0.22;
        const readyAtSec = initialBusy
          ? SIM_START_SEC + Math.floor((6 + rng() * 18) * 60 * turnoverScale)
          : SIM_START_SEC;
        tables.push({
          id,
          storeId: store.id,
          tableType: mix.type,
          capacity: mix.capacity,
          version: 1,
          readyAtSec,
          validUntilSec: store.closeSec,
          lockedByPartyId: null,
          paused: false,
          occupiedUntilSec: initialBusy ? readyAtSec - store.cleanSec : 0,
          totalUsedMin: 0,
        });
      }
    }
  }
  return { tables, storePaused };
}

/**
 * 运行从 16:00 到 23:25 的完整离散事件仿真，并生成 5 分钟间隔检查点与全量台账。
 */
export function runFullSimulation({
  seed = 20261206,
  totalParties = 240,
  strategyId = 'mcmf',
  objectiveId = 'max_seated',
  events = DEFAULT_EVENTS,
  willingRate = 0.72,
  rainToleranceScale = 1.0,
  turnoverScale = 1.0,
  overrides = {},
  demandStream = null,
} = {}) {
  const arrivals =
    demandStream ||
    generateDemandStream({ seed, totalParties, events, willingRate, rainToleranceScale });

  const { tables } = buildInitialTables(seed, turnoverScale);
  const tableById = Object.fromEntries(tables.map((t) => [t.id, t]));
  const rng = mulberry32(seed ^ (strategyId === 'mcmf' ? 17 : strategyId === 'greedy' ? 13 : 11));

  // 运行中客组状态池
  const parties = arrivals.map((a) => ({
    ...a,
    status: 'not_arrived', // not_arrived | waiting | walking | reroute_needed | seated | abandoned
    targetStoreId: null,
    lockedTokenId: null,
    arriveAtTargetSec: null,
    seatedAtSec: null,
    onTime: false,
    diverted: false,
    walkSec: 0,
    outdoorSec: 0,
    openAirSec: 0,
    pendingSuggestedStoreId: null,
    offerCount: 0,
    excludedSummary: [],
    routeEdges: [],
    eventTags: a.isPulse ? ['metroPulse'] : [],
  }));

  const merchantLoadState = {};
  for (const s of STORES) {
    merchantLoadState[s.id] = {
      assigned: 0,
      capacityTotal: tables.filter((t) => t.storeId === s.id).length * 4,
      divertedIn: 0,
      seatedTotal: 0,
      emptyMinutes: 0,
    };
  }

  const checkpoints = [];
  const timelineSeries = [];
  let arrivalCursor = 0;

  // 关键离散时间网格：每 300s（5 分钟）滚算 + 四大冲击事件瞬间触发
  const tickSet = new Set();
  for (let t = SIM_START_SEC; t <= SETTLE_END_SEC; t += 300) tickSet.add(t);
  for (const ev of Object.values(events)) {
    if (ev?.enabled && ev.timeSec >= SIM_START_SEC && ev.timeSec <= SETTLE_END_SEC) {
      tickSet.add(ev.timeSec);
    }
  }
  const ticks = [...tickSet].sort((a, b) => a - b);

  // 为所有未锁定物理桌维护未来可释放就绪时刻（热店高积压 + 室内 0 露天店稀缺释出 + 固定散客占座波次）
  function refreshTableTokens(nowSec) {
    const activeTokens = [];
    const wave = Math.floor(nowSec / 900); // 15 分钟自然堂食波次，避免同窗反复改写
    for (let ti = 0; ti < tables.length; ti++) {
      const table = tables[ti];
      if (table.lockedByPartyId) continue;
      const store = STORE_MAP[table.storeId];
      const sched = getStoreSchedule(store, events);
      if (nowSec > sched.closeSec) continue;
      if (nowSec < store.openStartSec) continue;

      const isPeak = nowSec >= 18 * 3600 + 10 * 60 && nowSec <= 20 * 3600 + 55 * 60;
      let readyAt = Math.max(nowSec, table.readyAtSec);
      if (store.isHotHub) {
        // 两家核心热店在晚高峰承受大量存量现场客挤压，新到客原店等待普遍在 26-40 分钟
        const peakDelayMin = isPeak ? 26 + (hashChance(seed, table.id, `hot-${wave}`) * 14) : 7;
        if (readyAt <= nowSec + 180) {
          readyAt = Math.max(readyAt, nowSec + Math.round(peakDelayMin * 60 * turnoverScale));
        }
      } else if (isPeak) {
        // 室内 0 露天稀缺店 (S03/S12) 与正弘首层 (S02) 有较高散客上座率，每窗仅释出 1-2 张稀缺桌
        const ambientBusyRatio = store.isZeroOutdoorScarce ? 0.68 : store.id === 'S02' ? 0.72 : 0.35;
        const h = hashChance(seed, table.id, `ambient-${wave}`);
        if (h < ambientBusyRatio && readyAt <= nowSec + 120) {
          readyAt = Math.max(readyAt, nowSec + Math.round((16 + h * 18) * 60 * turnoverScale));
        }
      }

      if (readyAt <= nowSec + 1800) {
        activeTokens.push({
          id: table.id,
          storeId: table.storeId,
          tableType: table.tableType,
          capacity: table.capacity,
          readyAtSec: readyAt,
          validUntilSec: Math.min(sched.closeSec, readyAt + LOCK_HOLD_SEC),
          version: table.version,
          lockedByPartyId: null,
          paused: false,
        });
      }
    }
    return activeTokens;
  }

  let prevTick = SIM_START_SEC;

  for (const nowSec of ticks) {
    const dt = Math.max(0, nowSec - prevTick);
    prevTick = nowSec;

    // 1. 场景环境更新
    const { weather, netState } = getEnvAtTime(nowSec, events, overrides);

    // 统计空桌分钟数
    if (dt > 0) {
      for (const table of tables) {
        const st = STORE_MAP[table.storeId];
        const sched = getStoreSchedule(st, events);
        if (!table.lockedByPartyId && table.readyAtSec <= nowSec && nowSec >= st.openStartSec && nowSec <= sched.lastCallSec) {
          merchantLoadState[table.storeId].emptyMinutes += dt / 60;
        }
      }
    }

    // 2. 既有在途与桌位结算（到达、核销、翻台、超时弃单）
    for (const p of parties) {
      if (p.status === 'walking') {
        // 检查是否因 18:50 J/H 封控导致剩余路网受阻（标记事件影响）
        if (netState.jhClosed && p.routeEdges.some((eid) => eid.includes('E_JH_'))) {
          p.eventTags.push('jhClosure_rerouted');
          p.walkSec += 48; // 切换地面过街增加信号等灯与绕行耗时
          p.arriveAtTargetSec += 48;
          p.routeEdges = p.routeEdges.map((eid) =>
            eid.replace('E_JH_CORRIDOR_B1', 'E_A07_CROSS_L0').replace(/E_JH_PORTAL_[WE]_[FR]/g, 'E_A07_CROSS_L0_F'),
          );
        }
        if (nowSec >= p.arriveAtTargetSec) {
          const table = tableById[p.lockedTokenId];
          const seatSec = Math.max(p.arriveAtTargetSec, table ? table.readyAtSec : p.arriveAtTargetSec);
          const store = STORE_MAP[p.targetStoreId];
          p.status = 'seated';
          p.seatedAtSec = seatSec;
          p.onTime = seatSec - p.firstTicketSec <= ON_TIME_LIMIT_SEC;
          if (table) {
            table.lockedByPartyId = null;
            table.version += 1;
            const occupySec = Math.round((store.avgMealMin * 60 + store.cleanSec) * turnoverScale);
            table.readyAtSec = seatSec + occupySec;
            table.totalUsedMin += store.avgMealMin;
          }
          merchantLoadState[p.targetStoreId].seatedTotal += 1;
          if (p.diverted) merchantLoadState[p.targetStoreId].divertedIn += 1;
        }
      } else if (p.status === 'waiting') {
        if (nowSec > p.patienceDeadlineSec) {
          p.status = 'abandoned';
        }
      }
    }

    // 3. 新到客入列（按整数秒有序推进）
    while (arrivalCursor < parties.length && parties[arrivalCursor].firstTicketSec <= nowSec) {
      const p = parties[arrivalCursor++];
      const originSched = getStoreSchedule(STORE_MAP[p.originStoreId], events);
      if (p.firstTicketSec > originSched.lastCallSec) {
        // 若正弘/国贸已停取号，21:15 收口后客户改在周边寻找或标记收口影响
        p.eventTags.push('mallClosing_afterLastCall');
      }
      p.status = 'waiting';
      if (weather === 'drizzle') p.eventTags.push('drizzle');
      if (netState.jhClosed) p.eventTags.push('jhClosure');
    }

    // 4. 对当前所有待决策客组运行选定策略的滚动匹配
    const waitingPartiesAll = parties.filter((p) => p.status === 'waiting');
    if (waitingPartiesAll.length > 0 && nowSec < SETTLE_END_SEC) {
      let tokens = refreshTableTokens(nowSec);
      const tokenByIdMap = new Map(tokens.map((t) => [t.id, t]));

      // 4a. 坚持只等原店（willingToDivert === false）的客组严格按三策略统一的原店 FIFO 处理，确保 0% 换店意愿时三策略完全一致
      const originOnlyParties = waitingPartiesAll.filter((p) => !p.willingToDivert);
      for (const p of originOnlyParties) {
        const originTokens = tokens
          .filter(
            (t) =>
              t.storeId === p.originStoreId &&
              !t.lockedByPartyId &&
              t.capacity >= p.size &&
              t.capacity <= p.size + 2 &&
              t.readyAtSec <= p.patienceDeadlineSec,
          )
          .sort((a, b) => a.readyAtSec - b.readyAtSec || a.capacity - b.capacity || a.id.localeCompare(b.id));
        const tok = originTokens[0];
        if (!tok) continue;
        const table = tableById[tok.id];
        if (!table || table.lockedByPartyId) continue;
        tok.lockedByPartyId = p.id;
        table.lockedByPartyId = p.id;
        table.version += 1;
        p.targetStoreId = p.originStoreId;
        p.lockedTokenId = table.id;
        p.diverted = false;
        p.walkSec = 0;
        p.outdoorSec = 0;
        p.openAirSec = 0;
        p.arriveAtTargetSec = nowSec;
        if (table.readyAtSec <= nowSec) {
          const store = STORE_MAP[p.originStoreId];
          p.status = 'seated';
          p.seatedAtSec = nowSec;
          p.onTime = nowSec - p.firstTicketSec <= ON_TIME_LIMIT_SEC;
          table.lockedByPartyId = null;
          table.version += 1;
          table.readyAtSec = nowSec + Math.round((store.avgMealMin * 60 + store.cleanSec) * turnoverScale);
          table.totalUsedMin += store.avgMealMin;
          merchantLoadState[p.originStoreId].seatedTotal += 1;
        } else {
          p.status = 'walking';
        }
      }

      const waitingParties = waitingPartiesAll.filter((p) => p.status === 'waiting');
      tokens = tokens.filter((t) => !t.lockedByPartyId);
      if (waitingParties.length > 0 && tokens.length > 0) {
        const ctx = buildRoundContext({
          parties: waitingParties,
          tokens,
          nowSec,
          weather,
          netState,
          events,
          objectiveId,
        });

        let roundRes;
        if (strategyId === 'baseline') roundRes = solveBaseline(ctx);
        else if (strategyId === 'greedy') roundRes = solveGreedy(ctx);
        else roundRes = solveGlobalMCMF(ctx, merchantLoadState);

        for (const p of waitingParties) {
          const cand = ctx.partyCandidates.get(p.id);
          if (cand?.excludedStores?.length) {
            p.excludedSummary = cand.excludedStores.slice(0, 4);
          }
          const offer = roundRes.assignments[p.id];
          if (!offer) continue;

          p.pendingSuggestedStoreId = offer.storeId;
          p.offerCount += 1;

          const table = tableById[offer.tokenId];
          if (!table || table.lockedByPartyId) continue;

          // 原子锁桌并释放原号
          table.lockedByPartyId = p.id;
          table.version += 1;
          p.status = 'walking';
          p.targetStoreId = offer.storeId;
          p.lockedTokenId = table.id;
          p.diverted = offer.isDiverted;
          p.walkSec = offer.walkSec;
          p.outdoorSec = offer.outdoorSec;
          p.openAirSec = offer.openAirSec;
          p.arriveAtTargetSec = offer.arriveSec;
          p.routeEdges = offer.route?.edges || [];
          merchantLoadState[offer.storeId].assigned += 1;

          if (offer.walkSec === 0 && table.readyAtSec <= nowSec) {
            const store = STORE_MAP[offer.storeId];
            p.status = 'seated';
            p.seatedAtSec = nowSec;
            p.onTime = nowSec - p.firstTicketSec <= ON_TIME_LIMIT_SEC;
            table.lockedByPartyId = null;
            table.version += 1;
            table.readyAtSec = nowSec + Math.round((store.avgMealMin * 60 + store.cleanSec) * turnoverScale);
            table.totalUsedMin += store.avgMealMin;
            merchantLoadState[offer.storeId].seatedTotal += 1;
          }
        }
      }
      void tokenByIdMap;
    }

    // 记录时间序列点（仅统计真实发生到该时刻的累计口径，不重复累计）
    const arrivedCount = parties.filter((p) => p.status !== 'not_arrived').length;
    const settledArrivals = parties.filter(
      (p) => p.status === 'seated' || p.status === 'abandoned',
    );
    const onTimeCount = parties.filter((p) => p.status === 'seated' && p.onTime).length;
    const activeQueues = {};
    const availTables = {};
    for (const s of STORES) {
      activeQueues[s.id] = parties.filter((p) => p.status === 'waiting' && p.originStoreId === s.id).length;
      availTables[s.id] = tables.filter(
        (t) =>
          t.storeId === s.id &&
          !t.lockedByPartyId &&
          t.readyAtSec <= nowSec + 600 &&
          nowSec <= getStoreSchedule(s, events).lastCallSec,
      ).length;
    }

    timelineSeries.push({
      sec: nowSec,
      clock: formatSimClock(nowSec),
      weather,
      jhClosed: netState.jhClosed,
      arrivedCount,
      settledCount: settledArrivals.length,
      onTimeCount,
      // 主指标分母始终为截至当前全部已取号唯一客组数，不丢弃弃单或未结算者
      cumulativeOnTimeRate: arrivedCount > 0 ? onTimeCount / arrivedCount : 0,
      waitingCount: parties.filter((p) => p.status === 'waiting').length,
      walkingCount: parties.filter((p) => p.status === 'walking').length,
      activeQueues,
      availTables,
    });

    // 每 15 分钟保存轻量检查点快照
    if ((nowSec - SIM_START_SEC) % 900 === 0 || nowSec === SETTLE_END_SEC) {
      checkpoints.push({
        sec: nowSec,
        clock: formatSimClock(nowSec),
        arrivedCount,
        onTimeCount,
      });
    }
  }

  // 最终全天结算：确保仍未入座的滞留客组统一归入未按时入座，留在分母
  let seatedTotal = 0;
  let onTimeTotal = 0;
  let divertedSeated = 0;
  let abandonedTotal = 0;
  let totalOutdoorSec = 0;
  const waitDurationsSec = [];

  for (const p of parties) {
    if (p.status === 'waiting' || p.status === 'walking') {
      p.status = 'abandoned';
    }
    if (p.status === 'seated') {
      seatedTotal += 1;
      waitDurationsSec.push(Math.max(0, p.seatedAtSec - p.firstTicketSec));
      totalOutdoorSec += p.outdoorSec;
      if (p.onTime) onTimeTotal += 1;
      if (p.diverted) divertedSeated += 1;
    } else if (p.status === 'abandoned') {
      abandonedTotal += 1;
    }
  }

  waitDurationsSec.sort((a, b) => a - b);
  const p50WaitMin =
    waitDurationsSec.length > 0
      ? waitDurationsSec[Math.floor(waitDurationsSec.length * 0.5)] / 60
      : 0;
  const p90WaitMin =
    waitDurationsSec.length > 0
      ? waitDurationsSec[Math.floor(waitDurationsSec.length * 0.9)] / 60
      : 0;

  const divertedWalks = parties.filter((p) => p.status === 'seated' && p.diverted);
  const avgDivertWalkMin =
    divertedWalks.length > 0
      ? divertedWalks.reduce((acc, p) => acc + p.walkSec, 0) / divertedWalks.length / 60
      : 0;

  const totalPartiesCount = parties.length;
  const totalEmptyMin = Object.values(merchantLoadState).reduce((a, b) => a + b.emptyMinutes, 0);
  const totalRelayCapacity = Object.entries(merchantLoadState)
    .filter(([sid]) => !STORE_MAP[sid].isHotHub)
    .reduce((a, [, st]) => a + st.capacityTotal * 0.35, 0);

  const ledger = parties.map((p) => ({
    runId: `run-${seed}-${strategyId}`,
    branchId: overrides.branchId || 'main',
    seed,
    strategyId,
    objectiveId,
    policyVersion: POLICY_VERSION,
    networkVersion: NETWORK_VERSION,
    scenarioVersion: SCENARIO_VERSION,
    partyId: p.id,
    size: p.size,
    hasUmbrella: p.hasUmbrella,
    needsAccessible: p.needsAccessible,
    originStoreId: p.originStoreId,
    originStoreName: STORE_MAP[p.originStoreId].shortName,
    targetStoreId: p.targetStoreId,
    targetStoreName: p.targetStoreId ? STORE_MAP[p.targetStoreId].shortName : null,
    firstTicketSec: p.firstTicketSec,
    firstTicketClock: formatSimClock(p.firstTicketSec),
    seatedAtSec: p.seatedAtSec,
    seatedClock: p.seatedAtSec != null ? formatSimClock(p.seatedAtSec) : null,
    waitFromFirstSec: p.seatedAtSec != null ? p.seatedAtSec - p.firstTicketSec : null,
    onTime: p.onTime,
    status: p.status,
    diverted: p.diverted,
    walkSec: p.walkSec,
    outdoorSec: p.outdoorSec,
    openAirSec: p.openAirSec,
    excludedReasons: p.excludedSummary,
    routeEdges: p.routeEdges,
    eventTags: [...new Set(p.eventTags)],
  }));

  const kpis = {
    totalParties: totalPartiesCount,
    onTimeCount: onTimeTotal,
    onTimeRate: totalPartiesCount > 0 ? onTimeTotal / totalPartiesCount : 0,
    seatedTotal,
    abandonedTotal,
    abandonRate: totalPartiesCount > 0 ? abandonedTotal / totalPartiesCount : 0,
    divertedSeated,
    relayUtilization: totalRelayCapacity > 0 ? Math.min(1, divertedSeated / totalRelayCapacity) : 0,
    avgDivertWalkMin,
    totalOutdoorSec,
    p50WaitMin,
    p90WaitMin,
    totalEmptyMin: Math.round(totalEmptyMin),
  };

  return {
    meta: {
      seed,
      totalParties: totalPartiesCount,
      strategyId,
      objectiveId,
      scenarioVersion: SCENARIO_VERSION,
      networkVersion: NETWORK_VERSION,
      policyVersion: POLICY_VERSION,
      digest: computeCanonicalDigest(ledger),
    },
    kpis,
    merchantLoadState,
    timelineSeries,
    checkpoints,
    ledger,
  };
}

/**
 * 同步跑通三层策略对照（同一输入种子、需求流与突发事件），直接提供全天对比与差异。
 */
export function runThreeStrategySuite(params = {}) {
  const demandStream = generateDemandStream(params);
  const baseline = runFullSimulation({ ...params, strategyId: 'baseline', demandStream });
  const greedy = runFullSimulation({ ...params, strategyId: 'greedy', demandStream });
  const mcmf = runFullSimulation({ ...params, strategyId: 'mcmf', demandStream });

  return {
    demandCount: demandStream.length,
    baseline,
    greedy,
    mcmf,
    deltas: {
      mcmfVsBaselinePp: (mcmf.kpis.onTimeRate - baseline.kpis.onTimeRate) * 100,
      mcmfVsGreedyPp: (mcmf.kpis.onTimeRate - greedy.kpis.onTimeRate) * 100,
      mcmfExtraSeated: mcmf.kpis.onTimeCount - greedy.kpis.onTimeCount,
    },
  };
}

/**
 * 在同一仿真上下文中运行多参数敏感性矩阵（验证换店意愿 0–60%、露天上限、翻台速度波动下的稳健优势）。
 */
export function runSensitivityMatrix({ seed = 20261206, totalParties = 180, events = DEFAULT_EVENTS } = {}) {
  const rows = [];
  const willingCases = [0.0, 0.2, 0.4, 0.6];
  for (const w of willingCases) {
    const suite = runThreeStrategySuite({ seed, totalParties, events, willingRate: w });
    rows.push({
      group: 'willingRate',
      label: `换店意愿 ${Math.round(w * 100)}%`,
      param: w,
      baselineRate: suite.baseline.kpis.onTimeRate,
      greedyRate: suite.greedy.kpis.onTimeRate,
      mcmfRate: suite.mcmf.kpis.onTimeRate,
      deltaGreedyPp: suite.deltas.mcmfVsGreedyPp,
      deltaBasePp: suite.deltas.mcmfVsBaselinePp,
    });
  }

  for (const [label, scale] of [['严苛零露天 (0.0x)', 0.0], ['中等耐受 (0.5x)', 0.5], ['标准耐受 (1.0x)', 1.0]]) {
    const suite = runThreeStrategySuite({ seed, totalParties, events, rainToleranceScale: scale });
    rows.push({
      group: 'rainTolerance',
      label,
      param: scale,
      baselineRate: suite.baseline.kpis.onTimeRate,
      greedyRate: suite.greedy.kpis.onTimeRate,
      mcmfRate: suite.mcmf.kpis.onTimeRate,
      deltaGreedyPp: suite.deltas.mcmfVsGreedyPp,
      deltaBasePp: suite.deltas.mcmfVsBaselinePp,
    });
  }

  for (const [label, tScale] of [['翻台加快 (-20%)', 0.8], ['标准翻台 (基准)', 1.0], ['翻台偏慢 (+20%)', 1.2]]) {
    const suite = runThreeStrategySuite({ seed, totalParties, events, turnoverScale: tScale });
    rows.push({
      group: 'turnover',
      label,
      param: tScale,
      baselineRate: suite.baseline.kpis.onTimeRate,
      greedyRate: suite.greedy.kpis.onTimeRate,
      mcmfRate: suite.mcmf.kpis.onTimeRate,
      deltaGreedyPp: suite.deltas.mcmfVsGreedyPp,
      deltaBasePp: suite.deltas.mcmfVsBaselinePp,
    });
  }

  return rows;
}

/**
 * C 端交易状态机与库存守恒管理器：与 B 端共享同一时刻的门店余桌池与路网状态。
 */
export class LiveTransactionManager {
  constructor() {
    this.reset(18 * 3600 + 38 * 60);
  }

  reset(nowSec = 18 * 3600 + 38 * 60) {
    this.nowSec = nowSec;
    this.networkVersion = 1;
    this.storeStock = {};
    for (const s of STORES) {
      this.storeStock[s.id] = {
        paused: false,
        divertedInConfirmed: 0,
        tokens: s.tableMix.flatMap((m, mi) =>
          Array.from({ length: Math.max(1, Math.min(2, m.count)) }, (_, k) => ({
            id: `LIVE_${s.id}_${m.type}_${k + 1}`,
            storeId: s.id,
            tableType: m.type,
            capacity: m.capacity,
            readyAtSec: s.isHotHub ? nowSec + 2100 : nowSec + (mi === 0 && k === 0 ? 180 : 360),
            validUntilSec: s.closeSec,
            version: 1,
            lockedByPartyId: null,
            paused: false,
          })),
        ),
      };
    }
    this.parties = new Map();
    this.seq = 1;
  }

  bumpNetworkVersion() {
    this.networkVersion += 1;
  }

  setStorePaused(storeId, paused) {
    if (!this.storeStock[storeId]) return;
    this.storeStock[storeId].paused = Boolean(paused);
    for (const t of this.storeStock[storeId].tokens) {
      t.paused = Boolean(paused);
      t.version += 1;
    }
  }

  createTicket({
    originStoreId = 'S01',
    size = 2,
    hasUmbrella = true,
    needsAccessible = false,
    preferredCuisine = '简餐',
    nowSec = this.nowSec,
    weather = 'drizzle',
    netState = {},
    events = DEFAULT_EVENTS,
    objectiveId = 'max_seated',
  }) {
    this.nowSec = nowSec;
    const origin = STORE_MAP[originStoreId] || STORE_MAP.S01;
    const id = `C_GUEST_${String(this.seq++).padStart(3, '0')}`;
    const party = {
      id,
      originStoreId: origin.id,
      currentNodeId: origin.nodeId,
      firstTicketSec: nowSec,
      patienceDeadlineSec: nowSec + 28 * 60,
      size,
      hasUmbrella,
      needsAccessible,
      maxOutdoorSec: hasUmbrella ? 240 : 0,
      walkSpeedMps: 1.25,
      maxWalkSec: 960,
      preferredCuisine,
      willingToDivert: true,
      status: 'waiting_origin',
      originHoldActive: true,
      lockedTokenId: null,
      targetStoreId: null,
      activeRoute: null,
      walkProgressM: 0,
      preorder: null,
      checkedInAtSec: null,
      onTime: false,
      history: [{ sec: nowSec, action: 'ORIGIN_TICKET_ISSUED', storeId: origin.id }],
    };
    this.parties.set(id, party);
    const quote = this.quoteParty(id, { nowSec, weather, netState, events, objectiveId });
    return { party, quote };
  }

  quoteParty(partyId, { nowSec = this.nowSec, weather = 'drizzle', netState = {}, events = DEFAULT_EVENTS, objectiveId = 'max_seated' } = {}) {
    const party = this.parties.get(partyId);
    if (!party) return null;
    this.nowSec = nowSec;

    const activeTokens = [];
    for (const s of STORES) {
      const st = this.storeStock[s.id];
      if (!st || st.paused) continue;
      for (const t of st.tokens) {
        if (!t.lockedByPartyId && !t.paused) activeTokens.push(t);
      }
    }

    const ctx = buildRoundContext({
      parties: [party],
      tokens: activeTokens,
      nowSec,
      weather,
      netState,
      events,
      objectiveId,
    });
    const cand = ctx.partyCandidates.get(party.id);
    const offeredStores = new Set([party.originStoreId]);
    const divertedOffers = [];
    for (const offer of cand.feasibleOffers) {
      if (offeredStores.has(offer.storeId)) continue;
      offeredStores.add(offer.storeId);
      divertedOffers.push(offer);
      if (divertedOffers.length === 3) break;
    }
    const originEtaMin = STORE_MAP[party.originStoreId].baseWaitMin;

    return {
      partyId: party.id,
      nowSec,
      networkVersion: this.networkVersion,
      originStoreId: party.originStoreId,
      originEtaMin,
      timeoutRisk: originEtaMin > 25,
      offers: divertedOffers,
      excludedStores: cand.excludedStores.filter((e) => e.storeId !== party.originStoreId),
    };
  }

  /**
   * 原子锁桌提交：校验 tableVersion + networkVersion + 原号状态；若抢桌冲突则保原号并刷新报价。
   */
  commitAcceptOffer({
    partyId,
    offer,
    networkVersion,
    nowSec = this.nowSec,
    weather = 'drizzle',
    netState = {},
    events = DEFAULT_EVENTS,
    objectiveId = 'max_seated',
  }) {
    const party = this.parties.get(partyId);
    if (!party) return { ok: false, reason: 'PARTY_NOT_FOUND' };
    if (party.status === 'seated') return { ok: false, reason: 'ALREADY_SEATED', party };

    // 校验路网版本
    if (networkVersion != null && networkVersion !== this.networkVersion) {
      return {
        ok: false,
        conflictCode: 'NETWORK_CHANGED',
        message: '路网或通道状态刚发生变化，已为您保留原号并刷新路线报价',
        party,
        refreshedQuote: this.quoteParty(partyId, { nowSec, weather, netState, events, objectiveId }),
      };
    }

    // 幂等检查：重复点击同一锁桌请求
    if (party.status === 'walking' && party.lockedTokenId === offer.tokenId) {
      return { ok: true, idempotent: true, party };
    }

    const storeBucket = this.storeStock[offer.storeId];
    const token = storeBucket?.tokens.find((t) => t.id === offer.tokenId);
    if (
      !storeBucket ||
      storeBucket.paused ||
      !token ||
      token.paused ||
      token.lockedByPartyId ||
      token.version !== offer.tableVersion
    ) {
      return {
        ok: false,
        conflictCode: 'TABLE_CONFLICT',
        message: '目标桌位刚被锁定或版本已更新，已安全保留原号并重新报价',
        party,
        refreshedQuote: this.quoteParty(partyId, { nowSec, weather, netState, events, objectiveId }),
      };
    }

    // 若此前已锁定其他桌位（例如改派），先原子释放旧锁
    if (party.lockedTokenId && party.lockedTokenId !== token.id) {
      this._releaseToken(party.lockedTokenId);
    }

    token.lockedByPartyId = party.id;
    token.version += 1;
    party.originHoldActive = false; // 锁新桌后才释放原店排队号
    party.lockedTokenId = token.id;
    party.targetStoreId = offer.storeId;
    party.activeRoute = offer.route;
    party.walkProgressM = 0;
    party.status = 'walking';
    party.offerAccepted = offer;
    if (party.preorder && party.preorder.storeId !== offer.storeId) {
      party.preorder.needsReconfirm = true;
    }
    party.history.push({
      sec: nowSec,
      action: 'TABLE_LOCKED_AND_ORIGIN_RELEASED',
      storeId: offer.storeId,
      tokenId: token.id,
      version: token.version,
    });

    return { ok: true, party, tokenVersion: token.version };
  }

  _releaseToken(tokenId) {
    for (const bucket of Object.values(this.storeStock)) {
      const t = bucket.tokens.find((x) => x.id === tokenId);
      if (t) {
        t.lockedByPartyId = null;
        t.version += 1;
        return true;
      }
    }
    return false;
  }

  /**
   * 模拟在途突发封控后从当前已走位置重规划（不回跳原点、不穿越封控）。
   */
  triggerInTransitReroute({
    partyId,
    transitState,
    nowSec = this.nowSec,
    weather = 'drizzle',
    netState = {},
    events = DEFAULT_EVENTS,
    objectiveId = 'max_seated',
  }) {
    const party = this.parties.get(partyId);
    if (!party || party.status !== 'walking') return null;
    this.nowSec = nowSec;
    party.transit = transitState;
    party.status = 'reroute_needed';
    party.history.push({ sec: nowSec, action: 'IN_TRANSIT_CLOSURE_DETECTED', transit: transitState });
    const quote = this.quoteParty(partyId, { nowSec, weather, netState, events, objectiveId });
    return { party, quote };
  }

  setMockPreorder(partyId, combo) {
    const party = this.parties.get(partyId);
    if (!party || !party.targetStoreId) return null;
    if (!combo) {
      party.preorder = null;
      party.history.push({ sec: this.nowSec, action: 'MOCK_PREORDER_CANCELLED' });
      return party;
    }
    party.preorder = {
      comboId: combo.id,
      name: combo.name,
      storeId: party.targetStoreId,
      tokenId: party.lockedTokenId,
      mockOnly: true,
      noPayment: true,
      needsReconfirm: false,
      status: 'confirmed_mock',
    };
    party.history.push({ sec: this.nowSec, action: 'MOCK_PREORDER_CONFIRMED', comboId: combo.id });
    return party;
  }

  /**
   * 模拟到店核销入座（严格幂等：同一客组只入座一次，首次取号计时 <= 1500s 计入主指标）。
   */
  completeCheckIn(partyId, arrivalSec = this.nowSec) {
    const party = this.parties.get(partyId);
    if (!party) return { ok: false, reason: 'PARTY_NOT_FOUND' };
    if (party.status === 'seated') {
      return { ok: true, idempotent: true, party };
    }
    const store = STORE_MAP[party.targetStoreId];
    if (!store) return { ok: false, reason: 'NO_TARGET_STORE' };

    const elapsedSec = Math.max(0, Math.round(arrivalSec - party.firstTicketSec));
    party.status = 'seated';
    party.checkedInAtSec = arrivalSec;
    party.onTime = elapsedSec <= ON_TIME_LIMIT_SEC;
    party.elapsedSec = elapsedSec;
    if (party.lockedTokenId) {
      for (const bucket of Object.values(this.storeStock)) {
        const t = bucket.tokens.find((x) => x.id === party.lockedTokenId);
        if (t) {
          t.lockedByPartyId = null;
          t.readyAtSec = arrivalSec + store.avgMealMin * 60 + store.cleanSec;
          t.version += 1;
        }
      }
    }
    if (party.targetStoreId !== party.originStoreId && this.storeStock[party.targetStoreId]) {
      this.storeStock[party.targetStoreId].divertedInConfirmed += 1;
    }
    party.history.push({
      sec: arrivalSec,
      action: 'CHECKIN_SEATED',
      storeId: party.targetStoreId,
      onTime: party.onTime,
      elapsedSec,
    });
    return { ok: true, idempotent: false, party };
  }

  getStockSummary() {
    const out = {};
    for (const s of STORES) {
      const b = this.storeStock[s.id];
      out[s.id] = {
        paused: b.paused,
        available: b.tokens.filter((t) => !t.lockedByPartyId && !t.paused).length,
        locked: b.tokens.filter((t) => Boolean(t.lockedByPartyId)).length,
        divertedInConfirmed: b.divertedInConfirmed,
      };
    }
    return out;
  }
}
