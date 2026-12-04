import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeJournal } from '../src/account-codec.ts';
import { emptyJournal, snapshot, transact, type AccountRow } from '../src/account-transactions.ts';
import { changeLedger, csvCell, getBehavior, memorySummary, recordTransitions, timeline } from '../src/behavioral-ledger.ts';
import { importExternal } from '../src/intelligence.ts';
import { initial } from '../src/workspace.ts';

const at = '2026-11-22T10:00:00Z';
const mindset = { stress: 8, energy: 2, confidence: 5, note: 'private reflection' };
const check = { type: 'check-in', value: mindset, id: 'check', at } as const;

test('older journals open with empty behavior and private check-ins require explicit memory consent', () => {
  const empty = decodeJournal(emptyJournal());
  assert.equal(empty.behavioral, undefined);
  const active = changeLedger(empty, { type: 'start', id: 'session', at });
  const checked = changeLedger(active, check);
  assert.deepEqual(changeLedger(checked, check), checked);
  assert.equal(getBehavior(checked).checkIns[0].sessionId, 'session');
  assert.throws(() => changeLedger(checked, { type: 'start', id: 'other', at }), /active session/);
  assert.deepEqual(memorySummary(checked), {});
  const consented = changeLedger(checked, { type: 'memory', enabled: true });
  assert.deepEqual(memorySummary(consented), { mindsetCheckIns: 1, highStressCheckIns: 1, lowEnergyCheckIns: 1 });
  assert.equal(snapshot(decodeJournal(JSON.parse(JSON.stringify(consented)))), snapshot(consented));
  const deleted = changeLedger({ ...consented, coaching: { key: 'x', text: 'some review', at } }, { type: 'delete-check-in', id: 'check' });
  assert.equal(deleted.coaching, undefined);
  assert.equal(getBehavior(deleted).checkIns.length, 0);
  assert.equal(timeline(deleted).some(x => x.kind === 'mindset'), false);
  assert.equal(getBehavior(changeLedger(deleted, { type: 'clear-reflections' })).memory, false);
});

test('import corrections retain original values, support reimport, and reject stale edits', () => {
  const raw = [{ id: 'id', source: 'metatrader', accountId: 'account', market: 'SOL', side: 'long', openedAt: at,
    closedAt: '2026-11-22T10:05:00Z', entry: 50, exit: 48, size: 1, pnl: -2 }];
  const imported = importExternal(initial(), raw);
  const j = { ...emptyJournal(), executions: imported.executions };
  const action = { type: 'correct', id: 'fix', at, field: 'entry', tradeId: j.executions[0].id, expected: 50, value: 51, reason: 'Broker statement' } as const;
  const updated = changeLedger(j, action);
  assert.equal(updated.executions[0].entry, 51);
  assert.equal(getBehavior(updated).corrections[0].before, 50);
  assert.deepEqual(importExternal({ ...initial(), ...updated }, raw).executions, updated.executions);
  assert.throws(() => changeLedger(updated, { ...action, id: 'stale' }), /another device/);
  assert.equal(timeline(updated).find(x => x.id === 'correction:fix')?.detail, '50 → 51 · Broker statement');
});

test('revision retries retain concurrent journal actions and record a recovery transition once', async () => {
  let row: AccountRow = { revision: '0', payload: emptyJournal() };
  let collision = true;
  const saved = await transact({
    read: async () => row,
    write: async (payload, expected) => {
      if (collision) {
        collision = false;
        row = { revision: '1', payload: changeLedger(row.payload, check) };
      }
      if (row.revision !== expected) return null;
      row = { revision: '2', payload: decodeJournal(JSON.parse(JSON.stringify(payload))) };
      return row;
    },
  }, 'operation', j => recordTransitions(j, { ...j, recovery: { active: true, notes: '' } }, 'event', at), async () => {});
  assert.equal(getBehavior(saved.payload).checkIns.length, 1);
  assert.equal(getBehavior(saved.payload).events.length, 1);
});

test('spreadsheet exports escape formulas and delimiters', () => {
  assert.equal(csvCell(' =SUM(A1)'), '"\' =SUM(A1)"');
  assert.equal(csvCell('a,"b"'), '"a,""b"""');
});
