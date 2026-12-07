import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlan, initial } from '../src/workspace.ts';
import { changeLedger } from '../src/behavioral-ledger.ts';
import { freshPaper, openPaper, closePaper } from '../src/paper.ts';
import {
  collectLanternTelemetry,
  buildCoachTradeSnapshot,
  sanitizeLanternProse,
  inferVisualTopics,
} from '../src/lantern-evidence.ts';
import { tradeBehaviorSnapshot } from '../server/coach-conversation.mjs';

test('collectLanternTelemetry gathers open trades, closed trades, and mindset check-ins without private notes or IDs', () => {
  const plan1 = {
    id: 'plan-secret-1',
    accountId: 'acc-secret-1',
    market: 'SOL-PERP',
    side: 'long' as const,
    entry: 150,
    stop: 145,
    target: 165,
    size: 2,
    leverage: 3,
    rationale: 'PRIVATE RATIONALE DO NOT LEAK',
    committedAt: '2026-12-01T10:00:00Z',
  };
  const plan2 = {
    id: 'plan-secret-2',
    accountId: 'acc-secret-1',
    market: 'BTC-PERP',
    side: 'short' as const,
    entry: 95000,
    stop: 96000,
    target: 92000,
    size: 0.05,
    leverage: 5,
    rationale: 'ANOTHER PRIVATE NOTE',
    committedAt: '2026-12-01T10:05:00Z',
  };

  let paper = freshPaper();
  let w = addPlan(addPlan(initial(), plan1), plan2);
  const checked = changeLedger(
    { ...w, version: 1, paper },
    {
      type: 'check-in',
      id: 'ci-1',
      at: '2026-12-01T10:10:00Z',
      value: { stress: 8, energy: 4, confidence: 6, note: 'PRIVATE MOOD NOTE' },
    }
  );
  w = { ...w, behavioral: checked.behavioral };

  paper = openPaper(paper, w.rules, plan1, 150, 'pos-1', '2026-12-01T10:15:00Z', true);
  paper = closePaper(paper, 'pos-1', 158, 2, '2026-12-01T10:20:00Z', 'manual');
  paper = openPaper(paper, w.rules, plan2, 95000, 'pos-2', '2026-12-01T10:25:00Z', true);

  const telemetry = collectLanternTelemetry(w, paper);
  assert.equal(telemetry.openCount, 1);
  assert.equal(telemetry.openTrades[0].market, 'BTC-PERP');
  assert.equal(telemetry.openTrades[0].entry, 95000);
  assert.equal(telemetry.closedCount, 1);
  assert.equal(telemetry.closedTrades[0].entry, 150);
  assert.equal(telemetry.closedTrades[0].exit, 158);
  assert.equal(telemetry.closedTrades[0].pnl, 16);
  assert.equal(telemetry.wins, 1);
  assert.equal(telemetry.behavior.totalCheckIns, 1);
  assert.equal(telemetry.behavior.avgStress, 8);
  assert.equal(telemetry.behavior.highStressCount, 1);

  const snapshot = buildCoachTradeSnapshot(telemetry);
  const serialized = JSON.stringify(snapshot);
  assert.doesNotMatch(serialized, /PRIVATE RATIONALE/);
  assert.doesNotMatch(serialized, /PRIVATE MOOD NOTE/);
  assert.doesNotMatch(serialized, /plan-secret/);
  assert.doesNotMatch(serialized, /acc-secret/);

  const validated = tradeBehaviorSnapshot(snapshot);
  assert.ok(validated);
  assert.equal(validated.openCount, 1);
  assert.equal(validated.closedCount, 1);
  assert.equal(validated.closedTrades[0].exit, 158);
  assert.equal(validated.behavior.avgStress, 8);
});

test('sanitizeLanternProse removes raw asterisks and markdown noise', () => {
  const dirty = '### **Open Trades**\n* **SOL-PERP:** *Entered* at $150\n* Closed at $158';
  const cleaned = sanitizeLanternProse(dirty);
  assert.equal(cleaned.includes('*'), false);
  assert.equal(cleaned.includes('#'), false);
  assert.match(cleaned, /Open Trades/);
  assert.match(cleaned, /• SOL-PERP: Entered at \$150/);
});

test('inferVisualTopics adapts illustrations to user prompt intent', () => {
  assert.deepEqual(inferVisualTopics('Show my open and closed trade P&L'), ['trades']);
  assert.deepEqual(inferVisualTopics('How is my stress and mindset behavior?'), ['behavior']);
  assert.deepEqual(inferVisualTopics('How am I following plan rules and sizing?'), ['adherence']);
});
