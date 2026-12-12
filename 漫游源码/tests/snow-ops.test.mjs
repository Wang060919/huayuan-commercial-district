import assert from 'node:assert/strict';
import test from 'node:test';
import { renderCopilotHtml } from '../src/ops/report.js';
import { findBestRoute } from '../src/ops/routing.js';
import { DEFAULT_EVENTS } from '../src/ops/scenarios.js';
import { getEnvAtTime } from '../src/ops/simulation.js';
import { createOpsEngine } from '../src/ops/worker.js';

test('snow persists across the scheduled drizzle until manual weather is cleared', () => {
  const { timeSec } = DEFAULT_EVENTS.drizzle;
  for (const sec of [timeSec - 1, timeSec, timeSec + 3600]) {
    const env = getEnvAtTime(sec, DEFAULT_EVENTS, { weatherOverride: 'snow' });
    const restored = getEnvAtTime(sec, DEFAULT_EVENTS, { weatherOverride: null });
    assert.equal(env.weather, 'snow');
    assert.equal(restored.weather, sec < timeSec ? 'wet' : 'drizzle');
    assert.deepEqual(env.netState, restored.netState);
  }
});

test('snow applies drizzle walking and exposure limits on the street and permits sheltered routes', () => {
  const crossing = { fromNodeId: 'A11', toNodeId: 'A11E' };
  const snow = findBestRoute({ ...crossing, weather: 'snow' });
  const rain = findBestRoute({ ...crossing, weather: 'drizzle' });
  const wet = findBestRoute({ ...crossing, weather: 'wet' });
  assert.ok(snow.feasible && snow.outdoorSec > 0 && snow.totalSec > wet.totalSec);
  assert.equal(snow.totalSec, rain.totalSec);
  assert.equal(snow.outdoorSec, rain.outdoorSec);
  assert.equal(wet.outdoorSec, 0);
  for (const constraint of [{ zeroOutdoorOnRain: true }, { maxOutdoorSec: snow.outdoorSec - 1 }]) {
    const blocked = findBestRoute({ ...crossing, ...constraint, weather: 'snow' });
    assert.equal(blocked.feasible, false);
    assert.equal(blocked.reasonCode, 'RAIN_LIMIT_EXCEEDED');
    assert.match(blocked.reasonDetail, /雪中露天/);
  }
  const indoor = findBestRoute({ fromNodeId: 'A07W', toNodeId: 'A07E', weather: 'snow', maxOutdoorSec: 0 });
  assert.ok(indoor.feasible && indoor.outdoorSec === 0);
});

test('snow reaches the worker snapshots, operational diagnostics and ledger without relabelling it drizzle', () => {
  const engine = createOpsEngine();
  const summary = engine.dispatch('SET_CONFIG', { totalParties: 48, overrides: { weatherOverride: 'snow' } });
  assert.equal(summary.showcase.weather, 'snow');
  const exclusion = summary.showcase.bExclusions.find((item) => item.storeId === 'S05');
  assert.equal(exclusion.reasonLabel, '雪中露天超限');
  const html = renderCopilotHtml({ summary, strategyId: 'mcmf' });
  assert.match(html, /雪天/);
  assert.doesNotMatch(html, /细雨按露天秒数/);
  const { rows } = engine.dispatch('QUERY_LEDGER');
  assert.ok(rows.length > 0 && rows.every((row) => row.eventTags.includes('snow') && !row.eventTags.includes('drizzle')));
  const rain = engine.dispatch('SET_CONFIG', { overrides: { weatherOverride: 'drizzle' } });
  for (const id of ['baseline', 'greedy', 'mcmf']) {
    assert.equal(summary.suite[id].meta.digest, rain.suite[id].meta.digest);
  }
});
