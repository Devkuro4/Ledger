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
import { apiPost } from '../api';
import { LanternOrb3D, type LanternOrbState } from '../three/LanternOrb3D';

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
}: {
  w: Workspace;
  onSaveCoaching: (value: Coaching | undefined, expected: Coaching | undefined) => Promise<void>;
}) {
  const [topic, setTopic] = useState<string>('overview');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [orbState, setOrbState] = useState<LanternOrbState>('idle');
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
      riskKnown: riskRows.filter((r) => r.status !== 'unknown').length,
      riskFailed: riskRows.filter((r) => r.status === 'fail').length,
      rapidReentry: b.rapid,
      lossOpportunities: b.lossOpportunities,
    }),
    [w, topic, a.focus, a.streak, riskRows, b.rapid, b.lossOpportunities]
  );

  const key = evidenceKey(payload);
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
    setOrbState('processing');
    try {
      const res = await apiPost('/api/coach', { consent: true, evidence: payload });
      const text = String(res.text || '').trim();
      if (!text) throw Error('No coaching response returned.');
      setOrbState('responding');
      const nextCache = saveCoaching(w.coaching, {
        key,
        at: new Date().toISOString(),
        text,
      });
      await onSaveCoaching(nextCache, w.coaching);
      setConsent(false);
      setStatusMsg('Coaching review saved to journal memory.');
    } catch (e) {
      setOrbState('unavailable');
      setStatusMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      lockRef.current = false;
      window.setTimeout(() => setOrbState((s) => (s === 'unavailable' ? 'unavailable' : 'idle')), 1800);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Lantern 3D Orb & Evidence Grounding */}
        <section className="xl:col-span-4 border border-[var(--border)] bg-[var(--bg-elevated)] p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
            <div>
              <h2 className="text-sm font-semibold">Lantern Intelligence</h2>
              <p className="text-[11px] text-[var(--muted)]">Evidence-grounded discipline coach</p>
            </div>
            <span className="font-mono text-[11px] uppercase text-[var(--muted)]">{orbState}</span>
          </div>

          <LanternOrb3D state={hasAnyEvidence ? orbState : 'reviewing'} height={230} />

          <div className="border border-[var(--border)] bg-[var(--bg)] p-3.5 text-xs space-y-2">
            <div className="font-semibold">Adaptive Evidence Focus</div>
            <p className="text-[var(--fg-secondary)] leading-relaxed">
              {a.focus
                ? `Primary focus: ${a.focus}. Recent records show deviations relative to original commitments.`
                : 'No recurring weakness established yet (minimum 3 observations per dimension required).'}
            </p>
          </div>

          {/* Grounded Evidence Cards */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            {a.dimensions.map((d) => (
              <div key={d.name} className="border border-[var(--border)] bg-[var(--bg)] p-2.5">
                <div className="text-[11px] text-[var(--muted)]">{d.name}</div>
                <div className="font-mono text-sm font-semibold mt-0.5">
                  {d.score === null ? '—' : `${d.score}%`}
                </div>
                <div className="text-[10px] font-mono text-[var(--muted)]">{d.count} obs.</div>
              </div>
            ))}
          </div>

          <p className="text-[11px] text-[var(--muted)] leading-relaxed">
            Lantern never generates trade signals, price predictions, or autonomous orders. AI requests transmit aggregate counts and scores only after explicit consent.
          </p>
        </section>

        {/* Right: Conversational Coaching Workspace */}
        <section className="xl:col-span-8 border border-[var(--border)] bg-[var(--bg-elevated)] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
            <div>
              <h2 className="text-sm font-semibold">Coaching Session</h2>
              <p className="text-[11px] text-[var(--muted)]">
                Select a topic prompt to review your recorded adherence evidence
              </p>
            </div>
            {historyEntries.length > 0 && (
              <button
                type="button"
                onClick={() => void onSaveCoaching(undefined, w.coaching)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] border border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
              >
                <Trash2 className="w-3 h-3" /> Clear coaching memory
              </button>
            )}
          </div>

          {/* Topic Selector & Suggested Prompts */}
          <div className="flex flex-wrap gap-1.5">
            {TOPICS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTopic(t.id);
                  setOrbState('reviewing');
                }}
                className={`px-3 py-1.5 text-xs border cursor-pointer transition-colors ${
                  topic === t.id
                    ? 'border-[var(--fg)] bg-[var(--accent)] text-[var(--accent-fg)] font-medium'
                    : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--fg)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="border border-[var(--border)] bg-[var(--bg)] p-4 space-y-4">
            <div className="text-xs font-mono text-[var(--muted)]">
              PROMPT · {TOPICS.find((t) => t.id === topic)?.prompt}
            </div>

            {cached ? (
              <div className="border-t border-[var(--border)] pt-4 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono text-[var(--muted)]">
                  <span>Cached AI Reflection · {TOPICS.find((t) => t.id === topic)?.label ?? topic}</span>
                  <span>{new Date(cached.at).toLocaleString()}</span>
                </div>
                <p className="text-sm text-[var(--fg)] leading-relaxed whitespace-pre-wrap">{cached.text}</p>
              </div>
            ) : (
              <div className="border-t border-[var(--border)] pt-4 text-xs text-[var(--muted)]">
                No AI reflection cached for this evidence snapshot and topic yet. Request an AI review below or rely on the deterministic audit below.
              </div>
            )}

            <div className="border-t border-[var(--border)] pt-4 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                <span>Consent to transmit aggregate check counts &amp; scores for this review</span>
              </label>

              <button
                type="button"
                disabled={busy || !consent || !hasAnyEvidence}
                onClick={() => void requestCoaching()}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium disabled:opacity-40 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {busy ? 'Analyzing evidence…' : 'Generate AI reflection'}
              </button>
            </div>

            {statusMsg && (
              <div role="status" className="text-xs font-mono text-[var(--muted)]">
                {statusMsg}
              </div>
            )}
          </div>

          {/* Deterministic Evidence Review (Always Available) */}
          <div className="border-t border-[var(--border)] pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider font-mono text-[var(--muted)]">
                Deterministic Evidence Review
              </h3>
              <span className="text-[11px] text-[var(--muted)]">Offline &amp; provider-independent</span>
            </div>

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
          </div>

          {/* Saved Coaching History */}
          {historyEntries.length > 0 && (
            <details className="border-t border-[var(--border)] pt-3 text-xs">
              <summary className="cursor-pointer font-medium">
                Coaching Memory ({historyEntries.length} saved entries)
              </summary>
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
    </div>
  );
}
