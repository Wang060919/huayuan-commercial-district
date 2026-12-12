import { DEFAULT_EVENTS, STORE_MAP, getStoreSchedule } from '../../漫游源码/src/ops/scenarios.js';
import { icon, logo, pill, btn, iconBtn, pressed } from './icons.mjs';
import {
  clock, duration, minutes, CUISINES, ENTRIES, SORT_MODES, PERKS, DISCLAIMER, HYPOTHESIS,
  rankedList, environment, waitWindow, comparisonWait, savedTime,
} from './domain.mjs';
import { scans, sceneButtons, statuses, timeLine, matrix, scorePanel, explanation, proofPanel } from './panels.mjs';
import { qrSvg } from './qr.mjs';
import { POLICY_NOTICE } from './policies.mjs';
import { bell, blockedPolicy, couponCard, policyHistory, policyPreview, routeClaim } from './policy-ui.mjs';

const tagIcon = cuisine => ({ 正餐: 'food', 简餐: 'soup', 轻食: 'coffee', 夜宵: 'moon' })[cuisine];
const glyph = s => `<i class="foodIcon ${s.tone || 'blue'}">${icon(tagIcon(s.cuisine), 20)}</i>`;
const options = (action, items, current, cls = '') =>
  `<div class="choices ${cls}">${items.map(([val, label]) => btn(action, label, 'chip', val, pressed(val === current))).join('')}</div>`;
const foodChoices = (opts, all) => options('cuisine', CUISINES.map(c => [c,c || all]), opts.cuisine, 'foodChoices');
const heading = (title, step, back = 'back') =>
  `<div class="sheetHead">${back ? iconBtn(back,'back','返回') : ''}<h2>${title}</h2>${step ? pill(step, 'blue') : ''}</div>`;
const note = (content, tone='blue', symbol='info') =>
  `<div class="notice ${tone}">${icon(symbol,16)}<span>${content}</span></div>`;
const perk = id => `<span class="perk">${icon('gift', 13)}${PERKS[id]} · 模拟</span>`;
const primary = (act, label, glyph, value='', attrs='') =>
  btn(act, `${glyph ? icon(glyph,18) : ''}${label}`, 'primary', value, attrs);
const backToQueue = j => j.ticket ? '取消锁桌并退回原排队' : '取消锁桌并释放桌位';
// Keep this action separate from selecting a route or accepting a table.
const lookInside = (id,mode='small') => id === 'S03' ? btn('visitRoom',
  mode==='feature'
    ? `<span class="visitIntro"><b>正弘 B1 暖食</b><span>月窗双人座 · 四人卡座</span></span>
       <span class="enterRoom">${icon('cube',17)} 3D 看店 ${icon('chevron',13)}</span>`
    : icon('cube',16)+'3D 看店'+(mode==='strip'?'<span>看看店内环境 '+icon('chevron',14)+'</span>':''),
  'visitRoom '+mode,id,'aria-label="正弘 B1 暖食 · 3D 看店" aria-haspopup="dialog"') : '';
export function phoneNav({ opts, inbox }) {
  const { weather, netState } = environment(opts);
  return `<div class="statusBar"><b>${clock(opts.nowSec)}</b><svg width="65" height="13" viewBox="0 0 65 13" fill="currentColor" aria-hidden="true">
    <path d="M1 12V9h3v3zm4 0V7h3v5zm4 0V4h3v8zm4 0V1h3v11zM21 4q8-7 16 0l-2 2q-6-5-12 0zm3 3q5-4 10 0l-2 2q-3-2-6 0zm3 3q2-2 4 0l-2 2z"/>
    <rect x="42.5" y="1.5" width="19" height="10" rx="2" fill="none" stroke="currentColor" opacity=".6"/><rect x="44" y="3" width="15" height="7" rx="1"/><path d="M63 5h1.6v3H63z"/></svg></div>
    <div class="navInner"><div class="name">${logo}<strong>花园路随行</strong></div>
    ${btn('menu', `${icon(weather === 'drizzle' ? 'rain':'sun')} ${clock(opts.nowSec)} <span>${netState.jhClosed ? '封控演练' : weather === 'drizzle' ? '细雨' : '晴朗'}</span> ${icon('down',12)}`, 'weatherBtn', '', 'aria-label="切换演示情境与扫码入口"')}
    ${bell(inbox)}
    <div class="miniCapsule">${iconBtn('menu','more','更多演示选项')}${iconBtn('home','leave','回到小程序首页')}</div></div>`;
}

function shopList(state) {
  const { frame, routes, opts } = state;
  const list = rankedList(opts, frame, routes);
  return `<div class="shopHeader"><b>附近门店 <span>${list.length}</span></b>
    <span class="micro">${icon('pulse',13)} 轻量商户端模拟</span></div>
    <div class="shopList">${list.map(s => {
      const route = routes[s.id];
      return btn('store', `${glyph(s)}<span class="shopMain"><b>${s.shortName}</b>
        <small>${s.cuisine} · ${Math.round(route.lengthM)} 米 · ${route.totalSec ? '步行 ' + minutes(route.totalSec) + ' 分' : '就在这里'}</small>
        ${s.open ? perk(s.id) : ''}</span>
        <span class="shopMeta">${pill(s.open ? '等位 ' + s.status : s.status, s.tone)}
        <small>${s.open ? '余 ' + s.tables + ' 桌 · ' + s.comfort : '暂停接待'}</small></span>${icon('chevron',15)}`,
      'shop', s.id);
    }).join('')}</div>
    <p class="fine">排队为在等组数，余桌为未来 10 分钟的仿真预测。等位按基础候位加排队组数均摊翻台时间估算，实际可锁桌位以当前模拟报价为准。</p>`;
}

function home(state) {
  const { opts, frame } = state;
  const entry = ENTRIES[opts.entry], hot = frame.stores[entry.store];
  const hotName = entry.store === 'S11' ? '国贸' : '正弘';
  const free = Object.values(frame.stores).filter(s => s.free && !s.isHotHub).length;
  const relay = opts.nowSec >= DEFAULT_EVENTS.mallClosing.timeSec;
  const eligible = hot.open;
  return `<div class="homeHead">
    <div class="location">${icon('pin',15)} ${entry.short}
      ${btn('menu', icon('scan',14) + ' 扫码换位置', 'textBtn')}</div>
    <div class="homeTitle">${relay ? '双 Mall 收口，夜宵接力' :
      `${hotName}热店等 <strong>${hot.wait} 分</strong><span> · </span><em>${free} 家</em>有余桌`}</div>
    ${relay ? `<p class="micro">正弘 ${clock(getStoreSchedule(STORE_MAP.S01).lastCallSec)}、国贸 ${clock(getStoreSchedule(STORE_MAP.S11).lastCallSec)} 停取号 · ${free} 家周边店有余桌</p>` : ''}
    </div>
    ${foodChoices(opts,'全部')}
    ${options('sort', SORT_MODES.map((n,i) => [i,icon(['bolt','walk','umbrella'][i],14)+n]), opts.sort, 'sorts')}
    <div class="ctas">${primary('needs','AI 帮我选最快好店','spark')}
      ${btn('stroll', icon('ticket',17) + (eligible ? '铁心排热店 · 边逛边等' : '商场热店已停号'), 'outline', '', eligible ? '' : 'disabled')}</div>
    ${!opts.cuisine || opts.cuisine===STORE_MAP.S03.cuisine ? lookInside('S03','feature') : ''}
    ${shopList(state)}`;
}

function needs(state) {
  const { opts } = state;
  return `${heading('这顿饭，怎么安排？','用餐偏好')}
    <div class="fields">
      <div><h3>当前位置</h3>${options('entry', Object.entries(ENTRIES).map(([key,e]) => [key,e.short]), opts.entry,'locations')}</div>
      <div><h3>同行人数</h3>${options('size',[2,4,6].map(n=>[n,n+' 人']),opts.size,'sizes')}</div>
      <div><h3>想吃什么 <small>同类菜系优先推荐</small></h3>${foodChoices(opts,'不限')}</div>
      <div><h3>雨中出行</h3>${options('rain', [[240,'带伞 · 240 秒内'],[75,'少淋雨 · 75 秒内'],[0,'未带伞 · 尽量 0 秒淋雨']],opts.rainLimit,'rainOptions')}</div>
      ${btn('access', icon('route',18) + '无障碍 / 推车 · 免爬楼梯与高架' + `<i class="toggle"></i>`,
        'switchRow', '', `role="switch" aria-checked="${opts.accessible}"`)}
      ${primary('recommend','查看 AI 推荐','spark')}
      <div class="micro">在 12 家模拟店中匹配桌型、营业时间和可达路线。当前按“${SORT_MODES[opts.sort]}”排序。</div>
    </div>`;
}

export function routeLabel(o) {
  if (!o.lengthM) return '同一地点 · 免步行';
  if (o.usedB1 || STORE_MAP[o.storeId].layer === 'B1')
    return o.openAirSec === 0 ? 'B1 地下直达 · 0 露天' : '途经 B1 · 有换层';
  return o.route.hasCrosswalk ? 'L0 地面过街' : 'L0 地面步行';
}

function offerCard(o, state) {
  const { opts, journey, selected } = state;
  const s = STORE_MAP[o.storeId], current = o.storeId === selected;
  const ref = comparisonWait(state);
  const rank = journey.quotes.offers.indexOf(o) + 1;
  const same = (opts.cuisine || STORE_MAP[journey.party.originStoreId].cuisine) === s.cuisine;
  return `<article class="offer ${current?'chosen':''}" data-offer="${s.id}">
    ${btn('choose', `<div class="offerRow"><span class="rank best">${rank <= 3 ? '#' + rank : '自选'}</span><b>${s.shortName}</b>
       <span class="micro">${s.cuisine}</span>${icon(current?'gps':'chevron')}</div>
       <div class="offerEta">预计 <b>${minutes(o.waitFromFirstSec)}</b> 分钟吃上 <em>${savedTime(ref, o.waitFromFirstSec)}</em></div>
       <div class="offerWalk">${icon('walk',15)}步行 ${Math.round(o.lengthM)} 米 · 露天 ${o.openAirSec} 秒 · 淋雨 ${o.outdoorSec} 秒</div>
       <div class="tags">${pill(routeLabel(o),'blue')} ${same ? pill('同类' + s.cuisine + '替补', 'green') : ''}</div>
       ${policyPreview(state,s.id) || perk(s.id)}`,'offerBody',s.id)}
    ${s.id==='S03' ? `<div class="visitLine">${lookInside(s.id,'strip')}</div>` : ''}
    ${current ? `<div class="offerActions">${routeClaim(state,s.id) || primary('lock','免费锁桌 · 立即出发','lock',s.id)}
      ${btn('analysis',icon('chart',15)+' 展开 AI 推荐算法解析','textBtn',s.id)}</div>` : ''}
    </article>`;
}

function recommendations(state) {
  const { opts, journey, selected } = state;
  const { top, offers, byStore } = journey.quotes;
  const chosen = byStore[selected];
  const list = chosen && !top.includes(chosen) ? [chosen, ...top] : top;
  return `${heading('AI 推荐好店', `${offers.length} 家可换`)}
    <div class="recommendSummary">${ENTRIES[opts.entry].short} · ${opts.size} 人 · ${opts.cuisine || '不限菜系'} · ${opts.rainLimit} 秒淋雨上限</div>
    <div class="offerList">${list.map(o => offerCard(o,state)).join('') ||
      note('没有符合条件的门店。请调整位置、同行人数、雨中出行偏好或演示时间。','amber')}</div>
    ${top.length && top.length < 3 ? `<p class="fine">符合全部条件的只有 ${top.length} 家，已全部列出。</p>` : ''}
    <p class="fine">模拟礼遇 · 零真实支付。预计入座按锁桌报价计算，与现场等位估算分开显示。</p>
    <details class="why"><summary>为什么没推其他门店？${icon('down')}</summary>${matrix(state,true)}</details>
    ${btn('needs','调整需求，重新推荐','outline')}`;
}

function stroll(state) {
  const { opts, frame, tour, reminder, queueElapsed, journey } = state;
  const store = frame.stores[ENTRIES[opts.entry].store];
  const win = waitWindow(store.wait,queueElapsed);
  return `${heading('留守原店 · 边逛边等','已取号')}
    ${options('waitShop',[['north','正弘城热店'],['guomao','国贸热门店']],opts.entry,'hotChoices')}
    <div class="waitingBox">
      <div><small>原店还需等位</small><b id="waitLeft">${duration(win.remaining)}</b></div>
      <div><small>可安心逛吃</small><b id="tourLeft">${duration(win.stroll)}</b></div>
    </div><p class="fine">${store.shortName} · ${journey.ticket?.id} · 预留 6 分钟回店</p>
    ${btn('remind', icon('bell') + '叫号前 6 分钟自动提醒回店<i class="toggle"></i>', 'switchRow','',`role="switch" aria-checked="${reminder}"`)}
    <div class="tourBox"><h3>${icon('route')} ${environment(opts).weather === 'drizzle' ? '雨天室内小环线' : '附近顺路打卡'}</h3>
      ${tour.points.map((p,i) => `<div><i>${i+1}</i>${p.name}<span>${p.travel ? '步行 ' + minutes(p.travel) + ' 分' : '同一地点'}</span></div>`).join('')}
      <p class="micro">步行往返约 ${minutes(tour.route.totalSec)} 分钟 · 回到${store.shortName}</p>
    </div>
    ${primary('switchAI','等不及了？改由 AI 帮换更快好店','spark')}
    ${btn('fastWait',icon('clock',15)+' 模拟推进到叫号前 6 分钟','textBtn fullBtn')}
    <p class="fine">仅在本页面内模拟提醒，不会向手机发送通知。</p>`;
}

function walking(state) {
  const j = state.journey, p = j.party, store = STORE_MAP[p.targetStoreId];
  const combos = store.preorderCombos;
  return `<div class="walkHeader"><div><span>已锁桌 · ${store.shortName}</span>
    <b id="leftMeters">剩余 ${Math.ceil(j.distance)} 米</b></div>
    <div class="countdown"><span>锁桌倒计时</span><b id="timeLeft">${duration(j.remaining)}</b></div></div>
    <div class="walkTrack"><i id="progress" style="width:${j.route.lengthM ? 100 * p.walkProgressM / j.route.lengthM : 100}%"></i></div>
    <div class="walkCtrls"><span id="eta">${j.eta ? '约 ' + duration(j.eta) + ' 到店' : '已在店旁，等桌就绪'}</span>
      ${[1,4].map(rate => btn('speed',rate+'×','rate',rate,pressed(j.rate === rate))).join('')}
      ${btn('pause',icon(j.paused?'play':'pause',13)+(j.paused?'继续':'暂停'),'rate')}</div>
    ${couponCard(j.coupon,j.route)}
    ${j.ticket ? note('原店排号已冻结保留 · 到店前随时可无损退回','green','shield') : ''}
    ${note(j.paused?'已暂停步行 · 锁桌时间继续计算':!j.distance?'已抵达门店 · 等待桌位就绪':'在途履约正常 · 持续朝门店移动',j.paused?'amber':'blue','pulse')}
    ${lookInside(store.id,'strip')}
    <div class="trials">${btn('stopDemo',icon('clock',15)+'模拟停留 5 分钟（测防爽约）','trial')}
      ${btn('reroute',icon('route',15)+'模拟途中遇关虎屯通道封控','trial')}</div>
    <div class="preorder"><h3>提前备料 <small>模拟预点单 · 零真实支付</small></h3>
      ${combos.map(c => btn('combo', `<span>${c.name}<small>预计备料 ${c.prepMin} 分钟</small></span><em>${p.preorder?.comboId === c.id ? '已预约 · 取消' : '预约备料'}</em>`,'combo', c.id, pressed(p.preorder?.comboId === c.id))).join('')}</div>
    ${primary('checkIn','模拟到店核销','scan')}
    ${btn('cancel',backToQueue(j),'textBtn fullBtn')}
    <p class="fine">${HYPOTHESIS}。行程从 ${clock(p.firstTicketSec)} 独立计时，模拟步行倍速同步影响锁桌倒计时。</p>`;
}

function wallet(state) {
  const j = state.journey, p = j.party, store = STORE_MAP[p.targetStoreId];
  return `<div class="pass">
    <div class="passTop">${logo} TwinFlow 智巡 ${pill(icon('check',14) + '已核销','green')}</div>
    <h2>${store.shortName}</h2>
    ${lookInside(store.id,'strip')}
    <p>${clock(p.firstTicketSec)} 取号 → ${clock(p.checkedInAtSec)} 入座 · ${p.size} 人</p>
    <div class="passMetrics"><div><b>${duration(p.elapsedSec)}</b><small>入座耗时</small></div>
      <div><b>${savedTime(j.waitAtLock ?? comparisonWait(state),p.elapsedSec)}</b><small>对比原店候位</small></div></div>
    <div class="perforation"></div>
    ${qrSvg(p.lockedTokenId)}<code>${p.lockedTokenId}</code>
    <span class="micro">仅供离线演示 · 无商业核销效力</span>
    ${couponCard(j.coupon,j.route) || `<div class="passGift">${icon('ticket',17)} ${PERKS[store.id]} · 模拟券已核销</div>`}
    ${p.preorder ? `<p>已模拟备料 · ${p.preorder.name}</p>` : ''}
    </div>${primary('reset','重新逛吃体验','reset')}`;
}

export function sheetContent(state) {
  if (state.snap === 0) {
    const j = state.journey;
    return btn('expand', `${icon(j.active?'nav':'pin',19)}<b>${j.active ?
      `${STORE_MAP[j.party.targetStoreId].shortName} · <span id="timeLeft">${duration(j.remaining)}</span>` :
      state.mode === 'wallet' ? '查看已核销凭证' : ENTRIES[state.opts.entry].short + ' · 查看逛吃方案'}</b>${icon('down')}`,'miniSheet');
  }
  return ({ home, needs, recommendations, stroll, walking, wallet })[state.mode](state);
}

export function shopPopup(state) {
  const { frame, routes, journey, popup } = state;
  if (!popup) return '';
  const s = frame.stores[popup], route = routes[s.id];
  const stock = journey.tx.getStockSummary()[s.id];
  return `<div class="storePopup">
    <div class="shopLine">${glyph(s)}<div><h3>${s.shortName}</h3><small>${s.zone} · ${s.cuisine}</small></div>${iconBtn('closePopup','close','关闭门店浮卡')}</div>
    <div class="popupValues">${pill(s.open?'等位 '+s.status:s.status,s.tone)} <b>余 ${s.tables} 桌</b> · 在等 ${s.queue} 组 · ${Math.round(route.lengthM)} 米</div>
    <div class="micro">现场等位 · 余桌为 10 分钟预测 · C 端令牌 ${s.open ? stock.available : 0} 张，需核验桌型</div>
    ${perk(s.id)}<small>30 秒前更新 · 轻量商户端模拟</small>
    <div class="popupActions">${lookInside(s.id)}
      ${primary('destination',s.isHotHub ? '设为目的地 · 原店候位' : '设为目的地 · 查看路线','nav',s.id,!s.open||journey.active?'disabled':'')}</div>
  </div>`;
}

function dialogContent(state) {
  const { modal, opts, journey:j } = state;
  if (modal === 'inbox') return ['排队优惠推送箱',policyHistory(state)];
  if (modal === 'policyBlocked') return blockedPolicy(state);
  if (modal === 'menu') return ['切换演示情境', `<div class="mobileMenu">
    <div class="scenes">${sceneButtons(opts)}</div>${timeLine(opts)}
    <div class="statusPills">${statuses(opts)}</div><div class="fine">${HYPOTHESIS}。</div>
    ${btn('demoPush',icon('gift')+' 模拟推送一条优惠政策','primary')}
    <div class="fine">${POLICY_NOTICE} · 当前排队 ${state.frame.waiting} 组，示范手机另计</div>
    <h3>模拟线下扫码入口</h3><div class="scanList">${scans(opts,true)}</div>
    ${btn('jhDemo',icon('route') + ' 体验 H 口到农科路东段绕行','outline')}
    ${btn('showProof',icon('chart') + ' 三策略对照与商业账本','outline')}
    ${btn('reset',icon('reset')+' 复位演示','textBtn fullBtn')}
    <div class="fine">${DISCLAIMER}。街坊轮廓与地下通道为示意，请勿用于实际出行。</div>
    </div>`];
  if (modal === 'analysis') return ['AI 推荐算法解析', `${scorePanel(j.quotes.byStore[state.selected],opts)}
    <h3>为什么没推其他门店？</h3>${matrix(state,true)}`];
  if (modal === 'proof') return ['策略与商业价值', proofPanel(state)];
  if (modal === 'why') {
    const id = state.inspect, q = j.quotes;
    const item = explanation(id,q.exclusions[id],q.offers.findIndex(o=>o.storeId === id)+1,q.byStore[id],opts);
    return [STORE_MAP[id].shortName, `<h3>${item.short}</h3><p>${item.detail}</p><code>${item.code}</code>
      <p class="fine">本次按 ${opts.size} 人、最多步行 ${j.party.maxWalkSec / 60} 分钟、淋雨不超过 ${opts.rainLimit} 秒判定。</p>
      ${j.active ? '' : primary('needs','调整我的需求','filter')}`];
  }
  if (modal === 'idle') return ['还在前往门店吗？', `${note('检测到您已静止超 5 分钟，是否继续前往？超时未确认将自动释放桌位回余桌池，零扣费。','amber','clock')}
    <p>剩余确认时间 <b id="grace">${duration(j.grace)}</b></p>${primary('resume','继续前往','nav')}
    ${btn('release','确认释放回余桌池','outline')}`, true];
  if (modal === 'reroute') {
    const { before, after, needsConsent, affected } = j.reroute;
    const cell = (title, r) => `<div><small>${title}</small><b>${duration(r.totalSec)}</b><span>${Math.ceil(r.lengthM)} 米 · 淋雨 ${r.outdoorSec} 秒</span></div>`;
    return ['关虎屯 J/H 通道封控', `<p class="fine">${HYPOTHESIS}。行程从 ${clock(j.party.firstTicketSec)} 独立计时，演练不会快进锁桌时钟。</p>
      ${note(!after.feasible?'当前位置暂时没有合适的绕行路线。':affected?'已避开封控路段，从当前位置重算。':'当前路段无需经过 J/H，可沿原方向继续。',affected?'amber':'blue','route')}
      <div class="routeCompare">${cell('原路线剩余',before)}${after.feasible?cell(affected?'绕行方案':'重算后剩余',after):'<p>'+after.reasonDetail+'</p>'}</div>
      ${needsConsent?note('新路线需走地面，超出原淋雨上限。确认即同意本次将上限放宽至 240 秒。','amber','umbrella'):''}
      ${after.feasible?primary('confirmRoute',affected?'确认改道':'确认改道 · 继续原路线','nav'):''}
      ${btn('cancel',j.ticket?'无损退回原排队':'取消锁桌并释放桌位','outline')}`, true];
  }
  if (modal === 'reminder') return ['该回店啦', `${note('距预计叫号还有 6 分钟，请结束逛吃，返回原店候位。','amber','bell')}${primary('close','知道了，准备回店','walk')}`];
  if (modal === 'released') return ['桌位已释放', `${note((j.reason === 'expired' ? '22 分钟锁桌时间已到。' : '未在时限内确认继续前往。') +
     '桌位已回到余桌池，零扣费。' + (j.ticket ? '已恢复原店排号。' : ''),'green','shield')}
     ${primary('close',j.ticket?'查看原排队':'重新选择','back')}`];
  if (modal === 'restart') return ['结束当前锁桌？', `<p>切换入口或重置演示会释放当前桌位，并重置本轮模拟行程。</p>
    ${primary('confirmRestart','释放桌位并继续','check')}${btn('close','保留当前行程','outline')}`];
  return null;
}

export function modalContent(state) {
  const dialog = dialogContent(state);
  if (!dialog) return '';
  const [title,content,required] = dialog;
  return `<section class="dialog" role="dialog" aria-modal="true" aria-label="${title}" tabindex="-1">
    <div class="dialogHead"><h2>${title}</h2>${required?'':iconBtn('close','close','关闭弹窗')}</div>
    <div class="dialogBody">${content}</div>
    ${required ? `<p class="fine dialogFoot">${DISCLAIMER}</p>` : ''}</section>`;
}
