import React, { useEffect, useId, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CandlestickChart,
  CircleDot,
  Compass,
  History,
  ScanEye,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { GuardRules } from '../guard-model';
import type { Profile } from '../workspace';
import './workspace-onboarding.css';

const TOTAL_STEPS = 4;

export function WorkspaceOnboarding({
  open,
  profile,
  rules,
  isLocal,
  busy,
  onClose,
  onSavePreferences,
  onStartPractice,
  onOpenCommit,
}: {
  open: boolean;
  profile: Profile;
  rules: GuardRules;
  isLocal: boolean;
  busy: boolean;
  onClose: () => void;
  onSavePreferences: (nextName: string, nextGoal: string, nextRules: GuardRules) => Promise<void> | void;
  onStartPractice: () => void;
  onOpenCommit: () => void;
}) {
  const titleId = useId();
  const [step, setStep] = useState(0);
  const [displayName, setDisplayName] = useState(profile.display_name || '');
  const [goal, setGoal] = useState(profile.goal || '');
  const [guardDraft, setGuardDraft] = useState<GuardRules>(rules);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open) return;
    setStep(0);
    setDisplayName(profile.display_name || '');
    setGoal(profile.goal || '');
    setGuardDraft(rules);
    setErr('');
  }, [open, profile.display_name, profile.goal, rules]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !busy) onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  async function finishWith(action: 'overview' | 'practice' | 'commit') {
    setErr('');
    try {
      await onSavePreferences(displayName.trim() || profile.display_name || 'Trader', goal.trim(), guardDraft);
      onClose();
      if (action === 'practice') onStartPractice();
      else if (action === 'commit') onOpenCommit();
    } catch (error) {
      setErr(error instanceof Error ? error.message : String(error));
    }
  }

  return (
    <div
      className="onboarding-backdrop"
      data-ledger-modal="true"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <section
        className="onboarding-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="onboarding-header">
          <span className="onboarding-kicker">
            Onboarding · Step {step + 1} of {TOTAL_STEPS}
          </span>
          <div className="onboarding-progress" role="tablist" aria-label="Onboarding steps">
            {Array.from({ length: TOTAL_STEPS }, (_, i) => (
              <button
                key={i}
                type="button"
                role="tab"
                aria-selected={step === i}
                aria-label={`Step ${i + 1}`}
                data-active={step === i ? 'true' : 'false'}
                data-done={i < step ? 'true' : 'false'}
                className="onboarding-dot"
                onClick={() => setStep(i)}
              />
            ))}
          </div>
          <button
            type="button"
            className="onboarding-close"
            aria-label="Skip onboarding"
            disabled={busy}
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </header>

        <div className="onboarding-body">
          {step === 0 && (
            <>
              <h2 id={titleId} className="onboarding-title">
                Welcome to LEDGER — You vs. You.
              </h2>
              <p className="onboarding-lead">
                LEDGER is a trading discipline and behavioral intelligence workspace. Plan each trade before emotion
                enters, enforce your own risk rules, and measure execution quality independently of P&amp;L.
              </p>
              <div className="onboarding-badge-row">
                <span className="onboarding-badge">
                  {isLocal ? 'Local preview · $1,000 virtual collateral' : 'Cloud workspace · $1,000 virtual collateral'}
                </span>
                <span className="onboarding-badge">Paper trading · No real funds at risk</span>
              </div>
              <label className="onboarding-field">
                <span>Your display name</span>
                <input
                  className="onboarding-input"
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Trader"
                />
              </label>
              <label className="onboarding-field">
                <span>Primary discipline goal (optional)</span>
                <input
                  className="onboarding-input"
                  maxLength={200}
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder="e.g., Honor my committed stop without sizing up after a loss"
                />
              </label>
            </>
          )}

          {step === 1 && (
            <>
              <h2 id={titleId} className="onboarding-title">
                The 3-step discipline loop
              </h2>
              <p className="onboarding-lead">
                Every simulated trade in LEDGER follows a clear sequence so your decisions are recorded once and
                audited everywhere.
              </p>
              <div className="onboarding-cards">
                <article className="onboarding-card">
                  <div className="onboarding-card-head">
                    <Compass size={16} />
                    <span>1. Commit</span>
                  </div>
                  <p>Lock entry zone, invalidation stop, target, size, and rationale before entering.</p>
                </article>
                <article className="onboarding-card">
                  <div className="onboarding-card-head">
                    <ShieldCheck size={16} />
                    <span>2. Guard</span>
                  </div>
                  <p>Check per-trade risk, leverage, daily loss, and rest days against your constitution.</p>
                </article>
                <article className="onboarding-card">
                  <div className="onboarding-card-head">
                    <CandlestickChart size={16} />
                    <span>3. Trade</span>
                  </div>
                  <p>Execute in Paper Simulation with live Coinbase spot reference and optional Phoenix depth.</p>
                </article>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h2 id={titleId} className="onboarding-title">
                Set your Guard constitution
              </h2>
              <p className="onboarding-lead">
                Choose how strictly Guard intervenes when a planned or simulated entry exceeds your limits. Risk-reducing
                closes are never blocked.
              </p>
              <div className="onboarding-choice-grid" role="group" aria-label="Guard accountability mode">
                <button
                  type="button"
                  aria-pressed={guardDraft.mode === 'coach'}
                  className="onboarding-choice"
                  onClick={() => setGuardDraft((g) => ({ ...g, mode: 'coach' }))}
                >
                  <strong>Coach mode (Recommended)</strong>
                  <small>Warns and requires explicit acknowledgement before entering above your limits.</small>
                </button>
                <button
                  type="button"
                  aria-pressed={guardDraft.mode === 'observer'}
                  className="onboarding-choice"
                  onClick={() => setGuardDraft((g) => ({ ...g, mode: 'observer' }))}
                >
                  <strong>Observer mode</strong>
                  <small>Logs rule breaches quietly in your journal without interrupting entries.</small>
                </button>
              </div>

              <div className="onboarding-field">
                <span>Max risk per trade</span>
                <div className="onboarding-pill-row">
                  {[1, 2, 5].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      aria-pressed={guardDraft.maxRiskPct === pct}
                      className="onboarding-pill"
                      onClick={() => setGuardDraft((g) => ({ ...g, maxRiskPct: pct }))}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>

              <div className="onboarding-field">
                <span>Max leverage</span>
                <div className="onboarding-pill-row">
                  {[3, 5, 10].map((lev) => (
                    <button
                      key={lev}
                      type="button"
                      aria-pressed={guardDraft.maxLeverage === lev}
                      className="onboarding-pill"
                      onClick={() => setGuardDraft((g) => ({ ...g, maxLeverage: lev }))}
                    >
                      {lev}×
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <h2 id={titleId} className="onboarding-title">
                Review, coach &amp; recover
              </h2>
              <p className="onboarding-lead">
                After every trade, LEDGER turns recorded evidence into actionable behavioral feedback—never trading
                signals or hype.
              </p>
              <div className="onboarding-cards">
                <article className="onboarding-card">
                  <div className="onboarding-card-head">
                    <ScanEye size={16} />
                    <span>Mirror &amp; Replay</span>
                  </div>
                  <p>Audit Entry, Size, Leverage, and Exit checks and replay planned vs. actual levels.</p>
                </article>
                <article className="onboarding-card">
                  <div className="onboarding-card-head">
                    <Sparkles size={16} />
                    <span>Lantern</span>
                  </div>
                  <p>Consent-based coaching grounded strictly in your recorded adherence evidence.</p>
                </article>
                <article className="onboarding-card">
                  <div className="onboarding-card-head">
                    <CircleDot size={16} />
                    <span>Eclipse</span>
                  </div>
                  <p>Voluntarily pause new entries after drawdowns while keeping exits available.</p>
                </article>
              </div>
              <p className="onboarding-lead">
                Want to see the full loop in 60 seconds? Start the interactive practice trade, or jump right in.
              </p>
            </>
          )}

          {err && (
            <p role="status" className="onboarding-lead" style={{ color: 'var(--fin-down, #ef4444)' }}>
              {err}
            </p>
          )}
        </div>

        <footer className="onboarding-footer">
          <button type="button" className="onboarding-skip" disabled={busy} onClick={onClose}>
            Skip tour
          </button>

          <div className="onboarding-actions">
            {step > 0 && (
              <button
                type="button"
                className="onboarding-btn-secondary"
                disabled={busy}
                onClick={() => setStep((s) => Math.max(0, s - 1))}
              >
                <ArrowLeft size={14} /> Back
              </button>
            )}

            {step < TOTAL_STEPS - 1 ? (
              <button
                type="button"
                className="onboarding-btn-primary"
                disabled={busy}
                onClick={() => setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1))}
              >
                Next <ArrowRight size={14} />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="onboarding-btn-secondary"
                  disabled={busy}
                  onClick={() => void finishWith('overview')}
                >
                  Enter Overview
                </button>
                <button
                  type="button"
                  className="onboarding-btn-secondary"
                  disabled={busy}
                  onClick={() => void finishWith('commit')}
                >
                  <History size={13} /> New commitment
                </button>
                <button
                  type="button"
                  className="onboarding-btn-primary"
                  disabled={busy}
                  onClick={() => void finishWith('practice')}
                >
                  Try a practice trade <ArrowUpRight size={14} />
                </button>
              </>
            )}
          </div>
        </footer>
      </section>
    </div>
  );
}
