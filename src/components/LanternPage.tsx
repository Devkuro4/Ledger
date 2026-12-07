import React, { useMemo, useRef, useState } from 'react';
import { Trash2, CheckCircle2, AlertCircle } from 'lucide-react';
import type { Workspace } from '../workspace';
import { reports, summary } from '../workspace';
import type { Paper } from '../paper';
import { intelligence, coachingPayload } from '../intelligence';
import {
  behavior,
  riskCheck,
  evidenceKey,
  cachedCoaching,
  saveCoaching,
  type CoachEntry,
  type Coaching,
} from '../review-model';
import { canonical } from '../journal-sync';
import { getBehavior, memorySummary } from '../behavioral-ledger';
import { apiPost } from '../api';
import { collectLanternTelemetry, buildCoachTradeSnapshot } from '../lantern-evidence';
import {
  LanternFormattedText,
  LanternVisualPanel,
  sanitizeLanternProse,
  type VisualTopic,
} from './LanternVisuals';
import { LanternConversation } from './LanternConversation';

const TOPICS = [
  { id: 'overview', label: 'Overall Review', prompt: 'Summarize my strongest discipline habit, open/closed trade outcomes, and biggest evidence gap.' },
  { id: 'entry', label: 'Entry & Sizing', prompt: 'Where did my actual entry prices or sizes drift from my committed plans?' },
  { id: 'risk', label: 'Risk & Leverage', prompt: 'Review my leverage adherence and stop-loss risk checks.' },
  { id: 'exit', label: 'Exit Discipline', prompt: 'Evaluate how closely my exits followed planned invalidation and targets.' },
  { id: 'progress', label: 'Consistency', prompt: 'What single behavioral focus will stabilize my next five eligible trades?' },
] as const;

const usdFmt = new Intl.NumberFormat(undefined, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function fmtUsdSigned(v: number | null) {
  if (v === null || !Number.isFinite(v)) return '—';
  const abs = usdFmt.format(Math.abs(v));
  return v > 0 ? `+$${abs}` : v < 0 ? `−$${abs}` : `$${abs}`;
}

export function LanternPage({
  w,
  paper,
  onSaveCoaching,
  signedIn,
}: {
  w: Workspace;
  paper?: Paper;
  signedIn: boolean;
  onSaveCoaching: (
    value: Coaching | undefined,
    expected: Coaching | undefined,
    expectedMemory?: string
  ) => Promise<void>;
}) {
  const [topic, setTopic] = useState<string>('overview');
  const [lens, setLens] = useState<VisualTopic>('trades');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const lockRef = useRef(false);
  const moreRef = useRef<HTMLDetailsElement>(null);

  const a = intelligence(w);
  const stats = summary(w);
  const b = behavior(w);
  const telemetry = useMemo(() => collectLanternTelemetry(w, paper), [w, paper]);

  const allReports = reports(w);
  const riskRows = allReports.map((r) =>
    riskCheck(
      r.execution,
      r.match.status === 'matched' ? w.plans.find((p) => p.id === r.match.candidates[0]) : undefined
    )
  );

  const payload = useMemo(
    () => ({
      dimensions: coachingPayload(w).dimensions,
      openOrIncomplete:
        telemetry.openCount + w.executions.filter((e) => !e.closedAt && e.exit === undefined).length,
      topic,
      focus: a.focus,
      streak: a.streak,
      summary: {
        riskKnown: riskRows.filter((r) => r.status !== 'unknown').length,
        riskFailed: riskRows.filter((r) => r.status === 'fail').length,
        rapid: b.rapid,
        lossOpportunities: b.lossOpportunities,
        largerAfterLoss: b.largerAfterLoss,
        comparableAfterLoss: b.comparableAfterLoss,
      },
    }),
    [
      w,
      telemetry.openCount,
      topic,
      a.focus,
      a.streak,
      riskRows,
      b.rapid,
      b.lossOpportunities,
      b.largerAfterLoss,
      b.comparableAfterLoss,
    ]
  );

  const key = evidenceKey({
    ...payload,
    openCount: telemetry.openCount,
    closedCount: telemetry.closedCount,
    checkIns: telemetry.behavior.totalCheckIns,
    ...(signedIn ? memorySummary(w) : {}),
  });
  const cached = cachedCoaching(w.coaching, key);
  const historyEntries: CoachEntry[] = w.coaching
    ? [{ key: w.coaching.key, text: w.coaching.text, at: w.coaching.at }, ...(w.coaching.previous ?? [])]
    : [];
  const hasAnyEvidence =
    a.dimensions.some((d) => d.count > 0) ||
    telemetry.openCount > 0 ||
    telemetry.closedCount > 0 ||
    telemetry.behavior.totalCheckIns > 0;

  const weakest = useMemo(() => {
    const scored = a.dimensions.filter((d) => d.score !== null);
    if (!scored.length) return null;
    return scored.slice().sort((x, y) => (x.score ?? 100) - (y.score ?? 100))[0];
  }, [a.dimensions]);

  const manualExitsCount = telemetry.manualExits;

  const heroHeadline = useMemo(() => {
    if (!hasAnyEvidence) return { before: 'No trades or check-ins', highlight: 'recorded', after: 'yet' };
    if (telemetry.openWithoutStop > 0) {
      return { before: 'Open exposure check:', highlight: `${telemetry.openWithoutStop} position without stop`, after: '' };
    }
    if (weakest?.score === 100) return { before: 'Your next focus:', highlight: 'repeat', after: 'your plan discipline' };
    if (!weakest) return { before: 'Your next focus:', highlight: 'keep following', after: 'your plans' };
    if (weakest.name === 'Exit') {
      return { before: 'Your next focus:', highlight: 'respect your planned exits', after: '' };
    }
    if (weakest.name === 'Entry') {
      return { before: 'Your next focus:', highlight: 'respect your entry range', after: '' };
    }
    if (weakest.name === 'Size') {
      return { before: 'Your next focus:', highlight: 'match your planned size', after: '' };
    }
    return { before: 'Your next focus:', highlight: 'stay within your leverage cap', after: '' };
  }, [hasAnyEvidence, telemetry.openWithoutStop, weakest]);

  const concreteNextAction = useMemo(() => {
    if (!hasAnyEvidence) {
      return 'Open a paper trade, commit a plan in Commit, or log a mindset check-in to unlock personalized coaching.';
    }
    if (telemetry.openWithoutStop > 0) {
      return 'Review your open position ladder below and verify where price invalidates your thesis.';
    }
    if (b.largerAfterLoss >= 2) {
      return 'Before a new entry following a loss, compare the planned position size and risk with your previous trade.';
    }
    if (b.rapid >= 2) {
      return 'Review your recorded post-loss re-entries and consider whether a voluntary cooldown helps adherence.';
    }
    if (weakest?.name === 'Exit' || manualExitsCount > 0) {
      return 'Before entering your next trade, define invalidation clearly and let your stop handle the exit.';
    }
    if (weakest?.name === 'Entry') {
      return 'Set your entry price zone before price moves and skip chasing fills outside tolerance.';
    }
    if (weakest?.name === 'Size') {
      return 'Keep position risk anchored to your committed percentage rather than recent wins or losses.';
    }
    if (weakest?.name === 'Leverage') {
      return 'Verify that order leverage matches your committed plan cap before approving the trade.';
    }
    return 'Ask Lantern above to inspect specific open positions, closed outcomes, or behavioral check-in trends.';
  }, [hasAnyEvidence, telemetry.openWithoutStop, weakest?.name, manualExitsCount, b.largerAfterLoss, b.rapid]);

  const heroNarrative = useMemo(() => {
    if (!hasAnyEvidence) {
      return 'Lantern combines open positions, closed executions, plan adherence, and behavioral check-ins into structured feedback.';
    }
    const parts: string[] = [];
    if (telemetry.openCount > 0) {
      parts.push(`${telemetry.openCount} open ($${usdFmt.format(telemetry.openNotional)} notional)`);
    }
    if (telemetry.closedCount > 0) {
      parts.push(
        `${telemetry.closedCount} closed (${telemetry.wins}W/${telemetry.losses}L, ${fmtUsdSigned(telemetry.totalPnl)})`
      );
    }
    if (telemetry.behavior.totalCheckIns > 0) {
      parts.push(
        `${telemetry.behavior.totalCheckIns} mindset check-in${telemetry.behavior.totalCheckIns === 1 ? '' : 's'} (avg stress ${telemetry.behavior.avgStress}/10)`
      );
    }
    if (!parts.length && stats.score !== null) {
      return `Across ${stats.assessed} assessed trades, adherence averages ${stats.score}% with a ${a.streak}-trade streak.`;
    }
    return `Live context: ${parts.join(' · ')}.`;
  }, [hasAnyEvidence, telemetry, stats.assessed, stats.score, a.streak]);

  const requestCoaching = async () => {
    if (lockRef.current || !hasAnyEvidence || !consent || cached) return;
    lockRef.current = true;
    setBusy(true);
    setStatusMsg('');
    try {
      const tradeSnapshot = buildCoachTradeSnapshot(telemetry);
      const res = await apiPost(
        '/api/coach',
        {
          consent: true,
          includeMindset: signedIn && getBehavior(w).memory,
          evidence: payload,
          tradeSnapshot,
        },
        signedIn
      );
      const text = sanitizeLanternProse(String(res.text || '').trim());
      if (!text) throw Error('No coaching response returned.');
      const nextCache = saveCoaching(w.coaching, {
        key,
        at: new Date().toISOString(),
        text,
      });
      await onSaveCoaching(nextCache, w.coaching, canonical(getBehavior(w)));
      setStatusMsg('Coaching review saved to journal memory.');
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      lockRef.current = false;
    }
  };

  const currentTopic = TOPICS.find((item) => item.id === topic) ?? TOPICS[0];

  return (
    <div className="cx-page">
      {/* Top Focus Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="cx-k">Lantern · Trade &amp; behavior coach</div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-tight">
            {heroHeadline.before} <span className="cx-t">{heroHeadline.highlight}</span> {heroHeadline.after}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--cx-subtle)] max-w-2xl">{heroNarrative}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (moreRef.current) {
              moreRef.current.open = true;
              moreRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          }}
          className="cx-pill cx-pill-btn !py-1.5 !px-3.5 text-xs shrink-0"
        >
          Open &amp; closed audit ({telemetry.openCount + telemetry.closedCount})
        </button>
      </header>

      {/* Hairline 4-Metric Telemetry Strip */}
      <dl className="grid grid-cols-2 lg:grid-cols-4 border border-[var(--cx-line)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--cx-line)] bg-[var(--cx-glass)]">
        <div className="p-3.5">
          <dt className="cx-k">Open positions</dt>
          <dd className="cx-m text-lg font-bold mt-1">{telemetry.openCount}</dd>
          <div className="cx-m text-[11px] text-[var(--cx-muted)] mt-0.5">
            {telemetry.openCount > 0
              ? `$${usdFmt.format(telemetry.openNotional)} notional`
              : 'No active exposure'}
          </div>
        </div>
        <div className="p-3.5">
          <dt className="cx-k">Closed trades</dt>
          <dd
            className={`cx-m text-lg font-bold mt-1 ${
              (telemetry.totalPnl ?? 0) > 0
                ? 'text-[var(--fin-up)]'
                : (telemetry.totalPnl ?? 0) < 0
                  ? 'text-[var(--fin-down)]'
                  : ''
            }`}
          >
            {telemetry.closedCount} · {fmtUsdSigned(telemetry.totalPnl)}
          </dd>
          <div className="cx-m text-[11px] text-[var(--cx-muted)] mt-0.5">
            {telemetry.closedCount > 0
              ? `${telemetry.wins}W / ${telemetry.losses}L${telemetry.winRatePct !== null ? ` (${telemetry.winRatePct}%)` : ''}`
              : 'No closed records'}
          </div>
        </div>
        <div className="p-3.5">
          <dt className="cx-k">Plan adherence</dt>
          <dd className="cx-m text-lg font-bold mt-1">
            {stats.score === null ? '—' : `${stats.score}%`}
          </dd>
          <div className="cx-m text-[11px] text-[var(--cx-muted)] mt-0.5">
            Streak {telemetry.streak} · Best {telemetry.bestStreak}
          </div>
        </div>
        <div className="p-3.5">
          <dt className="cx-k">Behavior &amp; mindset</dt>
          <dd className="cx-m text-lg font-bold mt-1">
            {telemetry.behavior.totalCheckIns} check-ins
          </dd>
          <div className="cx-m text-[11px] text-[var(--cx-muted)] mt-0.5">
            {telemetry.behavior.totalCheckIns > 0
              ? `Stress ${telemetry.behavior.avgStress}/10 · Conf ${telemetry.behavior.avgConfidence}/10`
              : `${telemetry.behavior.rapidReentries} rapid · ${telemetry.behavior.violations} guard flags`}
          </div>
        </div>
      </dl>

      {/* Primary Split: Conversational AI + Contextual Live Visuals & Review */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(310px,0.8fr)] gap-6 items-start">
        <LanternConversation w={w} paper={paper} signedIn={signedIn} onSave={onSaveCoaching} />

        <div className="space-y-4">
          {/* Next Action Hairline Callout */}
          <div className="cx-g space-y-2">
            <div className="cx-k">Next action focus</div>
            <p className="text-xs text-[var(--cx-text)] leading-relaxed">{concreteNextAction}</p>
          </div>

          {/* Interactive Live Visual Lens */}
          <section className="cx-g space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="cx-k">Live telemetry visuals</div>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['trades', 'Open & Closed'],
                    ['behavior', 'Behavior'],
                    ['adherence', 'Checks'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setLens(id)}
                    aria-pressed={lens === id}
                    className={`cx-pill cx-pill-btn !py-1 !px-2.5 text-[11px] ${lens === id ? 'on' : ''}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <LanternVisualPanel telemetry={telemetry} topics={[lens]} />
          </section>

          {/* Optional Saved Snapshot Review */}
          <section className="cx-g space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold">Saved topic review</div>
              <span className="cx-k">{currentTopic.label}</span>
            </div>
            <p className="text-xs text-[var(--cx-muted)] leading-relaxed">
              Generate a concise plain-text review from your open/closed trades, adherence checks, and behavior metrics.
            </p>
            <label className="flex items-start gap-2 text-[11px] text-[var(--cx-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5"
              />
              <span>Share sanitized open/closed trade &amp; behavior summary</span>
            </label>
            <button
              type="button"
              disabled={busy || !hasAnyEvidence || !consent || Boolean(cached)}
              onClick={() => void requestCoaching()}
              className="cx-btn w-full"
            >
              {busy ? 'Reviewing…' : cached ? 'Review saved' : 'Request topic review'}
            </button>

            {(cached || statusMsg) && (
              <div className="pt-3 border-t border-[var(--cx-line)] space-y-2">
                {cached && <LanternFormattedText text={sanitizeLanternProse(cached.text)} />}
                {statusMsg && (
                  <p role="status" className="cx-m text-xs text-[var(--cx-muted)]">
                    {statusMsg}
                  </p>
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* More: Supporting Open & Closed Trades, Topics & Review History */}
      <details ref={moreRef} className="cx-details">
        <summary>
          <span>More · Supporting open &amp; closed trades, topics &amp; history</span>
          <span className="cx-k">{currentTopic.label}</span>
        </summary>
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {TOPICS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTopic(t.id)}
                aria-pressed={topic === t.id}
                className={`cx-pill cx-pill-btn ${topic === t.id ? 'on' : ''}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-[var(--cx-muted)]">{currentTopic.prompt}</p>

          {telemetry.openTrades.length > 0 && (
            <div className="space-y-2">
              <div className="cx-k">Open positions ({telemetry.openCount})</div>
              <div className="divide-y divide-[var(--cx-line)] border-y border-[var(--cx-line)]">
                {telemetry.openTrades.map((pos, idx) => (
                  <div key={`${pos.market}-${pos.openedAt}-${idx}`} className="py-2.5 px-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-semibold">{pos.market}</span> ·{' '}
                      <span className="uppercase">{pos.side}</span> {pos.leverage}× · Size {pos.size}
                    </div>
                    <div className="cx-m text-[11px] text-[var(--cx-muted)]">
                      Entry ${pos.entry} · SL {pos.stop > 0 ? `$${pos.stop}` : 'none'} · TP{' '}
                      {pos.target > 0 ? `$${pos.target}` : 'none'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {allReports.length > 0 && (
            <div className="space-y-2">
              <div className="cx-k">Recent closed trades ({telemetry.closedCount})</div>
              <div className="divide-y divide-[var(--cx-line)] border-y border-[var(--cx-line)]">
                {allReports
                  .slice(-6)
                  .reverse()
                  .map(({ execution: e, result: r }) => {
                    const fails = r?.checks.filter((c) => c.status === 'fail').map((c) => c.name) ?? [];
                    return (
                      <div key={e.id} className="py-3 px-1 flex items-start justify-between gap-3 text-xs">
                        <div className="flex items-start gap-2.5">
                          {r?.verdict === 'adherent' ? (
                            <CheckCircle2 className="w-4 h-4 text-[var(--fin-up)] shrink-0 mt-0.5" />
                          ) : (
                            <AlertCircle className="w-4 h-4 text-[var(--fin-warn)] shrink-0 mt-0.5" />
                          )}
                          <div>
                            <div className="font-semibold">
                              {e.market} · <span className="uppercase">{e.side}</span> · Entry ${e.entry} → Close{' '}
                              {e.exit !== undefined ? `$${e.exit}` : '—'}
                              {typeof e.pnl === 'number' && (
                                <span
                                  className={`ml-2 cx-m ${
                                    e.pnl > 0
                                      ? 'text-[var(--fin-up)]'
                                      : e.pnl < 0
                                        ? 'text-[var(--fin-down)]'
                                        : 'text-[var(--cx-muted)]'
                                  }`}
                                >
                                  {fmtUsdSigned(e.pnl)}
                                </span>
                              )}
                            </div>
                            <p className="text-[var(--cx-muted)] mt-0.5">
                              {!r
                                ? 'Direct or unlinked trade — match to a commitment in Mirror for adherence checks.'
                                : fails.length
                                  ? `Deviations detected on: ${fails.join(', ')}.`
                                  : r.verdict === 'adherent'
                                    ? 'All evaluated checks matched the committed blueprint.'
                                    : 'Incomplete evidence — verify missing parameters before drawing conclusions.'}
                            </p>
                          </div>
                        </div>
                        <span className="cx-m text-[11px] text-[var(--cx-muted)] shrink-0">
                          {new Date(e.closedAt || e.openedAt).toLocaleDateString()}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {historyEntries.length > 0 && (
            <div className="space-y-2 pt-3 border-t border-[var(--cx-line)]">
              <div className="flex items-center justify-between">
                <span className="cx-k">Previous reviews ({historyEntries.length})</span>
                <button
                  type="button"
                  onClick={() => void onSaveCoaching(undefined, w.coaching)}
                  className="cx-pill cx-pill-btn !py-1 !px-2.5 text-[11px] inline-flex items-center gap-1"
                >
                  <Trash2 size={12} /> Clear memory
                </button>
              </div>
              <div className="divide-y divide-[var(--cx-line)] border-y border-[var(--cx-line)]">
                {historyEntries.map((entry) => (
                  <div key={entry.key + entry.at} className="py-3 px-1 text-xs space-y-1">
                    <div className="cx-m text-[11px] text-[var(--cx-muted)]">
                      {new Date(entry.at).toLocaleString()}
                    </div>
                    <LanternFormattedText text={sanitizeLanternProse(entry.text)} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </details>
    </div>
  );
}
