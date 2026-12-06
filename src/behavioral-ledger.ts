import type { Journal } from './account-transactions.ts';
import { matchPlans, type Execution } from './engine.ts';
import { canonical } from './journal-sync.ts';
import {validateGoals,updateGoals,type PersonalGoal,type GoalAction} from './components/personal-goals.ts';
import { evictedReviews, clearCoachNotes, remapCoachNotes } from './components/discipline-evidence.ts';

export type RecordKind = 'trade' | 'plan' | 'guard' | 'behavior' | 'coaching' | 'recovery' | 'session' | 'mindset' | 'account' | 'goal' | 'correction';
type TimelineEntry = { id: string; at: string; kind: RecordKind; title: string; detail: string; data?: object };
export type Mindset = { stress: number; energy: number; confidence: number; note: string };
export type Note = { text: string; bookmarked: boolean; archived: boolean };
const correctionFields = ['entry', 'size', 'leverage', 'exit', 'reportedStop', 'pnl', 'fees', 'funding'] as const;
export type CorrectionField = typeof correctionFields[number];
export { correctionFields };
type Correction = { id: string; at: string; tradeId: string; field: CorrectionField; before: number | null; after: number; reason: string };
type SessionRecord = { id: string; at: string; endedAt?: string };
type CheckIn = Mindset & { id: string; at: string; sessionId?: string };
export type BehavioralLedger = {
  goals?: PersonalGoal[];
  sessions: SessionRecord[];
  checkIns: CheckIn[];
  notes: Record<string, Note>;
  corrections: Correction[];
  events: TimelineEntry[];
  memory: boolean;
};

export const emptyBehavior = (): BehavioralLedger => ({
  sessions: [], checkIns: [], notes: {}, corrections: [], events: [], memory: false,
});

const validDate = (at: unknown) => typeof at === 'string' && Number.isFinite(Date.parse(at));
const validText = (value: unknown, max: number) => typeof value === 'string' && value.length <= max;
const validId = (value: unknown) => typeof value === 'string' && value.length > 0 && value.length <= 4096;
const validMindset = (x: Mindset) =>
  [x.stress, x.energy, x.confidence].every(n => Number.isInteger(n) && n >= 0 && n <= 10) && validText(x.note, 1000);
function validCorrectionValue(field: CorrectionField, value: number) {
  return Number.isFinite(value) && (['pnl', 'fees', 'funding'].includes(field) || value > 0);
}

export function decodeBehavior(value: unknown): BehavioralLedger {
  const b = value as BehavioralLedger;
  if (!b || typeof b.memory !== 'boolean' || (b.goals!==undefined&&!validateGoals(b.goals)) ||
    !Array.isArray(b.sessions) || !Array.isArray(b.checkIns) || !Array.isArray(b.corrections) || !Array.isArray(b.events) ||
    !b.notes || typeof b.notes !== 'object' || Array.isArray(b.notes) ||
    b.sessions.some(s => !s || !validId(s.id) || !validDate(s.at) ||
      (s.endedAt !== undefined && (!validDate(s.endedAt) || Date.parse(s.endedAt) < Date.parse(s.at)))) ||
    b.sessions.filter(s => !s.endedAt).length > 1 ||
    b.checkIns.some(x => !x || !validId(x.id) || !validDate(x.at) || !validMindset(x) ||
      (x.sessionId !== undefined && !b.sessions.some(s => s.id === x.sessionId))) ||
    b.corrections.some(c => !c || !validId(c.id) || !validId(c.tradeId) || !validDate(c.at) ||
      !correctionFields.includes(c.field) || !validCorrectionValue(c.field, c.after) ||
      (c.before !== null && !Number.isFinite(c.before)) || !validText(c.reason, 500) || !c.reason.trim()) ||
    b.events.some(e => !e || !validId(e.id) || !validDate(e.at) ||
      !['guard', 'recovery', 'account', 'coaching'].includes(e.kind) || !validText(e.title, 200) || !validText(e.detail, e.kind === 'coaching' ? 8000 : 4000)) ||
    Object.values(b.notes).some(n => !n || !validText(n.text, 1000) || typeof n.bookmarked !== 'boolean' || typeof n.archived !== 'boolean') ||
    [b.sessions, b.checkIns, b.corrections, b.events].some(list => new Set(list.map(x => x.id)).size !== list.length)) {
    throw Error('Invalid Behavioral Ledger');
  }
  return b;
}

export const getBehavior = (j: { behavioral?: BehavioralLedger }) => j.behavioral ?? emptyBehavior();
export const blankNote: Note = { text: '', archived: false, bookmarked: false };

export type LedgerAction =
  | { type: 'start' | 'end'; id: string; at: string }
  | { type: 'check-in'; id: string; at: string; value: Mindset }
  | { type: 'edit-check-in'; id: string; expected: Mindset; value: Mindset }
  | { type: 'delete-check-in'; id: string }
  | { type: 'note'; id: string; expected: Note; value: Note }
  | { type: 'correct'; id: string; at: string; tradeId: string; field: CorrectionField; expected: number | null; value: number; reason: string }
  | { type: 'memory'; enabled: boolean }
  | { type: 'clear-reflections' }
  | GoalAction;

function withoutCoachHistory(b: BehavioralLedger): BehavioralLedger {
  return { ...b, notes: clearCoachNotes(b.notes), events: b.events.filter(e => e.kind !== "coaching") };
}

export function changeLedger(j: Journal, action: LedgerAction): Journal {
  const b = getBehavior(j);
  switch (action.type) {
    case 'goal-create': case 'goal-update': case 'goal-delete': {
      const notes={...b.notes};
      if(action.type==='goal-delete')for(const k of Object.keys(notes))if(k.startsWith(`goal:${action.id}:`))delete notes[k];
      return {...j,behavioral:{...b,notes,goals:updateGoals(b.goals??[],action)}};
    }
    case 'start':
      if (b.sessions.some(s => s.id === action.id)) return j;
      if (b.sessions.some(s => !s.endedAt)) throw Error('End the active session before starting another.');
      return { ...j, behavioral: { ...b, sessions: [...b.sessions, { id: action.id, at: action.at }] } };
    case 'end': {
      const session = b.sessions.find(s => s.id === action.id);
      if (!session || session.endedAt) return j;
      const endedAt = new Date(Math.max(Date.parse(session.at), Date.parse(action.at))).toISOString();
      return { ...j, behavioral: { ...b, sessions: b.sessions.map(s => s === session ? { ...s, endedAt } : s) } };
    }
    case 'check-in': {
      if (!validMindset(action.value)) throw Error('Enter ratings from 0 to 10 and a note of up to 1,000 characters.');
      if (b.checkIns.some(x => x.id === action.id)) return j;
      const session = b.sessions.find(s => !s.endedAt && Date.parse(s.at) <= Date.parse(action.at));
      const checkIn = { ...action.value, id: action.id, at: action.at, sessionId: session?.id };
      return { ...j, behavioral: { ...b, checkIns: [...b.checkIns, checkIn] } };
    }
    case 'edit-check-in': {
      const entry = b.checkIns.find(x => x.id === action.id);
      if (!entry) throw Error('This check-in was deleted.');
      const { stress, energy, confidence, note } = entry;
      if (canonical({ stress, energy, confidence, note }) !== canonical(action.expected)) throw Error('This check-in changed on another device.');
      if (!validMindset(action.value)) throw Error('Enter ratings from 0 to 10 and a note of up to 1,000 characters.');
      return { ...j, coaching: undefined, behavioral: { ...withoutCoachHistory(b), checkIns: b.checkIns.map(x => x === entry ? { ...entry, ...action.value } : x) } };
    }
    case 'delete-check-in': {
      const notes = clearCoachNotes(b.notes);
      delete notes['mindset:' + action.id];
      return { ...j, coaching: undefined, behavioral: { ...withoutCoachHistory(b), notes, checkIns: b.checkIns.filter(x => x.id !== action.id) } };
    }
    case 'note': {
      const current = Object.hasOwn(b.notes, action.id) ? b.notes[action.id] : blankNote;
      if (canonical(current) !== canonical(action.expected)) throw Error('This annotation changed on another device. Review it and retry.');
      if (!validText(action.value.text, 1000)) throw Error('Use up to 1,000 characters.');
      if (action.id.startsWith('mindset:') && !b.checkIns.some(x => 'mindset:' + x.id === action.id)) throw Error('This check-in was deleted.');
      if(action.id.startsWith('goal:')&&action.id!=='goal:profile'&&!(b.goals??[]).some(g=>g.history.some((_,i)=>action.id===`goal:${g.id}:${i}`)))throw Error('This goal record was deleted.');
      const notes = { ...b.notes, [action.id]: action.value };
      if (canonical(action.value) === canonical(blankNote)) delete notes[action.id];
      return { ...j, behavioral: { ...b, notes } };
    }
    case 'correct': {
      const trade = j.executions.find(e => e.id === action.tradeId);
      if (!trade || trade.source === 'simulation') throw Error('Corrections apply to imported executions.');
      if (b.corrections.some(c => c.id === action.id)) return j;
      const before = trade[action.field] ?? null;
      if (before !== action.expected) throw Error('This value changed on another device. Review it and retry.');
      const reason = action.reason.trim();
      if (!correctionFields.includes(action.field) || !validCorrectionValue(action.field, action.value) ||
          !reason || reason.length > 500 || before === action.value) throw Error('Enter a changed value and a correction reason.');
      const correction = { id: action.id, at: action.at, tradeId: trade.id, field: action.field, before, after: action.value, reason };
      return { ...j, executions: j.executions.map(e => e === trade ? { ...e, [action.field]: action.value } : e),
        behavioral: { ...b, corrections: [...b.corrections, correction] } };
    }
    case 'memory':
      return { ...j, coaching: action.enabled ? j.coaching : undefined, behavioral: { ...(action.enabled ? b : withoutCoachHistory(b)), memory: action.enabled } };
    case 'clear-reflections':
      return { ...j, coaching: undefined, recovery: j.recovery ? { ...j.recovery, notes: '' } : undefined,
        behavioral: { ...withoutCoachHistory(b), memory: false, checkIns: [], notes: {}, goals: [] } };
  }
}

// Record transitions in the same transaction as the app action that produced them.
export function recordTransitions(before: Journal, after: Journal, id: string, at: string): Journal {
  const events: TimelineEntry[] = [];
  for (const d of after.guardState?.decisions ?? []) {
    if (!(before.guardState?.decisions ?? []).some(prior => prior.id === d.id)) {
      events.push({ id: 'guard:' + d.id, at: d.at, kind: 'guard', title: 'Guard entry ' + d.outcome, detail: d.warnings.join(', ').slice(0, 4000), data: d });
    }
  }
  if (before.recovery?.active !== after.recovery?.active && (before.recovery?.active || after.recovery?.active)) {
    events.push({ id: 'recovery:' + id, at, kind: 'recovery', title: after.recovery?.active ? 'Recovery started' : 'Recovery ended', detail: 'Eclipse' });
  }
  const imported = after.executions.filter(e => e.source !== 'simulation' && !before.executions.some(old => old.id === e.id));
  if (imported.length) events.push({ id: 'account:' + id, at, kind: 'account', title: 'Executions imported', detail: `${imported.length} executions · ${[...new Set(imported.map(e => e.source))].join(', ')}` });
  const behavioral = getBehavior(after);
  const retained = after.coaching ? behavioral.events : behavioral.events.filter(e => e.kind !== "coaching");
  const archive = evictedReviews(before.coaching, after.coaching).filter(e => !retained.some(r => r.id === e.id));
  const notes = remapCoachNotes(behavioral.notes, before.coaching, after.coaching);
  if (!events.length && !archive.length && retained.length === behavioral.events.length && canonical(notes) === canonical(behavioral.notes)) return after;
  return { ...after, behavioral: { ...behavioral, notes, events: [...retained, ...events, ...archive] } };
}

export function originalImport(trade: Execution, behavioral?: BehavioralLedger): Execution {
  const original = { ...trade };
  for (const change of (behavioral?.corrections ?? []).slice().reverse()) {
    if (change.tradeId !== trade.id) continue;
    if (change.before === null) delete original[change.field];
    else original[change.field] = change.before;
  }
  return original;
}

export function timeline(j: Journal, goal = ''): TimelineEntry[] {
  const b = getBehavior(j);
  const rows: TimelineEntry[] = [...b.events];
  for (const p of j.plans) {
    rows.push({ id: 'plan:' + p.id, at: p.committedAt, kind: 'plan', title: p.market + (p.draft ? ' draft' : ' commitment'), detail: p.rationale, data: p });
    if (p.cancelledAt) rows.push({ id: 'cancel:' + p.id, at: p.cancelledAt, kind: 'behavior', title: p.market + ' plan cancelled', detail: p.rationale });
  }
  const lastClosed = j.executions.filter(e => e.closedAt).sort((a, b) => Date.parse(b.closedAt!) - Date.parse(a.closedAt!));
  for (const e of j.executions) {
    const match = matchPlans(e, j.plans);
    const p = match.status === 'matched' ? j.plans.find(plan => plan.id === match.candidates[0]) : undefined;
    rows.push({ id: 'trade:' + e.id, at: e.closedAt ?? e.openedAt, kind: 'trade', title: e.market + ' ' + e.side, detail: `${e.source} · ${match.status}`, data: e });
    const delta = p ? [
      e.leverage && e.leverage > p.leverage ? `Leverage ${p.leverage} → ${e.leverage}` : '',
      e.reportedStop && e.reportedStop !== p.stop ? `Reported stop ${p.stop} → ${e.reportedStop}` : '',
      Math.abs(e.size - p.size) / p.size > (j.reviewSettings?.tolerancePct ?? 0.5) / 100 ? `Size ${p.size} → ${e.size}` : '',
    ].filter(Boolean) : ['No matching commitment (' + match.status + ')'];
    const prior = lastClosed.find(x => x.id !== e.id && x.source === e.source && x.accountId === e.accountId && Date.parse(x.closedAt!) <= Date.parse(e.openedAt));
    if (prior && (prior.pnl ?? 0) < 0) {
      const minutes = (Date.parse(e.openedAt) - Date.parse(prior.closedAt!)) / 60_000;
      if (minutes <= 15) delta.push(`Re-entry ${minutes.toFixed(1)} minutes after a recorded loss`);
    }
    if (delta.length) rows.push({ id: 'deviation:' + e.id, at: e.openedAt, kind: 'behavior', title: e.market + ' execution review', detail: delta.join(' · ') });
    for (const [index, edit] of (e.matchHistory ?? []).entries()) {
      rows.push({ id: `association:${e.id}:${index}`, at: edit.at, kind: 'correction', title: e.market + ' association changed', detail: edit.reason, data: edit });
    }
  }
  const savedGuards = new Set(b.events.filter(e => e.kind === 'guard').map(e => e.id));
  for (const d of j.guardState?.decisions ?? []) {
    if (!savedGuards.has('guard:' + d.id)) rows.push({ id: 'guard:' + d.id, at: d.at, kind: 'guard', title: 'Guard entry ' + d.outcome, detail: d.warnings.join(', '), data: d });
  }
  for (const r of j.guardState?.history ?? []) rows.push({ id: 'rules:' + r.version, at: r.at, kind: 'guard', title: 'Guard rules updated', detail: r.rules.mode, data: r });
  for (const [index, e] of j.paper.events.entries()) rows.push({ id: `paper:${e.position}:${e.at}:${index}`, at: e.at, kind: 'behavior', title: 'Paper position ' + e.kind, detail: `${e.size} at ${e.price}`, data: e });
  const coaching = j.coaching;
  if (coaching) {
    for (const [index, c] of [coaching, ...(coaching.previous ?? [])].entries()) rows.push({ id: `coach:${c.at}:${c.key}:${index}`, at: c.at, kind: 'coaching', title: 'Lantern review', detail: c.text });
  }
  if (j.recovery?.startedAt) rows.push({ id: 'eclipse:' + j.recovery.startedAt, at: j.recovery.startedAt, kind: 'recovery', title: 'Eclipse reflection', detail: j.recovery.notes, data: j.recovery });
  for (const s of b.sessions) {
    rows.push({ id: 'session:' + s.id, at: s.at, kind: 'session', title: 'Session started', detail: '', data: s });
    if (s.endedAt) rows.push({ id: 'end:' + s.id, at: s.endedAt, kind: 'session', title: 'Session ended', detail: '', data: s });
  }
  for (const c of b.checkIns) rows.push({ id: 'mindset:' + c.id, at: c.at, kind: 'mindset', title: 'Voluntary mindset check-in', detail: `Stress ${c.stress}/10 · Energy ${c.energy}/10 · Confidence ${c.confidence}/10${c.note ? ' · ' + c.note : ''}`, data: c });
  for (const c of b.corrections) rows.push({ id: 'correction:' + c.id, at: c.at, kind: 'correction', title: 'Imported ' + c.field + ' corrected', detail: `${c.before ?? 'unrecorded'} → ${c.after} · ${c.reason}`, data: c });
  for(const g of b.goals??[])for(const [i,h] of g.history.entries())rows.push({id:`goal:${g.id}:${i}`,at:h.at,kind:'goal',title:g.title,detail:h.status+(h.reflection?' · '+h.reflection:'')});
  if (goal.trim()) rows.push({ id: 'goal:profile', at: '', kind: 'goal', title: 'Current improvement goal', detail: goal });
  return rows.sort((a, b) => (Date.parse(b.at || '1970-01-01') - Date.parse(a.at || '1970-01-01')) || a.id.localeCompare(b.id));
}

export function memorySummary(j: { behavioral?: BehavioralLedger }) {
  const b = getBehavior(j);
  if (!b.memory) return {};
  return {
    mindsetCheckIns: b.checkIns.length,
    highStressCheckIns: b.checkIns.filter(x => x.stress >= 7).length,
    lowEnergyCheckIns: b.checkIns.filter(x => x.energy <= 3).length,
  };
}

// Neutralize spreadsheet formula prefixes, including prefixes following whitespace.
export function csvCell(value: unknown) {
  const text = String(value ?? '');
  const safe = /^[\s\uFEFF]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}
