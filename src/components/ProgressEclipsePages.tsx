import React, { useMemo, useState } from 'react';
import { Calendar, Box, CheckSquare, Square, PauseCircle, PlayCircle } from 'lucide-react';
import type { Workspace } from '../workspace';
import { summary } from '../workspace';
import { intelligence, weeklyReview } from '../intelligence';
import { behavior, dailyProgress, type Recovery } from '../review-model';
import { recoverySteps } from '../safety';
import { ProgressLandscape3D, EclipseCorona3D } from '../three/LandscapeEclipseNetwork3D';

export function ProgressPage({ w }: { w: Workspace }) {
  const a = intelligence(w);
  const weekly = weeklyReview(w);
  const b = behavior(w);
  const stats = summary(w);
  const allDays = dailyProgress(w);

  const [windowDays, setWindowDays] = useState<7 | 14>(14);
  const [viewMode, setViewMode] = useState<'3d' | 'calendar'>('3d');
  const [selectedDate, setSelectedDate] = useState<string>(allDays.at(-1)?.at ?? '');

  const visibleDays = useMemo(() => allDays.slice(-windowDays), [allDays, windowDays]);
  const selectedDay = visibleDays.find((d) => d.at === selectedDate) ?? visibleDays.at(-1) ?? null;

  const totalRisk = visibleDays.reduce((n, d) => n + d.riskKnown, 0);
  const failedRisk = visibleDays.reduce((n, d) => n + d.riskFailed, 0);

  return (
    <div className="space-y-6">
      {/* Top Discipline Trajectory KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[var(--border)] bg-[var(--bg-elevated)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--border)]">
        {[
          ['Eligible Execution Streak', String(a.streak)],
          ['Personal Best Streak', String(a.best)],
          ['Complete Evidence Trades', String(a.eligible)],
          ['Average Complete Score', stats.score === null ? '—' : `${stats.score} / 100`],
        ].map(([k, val]) => (
          <div key={k} className="p-4">
            <div className="text-[11px] text-[var(--muted)]">{k}</div>
            <div className="font-mono text-xl font-semibold mt-1">{val}</div>
          </div>
        ))}
      </div>

      {/* 3D Monochrome Landscape / Calendar */}
      <section className="border border-[var(--border)] bg-[var(--bg-elevated)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div>
            <h2 className="text-sm font-semibold">Discipline &amp; Adherence Landscape</h2>
            <p className="text-[11px] text-[var(--muted)]">
              Elevation reflects disciplined adherence—never rewarding high trade frequency. No daily trading quota.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex border border-[var(--border)] bg-[var(--bg)] p-0.5 text-[11px] font-mono">
              {([7, 14] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setWindowDays(d)}
                  className={`px-2.5 py-1 cursor-pointer ${
                    windowDays === d ? 'bg-[var(--accent)] text-[var(--accent-fg)]' : 'text-[var(--muted)]'
                  }`}
                >
                  {d}D
                </button>
              ))}
            </div>
            <div className="inline-flex border border-[var(--border)] bg-[var(--bg)] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setViewMode('3d')}
                className={`px-2.5 py-1 inline-flex items-center gap-1 cursor-pointer ${
                  viewMode === '3d' ? 'bg-[var(--accent)] text-[var(--accent-fg)]' : 'text-[var(--muted)]'
                }`}
              >
                <Box className="w-3 h-3" /> 3D Terrain
              </button>
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={`px-2.5 py-1 inline-flex items-center gap-1 cursor-pointer ${
                  viewMode === 'calendar' ? 'bg-[var(--accent)] text-[var(--accent-fg)]' : 'text-[var(--muted)]'
                }`}
              >
                <Calendar className="w-3 h-3" /> Calendar
              </button>
            </div>
          </div>
        </div>

        {viewMode === '3d' ? (
          <ProgressLandscape3D
            days={visibleDays}
            selectedDate={selectedDay?.at ?? null}
            onSelectDate={setSelectedDate}
            height={280}
          />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-7 gap-2">
            {visibleDays.map((d) => {
              const active = selectedDay?.at === d.at;
              return (
                <button
                  key={d.at}
                  type="button"
                  onClick={() => setSelectedDate(d.at)}
                  className={`p-3 border text-left cursor-pointer ${
                    active ? 'border-[var(--fg)] bg-[var(--bg-muted)]' : 'border-[var(--border)] bg-[var(--bg)]'
                  }`}
                >
                  <div className="font-mono text-[10px] text-[var(--muted)]">{d.at.slice(5)}</div>
                  <div className="font-mono text-sm font-semibold mt-1">{d.count}</div>
                  <div className="text-[10px] text-[var(--muted)] mt-0.5">
                    {d.rest ? 'Rest day' : d.riskFailed > 0 ? `${d.riskFailed} risk fail` : 'Compliant'}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {selectedDay && (
          <div className="border border-[var(--border)] bg-[var(--bg)] p-3.5 flex flex-wrap items-center justify-between gap-4 text-xs font-mono">
            <div>
              <strong>{selectedDay.at}</strong>
              {selectedDay.rest && <span className="ml-2 text-[var(--muted)]">· Scheduled rest day</span>}
            </div>
            <div className="flex flex-wrap gap-4 text-[11px]">
              <span>Executions: {selectedDay.count}</span>
              <span>Guard warnings/blocks: {selectedDay.guardViolations}</span>
              <span>Risk failures: {selectedDay.riskFailed}</span>
              <span>Unmatched: {selectedDay.unmatched}</span>
            </div>
          </div>
        )}
      </section>

      {/* Weekly Comparison & Milestone */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="border border-[var(--border)] bg-[var(--bg-elevated)] p-5 space-y-3 text-xs">
          <h3 className="text-sm font-semibold border-b border-[var(--border)] pb-3">Weekly Adherence Comparison</h3>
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
        </section>

        <section className="border border-[var(--border)] bg-[var(--bg-elevated)] p-5 space-y-3 text-xs">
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
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Calm Monochrome Solar Eclipse Header */}
      <section className="border border-[var(--border)] bg-[var(--bg-elevated)] p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-5">
          <EclipseCorona3D height={250} />
        </div>
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs uppercase tracking-[0.16em] text-[var(--muted)]">
              Recovery Environment
            </span>
            <span className="font-mono text-xs text-[var(--fg)]">
              {r.active ? 'PAUSE ACTIVE' : 'STANDBY'}
            </span>
          </div>
          <h2 className="text-2xl font-bold text-[var(--fg)]">
            Step away from noise. Protect your clarity.
          </h2>
          <p className="text-sm text-[var(--fg-secondary)] leading-relaxed">
            Eclipse is a voluntary space to reset after emotional execution or consecutive deviations. Entering a pause halts new simulated entries while keeping all risk-reducing reductions and exits immediately accessible.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {!r.active ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void saveState(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium cursor-pointer"
              >
                <PauseCircle className="w-4 h-4" />
                Enter Eclipse pause
              </button>
            ) : (
              <button
                type="button"
                disabled={busy || completedCount < recoverySteps.length}
                onClick={() => void saveState(false)}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium disabled:opacity-40 cursor-pointer"
              >
                <PlayCircle className="w-4 h-4" />
                Complete return-to-trading review
              </button>
            )}
            <span className="font-mono text-xs text-[var(--muted)]">
              Recovery progress: {completedCount}/{recoverySteps.length} ({progressPct}%)
            </span>
          </div>
          {r.startedAt && r.active && (
            <div className="font-mono text-[11px] text-[var(--muted)]">
              Paused since {new Date(r.startedAt).toLocaleString()}
            </div>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Structured Return-to-Trading Checklist */}
        <section className="lg:col-span-6 border border-[var(--border)] bg-[var(--bg-elevated)] p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
            <h3 className="text-sm font-semibold">Return-to-Trading Checklist</h3>
            <span className="font-mono text-xs">{progressPct}%</span>
          </div>
          <div className="space-y-2.5">
            {recoverySteps.map((step, i) => {
              const checked = completed.includes(i);
              return (
                <button
                  key={step}
                  type="button"
                  onClick={() =>
                    setCompleted((old) => (old.includes(i) ? old.filter((v) => v !== i) : [...old, i]))
                  }
                  className={`w-full text-left p-3 border flex items-start gap-3 text-xs transition-colors cursor-pointer ${
                    checked
                      ? 'border-[var(--fg)] bg-[var(--bg-muted)] text-[var(--fg)]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--fg-secondary)]'
                  }`}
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
        <section className="lg:col-span-6 border border-[var(--border)] bg-[var(--bg-elevated)] p-5 space-y-4">
          <div className="border-b border-[var(--border)] pb-3">
            <h3 className="text-sm font-semibold">Private Reflection Journal</h3>
            <p className="text-[11px] text-[var(--muted)]">
              Private notes stay in your workspace and are never sent to AI coaching
            </p>
          </div>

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
          {msg && (
            <div role="status" className="text-xs font-mono text-[var(--muted)]">
              {msg}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
