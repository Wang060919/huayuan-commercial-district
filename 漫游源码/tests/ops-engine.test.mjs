import assert from 'node:assert/strict';
import test from 'node:test';
import { buildShowcaseSwapSnapshot, runCounterfactualCase } from '../src/ops/matching.js';
import { EDGE_MAP, groundYAt, isEdgeOpen, NETWORK_EDGES, NETWORK_NODES } from '../src/ops/network.js';
import { buildRoutePolyline3D, findBestRoute } from '../src/ops/routing.js';
import { ANCHORS, DEFAULT_EVENTS, getStoreSchedule, STORES, STORE_MAP } from '../src/ops/scenarios.js';
import { getEnvAtTime, runSensitivityMatrix, runThreeStrategySuite } from '../src/ops/simulation.js';
import { createOpsEngine } from '../src/ops/worker.js';

const seed = 20261206;

test('scenario has 14 mapped anchors and 12 stores with valid opening intervals', () => {
  assert.equal(ANCHORS.length, 14);
  assert.equal(STORES.length, 12);
  const entities = [...ANCHORS, ...STORES];
  assert.equal(new Set(entities.map(({ id }) => id)).size, entities.length);
  for (const { id, x, z, layer } of entities) {
    assert.ok(Number.isFinite(x) && Math.abs(x) <= 375, id);
    assert.ok(Number.isFinite(z) && Math.abs(z) <= 955, id);
    assert.ok(['L0', 'B1'].includes(layer), id);
  }
  for (const store of STORES) {
    assert.ok(ANCHORS.some(({ id }) => id === store.anchorId), store.id);
    assert.ok(NETWORK_NODES[store.nodeId], store.id);
    const { openStartSec, lastCallSec, closeSec } = getStoreSchedule(store);
    assert.ok(0 <= openStartSec && openStartSec < lastCallSec && lastCallSec <= closeSec && closeSec <= 86400, store.id);
  }
});

test('default three-strategy suite is deterministic and on-time rates are ordered', () => {
  const options = { seed, totalParties: 240 };
  const actual = runThreeStrategySuite(options);
  const repeated = runThreeStrategySuite(options);
  for (const id of ['baseline', 'greedy', 'mcmf']) {
    assert.ok(actual[id].meta.digest);
    assert.equal(actual[id].meta.digest, repeated[id].meta.digest);
  }
  assert.ok(actual.mcmf.kpis.onTimeRate >= actual.greedy.kpis.onTimeRate);
  assert.ok(actual.greedy.kpis.onTimeRate >= actual.baseline.kpis.onTimeRate);
});

test('18:50 closure blocks J/H edges and the Nongye crossing stays at ground level', () => {
  const closeSec = 18 * 3600 + 50 * 60;
  const before = getEnvAtTime(closeSec - 1, DEFAULT_EVENTS);
  const after = getEnvAtTime(closeSec, DEFAULT_EVENTS);
  assert.equal(before.netState.jhClosed, false);
  assert.equal(after.netState.jhClosed, true);
  const jhEdges = NETWORK_EDGES.filter((edge) => edge.id.startsWith('E_JH_') || edge.closeableBy === 'jhClosure');
  assert.equal(jhEdges.length, 6);
  assert.ok(jhEdges.every((edge) => isEdgeOpen(edge, before.netState) && !isEdgeOpen(edge, after.netState)));

  const options = { fromNodeId: 'A07W', toNodeId: 'A07E' };
  const sheltered = findBestRoute({ ...options, ...before, maxOutdoorSec: 0 });
  assert.ok(sheltered.feasible);
  assert.ok(sheltered.edges.includes('E_JH_CORRIDOR_B1_F'));
  const closed = findBestRoute({ ...options, ...after, maxOutdoorSec: 0 });
  assert.equal(closed.feasible, false);
  const detour = findBestRoute({ ...options, ...after });
  assert.ok(detour.feasible);
  assert.ok(detour.edges.every((id) => !jhEdges.includes(EDGE_MAP[id])));

  const viaduct = findBestRoute({ fromNodeId: 'A11', toNodeId: 'A11E', ...after });
  assert.ok(viaduct.feasible);
  assert.deepEqual(viaduct.edges, ['E_A11_CROSS_L0_F']);
  const points = buildRoutePolyline3D(viaduct);
  assert.ok(points.length > 2);
  for (const { x, y, z, layer } of points) {
    assert.equal(layer, 'L0');
    assert.equal(y, groundYAt(x, z, 'L0'));
    assert.ok(y + 3.8 < 7.15, 'street guide eye must also stay below the viaduct deck');
  }
});

test('forcing G_SHOW_A into S03 lowers the on-time result of the showcase', () => {
  const showcase = buildShowcaseSwapSnapshot('drizzle', true);
  assert.equal(showcase.weather, 'drizzle');
  assert.equal(showcase.netState.jhClosed, true);
  const result = runCounterfactualCase(showcase, 'G_SHOW_A', 'S03');
  assert.ok(result.deltaOnTime < 0);
});

test('sensitivity matrix returns all calibrated values with finite on-time rates', () => {
  const rows = runSensitivityMatrix({ seed, totalParties: 180 });
  assert.deepEqual(rows.filter(({ group }) => group === 'willingRate').map(({ param }) => param), [0, 0.2, 0.4, 0.6]);
  assert.deepEqual(rows.filter(({ group }) => group === 'rainTolerance').map(({ param }) => param), [0, 0.5, 1]);
  assert.deepEqual(rows.filter(({ group }) => group === 'turnover').map(({ param }) => param), [0.8, 1, 1.2]);
  assert.equal(rows.length, 10);
  for (const row of rows) {
    for (const rate of [row.baselineRate, row.greedyRate, row.mcmfRate]) {
      assert.ok(Number.isFinite(rate) && rate >= 0 && rate <= 1, row.label);
    }
    assert.ok(Number.isFinite(row.deltaGreedyPp) && Number.isFinite(row.deltaBasePp), row.label);
  }
});

test('live ticket, quote, lock, reroute, preorder and check-in maintain a single reservation', () => {
  const engine = createOpsEngine();
  const nowSec = 18 * 3600 + 35 * 60;
  const context = { ...getEnvAtTime(nowSec, DEFAULT_EVENTS), nowSec };
  const created = engine.dispatch('LIVE_CREATE_TICKET', { ...context, originStoreId: 'S05', size: 2 });
  const { id: partyId, currentNodeId } = created.party;
  assert.equal(created.party.status, 'waiting_origin');
  assert.equal(created.party.originHoldActive, true);
  const { quote } = engine.dispatch('LIVE_QUOTE', { ...context, partyId });
  const offer = quote.offers[0];
  assert.ok(offer.route.edges.length > 0);
  const lockRequest = { ...context, partyId, offer, networkVersion: quote.networkVersion };
  const locked = engine.dispatch('LIVE_COMMIT_ACCEPT', lockRequest);
  assert.ok(locked.ok);
  assert.equal(locked.party.status, 'walking');
  assert.equal(locked.party.originHoldActive, false);
  assert.equal(locked.stock[offer.storeId].locked, 1);
  assert.ok(engine.dispatch('LIVE_COMMIT_ACCEPT', lockRequest).idempotent);

  const edgeId = offer.route.edges[0];
  const transitState = { currentNodeId, edgeId, currentEdgeId: edgeId, edgeProgressM: 1, walkedMeters: 1 };
  const rerouteContext = getEnvAtTime(nowSec + 1, DEFAULT_EVENTS, { jhClosedOverride: true });
  const rerouted = engine.dispatch('LIVE_TRIGGER_REROUTE', { ...rerouteContext, nowSec: nowSec + 1, partyId, transitState });
  assert.equal(rerouted.party.status, 'reroute_needed');
  assert.equal(rerouted.stock[offer.storeId].locked, 1);
  const replacement = rerouted.quote.offers.find((candidate) => candidate.storeId !== offer.storeId);
  assert.ok(replacement);
  assert.ok(replacement.route.edges.every((id) => isEdgeOpen(EDGE_MAP[id], rerouteContext.netState)));
  const transferred = engine.dispatch('LIVE_COMMIT_ACCEPT', {
    ...rerouteContext, nowSec: nowSec + 1, partyId, offer: replacement, networkVersion: rerouted.quote.networkVersion,
  });
  assert.ok(transferred.ok);
  assert.equal(transferred.stock[offer.storeId].locked, 0);
  assert.equal(transferred.stock[replacement.storeId].locked, 1);

  const combo = STORE_MAP[replacement.storeId].preorderCombos[0];
  const preorder = engine.dispatch('LIVE_SET_PREORDER', { partyId, combo }).party.preorder;
  assert.equal(preorder.comboId, combo.id);
  assert.equal(preorder.tokenId, replacement.tokenId);
  assert.equal(preorder.noPayment, true);

  const checkin = engine.dispatch('LIVE_COMPLETE_CHECKIN', { partyId, arrivalSec: replacement.seatSec });
  assert.ok(checkin.ok);
  assert.equal(checkin.idempotent, false);
  assert.equal(checkin.party.status, 'seated');
  assert.equal(checkin.stock[replacement.storeId].locked, 0);
  assert.equal(checkin.stock[replacement.storeId].divertedInConfirmed, 1);
  const repeated = engine.dispatch('LIVE_COMPLETE_CHECKIN', { partyId, arrivalSec: replacement.seatSec + 10 });
  assert.ok(repeated.ok && repeated.idempotent);
  assert.equal(repeated.party.checkedInAtSec, replacement.seatSec);
  assert.deepEqual(repeated.stock, checkin.stock);
  assert.equal(repeated.party.history.filter(({ action }) => action === 'CHECKIN_SEATED').length, 1);
});
