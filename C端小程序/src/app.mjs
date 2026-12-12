import { STORE_MAP, DEFAULT_EVENTS } from '../../漫游源码/src/ops/scenarios.js';
import { NETWORK_NODES } from '../../漫游源码/src/ops/network.js';
import { buildShowcaseSwapSnapshot, runCounterfactualCase } from '../../漫游源码/src/ops/matching.js';
import {
  runSuite, defaults, checkpoint, routesFrom, environment, ENTRIES, SCENES, DISCLAIMER,
  duration, shortTour, waitWindow, clock, PERKS, comparisonWait,
} from './domain.mjs';
import { Journey } from './journey.mjs';
import { StreetMap } from './map.mjs';
import { icon } from './icons.mjs';
import { topBar, eventsPanel, insightsPanel, proofPanel, scans } from './panels.mjs';
import { phoneNav, sheetContent, shopPopup, modalContent } from './phone.mjs';
import { bestPolicy, inQueue, onTrip, PolicyInbox, PRESETS, scenePreset } from './policies.mjs';
import { conversion, dispatchPanel, notification } from './policy-ui.mjs';
import { createVisit } from './visit.mjs';

const el = id => document.getElementById(id);
const put = (id, html) => { el(id).innerHTML = html; };
const text = (id, value) => {
  const node = el(id);
  if (node && node.textContent !== value) node.textContent = value;
};
const map = new StreetMap(el('map'));
const s = {
  suite: runSuite(), swap: buildShowcaseSwapSnapshot('drizzle',false), focus: false,
  proofTab: 'strategy', opts: defaults(), inbox:new PolicyInbox(),
};
const visit = createVisit(() => !s.modal, updateVisitTime);
let toastTimer, previous = performance.now(), drag, pending, overviewSnap;
let lastPolicyTick = 0, lastTrackedStatus;
const queueEntry = storeId => storeId === 'S11' ? 'guomao' : 'north';

function showDispatch() {
  text('audience',`当前排队 ${s.frame.waiting} 组 · 示范手机另计`);
  if (!s.customized) {
    const p = scenePreset(s.opts);
    el('policyStore').value = p.storeId;
    el('policyBenefit').value = p.benefit;
  }
  lastTrackedStatus = s.inbox.tracked && s.inbox.status(s.inbox.tracked,s.journey);
  put('conversion',conversion(s));
}
function showPush() {
  put('push',notification(s));
  fitPush();
}
function fitPush() {
  const bottom = el('nav').offsetHeight + el('push').offsetHeight;
  el('phone').style.setProperty('--push-h',el('push').offsetHeight+'px');
  el('phone').style.setProperty('--push-end',s.banner ? bottom+'px' : '0px');
}
function dismissPush() {
  if (!s.banner) return;
  s.banner = null;
  showPush();
}
function autoPush() {
  const m = s.inbox.automatic(s);
  if (m && !m.silent) {
    el('toast').hidden = true;
    s.banner = m;
  }
}

// 明确手动下发时，只在热店仍取号的情况下切换示范起点。保留人数、雨限、无障碍等约束。
function ensureQueue() {
  if (inQueue(s) || onTrip(s.journey)) return '';
  const origin = ENTRIES[s.opts.entry].store;
  if (!s.frame.stores[origin].open) return '热店已停号 · 示范手机仅接收，不补发原号';
  s.opts.entry = queueEntry(origin);
  Object.assign(s,{ mode:'stroll', snap:1, fromStroll:true, queueElapsed:0, reminded:false });
  refresh();
  return '已进入' + ENTRIES[s.opts.entry].short + ' · 示范手机';
}

function manualPush(key, value) {
  const context = ensureQueue();
  const quota = +el('policyQuota').value, minutes = +el('policyDuration').value;
  const storeId = el('policyStore').value, benefit = el('policyBenefit').value.trim();
  const custom = benefit === PRESETS[storeId]?.benefit ? PRESETS[storeId] : {storeId,benefit};
  const policy = key === 'sendPolicy' ? custom : key === 'presetPush' ? PRESETS[value] : bestPolicy(s);
  s.banner = s.inbox.send(s,{...(policy || scenePreset(s.opts)),quota,minutes});
  s.banner.context = context || (!policy ? '当前无合规推荐 · 手动投放演练' : '');
  if (!['idle','reroute'].includes(s.modal)) s.modal = '';
  s.popup = '';
  el('toast').hidden = true;
  render({preserve:!context,resetMap:Boolean(context)});
}

function usePolicy(id, claim) {
  const m = s.inbox.get(id);
  if (!m) return;
  if (s.journey.coupon === m) {
    go(s.mode,1);
    return;
  }
  ensureQueue();
  const j = s.journey;
  const result = claim ? s.inbox.claim(id,j) : s.inbox.inspect(id,j);
  if (!result.ok) {
    s.issue = { ...result, id };
    s.modal = 'policyBlocked';
    render({preserve:true});
    return;
  }
  if (claim) startWalking(m.storeId);
  else choose(m.storeId,m);
}

function toast(message) {
  clearTimeout(toastTimer);
  text('toast',message);
  el('toast').hidden = false;
  // 连续切换扫码入口，隐藏与重显可能落在同一帧，ResizeObserver 此时不会通知。
  map.draw();
  toastTimer = setTimeout(() => { el('toast').hidden = true; map.draw(); },2700);
}

function refresh(keepTicket = false) {
  // 已领原号的顾客可在同一排队上下文中移动到地铁口，按新物理起点报价。
  const ticket = keepTicket && s.journey?.ticket?.storeId === ENTRIES[s.opts.entry].store && inQueue(s)
    ? s.journey.ticket : null;
  s.frame = checkpoint(s.suite,s.opts.nowSec);
  s.routes = routesFrom(s.opts);
  s.journey = new Journey(s.opts,ticket);
  s.selected = s.journey.quotes.top[0]?.storeId || '';
  s.routePolicy = null;
  s.popup = s.modal = '';
  if (s.mode === 'stroll') {
    const store = s.frame.stores[ENTRIES[s.opts.entry].store];
    if (store.open) s.tour = shortTour(s.opts,store,store.wait);
    else s.mode = 'home';
  }
}

function reset(opts = defaults(), mode = 'home') {
  if (s.journey?.active) s.journey.release('reset');
  Object.assign(s,{ opts, mode, snap: 1, proofTab: 'strategy', counter: null, reminder: true,
    queueElapsed: 0, reminded: false, fromStroll: false, modal: '', popup: '', banner:null });
  map.layer = 'L0';
  map.full = false;
  overviewSnap = undefined;
  pending = null;
  el('toast').hidden = true;
  refresh();
  autoPush();
  render();
}

function sizes() {
  const h = el('phone').clientHeight;
  const nav = el('nav').offsetHeight;
  const safe = parseFloat(getComputedStyle(el('compliance')).paddingBottom) || 0;
  const ratio = { walking:.64, stroll:.60, recommendations:.56 }[s.mode] ?? .535;
  // Keep the visit button above the footer on short phones and the 720p demo.
  const homeMin = s.mode === 'home' && el('sheetBody').querySelector('.visitRoom.feature') ? 325+safe : 0;
  const middle = Math.min(h - nav - Math.min(176,h*.25), Math.max(homeMin,Math.round(h*ratio+safe*.45)));
  return [84+safe, Math.max(110,middle), Math.max(160,h - nav - Math.min(104,h*.10))];
}
function setSheetHeight(h) {
  el('phone').style.setProperty('--sheet-h',h+'px');
}
function showSheet(keep = false) {
  const body = el('sheetBody');
  const scroll = keep ? body.scrollTop : 0;
  put('sheetBody',sheetContent(s));
  el('sheet').dataset.mode = s.mode;
  el('sheet').dataset.snap = s.snap;
  setSheetHeight(sizes()[s.snap]);
  body.scrollTop = scroll;
}
function modal(name) {
  if (name && ['idle','reroute','released','reminder'].includes(name)) visit.close();
  const prev = s.modal;
  if (name && !['idle','reroute'].includes(name)) dismissPush();
  s.modal = name;
  put('modal',name ? modalContent(s) : '');
  el('modal').hidden = !name;
  for (const id of ['sheet','nav','mapArea']) el(id).inert = Boolean(name);
  if (name) {
    if (!el('toast').hidden) { el('toast').hidden = true; map.draw(); }
    if (prev !== name) el('modal').querySelector('.dialog')?.focus({ preventScroll: true });
  }
}
function mapModel() {
  const active = s.journey.active || s.mode === 'wallet';
  const target = active ? s.journey.party.targetStoreId : s.mode === 'recommendations' ? s.selected : '';
  const route = active ? s.journey.route : s.mode === 'stroll' ? s.tour.route : s.journey.quotes.byStore[target]?.route;
  const pose = active ? s.journey.position.pose : NETWORK_NODES[ENTRIES[s.opts.entry].node];
  return { opts:active ? s.journey.opts : s.opts, frame:s.frame, route, target, pose, tour:s.mode === 'stroll' ? s.tour : null };
}
function showEvents(sliding) {
  if (!sliding) { put('events',eventsPanel(s)); return; }
  // 拖动期间保留原 input 节点及指针捕获，其他状态逐分钟刷新。
  const next = document.createElement('div');
  next.innerHTML = eventsPanel(s);
  for (const cls of ['.statusPills','.scenes','.timeline strong','.timelineRow > .micro'])
    el('events').querySelector(cls).innerHTML = next.querySelector(cls).innerHTML;
  const range = el('events').querySelector('input');
  range.value = s.opts.nowSec;
  range.setAttribute('aria-valuetext',clock(s.opts.nowSec));
}
function showShell() {
  document.body.classList.toggle('focus',s.focus);
  put('top',topBar(s.focus));
  put('scanBar',`<span title="模拟线下扫码入口">${icon('scan',16)} 扫码</span>${scans(s.opts)}`);
}
function render({ preserve = false, resetMap = true, sliding = false } = {}) {
  showShell();
  put('nav',phoneNav(s));
  showPush();
  showDispatch();
  showSheet(preserve);
  put('popup',shopPopup(s));
  map.set(mapModel(),resetMap);
  showEvents(sliding);
  put('insights',insightsPanel(s));
  put('proof',proofPanel(s));
  modal(s.modal);
}
function go(mode,snap=1) {
  el('toast').hidden = true;
  if (mode !== 'recommendations') s.routePolicy = null;
  Object.assign(s,{mode,snap,modal:'',popup:''});
  render();
}
function confirmRestart(action,value) {
  pending = { action,value };
  modal('restart');
}
function scene(nowSec, sliding = false) {
  const j = s.journey;
  dismissPush();
  if (onTrip(j)) {
    // 在途情境只改变投放环境。既有导航、令牌与行程时钟独立，J/H 事件仍需确认改道。
    s.opts.nowSec = nowSec;
    s.opts.closure = false;
    s.frame = checkpoint(s.suite,nowSec);
    if (j.active && nowSec === DEFAULT_EVENTS.jhClosure.timeSec && !j.reroute && !j.warning) return reroute();
    if (!sliding) autoPush();
    if (s.modal === 'menu' && !sliding) s.modal = '';
    if (sliding && s.modal === 'menu') {
      el('modal').querySelector('.timeline strong').textContent = clock(nowSec);
      showEvents(false);
      showDispatch();
      return;
    }
    render({sliding, preserve:true, resetMap:false});
    return;
  }
  const menuSlider = sliding && s.modal === 'menu';
  s.opts.nowSec = nowSec;
  s.opts.closure = false;
  s.queueElapsed = 0;
  s.reminded = false;
  if (s.mode === 'home' && nowSec === DEFAULT_EVENTS.mallClosing.timeSec) s.opts.cuisine = '夜宵';
  else if (s.mode === 'home' && s.opts.cuisine === '夜宵' && nowSec < DEFAULT_EVENTS.mallClosing.timeSec) s.opts.cuisine = '';
  refresh(inQueue(s) && !ENTRIES[s.opts.entry].queued);
  if (!sliding) autoPush();
  if (menuSlider) {
    s.modal = 'menu';
    const range = el('modal').querySelector('input');
    range.setAttribute('aria-valuetext',clock(nowSec));
    el('modal').querySelector('.timeline strong').textContent = clock(nowSec);
    showEvents(false);
    showDispatch();
    return;
  }
  render({ sliding });
}
function scan(entry) {
  const opts = { ...s.opts, entry };
  reset(opts);
  const e = ENTRIES[entry];
  if (!s.banner) toast(`扫码到达 · ${e.short}${s.journey.ticket?'，已保留原排号':'，已更新起点'}`);
}
function stroll(entry) {
  const e = ENTRIES[entry];
  if (!s.frame.stores[e.store].open) { toast('此店已停止新取号'); return; }
  const keep = s.journey.ticket?.storeId === e.store;
  if (!keep) { s.queueElapsed = 0; s.reminded = false; }
  s.opts.entry = entry;
  s.fromStroll = true;
  s.mode = 'stroll';
  refresh(keep);
  autoPush();
  go('stroll');
}
function choose(id,policy = null) {
  const offer = s.journey.quotes.byStore[id];
  if (!offer?.isDiverted || s.journey.active || s.mode === 'wallet') {
    s.inspect = id;
    s.popup = '';
    put('popup','');
    modal('why');
    return;
  }
  s.selected = id;
  s.routePolicy = policy || (s.routePolicy?.storeId === id ? s.routePolicy : null);
  map.layer = STORE_MAP[id].layer;
  go('recommendations');
  const card = el('sheetBody').querySelector('.chosen');
  if (card && card.offsetTop > el('sheetBody').clientHeight * .45)
    el('sheetBody').scrollTop = card.getBoundingClientRect().top - el('sheetBody').getBoundingClientRect().top - 8;
}
function startWalking(storeId) {
  s.selected = storeId;
  s.journey.waitAtLock = comparisonWait(s);
  map.layer = STORE_MAP[storeId].layer;
  previous = performance.now();
  go('walking');
}
function reroute() {
  const r = s.journey.triggerReroute(s.opts.nowSec);
  if (!r) return;
  s.opts.closure = true;
  s.modal = 'reroute';
  autoPush();
  render({preserve:true,resetMap:false});
}
function release(reason) {
  let j = s.journey;
  if (j.active && !j.release(reason)) { toast('暂时无法释放桌位，请确认当前行程'); return; }
  dismissPush();
  if (j.returnedCoupon) s.inbox.tracked = j.returnedCoupon;
  if (j.ticket) s.opts.entry = queueEntry(j.ticket.storeId);
  if (j.opts.nowSec !== s.opts.nowSec || j.opts.closure !== s.opts.closure) {
    // 先把令牌归还给原行程，再按当前演练时刻重建报价，避免带入另一时刻的桌位就绪时间。
    const released = j.reason;
    refresh(true);
    j = s.journey;
    j.reason = released;
  } else if (j.opts.entry !== s.opts.entry) {
    j.opts.entry = s.opts.entry;
    j.party.currentNodeId = ENTRIES[s.opts.entry].node;
    s.routes = routesFrom(s.opts);
    j.refresh();
  }
  const expired = ['expired','no-show'].includes(j.reason);
  s.selected = j.quotes.top[0]?.storeId || '';
  if (j.ticket && s.frame.stores[j.ticket.storeId].open) {
    const store = s.frame.stores[j.ticket.storeId];
    s.tour = shortTour(s.opts,store,store.wait);
    // 原号凭据在锁定期间冻结，退回时延续锁定前剩下的候位时间。
    go('stroll');
  } else {
    go('recommendations');
  }
  if (expired) modal('released');
  else toast(j.ticket ? '新桌已释放 · 原排号已恢复' : '桌位已回余桌池 · 零扣费');
}
function finish() {
  visit.close();
  dismissPush();
  if (s.journey.party.status === 'seated') {
    if (s.journey.coupon) s.inbox.tracked = s.journey.coupon;
    go('wallet',2);
  }
  else if (!s.journey.active) release();
}

function overview(full) {
  map.camera = null;
  map.full = full;
  if (full && el('mapArea').clientHeight < 276 && s.snap > 0) {
    overviewSnap = s.snap;
    s.snap = 0;
    showSheet();
  } else if (!full && overviewSnap != null && s.snap===0) {
    s.snap = overviewSnap;
    overviewSnap = undefined;
    showSheet();
  }
  map.draw();
}

function action(key, value = '') {
  const j = s.journey, o = s.opts;
  if (visit.active) return;
  if (key === 'visitRoom' && value === 'S03' && !s.modal) {
    visit.open();
    return;
  }
  if (['demoPush','presetPush','sendPolicy'].includes(key)) return manualPush(key,value);
  if (key === 'dismissPush') return dismissPush();
  if (key !== 'view') dismissPush();
  if (['idle','reroute'].includes(s.modal) &&
    !['resume','release','confirmRoute','cancel','view'].includes(key)) return;
  if (j.active && ['home','reset','scan','jhDemo'].includes(key)) return confirmRestart(key,value);
  switch (key) {
    case 'view': s.focus = value === 'focus'; showShell(); return;
    case 'reset':
      s.inbox = new PolicyInbox();
      s.customized = false;
      put('dispatch',dispatchPanel());
      reset(); return;
    case 'home': reset(); return;
    case 'inbox':
      s.inbox.readAll();
      put('nav',phoneNav(s));
      modal('inbox'); return;
    case 'claimPolicy': case 'policyRoute': usePolicy(value,key === 'claimPolicy'); return;
    case 'alternative':
      j.refresh();
      if (j.quotes.top.length) choose(j.quotes.top[0].storeId);
      else go('needs',2);
      return;
    case 'menu': modal('menu'); return;
    case 'close': modal(''); return;
    case 'confirmRestart': {
      const cmd = pending;
      if (j.active) j.release('reset');
      action(cmd.action,cmd.value);
      return;
    }
    case 'scan': scan(value); return;
    case 'scene': scene(+value); return;
    case 'jhDemo':
      reset({ ...defaults(), entry:'jh', rainLimit:75, cuisine:'夜宵', nowSec:SCENES[1].sec },'recommendations');
      map.layer = 'B1'; map.draw();
      toast('锁桌后点“模拟途中遇关虎屯通道封控”'); return;
    case 'layer':
      map.layer = value;
      if (s.mode === 'home' && value === 'B1') overview(true);
      else map.draw();
      return;
    case 'locate': overview(false); return;
    case 'overview': overview(!map.full); return;
    case 'zoom': map.zoom(+value > 0 ? 1.4 : 1/1.4); return;
    case 'store':
      if (s.mode === 'wallet' || j.active) return;
      s.popup = value;
      if (s.snap === 2 || el('mapArea').clientHeight < 235) {
        s.snap = sizes()[1] < 340 ? 0 : 1;
        showSheet();
      }
      put('popup',shopPopup(s)); return;
    case 'closePopup': s.popup = ''; put('popup',''); return;
    case 'destination':
      if (STORE_MAP[value].isHotHub) stroll(queueEntry(value));
      else choose(value);
      return;
    case 'expand': s.snap = 1; showSheet(); return;
    case 'back':
      if (s.mode === 'recommendations') go('needs',2);
      else if (s.mode === 'needs' && s.fromStroll && j.ticket) stroll(queueEntry(j.ticket.storeId));
      else { s.fromStroll = false; map.layer = 'L0'; go('home'); }
      return;
    case 'cuisine': case 'sort': case 'size': case 'entry': case 'rain': case 'access': {
      if (key === 'access') o.accessible = !o.accessible;
      else if (key === 'rain') o.rainLimit = +value;
      else o[key] = ['size','sort'].includes(key) ? +value : value;
      if (key === 'entry' && j.ticket?.storeId !== ENTRIES[value].store) {
        s.fromStroll = false; s.queueElapsed = 0; s.reminded = false;
      }
      refresh(true);
      if (['entry','rain','size','access'].includes(key)) autoPush();
      render({preserve:true, resetMap:key === 'entry'}); return;
    }
    case 'needs': case 'switchAI': go('needs',2); return;
    case 'recommend':
      refresh(true);
      map.layer = STORE_MAP[s.selected]?.layer || 'L0';
      go('recommendations'); return;
    case 'choose': case 'judge': choose(value); return;
    case 'analysis': modal('analysis'); return;
    case 'showProof': modal('proof'); return;
    case 'counter': case 'proofTab':
      if (key === 'counter') {
        s.swap = buildShowcaseSwapSnapshot('drizzle',false);
        s.counter = s.counter ? null : runCounterfactualCase(s.swap,'G_SHOW_A','S03');
      } else s.proofTab = value;
      put('proof',proofPanel(s));
      if (s.modal === 'proof') {
        const scroll = el('modal').querySelector('.dialogBody').scrollTop;
        modal('proof');
        el('modal').querySelector('.dialogBody').scrollTop = scroll;
      }
      return;
    case 'stroll': case 'waitShop': stroll(value || queueEntry(ENTRIES[o.entry].store)); return;
    case 'remind': s.reminder = !s.reminder; s.reminded = false; showSheet(true); return;
    case 'fastWait':
      s.queueElapsed = waitWindow(s.frame.stores[j.party.originStoreId].wait).stroll;
      s.reminded = false;
      updateWait(0); return;
    case 'lock': {
      const res = j.commitLock(j.quotes.byStore[value]);
      if (!res.ok) { toast(res.message || '报价已变化，请重新选择'); render(); return; }
      startWalking(value); return;
    }
    case 'pause': if (j.paused) j.resume(); else j.paused = true; showSheet(true); return;
    case 'speed': j.rate = +value; showSheet(true); return;
    case 'stopDemo': j.simulateStop(); if (j.warning) { showSheet(true); modal('idle'); } else finish(); return;
    case 'resume': j.resume(); modal(''); showSheet(true); return;
    case 'release': case 'cancel': release(key); return;
    case 'reroute': reroute(); return;
    case 'confirmRoute':
      if (!j.acceptReroute()) { release('expired'); return; }
      o.rainLimit = j.party.maxOutdoorSec;
      map.layer = STORE_MAP[j.party.targetStoreId].layer;
      s.modal = ''; render({preserve:true}); toast('已确认路线 · 原锁桌倒计时继续'); return;
    case 'combo':
      j.preorder(j.party.preorder?.comboId === value ? null : value);
      showSheet(true); toast(j.party.preorder ? '已模拟通知后厨备料 · 零支付' : '已取消模拟预点单'); return;
    case 'checkIn': j.checkIn(); finish(); return;
  }
}

document.addEventListener('click',e => {
  if (e.target.closest('#warmVisit')) return;
  const button = e.target.closest('button[data-act]');
  if (button) { action(button.dataset.act,button.dataset.val); return; }
  if (e.target === el('modal')) action('close');
  if (s.popup && !e.target.closest('#popup')) action('closePopup');
});
document.addEventListener('input',e => {
  if (e.target.id === 'policyStore' || e.target.id === 'policyBenefit') s.customized = true;
  if (e.target.id === 'policyBenefit') e.target.dataset.edited = 'true';
  if (e.target.id === 'policyStore' && !el('policyBenefit').dataset.edited)
    el('policyBenefit').value = PRESETS[e.target.value]?.benefit || PERKS[e.target.value];
  if (e.target.type === 'range') scene(+e.target.value,true);
});
document.addEventListener('change',e => {
  if (e.target.type === 'range') scene(+e.target.value);
});
document.addEventListener('keydown',e => {
  if (visit.active || e.defaultPrevented) return;
  if (e.key === 'Escape') action(s.banner?'dismissPush':s.modal?'close':'closePopup');
});
const grip = el('grip');
grip.addEventListener('pointerdown', e => {
  grip.setPointerCapture(e.pointerId);
  drag = { y:e.clientY, h:sizes()[s.snap] };
});
grip.addEventListener('pointermove',e => {
  if (!drag) return;
  const heights = sizes();
  drag.diff = drag.y-e.clientY;
  setSheetHeight(Math.max(heights[0],Math.min(heights[2],drag.h+drag.diff)));
});
function endDrag() {
  if (!drag) return;
  const { diff=0 } = drag;
  if (Math.abs(diff) > 24) s.snap = Math.max(0,Math.min(2,s.snap+Math.sign(diff)));
  else s.snap = (s.snap+1)%3;
  drag = null;
  s.popup = ''; put('popup','');
  showSheet();
}
grip.addEventListener('pointerup',endDrag);
grip.addEventListener('pointercancel',endDrag);
grip.addEventListener('click',e => { if (e.detail === 0) { s.snap=(s.snap+1)%3; showSheet(); } });
new ResizeObserver(() => setSheetHeight(sizes()[s.snap])).observe(el('phone'));
new ResizeObserver(fitPush).observe(el('push'));

function updateWait(dt) {
  s.queueElapsed += dt;
  const win = waitWindow(s.frame.stores[ENTRIES[s.opts.entry].store].wait,s.queueElapsed);
  text('waitLeft',duration(win.remaining));
  text('tourLeft',duration(win.stroll));
  if (s.reminder && !s.reminded && win.remind && !s.modal) { s.reminded = true; modal('reminder'); }
}

function updateVisitTime() {
  if (!visit.active) return;
  el('warmTime').hidden = !s.journey.active;
  if (s.journey.active) text('warmTime','锁桌剩余 '+duration(s.journey.remaining));
}

// 只改倒计时文本。到期时局部更新状态与按钮，保持消息箱滚动位置，不重绘地图或重置投放表单。
function updatePolicies() {
  if (!s.inbox.messages.length) return;
  if (s.banner && s.inbox.now() - s.banner.sentAt >= 60) text('receivedAt',clock(s.banner.sentSec)+' 推送');
  let expired = false;
  for (const node of document.querySelectorAll('[data-deadline]')) {
    const remaining = s.inbox.remaining(s.inbox.get(node.dataset.deadline));
    const time = duration(remaining);
    if (node.textContent !== time) node.textContent = time;
    if (!remaining) expired = true;
  }
  if (expired) {
    if (s.banner) showPush();
    if (s.routePolicy) showSheet(true);
    if (s.modal === 'inbox') {
      const body = el('modal').querySelector('.dialogBody');
      const scroll = body.scrollTop;
      modal('inbox');
      el('modal').querySelector('.dialogBody').scrollTop = scroll;
    }
  }
  if (s.inbox.status(s.inbox.tracked,s.journey) !== lastTrackedStatus) showDispatch();
}
function tick() {
  const now = performance.now(), dt = (now - previous)/1000;
  previous = now;
  if (now-lastPolicyTick >= 200) {
    lastPolicyTick = now;
    updatePolicies();
  }
  if (s.mode === 'stroll') updateWait(dt);
  const j = s.journey;
  if (j.active) {
    j.advance(dt);
    updateVisitTime();
    if (!j.active) finish();
    else {
      if (j.warning && s.modal !== 'idle') modal('idle');
      if (j.warning) text('grace',duration(j.grace));
      text('timeLeft',duration(j.remaining));
      text('leftMeters',`剩余 ${Math.ceil(j.distance)} 米`);
      text('eta',j.eta ? '约 '+duration(j.eta)+' 到店' : '已在店旁，等桌就绪');
      if (el('progress') && j.route.lengthM) el('progress').style.width = (100*j.party.walkProgressM/j.route.lengthM)+'%';
      map.moveDot(j.position.pose);
    }
  }
  requestAnimationFrame(tick);
}

text('compliance',DISCLAIMER);
put('dispatch',dispatchPanel());
reset();
visit.bindRoute();
requestAnimationFrame(tick);
