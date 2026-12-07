import { LanternConversation } from './LanternConversation';
import type { Coaching } from '../review-model';
import {behaviorSignals} from '../behavior-signals';
import React, { useRef, useState } from 'react';
import { Check, PauseCircle, PlayCircle } from 'lucide-react';
import type { Workspace } from '../workspace';
import type { Paper } from '../paper';
import { summary } from '../workspace';
import { commitmentStreak, intelligence, weeklyReview } from '../intelligence';
import { behavior, dailyProgress, type Recovery } from '../review-model';
import { bounds, plannedMetrics, planState } from '../commit-model';
import './eclipse-guide.css';
import { WorkspaceButton } from './WorkspaceButton';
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

  const recentSignals = behaviorSignals(w.executions).signals.filter(s => { const e=w.executions.find(e=>e.id===s.executionId); const t=Date.parse(e?.openedAt ?? ''); return t <= asOf && t > asOf-7*86400000; });
  const recentLarger = recentSignals.filter(s=>s.larger).length;
  const recentComparable = recentSignals.filter(s=>s.comparable).length;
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
          <p className="text-xs text-[var(--cx-subtle)] max-w-2xl">{reasonText}</p>{recentComparable > 0 && <p className="text-xs text-[var(--cx-muted)]">Last 7 days: {recentLarger} of {recentComparable} comparable entries after recorded losses used a larger size.</p>}
        </div>
        <WorkspaceButton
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
        </WorkspaceButton>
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
              <WorkspaceButton
                key={d}
                type="button"
                onClick={() => setWindowDays(d)}
                aria-pressed={windowDays === d}
                className={`cx-pill cx-pill-btn cx-m !py-1 !px-3 text-[11px] ${windowDays === d ? 'on' : ''}`}
              >
                {d} days
              </WorkspaceButton>
            ))}
          </div>
        </div>

        <div className="ledger-calendar" role="group" aria-label="Trading days">
          {visibleDays.map((d) => {
            const active = selectedDay?.at === d.at;
            return (
              <WorkspaceButton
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
              </WorkspaceButton>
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
          <div className="space-y-3">
            <div className="grid grid-cols-2 border-y border-[var(--cx-line)] divide-x divide-[var(--cx-line)] cx-m">
              <div className="py-3 pr-3">
                <div className="font-sans text-[11px] text-[var(--cx-muted)]">Recent 7 Days</div>
                <div className="text-lg font-semibold mt-1">{weekly.recent.score ?? '—'} / 100</div>
                <div className="text-[11px] text-[var(--cx-muted)]">{weekly.recent.count} assessed trades</div>
              </div>
              <div className="py-3 pl-4">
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
            <div className="border-y border-[var(--cx-line)] py-3 cx-m">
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

const ECLIPSE_STEPS = ['Review your plan', 'Note how you feel', 'Confirm your stop level'] as const;
const ECLIPSE_FEELINGS = ['Calm', 'Focused', 'Anxious', 'Frustrated', 'Tired', 'Excited'];
const planNumber = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 12 });

export function EclipsePage({
  w,
  paper,
  onOpenCommit,
  onSaveRecovery,
  onReturnWorkspace,
  signedIn, onSaveCoaching, onJournal,
}: {
  w: Workspace;
  paper: Paper;
  onOpenCommit: () => void;
  onSaveRecovery: (next: Recovery, expected: Recovery) => Promise<void>;
  onReturnWorkspace: () => void;
  signedIn: boolean;
  onSaveCoaching: (value: Coaching | undefined, expected: Coaching | undefined, expectedMemory?: string) => Promise<void>;
  onJournal: () => void;
}) {
  const r = w.recovery;
  const b = behavior(w);
  const [notes, setNotes] = useState(r.notes);
  const [step, setStep] = useState<number | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState(r.planReview?.planId ?? '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [phase, setPhase] = useState<'rest' | 'in' | 'out'>('rest');

  React.useEffect(() => {
    setNotes(r.notes);
  }, [r.notes]);

  const committed = w.plans
    .filter((plan) => planState(plan, w.plans, w.executions, paper.positions) === 'committed')
    .sort((first, second) => Date.parse(second.committedAt) - Date.parse(first.committedAt));
  const plan = committed.find((item) => item.id === selectedPlanId) ?? committed[0];
  const planReview = plan && r.planReview?.planId === plan.id ? r.planReview : undefined;
  const reviewed = !!planReview && r.completed?.includes(0) === true;
  const noted = r.completed?.includes(1) === true && !!r.notes.trim();
  const confirmed = !!planReview && planReview.confirmedStop === plan?.stop && r.completed?.includes(2) === true;
  const completed = [reviewed, noted, confirmed];
  const range = plan ? bounds(plan) : null;
  const risk = plan ? plannedMetrics(plan).risk : null;

  React.useEffect(() => {
    if (phase === 'rest') return;
    const timer = window.setTimeout(() => setPhase(phase === 'in' ? 'out' : 'in'), phase === 'in' ? 4000 : 6000);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const saveState = async (next: Recovery, success: string) => {
    setBusy(true);
    setMsg('');
    try {
      await onSaveRecovery(next, r);
      setMsg(success);
      return true;
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const setPause = (active: boolean) => {
    const now = new Date().toISOString();
    return saveState(
      active
        ? { ...r, active, notes, startedAt: now, endedAt: undefined, until: undefined }
        : { ...r, active, notes, endedAt: now, until: undefined },
      active ? 'New paper entries paused.' : 'Paper entries resumed.',
    );
  };

  const saveStep = async (index: number) => {
    if (index === 1 && !notes.trim()) return;
    if (index !== 1 && !plan) return;
    const next: Recovery = { ...r, notes: index === 1 ? notes.trim() : r.notes };
    const done = new Set(r.completed ?? []);
    if (plan && index !== 1) {
      if (plan.id !== r.planReview?.planId) {
        done.delete(0);
        done.delete(2);
      }
      next.planReview = index === 2 ? { planId: plan.id, confirmedStop: plan.stop } : { ...planReview, planId: plan.id };
    }
    done.add(index);
    next.completed = [...done].sort((first, second) => first - second);
    await saveState(next, ['Plan review saved.', 'Private note saved.', 'Planned stop confirmed.'][index]);
  };

  const handleReturn = async () => {
    if (notes !== r.notes && !(await saveState({ ...r, notes }, 'Private note saved.'))) return;
    onReturnWorkspace();
  };

  const totalFlags = b.leverage + b.rapid + b.violations + b.largerAfterLoss;

  return (
    <div className="cx-page calm-eclipse">
      <section className="eclipse-sanctuary">
        <div className="eclipse-orbit">
          <WorkspaceButton aria-label="Toggle breathing guide" aria-pressed={phase !== 'rest'} className="eclipse-disc" data-phase={phase}
            onClick={() => setPhase(p => p === 'rest' ? 'in' : 'rest')} title="Toggle breathing guide" />
          <span className="eclipse-breathe-label">{phase === 'in' ? 'Breathe in · 4 seconds' : phase === 'out' ? 'Breathe out · 6 seconds' : 'A moment for yourself'}</span>
        </div>
        <div className="eclipse-content">
        <div className="space-y-2">
          <div className="cx-k">
            Eclipse · {phase === 'in' ? 'breathe in gently' : phase === 'out' ? 'breathe out slowly' : r.active ? 'new entries paused' : 'voluntary reset'}
          </div>
          <h1 className="text-2xl sm:text-5xl font-bold tracking-tight">
            {r.active ? (
              <>Take your time.</>
            ) : (
              <>Pause. Find your focus.</>
            )}
          </h1>
          <p className="text-xs sm:text-[15px] text-[var(--cx-muted)] max-w-xl mx-auto">
            {r.active
              ? 'New entries are paused. Closing positions stays available.'
              : 'A voluntary reset. Closing positions always stays available.'}
          </p>
          {totalFlags > 0 && !r.active && (
            <p className="cx-m text-[11px] text-[var(--fin-warn)]">
              Suggested reflection: {totalFlags} recorded behavior or rule flag{totalFlags === 1 ? '' : 's'} detected.
            </p>
          )}
        </div>

        <div className="eclipse-reset-header"><h2 className="cx-k">Guided reset</h2><span>{completed.filter(Boolean).length} / {ECLIPSE_STEPS.length} complete</span></div>
        <div className="eclipse-step-controls" aria-label="Guided reset">
          {ECLIPSE_STEPS.map((label, index) => (
            <WorkspaceButton
              key={label}
              type="button"
              aria-expanded={step === index}
              aria-controls="eclipse-step-panel"
              onClick={() => setStep(step === index ? null : index)}
              className="eclipse-step-button cx-g"
            >
              <span className="eclipse-step-indicator" data-complete={completed[index]} aria-hidden="true">
                {completed[index] ? <Check size={14} strokeWidth={2} /> : index + 1}
              </span>
              {label}
              {completed[index] && <span className="sr-only"> (completed)</span>}
            </WorkspaceButton>
          ))}
        </div>

        {step !== null && (
          <section id="eclipse-step-panel" className="eclipse-step-panel cx-g" aria-label={ECLIPSE_STEPS[step]}>
            <h2>{ECLIPSE_STEPS[step]}</h2>
            {step === 1 ? (
              <>
                <p>Your note stays in your private journal and is excluded from AI coaching.</p>
                <div className="eclipse-feelings" aria-label="Add a feeling to your note">
                  {ECLIPSE_FEELINGS.map((feeling) => (
                    <WorkspaceButton key={feeling} type="button" className="cx-pill cx-pill-btn" disabled={busy}
                      onClick={() => setNotes((current) => [current.trim(), feeling].filter(Boolean).join('\n').slice(0, 4000))}>
                      {feeling}
                    </WorkspaceButton>
                  ))}
                </div>
                <label className="eclipse-field">
                  <span>Private note</span>
                  <textarea rows={3} maxLength={4000} value={notes} disabled={busy} onChange={(event) => setNotes(event.target.value)}
                    placeholder="How do you feel about your next trade?" className="cx-textarea" />
                </label>
                <WorkspaceButton type="button" className="cx-btn" disabled={busy || !notes.trim()} onClick={() => void saveStep(1)}>Save private note</WorkspaceButton>
              </>
            ) : plan && range ? (
              <>
                <label className="eclipse-field">
                  <span>Committed plan</span>
                  <select value={plan.id} disabled={busy} onChange={(event) => setSelectedPlanId(event.target.value)} className="cx-textarea">
                    {committed.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.market} · {item.side} · {item.setup || `Entry ${planNumber.format(item.entry)}`}
                      </option>
                    ))}
                  </select>
                </label>
                <dl className="eclipse-plan-levels">
                  {step === 0 && (
                    <div>
                      <dt>Planned entry</dt>
                      <dd>{planNumber.format(range[0])}{range[0] !== range[1] && `–${planNumber.format(range[1])}`}</dd>
                    </div>
                  )}
                  <div><dt>Stop loss</dt><dd>{planNumber.format(plan.stop)}</dd></div>
                  {step === 0 ? (
                    <div><dt>Target</dt><dd>{planNumber.format(plan.target)}</dd></div>
                  ) : risk !== null && (
                    <div><dt>Planned risk before fees</dt><dd>{planNumber.format(risk)}</dd></div>
                  )}
                </dl>
                {step === 0 && plan.rationale && <p>{plan.rationale}</p>}
                {step === 2 && <p>Save this stop level to your Eclipse review.</p>}
                <WorkspaceButton type="button" className="cx-btn" disabled={busy || completed[step]} onClick={() => void saveStep(step)}>
                  {step === 0 ? (reviewed ? 'Plan reviewed' : 'Mark plan reviewed') : (confirmed ? 'Stop confirmed' : 'Confirm planned stop')}
                </WorkspaceButton>
              </>
            ) : (
              <>
                <p>Commit a trading plan to review its entry, stop and target here.</p>
                <WorkspaceButton type="button" className="cx-btn" onClick={onOpenCommit}>Open Commit</WorkspaceButton>
              </>
            )}
          </section>
        )}

        {msg && <p role="status" className="text-xs text-[var(--cx-muted)]">{msg}</p>}
        <p className="calm-private-note">Notes stay private. Never sent to AI.</p>
        <div className="eclipse-actions">
          {!r.active ? (
            <WorkspaceButton
              type="button"
              disabled={busy}
              onClick={() => void setPause(true)}
              className="cx-pill cx-pill-btn !py-2.5 !px-5 text-xs inline-flex items-center gap-1.5"
            >
              <PauseCircle size={14} /> Pause new entries
            </WorkspaceButton>
          ) : (
            <WorkspaceButton
              type="button"
              disabled={busy}
              onClick={() => void setPause(false)}
              className="cx-btn !py-2.5 !px-5 text-xs inline-flex items-center gap-1.5"
            >
              <PlayCircle size={14} /> Resume when ready
            </WorkspaceButton>
          )}
          <WorkspaceButton type="button" disabled={busy} onClick={() => void handleReturn()} className="cx-pill cx-pill-btn !py-2.5 !px-5 text-xs">
            Return to workspace
          </WorkspaceButton>
        </div>
        </div>
      </section>

      <div className="space-y-0">
        <details className="calm-recovery-details">
          <summary>
            <span>More · Pause status &amp; recovery history</span>
            <span className="cx-k">{r.active ? 'Entries paused' : 'Entries open'}</span>
          </summary>
          <div className="space-y-4">
            <section className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--cx-line)] pb-4">
              <div className="space-y-1">
                <div className="cx-k">Trading pause status</div>
                <div className="text-sm font-medium text-[var(--cx-text)]">
                  {r.active ? 'New entries paused · Closing positions is still available' : 'Entries open · Voluntary pause off'}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <WorkspaceButton
                  type="button"
                  onClick={() => setPhase((p) => (p === 'rest' ? 'in' : 'rest'))}
                  className="cx-pill cx-pill-btn"
                >
                  {phase === 'rest' ? 'Start breathing guide' : 'Stop breathing guide'}
                </WorkspaceButton>
              </div>
            </section>

            <details className="cx-details">
              <summary>
                <span>Recent deviations</span>
                <span className="cx-k">{completed.filter(Boolean).length} / {ECLIPSE_STEPS.length} steps</span>
              </summary>
              <p className="cx-m text-xs text-[var(--cx-muted)]">
                Leverage over plan: {b.leverage} · Rapid re-entries (&lt;15m): {b.rapid} · Unmatched records: {b.unmatched}
              </p>
            </details>

            <section className="space-y-2 pt-1">
              <div className="cx-k">Recovery context · recorded history</div>
              <p className="text-xs leading-relaxed text-[var(--cx-subtle)]">{b.rapid > 0 || b.largerAfterLoss > 0 || b.violations > 0 ? `Your records include ${b.rapid} rapid post-loss entries, ${b.largerAfterLoss} larger same-market entries after losses and ${b.violations} recorded rule violations. These are observations, not evidence of your emotional state. Consider a voluntary break if useful.` : 'No such patterns are currently recorded. You can still take a break whenever you choose.'}</p>
              <WorkspaceButton type="button" className="cx-pill cx-pill-btn" onClick={onJournal}>Review recovery history in Journal</WorkspaceButton>
            </section>
          </div>
        </details>
        <details className="calm-recovery-details">
          <summary>
            <span>More · Reflect with Lantern</span>
            <span className="cx-k">Guided Q&amp;A</span>
          </summary>
          <LanternConversation w={w} paper={paper} signedIn={signedIn} onSave={onSaveCoaching} recovery />
        </details>
      </div>
    </div>
  );
}
