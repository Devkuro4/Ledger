import './concept.css';
import React, { useState } from 'react';
import { CheckSquare, Square, PauseCircle, PlayCircle } from 'lucide-react';
import type { Workspace } from '../workspace';
import type { Paper } from '../paper';
import { summary } from '../workspace';
import { intelligence, weeklyReview } from '../intelligence';
import { behavior, dailyProgress, type Recovery } from '../review-model';
import { recoverySteps } from '../safety';
import { DailyProgressReport } from './DailyProgressReport';

export function ProgressPage({ w, paper }: { w: Workspace; paper: Paper }) {
  const a = intelligence(w);
  const weekly = weeklyReview(w);
  const b = behavior(w);
  const stats = summary(w);
  const asOf = Date.now();
  const allDays = dailyProgress(w, asOf, 30);
  const activityDates = new Set([
    ...paper.events.map((event) => event.at),
    ...w.executions.map((execution) => execution.openedAt),
    ...w.plans.map((plan) => plan.committedAt),
    ...(w.guardState?.decisions ?? []).map((decision) => decision.at),
  ].flatMap((value) => {
    const time = Date.parse(value);
    return Number.isFinite(time) && time <= asOf ? [new Date(time).toISOString().slice(0, 10)] : [];
  }));

  const [windowDays, setWindowDays] = useState<7 | 14 | 30>(7);
  const [selectedDate, setSelectedDate] = useState<string>(allDays.at(-1)?.at ?? '');

  const visibleDays = allDays.slice(-windowDays);
  const selectedDay = visibleDays.find((d) => d.at === selectedDate) ?? visibleDays.at(-1) ?? null;

  const totalRisk = visibleDays.reduce((n, d) => n + d.riskKnown, 0);
  const failedRisk = visibleDays.reduce((n, d) => n + d.riskFailed, 0);

  return (
    <div className="ledger-detail-page space-y-6">
      <header className="ledger-overview-heading">
        <div><h1>Progress</h1><p>Track adherence and review individual trading days.</p></div>
      </header>
      <dl className="ledger-stat-rack" aria-label="Progress overview">
        {[
          ['Current streak', String(a.streak)],
          ['Best streak', String(a.best)],
          ['Complete evidence', String(a.eligible)],
          ['Average Complete Score', stats.score === null ? '—' : `${stats.score} / 100`],
        ].map(([k, val]) => (
          <div key={k}><dt>{k}</dt><dd>{val}</dd></div>
        ))}
      </dl>

      <section className="ledger-detail-panel space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div>
            <h2 className="text-sm font-semibold">Discipline calendar</h2>
            <p className="text-[11px] text-[var(--muted)]">
              Select a UTC day to see executions and risk checks.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex border border-[var(--border)] bg-[var(--bg)] p-0.5 text-[11px] font-mono">
              {([7, 14, 30] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setWindowDays(d)}
                  aria-pressed={windowDays === d}
                  className={`px-2.5 py-1 cursor-pointer ${
                    windowDays === d ? 'bg-[var(--accent)] text-[var(--accent-fg)]' : 'text-[var(--muted)]'
                  }`}
                >
                  {d} days
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="ledger-calendar" role="group" aria-label="Trading days">
          {visibleDays.map((d) => {
            const active = selectedDay?.at === d.at;
            return (
              <button
                key={d.at}
                type="button"
                onClick={() => setSelectedDate(d.at)}
                aria-pressed={active}
                aria-controls="daily-progress-report"
                className="ledger-day"
                data-day-state={d.riskFailed > 0 ? 'warning' : d.rest ? 'rest' : d.count || activityDates.has(d.at) ? 'recorded' : 'empty'}
              >
                <time dateTime={d.at} className="text-xs">
                  {new Date(d.at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', timeZone: 'UTC' })}
                </time>
                <div className="text-[11px] text-[var(--muted)] mt-1">
                  {d.rest ? 'Rest day' : d.riskFailed > 0 ? `${d.riskFailed} risk ${d.riskFailed === 1 ? 'failure' : 'failures'}` : d.count ? `${d.count} ${d.count === 1 ? 'trade' : 'trades'}` : activityDates.has(d.at) ? 'Activity' : 'No activity'}
                </div>
              </button>
            );
          })}
        </div>
        {selectedDay && <a className="ledger-button" href="#daily-progress-report">View selected day</a>}
      </section>

      {selectedDay && (
        <DailyProgressReport key={selectedDay.at} w={w} paper={paper} date={selectedDay.at} asOf={asOf} restDay={selectedDay.rest} />
      )}

      <details className="ledger-detail-panel ledger-more text-xs">
        <summary>Weekly comparison</summary>
        <div className="ledger-detail-split py-3">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 font-mono">
            <div className="border border-[var(--border)] bg-[var(--bg)] p-3">
              <div className="font-sans text-[11px] text-[var(--muted)]">Recent 7 Days</div>
              <div className="text-lg font-semibold mt-1">{weekly.recent.score ?? '—'} / 100</div>
              <div className="text-[11px] text-[var(--muted)]">{weekly.recent.count} complete trades</div>
            </div>
            <div className="border border-[var(--border)] bg-[var(--bg)] p-3">
              <div className="font-sans text-[11px] text-[var(--muted)]">Previous 7 Days</div>
              <div className="text-lg font-semibold mt-1">{weekly.previous.score ?? '—'} / 100</div>
              <div className="text-[11px] text-[var(--muted)]">{weekly.previous.count} complete trades</div>
            </div>
          </div>
          <p className="text-[11px] text-[var(--muted)]">
            Unmatched records ({b.unmatched}), ambiguous matches ({b.ambiguous}), and historical external Guard violations ({b.violations}) remain visible separately.
          </p>
        </div>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold border-b border-[var(--border)] pb-3">Milestones &amp; Risk Discipline</h3>
          <div className="border border-[var(--border)] bg-[var(--bg)] p-3 font-mono">
            {totalRisk - failedRisk} / {totalRisk} known risk checks respected your planned risk limit over the last {windowDays} days.
          </div>
          <p className="text-[var(--fg-secondary)] leading-relaxed">
            {a.best >= 5
              ? 'Milestone achieved: Five consecutive eligible adherent executions with zero recorded risk failures or Guard warnings.'
              : 'Next milestone: Five adherent executions in succession whenever you next choose to participate.'}
          </p>
        </section>
        </div>
      </details>
    </div>
  );
}

export function EclipsePage({
  w,
  onSaveRecovery,
}: {
  w: Workspace;
  onSaveRecovery: (next: Recovery, expected: Recovery) => Promise<void>;
}) {
  const r = w.recovery;
  const b = behavior(w);
  const [notes, setNotes] = useState(r.notes);
  const [completed, setCompleted] = useState<number[]>(() => r.completed ?? []);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  React.useEffect(() => {
    setNotes(r.notes);
    setCompleted(r.completed ?? []);
  }, [r]);

  const completedCount = completed.length;
  const progressPct = Math.round((completedCount / recoverySteps.length) * 100);

  const saveState = async (activeState: boolean) => {
    setBusy(true);
    setMsg('');
    try {
      await onSaveRecovery(
        {
          active: activeState,
          startedAt: activeState ? r.startedAt || new Date().toISOString() : undefined,
          endedAt: !activeState && r.active ? new Date().toISOString() : undefined,
          notes,
          completed: completed.slice().sort((a, b) => a - b),
        },
        r
      );
      setMsg(activeState ? 'Eclipse pause active. Reflection saved.' : 'Returned to active workspace readiness.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ledger-detail-page space-y-6">
      <header className="cx-eclipse-head">
        <div className="cx-eclipse-disc cx-pulse" aria-hidden="true" />
        <div className="cx-eyebrow">Eclipse · voluntary pause</div>
        <h1 className="cx-eclipse-title">
          {r.active ? <>You are taking a <span className="cx-grad-text">pause</span></> : <>Take a pause before your <span className="cx-grad-text">next trade</span></>}
        </h1>
        <p>Notes stay private and are never sent to AI coaching.</p>
      </header>
      <section className="ledger-detail-panel ledger-calm-panel ledger-calm-grid ledger-eclipse-surface">
        <div className="ledger-reading-panel space-y-4">
          <div role="status" className="ledger-calm-status">
            <span aria-hidden="true" /> {r.active ? 'Paper entries paused' : 'Paper entries open'}
          </div>
          <h2 className="text-2xl font-bold text-[var(--fg)]">
            Trading pause
          </h2>
          <p className="text-sm text-[var(--fg-secondary)] leading-relaxed">
            Pause new paper entries whenever you need a break. You can still reduce or close open positions.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {!r.active ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void saveState(true)}
                className="cx-pill-btn inline-flex items-center gap-2"
              >
                <PauseCircle className="w-4 h-4" />
                Start trading pause
              </button>
            ) : (
              <button
                type="button"
                disabled={busy || completedCount < recoverySteps.length}
                onClick={() => void saveState(false)}
                className="cx-pill-btn inline-flex items-center gap-2"
              >
                <PlayCircle className="w-4 h-4" />
                Complete return-to-trading review
              </button>
            )}
          </div>
          {r.startedAt && r.active && (
            <div className="font-mono text-[11px] text-[var(--muted)]">
              Paused since {new Date(r.startedAt).toLocaleString()}
            </div>
          )}
          {msg && <p role="status" className="text-xs text-[var(--muted)]">{msg}</p>}
        </div>
        <BreathingGuide />
      </section>

      <div className="space-y-4">
        {/* Structured Return-to-Trading Checklist */}
        <section className="ledger-detail-panel space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
            <h3 className="text-sm font-semibold">Return-to-Trading Checklist</h3>
            <span className="font-mono text-xs">{completedCount}/{recoverySteps.length} complete</span>
          </div>
          <progress className="ledger-recovery-progress" max={100} value={progressPct} aria-label="Return checklist progress" />
          <div className="ledger-form-grid">
            {recoverySteps.map((step, i) => {
              const checked = completed.includes(i);
              return (
                <button
                  key={step}
                  type="button"
                  aria-pressed={checked}
                  onClick={() =>
                    setCompleted((old) => (old.includes(i) ? old.filter((v) => v !== i) : [...old, i]))
                  }
                  className="ledger-check-item"
                >
                  {checked ? (
                    <CheckSquare className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 shrink-0 mt-0.5 text-[var(--muted)]" />
                  )}
                  <span>{step}</span>
                </button>
              );
            })}
          </div>

          <div className="border-t border-[var(--border)] pt-3 text-xs space-y-1.5">
            <div className="font-semibold">Recent Behavioral Observations</div>
            <div className="font-mono text-[11px] text-[var(--muted)]">
              Leverage over plan: {b.leverage} · Rapid re-entries (&lt;15m): {b.rapid} · Unmatched records: {b.unmatched}
            </div>
          </div>
        </section>

        {/* Private Reflection Journal */}
        <details className="ledger-detail-panel ledger-more">
          <summary>Private reflection</summary>
          <p className="mb-3 text-xs text-[var(--muted)]">Private notes stay in your workspace and are never sent to AI coaching.</p>

          <textarea
            rows={8}
            maxLength={2000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Write what triggered your recent deviation, what market context surrounded it, and what single boundary you will honor on your next session."
            className="w-full border border-[var(--border-strong)] bg-[var(--bg)] p-3 text-xs leading-relaxed"
          />

          <div className="flex items-center justify-between gap-3">
            <span className="font-mono text-[11px] text-[var(--muted)]">{notes.length} / 2000</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveState(r.active)}
              className="px-4 py-2 border border-[var(--border-strong)] text-xs font-medium hover:border-[var(--fg)] cursor-pointer"
            >
              Save reflection
            </button>
          </div>
        </details>
      </div>
    </div>
  );
}


function BreathingGuide() {
  const [phase, setPhase] = useState<'rest' | 'in' | 'out'>('rest');

  React.useEffect(() => {
    if (phase === 'rest') return;
    const timer = window.setTimeout(() => setPhase(phase === 'in' ? 'out' : 'in'), phase === 'in' ? 4000 : 6000);
    return () => window.clearTimeout(timer);
  }, [phase]);

  return (
    <div className="ledger-breathing">
      <h2 className="text-sm font-semibold">A quiet moment</h2>
      <span className="ledger-breathe-ring" data-phase={phase} aria-hidden="true" />
      <p className="text-sm" role="status">
        {phase === 'in' ? 'Breathe in gently' : phase === 'out' ? 'Breathe out slowly' : 'Breathe at a comfortable pace.'}
      </p>
      <button className="ledger-button" type="button" onClick={() => setPhase(phase === 'rest' ? 'in' : 'rest')}>
        {phase === 'rest' ? 'Start breathing guide' : 'Stop breathing guide'}
      </button>
    </div>
  );
}
