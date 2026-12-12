import { DEFAULT_EVENTS, LOCK_HOLD_SEC, STORE_MAP, getStoreSchedule } from '../../漫游源码/src/ops/scenarios.js';
import { EDGE_MAP, NETWORK_NODES, sampleEdgePose } from '../../漫游源码/src/ops/network.js';
import { findBestRoute } from '../../漫游源码/src/ops/routing.js';
import { LiveTransactionManager } from '../../漫游源码/src/ops/simulation.js';
import { candidates, ENTRIES, environment } from './domain.mjs';

export const IDLE_SEC = 300, GRACE_SEC = 60;
export function segments(route) {
  const parts = [];
  if (route?.transitPrefix) {
    const p = route.transitPrefix;
    parts.push({ edge: EDGE_MAP[p.edgeId], start: p.startDistM, end: p.endDistM });
  }
  for (const id of route?.edges || []) parts.push({ edge: EDGE_MAP[id], start: 0, end: EDGE_MAP[id].lengthM });
  return parts;
}

export function positionAt(route, distance, fallback) {
  const list = segments(route);
  let left = Math.max(0, distance);
  for (const part of list) {
    if (left < part.end - part.start) {
      const m = part.start + left;
      return { pose: sampleEdgePose(part.edge, m), transit: { edgeId: part.edge.id, edgeProgressM: m } };
    }
    left -= part.end - part.start;
  }
  return { pose: NETWORK_NODES[list.at(-1)?.edge.to || fallback], transit: null };
}

// 多边路径的搜索标签有时只保留累计长度和后续边。按首条后续边的起点恢复用于画图的在途前缀。
// 不重算指标，不向求解图中添加任何边。
function withPrefix(route, transit) {
  if (!route.feasible || !transit || route.transitPrefix || !route.edges?.length) return route;
  const edge = EDGE_MAP[transit.edgeId];
  const next = EDGE_MAP[route.edges[0]].from;
  const forward = next === edge.to;
  if (!forward && next !== edge.from) return route;
  const id = forward ? edge.id : edge.pairId + (edge.id.endsWith('_F') ? '_R' : '_F');
  const m = forward ? transit.edgeProgressM : edge.lengthM - transit.edgeProgressM;
  if (m >= edge.lengthM) return route;
  return { ...route, transitPrefix: { edgeId:id, startDistM:m, endDistM:edge.lengthM,
    startPose:sampleEdgePose(edge,transit.edgeProgressM) } };
}

// 这个适配器只维护 H5 的凭据、导航时钟和确认流程。交易、报价、令牌版本与在途路径均用原引擎。
export class Journey {
  constructor(opts, savedTicket = null) {
    this.opts = { ...opts };
    const entry = ENTRIES[opts.entry];
    this.tx = new LiveTransactionManager();
    this.tx.reset(opts.nowSec);
    for (const id in this.tx.storeStock) {
      if (opts.nowSec < getStoreSchedule(STORE_MAP[id]).openStartSec) this.tx.setStorePaused(id, true);
    }
    const { party } = this.tx.createTicket({
      originStoreId: entry.store, size: opts.size, hasUmbrella: opts.rainLimit > 0,
      preferredCuisine: opts.cuisine || null, needsAccessible: opts.accessible, ...environment(opts),
    });
    // createTicket 默认将顾客放在原店。扫码入口可能位于独立的 F 口或 H 口，须按真实节点重新报价。
    party.currentNodeId = entry.node;
    party.maxOutdoorSec = opts.rainLimit;
    this.party = party;
    this.coupon = null;
    this.ticket = savedTicket || (entry.queued && opts.nowSec <= getStoreSchedule(STORE_MAP[entry.store]).lastCallSec
      ? { id: party.id, storeId: entry.store, issuedSec: opts.nowSec, status: 'waiting' } : null);
    this.refresh();
    this.resetClock();
  }

  refresh() {
    this.engineQuote = this.tx.quoteParty(this.party.id, environment(this.opts));
    this.quotes = candidates(this.tx, this.party, this.opts);
  }

  resetClock() {
    this.returnedCoupon = null;
    this.elapsed = this.walkElapsed = this.idle = 0;
    this.rate = 1;
    this.paused = this.warning = false;
    this.reroute = null;
    this.repriced = false;
    this.reason = '';
  }

  get active() { return ['walking', 'reroute_needed'].includes(this.party.status); }
  get route() { return this.party.activeRoute; }
  get remaining() { return Math.max(0, LOCK_HOLD_SEC - this.elapsed); }
  get now() { return this.opts.nowSec + Math.floor(this.elapsed); }
  get distance() { return Math.max(0, (this.route?.lengthM || 0) - this.party.walkProgressM); }
  get eta() { return Math.max(0, (this.route?.totalSec || 0) - this.walkElapsed); }
  get position() { return positionAt(this.route, this.party.walkProgressM, this.party.currentNodeId); }
  get grace() { return Math.max(0, IDLE_SEC + GRACE_SEC - this.idle); }

  commitLock(offer, networkVersion = this.quotes.networkVersion) {
    if (!offer || offer.partyId !== this.party.id || this.party.status !== 'waiting_origin')
      return { ok: false, reason: 'INVALID_QUOTE' };
    const result = this.tx.commitAcceptOffer({
      partyId: this.party.id, offer, networkVersion, ...environment(this.opts),
    });
    if (!result.ok) { this.refresh(); return result; }
    this.resetClock();
    // 原子交易释放原店活动号。外层保留同一原号与取号时间的恢复凭据，避免同时占两店库存。
    if (this.ticket) this.ticket.status = 'frozen';
    return result;
  }

  release(reason = 'cancel') {
    const p = this.party;
    if (!this.active) return false;
    const token = this.tx.storeStock[p.targetStoreId].tokens.find(t => t.id === p.lockedTokenId);
    if (!token || token.lockedByPartyId !== p.id || !this.tx._releaseToken(token.id)) return false;
    if (p.preorder) this.tx.setMockPreorder(p.id, null);
    p.history.push({ sec: this.now, action: 'LIVE_LOCK_RELEASED', tokenId: token.id, reason });
    Object.assign(p, { lockedTokenId: null, targetStoreId: null, offerAccepted: null, status: 'waiting_origin',
      originHoldActive: true, activeRoute: null, transit: null, walkProgressM: 0 });
    if (this.ticket) this.ticket.status = 'waiting';
    if (this.coupon) {
      this.coupon.tokenId = null;
      this.coupon.returned = true;
      this.returnedCoupon = this.coupon;
      this.coupon = null;
    }
    this.reason = reason;
    this.repriced = false;
    this.reroute = null;
    this.warning = false;
    this.refresh();
    return true;
  }

  advance(wallSec) {
    if (!this.active || wallSec <= 0) return;
    const moving = !(this.paused || this.reroute || this.warning);
    const dt = wallSec * (moving ? this.rate : 1);
    const timeToDoor = this.route.lengthM ? this.eta : Math.max(0, this.party.offerAccepted.readyAtSec - this.now);
    const step = moving ? Math.min(dt, timeToDoor) : dt;
    this.elapsed += step;
    this.tx.nowSec = this.now;
    if (!this.remaining) { this.release('expired'); return; }
    if (!moving) {
      if (!this.reroute) {
        this.idle += step;
        if (!this.grace) this.release('no-show');
        else if (this.idle >= IDLE_SEC) this.warning = true;
      }
      return;
    }
    this.walkElapsed += step;
    this.idle = 0;
    const fraction = this.route.totalSec ? Math.min(1, this.walkElapsed / this.route.totalSec) : 1;
    this.party.walkProgressM = this.route.lengthM * fraction;
    if (timeToDoor <= dt) this.checkIn();
  }

  simulateStop() {
    if (!this.active || this.reroute || this.warning) return;
    this.paused = true;
    this.advance(Math.max(0, IDLE_SEC - this.idle));
  }

  resume() {
    if (!this.active || this.reroute) return;
    this.paused = this.warning = false;
    this.idle = 0;
  }

  triggerReroute(sceneSec = this.opts.nowSec) {
    if (this.party.status !== 'walking' || this.warning) return null;
    const p = this.party;
    const transitState = this.position.transit;
    const previous = this.route;
    const before = { totalSec: this.eta, outdoorSec: this.remainingRain(), lengthM: this.distance };
    this.opts.closure = true;
    this.tx.bumpNetworkVersion();
    const args = { ...environment({ ...this.opts, nowSec:sceneSec }), nowSec: this.now, events: DEFAULT_EVENTS };
    const rerouted = this.tx.triggerInTransitReroute({ partyId: p.id, transitState, ...args });
    if (!rerouted) return null;
    // quoteParty 排除了自己的已锁令牌。继续去同一家时保留原锁，用同源寻路器从当前边重算。
    const solve = maxOutdoorSec => findBestRoute({
      fromNodeId: p.currentNodeId, toNodeId: STORE_MAP[p.targetStoreId].nodeId,
      weather: args.weather, netState: args.netState, walkSpeedMps: p.walkSpeedMps,
      maxWalkSec: Math.min(p.maxWalkSec, this.remaining), maxOutdoorSec,
      needsAccessible: p.needsAccessible, transit: transitState,
    });
    let after = solve(p.maxOutdoorSec);
    let needsConsent = false;
    if (!after.feasible && after.reasonCode === 'RAIN_LIMIT_EXCEEDED' && p.hasUmbrella && p.maxOutdoorSec < 240) {
      const optional = solve(240);
      if (optional.feasible) { after = optional; needsConsent = true; }
    }
    this.reroute = {
      before, after: withPrefix(after,transitState), needsConsent, weather:args.weather, networkVersion: this.tx.networkVersion, quote: rerouted.quote,
      affected: segments(previous).slice(Math.max(0,segments(previous).findIndex(({edge}) =>
        edge.id === transitState?.edgeId))).some(({ edge }) => edge.closeableBy === 'jhClosure'),
    };
    return this.reroute;
  }

  remainingRain() {
    const parts = segments(this.route);
    const exposure = m => {
      let total = 0;
      for (const { edge, start, end } of parts) {
        const dist = end - start;
        total += Math.max(0, dist - m) * edge.openRatio;
        m = Math.max(0, m - dist);
      }
      return total;
    };
    const ratio = exposure(0) ? exposure(this.party.walkProgressM) / exposure(0) : 0;
    return Math.round(this.route.outdoorSec * ratio);
  }

  acceptReroute() {
    const change = this.reroute;
    if (!change || !change.after.feasible || change.after.totalSec >= this.remaining ||
        change.networkVersion !== this.tx.networkVersion || !this.active) return false;
    const p = this.party;
    const held = this.tx.storeStock[p.targetStoreId].tokens.find(t => t.id === p.lockedTokenId);
    if (held?.lockedByPartyId !== p.id) return false;
    if (change.needsConsent) p.maxOutdoorSec = this.opts.rainLimit = 240;
    this.opts.weatherOverride = change.weather;
    // 用当前真实边进度和原取号时间重跑 12 店诊断，白盒展示同一轮报价。已锁桌不重新抢占。
    const current = candidates(this.tx,p,{ ...this.opts, nowSec:this.now },held);
    if (current.byStore[p.targetStoreId]) {
      this.quotes = current;
      this.repriced = true;
    }
    p.activeRoute = change.after;
    p.status = 'walking';
    p.history.push({ sec: this.now, action: 'ROUTE_ACCEPTED', edges: change.after.edges });
    this.walkElapsed = p.walkProgressM = 0;
    p.transit = null;
    this.reroute = null;
    this.resume();
    return true;
  }

  preorder(id) {
    if (this.party.status !== 'walking') return null;
    const combo = STORE_MAP[this.party.targetStoreId].preorderCombos.find(c => c.id === id);
    if (id && !combo) return null;
    return this.tx.setMockPreorder(this.party.id, combo);
  }

  checkIn() {
    const p = this.party;
    if (p.status === 'seated') return this.tx.completeCheckIn(p.id, p.checkedInAtSec);
    if (p.status !== 'walking' || this.warning || !this.remaining) return { ok: false };
    // “模拟到店”快进剩余路程，并至少等到桌位就绪，不能把点击时间算作即时入座。
    const arrival = Math.max(Math.ceil(this.opts.nowSec + this.elapsed + this.eta), p.offerAccepted.readyAtSec);
    if (arrival > this.opts.nowSec + LOCK_HOLD_SEC || arrival > p.offerAccepted.lockDeadlineSec) {
      this.release('expired');
      return { ok: false, reason: 'EXPIRED' };
    }
    const result = this.tx.completeCheckIn(p.id, arrival);
    if (result.ok) {
      this.walkElapsed = this.route.totalSec;
      p.walkProgressM = this.route.lengthM;
      if (this.ticket) this.ticket.status = 'redeemed';
      if (this.coupon) this.coupon.redeemed = true;
    }
    return result;
  }
}
