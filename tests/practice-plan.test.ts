import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyJournal, appendPlan, tradeMutation } from '../src/account-transactions.ts';
import { plannedMetrics } from '../src/commit-model.ts';
import { practiceGuard, practicePlan } from '../src/practice-plan.ts';
import { reports, initial, summary } from '../src/workspace.ts';

const now = Date.parse('2026-12-06T01:00:00Z');

test('guided setup has $3 risk, $9 reward, and Strict rejects the oversized example', () => {
  const plan = practicePlan('practice', now);
  assert.doesNotThrow(() => appendPlan(emptyJournal(), plan));
  assert.deepEqual(plannedMetrics(plan), { risk: 3, reward: 9, ratio: 3 });
  const guard = practiceGuard();
  assert.equal(guard.allowed, false);
  assert.deepEqual(guard.violations, ['Risk limit']);
});

test('practice stop records evidence and leaves another position in the same market open', () => {
  const start = Date.now();
  const plan = practicePlan('practice', start);
  const other = practicePlan('other', start);
  const rules = initial().rules;
  let j = appendPlan(appendPlan(emptyJournal(), plan), other);
  for (const id of ['practice', 'other']) {
    j = tradeMutation(j, {
      type: 'open', planId: id, id, price: 150, at: new Date(start - 1000).toISOString(),
      rules, ack: true, recovery: false,
    });
  }
  j = tradeMutation(j, {
    type: 'tick', market: 'SOL-PERP', positionId: 'practice', price: 147, at: new Date(start).toISOString(),
  });
  assert.equal(j.paper.positions.find((p) => p.id === 'other')?.status, 'open');
  assert.equal(j.executions[0].exitEvidence, 'stop');
  assert.equal(j.executions[0].pnl, -3);
  const workspace = { ...initial(), ...j, recovery: initial().recovery };
  assert.equal(reports(workspace)[0].result?.verdict, 'adherent');
  const unplanned = { ...j.executions[0], id: 'unplanned', planId: undefined, matchOverride: null };
  assert.equal(summary({ ...workspace, executions: [...j.executions, unplanned] }).score, 50);
});
