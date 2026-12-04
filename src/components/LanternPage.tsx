import './concept.css';
import React, { useMemo, useRef, useState } from 'react';
import { Send, Trash2, CheckCircle2, AlertCircle } from 'lucide-react';
import type { Workspace } from '../workspace';
import { reports } from '../workspace';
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
  onSaveCoaching: (value: Coaching | undefined, expected: Coaching | undefined, expectedMemory?: string) => Promise<void>;
}) {
  const [topic, setTopic] = useState<string>('overview');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const lockRef = useRef(false);

  const a = intelligence(w);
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

  const requestCoaching = async () => {
    if (lockRef.current || !consent || !hasAnyEvidence) return;
    lockRef.current = true;
    setBusy(true);
    setStatusMsg('');
    try {
      const res = await apiPost('/api/coach', { consent: true, includeMindset: signedIn && getBehavior(w).memory, evidence: payload }, signedIn);
      const text = String(res.text || '').trim();
      if (!text) throw Error('No coaching response returned.');
      const nextCache = saveCoaching(w.coaching, {
        key,
        at: new Date().toISOString(),
        text,
      });
      await onSaveCoaching(nextCache, w.coaching, canonical(getBehavior(w)));
      setConsent(false);
      setStatusMsg('Coaching review saved to journal memory.');
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      lockRef.current = false;
    }
  };

  const currentTopic = TOPICS.find((item) => item.id === topic) ?? TOPICS[0];
  const visibleDimensions = a.dimensions.filter((dimension) =>
    topic === 'entry' ? dimension.name === 'Entry' || dimension.name === 'Size'
      : topic === 'risk' ? dimension.name === 'Leverage'
        : topic === 'exit' ? dimension.name === 'Exit'
          : true
  );

  return (
    <div className="ledger-detail-page ledger-lantern-page space-y-6">
      <header className="cx-hero-head">
        <div className="cx-eyebrow">Lantern · this week’s focus</div>
        <h1 className="cx-hero-title cx-hero-title-lg">
          {a.focus
            ? <>Review your <span className="cx-grad-text">{a.focus.toLowerCase()}</span> discipline</>
            : <>Review one <span className="cx-grad-text">trading habit</span></>}
        </h1>
        <p>
          {(() => {
            const d = a.dimensions.find((x) => x.name === a.focus);
            return d && d.score !== null
              ? `${d.score}% of ${d.count} recorded ${d.name.toLowerCase()} checks passed.`
              : 'Take a moment to review one trading habit.';
          })()}
        </p>
      </header>

      <section className="ledger-detail-panel ledger-calm-panel space-y-5">
        <h2 className="text-sm font-semibold">Coaching topic</h2>
          {/* Topic Selector & Suggested Prompts */}
          <div className="ledger-topic-list" role="group" aria-label="Coaching topic">
            {TOPICS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTopic(t.id)}
                aria-pressed={topic === t.id}
                className="ledger-button ledger-coaching-topic"
              >
                {t.label}
              </button>
            ))}
          </div>

        <div className="ledger-calm-grid">
          <article className="ledger-reading-panel space-y-4">
            <h2 key={topic} className="ledger-reflection-prompt ledger-reveal">{currentTopic.prompt}</h2>

            {cached ? (
              <div className="border-t border-[var(--border)] pt-4 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono text-[var(--muted)]">
                  <span>{currentTopic.label} review</span>
                  <span>{new Date(cached.at).toLocaleString()}</span>
                </div>
                <p className="text-sm text-[var(--fg)] leading-relaxed whitespace-pre-wrap">{cached.text}</p>
              </div>
            ) : (
              <div className="border-t border-[var(--border)] pt-4 text-xs text-[var(--muted)]">
                {hasAnyEvidence ? 'Generate an AI review for this topic, or open the execution evidence below.' : 'Record or import trades with plan evidence to unlock AI reviews.'}
              </div>
            )}

            <div className="border-t border-[var(--border)] pt-4 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                <span>Share aggregate counts and scores for this AI review</span>
              </label>

              <button
                type="button"
                disabled={busy || !consent || !hasAnyEvidence}
                onClick={() => void requestCoaching()}
                className="cx-pill-btn inline-flex items-center gap-2"
              >
                <Send className="w-3.5 h-3.5" />
                {busy ? 'Analyzing evidence…' : 'Generate review'}
              </button>
            </div>

            {statusMsg && (
              <div role="status" className="text-xs font-mono text-[var(--muted)]">
                {statusMsg}
              </div>
            )}
          </article>
          <aside className="ledger-evidence-panel space-y-4" aria-label="Evidence for the selected coaching topic">
            <h2 className="text-sm font-semibold">Recent evidence</h2>
            {a.focus && <p className="text-xs text-[var(--fg-secondary)]">Current focus · {a.focus}</p>}
            <div key={topic} className="space-y-3 ledger-reveal">
              {visibleDimensions.map((dimension) => (
                <div key={dimension.name} className="text-xs">
                  <div className="flex justify-between gap-2 font-medium">
                    <span>{dimension.name}</span>
                    <span>{dimension.score === null ? 'No score' : `${dimension.score}%`}</span>
                  </div>
                  {dimension.score !== null && (
                    <div className="ledger-diagram-track" aria-hidden="true">
                      <span style={{ width: `${dimension.score}%` }} />
                    </div>
                  )}
                  <p className="mt-1 text-[var(--muted)]">{dimension.count} observations</p>
                </div>
              ))}
            </div>
          </aside>
        </div>

          <details className="ledger-more text-xs">
            <summary>Execution evidence</summary>

            {allReports.length > 0 ? (
              <div className="divide-y divide-[var(--border)] border border-[var(--border)] bg-[var(--bg)]">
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
                            <p className="text-[var(--muted)] mt-0.5">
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
                        <span className="font-mono text-[11px] text-[var(--muted)] shrink-0">
                          {new Date(e.openedAt).toLocaleDateString()}
                        </span>
                      </div>
                    );
                  })}
              </div>
            ) : (
              <p className="text-xs text-[var(--muted)]">
                Complete a paper execution or import external records to inspect deterministic coaching feedback.
              </p>
            )}
          </details>

          {/* Saved Coaching History */}
          {historyEntries.length > 0 && (
            <details className="ledger-more text-xs">
              <summary>Previous reviews ({historyEntries.length})</summary>
              <button
                type="button"
                onClick={() => void onSaveCoaching(undefined, w.coaching)}
                className="ledger-button"
              >
                <Trash2 className="w-3 h-3" /> Clear coaching memory
              </button>
              <div className="mt-3 space-y-2">
                {historyEntries
                  .slice()
                  .reverse()
                  .map((entry, idx) => (
                    <div key={idx} className="border border-[var(--border)] bg-[var(--bg)] p-3">
                      <div className="flex justify-between font-mono text-[10px] text-[var(--muted)] mb-1">
                        <span className="uppercase">Coaching snapshot</span>
                        <span>{new Date(entry.at).toLocaleString()}</span>
                      </div>
                      <p className="text-xs text-[var(--fg-secondary)]">{entry.text}</p>
                    </div>
                  ))}
              </div>
            </details>
          )}
      </section>
    </div>
  );
}
