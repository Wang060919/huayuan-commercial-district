import { getStoreSchedule, LOCK_HOLD_SEC, ON_TIME_LIMIT_SEC, STORE_MAP } from '../../漫游源码/src/ops/scenarios.js';
import { candidates, environment, PERKS, SCENES, waitWindow } from './domain.mjs';

export const POLICY_NOTICE = '模拟优惠政策 · 零真实支付';
export const PRESETS = {
  S05: { storeId:'S05', icon:'sun', label:'高峰正餐', title:'高峰错峰正餐', benefit:'85 折 + 满 ¥88 减 ¥12' },
  S03: { storeId:'S03', icon:'rain', label:'细雨暖食', title:'细雨 0 露天暖食错峰券', benefit:'立减 ¥10 + 赠热菌菇汤' },
  S04: { storeId:'S04', icon:'closed', label:'西侧免过街', title:'西侧免过街错峰礼', benefit:'免等先下锅 + 赠小菜' },
  S08: { storeId:'S08', icon:'moon', label:'夜宵接力', title:'夜间经济接力券', benefit:'夜宵立减 ¥15 + 烤串拼盘加量' },
};

export function scenePreset(opts) {
  const { weather, netState } = environment(opts);
  return opts.nowSec >= SCENES[3].sec ? PRESETS.S08 : netState.jhClosed ? PRESETS.S04
    : weather === 'drizzle' ? PRESETS.S03 : PRESETS.S05;
}

// 引擎也为普通浏览者建立报价客组。只有实际领过热店排号，才是排队手机。
export function inQueue({ journey:j }) {
  return j.party.status === 'waiting_origin' && j.ticket?.status === 'waiting' && j.ticket.storeId === j.party.originStoreId;
}
export const onTrip = j => j.active || j.party.status === 'seated';

// 锁桌、核销后只做只读匹配，不占第二桌，不用锁桌前的路线或假装自己的令牌仍可用。
function liveQuotes({ journey:j, opts }) {
  if (!onTrip(j)) {
    j.refresh();
    return j.quotes;
  }
  const transit = j.active ? j.position.transit : null;
  const party = { ...j.party, transit,
    currentNodeId: transit ? j.party.currentNodeId : STORE_MAP[j.party.targetStoreId].nodeId };
  // 与在途改道一致，新情境提供天气与封控，行程从取号起独立计时。
  const { weather, netState } = environment(opts);
  return candidates(j.tx, party, { ...opts, nowSec:j.party.checkedInAtSec ?? j.now,
    weatherOverride:weather, closure:netState.jhClosed });
}

function usable(o) {
  return o?.isDiverted && o.route.feasible && o.seatSec <= o.lockDeadlineSec &&
    o.seatSec <= o.arriveSec - o.walkSec + LOCK_HOLD_SEC;
}

export function bestPolicy(state) {
  const quotes = liveQuotes(state);
  const preset = scenePreset(state.opts);
  // 也核对投放时刻的营业窗，在途只读报价不能把已停号的门店重新推入消息箱。
  const eligible = o => usable(o) && state.frame.stores[o.storeId].open &&
    state.opts.nowSec + o.walkSec <= getStoreSchedule(STORE_MAP[o.storeId]).lastCallSec;
  const offer = quotes.byStore[preset.storeId];
  if (eligible(offer) && !(preset === PRESETS.S03 && offer.openAirSec) &&
      !(preset === PRESETS.S04 && offer.route.hasCrosswalk)) return preset;
  const best = quotes.offers.find(eligible);
  if (!best) return null;
  // 只有相应场景且路线确实匹配时才承诺“0 露天”或“免过街”。
  return { storeId:best.storeId, title:'就近错峰礼', benefit:PERKS[best.storeId] };
}

export const slotsLeft = m => m.quota - Number(Boolean(m.tokenId));

function restriction(j, id) {
  if (onTrip(j)) return { reasonCode:'TRIP_IN_PROGRESS', reasonLabel:'已有锁桌或核销凭证', reasonDetail:'本次行程保留，不会重复锁桌。' };
  const q = j.quotes;
  if (q.exclusions[id]) return q.exclusions[id];
  if (id === j.party.originStoreId)
    return { reasonCode:'ORIGIN_STORE', reasonLabel:'这是您正在排队的原店', reasonDetail:'错峰券仅供分流至其他门店使用。' };
  if (!j.ticket || j.ticket.status !== 'waiting')
    return { reasonCode:'NO_QUEUE_TICKET', reasonLabel:'当前没有有效原号', reasonDetail:'请在热店接待时段进入排队场景。' };
  if (!usable(q.byStore[id])) return { reasonCode:'NO_AVAILABLE_TABLE', reasonLabel:'暂无余桌', reasonDetail:'当前没有能在锁桌期限内入座的桌位。' };
  return null;
}

// 一部示范手机、一轮本地投放。名额只随真实令牌的绑定发生变化，不推算其他客组的领券数。
export class PolicyInbox {
  constructor(now = () => performance.now()/1000) {
    this.now = now;
    this.messages = [];
    this.tracked = null;
  }
  get unread() { return this.messages.filter(m => !m.read).length; }
  get(id) { return this.messages.find(m => m.id === id); }
  readAll() { for (const m of this.messages) m.read = true; }
  remaining(m) { return Math.max(0, Math.ceil(m.deadline - this.now())); }

  status(m, j) {
    if (m.redeemed) return '已核销';
    if (m.tokenId) return '已领券锁桌';
    if (!this.remaining(m)) return '已过期';
    return restriction(j,m.storeId) ? '当前条件不符' : '可领取';
  }

  automatic(state) {
    const { journey:j, opts, frame, queueElapsed = 0 } = state;
    if (!inQueue(state) && !onTrip(j)) return null;
    const wait = frame.stores[j.party.originStoreId].wait;
    if (!SCENES.some(s => s.sec === opts.nowSec) && !opts.closure &&
        !(wait != null && waitWindow(wait,queueElapsed).remaining > ON_TIME_LIMIT_SEC)) return null;
    const policy = bestPolicy(state);
    if (!policy) return null;
    const scene = scenePreset(opts).storeId;
    if (this.messages.some(m => m.scene === scene && m.storeId === policy.storeId)) return null;
    return this.#deliver(state,policy,true);
  }

  send(state, policy) { return this.#deliver(state,policy,false); }
  #deliver({ opts, frame, journey:j }, policy, automatic) {
    const { storeId, title = '排队专享错峰券', benefit, minutes = 15, quota = 3 } = policy;
    if (!STORE_MAP[storeId] || storeId === 'S01' || ![10,15,20].includes(minutes) ||
        !Number.isInteger(quota) || quota < 1 || quota > 10) throw Error('无效的政策参数');
    const now = this.now();
    const m = {
      id:String(this.messages.length + 1), storeId, title, benefit:benefit.trim().replace(/\s+/g,' ').slice(0,32) || PERKS[storeId],
      scene:scenePreset(opts).storeId, sentSec:opts.nowSec, sentAt:now, deadline:now + minutes * 60,
      audience:frame.waiting, automatic, silent:automatic && onTrip(j), quota, read:false,
      tokenId:null, redeemed:false, blocked:null, returned:false,
    };
    this.messages.unshift(m);
    if (!m.silent || !j.coupon) this.tracked = m;
    return m;
  }

  // 消息只存投放信息。点击时按此刻的人数、路网、天气、暂停标记和库存版本重新报价。
  inspect(id, j) {
    const m = this.get(id);
    if (!m) return { ok:false, reasonCode:'UNKNOWN_POLICY' };
    m.read = true;
    if (!onTrip(j)) j.refresh();
    const issue = restriction(j,m.storeId);
    if (!issue) return { ok:true, offer:j.quotes.byStore[m.storeId] };
    return { ok:false, ...issue, alternative:onTrip(j) ? null : j.quotes.offers.find(usable)?.storeId };
  }

  claim(id, j) {
    const m = this.get(id);
    if (!m) return { ok:false, reasonCode:'UNKNOWN_POLICY' };
    if (m.tokenId) return { ok:false, reasonCode:'ALREADY_CLAIMED' };
    this.tracked = m;
    const quote = this.inspect(id,j);
    if (!this.remaining(m)) return { ok:false, reasonCode:'EXPIRED', reasonLabel:'政策已过期', reasonDetail:'本次投放已结束，无法再领券。' };
    if (!quote.ok) {
      m.blocked = quote;
      return quote;
    }
    const result = j.commitLock(quote.offer,j.quotes.networkVersion);
    if (!result.ok) {
      m.blocked = { ok:false, reasonCode:result.conflictCode || result.reason, reasonLabel:'报价刚刚变化',
        reasonDetail:result.message || '请按最新报价重试。', alternative:j.quotes.offers.find(usable)?.storeId };
      return m.blocked;
    }
    m.tokenId = j.party.lockedTokenId;
    m.returned = false;
    m.blocked = null;
    j.coupon = m;
    return result;
  }
}
