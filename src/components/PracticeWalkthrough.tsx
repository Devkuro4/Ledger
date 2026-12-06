import React from 'react';
import { ArrowRight, CheckCircle2, Compass, ShieldAlert, X } from 'lucide-react';

export type WalkthroughStepId =
  | 'commit'
  | 'guard'
  | 'trade'
  | 'mirror'
  | 'replay'
  | 'lantern'
  | 'eclipse'
  | 'done';

export const WALKTHROUGH_STEPS: Array<{
  id: WalkthroughStepId;
  num: string;
  page: string;
  title: string;
  summary: string;
  detail: string;
  actionLabel: string;
}> = [
  {
    id: 'commit',
    num: '01',
    page: 'Commit',
    title: 'Commit a structured plan before trading',
    summary: 'SOL-PERP Long · Entry $150.00 · Stop $147.00 · Target $159.00 · 1.00 SOL',
    detail:
      'Decide where you will enter and where you will exit if wrong. At 1.00 SOL, your worst-case risk is $3.00 to target $9.00 (3:1) before fees.',
    actionLabel: 'Commit practice SOL plan',
  },
  {
    id: 'guard',
    num: '02',
    page: 'Guard',
    title: 'See why Guard blocks an oversized entry',
    summary: '5.00 SOL risks $15.00 · Strict limit is $10.00 per trade',
    detail:
      'In Strict mode, trying to enter 5.00 SOL ($15.00 estimated loss at $147.00 stop) is blocked before execution. Edit size back to 1.00 SOL to stay within your $10.00 limit.',
    actionLabel: 'Open Guard & test 5 SOL block',
  },
  {
    id: 'trade',
    num: '03',
    page: 'Trade',
    title: 'Execute 1.00 SOL & honor your stop',
    summary: 'Paper Simulation · Enter at $150.00 · Close at $147.00 stop (-$3.00)',
    detail:
      'Open the committed 1.00 SOL position in Paper Simulation, then let the $147.00 stop close it. You lose $3.00 — and follow every rule.',
    actionLabel: 'Run simulated $150 → $147 trade',
  },
  {
    id: 'mirror',
    num: '04',
    page: 'Mirror',
    title: 'Review a disciplined loss',
    summary: '4 of 4 checks passed · Positive verdict despite -$3.00 P&L',
    detail:
      'Mirror separates execution quality from profit. Honoring your entry, size, leverage, and stop earns an adherent verdict even when the trade loses.',
    actionLabel: 'Inspect verdict in Mirror',
  },
  {
    id: 'replay',
    num: '05',
    page: 'Replay',
    title: 'Reconstruct planned vs. actual execution',
    summary: 'Planned entry $150.00 → Recorded entry $150.00 · Stop $147.00 honored',
    detail:
      'Replay overlays your planned entry, stop, and target alongside recorded fills and exact numerical differences.',
    actionLabel: 'Inspect markers in Replay',
  },
  {
    id: 'lantern',
    num: '06',
    page: 'Lantern',
    title: 'Get one concrete focus for your next trade',
    summary: 'Keep honoring stops · Define invalidation before every entry',
    detail:
      'Lantern turns verified records into one practical next action — without promising profits or pushing you into new trades.',
    actionLabel: 'Read coaching in Lantern',
  },
  {
    id: 'eclipse',
    num: '07',
    page: 'Eclipse',
    title: 'Optional pause when you want to reset',
    summary: 'New entries paused · Closing open positions always stays available',
    detail:
      'Feeling tempted to chase a loss? Eclipse pauses new entries while leaving risk-reducing closes open until you choose to resume.',
    actionLabel: 'Preview Eclipse & finish',
  },
];

export function PracticeWalkthrough({
  stepIndex,
  guardBlockedDemo,
  onRunStepAction,
  onJumpStep,
  onClose,
}: {
  stepIndex: number;
  guardBlockedDemo: boolean;
  onRunStepAction: (stepId: WalkthroughStepId) => Promise<void> | void;
  onJumpStep: (index: number) => void;
  onClose: () => void;
}) {
  const isDone = stepIndex >= WALKTHROUGH_STEPS.length;
  const step = WALKTHROUGH_STEPS[Math.min(stepIndex, WALKTHROUGH_STEPS.length - 1)];

  return (
    <aside
      aria-label="Guided practice walkthrough"
      className="w-[min(1120px,calc(100%-32px))] mx-auto mt-3 cx-g !py-3.5 !px-4 space-y-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          {isDone ? (
            <CheckCircle2 className="w-4 h-4 text-[var(--fin-up)] shrink-0 mt-0.5" />
          ) : step.id === 'guard' && guardBlockedDemo ? (
            <ShieldAlert className="w-4 h-4 text-[var(--fin-warn)] shrink-0 mt-0.5" />
          ) : (
            <Compass className="w-4 h-4 text-[var(--cx-text)] shrink-0 mt-0.5" />
          )}
          <div className="min-w-0">
            <div className="cx-k">
              {isDone
                ? 'Practice trade complete · Paper simulation'
                : `Guided practice trade · Step ${stepIndex + 1} of ${WALKTHROUGH_STEPS.length} · ${step.page}`}
            </div>
            <h2 className="text-sm font-semibold text-[var(--cx-text)] mt-0.5">
              {isDone
                ? 'You completed a full plan-to-review cycle'
                : step.title}
            </h2>
            <p className="cx-m text-[11px] text-[var(--cx-muted)] mt-0.5">
              {isDone
                ? 'You saw how a $3.00 disciplined loss passes all checks while a $15.00 oversized entry is blocked.'
                : step.summary}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="cx-pill cx-pill-btn !py-1 !px-2.5 text-[11px] inline-flex items-center gap-1 shrink-0"
          aria-label="Close practice walkthrough"
        >
          <X size={12} /> Close guide
        </button>
      </div>

      {!isDone && (
        <>
          <p className="text-xs text-[var(--cx-subtle)] leading-relaxed">{step.detail}</p>

          {step.id === 'guard' && guardBlockedDemo && (
            <div className="border border-[var(--fin-down)]/50 bg-[var(--bg)]/60 rounded-xl p-3 text-xs space-y-1">
              <div className="font-semibold text-[var(--fin-down)]">
                Entry blocked · Risk limit exceeded
              </div>
              <div className="text-[var(--cx-subtle)]">
                Estimated loss at your $147.00 stop with 5.00 SOL is $15.00 before fees and slippage. Your per-trade limit is $10.00.
              </div>
              <div className="cx-m text-[11px] text-[var(--cx-muted)]">
                Next action: Return size to 1.00 SOL ($3.00 risk) in Trade.
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-1">
              {WALKTHROUGH_STEPS.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onJumpStep(idx)}
                  aria-current={idx === stepIndex ? 'step' : undefined}
                  className={`cx-pill cx-pill-btn !py-0.5 !px-2 text-[10px] cx-m ${
                    idx === stepIndex ? 'on' : ''
                  }`}
                >
                  {s.num} {s.page}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {stepIndex > 0 && (
                <button
                  type="button"
                  onClick={() => onJumpStep(stepIndex - 1)}
                  className="cx-pill cx-pill-btn !py-1.5 !px-3 text-xs"
                >
                  Back
                </button>
              )}
              <button
                type="button"
                onClick={() => void onRunStepAction(step.id)}
                className="cx-btn !py-1.5 !px-4 text-xs"
              >
                {step.actionLabel}
                <ArrowRight size={13} />
              </button>
            </div>
          </div>
        </>
      )}

      {isDone && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-xs text-[var(--cx-muted)]">
            Your own plans and simulated trades stay isolated in your journal.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onJumpStep(0)}
              className="cx-pill cx-pill-btn !py-1.5 !px-3 text-xs"
            >
              Replay guide
            </button>
            <button
              type="button"
              onClick={onClose}
              className="cx-btn !py-1.5 !px-4 text-xs"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
