import {
  SIM_START_SEC, ARRIVAL_END_SEC, DEFAULT_EVENTS, STRATEGIES, STORES, STORE_MAP, ANCHORS,
} from '../../漫游源码/src/ops/scenarios.js';
import { NETWORK_NODES, NETWORK_EDGES } from '../../漫游源码/src/ops/network.js';
import { icon, btn, pill, logo, pressed } from './icons.mjs';
import {
  clock, duration, pct, signed, minutes, SCENES, SCANS, ENTRIES, WHY, HYPOTHESIS, DISCLAIMER, PERKS,
  environment, breakdown, businessLedger, SIM_CONFIG,
} from './domain.mjs';

export function topBar(focus) {
  return `<div class="brand">${logo}<strong>TwinFlow 智巡</strong><span>· 花园路 C 端随行</span>
    ${pill(icon('shield', 14) + DISCLAIMER, 'green')}</div>
    <div class="tools"><div class="seg">${btn('view', icon('panels') + '双栏算法透视', '', 'split', pressed(!focus))}
    ${btn('view', icon('phone') + '专注手机视图', '', 'focus', pressed(focus))}</div>
    ${btn('reset', icon('reset') + '复位', 'reset')}</div>`;
}

export function scans(opts, full = false) {
  return SCANS.map(id => {
    const item = ENTRIES[id];
    return btn('scan', icon(item.icon, full ? 18 : 15) + (full ? item.name : item.short) + (full ? icon('chevron') : ''),
      'scan', id, `title="${item.name}" aria-label="${item.name}" ${pressed(opts.entry === id)}`);
  }).join('');
}

export function sceneButtons(opts) {
  return SCENES.map(s => btn('scene', `${icon(s.icon, 21)}<span><b>${clock(s.sec)}</b><small>${s.name} · ${s.tag}</small></span>`,
    'scene', s.sec, pressed(opts.nowSec === s.sec))).join('');
}

export function timeLine(opts) {
  return `<div class="timeline"><strong>${clock(opts.nowSec)}</strong><span>${clock(SIM_START_SEC)}</span>
    <input type="range" min="${SIM_START_SEC}" max="${ARRIVAL_END_SEC}" value="${opts.nowSec}" step="60" aria-label="仿真时间" aria-valuetext="${clock(opts.nowSec)}">
    <span>${clock(ARRIVAL_END_SEC)}</span></div>`;
}

export function statuses(opts) {
  const { weather, netState } = environment(opts);
  return `${weather === 'drizzle' ? pill(icon('rain', 14) + '细雨 · 步速 88%', 'blue') : pill(icon('sun', 14) + '晴朗 · 无降雨', 'amber')}
    ${netState.jhClosed ? pill('J/H 封控 · 假设', 'red') : pill('J/H 开放', 'green')}`;
}

const heading = (i, title, right = '') => `<div class="sectionHead"><h2><span class="idx">${i}</span>${title}</h2>${right}</div>`;

export function eventsPanel({ opts, frame }) {
  const pulse = DEFAULT_EVENTS.metroPulse;
  return `${heading('01', '情境与仿真时间轴', `<div class="statusPills">${statuses(opts)}</div>`)}
    <div class="scenes">${sceneButtons(opts)}</div>
    <div class="timelineRow">${timeLine(opts)}
      <span class="micro">已到达 <b>${frame.arrived}</b> 组 · 待分配 <b>${frame.waiting}</b> 组</span>
    </div>
    <div class="eventNote">${icon('info', 13)}<span>${HYPOTHESIS}。</span>
      ${btn('scene', `${icon('train', 13)} ${clock(pulse.timeSec)} 地铁脉冲 +${pulse.extraGroups} 组`, 'textBtn', pulse.timeSec)}
    </div>`;
}

export function explanation(sid, exclusion, rank, offer, opts) {
  if (exclusion) {
    let short = WHY[exclusion.reasonCode] || exclusion.reasonLabel;
    if (exclusion.reasonCode === 'PAST_PATIENCE' && STORE_MAP[sid].isHotHub) short = '热店等位过长';
    if (exclusion.reasonCode === 'RAIN_LIMIT_EXCEEDED') short = '淋雨超限';
    if (exclusion.reasonCode === 'WALK_TOO_FAR') short = '路程太远';
    if (exclusion.reasonCode === 'NO_AVAILABLE_TABLE' && opts.nowSec < STORE_MAP[sid].openStartSec)
      short = clock(STORE_MAP[sid].openStartSec) + ' 开始接待';
    return { short, code: exclusion.reasonCode, detail: exclusion.reasonDetail, excluded: true };
  }
  if (offer) return {
    short: rank <= 3 ? '可行' : '可行备选', code: `${minutes(offer.waitFromFirstSec)} 分钟入座 · ${offer.outdoorSec} 秒淋雨`,
    detail: `步行 ${Math.round(offer.lengthM)} 米，预计 ${minutes(offer.waitFromFirstSec)} 分钟入座。${rank > 3 ? '当前偏好排序在前三名之后。' : ''}`,
  };
  return { short: '原排号', code: '原店候位', detail: '原店继续候位，不计入换店推荐。' };
}

export function matrix({ journey, opts, selected }, compact = false) {
  const { offers, exclusions, byStore } = journey.quotes;
  const sorted = STORES.map(s => ({ ...s, rank: offers.findIndex(o => o.storeId === s.id) + 1 }))
    .sort((a, b) => (a.rank || 99) - (b.rank || 99));
  return sorted.map(s => {
    const x = explanation(s.id, exclusions[s.id], s.rank, byStore[s.id], opts);
    if (compact) return `<div class="whyRow"><b>${s.shortName}</b><span class="${x.excluded ? '' : 'ok'}">${x.short}</span>
      <small>${x.detail}</small>${x.excluded ? `<code>${x.code}</code>` : ''}</div>`;
    const top = s.rank && s.rank <= 3;
    return btn('judge', `<span class="judgeTitle"><span class="rank ${top ? 'best' : ''}">${top ? '#' + s.rank : s.id}</span>
      <b>${s.shortName}</b><em>${x.short}</em></span><small class="${x.excluded ? 'code' : ''}">${x.code}</small>`,
      `judge ${s.rank ? 'possible' : ''} ${s.id === selected ? 'highlight' : ''}`, s.id,
      `title="${s.id} · ${s.shortName} · ${x.detail}"`);
  }).join('');
}

export function scorePanel(offer, opts, repriced = false) {
  if (!offer) return `<div class="empty">${icon('info', 24)}<b>当前没有合适的桌位</b><span>查看判定原因，或调整人数、地点与淋雨上限。</span></div>`;
  const s = STORE_MAP[offer.storeId], p = breakdown(offer), w = p.weights;
  const dims = [
    ['clock', repriced ? '已用及等位' : '净等位', duration(offer.waitFromFirstSec - offer.walkSec), w.w, p.wait],
    ['walk', '步行耗时', duration(offer.walkSec), w.w, p.walk],
    ['rain', '淋雨惩罚', offer.outdoorSec + ' 秒', w.e, p.rain],
    ['food', '口味偏好', opts.cuisine ? opts.cuisine === s.cuisine ? '同类' : '跨类' : '不限', w.p, p.pref],
    ['gift', '商户公平', '全局计入', p.fairWeight, null],
  ];
  return `<div class="scoreBox">
    <div class="costHead"><div><strong>${s.shortName}</strong><small>${s.id} · ${s.cuisine} · ${Math.round(offer.lengthM)} m</small></div>
      <div class="cost"><strong>${p.individual.toFixed(3)}</strong><small>个体代价</small></div></div>
    <div class="costRows">${dims.map(([glyph, label, value, weight, cost]) =>
      `<div class="costRow">${icon(glyph)}<b>${label}</b><span>${value}</span><small>× ${weight.toFixed(2)}</small>
      <em>${cost === null ? '边际项' : cost.toFixed(3)}</em></div>`).join('')}</div>
    <p class="micro">${repriced ? '已用、剩余步行与净等位合计为入座耗时。' : '步行与净等位共用时间权重。'}偏好含换店成本，改荐权重 ${w.r.toFixed(2)}（本次为 0）。</p>
    <div class="incentive">${icon('ticket', 15)}<span>${PERKS[s.id]} · 模拟礼遇，计分外</span></div>
    <div class="micro">全局另计公平边际与稀缺成本 +${p.scarce.toFixed(3)}</div>
  </div>`;
}

export function insightsPanel(state) {
  const { journey, selected, opts } = state;
  const offer = journey.quotes.byStore[selected];
  const count = journey.quotes.offers.length;
  return `${heading('02', journey.reroute ? 'AI 推荐解析 · 改道待确认' : journey.repriced ? 'AI 推荐解析 · 改道后重算' : 'AI 推荐解析', `<span class="micro">${ENTRIES[opts.entry].short} · ${opts.size} 人 · ${opts.cuisine || '不限菜系'} · ${opts.rainLimit} 秒淋雨上限</span>`)}
    <div class="insightGrid"><div>${scorePanel(offer, opts, journey.repriced)}</div>
    <div class="matrixWrap"><div class="matrixHead"><b>${STORES.length} 店可行性判定</b>
      <span class="micro">${count} 家可行 · ${journey.active ? '已锁桌，点击查看判定' : '点击门店看路线或原因'}</span></div>
    <div class="matrix">${matrix(state)}</div></div></div>`;
}

export function strategyPanel({ suite, swap, counter }) {
  const base = suite.baseline.kpis, ai = suite.mcmf.kpis, d = suite.deltas;
  const rows = ['baseline', 'greedy', 'mcmf'].map(key => {
    const k = suite[key].kpis;
    return `<div class="strategy ${key}">
      <span>${key === 'mcmf' ? 'AI 全局 MCMF' : STRATEGIES[key].shortLabel}</span>
      <div class="track"><i style="width:${k.onTimeRate * 100}%"></i></div>
      <b>${pct(k.onTimeRate)}</b><small>${k.onTimeCount} 组</small></div>`;
  }).join('');
  const [a, b] = swap.parties;
  const allocation = counter?.result ?? swap.mcmf;
  const place = party => allocation.assignments[party.id]?.storeName || '无可行桌位';
  return `<div class="proofGrid">
    <div class="metrics">
      <div class="matrixHead"><b>25 分钟内入座率</b><span class="micro">全天结算 · ${suite.demandCount} 组</span></div>
      <div class="bars">${rows}</div>
      <div class="savings">
        <div><strong>+${d.mcmfExtraSeated} 组</strong><small>较贪心按时入座</small></div>
        <div><strong>−${pct((base.abandonedTotal - ai.abandonedTotal) / base.abandonedTotal)}</strong><small>较人工弃排组数</small></div>
        <div><strong>${(base.totalEmptyMin - ai.totalEmptyMin).toLocaleString('en-US')} 分</strong><small>较人工少空桌</small></div>
      </div>
      <div class="micro">种子 ${SIM_CONFIG.seed} · ${SIM_CONFIG.totalParties} 组 + ${DEFAULT_EVENTS.metroPulse.extraGroups} 组地铁脉冲</div>
    </div>
    <div class="swapBox">
      <div class="matrixHead"><b>${icon('swap')} ${clock(swap.nowSec)} 细雨 · 稀缺桌置换</b>
        ${counter ? pill(`${counter.beforeOnTime} 组 → ${counter.afterOnTime} 组`, 'red') : pill(`贪心 ${swap.greedy.onTimeCount} 组 → 全局 ${swap.mcmf.onTimeCount} 组`, 'green')}</div>
      <div class="allocation"><span>${icon('umbrella')} A 组 · 带伞</span>${icon('forward', 15)}<b>${place(a)}</b></div>
      <div class="allocation"><span>${icon('rain')} B 组 · 未带伞</span>${icon('forward', 15)}<b class="${counter ? 'danger' : ''}">${place(b)}</b></div>
      <p class="micro ${counter ? 'danger' : ''}">${counter
        ? `B 组失去唯一零淋雨桌，按时入座少 ${-counter.deltaOnTime} 组。`
        : `S05 沿街淋雨 ${swap.mcmf.assignments[a.id].outdoorSec} 秒，B 组只可达 S03 正弘 B1。`}</p>
      ${btn('counter', icon(counter ? 'reset' : 'bolt') + (counter ? '恢复全局匹配' : '反事实校验 · 强制把正弘 B1 给带伞 A 组'), 'outline counter')}
    </div></div>`;
}

export function businessPanel(suite) {
  const rows = businessLedger(suite);
  return `<div class="proofGrid business">
    <div><h3>轻量冷启动 · 无需改造昂贵 POS / ERP</h3>
      <div class="levels">${['商户一秒开关空桌，按桌型放量', '商圈共享脱敏客流热力，识别拥堵', '顾客自愿打卡，交叉校验更新时效'].map((label, i) =>
        `<div>${pill('L' + (i + 1), 'blue')} ${label}</div>`).join('')}</div>
      <h3>三方如何受益</h3><p>顾客扫码即用，节省等位时间并领礼遇。承接小店按核销到店 CPS 计费，物业减少弃排，让冷区与夜宵商户接力。</p>
      <span class="micro">拟议商业模式 · 本演示不接单、不收费</span></div>
    <div><h3>冷区与腰部门店 · 全天实际仿真入座组数</h3>
      <table><thead><tr><th>门店</th><th>人工</th><th>AI</th><th>净增</th><th>增幅</th></tr></thead>
      <tbody>${rows.map(r => `<tr><td>${r.id} ${r.name}</td><td>${r.before}</td><td>${r.after}</td><td class="ok">${signed(r.gain)}</td><td>${r.growth}</td></tr>`).join('')}</tbody></table>
    </div></div>`;
}

export function proofPanel(state) {
  const biz = state.proofTab === 'business';
  return `<div class="proofHead"><span class="idx">03</span><div role="group" aria-label="对照与商业价值">
    ${btn('proofTab', icon('chart') + '贪心 vs 全局 MCMF', 'proofTab', 'strategy', pressed(!biz))}
    ${btn('proofTab', icon('building') + '商业化与冷启动账本', 'proofTab', 'business', pressed(biz))}</div>
    <span class="micro graphStats">${ANCHORS.length} 锚点 · ${Object.keys(NETWORK_NODES).length} 节点 · ${NETWORK_EDGES.length} 有向边</span></div>
    ${biz ? businessPanel(state.suite) : strategyPanel(state)}`;
}
