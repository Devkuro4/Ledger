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
  const [consent, setConsent] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const lockRef = useRef(false);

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
      },
    }),
    [w, topic, a.focus, a.streak, riskRows, b.rapid, b.lossOpportunities]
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
    if (weakest?.score === 100) return { before: 'Your recorded checks', highlight: 'follow', after: 'your plan' };
    if (!weakest) return { before: 'Review your', highlight: 'habits', after: 'from evidence' };
    if (weakest.name === 'Exit') {
      return { before: 'Your', highlight: 'exits', after: 'drift from your stops' };
    }
    if (weakest.name === 'Entry') {
      return { before: 'Your', highlight: 'entries', after: 'chase past plan levels' };
    }
    if (weakest.name === 'Size') {
      return { before: 'Your', highlight: 'sizing', after: 'varies from your plan' };
    }
    return { before: 'Your', highlight: 'leverage', after: 'exceeds your cap' };
  }, [weakest]);

  const heroNarrative = useMemo(() => {
    if (!hasAnyEvidence) {
      return 'Commit plans and record executions to surface deterministic discipline patterns across entry, sizing, leverage, and exits.';
    }
    if (manualExitsCount > 0) {
      return `In ${manualExitsCount} of ${w.executions.length} recent trades the exit was manual, which can’t be verified against your plan.`;
    }
    if (weakest && (weakest.score ?? 100) < 75) {
      return `${weakest.name} adherence is currently ${weakest.score}% across ${weakest.count} observations. Review deviations before your next session.`;
    }
    if (stats.score == null) return 'Complete execution evidence is needed for an overall discipline score.';
    return `Across ${w.executions.length} recorded trades, your adherence averages ${stats.score}% with a ${a.streak}-trade compliant streak.`;
  }, [hasAnyEvidence, manualExitsCount, w.executions.length, weakest, stats.score, a.streak]);

  const requestCoaching = async () => {
    if (lockRef.current || !hasAnyEvidence) return;
    if (!consent) {
      setConsent(true);
    }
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
        <div className="space-y-5">
          <div>
            <div className="cx-k">Lantern · this week’s focus</div>
            <h1 className="mt-1.5 text-3xl sm:text-4xl font-bold tracking-tight leading-tight">
              {heroHeadline.before} <span className="cx-t">{heroHeadline.highlight}</span> {heroHeadline.after}
            </h1>
            <p className="mt-2.5 text-sm sm:text-[15px] leading-relaxed text-[var(--cx-subtle)] max-w-2xl">
              {heroNarrative}
            </p>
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
                disabled={busy || !hasAnyEvidence}
                onClick={() => void requestCoaching()}
                className="cx-btn w-full mt-4"
              >
                {busy ? 'Reviewing…' : 'Request review'}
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

      {/* Topics, Evidence & Review History */}
      <details className="cx-details">
        <summary>
          <span>Coaching topics, execution evidence &amp; history</span>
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
            <div className="divide-y divide-[var(--cx-line)] border border-[var(--cx-line)] rounded-xl">
              {allReports
                .slice(-4)
                .reverse()
                .map(({ execution: e, result: r }) => {
                  const fails = r?.checks.filter((c) => c.status === 'fail').map((c) => c.name) ?? [];
                  return (
                    <div key={e.id} className="p-3 flex items-start justify-between gap-3 text-xs">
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
            <div className="space-y-2 pt-2 border-t border-[var(--cx-line)]">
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
              {historyEntries.map((entry) => (
                <div key={entry.key + entry.at} className="border border-[var(--cx-line)] rounded-xl p-3 text-xs space-y-1">
                  <div className="cx-m text-[10px] text-[var(--cx-muted)]">{new Date(entry.at).toLocaleString()}</div>
                  <p className="leading-relaxed whitespace-pre-wrap">{entry.text}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </details>
    </div>
  );
}
