import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { emptyJournal, tradeMutation } from '../src/account-transactions.ts';
import { directPlan, directAssessment } from '../src/paper.ts';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('direct paper trade opens without Commit and closing refreshes realized balance', () => {
  const j0 = emptyJournal();
  const at1 = '2026-04-01T12:00:00.000Z';
  const id = 'direct-order-1';
  const plan = directPlan({
    id,
    market: 'SOL-PERP',
    side: 'long',
    price: 150,
    size: 2,
    leverage: 2,
    stop: 148,
    target: 156,
    at: at1,
  });
  const check = directAssessment(j0.paper, j0.guardState?.rules ?? {
    mode: 'coach',
    maxRiskPct: 2,
    maxDailyLossPct: 5,
    maxTrades: 5,
    maxLeverage: 5,
    restDays: [],
    cooldownMinutes: 0,
    requirePlan: true,
  }, plan, at1);
  const warnings = [...check.violations, ...check.unknown];
  const j1 = tradeMutation(j0, {
    type: 'direct',
    id,
    market: 'SOL-PERP',
    side: 'long',
    price: 150,
    size: 2,
    leverage: 2,
    stop: 148,
    target: 156,
    at: at1,
    ack: true,
    guardVersion: j0.guardState?.version ?? 0,
    reviewedWarnings: warnings,
  });
  assert.equal(j1.paper.positions.length, 1);
  assert.equal(j1.paper.positions[0].status, 'open');

  const at2 = '2026-04-01T12:05:00.000Z';
  const j2 = tradeMutation(j1, {
    type: 'reduce',
    id,
    price: 155,
    quantity: 'all',
    at: at2,
  });
  assert.equal(j2.paper.positions[0].status, 'closed');
  assert.equal(j2.paper.equity, 1010);
});

test('candlesticks remain colored and visible, balance syncs, hover nav expands, and mobile .cx-m regression is removed', () => {
  const termCss = read('src/components/terminal-layout.css');
  assert.doesNotMatch(termCss, /--chart-bull:\s*var\(--fg\)/);
  assert.match(termCss, /\.terminal-balance-strip/);

  const stylesCss = read('src/styles.css');
  assert.match(stylesCss, /\.workspace-sidebar:hover/);
  assert.match(stylesCss, /--positive:\s*#16a34a/);

  const polishCss = read('src/components/polish.css');
  assert.doesNotMatch(polishCss, /\.cx-m\s*\{\s*font-size:\s*2rem/);

  const balanceCtrl = read('src/components/PaperBalanceControl.tsx');
  assert.match(balanceCtrl, /useEffect\(\(\)\s*=>\s*\{[\s\S]*book\.equity/);

  const terminalTsx = read('src/components/TerminalPage.tsx');
  assert.match(terminalTsx, /inChartBand/);
  assert.match(terminalTsx, /terminal-balance-strip/);
  assert.match(terminalTsx, /Close @ Mark/);
  assert.match(terminalTsx, /cx-details terminal-more/);
});

test('basic entry emotional check-in pop-in modal includes visuals and More sections share unified hairline styling', () => {
  const app = read('src/App.tsx');
  assert.match(app, /EmotionalCheckInModal/);
  assert.match(app, /type:\s*'check-in'/);
  assert.match(app, /onOpenCheckIn=\{\(\)\s*=>\s*setCheckInOpen\(true\)\}/);

  const shell = read('src/components/AppShell.tsx');
  assert.match(shell, /workspace-checkin-trigger/);

  const modal = read('src/components/EmotionalCheckInModal.tsx');
  assert.match(modal, /emotional_checkin_calm_1796648602220\.jpg/);
  assert.match(modal, /checkin-presets/);
  assert.doesNotMatch(modal, /checkin-radar-svg/);
  assert.match(modal, /referrerPolicy="no-referrer"/);
  assert.match(modal, /data-ledger-modal="true"/);

  const stylesCss = read('src/styles.css');
  assert.match(stylesCss, /:is\(\.cx-details,\s*\.calm-recovery-details,\s*\.connections-more,\s*\.terminal-more/);
});

test('replay syncs initialExecution and frames 5 seconds before entry through close, and journal renders summary KPI strip', () => {
  const mirrorReplay = read('src/components/MirrorReplayPages.tsx');
  assert.match(mirrorReplay, /if\s*\(initialExecution\)\s*setActiveId\(initialExecution\)/);

  const replayChart = read('src/components/ReplayChart.tsx');
  assert.match(replayChart, /const preEntrySec = 5;/);
  assert.match(replayChart, /timeRangeStart = entryTime - preEntrySec/);
  assert.match(replayChart, /Trade \(−5s → close\)/);

  const journal = read('src/components/BehavioralJournal.tsx');
  assert.match(journal, /journal-summary-strip/);
  assert.match(journal, /journal-feed/);
});


