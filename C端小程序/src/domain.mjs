import {
  SIM_START_SEC, ARRIVAL_END_SEC, STORES, STORE_MAP, ON_TIME_LIMIT_SEC,
  DEFAULT_EVENTS, OBJECTIVE_PRESETS, formatSimClock, getStoreSchedule,
} from '../../漫游源码/src/ops/scenarios.js';
import { findBestRoute } from '../../漫游源码/src/ops/routing.js';
import { generateCandidatesForParty } from '../../漫游源码/src/ops/matching.js';
import { getEnvAtTime, runThreeStrategySuite } from '../../漫游源码/src/ops/simulation.js';

export const SIM_CONFIG = { seed: 20261206, totalParties: 240 };
export const SCENES = [
  { sec: 18 * 3600 + 10 * 60, name: '晚高峰到达', tag: '晴朗', icon: 'sun' },
  { sec: DEFAULT_EVENTS.drizzle.timeSec, name: '突发细雨', tag: '雨天', icon: 'rain' },
  { sec: DEFAULT_EVENTS.jhClosure.timeSec, name: 'J/H 通道封控', tag: '假设', icon: 'closed' },
  { sec: DEFAULT_EVENTS.mallClosing.timeSec, name: '双 Mall 闭店', tag: '夜宵接力', icon: 'moon' },
];
export const ENTRIES = {
  metro: { name: '东风路站 F 口出站码', short: '东风路 F 口', node: 'A01', store: 'S01', icon: 'train' },
  north: { name: '正弘城热店排队立牌码', short: '正弘城排队', node: 'A02', store: 'S01', icon: 'ticket', queued: true },
  south: { name: '国贸 360 广场立牌码', short: '国贸 360 广场', node: 'A13', store: 'S11', icon: 'building' },
  plaza: { short: '正弘城广场', node: 'A02', store: 'S01', icon: 'pin' },
  jh: { short: '关虎屯 H 口', node: 'A07W', store: 'S01', icon: 'train' },
  guomao: { short: '国贸热店排队', node: 'A13', store: 'S11', icon: 'ticket', queued: true },
};
export const SCANS = ['metro', 'north', 'south'];
export const CUISINES = ['', '正餐', '简餐', '轻食', '夜宵'];
export const SORT_MODES = ['最快吃上', '离我最近', '雨天零露天'];
export const THRESHOLD = { quiet: 8, busy: 20 };
export const DISCLAIMER = '纯离线仿真模拟 · 零真实支付 / 零真实商业接口';
export const HYPOTHESIS = '18:50 关虎屯 J/H 通道封控为锚定郑州地铁公开维修公告的假设推演开关';
export const PERKS = {
  S01: '候位赠酸梅饮', S02: '谷物碗赠暖饮', S03: '赠热菌菇汤', S04: '免等先下锅',
  S05: '满 ¥88 减 ¥12', S06: '赠豫味小菜', S07: '赠当日小食', S08: '烤串拼盘加量',
  S09: '赠暖胃热茶', S10: '赠砂锅配菜', S11: '候位赠花茶', S12: '赠暖胃小食',
};
export const WHY = {
  RAIN_LIMIT_EXCEEDED: '淋雨时间太长', WALK_TOO_FAR: '步行超过上限',
  STORE_CLOSED: '已过取号时间', TABLE_TYPE_MISMATCH: '桌型不合适',
  NO_AVAILABLE_TABLE: '没有可锁的桌', CORRIDOR_CLOSED: '封控后无法抵达',
  ACCESSIBILITY_BLOCKED: '无合适的无障碍路线', PAST_PATIENCE: '等位或用餐会超时',
  PREFERENCE_ORIGIN_ONLY: '已选择只等原店',
};

export const minutes = seconds => Math.ceil(Math.max(0, seconds) / 60);
export const clock = formatSimClock;
export const duration = seconds => {
  const n = Math.ceil(Math.max(0, seconds));
  return [Math.floor(n / 60), n % 60].map(x => String(x).padStart(2, '0')).join(':');
};
export const pct = ratio => (100 * ratio).toFixed(1) + '%';
export const signed = n => n > 0 ? '+' + n : String(n);
export const defaults = () => ({
  nowSec: SCENES[1].sec, entry: 'plaza', size: 2, cuisine: '', sort: 0, accessible: false,
  rainLimit: 240, closure: false,
});
export const runSuite = () => runThreeStrategySuite(SIM_CONFIG);
export function environment({ nowSec, closure, weatherOverride }) {
  return { nowSec, ...getEnvAtTime(nowSec, DEFAULT_EVENTS, { jhClosedOverride: closure ? true : undefined, weatherOverride }) };
}

export function checkpoint(suite, nowSec) {
  // 同 B 端运营表，在相邻的 5 分钟时间序列帧之间插值。15 分钟摘要不包含门店数据。
  const t = Math.max(SIM_START_SEC, Math.min(nowSec, ARRIVAL_END_SEC));
  const frames = suite.mcmf.timelineSeries;
  const i = frames.findIndex(f => f.sec >= t);
  const b = frames[i], a = frames[Math.max(0, i - 1)];
  const r = a === b ? 0 : (t - a.sec) / (b.sec - a.sec);
  const blend = (v, w) => Math.round(v + r * (w - v));
  const stores = Object.fromEntries(STORES.map(s => {
    const id = s.id;
    const queue = blend(a.activeQueues[id], b.activeQueues[id]);
    const tables = blend(a.availTables[id], b.availTables[id]);
    const sched = getStoreSchedule(s);
    const upcoming = t < sched.openStartSec;
    const open = !upcoming && t <= sched.lastCallSec;
    const capacity = s.tableMix.reduce((n, m) => n + m.count, 0);
    const free = open ? Math.max(0, tables - queue) : 0;
    // 等位分钟为消费端估计，非仿真 KPI。基础候位 + 排在前面的组均摊的翻台时间。
    const wait = open ? s.baseWaitMin + Math.ceil(queue * s.avgMealMin / capacity) : null;
    const tone = !open ? 'off' : wait >= THRESHOLD.busy || !free ? 'red'
      : wait >= THRESHOLD.quiet || free < capacity / 3 ? 'amber' : 'green';
    return [id, { ...s, open, upcoming, queue, tables: open ? tables : 0, free, wait, tone,
      status: upcoming ? clock(sched.openStartSec) + ' 开始' : !open ? '停止取号' : wait + ' 分',
      comfort: { green: '宽松', amber: '较忙', red: '拥挤', off: '暂停接待' }[tone],
    }];
  }));
  return { stores, arrived: blend(a.arrivedCount, b.arrivedCount), waiting: blend(a.waitingCount, b.waitingCount) };
}

export function businessLedger(suite) {
  return ['S03', 'S04', 'S05', 'S08', 'S10', 'S12'].map(id => {
    const before = suite.baseline.merchantLoadState[id].seatedTotal;
    const after = suite.mcmf.merchantLoadState[id].seatedTotal;
    return { id, name: STORE_MAP[id].shortName, before, after, gain: after - before,
      growth: before ? signed(+((after - before) * 100 / before).toFixed(1)) + '%' : '新增' };
  });
}

export function waitWindow(waitMin, elapsedSec = 0) {
  const remaining = Math.max(0, waitMin * 60 - elapsedSec);
  return { remaining, stroll: Math.max(0, remaining - 360), remind: remaining <= 360 };
}

export function comparisonWait({ journey, frame, queueElapsed = 0 }) {
  const ref = frame.stores[journey.party.originStoreId].wait;
  if (ref == null || !journey.ticket) return ref;
  return minutes(waitWindow(ref,queueElapsed).remaining);
}
export function savedTime(ref, cost) {
  if (ref == null) return '热店已停号';
  const savings = ref - minutes(cost);
  return savings >= 0 ? `较热店省 ${savings} 分钟` : `比热店多 ${-savings} 分钟`;
}

export function shortTour(opts, store, waitMin) {
  const { weather, netState } = environment(opts);
  const south = store.id === 'S11', wet = weather === 'drizzle';
  const stops = south
    ? [['A14', '国贸 B1 暖饮'], ['A13', '国贸首层逛展'], ['A12', '关虎屯街角散步']]
    : [['A03', '正弘 B1 暖饮'], ['A02', '正弘首层轻逛'], ['A04', '交行钟楼打卡']];
  const points = [], legs = [];
  let from = store.nodeId, total = 0;
  const route = (to, start = from) => findBestRoute({
    fromNodeId: start, toNodeId: to, weather, netState, needsAccessible: opts.accessible,
    maxOutdoorSec: wet ? 0 : Infinity,
  });
  const available = waitWindow(waitMin).stroll;
  for (const [node, name] of stops) {
    const there = route(node), back = route(store.nodeId, node);
    if (!there.feasible || !back.feasible || total + there.totalSec + back.totalSec > available) continue;
    points.push({ node, name, travel: there.totalSec });
    legs.push(...there.edges);
    total += there.totalSec;
    from = node;
  }
  const back = route(store.nodeId);
  return { points, route: { feasible: true, edges: [...legs, ...back.edges], totalSec: total + back.totalSec } };
}

export function routesFrom(opts) {
  const { weather, netState } = environment(opts);
  return Object.fromEntries(STORES.map(s => [s.id, findBestRoute({
    fromNodeId: ENTRIES[opts.entry].node, toNodeId: s.nodeId, weather, netState,
    maxWalkSec: Infinity, maxOutdoorSec: Infinity, needsAccessible: opts.accessible,
  })]));
}

export function rankedList(opts, frame, routes) {
  const score = s => opts.sort === 1 ? routes[s.id].lengthM : opts.sort === 2 ? routes[s.id].openAirSec
    : Math.max(s.wait * 60, routes[s.id].totalSec);
  return Object.values(frame.stores).filter(s => !opts.cuisine || s.cuisine === opts.cuisine)
    .sort((a, b) => Number(b.open) - Number(a.open) || score(a) - score(b)
      || routes[a.id].lengthM - routes[b.id].lengthM || a.wait - b.wait);
}

// 原始原因码、原始耗时与报价版本全部来自共享引擎。只对去重后的门店做 C 端偏好排序。
export function candidates(tx, party, opts, held = null) {
  // 已锁顾客的在途分析只对本人重放自己的令牌。去锁的是只读报价副本，实际库存始终保持独占。
  const tokensByStore = Object.fromEntries(STORES.map(({ id }) => [
    id, held?.storeId === id && held.lockedByPartyId === party.id
      ? [{ ...held, lockedByPartyId:null }] : tx.storeStock[id].tokens,
  ]));
  const result = generateCandidatesForParty({ party, tokensByStore, ...environment(opts), events: DEFAULT_EVENTS });
  const unique = new Map();
  for (const o of result.feasibleOffers) if (!unique.has(o.storeId)) unique.set(o.storeId, o);
  const match = o => Boolean(opts.cuisine && STORE_MAP[o.storeId].cuisine === opts.cuisine);
  const tie = o => environment(opts).weather === 'drizzle' && STORE_MAP[o.storeId].layer === 'B1';
  const offers = [...unique.values()].filter(o => o.isDiverted).sort((a, b) =>
    Number(match(b)) - Number(match(a)) ||
    (opts.sort === 1 ? a.lengthM - b.lengthM : opts.sort === 2 ? a.openAirSec - b.openAirSec : a.seatSec - b.seatSec) ||
    a.secCost - b.secCost || Number(tie(b)) - Number(tie(a)) || a.storeId.localeCompare(b.storeId));
  return {
    offers, top: offers.slice(0, 3), networkVersion: tx.networkVersion,
    exclusions: Object.fromEntries(result.excludedStores.map(x => [x.storeId, x])),
    byStore: Object.fromEntries(unique),
  };
}

// 引擎只对“首次取号到入座”计一次时间成本。拆出步行后，剩下的是到店后的净等位。
export function breakdown(o) {
  const w = OBJECTIVE_PRESETS.max_seated.weights, p = o.scoreParts;
  const walk = Math.min(p.normWait, o.walkSec / ON_TIME_LIMIT_SEC);
  return {
    wait: (p.normWait - walk) * w.w, walk: walk * w.w,
    rain: p.normOutdoor * w.e, pref: p.normPref * w.p + p.normChurn * w.r,
    fairWeight: w.f, scarce: p.scarceOpportunityPenalty, individual: o.secCost, weights: w,
  };
}
