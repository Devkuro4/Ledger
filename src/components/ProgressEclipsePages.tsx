import React, { useState } from 'react';
import { Check, PauseCircle, PlayCircle } from 'lucide-react';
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
  const activityDates = new Set(
    [
      ...paper.events.map((event) => event.at),
      ...w.executions.map((execution) => execution.openedAt),
      ...w.plans.map((plan) => plan.committedAt),
      ...(w.guardState?.decisions ?? []).map((decision) => decision.at),
    ].flatMap((value) => {
      const time = Date.parse(value);
      return Number.isFinite(time) && time <= asOf ? [new Date(time).toISOString().slice(0, 10)] : [];
    })
  );

  const [windowDays, setWindowDays] = useState<7 | 14 | 30>(7);
  const [selectedDate, setSelectedDate] = useState<string>(allDays.at(-1)?.at ?? '');

  const visibleDays = allDays.slice(-windowDays);
  const selectedDay = visibleDays.find((d) => d.at === selectedDate) ?? visibleDays.at(-1) ?? null;

  const totalRisk = visibleDays.reduce((n, d) => n + d.riskKnown, 0);
  const failedRisk = visibleDays.reduce((n, d) => n + d.riskFailed, 0);

  return (
    <div className="ledger-detail-page space-y-6">
      <header className="ledger-overview-heading">
        <div>
          <h1>Progress</h1>
          <p>Track adherence and review individual trading days.</p>
        </div>
      </header>
      <dl className="ledger-stat-rack" aria-label="Progress overview">
        {[
          ['Current streak', String(a.streak)],
          ['Best streak', String(a.best)],
          ['Complete evidence', String(a.eligible)],
          ['Average Complete Score', stats.score === null ? '—' : `${stats.score} / 100`],
        ].map(([k, val]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{val}</dd>
          </div>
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
                data-day-state={
                  d.riskFailed > 0
                    ? 'warning'
                    : d.rest
                      ? 'rest'
                      : d.count || activityDates.has(d.at)
                        ? 'recorded'
                        : 'empty'
                }
              >
                <time dateTime={d.at} className="text-xs">
                  {new Date(d.at).toLocaleDateString(undefined, {
                    weekday: 'short',
                    day: 'numeric',
                    timeZone: 'UTC',
                  })}
                </time>
                <div className="text-[11px] text-[var(--muted)] mt-1">
                  {d.rest
                    ? 'Rest day'
                    : d.riskFailed > 0
                      ? `${d.riskFailed} risk ${d.riskFailed === 1 ? 'failure' : 'failures'}`
                      : d.count
                        ? `${d.count} ${d.count === 1 ? 'trade' : 'trades'}`
                        : activityDates.has(d.at)
                          ? 'Activity'
                          : 'No activity'}
                </div>
              </button>
            );
          })}
        </div>
        {selectedDay && (
          <a className="ledger-button" href="#daily-progress-report">
            View selected day
          </a>
        )}
      </section>

      {selectedDay && (
        <DailyProgressReport
          key={selectedDay.at}
          w={w}
          paper={paper}
          date={selectedDay.at}
          asOf={asOf}
          restDay={selectedDay.rest}
        />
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
              Unmatched records ({b.unmatched}), ambiguous matches ({b.ambiguous}), and historical external Guard
              violations ({b.violations}) remain visible separately.
            </p>
          </div>

          <section className="space-y-3">
            <h3 className="text-sm font-semibold border-b border-[var(--border)] pb-3">
              Milestones &amp; Risk Discipline
            </h3>
            <div className="border border-[var(--border)] bg-[var(--bg)] p-3 font-mono">
              {totalRisk - failedRisk} / {totalRisk} known risk checks respected your planned risk limit over the last{' '}
              {windowDays} days.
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

const PILL_STEPS = [
  { idx: 0, label: 'Review today’s plan' },
  { idx: 1, label: 'Note how you feel' },
  { idx: 2, label: 'Confirm your stop level' },
];

export function EclipsePage({
  w,
  onSaveRecovery,
  onReturnWorkspace,
}: {
  w: Workspace;
  onSaveRecovery: (next: Recovery, expected: Recovery) => Promise<void>;
  onReturnWorkspace?: () => void;
}) {
  const r = w.recovery;
  const b = behavior(w);
  const [notes, setNotes] = useState(r.notes);
  const [completed, setCompleted] = useState<number[]>(() => r.completed ?? []);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [phase, setPhase] = useState<'rest' | 'in' | 'out'>('rest');

  React.useEffect(() => {
    setNotes(r.notes);
    setCompleted(r.completed ?? []);
  }, [r]);

  React.useEffect(() => {
    if (phase === 'rest') return;
    const timer = window.setTimeout(() => setPhase(phase === 'in' ? 'out' : 'in'), phase === 'in' ? 4000 : 6000);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const toggleStep = (idx: number) => {
    setCompleted((old) => (old.includes(idx) ? old.filter((v) => v !== idx) : [...old, idx]));
  };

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
      setMsg(activeState ? 'Eclipse pause active. Reflection saved.' : 'Returned to workspace readiness.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleReturn = async () => {
    if (r.active) {
      await saveState(false);
    }
    onReturnWorkspace?.();
  };

  return (
    <>
      <div className="cx-stage">
        {/* Centered Eclipse Disc (left:440, top:10 relative to 66px topbar, 220x220) */}
        <div
          className={`cx-abs ${phase !== 'rest' ? 'cx-eclipse-disc-breathe' : ''}`}
          onClick={() => setPhase((p) => (p === 'rest' ? 'in' : 'rest'))}
          title="Click to toggle breathing guide"
          style={{
            left: 440,
            top: 10,
            width: 220,
            height: 220,
            borderRadius: '50%',
            background: '#000',
            cursor: 'pointer',
            boxShadow:
              '0 0 0 2px #fff, 0 0 40px 6px rgba(255,255,255,.7), 0 0 120px 40px rgba(255,255,255,.28), inset 0 0 40px rgba(255,255,255,.12)',
          }}
        />

        {/* Centered Headline Block (left:0, top:256, width:1100) */}
        <div className="cx-abs" style={{ left: 0, top: 256, width: 1100, textAlign: 'center' }}>
          <div className="cx-k">
            Eclipse · {phase === 'in' ? 'breathe in gently' : phase === 'out' ? 'breathe out slowly' : r.active ? 'pause active' : 'voluntary pause'}
          </div>
          <div style={{ fontSize: 44, fontWeight: 700, letterSpacing: '-0.03em', margin: '8px 0 8px' }}>
            Take a pause before your <span className="cx-t">next trade</span>
          </div>
          <div style={{ fontSize: 15, color: 'var(--cx-muted)' }}>
            Notes stay private and are never sent to AI coaching.
          </div>
        </div>

        {/* 3 Interactive Pill Checklist Chips (left:0, top:392, width:1100) */}
        <div
          className="cx-abs"
          style={{
            left: 0,
            top: 392,
            width: 1100,
            display: 'flex',
            justifyContent: 'center',
            gap: 16,
            flexWrap: 'wrap',
          }}
        >
          {PILL_STEPS.map(({ idx, label }) => {
            const checked = completed.includes(idx);
            return (
              <button
                key={idx}
                type="button"
                aria-pressed={checked}
                onClick={() => toggleStep(idx)}
                className="cx-g cursor-pointer transition-colors hover:border-white/30"
                style={{
                  position: 'static',
                  padding: '14px 22px',
                  borderRadius: 99,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  fontSize: 14,
                  color: 'var(--cx-text)',
                  borderColor: checked ? 'rgba(255,255,255,0.4)' : undefined,
                }}
              >
                <span
                  style={{
                    width: 14,
                    height: 14,
                    border: '1.5px solid currentColor',
                    borderRadius: '50%',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: checked ? '#fff' : 'transparent',
                    color: '#050505',
                  }}
                >
                  {checked && <Check size={10} strokeWidth={3} />}
                </span>
                {label}
              </button>
            );
          })}
        </div>

        {/* Centered CTA Button (left:0, top:482, width:1100) */}
        <div className="cx-abs" style={{ left: 0, top: 482, width: 1100, textAlign: 'center' }}>
          <button type="button" disabled={busy} onClick={() => void handleReturn()} className="cx-btn">
            Return to workspace
          </button>
        </div>
      </div>

      {/* Below-the-fold Private Reflection, Pause Toggle & Behavioral Summary */}
      <div className="cx-below-fold">
        <section className="cx-g flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="cx-k">Trading pause status</div>
            <div className="text-sm font-medium">
              {r.active ? 'New paper entries paused · Exits remain open' : 'Paper entries open'}
            </div>
            {msg && <p role="status" className="text-xs text-[var(--cx-muted)]">{msg}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPhase((p) => (p === 'rest' ? 'in' : 'rest'))}
              className="cx-pill cx-pill-btn"
            >
              {phase === 'rest' ? 'Start breathing guide' : 'Stop breathing guide'}
            </button>
            {!r.active ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void saveState(true)}
                className="cx-pill cx-pill-btn inline-flex items-center gap-1.5"
              >
                <PauseCircle size={14} /> Activate pause
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void saveState(false)}
                className="cx-pill cx-pill-btn on inline-flex items-center gap-1.5"
              >
                <PlayCircle size={14} /> End pause
              </button>
            )}
          </div>
        </section>

        <details className="cx-details">
          <summary>
            <span>Private reflection journal &amp; behavioral summary</span>
            <span className="cx-k">{completed.length} / {recoverySteps.length} steps</span>
          </summary>
          <div className="space-y-4">
            <div className="cx-m text-xs text-[var(--cx-muted)]">
              Leverage over plan: {b.leverage} · Rapid re-entries (&lt;15m): {b.rapid} · Unmatched records: {b.unmatched}
            </div>
            <textarea
              rows={6}
              maxLength={2000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Write what triggered your recent deviation, what market context surrounded it, and what single boundary you will honor on your next session."
              className="cx-textarea text-xs leading-relaxed"
            />
            <div className="flex items-center justify-between gap-3">
              <span className="cx-m text-[11px] text-[var(--cx-muted)]">{notes.length} / 2000</span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void saveState(r.active)}
                className="cx-btn !py-2 !px-4 text-xs"
              >
                Save reflection
              </button>
            </div>
          </div>
        </details>
      </div>
    </>
  );
}
