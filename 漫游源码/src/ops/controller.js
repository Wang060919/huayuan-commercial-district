import {
  ANCHORS, ANCHOR_MAP, ARRIVAL_END_SEC, LOAD_PRESETS, LOCK_HOLD_SEC,
  OBJECTIVE_PRESETS, SIM_START_SEC, STORES, STORE_MAP, STRATEGIES,
  WEATHER_LABELS, formatSimClock, isPrecipitating, simSecToEnvKey,
} from './scenarios.js';
import { EDGE_MAP, groundYAt, isEdgeOpen } from './network.js';
import { buildRoutePolyline3D, findBestRoute, outdoorExclusion } from './routing.js';
import { getEnvAtTime } from './simulation.js';
import {
  escapeHtml,
  exportOfflineHtmlReport, renderCopilotHtml, renderLedgerHtml,
} from './report.js';

const ENV_TIMES = [59400, 65400, 67800, 77400];
const SPEEDS = [[1, 1], [10, 60], [60, 300]];
const GUIDE_SPEEDS = [1, 4, 8];
const STRATEGY_IDS = Object.keys(STRATEGIES);
const TAB_IDS = ['stores', 'copilot', 'ledger'];
const ORIGINS = ['S01', 'S11', 'S02', 'A01', 'A02', 'A09', 'A13'];
const ANCHOR_TICKET_STORE = { A01: 'S01', A02: 'S01', A09: 'S09', A13: 'S11' };
const ENTITIES = { ...STORE_MAP, ...ANCHOR_MAP };

const must = (id) => {
  const el = document.getElementById(id);
  if (!el) throw new Error('Missing DOM element #' + id);
  return el;
};

const pct = (rate) => `${(rate * 100).toFixed(1)}%`;
const minute = (sec) => `${(sec / 60).toFixed(1)} 分`;
const normSearch = (text) => text.normalize('NFKC').toLowerCase().replace(/\s+/g, '');

function searchScore(query, name) {
  const match = name.indexOf(query);
  if (match >= 0) return match;
  let end = -1;
  for (const ch of query) {
    end = name.indexOf(ch, end + 1);
    if (end < 0) return Infinity;
  }
  return 100 + end;
}

function timelineBracket(series, sec) {
  const nextIndex = series.findIndex((point) => point.sec > sec);
  if (nextIndex < 0) return [series.at(-1), series.at(-1), 0];
  if (nextIndex === 0) return [series[0], series[0], 0];
  const before = series[nextIndex - 1];
  const after = series[nextIndex];
  return [before, after, (sec - before.sec) / (after.sec - before.sec)];
}

const interpolate = (a, b, mix) => a + (b - a) * mix;

/**
 * UI entry point. All hooks are synchronous; the engine client dispatch is asynchronous.
 * focusWorldPoint({ x, y, z, radius, name, kind })   kind: 'store' | 'anchor' | 'route'
 * setEnvTimeAndWeather(simSec, weatherKey)           weatherKey: 'clear' | 'wet' | 'drizzle' | 'snow'
 * setPointCloudMode(enabled), setForceCinema(flag), isPointCloudEffectivelyActive()
 * syncOverlay({ snapshot, strategyId, simSec, events, overrides, focusedId })
 * setSwapShowcase(showcaseOrNull, active, frameCamera), setHighlightedRoute(routeOrNull, label)
 * startGuide(route, options), rerouteGuide(route, options), stopGuide(), setActiveStore(storeIdOrNull)
 * Guide options include originStoreId, targetStoreId, startNodeId, targetLabel, speedMultiplier and onArrive.
 * setGuideSpeed(multiplier), setGuidePaused(flag) or toggleGuidePause()
 * getGuideState() -> { active, arrived, progress, walkedMeters, currentNodeId, currentEdgeId,
 *                      remainingMeters, edgeProgressM? }
 * progress is 0..1, all distances are meters, and tick(dt) takes real seconds.
 * Reroutes preserve walkedMeters or restart at route.transitPrefix after a stop.
 * main.js owns the legacy camera presets and model dialog. This controller owns
 * the environment preset buttons under #opsEnvPopover.
 */
export function createOpsController({ engineClient, hooks = {} }) {
  const lifetime = new AbortController();
  let ui;
  let initPromise;
  let queue = Promise.resolve();
  let snapshot = null;
  let simSec;
  let playing = false;
  let speedIndex = 0;
  let role = 'B';
  let cloudDesired = false;
  let lastCloudDesired;
  let lastCloudVisible, lastLegendKey;
  let eventChips;
  let timelineTicks;
  let focusedId = null;
  let drawer = null;
  let storeCells = null;
  let showcase = null;
  let counterfactual = null;
  let sensitivity = null;
  let ledgerResult = null;
  let ledgerFilter = 'all';
  let ledgerSearch = '';
  let searchTimer;
  let party = null;
  let quote = null;
  let rerouteOffers = null;
  let lockSec = 0;
  let journeyElapsed = 0;
  let journeyStartSec = 0;
  let guideBaseMeters = 0;
  let guideSpeedMultiplier = 1;
  let guidePaused = false;
  let guideArrived = false;
  let guideArrivalCallback = null;
  let outdoorLimit = 0;
  let needsAccessible = false;
  let journeyNote = '';

  const listen = (el, name, callback) => el.addEventListener(name, callback, { signal: lifetime.signal });
  const nodes = (root, selector) => [...root.querySelectorAll(selector)];
  const onClick = (el, callback) => listen(el, 'click', callback);
  const pressed = (el, active) => el.setAttribute('aria-pressed', String(active));
  const active = (el, flag) => el.classList.toggle('is-active', flag);
  const setText = (el, content) => {
    if (el.textContent !== content) el.textContent = content;
  };

  function enqueue(action) {
    const next = queue.then(() => {
      if (!lifetime.signal.aborted) return action();
    });
    queue = next.catch((error) => {
      if (!lifetime.signal.aborted) window.reportError(error);
    });
    return next;
  }

  async function dispatch(action, payload) {
    const result = await engineClient.dispatch(action, payload);
    lifetime.signal.throwIfAborted();
    return result;
  }

  function environment(sec = simSec) {
    const { events, overrides } = snapshot.config;
    return getEnvAtTime(sec, events, overrides);
  }

  function updateOverlay() {
    const { strategyId, events, overrides } = snapshot.config;
    hooks.syncOverlay?.({ snapshot, strategyId, simSec, events, overrides, focusedId });
  }

  function renderCloud() {
    const visible = cloudDesired && role === 'B' && Boolean(hooks.isPointCloudEffectivelyActive?.());
    const legendKey = role === 'B' ? (visible ? 'cloud' : 'cinema') : '';
    if (legendKey !== lastLegendKey) {
      ui.opsCloudLegend.hidden = !legendKey;
      if (legendKey) ui.opsCloudLegend.dataset.mode = legendKey;
      lastLegendKey = legendKey;
    }
    if (cloudDesired === lastCloudDesired && visible === lastCloudVisible) return;
    if (visible !== lastCloudVisible) {
      ui.opsRenderCinema.classList.toggle('is-on', !visible);
      ui.opsRenderCloud.classList.toggle('is-on', visible);
      lastCloudVisible = visible;
    }
    if (cloudDesired !== lastCloudDesired) {
      pressed(ui.opsRenderModeBtn, cloudDesired);
      lastCloudDesired = cloudDesired;
    }
  }

  function eventEnabled(id) {
    const { events, overrides } = snapshot.config;
    if (id === 'drizzle' && overrides.weatherOverride != null) return overrides.weatherOverride === 'drizzle';
    return events[id].enabled;
  }

  function renderClock() {
    const { weather } = environment();
    const clock = formatSimClock(simSec);
    const sliderValue = String(Math.floor(simSec / 60) * 60);
    if (ui.opsTimeSlider.value !== sliderValue) ui.opsTimeSlider.value = sliderValue;
    const progress = `${((simSec - SIM_START_SEC) / (ARRIVAL_END_SEC - SIM_START_SEC) * 100).toFixed(2)}%`;
    setText(ui.opsTimePill, clock);
    ui.opsTimePill.style.left = progress;
    ui.opsTimeSlider.style.background = `linear-gradient(to right, var(--ops-blue) 0% ${progress}, #e0e3e7 ${progress} 100%)`;
    for (const { button, sec } of timelineTicks) button.classList.toggle('is-passed', simSec >= sec);
    for (const { button, id, timeLabel } of eventChips) {
      const { timeSec } = snapshot.config.events[id];
      const enabled = eventEnabled(id);
      const triggered = enabled && simSec >= timeSec;
      button.classList.toggle('is-triggered', triggered);
      button.classList.toggle('is-armed', enabled && !triggered);
      button.classList.toggle('is-off', !enabled);
      setText(timeLabel, `${triggered ? '✓ ' : ''}${formatSimClock(timeSec)}`);
    }
    setText(ui.opsEnvLabel, WEATHER_LABELS[weather]);
    const timeKey = Math.round(simSecToEnvKey(simSec));
    for (const button of nodes(ui.opsEnvPopover, '[data-time]')) pressed(button, Number(button.dataset.time) === timeKey);
    for (const button of nodes(ui.opsEnvPopover, '[data-weather]')) pressed(button, button.dataset.weather === weather);
    hooks.setEnvTimeAndWeather?.(simSec, weather);
    renderKpis();
    if (drawer === 'stores') renderStores();
    updateOverlay();
  }

  function renderKpis() {
    const { strategyId } = snapshot.config;
    const rates = Object.fromEntries(STRATEGY_IDS.map((id) => {
      const [a, b, mix] = timelineBracket(snapshot.suite[id].timelineSeries, simSec);
      const arrived = interpolate(a.arrivedCount, b.arrivedCount, mix);
      return [id, arrived ? interpolate(a.onTimeCount, b.onTimeCount, mix) / arrived : 0];
    }));
    const delta = (rates.mcmf - rates.baseline) * 100;
    const checkins = Object.values(snapshot.liveStock).reduce((total, store) => total + store.divertedInConfirmed, 0);
    setText(ui.opsHeroValue, pct(rates[strategyId]));
    setText(ui.opsHeroSub, checkins ? `25 分钟内入座率 · 模拟分流核销 +${checkins} 组` : '25 分钟内入座率');
    setText(ui.opsHeroDelta, `较人工 ${delta >= 0 ? '+' : '−'}${Math.abs(delta).toFixed(1)} 个点`);
    for (const id of STRATEGY_IDS) {
      const suffix = id[0].toUpperCase() + id.slice(1);
      ui[`opsBar${suffix}`].style.width = pct(rates[id]);
      setText(ui[`opsPct${suffix}`], pct(rates[id]));
    }
    for (const button of nodes(ui.opsStratList, '[data-strategy]')) {
      const selected = button.dataset.strategy === strategyId;
      active(button, selected);
      button.setAttribute('role', 'radio');
      button.setAttribute('aria-checked', String(selected));
    }
  }

  function setClock(sec) {
    simSec = Math.max(SIM_START_SEC, Math.min(ARRIVAL_END_SEC, sec));
    renderClock();
  }

  function setPlaying(flag) {
    playing = flag;
    pressed(ui.opsSimPlayBtn, flag);
    ui.opsSimPlayBtn.setAttribute('aria-label', flag ? '暂停仿真' : '播放仿真');
    ui.opsSimPlayIcon.setAttribute('d', flag ? 'M2 2h3v8H2zM7 2h3v8H7z' : 'M2 1.2 10.5 6 2 10.8z');
  }

  function renderConfig() {
    for (const { button, id } of eventChips) {
      const enabled = eventEnabled(id);
      active(button, enabled);
      pressed(button, enabled);
    }
    renderClock();
  }

  async function setConfig(patch) {
    snapshot = await dispatch('SET_CONFIG', patch);
    sensitivity = null;
    closeShowcase();
    renderConfig();
    await refreshDrawer();
  }

  function selectEntity(id) {
    const entity = ENTITIES[id];
    if (!entity || !snapshot) return false;
    const { x, z, layer, name } = entity;
    const kind = STORE_MAP[id] ? 'store' : 'anchor';
    focusedId = id;
    hooks.focusWorldPoint?.({ x, y: groundYAt(x, z, layer), z, radius: 65, name, kind });
    updateOverlay();
    return true;
  }

  function renderSearch() {
    const q = normSearch(ui.opsSearchInput.value);
    const matches = q ? [...STORES, ...ANCHORS].map((entity) => ({
      entity,
      score: Math.min(...[entity.id, entity.name, entity.shortName].map((value) => searchScore(q, normSearch(value)))),
    })).filter(({ score }) => Number.isFinite(score)).sort((a, b) => a.score - b.score) : [];
    ui.opsSearchResults.innerHTML = matches.map(({ entity }) =>
      `<button type="button" class="ops-search-item" data-entity-id="${entity.id}">${escapeHtml(entity.shortName)}<span class="ops-search-meta">${entity.id} · ${STORE_MAP[entity.id] ? '门店' : '锚点'}</span></button>`,
    ).join('');
    ui.opsSearchResults.hidden = matches.length === 0;
  }

  function toggleEnv(open) {
    ui.opsEnvPopover.hidden = !open;
    ui.opsEnvBtn.setAttribute('aria-expanded', String(open));
  }

  function collapse(flag) {
    ui.opsPanel.classList.toggle('is-collapsed', flag);
    ui.opsCollapseBtn.setAttribute('aria-expanded', String(!flag));
  }

  function switchRole(next) {
    if (role === next) return;
    role = next;
    collapse(false);
    for (const id of ['B', 'C']) {
      active(ui[`opsRole${id}`], role === id);
      ui[`opsRole${id}`].setAttribute('aria-selected', String(role === id));
      ui[`opsPanel${id}`].hidden = role !== id;
    }
    hooks.setForceCinema?.(role === 'C');
    if (role === 'B') {
      stopJourneyGuide();
    } else if (party?.status === 'walking' && lockSec > 0 && !guideArrived) {
      startJourneyGuide(party.transit);
    }
    renderCloud();
  }

  function toggleClean(flag) {
    document.body.classList.toggle('ops-clean', flag);
    ui.opsRestoreCleanBtn.hidden = !flag;
  }

  function showcaseEnv() {
    const { weather, netState } = environment();
    return { weather, jhClosed: netState.jhClosed };
  }

  function counterfactualHtml({ forcedStoreId, beforeOnTime, afterOnTime, deltaOnTime, lostParties }) {
    const store = STORE_MAP[forcedStoreId]?.shortName ?? forcedStoreId;
    const delta = `${deltaOnTime > 0 ? '+' : deltaOnTime < 0 ? '−' : '±'}${Math.abs(deltaOnTime)} 组`;
    const lost = lostParties.map(({ label }) => {
      const [, name = label, detail = ''] = String(label).match(/^([^（(]+)[（(](.*)[）)]$/) ?? [];
      return `<div class="ops-swap-cf-lost"><strong>${escapeHtml(name.trim())}</strong>${detail
        ? `<span>${escapeHtml(detail.split('·').map((s) => s.trim()).join(' · '))}</span>` : ''}</div>`;
    }).join('');
    return `<div class="ops-swap-cf-head">强制把${escapeHtml(store)}给 A 组</div>
      <div class="ops-kv-row tnum"><span>按时入座 ${escapeHtml(beforeOnTime)} → ${escapeHtml(afterOnTime)} 组</span>
        <span class="ops-badge ${deltaOnTime < 0 ? 'is-hot' : 'is-ok'}">${escapeHtml(delta)}</span></div>
      ${lost ? `<div class="ops-swap-cf-sub">失去按时入座：</div>${lost}` : ''}`;
  }

  function renderShowcase(frameCamera = false) {
    ui.opsSwapBox.hidden = false;
    setText(ui.opsSwapBox.querySelector('.ops-swap-title > span'),
      `置换链证明 · 快照 ${formatSimClock(showcase.nowSec)} ${WEATHER_LABELS[showcase.weather]}`);
    ui.opsSwapBox.querySelector('.ops-swap-title > span').title = '固定的复现快照，不随时间轴变化';
    const { greedy, mcmf, bExclusions } = showcase;
    const delta = mcmf.onTimeCount - greedy.onTimeCount;
    const rainExclusion = bExclusions.find(({ storeId, reasonCode }) =>
      storeId === 'S05' && reasonCode === 'RAIN_LIMIT_EXCEEDED');
    const rows = [
      ['G_SHOW_A', '客组 A（带伞·耐露天）'],
      ['G_SHOW_B', '客组 B（未带伞·0 露天）'],
    ].map(([id, label]) => `<div class="ops-swap-row">
      <strong>${escapeHtml(label)}</strong>
      <div>贪心 ${escapeHtml(greedy.assignments[id]?.storeName ?? '未分配')} → 全局 ${escapeHtml(mcmf.assignments[id]?.storeName ?? '未分配')}</div>
      ${id === 'G_SHOW_B' && rainExclusion
        ? `<span class="ops-badge is-warn ops-swap-exclusion">万达坊 · ${escapeHtml(rainExclusion.reasonDetail)}</span>`
        : ''}
    </div>`).join('');
    ui.opsSwapSummary.innerHTML = `<div class="ops-kv-row ops-swap-kpi tnum">
      <strong>按时入座：贪心 ${escapeHtml(greedy.onTimeCount)} 组 → 全局 ${escapeHtml(mcmf.onTimeCount)} 组</strong>
      <span class="ops-badge is-ok">${escapeHtml(`${delta >= 0 ? '+' : ''}${delta}`)} 组</span>
    </div>${rows}`;
    const cfWasHidden = ui.opsCounterfactualOut.hidden;
    ui.opsCounterfactualOut.hidden = !counterfactual;
    if (counterfactual) ui.opsCounterfactualOut.innerHTML = counterfactualHtml(counterfactual);
    if (counterfactual && cfWasHidden) ui.opsCounterfactualOut.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    hooks.setSwapShowcase?.(showcase, true, frameCamera);
    renderCopilot();
  }

  function closeShowcase() {
    showcase = null;
    counterfactual = null;
    ui.opsSwapBox.hidden = true;
    ui.opsCounterfactualOut.hidden = true;
    hooks.setSwapShowcase?.(null, false);
    renderCopilot();
  }

  function setDrawer(tab) {
    drawer = tab;
    ui.opsDrawerBody.hidden = !drawer;
    for (const id of TAB_IDS) ui[`opsTab${id[0].toUpperCase() + id.slice(1)}`].hidden = id !== drawer;
    for (const button of nodes(ui.opsSubTabs, '[data-tab]')) {
      active(button, button.dataset.tab === drawer);
      button.setAttribute('aria-expanded', String(button.dataset.tab === drawer));
    }
  }

  function renderCopilot() {
    if (drawer !== 'copilot') return;
    ui.opsTabCopilot.innerHTML = renderCopilotHtml({
      summary: snapshot, strategyId: snapshot.config.strategyId,
      showcase: showcase ?? snapshot.showcase, counterfactual, sensitivity,
    });
  }

  function renderStores() {
    const root = ui.opsTabStores;
    if (!storeCells) {
      const pills = (items, attr, label, title) => Object.values(items).map((item) =>
        `<button type="button" class="ops-pill-opt" data-${attr}="${item.id}"${title ? ` title="${escapeHtml(title(item))}"` : ''}>${escapeHtml(label(item))}</button>`,
      ).join('');
      root.innerHTML = `<div class="ops-step-box">
        <div class="ops-pill-field"><span class="ops-pill-label">客流规模</span>
          <div class="ops-pill-row" role="group" aria-label="客流规模">${pills(LOAD_PRESETS, 'load', (p) => `${p.id} 组`, (p) => p.label)}</div></div>
        <div class="ops-pill-field"><span class="ops-pill-label">调度目标</span>
          <div class="ops-pill-row" role="group" aria-label="调度目标">${pills(OBJECTIVE_PRESETS, 'objective', (p) => p.label)}</div></div>
        <label class="ops-check"><input type="checkbox" data-field-verified> 仅用已核验通道</label>
        <div class="ops-note">余桌：未来 10 分钟推演；C 端：当前可锁桌，随交易更新。</div>
        <table class="ops-table ops-store-table"><thead><tr><th scope="col">门店</th><th scope="col" title="当前排队组数">排队</th><th scope="col" title="未来 10 分钟推演余桌">余桌</th><th scope="col" title="C 端当前可锁桌">C 端</th><th scope="col" title="开关：是否接受分流订单">接单</th></tr></thead>
          <tbody>${STORES.map((store) => `<tr data-store-row="${store.id}">
          <td><button type="button" class="ops-store-link" data-focus-store="${store.id}" title="${escapeHtml(store.name)}">${escapeHtml(store.shortName)}</button></td>
          <td data-queue></td><td data-tables></td><td data-live></td>
          <td><button type="button" class="ops-switch" role="switch" data-pause-store="${store.id}" aria-label="${escapeHtml(store.shortName)} 接单"></button></td></tr>`).join('')}</tbody></table>
        </div>`;
      storeCells = nodes(root, '[data-store-row]').map((row) => ({
        id: row.dataset.storeRow, row,
        queue: row.querySelector('[data-queue]'), tables: row.querySelector('[data-tables]'),
        live: row.querySelector('[data-live]'), pause: row.querySelector('[data-pause-store]'),
      }));
    }
    const { totalParties, objectiveId, overrides, strategyId } = snapshot.config;
    for (const button of nodes(root, '[data-load], [data-objective]')) {
      const selected = button.dataset.load === String(totalParties) || button.dataset.objective === objectiveId;
      active(button, selected);
      pressed(button, selected);
    }
    root.querySelector('[data-field-verified]').checked = overrides.fieldVerifiedOnly;
    const [a, b, mix] = timelineBracket(snapshot.suite[strategyId].timelineSeries, simSec);
    for (const cell of storeCells) {
      const { id } = cell;
      const stock = snapshot.liveStock[id];
      setText(cell.queue, String(Math.round(interpolate(a.activeQueues[id], b.activeQueues[id], mix))));
      setText(cell.tables, String(Math.round(interpolate(a.availTables[id], b.availTables[id], mix))));
      setText(cell.live, String(stock.available));
      const accepting = !stock.paused;
      if (cell.pause.getAttribute('aria-checked') !== String(accepting)) {
        cell.pause.setAttribute('aria-checked', String(accepting));
        cell.pause.title = accepting ? '接单中 · 点击暂停' : '已暂停 · 点击恢复';
        cell.row.classList.toggle('is-paused', !accepting);
      }
    }
  }

  async function refreshLedger() {
    if (drawer !== 'ledger') return;
    const { strategyId } = snapshot.config;
    const filter = ledgerFilter;
    const search = ledgerSearch;
    const result = await dispatch('QUERY_LEDGER', { strategyId, filter, search });
    if (drawer !== 'ledger' || filter !== ledgerFilter || search !== ledgerSearch) return;
    ledgerResult = result;
    const root = ui.opsTabLedger;
    const html = renderLedgerHtml({ ledgerResult, activeFilter: filter, searchQuery: search, digest: result.digest });
    if (!root.firstElementChild) {
      root.innerHTML = html;
      return;
    }
    const template = document.createElement('template');
    template.innerHTML = html;
    for (const selector of ['[data-ledger-count]', '.ops-list']) {
      root.querySelector(selector).replaceWith(template.content.querySelector(selector));
    }
    for (const button of nodes(root, '[data-ledger-filter]')) {
      const selected = button.dataset.ledgerFilter === filter;
      active(button, selected);
      pressed(button, selected);
    }
  }

  async function refreshDrawer() {
    if (drawer === 'stores') renderStores();
    if (drawer === 'copilot') {
      renderCopilot();
      sensitivity ??= await dispatch('GET_SENSITIVITY');
      renderCopilot();
    }
    if (drawer === 'ledger') await refreshLedger();
  }

  function focusLedgerParty(id) {
    const row = ledgerResult.rows.find((item) => item.partyId === id);
    const origin = STORE_MAP[row.originStoreId];
    const target = STORE_MAP[row.targetStoreId];
    if (!target || target.id === origin.id) {
      hooks.setHighlightedRoute?.(null);
      selectEntity(origin.id);
      return;
    }

    const { weather, netState } = environment(row.firstTicketSec);
    const computed = findBestRoute({
      fromNodeId: origin.nodeId, toNodeId: target.nodeId, weather, netState,
      needsAccessible: row.needsAccessible, maxOutdoorSec: row.hasUmbrella ? Infinity : 0,
    });
    // Prefer continuous audit edges when the simulation recorded the route actually assigned.
    let nodeId = origin.nodeId;
    const contiguous = row.routeEdges.length && row.routeEdges.every((id) => {
      const edge = EDGE_MAP[id];
      if (!edge || edge.from !== nodeId) return false;
      nodeId = edge.to;
      return true;
    });
    const route = contiguous && nodeId === target.nodeId
      ? { ...computed, feasible: true, edges: row.routeEdges, totalSec: row.walkSec, outdoorSec: row.outdoorSec }
      : computed;
    const label = `${id} · ${target.shortName}`;
    const points = buildRoutePolyline3D(route);
    hooks.setHighlightedRoute?.(route.feasible ? route : null, label);
    if (!points.length) {
      selectEntity(target.id);
      return;
    }
    focusedId = target.id;
    const midpoint = points.find((point) => point.cumDistM >= points.at(-1).cumDistM / 2);
    const { x, y, z } = midpoint;
    hooks.focusWorldPoint?.({ x, y, z, radius: 85, name: label, kind: 'route' });
    updateOverlay();
  }

  function updateStock(stock) {
    snapshot = { ...snapshot, liveStock: stock };
    renderKpis();
    if (drawer === 'stores') renderStores();
    updateOverlay();
  }

  function fitOutdoorLimit(nextQuote) {
    if (!nextQuote) return null;
    const overLimit = nextQuote.offers.filter((offer) => offer.outdoorSec > outdoorLimit);
    const offers = nextQuote.offers.filter((offer) => offer.outdoorSec <= outdoorLimit);
    const excluded = overLimit.filter((offer, index) =>
      !offers.some((other) => other.storeId === offer.storeId) &&
      overLimit.findIndex((other) => other.storeId === offer.storeId) === index,
    ).map((offer) => ({
      storeName: offer.storeName,
      ...outdoorExclusion(environment().weather, offer.outdoorSec, outdoorLimit),
    }));
    return { ...nextQuote, offers, excludedStores: [...nextQuote.excludedStores, ...excluded] };
  }

  function renderQuotes() {
    ui.opsCQuotesBox.hidden = !quote;
    if (!quote) return;
    setText(ui.opsCPartyBadge, quote.partyId);
    ui.opsCQuotesList.innerHTML = quote.offers.map((offer, index) =>
      `<div class="ops-list-row"><span><strong>${escapeHtml(offer.storeName)} · ${offer.tableType.slice(0, -1)} 人桌</strong><br>
      <span class="ops-note">预计入座 ${minute(offer.waitFromFirstSec)} · 步行 ${minute(offer.walkSec)} · 露天 ${offer.outdoorSec} 秒</span></span>
      <button type="button" class="ops-mini-btn" data-accept-offer="${index}">锁桌前往</button></div>`,
    ).join('') || '<div class="ops-note">当前没有可锁桌方案。</div>';
    const exclusions = quote.excludedStores.map((store) =>
      `EXCLUDED ${store.storeName} · ${store.reasonLabel}（${store.reasonDetail}）`);
    setText(ui.opsCExclusionsNote, [`原店等位约 ${quote.originEtaMin} 分`, ...exclusions].join('；'));
  }

  async function createTicket() {
    if (party) return;
    const origin = ui.opsCOriginSelect.value;
    const fromAnchor = Boolean(ANCHOR_MAP[origin]);
    const originStoreId = fromAnchor ? ANCHOR_TICKET_STORE[origin] : origin;
    outdoorLimit = Number(ui.opsCOutdoorSelect.value);
    needsAccessible = ui.opsCAccessibleCheck.checked;
    const params = { nowSec: simSec, ...environment() };
    const result = await dispatch('LIVE_CREATE_TICKET', {
      ...params, originStoreId, originNodeId: fromAnchor ? origin : STORE_MAP[origin].nodeId,
      size: Number(ui.opsCSizeSelect.value), hasUmbrella: outdoorLimit > 0,
      maxOutdoorSec: outdoorLimit, needsAccessible,
    });
    party = result.party;
    updateStock(result.stock);
    const next = await dispatch('LIVE_QUOTE', { ...params, partyId: party.id });
    quote = fitOutdoorLimit(next.quote);
    updateStock(next.stock);
    renderQuotes();
    ui.opsCForm.hidden = true;
    const nodeMismatch = fromAnchor && party.currentNodeId !== origin;
    const appliedOutdoorLimit = Math.min(outdoorLimit, party.maxOutdoorSec);
    const notes = ['已取模拟排队号'];
    if (nodeMismatch) notes.push(`当前引擎从关联门店 ${STORE_MAP[originStoreId].shortName} 起算`);
    if (appliedOutdoorLimit !== outdoorLimit) notes.push(`引擎报价露天上限 ${appliedOutdoorLimit} 秒`);
    setText(ui.opsCStatusSub, notes.join(' · '));
  }

  function liveNow() {
    return Math.max(simSec, journeyStartSec + journeyElapsed);
  }

  function renderJourneyStatus() {
    const seated = party.status === 'seated';
    const pending = party.status === 'reroute_needed';
    const expired = lockSec <= 0 && !seated;
    const offer = party.offerAccepted;
    setText(ui.opsCJourneyStore, offer.storeName);
    setText(ui.opsCJourneyMeta, `预计入座 ${minute(offer.waitFromFirstSec)} · 步行 ${minute(offer.walkSec)} · 露天 ${offer.outdoorSec} 秒${journeyNote ? ` · ${journeyNote}` : ''}`);
    ui.opsCPreorderNote.hidden = false;
    setText(ui.opsCPreorderNote,
      `纯模拟 · 无支付 · 仅绑定预留 ID${party.preorder ? ` · ${party.preorder.name}${party.preorder.needsReconfirm ? '（改派后待重新确认）' : ''}` : ''}`);
    setText(ui.opsCPreorderBtn, party.preorder?.needsReconfirm ? '确认新店预点单' : party.preorder ? '撤回模拟预点单' : '模拟预点单');
    ui.opsCRerouteBtn.disabled = seated || pending || expired || guideArrived;
    ui.opsCPreorderBtn.disabled = seated || pending || expired;
    ui.opsCCheckinBtn.disabled = seated || pending || expired || !guideArrived;
    setText(ui.opsCCheckinBtn, seated ? '已模拟核销' : guideArrived ? '模拟到店核销入座' : '步行抵达门店后可核销');
    if (seated) {
      setText(ui.opsCLockTimer, party.onTime ? '已核销 · 按时' : '已核销 · 超时');
      setWalk(1);
    }
    renderGuideControls();
  }

  function renderReroute() {
    ui.opsCRerouteConfirm.hidden = !rerouteOffers;
    if (!rerouteOffers) return;
    const { alternative, sameStore, message } = rerouteOffers;
    ui.opsCRerouteConfirm.innerHTML = `<div>${escapeHtml(message)}</div>
      ${alternative ? `<button type="button" class="ops-mini-btn" data-reroute-choice="alternative">确认改派前往 ${escapeHtml(alternative.storeName)}</button>` : ''}
      ${sameStore ? '<button type="button" class="ops-mini-btn" data-reroute-choice="sameStore">维持原店绕行</button>' : ''}`;
  }

  function renderGuideControls() {
    const following = Boolean(guideArrivalCallback && party?.status === 'walking' && !guideArrived);
    const speed = ui.opsCWalkSpeedBtn;
    const pause = ui.opsCWalkPauseBtn;
    speed.disabled = pause.disabled = !following;
    setText(speed, `跟拍 ${guideSpeedMultiplier}×`);
    setText(pause, guidePaused ? '继续跟拍' : '暂停跟拍');
    active(speed, guideSpeedMultiplier !== 1);
    pause.classList.toggle('is-paused', guidePaused);
  }

  function setJourneyGuidePaused(paused) {
    if (guidePaused === paused) return;
    if (hooks.setGuidePaused) hooks.setGuidePaused(paused);
    else hooks.toggleGuidePause?.();
    guidePaused = paused;
    renderGuideControls();
  }

  function stopJourneyGuide() {
    guideArrivalCallback = null;
    guideSpeedMultiplier = 1;
    guidePaused = false;
    hooks.setActiveStore?.(null);
    hooks.stopGuide?.();
    hooks.setHighlightedRoute?.(null);
    if (ui) renderGuideControls();
  }

  function markGuideArrival() {
    if (!guideArrivalCallback || guideArrived || party?.status !== 'walking' || lockSec <= 0) return;
    guideArrived = true;
    guidePaused = false;
    setWalk(1, true);
    const storeName = STORE_MAP[party.targetStoreId]?.name ?? party.offerAccepted.storeName;
    setText(ui.opsCStatusSub, `已抵达「${storeName}」门口 · 请点击核销入座`);
    renderJourneyStatus();
  }

  function startJourneyGuide(transit = null) {
    const { activeRoute: route, offerAccepted: offer, originStoreId, currentNodeId } = party;
    const hadGuide = Boolean(guideArrivalCallback);
    guideSpeedMultiplier = route?.lengthM >= 60 ? 4 : 1;
    const onArrive = () => {
      if (guideArrivalCallback === onArrive) markGuideArrival();
    };
    guideArrivalCallback = onArrive;
    const guideOptions = {
      originStoreId,
      targetStoreId: offer.storeId,
      startNodeId: transit?.currentNodeId ?? currentNodeId,
      targetLabel: STORE_MAP[offer.storeId]?.name ?? offer.storeName,
      label: offer.storeName,
      speedMultiplier: guideSpeedMultiplier,
      onArrive,
    };
    hooks.setActiveStore?.(offer.storeId);
    hooks.setHighlightedRoute?.(route, offer.storeName);
    if (transit && hadGuide && route?.lengthM > 0 && route.edges?.length && hooks.rerouteGuide &&
        hooks.rerouteGuide(route, guideOptions) !== false) {
      hooks.setGuideSpeed?.(guideSpeedMultiplier);
      setJourneyGuidePaused(false);
    } else {
      guideBaseMeters = transit?.walkedMeters ?? 0;
      guidePaused = false;
      hooks.startGuide?.(route, guideOptions);
    }
    renderGuideControls();
  }

  async function commitOffer(offer, networkVersion, transit = null) {
    const params = { nowSec: transit ? liveNow() : simSec, ...environment() };
    const result = await dispatch('LIVE_COMMIT_ACCEPT', { ...params, partyId: party.id, offer, networkVersion });
    updateStock(result.stock);
    if (!result.ok) {
      const refreshed = fitOutdoorLimit(result.refreshedQuote);
      if (transit) {
        rerouteOffers = rerouteOptions(refreshed, result.message || result.reason);
        renderReroute();
      } else {
        quote = refreshed ?? quote;
        renderQuotes();
        setText(ui.opsCStatusSub, result.message || result.reason);
      }
      return;
    }
    party = result.party;
    const accepted = party.offerAccepted;
    quote = null;
    rerouteOffers = null;
    journeyElapsed = 0;
    journeyStartSec = params.nowSec;
    lockSec = Math.max(0, Math.min(LOCK_HOLD_SEC, accepted.lockDeadlineSec - params.nowSec));
    journeyNote = transit ? '已从在途位置重规划' : '';
    guideArrived = false;
    ui.opsCJourneyBox.hidden = false;
    setWalk(0);
    setText(ui.opsCStatusSub, transit ? '已确认在途方案' : '已锁桌并释放原号');
    renderQuotes();
    renderReroute();
    renderJourneyStatus();
    if (role === 'C') startJourneyGuide(transit);
    renderJourneyTimer(0);
  }

  function guideTransit(guide) {
    const edge = EDGE_MAP[guide.currentEdgeId];
    const route = party.activeRoute;
    const prefix = route.transitPrefix;
    let edgeProgressM = guide.edgeProgressM;
    if (edge && edgeProgressM == null) {
      const points = buildRoutePolyline3D(route);
      const distance = Math.max(0, guide.walkedMeters);
      const before = points.findLast((point) => point.cumDistM <= distance);
      const after = points.find((point) => point.cumDistM >= distance);
      if (before?.edgeId === edge.id) {
        edgeProgressM = before.edgeDistM + distance - before.cumDistM;
      } else if (after?.edgeId === edge.id) {
        edgeProgressM = after.edgeDistM - (after.cumDistM - distance);
      } else {
        edgeProgressM = prefix?.edgeId === edge.id ? prefix.startDistM : 0;
      }
    }
    return {
      walkedMeters: guideBaseMeters + (guide.walkedMeters || 0),
      currentNodeId: guide.currentNodeId ?? edge?.from ?? party.currentNodeId,
      currentEdgeId: edge?.id ?? null,
      edgeId: edge?.id ?? null,
      edgeProgressM: edge ? Math.max(0, Math.min(edge.lengthM, edgeProgressM ?? 0)) : 0,
    };
  }

  function rerouteOptions(nextQuote, message) {
    const offers = nextQuote?.offers ?? [];
    const sameStore = offers.find((offer) => offer.storeId === party.targetStoreId);
    const alternative = offers.find((offer) => offer.storeId !== party.targetStoreId);
    return {
      networkVersion: nextQuote?.networkVersion,
      sameStore,
      alternative,
      transit: rerouteOffers?.transit,
      message: message || (alternative ? '封控后可从当前位置改派。请选择要锁定的桌位。' : '当前没有满足约束的重算报价。原桌仍保留，可重置本轮。'),
    };
  }

  async function triggerReroute() {
    if (party?.status !== 'walking' || lockSec <= 0 || guideArrived) return;
    const transit = guideTransit(hooks.getGuideState?.() ?? {});
    const nowSec = liveNow();
    const { events, overrides } = snapshot.config;
    const env = environment(nowSec);
    if (!isPrecipitating(env.weather) || !env.netState.jhClosed) {
      const weatherOverride = isPrecipitating(env.weather) ? env.weather : 'drizzle';
      const nextOverrides = { ...overrides, weatherOverride, jhClosedOverride: true };
      await setConfig({ overrides: nextOverrides });
    }
    const result = await dispatch('LIVE_TRIGGER_REROUTE', {
      partyId: party.id, nowSec, ...getEnvAtTime(nowSec, events, snapshot.config.overrides),
      transitState: transit,
    });
    if (!result) {
      setText(ui.opsCStatusSub, '当前客组无法重算在途路线');
      return;
    }
    party = result.party;
    updateStock(result.stock);
    if (guideArrivalCallback) {
      if (hooks.setGuidePaused || hooks.toggleGuidePause) setJourneyGuidePaused(true);
      else stopJourneyGuide();
    }
    const netState = environment(nowSec).netState;
    if (party.activeRoute.edges.some((id) => !isEdgeOpen(EDGE_MAP[id], netState))) {
      hooks.setHighlightedRoute?.(null);
    }
    const nextQuote = fitOutdoorLimit(result.quote);
    rerouteOffers = rerouteOptions(nextQuote);
    rerouteOffers.transit = transit;
    if (rerouteOffers.sameStore && nextQuote.offers[0] === rerouteOffers.sameStore) {
      await commitOffer(rerouteOffers.sameStore, rerouteOffers.networkVersion, transit);
      return;
    }
    renderJourneyStatus();
    renderReroute();
  }

  async function togglePreorder() {
    if (party?.status !== 'walking' || lockSec <= 0) return;
    const combo = party.preorder && !party.preorder.needsReconfirm ? null : STORE_MAP[party.targetStoreId].preorderCombos[0];
    const result = await dispatch('LIVE_SET_PREORDER', { partyId: party.id, combo });
    party = result.party;
    updateStock(result.stock);
    renderJourneyStatus();
  }

  async function checkIn() {
    if (party?.status !== 'walking' || !guideArrived) return;
    const arrivalSec = party.checkedInAtSec ?? Math.max(liveNow(), party.offerAccepted.seatSec);
    if (party.status !== 'seated' && (lockSec <= 0 || arrivalSec > party.offerAccepted.lockDeadlineSec)) {
      journeyNote = '预计入座已超过锁桌期限，请重置后重新取号';
      renderJourneyStatus();
      return;
    }
    const result = await dispatch('LIVE_COMPLETE_CHECKIN', { partyId: party.id, arrivalSec });
    if (!result.ok) {
      journeyNote = result.reason;
      renderJourneyStatus();
      return;
    }
    party = result.party;
    guideArrived = false;
    stopJourneyGuide();
    const live = await dispatch('LIVE_GET_STOCK');
    updateStock(live.stock);
    setText(ui.opsCStatusSub, `模拟到店核销 · ${party.onTime ? '25 分钟内入座' : '超时入座'}`);
    renderJourneyStatus();
  }

  async function resetLive() {
    const { stock } = await dispatch('LIVE_RESET', { nowSec: simSec });
    party = quote = rerouteOffers = null;
    lockSec = journeyElapsed = journeyStartSec = guideBaseMeters = 0;
    journeyNote = '';
    guideArrived = false;
    ui.opsCForm.hidden = false;
    ui.opsCJourneyBox.hidden = true;
    ui.opsCPreorderNote.hidden = true;
    setWalk(0);
    setText(ui.opsCStatusSub, '模拟取号 → 报价锁桌 → 3D 街面跟拍 → 核销');
    renderQuotes();
    renderReroute();
    stopJourneyGuide();
    updateStock(stock);
  }

  function setWalk(rate, arrived = false) {
    const progress = Math.round(Math.min(1, Math.max(0, rate)) * 100);
    const width = `${progress}%`;
    const label = arrived ? `${width} · 已抵达门店门口` : width;
    const bar = ui.opsCWalkProgress;
    if (bar.style.width !== width) {
      bar.style.width = width;
      bar.setAttribute('aria-valuenow', String(progress));
    }
    const wasArrived = bar.classList.contains('is-arrived');
    if (wasArrived !== arrived) {
      bar.classList.toggle('is-arrived', arrived);
      ui.opsCWalkPct.classList.toggle('is-arrived', arrived);
      if (arrived) bar.setAttribute('aria-valuetext', label);
      else bar.removeAttribute('aria-valuetext');
    }
    setText(ui.opsCWalkPct, label);
  }

  function renderJourneyTimer(dt) {
    if (!party?.offerAccepted || party.status === 'seated') return;
    const offer = party.offerAccepted;
    journeyElapsed += dt;
    const remaining = Math.max(0, offer.lockDeadlineSec - liveNow());
    const justExpired = remaining === 0 && lockSec > 0;
    lockSec = Math.min(lockSec, remaining);
    const seconds = Math.ceil(lockSec);
    const timer = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    setText(ui.opsCLockTimer, seconds ? `锁桌剩 ${timer}` : '锁桌已到期');
    if (justExpired) {
      stopJourneyGuide();
      setText(ui.opsCStatusSub, '锁桌已到期 · 请重置后重新取号');
      rerouteOffers = null;
      renderReroute();
      renderJourneyStatus();
    } else if (guideArrivalCallback && !guideArrived && party.status === 'walking') {
      const guide = hooks.getGuideState?.();
      if (guide?.arrived ?? (guide?.progress >= 1)) markGuideArrival();
      else if (Number.isFinite(guide?.progress)) setWalk(guide.progress);
    }
  }

  function bindTopBar() {
    for (const id of ['B', 'C']) onClick(ui[`opsRole${id}`], () => switchRole(id));
    onClick(ui.opsCleanBtn, () => toggleClean(true));
    onClick(ui.opsRestoreCleanBtn, () => toggleClean(false));
    onClick(ui.opsRenderModeBtn, () => {
      cloudDesired = !cloudDesired;
      hooks.setPointCloudMode?.(cloudDesired);
      renderCloud();
    });
    onClick(ui.opsEnvBtn, () => toggleEnv(ui.opsEnvPopover.hidden));
    onClick(ui.opsEnvPopover, (event) => {
      if (event.target.closest('#jumps .locs button') && window.matchMedia('(max-width: 670px)').matches) {
        toggleEnv(false);
        if (role === 'B') collapse(true);
      }
      const time = event.target.closest('[data-time]');
      if (time) {
        setPlaying(false);
        setClock(ENV_TIMES[Number(time.dataset.time)]);
      }
      const weather = event.target.closest('[data-weather]');
      if (weather) enqueue(() => setConfig({ overrides: { weatherOverride: weather.dataset.weather } }));
    });
    listen(ui.opsSearchInput, 'input', renderSearch);
    listen(ui.opsSearchInput, 'focus', renderSearch);
    onClick(ui.opsSearchResults, (event) => {
      const row = event.target.closest('[data-entity-id]');
      if (row && selectEntity(row.dataset.entityId)) {
        ui.opsSearchInput.value = ENTITIES[row.dataset.entityId].shortName;
        ui.opsSearchResults.hidden = true;
      }
    });
    listen(document, 'click', (event) => {
      if (!ui.opsSearchWrap.contains(event.target)) ui.opsSearchResults.hidden = true;
      if (!ui.opsEnvBtn.contains(event.target) && !ui.opsEnvPopover.contains(event.target)) toggleEnv(false);
    });
    listen(document, 'keydown', (event) => {
      if (event.key !== 'Escape') return;
      if (document.body.classList.contains('ops-clean')) toggleClean(false);
      ui.opsSearchResults.hidden = true;
      toggleEnv(false);
    });
  }

  function bindBPanel() {
    onClick(ui.opsCollapseBtn, () => collapse(!ui.opsPanel.classList.contains('is-collapsed')));
    onClick(ui.opsStratList, (event) => {
      const row = event.target.closest('[data-strategy]');
      if (row) enqueue(async () => {
        if (snapshot.config.strategyId !== row.dataset.strategy) await setConfig({ strategyId: row.dataset.strategy });
      });
    });
    onClick(ui.opsEventChips, (event) => {
      const chip = event.target.closest('[data-event]');
      if (!chip) return;
      enqueue(async () => {
        const id = chip.dataset.event;
        const { events, overrides } = snapshot.config;
        if (event.altKey || event.shiftKey) {
          setPlaying(false);
          setClock(events[id].timeSec);
          return;
        }
        const patch = { events: { ...events, [id]: { ...events[id], enabled: !eventEnabled(id) } } };
        if (id === 'drizzle' && overrides.weatherOverride != null) patch.overrides = { weatherOverride: null };
        if (id === 'jhClosure' && overrides.jhClosedOverride != null) patch.overrides = { jhClosedOverride: null };
        await setConfig(patch);
      });
    });
    onClick(ui.opsSwapBtn, () => enqueue(async () => {
      showcase = await dispatch('GET_SWAP_SHOWCASE', showcaseEnv());
      counterfactual = null;
      renderShowcase(true);
    }));
    onClick(ui.opsSwapCloseBtn, () => enqueue(closeShowcase));
    onClick(ui.opsCounterfactualBtn, () => enqueue(async () => {
      if (!showcase) return;
      const result = await dispatch('RUN_COUNTERFACTUAL', {
        weather: showcase.weather, jhClosed: showcase.netState.jhClosed,
        forcedPartyId: 'G_SHOW_A', forcedStoreId: 'S03',
      });
      ({ showcase, counterfactual } = result);
      renderShowcase();
    }));

    onClick(ui.opsSubTabs, (event) => {
      const button = event.target.closest('[data-tab]');
      if (button) enqueue(async () => {
        const tab = button.dataset.tab;
        setDrawer(drawer === tab ? null : tab);
        await refreshDrawer();
      });
    });
    onClick(ui.opsTabStores, (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      const { load, objective, focusStore, pauseStore } = button.dataset;
      if (focusStore) selectEntity(focusStore);
      if (load) enqueue(() => setConfig({ totalParties: Number(load) }));
      if (objective) enqueue(() => setConfig({ objectiveId: objective }));
      if (pauseStore) enqueue(async () => {
        const { stock } = await dispatch('LIVE_SET_STORE_PAUSED', {
          storeId: pauseStore, paused: !snapshot.liveStock[pauseStore].paused,
        });
        updateStock(stock);
      });
    });
    listen(ui.opsTabStores, 'change', (event) => {
      if (!event.target.matches('[data-field-verified]')) return;
      const fieldVerifiedOnly = event.target.checked;
      enqueue(() => setConfig({ overrides: { fieldVerifiedOnly } }));
    });

    onClick(ui.opsTabLedger, (event) => {
      const target = event.target.closest('button');
      if (!target) return;
      if (target.dataset.ledgerFilter) {
        ledgerFilter = target.dataset.ledgerFilter;
        clearTimeout(searchTimer);
        enqueue(refreshLedger);
      }
      if (target.dataset.partyId) focusLedgerParty(target.dataset.partyId);
      if (target.hasAttribute('data-export-report')) enqueue(async () => {
        const payload = await dispatch('GET_REPORT_PAYLOAD');
        exportOfflineHtmlReport({ ...payload, counterfactual });
      });
    });
    listen(ui.opsTabLedger, 'input', (event) => {
      if (!event.target.matches('[data-ledger-search]')) return;
      ledgerSearch = event.target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => enqueue(refreshLedger), 140);
    });
  }

  function bindCPanel() {
    ui.opsCOriginSelect.innerHTML = ORIGINS.map((id) =>
      `<option value="${id}">${id} ${escapeHtml(ENTITIES[id].name)}</option>`,
    ).join('');
    onClick(ui.opsCTicketBtn, () => enqueue(createTicket));
    onClick(ui.opsCQuotesList, (event) => {
      const button = event.target.closest('[data-accept-offer]');
      if (!button) return;
      const currentQuote = quote;
      enqueue(async () => {
        if (!currentQuote || quote !== currentQuote) return;
        await commitOffer(quote.offers[Number(button.dataset.acceptOffer)], quote.networkVersion);
      });
    });
    onClick(ui.opsCWalkSpeedBtn, () => {
      guideSpeedMultiplier = GUIDE_SPEEDS[(GUIDE_SPEEDS.indexOf(guideSpeedMultiplier) + 1) % GUIDE_SPEEDS.length];
      hooks.setGuideSpeed?.(guideSpeedMultiplier);
      renderGuideControls();
    });
    onClick(ui.opsCWalkPauseBtn, () => setJourneyGuidePaused(!guidePaused));
    onClick(ui.opsCRerouteBtn, () => enqueue(triggerReroute));
    onClick(ui.opsCRerouteConfirm, (event) => {
      const button = event.target.closest('[data-reroute-choice]');
      if (!button) return;
      const currentOffers = rerouteOffers;
      enqueue(async () => {
        if (!currentOffers || rerouteOffers !== currentOffers || lockSec <= 0) return;
        const { networkVersion, transit } = currentOffers;
        await commitOffer(currentOffers[button.dataset.rerouteChoice], networkVersion, transit);
      });
    });
    onClick(ui.opsCPreorderBtn, () => enqueue(togglePreorder));
    onClick(ui.opsCCheckinBtn, () => enqueue(checkIn));
    onClick(ui.opsCResetBtn, () => enqueue(resetLive));
  }

  function bindTimeline() {
    for (const { button, sec } of timelineTicks) onClick(button, () => {
      setPlaying(false);
      setClock(sec);
    });
    listen(ui.opsTimeSlider, 'input', () => {
      setPlaying(false);
      setClock(Number(ui.opsTimeSlider.value));
    });
    onClick(ui.opsSimPlayBtn, () => {
      if (!playing && simSec >= ARRIVAL_END_SEC) setClock(SIM_START_SEC);
      setPlaying(!playing);
    });
    onClick(ui.opsSpeedBtn, () => {
      speedIndex = (speedIndex + 1) % SPEEDS.length;
      const [label, rate] = SPEEDS[speedIndex];
      setText(ui.opsSpeedBtn, `${label}× ▾`);
      ui.opsSpeedBtn.setAttribute('aria-label', `仿真速度 ${label} 倍，每现实秒推进 ${rate} 个仿真秒`);
    });
  }

  async function initialize(prefetchedSnapshot) {
    const ids = `opsTopbar opsSearchWrap opsSearchInput opsSearchResults opsRoleB opsRoleC
      opsPanel opsPanelB opsPanelC opsCleanBtn opsRestoreCleanBtn opsRenderModeBtn opsRenderCinema
      opsRenderCloud opsCloudLegend opsEnvBtn opsEnvLabel opsEnvPopover opsCollapseBtn opsStratList
      opsHeroValue opsHeroSub opsHeroDelta opsBarBaseline opsBarGreedy opsBarMcmf opsPctBaseline
      opsPctGreedy opsPctMcmf opsEventChips opsSwapBtn opsSwapBox opsSwapCloseBtn opsSwapSummary
      opsCounterfactualBtn opsCounterfactualOut opsSubTabs opsDrawerBody opsTabStores opsTabCopilot
      opsTabLedger opsCOriginSelect opsCSizeSelect opsCOutdoorSelect opsCAccessibleCheck opsCTicketBtn
      opsCForm opsCQuotesBox opsCQuotesList opsCPartyBadge opsCExclusionsNote opsCStatusSub opsCJourneyBox
      opsCJourneyStore opsCLockTimer opsCJourneyMeta opsCWalkProgress opsCWalkPct opsCWalkSpeedBtn opsCWalkPauseBtn
      opsCRerouteBtn opsCRerouteConfirm
      opsCPreorderBtn opsCPreorderNote opsCCheckinBtn opsCResetBtn opsTimeline opsSimPlayBtn
      opsSimPlayIcon opsTimeSlider opsTimePill opsSpeedBtn`.split(/\s+/);
    ui = Object.fromEntries(ids.map((id) => [id, must(id)]));
    eventChips = nodes(ui.opsEventChips, '[data-event]').map((button) => ({
      button, id: button.dataset.event, timeLabel: button.firstElementChild,
    }));
    timelineTicks = nodes(ui.opsTimeline, '.ops-tick-btn').map((button) => ({
      button, sec: Number(button.dataset.jumpSec),
    }));
    simSec = Number(ui.opsTimeSlider.value);
    const initialSnapshot = prefetchedSnapshot ?? await dispatch('INIT');
    lifetime.signal.throwIfAborted();
    snapshot = initialSnapshot;
    setDrawer(null);
    setPlaying(false);
    renderConfig();
    renderCloud();
    bindTopBar();
    bindBPanel();
    bindCPanel();
    bindTimeline();
    return snapshot;
  }

  function init(prefetchedSnapshot = null) {
    initPromise ??= initialize(prefetchedSnapshot);
    return initPromise;
  }

  function tick(dt) {
    if (!snapshot || lifetime.signal.aborted) return;
    if (playing && dt > 0) {
      setClock(simSec + dt * SPEEDS[speedIndex][1]);
      if (simSec >= ARRIVAL_END_SEC) setPlaying(false);
    }
    renderJourneyTimer(dt);
    renderCloud();
  }

  function getState() {
    return {
      snapshot, role, simSec, playing, cloudDesired, focusedId, drawer,
      strategyId: snapshot?.config.strategyId, events: snapshot?.config.events, overrides: snapshot?.config.overrides,
      showcase, counterfactual, sensitivity, party, quote, guideSpeedMultiplier, guidePaused,
    };
  }

  function dispose() {
    if (lifetime.signal.aborted) return;
    clearTimeout(searchTimer);
    lifetime.abort();
    stopJourneyGuide();
    hooks.setSwapShowcase?.(null, false);
  }

  return { init, tick, selectEntity, getState, dispose };
}
