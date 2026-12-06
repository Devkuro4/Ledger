import React, { useRef, useState } from 'react';
import { Check, PauseCircle, PlayCircle } from 'lucide-react';
import type { Workspace } from '../workspace';
import type { Paper } from '../paper';
import { summary } from '../workspace';
import { commitmentStreak, intelligence, weeklyReview } from '../intelligence';
import { behavior, dailyProgress, type Recovery } from '../review-model';
import { recoverySteps } from '../safety';
import { DailyProgressReport } from './DailyProgressReport';

export function ProgressPage({ w, paper }: { w: Workspace; paper: Paper }) {
  const a = intelligence(w);
  const weekly = weeklyReview(w);
  const commitments = commitmentStreak(w);
  const b = behavior(w);
  const stats = summary(w);
  const asOf = Date.now();
  const allDays = dailyProgress(w, asOf, 30);
  const compareRef = useRef<HTMLDetailsElement>(null);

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

  const headline =
    a.eligible === 0 && b.count === 0
      ? 'No trades recorded yet'
      : weekly.recent.score !== null && weekly.previous.score !== null
        ? weekly.recent.score > weekly.previous.score
          ? 'Plan adherence improved this week'
          : weekly.recent.score === weekly.previous.score
            ? 'Plan adherence held steady this week'
            : 'Plan adherence dipped this week'
        : 'Build your discipline baseline';

  const reasonText =
    a.eligible === 0 && b.count === 0
      ? 'Commit a plan and record a trade to track streaks and weekly comparisons. Rest days never break your streak.'
      : weekly.recent.score !== null && weekly.previous.score !== null
        ? `Recent 7 days: ${weekly.recent.score}/100 across ${weekly.recent.count} assessed trades vs ${weekly.previous.score}/100 across ${weekly.previous.count} trades previously.`
        : `Recent 7 days: ${weekly.recent.score ?? '—'}/100 across ${weekly.recent.count} assessed trades. Rest days are respected without forcing trades.`;

  return (
    <div className="cx-page">
      {/* Five-Second Readability Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="cx-k">Progress · You vs. You</div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">{headline}</h1>
          <p className="text-xs text-[var(--cx-subtle)] max-w-2xl">{reasonText}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (compareRef.current) {
              compareRef.current.open = true;
              compareRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          }}
          className="cx-pill cx-pill-btn on !py-1.5 !px-3.5 text-xs shrink-0"
        >
          Compare periods &amp; sample sizes
        </button>
      </div>

      {/* Stat Rack */}
      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          ['Current streak', `${commitments.streak} commitments`],
          ['Personal best', `${commitments.best} commitments`],
          ['Complete evidence', `${a.eligible} trades`],
          ['Discipline average', stats.score === null ? '—' : `${stats.score} / 100`],
        ].map(([k, val]) => (
          <div key={k} className="cx-g !py-3.5 !px-4">
            <dt className="cx-k">{k}</dt>
            <dd className="cx-m text-xl font-bold mt-1">{val}</dd>
          </div>
        ))}
      </dl>

      <section className="cx-g space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--cx-line)] pb-3">
          <div>
            <h2 className="text-sm font-semibold">Discipline calendar</h2>
            <p className="text-[11px] text-[var(--cx-muted)]">
              Select a UTC day to inspect trades, rest days, and missing activity separately.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {([7, 14, 30] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setWindowDays(d)}
                aria-pressed={windowDays === d}
                className={`cx-pill cx-pill-btn cx-m !py-1 !px-3 text-[11px] ${windowDays === d ? 'on' : ''}`}
              >
                {d} days
              </button>
            ))}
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
                    ? 'Rest day (safe)'
                    : d.riskFailed > 0
                      ? `${d.riskFailed} risk ${d.riskFailed === 1 ? 'failure' : 'failures'}`
                      : d.count
                        ? `${d.count} ${d.count === 1 ? 'trade' : 'trades'}`
                        : activityDates.has(d.at)
                          ? 'Activity'
                          : 'No records'}
                </div>
              </button>
            );
          })}
        </div>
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

      <details ref={compareRef} className="cx-details text-xs">
        <summary>
          <span>More · Weekly period comparison &amp; milestones</span>
          <span className="cx-k">
            {weekly.recent.count} vs {weekly.previous.count} trades
          </span>
        </summary>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 cx-m">
              <div className="border border-[var(--cx-line)] rounded-xl p-3">
                <div className="font-sans text-[11px] text-[var(--cx-muted)]">Recent 7 Days</div>
                <div className="text-lg font-semibold mt-1">{weekly.recent.score ?? '—'} / 100</div>
                <div className="text-[11px] text-[var(--cx-muted)]">{weekly.recent.count} assessed trades</div>
              </div>
              <div className="border border-[var(--cx-line)] rounded-xl p-3">
                <div className="font-sans text-[11px] text-[var(--cx-muted)]">Previous 7 Days</div>
                <div className="text-lg font-semibold mt-1">{weekly.previous.score ?? '—'} / 100</div>
                <div className="text-[11px] text-[var(--cx-muted)]">{weekly.previous.count} assessed trades</div>
              </div>
            </div>
            <p className="text-[11px] text-[var(--cx-muted)]">
              Unmatched records ({b.unmatched}), ambiguous matches ({b.ambiguous}), and historical external Guard
              violations ({b.violations}) remain visible separately.
            </p>
          </div>

          <section className="space-y-2.5">
            <div className="cx-k">Milestones &amp; Risk Discipline</div>
            <div className="border border-[var(--cx-line)] rounded-xl p-3 cx-m">
              {totalRisk - failedRisk} / {totalRisk} known risk checks respected your planned risk limit over the last{' '}
              {windowDays} days.
            </div>
            <p className="text-[var(--cx-subtle)] leading-relaxed">
              {commitments.best >= 5
                ? 'Milestone achieved: Five consecutive eligible adherent trades with zero recorded risk failures or Guard warnings.'
                : 'Next milestone: Five adherent trades in succession whenever you next choose to participate.'}
            </p>
          </section>
        </div>
      </details>
    </div>
  );
}

const PILL_STEPS = [
  { idx: 0, label: 'Review recent decisions' },
  { idx: 1, label: 'Note how you feel' },
  { idx: 2, label: 'Revisit stop & risk rules' },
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
      setMsg(activeState ? 'New entries paused. Reflection saved.' : 'Entries resumed. Returned to readiness.');
      return true;
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleReturn = async () => {
    const changed = notes !== r.notes || completed.length !== (r.completed ?? []).length ||
      completed.some(idx => !(r.completed ?? []).includes(idx));
    if ((r.active || changed) && !(await saveState(false))) return;
    onReturnWorkspace?.();
  };

  const totalFlags = b.leverage + b.rapid + b.violations;

  return (
    <div className="cx-page">
      {/* Centered Eclipse Sanctuary Card / Stack */}
      <section className="flex flex-col items-center text-center pt-4 pb-2 space-y-6">
        <button type="button" aria-label="Toggle breathing guide" aria-pressed={phase !== 'rest'}
          className={phase !== 'rest' ? 'cx-eclipse-disc-breathe' : ''}
          onClick={() => setPhase((p) => (p === 'rest' ? 'in' : 'rest'))}
          title="Click to toggle breathing guide"
          style={{
            width: 196,
            height: 196,
            borderRadius: '50%',
            background: '#000',
            cursor: 'pointer',
            boxShadow:
              '0 0 0 2px #fff, 0 0 40px 6px rgba(255,255,255,.7), 0 0 110px 36px rgba(255,255,255,.26), inset 0 0 40px rgba(255,255,255,.12)',
          }}
        />

        <div className="space-y-2">
          <div className="cx-k">
            Eclipse · {phase === 'in' ? 'breathe in gently' : phase === 'out' ? 'breathe out slowly' : r.active ? 'new entries paused' : 'voluntary reset'}
          </div>
          <h1 className="text-2xl sm:text-5xl font-bold tracking-tight">
            {r.active ? (
              <>New entries paused · <span className="cx-t">Closing stays open</span></>
            ) : (
              <>Want to take a break before your <span className="cx-t">next trade?</span></>
            )}
          </h1>
          <p className="text-xs sm:text-[15px] text-[var(--cx-muted)] max-w-xl mx-auto">
            {r.active
              ? 'New paper entries are paused until you choose to resume. Closing or reducing open positions is always available.'
              : 'Optional reflection and voluntary cooldown. Closing an open position is never blocked. Notes stay private and are never sent to AI.'}
          </p>
          {totalFlags > 0 && !r.active && (
            <p className="cx-m text-[11px] text-[var(--fin-warn)]">
              Suggested reflection: {totalFlags} recent rule or rapid re-entry flag{totalFlags === 1 ? '' : 's'} detected.
            </p>
          )}
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          {PILL_STEPS.map(({ idx, label }) => {
            const checked = completed.includes(idx);
            return (
              <button
                key={idx}
                type="button"
                aria-pressed={checked}
                onClick={() => toggleStep(idx)}
                className="cx-g cursor-pointer transition-colors hover:border-[var(--cx-text)] !rounded-full !py-3 !px-5 flex items-center gap-2.5 text-sm text-[var(--cx-text)]"
                style={{
                  borderColor: checked ? 'var(--cx-text)' : undefined,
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
                    background: checked ? 'var(--cx-text)' : 'transparent',
                    color: 'var(--cx-shroud)',
                  }}
                >
                  {checked && <Check size={10} strokeWidth={3} />}
                </span>
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          {!r.active ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveState(true)}
              className="cx-pill cx-pill-btn !py-2.5 !px-5 text-xs inline-flex items-center gap-1.5"
            >
              <PauseCircle size={14} /> Pause new entries
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveState(false)}
              className="cx-btn !py-2.5 !px-5 text-xs inline-flex items-center gap-1.5"
            >
              <PlayCircle size={14} /> Resume when ready
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => void handleReturn()} className="cx-pill cx-pill-btn !py-2.5 !px-5 text-xs">
            Return to workspace
          </button>
        </div>
      </section>

      {/* Pause Status & Controls */}
      <section className="cx-g flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="cx-k">Trading pause status</div>
          <div className="text-sm font-medium">
            {r.active ? 'New entries paused · Closing positions is still available' : 'Entries open · Voluntary pause off'}
          </div>
          {msg && (
            <p role="status" className="text-xs text-[var(--cx-muted)]">
              {msg}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPhase((p) => (p === 'rest' ? 'in' : 'rest'))}
            className="cx-pill cx-pill-btn"
          >
            {phase === 'rest' ? 'Start breathing guide' : 'Stop breathing guide'}
          </button>
        </div>
      </section>

      <details className="cx-details">
        <summary>
          <span>More · Private reflection journal &amp; recent deviations</span>
          <span className="cx-k">
            {completed.length} / {recoverySteps.length} checklist steps
          </span>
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
  );
}
