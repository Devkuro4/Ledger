import { LanternConversation } from './LanternConversation';
import React, { useMemo, useRef, useState } from 'react';
import { Trash2, CheckCircle2, AlertCircle } from 'lucide-react';
import type { Workspace } from '../workspace';
import { reports, summary } from '../workspace';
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

const TOPICS = [
  { id: 'overview', label: 'Overall Review', prompt: 'Summarize my strongest discipline habit and biggest evidence gap.' },
  { id: 'entry', label: 'Entry & Sizing', prompt: 'Where did my actual entry prices or sizes drift from my committed plans?' },
  { id: 'risk', label: 'Risk & Leverage', prompt: 'Review my leverage adherence and stop-loss risk checks.' },
  { id: 'exit', label: 'Exit Discipline', prompt: 'Evaluate how closely my exits followed planned invalidation and targets.' },
  { id: 'progress', label: 'Consistency', prompt: 'What single behavioral focus will stabilize my next five eligible trades?' },
] as const;

export function LanternPage({
  w,
  onSaveCoaching,
  signedIn,
}: {
  w: Workspace;
  signedIn: boolean;
  onSaveCoaching: (
    value: Coaching | undefined,
    expected: Coaching | undefined,
    expectedMemory?: string
  ) => Promise<void>;
}) {
  const [topic, setTopic] = useState<string>('overview');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const lockRef = useRef(false);
  const moreRef = useRef<HTMLDetailsElement>(null);

  const a = intelligence(w);
  const stats = summary(w);
  const b = behavior(w);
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
      openOrIncomplete: w.executions.filter((e) => !e.closedAt && e.exit === undefined).length,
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
    [w, topic, a.focus, a.streak, riskRows, b.rapid, b.lossOpportunities, b.largerAfterLoss, b.comparableAfterLoss]
  );

  const key = evidenceKey({ ...payload, ...(signedIn ? memorySummary(w) : {}) });
  const cached = cachedCoaching(w.coaching, key);
  const historyEntries: CoachEntry[] = w.coaching
    ? [{ key: w.coaching.key, text: w.coaching.text, at: w.coaching.at }, ...(w.coaching.previous ?? [])]
    : [];
  const hasAnyEvidence = a.dimensions.some((d) => d.count > 0);

  const weakest = useMemo(() => {
    const scored = a.dimensions.filter((d) => d.score !== null);
    if (!scored.length) return null;
    return scored.slice().sort((x, y) => (x.score ?? 100) - (y.score ?? 100))[0];
  }, [a.dimensions]);

  const manualExitsCount = w.executions.filter(
    (e) => e.exitEvidence === 'manual'
  ).length;

  const heroHeadline = useMemo(() => {
    if (!hasAnyEvidence) return { before: 'No trades', highlight: 'recorded', after: 'yet' };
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
  }, [hasAnyEvidence, weakest]);

  const concreteNextAction = useMemo(() => {
    if (!hasAnyEvidence) {
      return 'Commit a trading plan in Commit and record your first paper or external execution to begin.';
    }
    if (b.largerAfterLoss >= 2) return 'Before a new entry following a loss, compare the planned position size and risk with your previous trade. Taking no trade is also an option.';
    if (b.rapid >= 2) return 'Review your recorded post-loss re-entries and consider whether a voluntary cooldown would help you follow your plan.';
    if (weakest?.name === 'Exit' || manualExitsCount > 0) {
      return 'Before entering your next voluntary trade, write down what price invalidates your setup and let your stop handle the exit.';
    }
    if (weakest?.name === 'Entry') {
      return 'Set your entry price zone before price moves and skip chasing fills outside your tolerance.';
    }
    if (weakest?.name === 'Size') {
      return 'Use the risk calculator in Commit so your position size never exceeds your per-trade risk limit.';
    }
    if (weakest?.name === 'Leverage') {
      return 'Verify that order leverage matches your committed plan cap before approving the trade.';
    }
    return 'Continue logging planned rationales before entry and reviewing outcomes in Mirror.';
  }, [hasAnyEvidence, weakest?.name, manualExitsCount, b.largerAfterLoss, b.rapid]);

  const heroNarrative = useMemo(() => {
    if (!hasAnyEvidence) {
      return 'Commit plans and record trades to generate grounded coaching across entry, sizing, leverage, and exits.';
    }
    if (b.largerAfterLoss >= 2) return `${b.largerAfterLoss} of ${b.comparableAfterLoss} comparable same-market entries after recorded losses used a larger position. This is an observed pattern, not an inferred emotion.`;
    if (b.rapid >= 2) return `${b.rapid} of ${b.lossOpportunities} recorded post-loss entries occurred within 15 minutes. This does not establish why you entered.`;
    if (manualExitsCount > 0) {
      return `In ${manualExitsCount} of ${w.executions.length} recent trades the exit was manual or unverified against your plan.`;
    }
    if (weakest && (weakest.score ?? 100) < 75) {
      return `${weakest.name} adherence is ${weakest.score}% across ${weakest.count} evaluated trades.`;
    }
    if (stats.score == null) return 'Complete execution evidence is needed for an overall discipline score.';
    return `Across ${stats.assessed} assessed trades, your adherence averages ${stats.score}% with a ${a.streak}-trade compliant streak.`;
  }, [hasAnyEvidence, manualExitsCount, w.executions.length, weakest, stats.assessed, stats.score, a.streak, b.largerAfterLoss, b.comparableAfterLoss, b.rapid, b.lossOpportunities]);

  const requestCoaching = async () => {
    if (lockRef.current || !hasAnyEvidence || !consent || cached) return;
    lockRef.current = true;
    setBusy(true);
    setStatusMsg('');
    try {
      const res = await apiPost(
        '/api/coach',
        { consent: true, includeMindset: signedIn && getBehavior(w).memory, evidence: payload },
        signedIn
      );
      const text = String(res.text || '').trim();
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
      <LanternConversation w={w} signedIn={signedIn} onSave={onSaveCoaching} />
      {/* Main 2-Column Aligned Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(240px,42%)_minmax(0,1fr)] gap-6 items-center">
        {/* Centered Lantern Orb */}
        <div className="flex items-center justify-center">
          <svg
            width="300"
            height="300"
            viewBox="0 0 520 520"
            role="img"
            aria-label="Lantern orb"
            className="max-w-full h-auto"
          >
            <defs>
              <radialGradient id="ln-o" cx=".38" cy=".32">
                <stop offset="0" stopColor="#ffffff" />
                <stop offset=".35" stopColor="#ffffff" />
                <stop offset="1" stopColor="#a1a1aa" />
              </radialGradient>
              <filter id="ln-b" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="28" />
              </filter>
            </defs>
            <circle cx="260" cy="260" r="244" fill="none" stroke="#a1a1aa" strokeOpacity="0.25" strokeDasharray="2 8" />
            <circle cx="260" cy="260" r="196" fill="none" stroke="#a1a1aa" strokeOpacity="0.35" />
            <circle cx="260" cy="260" r="148" fill="none" stroke="#a1a1aa" strokeOpacity="0.5" />
            <circle cx="260" cy="260" r="108" fill="#a1a1aa" opacity=".68" filter="url(#ln-b)" />
            <circle cx="260" cy="260" r="84" fill="url(#ln-o)" />
          </svg>
        </div>

        {/* Right Focus + Equal-Height Cards */}
        <div className="space-y-4">
          <div>
            <div className="cx-k">Lantern · Next-trade coaching</div>
            <h1 className="mt-1.5 text-2xl sm:text-4xl font-bold tracking-tight leading-tight">
              {heroHeadline.before} <span className="cx-t">{heroHeadline.highlight}</span> {heroHeadline.after}
            </h1>
            <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[var(--cx-subtle)] max-w-2xl">
              {heroNarrative}
            </p>
            <div className="mt-3 cx-g !py-2.5 !px-3.5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[var(--cx-text)] leading-snug max-w-xl">
                <strong className="font-semibold">Next action:</strong> {concreteNextAction}
              </p>
              <button
                type="button"
                onClick={() => {
                  if (moreRef.current) {
                    moreRef.current.open = true;
                    moreRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }
                }}
                className="cx-pill cx-pill-btn !py-1 !px-3 text-[11px] shrink-0"
              >
                View supporting trades
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(160px,.62fr)] gap-4 items-stretch">
            <div className="cx-g">
              <div className="cx-k">Aggregate checks</div>
              {a.dimensions.map((dimension) => {
                const pct = dimension.score ?? 0;
                const weak = dimension.score !== null && dimension.score < 65;
                return (
                  <div key={dimension.name} className="mt-3.5">
                    <div className="cx-m flex justify-between text-[13px] pb-1.5">
                      <span>{dimension.name}</span>
                      <span>{dimension.score === null ? '—' : `${dimension.score}%`}</span>
                    </div>
                    <div className="h-[7px] bg-white/10 rounded">
                      <div
                        className="h-[7px] rounded transition-all"
                        style={{
                          width: `${pct}%`,
                          background: weak ? '#71717a' : 'linear-gradient(90deg, #ffffff, #a1a1aa)',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="cx-g flex flex-col justify-between">
              <div>
                <div className="text-sm font-semibold">Optional AI review</div>
                <div className="text-xs text-[var(--cx-muted)] mt-2 leading-relaxed">
                  Aggregate scores only. AI never sets scores.
                </div>
                <label className="flex items-start gap-2 text-[11px] text-[var(--cx-muted)] mt-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>Share aggregate counts</span>
                </label>
              </div>
              <button
                type="button"
                disabled={busy || !hasAnyEvidence || !consent || Boolean(cached)}
                onClick={() => void requestCoaching()}
                className="cx-btn w-full mt-4"
              >
                {busy ? 'Reviewing…' : cached ? 'Review saved' : 'Request review'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* AI Review Output */}
      {(cached || statusMsg) && (
        <section className="cx-g space-y-3">
          <div className="flex items-center justify-between">
            <div className="cx-k">{currentTopic.label} · AI Coaching</div>
            {cached && <span className="cx-m text-[11px] text-[var(--cx-muted)]">{new Date(cached.at).toLocaleString()}</span>}
          </div>
          {cached && <p className="text-sm leading-relaxed whitespace-pre-wrap text-[var(--cx-text)]">{cached.text}</p>}
          {statusMsg && (
            <p role="status" className="cx-m text-xs text-[var(--cx-muted)]">
              {statusMsg}
            </p>
          )}
        </section>
      )}

      {/* More: Supporting Trades, Topics & Review History */}
      <details ref={moreRef} className="cx-details">
        <summary>
          <span>More · Supporting trades, coaching topics &amp; history</span>
          <span className="cx-k">{TOPICS.find((t) => t.id === topic)?.label}</span>
        </summary>
        <div className="space-y-4">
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

          {allReports.length > 0 && (
            <div className="divide-y divide-[var(--cx-line)] border-y border-[var(--cx-line)]">
              {allReports
                .slice(-4)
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
                            {e.market} · <span className="uppercase">{e.side}</span>
                          </div>
                          <p className="text-[var(--cx-muted)] mt-0.5">
                            {!r
                              ? 'Match this execution to a committed blueprint to evaluate adherence.'
                              : fails.length
                                ? `Deviations detected on: ${fails.join(', ')}.`
                                : r.verdict === 'adherent'
                                  ? 'All evaluated checks matched the committed blueprint.'
                                  : 'Incomplete evidence — verify missing parameters before drawing conclusions.'}
                          </p>
                        </div>
                      </div>
                      <span className="cx-m text-[11px] text-[var(--cx-muted)] shrink-0">
                        {new Date(e.openedAt).toLocaleDateString()}
                      </span>
                    </div>
                  );
                })}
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
                    <div className="cx-m text-[11px] text-[var(--cx-muted)]">{new Date(entry.at).toLocaleString()}</div>
                    <p className="leading-relaxed whitespace-pre-wrap">{entry.text}</p>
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
