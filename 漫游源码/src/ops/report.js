import { formatSimClock, OBJECTIVE_PRESETS, STRATEGIES, WEATHER_LABELS } from './scenarios.js';

const filters = {
  all: '全部', diverted: '已分流', abandoned: '弃单', ontime: '按时',
  late: '超时', jhClosure: '封控影响', nightRelay: '夜间接力',
};

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => entities[char]);
}

const pct = (rate) => `${(rate * 100).toFixed(1)}%`;
const signed = (value, decimals = 1) => `${value > 0 ? '+' : ''}${(value || 0).toFixed(decimals)}`;
const mins = (secs) => secs == null ? '—' : `${(secs / 60).toFixed(1)} 分`;
const clock = (secs) => secs == null ? '—' : formatSimClock(secs, true);

function table(headers, rows) {
  return `<table class="ops-table"><thead><tr>${headers.map((h) => `<th scope="col">${escapeHtml(h)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

function sensitivityTable(sensitivity) {
  return table(['参数', '人工', '贪心', 'AI', '较贪心（百分点）'], sensitivity.map((row) => [
    row.label, pct(row.baselineRate), pct(row.greedyRate), pct(row.mcmfRate), signed(row.deltaGreedyPp),
  ]));
}

const eventEffects = {
  drizzle: '细雨按露天秒数收紧可行路线',
  jhClosure: 'J/H 假设封控要求在剩余通道中绕行',
  metroPulse: '地铁脉冲集中消耗北核余桌',
  mallClosing: '闭店窗口把晚间需求转给仍营业的门店',
};

export function describeSwapShowcase(showcase) {
  const { greedy, mcmf } = showcase;
  const assignments = showcase.parties.map((party) => {
    const g = greedy.assignments[party.id];
    const m = mcmf.assignments[party.id];
    return `${party.label}：贪心 ${g?.storeName ?? '未分配'} → 全局 ${m?.storeName ?? '未分配'}`;
  });
  return [
    `按时入座：贪心 ${greedy.onTimeCount} 组，全局 ${mcmf.onTimeCount} 组。`,
    ...assignments,
    ...showcase.bExclusions.filter((e) => e.storeId === 'S05').map((e) => `B 组排除 ${e.storeName}：${e.reasonDetail}。`),
    ...showcase.diffChains.map((chain) => chain.summary),
  ];
}

export function describeCounterfactual(counterfactual) {
  const { forcedStoreId, beforeOnTime, afterOnTime, deltaOnTime, lostParties } = counterfactual;
  const lost = lostParties.length ? ` · 失去按时入座：${lostParties.map((p) => p.label).join('、')}` : '';
  return `强制把 ${forcedStoreId} 给 A 组：${beforeOnTime} → ${afterOnTime} 组按时入座（${signed(deltaOnTime, 0)} 组）${lost}`;
}

export function renderCopilotHtml({ summary, strategyId, showcase, counterfactual, sensitivity }) {
  const { config, suite } = summary;
  const { mcmfVsBaselinePp, mcmfVsGreedyPp } = suite.deltas;
  const weather = config.overrides?.weatherOverride;
  const activeEvents = Object.entries(config.events)
    .filter(([id, event]) => event.enabled && !(id === 'drizzle' && weather != null))
    .map(([id, event]) => eventEffects[id] ?? event.title);
  if (weather != null) activeEvents.unshift(weather === 'snow'
    ? '雪天沿用细雨的 0.88 倍步速和露天上限'
    : `全天${WEATHER_LABELS[weather]}`);
  const hasSwap = showcase?.diffChains.length > 0;
  return `<section class="ops-step-box">
    <div class="ops-kv-row"><strong>调度诊断</strong><span class="ops-badge is-blue">${escapeHtml(STRATEGIES[strategyId].label)}</span></div>
    <div class="ops-note">${suite.demandCount} 组同源需求 · 全局较人工 ${signed(mcmfVsBaselinePp)} 个百分点 · 较贪心 ${signed(mcmfVsGreedyPp)} 个百分点。</div>
    <div class="ops-note">${activeEvents.length ? escapeHtml(activeEvents.join('；')) + '。' : '四类事件均已关闭。'}</div>
    <div class="ops-note">人工基线依赖迎宾熟悉的近店，贪心先到先占最低代价桌。全局求解器替代人工逐组判断去哪家、哪张桌应留给哪组，把桌型、等位、营业窗和可达性放进同一轮分配。${hasSwap ? '置换链展示了如何将可绕行客组调到备选门店，释放零露天稀缺桌。' : ''}</div>
    ${counterfactual ? `<div><span class="ops-badge is-warn">反事实</span> ${escapeHtml(describeCounterfactual(counterfactual))}</div>` : ''}
    ${sensitivity ? `<div class="ops-kv-row"><strong>敏感性分析</strong></div>
    <div class="ops-note">同种子与事件开关，基础需求 ${Math.min(config.totalParties, 180)} 组，使用默认调度目标和环境覆盖。</div>${sensitivityTable(sensitivity)}` : ''}
  </section>`;
}

function ledgerStatus(row) {
  if (row.status === 'abandoned') return ['弃单', 'is-hot'];
  if (row.onTime) return ['按时', 'is-ok'];
  return ['超时', 'is-warn'];
}

export function renderLedgerHtml({ ledgerResult, activeFilter = 'all', searchQuery = '', digest = ledgerResult.digest }) {
  const { rows, totalMatched, totalAll } = ledgerResult;
  return `<div class="ops-step-box">
    <div class="ops-pill-row">${Object.entries(filters).map(([id, label]) => `<button type="button" class="ops-pill-opt${activeFilter === id ? ' is-active' : ''}" data-ledger-filter="${id}" aria-pressed="${activeFilter === id}">${label}</button>`).join('')}</div>
    <label class="ops-field"><input type="text" data-ledger-search value="${escapeHtml(searchQuery)}" placeholder="搜索客组 / 门店" aria-label="搜索客组或门店"></label>
    <div class="ops-note" data-ledger-count>显示 ${rows.length} / ${totalMatched} 条匹配 · 共 ${totalAll} 组${digest ? ` · 摘要 ${escapeHtml(digest)}` : ''}</div>
    <div class="ops-list">${rows.length ? rows.map((row) => {
      const [label, color] = ledgerStatus(row);
      const eta = row.waitFromFirstSec == null ? '—' :
        `${mins(Math.max(0, row.waitFromFirstSec - row.walkSec))} + ${mins(row.walkSec)}`;
      return `<button type="button" class="ops-list-row" data-party-id="${escapeHtml(row.partyId)}">
        <span><strong>${escapeHtml(row.partyId)}</strong> ${escapeHtml(row.originStoreName)} → ${escapeHtml(row.targetStoreName ?? '—')}<br>
        <span class="ops-note">等+走 ${eta} · 露天 ${row.outdoorSec} 秒</span></span><span class="ops-badge ${color}">${label}</span>
      </button>`;
    }).join('') : '<div class="ops-note">没有匹配记录</div>'}</div>
    <button type="button" data-export-report class="ops-cta is-secondary">下载离线 HTML 报告</button>
  </div>`;
}

function ledgerTable(rows) {
  return table(['客组', '原店 → 目标', '取号', '入座', '总耗时', '步行', '露天', '结果', '事件 / 排除因素'], rows.map((row) => [
    row.partyId, `${row.originStoreName} → ${row.targetStoreName ?? '—'}`, clock(row.firstTicketSec),
    clock(row.seatedAtSec), mins(row.waitFromFirstSec), mins(row.walkSec), `${row.outdoorSec} 秒`,
    ledgerStatus(row)[0], [...row.eventTags.map((tag) => WEATHER_LABELS[tag] ?? tag), ...row.excludedReasons.map((reason) =>
      `${reason.storeName}：${reason.reasonLabel}（${reason.reasonDetail}）`)].join('；') || '—',
  ]));
}

const liveActions = {
  ORIGIN_TICKET_ISSUED: '原店取号',
  TABLE_LOCKED_AND_ORIGIN_RELEASED: '锁桌并释放原号',
  IN_TRANSIT_CLOSURE_DETECTED: '在途封控重算',
  MOCK_PREORDER_CONFIRMED: '模拟预点单',
  MOCK_PREORDER_CANCELLED: '撤回预点单',
  CHECKIN_SEATED: '模拟到店核销',
};
const liveStatus = { waiting_origin: '等待原店', walking: '已锁桌', reroute_needed: '待改派', seated: '已核销' };

export function exportOfflineHtmlReport(reportPayload) {
  const { generatedAt, config, suite, showcase, sensitivity, sampleLedger, abandonedLedger, liveParties } = reportPayload;
  const { seed, totalParties, objectiveId, events, overrides } = config;
  const results = Object.keys(STRATEGIES).map((id) => suite[id]);
  const { scenarioVersion, networkVersion, policyVersion } = suite.mcmf.meta;
  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light">
<title>TwinFlow · 花园路商圈诊断报告</title>
<style>
:root{color-scheme:light;font:15px/1.6 system-ui,sans-serif;color:#202124;background:#fff}
*{box-sizing:border-box}body{max-width:1160px;margin:0 auto;padding:36px 24px 56px}
h1{font-size:30px;line-height:1.25;margin:0 0 4px}h2{font-size:19px;margin:0 0 12px}
p{margin:6px 0}section{border-top:1px solid #dadce0;padding-top:20px;margin-top:26px}
small,.note{color:#5f6368}.scroll{overflow-x:auto}
table{border-collapse:collapse;width:100%;font-size:13px;font-variant-numeric:tabular-nums}
th,td{text-align:left;vertical-align:top;border-bottom:1px solid #e8eaed;padding:8px 10px}
th{background:#f8f9fa;color:#3c4043}tr:hover td{background:#f8f9fa}
@media print{body{padding:0}thead{display:table-header-group}tr{break-inside:avoid}}
</style></head><body>
<header><h1>TwinFlow · 花园路商圈诊断报告</h1><small>离线仿真 · ${escapeHtml(generatedAt)}</small></header>
<section><h2>运行配置</h2>
<p>种子 ${escapeHtml(seed)} · 基础需求 ${escapeHtml(totalParties)} 组 · 实际 ${suite.mcmf.kpis.totalParties} 组 · ${escapeHtml(OBJECTIVE_PRESETS[objectiveId].label)}（${escapeHtml(objectiveId)}）</p>
<p>情景 ${escapeHtml(scenarioVersion)} · 路网 ${escapeHtml(networkVersion)} · 策略 ${escapeHtml(policyVersion)}</p>
<div class="scroll">${table(['事件', '生效时刻', '开关', '参数'], Object.values(events).map((event) => [
    event.title, clock(event.timeSec), event.id === 'drizzle' && overrides.weatherOverride != null
      ? `手动天气覆盖（${WEATHER_LABELS[overrides.weatherOverride]}）` : event.enabled ? '开启' : '关闭',
    event.id === 'metroPulse' ? `增量 ${event.extraGroups} 组，等量改分布 ${event.sameTotalAblation ? '开启' : '关闭'}` :
      event.id === 'mallClosing' ? `正弘 ${clock(event.zhenghongStopSec)} / 国贸 ${clock(event.guomaoStopSec)} 停止取号` : event.evidenceTag,
  ]))}</div>
<p class="note">覆盖参数 ${escapeHtml(JSON.stringify(overrides))}</p></section>
<section><h2>三策略全天比较</h2><p class="note">按时率 = 25 分钟内入座组数 ÷ 全部已取号组数。步行均值按分流入座组计算。</p>
<div class="scroll">${table(['策略', '按时率', '承接利用率', '平均步行（分）', '总露天（秒）', '弃单（组）', '台账摘要'], results.map(({ meta, kpis }) => [
    STRATEGIES[meta.strategyId].label, pct(kpis.onTimeRate), pct(kpis.relayUtilization),
    kpis.avgDivertWalkMin.toFixed(1), kpis.totalOutdoorSec, kpis.abandonedTotal, meta.digest,
  ]))}</div>
<p>全局较人工 ${signed(suite.deltas.mcmfVsBaselinePp)} 个百分点 · 较贪心 ${signed(suite.deltas.mcmfVsGreedyPp)} 个百分点</p></section>
<section><h2>增广置换链证明</h2>${showcase ? `
<p class="note">${clock(showcase.nowSec)} · ${escapeHtml(WEATHER_LABELS[showcase.weather])} · J/H ${showcase.netState.jhClosed ? '封控' : '开放'}</p>
${describeSwapShowcase(showcase).map((line) => `<p>${escapeHtml(line)}</p>`).join('')}
` : '<p>无置换快照</p>'}
${reportPayload.counterfactual ? `<p>${escapeHtml(describeCounterfactual(reportPayload.counterfactual))}</p>` : ''}</section>
<section><h2>敏感性分析</h2><p class="note">变动换店意愿、露天耐受和翻台速度。基础需求 ${Math.min(totalParties, 180)} 组，使用默认调度目标和环境覆盖。</p><div class="scroll">${sensitivityTable(sensitivity)}</div></section>
<section><h2>全局策略台账抽样（${sampleLedger.length} 组）</h2><div class="scroll">${ledgerTable(sampleLedger)}</div></section>
<section><h2>弃单抽样（${abandonedLedger.length} 组）</h2><div class="scroll">${ledgerTable(abandonedLedger)}</div></section>
<section><h2>C 端模拟交易审计（${liveParties.length} 组）</h2><div class="scroll">
${table(['客组', '原店 → 锁桌店', '桌位令牌', '状态', '预点单', '核销', '事件流水'], liveParties.map((party) => [
    party.id, `${party.originNodeId ?? party.originStoreId} → ${party.targetStoreId ?? '—'}`, party.lockedTokenId ?? '—',
    liveStatus[party.status] ?? party.status, party.preorder?.name ?? '—',
    party.checkedInAtSec == null ? '—' : `${clock(party.checkedInAtSec)} · ${party.onTime ? '按时' : '超时'}`,
    party.history.map((event) => `${clock(event.sec)} ${liveActions[event.action] ?? event.action} ${event.storeId ?? ''} ${event.tokenId ?? event.comboId ?? ''}`.trim()).join('；'),
  ]))}</div></section>
<section><h2>仿真与合规声明</h2><p>本报告中的全部 12 家门店、排队队列、余桌令牌、预点单及到店核销均为纯离线仿真。系统不接入外部商业系统，不涉及真实支付。J/H 封控为假设推演。</p></section>
</body></html>`;
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'TwinFlow-花园路商圈诊断报告.html';
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return html;
}
