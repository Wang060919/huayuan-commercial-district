import { STORES, STORE_MAP } from '../../漫游源码/src/ops/scenarios.js';
import { clock, comparisonWait, duration, savedTime } from './domain.mjs';
import { btn, icon, iconBtn, pill } from './icons.mjs';
import { onTrip, POLICY_NOTICE, PRESETS, slotsLeft } from './policies.mjs';

// 自定义文案只作为文本输出。表单字段从不经过 HTML 拼接回填。
const escapeText = value => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const tones = { 可领取:'blue', 已领券锁桌:'green', 已核销:'green', 已过期:'off', 当前条件不符:'amber' };
const claimButton = (m, status) => btn('claimPolicy', status === '已过期' ? '政策已过期' : '一键领券并保原号锁桌',
  'primary', m.id, status === '已过期' ? 'disabled' : '');
const benefit = m => `<b class="benefit">${escapeText(m.benefit)}</b>`;
const countdown = (inbox,m) => `<time aria-live="off" data-deadline="${m.id}">${duration(inbox.remaining(m))}</time>`;
// 优惠可保留，随起点变化的路线描述不能沿用推送时的承诺。
function policyTitle(m,route) {
  if (m.title === PRESETS.S03.title && route?.openAirSec !== 0)
    return '细雨暖食错峰券' + (route ? ` · 露天 ${route.openAirSec} 秒` : '');
  if (m.title === PRESETS.S04.title && (!route || route.hasCrosswalk)) return '西侧错峰礼';
  return escapeText(m.title);
}

export function bell(inbox) {
  const n = inbox.unread;
  return btn('inbox',icon('bell',19)+(n ? `<span class="unread">${n > 99 ? '99+' : n}</span>` : ''),
    'ib inboxBell','',`aria-label="排队福利消息，${n} 条未读" title="排队优惠推送箱"`);
}

export function couponCard(m,route) {
  if (!m) return '';
  return `<div class="couponCard">${icon('ticket',19)}<div>
    <strong>${m.redeemed ? '已核销' : '已领券锁桌'} · ${policyTitle(m,route)}</strong>
    ${benefit(m)}<small>${POLICY_NOTICE}</small></div></div>`;
}

export function policyPreview(state, id) {
  const m = state.routePolicy;
  if (!m || id !== m.storeId) return '';
  const status = state.inbox.status(m,state.journey);
  return `<div class="routePolicy" data-policy="${m.id}">${icon('gift',15)} ${benefit(m)}
    ${status === '已过期' || m.tokenId ? status : countdown(state.inbox,m)}
    <small>${POLICY_NOTICE}</small></div>`;
}
export function routeClaim(state, id) {
  const m = state.routePolicy;
  if (!m || id !== m.storeId || m.tokenId) return '';
  const status = state.inbox.status(m,state.journey);
  return status === '已过期' ? '' : claimButton(m,status);
}

function policyCard(state, m, banner) {
  const { journey:j, inbox } = state;
  const status = inbox.status(m,j), held = Boolean(m.tokenId), busy = onTrip(j);
  const offer = !busy && j.quotes.byStore[m.storeId];
  const savings = offer?.isDiverted ? '预计' + savedTime(comparisonWait(state),offer.waitFromFirstSec)
    : busy ? '本次行程不变' : '暂无可用报价';
  const received = banner && inbox.now()-m.sentAt < 60 ? clock(m.sentSec)+' · 刚刚推送' : clock(m.sentSec) + ' 推送';
  const end = status === '已过期' || held;
  const closed = banner ? pill(status,tones[status]) : held ? '已使用 1 桌名额' : '领取已结束';
  const route = btn('policyRoute','看路线','textBtn',m.id);
  return `<article class="policyCard ${tones[status]}" data-policy="${m.id}">
    <div class="policySource">${icon('gift',16)} 商圈错峰政策 · <span ${banner ? 'id="receivedAt"' : ''}>${received}</span>
      ${banner ? iconBtn('dismissPush','close','收进排队优惠推送箱') : pill(status,tones[status])}</div>
    ${banner && m.context ? `<small class="pushContext">${m.context}</small>` : ''}
    <h3>${policyTitle(m,j.coupon === m ? j.route : offer?.route)}</h3>${benefit(m)}
    <div class="policyShop">${STORE_MAP[m.storeId].shortName} · ${savings}</div>
    <div class="policyMeta">${end ? closed : `${icon('clock',14)} ${countdown(inbox,m)}<span>剩 ${slotsLeft(m)} 桌名额</span>`}
      <small>${POLICY_NOTICE}</small></div>
    ${busy && !held ? '<small class="pushContext">已收进消息箱，保留原行程</small>' : ''}
    ${!busy && !held ? `<div class="policyActions">${claimButton(m,status)}${route}</div>` :
      j.coupon === m || !busy ? `<div class="policyActions">${route}</div>` : ''}
  </article>`;
}

export function notification(state) {
  return state.banner ? policyCard(state,state.banner,true) : '';
}
export function policyHistory(state) {
  const { inbox } = state;
  return `<div class="policyHistory"><p class="fine">${POLICY_NOTICE}。仅在当前页面接收，领券时按最新路况和桌位核验。</p>
    ${inbox.messages.map(m => policyCard(state,m,false)).join('') ||
      `<div class="empty">${icon('bell',24)}<b>暂时没有排队优惠</b><span>进入热店排队，符合条件时将收到通知。</span></div>`}
    ${btn('demoPush',icon('gift')+'模拟推送一条优惠政策','outline')}
  </div>`;
}

export function blockedPolicy({ issue, inbox, journey }) {
  const { reasonCode, reasonLabel, reasonDetail, alternative } = issue;
  const m = inbox.get(issue.id);
  const expired = reasonCode === 'EXPIRED';
  return [expired ? '政策已过期' : '引擎安全拦截', `<p>${STORE_MAP[m.storeId].shortName} · ${benefit(m)}</p>
    <div class="notice amber">${icon('shield')}<div><b>${reasonLabel}</b><br>${reasonDetail}</div></div>
    <code>${reasonCode}</code>
    <p class="fine">${POLICY_NOTICE}。未领券、未占桌。${journey.ticket ? '原排号保留。' : ''}</p>
    ${alternative ? `${btn('alternative',icon('route')+'切换至最优推荐 · '+STORE_MAP[alternative].shortName,'primary',alternative)}
      <p class="fine">新推荐按当前条件选取，原店优惠不转用。</p>` :
      !onTrip(journey) ? btn('needs','调整需求，重新推荐','outline') : ''}
    ${btn('inbox','返回推送箱','textBtn fullBtn')}`];
}

export function dispatchPanel() {
  const options = (list, unit, chosen) => list.map(v => `<option value="${v}" ${v === chosen ? 'selected' : ''}>${v} ${unit}</option>`).join('');
  return `<div class="dispatchHead">
    <h2>${icon('gift',18)} 优惠政策实时推送台</h2>
    <span id="audience"></span><span class="micro">${POLICY_NOTICE}</span>
    </div>
    <div class="quickPolicies"><span class="micro">一键下发</span>
      ${btn('demoPush',icon('spark',14)+'当前推荐','chip')}
      ${Object.values(PRESETS).map(p => btn('presetPush',icon(p.icon,14)+p.label,'chip',p.storeId,
        `title="${STORE_MAP[p.storeId].shortName} · ${p.benefit} · ${POLICY_NOTICE}"`)).join('')}
    </div>
    <div class="policyFields">
      <label>目标门店<select id="policyStore">${STORES.slice(1).map(s =>
        `<option value="${s.id}">${s.id} ${s.shortName}</option>`).join('')}</select></label>
      <label>优惠内容<textarea id="policyBenefit" rows="1" maxlength="32" autocomplete="off" placeholder="输入优惠，留空用门店礼遇"></textarea></label>
      <label>有效期<select id="policyDuration">${options([10,15,20],'分钟',15)}</select></label>
      <label>投放名额<select id="policyQuota">${options([1,2,3,4,5,6,7,8,9,10],'桌',3)}</select></label>
      ${btn('sendPolicy',icon('bell',16)+'向正在排队用户实时推送','primary')}
    </div>
    <div id="conversion" aria-live="polite"></div>`;
}

export function conversion({inbox, journey:j}) {
  const m = inbox.tracked;
  if (!m) return '';
  const status = inbox.status(m,j);
  const stopped = status === '已过期' ? '已过期' : m.blocked ? '引擎安全拦截 · ' + m.blocked.reasonLabel
    : m.returned ? '已释放桌位 · 已退回原号' : '';
  const step = (label,done) => `<b class="${done ? 'ok' : 'pending'}">${done ? icon('check',14) : ''}${label}</b>`;
  return `<div class="conversionRow">
    <span>${clock(m.sentSec)} ${m.automatic ? '自动' : '手动'} · ${m.storeId} ${STORE_MAP[m.storeId].shortName} · 投放时 ${m.audience} 组 · 剩 ${slotsLeft(m)}/${m.quota} 桌名额</span>
    ${step(m.silent ? '已静默收入消息箱' : '已触达排队手机',true)}${icon('forward',13)}
    ${stopped ? pill(stopped,'amber') : step('顾客已领券锁桌',m.tokenId)+icon('forward',13)+step('已核销入座',m.redeemed)}
  </div>`;
}
