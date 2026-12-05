/**
 * @fileoverview 运营状态唯一写入者（Web Worker 核心处理器 + 降级同构引擎）。
 * 负责全天三策略仿真、增广置换链与反事实计算、敏感性矩阵、C 端原子交易及台账检索。
 */

import { DEFAULT_EVENTS, formatSimClock } from './scenarios.js';
import {
  buildShowcaseSwapSnapshot,
  runCounterfactualCase,
} from './matching.js';
import {
  LiveTransactionManager,
  cloneEvents,
  getEnvAtTime,
  runSensitivityMatrix,
  runThreeStrategySuite,
} from './simulation.js';

export function createOpsEngine() {
  let state = {
    seed: 20261206,
    totalParties: 240,
    objectiveId: 'max_seated',
    strategyId: 'mcmf',
    events: cloneEvents(DEFAULT_EVENTS),
    overrides: {
      weatherOverride: null,
      jhClosedOverride: null,
      nongyeClosedOverride: false,
      fieldVerifiedOnly: false,
    },
    suite: null,
    showcase: null,
    sensitivity: null,
  };

  const liveTx = new LiveTransactionManager();

  function recomputeSuite() {
    state.suite = runThreeStrategySuite({
      seed: state.seed,
      totalParties: state.totalParties,
      objectiveId: state.objectiveId,
      events: state.events,
      overrides: state.overrides,
    });
    const env1840 = getEnvAtTime(18 * 3600 + 40 * 60, state.events, state.overrides);
    state.showcase = buildShowcaseSwapSnapshot(env1840.weather, env1840.netState.jhClosed);
    state.sensitivity = null;
    return buildSummaryPayload();
  }

  function compactSimResult(sim) {
    return {
      meta: sim.meta,
      kpis: sim.kpis,
      merchantLoadState: sim.merchantLoadState,
      timelineSeries: sim.timelineSeries,
      checkpoints: sim.checkpoints,
      ledgerCount: sim.ledger.length,
    };
  }

  function buildSummaryPayload() {
    if (!state.suite) recomputeSuite();
    return {
      config: {
        seed: state.seed,
        totalParties: state.totalParties,
        objectiveId: state.objectiveId,
        strategyId: state.strategyId,
        events: state.events,
        overrides: state.overrides,
      },
      suite: {
        demandCount: state.suite.demandCount,
        deltas: state.suite.deltas,
        baseline: compactSimResult(state.suite.baseline),
        greedy: compactSimResult(state.suite.greedy),
        mcmf: compactSimResult(state.suite.mcmf),
      },
      showcase: state.showcase,
      liveStock: liveTx.getStockSummary(),
    };
  }

  function dispatch(action, payload = {}) {
    switch (action) {
      case 'INIT':
      case 'SET_CONFIG': {
        if (payload.seed != null) state.seed = Number(payload.seed) || 20261206;
        if (payload.totalParties != null) state.totalParties = Number(payload.totalParties) || 240;
        if (payload.objectiveId) state.objectiveId = payload.objectiveId;
        if (payload.strategyId) state.strategyId = payload.strategyId;
        if (payload.events) state.events = cloneEvents(payload.events);
        if (payload.overrides) state.overrides = { ...state.overrides, ...payload.overrides };
        liveTx.bumpNetworkVersion();
        return recomputeSuite();
      }

      case 'GET_SWAP_SHOWCASE': {
        const weather = payload.weather || 'drizzle';
        const jhClosed = payload.jhClosed ?? true;
        state.showcase = buildShowcaseSwapSnapshot(weather, jhClosed);
        return state.showcase;
      }

      case 'RUN_COUNTERFACTUAL': {
        const weather = payload.weather || state.showcase?.weather || 'drizzle';
        const jhClosed = payload.jhClosed ?? state.showcase?.netState?.jhClosed ?? true;
        const snap = buildShowcaseSwapSnapshot(weather, jhClosed);
        state.showcase = snap;
        const cf = runCounterfactualCase(
          snap,
          payload.forcedPartyId || 'G_SHOW_A',
          payload.forcedStoreId || 'S03',
        );
        return { showcase: snap, counterfactual: cf };
      }

      case 'GET_SENSITIVITY': {
        if (!state.sensitivity || payload.force) {
          state.sensitivity = runSensitivityMatrix({
            seed: state.seed,
            totalParties: Math.min(state.totalParties, 180),
            events: state.events,
          });
        }
        return state.sensitivity;
      }

      case 'QUERY_LEDGER': {
        if (!state.suite) recomputeSuite();
        const strat = payload.strategyId || state.strategyId || 'mcmf';
        const sim = state.suite[strat] || state.suite.mcmf;
        let rows = sim.ledger;
        if (payload.filter === 'diverted') rows = rows.filter((r) => r.diverted && r.status === 'seated');
        else if (payload.filter === 'abandoned') rows = rows.filter((r) => r.status === 'abandoned');
        else if (payload.filter === 'ontime') rows = rows.filter((r) => r.onTime);
        else if (payload.filter === 'late') rows = rows.filter((r) => r.status === 'seated' && !r.onTime);
        else if (payload.filter === 'jhClosure') rows = rows.filter((r) => r.eventTags.some((t) => t.includes('jhClosure')));
        else if (payload.filter === 'nightRelay') rows = rows.filter((r) => r.targetStoreId === 'S08' || r.firstTicketSec >= 21 * 3600 + 15 * 60);

        if (payload.search) {
          const q = String(payload.search).trim().toLowerCase();
          rows = rows.filter(
            (r) =>
              r.partyId.toLowerCase().includes(q) ||
              r.originStoreName.toLowerCase().includes(q) ||
              (r.targetStoreName || '').toLowerCase().includes(q),
          );
        }
        const limit = payload.limit ?? 80;
        return {
          totalMatched: rows.length,
          totalAll: sim.ledger.length,
          rows: rows.slice(0, limit),
          digest: sim.meta.digest,
        };
      }

      case 'GET_REPORT_PAYLOAD': {
        if (!state.suite) recomputeSuite();
        if (!state.sensitivity) {
          state.sensitivity = runSensitivityMatrix({
            seed: state.seed,
            totalParties: Math.min(state.totalParties, 180),
            events: state.events,
          });
        }
        return {
          generatedAt: new Date().toISOString(),
          config: {
            seed: state.seed,
            totalParties: state.totalParties,
            objectiveId: state.objectiveId,
            events: state.events,
            overrides: state.overrides,
          },
          suite: {
            deltas: state.suite.deltas,
            baseline: compactSimResult(state.suite.baseline),
            greedy: compactSimResult(state.suite.greedy),
            mcmf: compactSimResult(state.suite.mcmf),
          },
          showcase: state.showcase,
          sensitivity: state.sensitivity,
          sampleLedger: state.suite.mcmf.ledger.slice(0, 60),
          abandonedLedger: state.suite.mcmf.ledger.filter((r) => r.status === 'abandoned').slice(0, 20),
          liveParties: [...liveTx.parties.values()],
        };
      }

      // === C 端事务指令 ===
      case 'LIVE_RESET': {
        liveTx.reset(payload.nowSec);
        return { stock: liveTx.getStockSummary(), networkVersion: liveTx.networkVersion };
      }
      case 'LIVE_CREATE_TICKET': {
        const res = liveTx.createTicket({
          ...payload,
          events: state.events,
          objectiveId: state.objectiveId,
        });
        return { ...res, stock: liveTx.getStockSummary() };
      }
      case 'LIVE_QUOTE': {
        const quote = liveTx.quoteParty(payload.partyId, {
          ...payload,
          events: state.events,
          objectiveId: state.objectiveId,
        });
        return { quote, stock: liveTx.getStockSummary() };
      }
      case 'LIVE_COMMIT_ACCEPT': {
        const res = liveTx.commitAcceptOffer({
          ...payload,
          events: state.events,
          objectiveId: state.objectiveId,
        });
        return { ...res, stock: liveTx.getStockSummary() };
      }
      case 'LIVE_TRIGGER_REROUTE': {
        const res = liveTx.triggerInTransitReroute({
          ...payload,
          events: state.events,
          objectiveId: state.objectiveId,
        });
        return { ...res, stock: liveTx.getStockSummary() };
      }
      case 'LIVE_SET_PREORDER': {
        const party = liveTx.setMockPreorder(payload.partyId, payload.combo);
        return { party, stock: liveTx.getStockSummary() };
      }
      case 'LIVE_COMPLETE_CHECKIN': {
        const res = liveTx.completeCheckIn(payload.partyId, payload.arrivalSec);
        return { ...res, stock: liveTx.getStockSummary() };
      }
      case 'LIVE_SET_STORE_PAUSED': {
        liveTx.setStorePaused(payload.storeId, payload.paused);
        return { stock: liveTx.getStockSummary(), networkVersion: liveTx.networkVersion };
      }
      case 'LIVE_GET_STOCK': {
        return { stock: liveTx.getStockSummary(), networkVersion: liveTx.networkVersion };
      }

      default:
        throw new Error(`未知 Worker 指令: ${action}`);
    }
  }

  return { dispatch, getClockLabel: formatSimClock };
}

// 在 Dedicated Web Worker 上下文中自动挂载消息监听
if (typeof self !== 'undefined' && typeof self.postMessage === 'function' && typeof window === 'undefined') {
  const engine = createOpsEngine();
  self.onmessage = (event) => {
    const { id, seqId, action, payload } = event.data || {};
    try {
      const result = engine.dispatch(action, payload);
      self.postMessage({ id, seqId, ok: true, result });
    } catch (err) {
      self.postMessage({ id, seqId, ok: false, error: err?.message || String(err) });
    }
  };
}
