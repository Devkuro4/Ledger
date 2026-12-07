import React from 'react';
import { ArrowRight, X } from 'lucide-react';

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
    title: 'See why Guard flags an oversized entry',
    summary: '5.00 SOL risks $15.00 · Your limit is $10.00 per trade',
    detail:
      'In Coach mode, trying to enter 5.00 SOL ($15.00 estimated loss at $147.00 stop) raises a warning you must acknowledge before entering. Edit size back to 1.00 SOL to stay within your $10.00 limit.',
    actionLabel: 'Open Guard & test 5 SOL warning',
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
  busy,
  guardBlockedDemo,
  onRunStepAction,
  onJumpStep,
  onClose,
}: {
  stepIndex: number;
  busy: boolean;
  guardBlockedDemo: boolean;
  onRunStepAction: (stepId: WalkthroughStepId) => Promise<void> | void;
  onJumpStep: (index: number) => void;
  onClose: () => void;
}) {
  const isDone = stepIndex >= WALKTHROUGH_STEPS.length;
  const step = WALKTHROUGH_STEPS[Math.min(stepIndex, WALKTHROUGH_STEPS.length - 1)];

  const blocked = step.id === 'guard' && guardBlockedDemo;
  const title = isDone ? 'Practice complete' : blocked ? 'Entry flagged' : step.title;
  const description = isDone
    ? 'The $3.00 paper loss followed the plan.'
    : blocked ? 'Estimated risk is $15.00. The practice limit is $10.00.' : step.summary;

  return (
    <aside
      aria-label="Guided practice walkthrough"
      className="w-[min(1120px,calc(100%-32px))] mx-auto mt-3 cx-g !py-3 !px-4 space-y-2"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="cx-k">{isDone ? 'Paper simulation' : `Practice · ${stepIndex + 1} of ${WALKTHROUGH_STEPS.length}`}</p>
          <h2 className="text-sm font-semibold mt-1">{title}</h2>
          <p className="text-xs text-[var(--cx-muted)] mt-1">{description}</p>
        </div>
        <button type="button" onClick={onClose} className="ledger-icon-button shrink-0" aria-label="Close practice walkthrough">
          <X size={16} />
        </button>
      </div>
      {!isDone && (
        <details className="text-xs text-[var(--cx-muted)]">
          <summary className="w-fit cursor-pointer">More</summary>
          <p className="mt-1">{step.detail}</p>
        </details>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {stepIndex > 0 && !isDone && (
          <button type="button" disabled={busy} onClick={() => onJumpStep(stepIndex - 1)} className="cx-pill cx-pill-btn">
            Back
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => isDone ? onClose() : void onRunStepAction(step.id)}
          className="cx-btn !py-1.5 !px-4 text-xs"
        >
          {isDone ? 'Done' : blocked ? 'Continue with 1 SOL' : step.actionLabel}
          {!isDone && <ArrowRight size={13} />}
        </button>
      </div>
    </aside>
  );
}
