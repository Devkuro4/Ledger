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
    (e) => e.exitEvidence === 'unknown' || !e.exitEvidence
  ).length;

  const heroHeadline = useMemo(() => {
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
      return `Entries and sizing are consistent. In ${manualExitsCount} of ${w.executions.length} recent trades the exit was manual, which can’t be verified against your plan.`;
    }
    if (weakest && (weakest.score ?? 100) < 75) {
      return `${weakest.name} adherence is currently ${weakest.score}% across ${weakest.count} observations. Review deviations before your next session.`;
    }
    return `Across ${w.executions.length} recorded trades, your adherence averages ${stats.score ?? 0}% with a ${a.streak}-trade compliant streak.`;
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
    <>
      <div className="cx-stage">
        {/* Left Concentric Radiant Orb SVG (left:-40, top:4 relative to 66px topbar, 520x520) */}
        <svg
          className="cx-abs"
          style={{ left: -40, top: 4, width: 520, height: 520, maxWidth: '100%' }}
          viewBox="0 0 520 520"
          role="img"
          aria-label="Lantern orb"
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
          <circle cx="260" cy="260" r="250" fill="none" stroke="#a1a1aa" strokeOpacity="0.25" strokeDasharray="2 8" />
          <circle cx="260" cy="260" r="200" fill="none" stroke="#a1a1aa" strokeOpacity="0.35" />
          <circle cx="260" cy="260" r="150" fill="none" stroke="#a1a1aa" strokeOpacity="0.5" />
          <circle cx="260" cy="260" r="110" fill="#a1a1aa" opacity=".7" filter="url(#ln-b)" />
          <circle cx="260" cy="260" r="88" fill="url(#ln-o)" />
        </svg>

        {/* Top-Right Insight Block (left:470, top:30, width:580) */}
        <div className="cx-abs" style={{ left: 470, top: 30, width: 580 }}>
          <div className="cx-k">Lantern · this week’s focus</div>
          <div
            style={{
              fontSize: 42,
              fontWeight: 700,
              letterSpacing: '-0.03em',
              lineHeight: 1.08,
              margin: '8px 0 12px',
            }}
          >
            {heroHeadline.before} <span className="cx-t">{heroHeadline.highlight}</span> {heroHeadline.after}
          </div>
          <div style={{ fontSize: 15, lineHeight: 1.55, color: 'var(--cx-subtle)', maxWidth: 500 }}>
            {heroNarrative}
          </div>
        </div>

        {/* Bottom-Left Aggregate Checks Card (left:470, top:244, width:360, height:280) */}
        <div className="cx-g cx-abs" style={{ left: 470, top: 244, width: 360, minHeight: 280 }}>
          <div className="cx-k">Aggregate checks</div>
          {a.dimensions.map((dimension) => {
            const pct = dimension.score ?? 0;
            const weak = dimension.score !== null && dimension.score < 65;
            return (
              <div key={dimension.name} style={{ marginTop: 14 }}>
                <div className="cx-m" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, paddingBottom: 6 }}>
                  <span>{dimension.name}</span>
                  <span>{dimension.score === null ? '—' : `${dimension.score}%`}</span>
                </div>
                <div style={{ height: 7, background: 'rgba(255,255,255,.1)', borderRadius: 4 }}>
                  <div
                    style={{
                      width: `${pct}%`,
                      height: 7,
                      borderRadius: 4,
                      background: weak ? '#71717a' : 'linear-gradient(90deg, #ffffff, #a1a1aa)',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom-Right Optional AI Review Card (left:850, top:244, width:202, height:280) */}
        <div
          className="cx-g cx-abs"
          style={{
            left: 850,
            top: 244,
            width: 202,
            minHeight: 280,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ fontSize: 14, fontWeight: 600 }}>Optional AI review</div>
            <div style={{ fontSize: 12, color: 'var(--cx-muted)', marginTop: 8, lineHeight: 1.5 }}>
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
            className="cx-btn w-full"
          >
            {busy ? 'Reviewing…' : 'Request review'}
          </button>
        </div>
      </div>

      {/* Below-the-fold AI Review Response, Topics & Evidence */}
      <div className="cx-below-fold">
        {(cached || statusMsg) && (
          <section className="cx-g space-y-3">
            <div className="flex items-center justify-between">
              <div className="cx-k">{currentTopic.label} · AI Coaching</div>
              {cached && <span className="cx-m text-[11px] text-[var(--cx-muted)]">{new Date(cached.at).toLocaleString()}</span>}
            </div>
            {cached && <p className="text-sm leading-relaxed whitespace-pre-wrap text-[var(--cx-text)]">{cached.text}</p>}
            {statusMsg && <p role="status" className="cx-m text-xs text-[var(--cx-muted)]">{statusMsg}</p>}
          </section>
        )}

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
    </>
  );
}
