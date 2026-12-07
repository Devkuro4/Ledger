import React, { useEffect, useId, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CandlestickChart,
  CircleDot,
  Compass,
  History,
  LayoutGrid,
  Plug,
  ScanEye,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import './workspace-onboarding.css';

type TourStep = {
  id: string;
  page: string;
  title: string;
  summary: string;
  actionTip: string;
  selector: string;
  icon: typeof LayoutGrid;
  practiceCta?: boolean;
};

const TOUR_STEPS: TourStep[] = [
  {
    id: 'overview',
    page: 'Home',
    title: 'Overview — Your discipline cockpit',
    summary:
      'Track virtual paper equity ($1,000 starting collateral), live Market Watch quotes, your Discipline score, and active commitments—all in one place.',
    actionTip: 'Try clicking a Market Watch symbol or switching between Commitments, Executions, and Exposure below.',
    selector: '.calm-performance',
    icon: LayoutGrid,
  },
  {
    id: 'commit',
    page: 'Commit',
    title: 'Commit — Plan before you trade',
    summary:
      'Every trade starts with a blueprint: entry zone, stop invalidation, target, size, leverage, and rationale. You can plan setups without ever placing a trade.',
    actionTip: 'Adjust Entry, Stop, or Target on the page to watch the live risk/reward diagram update.',
    selector: 'main form, .cx-page',
    icon: Compass,
  },
  {
    id: 'guard',
    page: 'Guard',
    title: 'Guard — Your personal risk rules',
    summary:
      'Set max risk per trade, max leverage, daily loss limits, and rest days in Coach mode (warns before entry) or Observer mode (logs quietly).',
    actionTip: 'Toggle Coach vs. Observer or pick your rest days. Risk-reducing closes are never blocked.',
    selector: '[aria-label="Accountability mode"], main form',
    icon: ShieldCheck,
  },
  {
    id: 'trade',
    page: 'Trade',
    title: 'Trade — Simulated execution & depth',
    summary:
      'Inspect live Coinbase spot candles and optional Phoenix perpetual depth, then execute a paper position from your committed plan or directly on the ticket.',
    actionTip: 'Want a guided 60-second paper trade? Click "Try a practice trade" below, or click Next to explore all other features without trading.',
    selector: '.ledger-terminal-ticket, .ledger-terminal-chart',
    icon: CandlestickChart,
    practiceCta: true,
  },
  {
    id: 'mirror',
    page: 'Mirror',
    title: 'Mirror — Objective adherence audit',
    summary:
      'Mirror scores every recorded or imported trade on four checks: Entry, Size, Leverage, and Exit—separating execution quality from profit or loss.',
    actionTip: 'Click any execution or check dimension to inspect the exact evidence behind the score.',
    selector: '.cx-page',
    icon: ScanEye,
  },
  {
    id: 'replay',
    page: 'Replay',
    title: 'Replay — Step-by-step reconstruction',
    summary:
      'Scrub through any trade from 5 seconds before entry through close, overlaying your planned levels against recorded fills.',
    actionTip: 'Use the timeline playback controls on this page to compare planned vs. actual execution.',
    selector: '.cx-page',
    icon: History,
  },
  {
    id: 'lantern',
    page: 'Lantern',
    title: 'Lantern — Evidence-grounded coaching',
    summary:
      'Get deterministic coaching offline or opt into consent-based AI coaching grounded strictly in your recorded adherence patterns—never trade signals.',
    actionTip: 'Pick a topic like Entry & Sizing or Consistency to see focused behavioral feedback.',
    selector: '.ledger-lantern-page, .cx-page',
    icon: Sparkles,
  },
  {
    id: 'eclipse-connections',
    page: 'Eclipse',
    title: 'Eclipse & Connections — Reset & import',
    summary:
      'Use Eclipse to pause new entries after a drawdown while keeping position closes open. Visit Connections anytime to import CSV/JSON history or connect a wallet.',
    actionTip: 'You can reopen this tour anytime from the menu drawer under "Workspace tour".',
    selector: '.eclipse-sanctuary, .calm-eclipse',
    icon: CircleDot,
  },
];

export function WorkspaceOnboarding({
  open,
  busy,
  onClose,
  onNavigate,
  onStartPractice,
}: {
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onNavigate: (page: string) => void;
  onStartPractice: () => void;
}) {
  const titleId = useId();
  const [stepIndex, setStepIndex] = useState(0);

  const step = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0];
  const Icon = step.icon;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  useEffect(() => {
    if (!open) return;
    onNavigate(step.page);
  }, [open, step.page, onNavigate]);

  useEffect(() => {
    if (!open) return;
    let highlighted: Element | null = null;
    const timer = window.setTimeout(() => {
      const target = document.querySelector(step.selector);
      if (target) {
        target.classList.add('ledger-tour-highlight');
        highlighted = target;
        target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, 80);
    return () => {
      window.clearTimeout(timer);
      if (highlighted) highlighted.classList.remove('ledger-tour-highlight');
    };
  }, [open, step.selector, step.page]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !busy) onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  return (
    <div className="onboarding-dock-wrap" role="region" aria-labelledby={titleId}>
      <section className="onboarding-dock">
        <header className="onboarding-header">
          <span className="onboarding-kicker">
            Tour · {stepIndex + 1} / {TOUR_STEPS.length} · {step.page === 'Home' ? 'Overview' : step.page}
          </span>
          <div className="onboarding-progress" role="tablist" aria-label="Tour steps">
            {TOUR_STEPS.map((item, i) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={stepIndex === i}
                aria-label={`Step ${i + 1}: ${item.page}`}
                data-active={stepIndex === i ? 'true' : 'false'}
                data-done={i < stepIndex ? 'true' : 'false'}
                className="onboarding-dot"
                onClick={() => setStepIndex(i)}
              />
            ))}
          </div>
          <button
            type="button"
            className="onboarding-close"
            aria-label="Close workspace tour"
            disabled={busy}
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </header>

        <div className="onboarding-body">
          <div className="onboarding-title-row">
            <Icon size={17} strokeWidth={1.6} />
            <h2 id={titleId} className="onboarding-title">
              {step.title}
            </h2>
          </div>
          <p className="onboarding-lead">{step.summary}</p>
          <p className="onboarding-tip">{step.actionTip}</p>
        </div>

        <footer className="onboarding-footer">
          <button type="button" className="onboarding-skip" disabled={busy} onClick={onClose}>
            Skip tour
          </button>

          <div className="onboarding-actions">
            {stepIndex > 0 && (
              <button
                type="button"
                className="onboarding-btn-secondary"
                disabled={busy}
                onClick={() => setStepIndex((s) => Math.max(0, s - 1))}
              >
                <ArrowLeft size={13} /> Back
              </button>
            )}

            {step.practiceCta && (
              <button
                type="button"
                className="onboarding-btn-secondary"
                disabled={busy}
                onClick={() => {
                  onClose();
                  onStartPractice();
                }}
              >
                Try a practice trade <ArrowUpRight size={13} />
              </button>
            )}

            {isLast && (
              <button
                type="button"
                className="onboarding-btn-secondary"
                disabled={busy}
                onClick={() => {
                  onNavigate('Connections');
                  onClose();
                }}
              >
                <Plug size={13} /> Open Connections
              </button>
            )}

            {!isLast ? (
              <button
                type="button"
                className="onboarding-btn-primary"
                disabled={busy}
                onClick={() => setStepIndex((s) => Math.min(TOUR_STEPS.length - 1, s + 1))}
              >
                Next <ArrowRight size={13} />
              </button>
            ) : (
              <button
                type="button"
                className="onboarding-btn-primary"
                disabled={busy}
                onClick={() => {
                  onNavigate('Home');
                  onClose();
                }}
              >
                Finish tour
              </button>
            )}
          </div>
        </footer>
      </section>
    </div>
  );
}
