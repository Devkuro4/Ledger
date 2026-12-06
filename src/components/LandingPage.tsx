import React, { useState } from 'react';
import {
  ArrowUpRight,
  Compass,
  ShieldCheck,
  ScanEye,
  History,
  Sparkles,
  TrendingUp,
  CircleDot,
  ChevronRight,
} from 'lucide-react';
import { ThemeToggle, applyTheme } from './ThemeToggle';

const SYSTEMS = [
  {
    id: 'commit',
    num: '01',
    name: 'Commit',
    title: 'Trade Blueprint',
    icon: Compass,
    summary:
      'Define your entry zone, invalidation stop, profit target, leverage, and risk budget before opening any position. Every plan revision is immutably versioned.',
    points: [
      'Live price diagram for entry, stop, and target',
      'Automatic calculation of worst-case gross risk and R/R ratio',
      'Immutable plan history with draft, active, expired, and superseded states',
    ],
  },
  {
    id: 'guard',
    num: '02',
    name: 'Guard',
    title: 'Layered Risk Protection',
    icon: ShieldCheck,
    summary:
      'Enforce personal constitution limits across leverage, per-trade risk, daily drawdown, cooldowns, and scheduled rest days in Observer, Coach, or Strict mode.',
    points: [
      'Selectable risk limits with rule and lock details',
      'Optional time-locked strict commitments preventing impulsive rule loosening',
      'Risk-reducing partial exits and position closes are never blocked',
    ],
  },
  {
    id: 'mirror',
    num: '03',
    name: 'Mirror',
    title: 'Discipline Review',
    icon: ScanEye,
    summary:
      'Measure entry discipline, position sizing, leverage adherence, and exit discipline strictly from recorded execution evidence—never invented scores.',
    points: [
      'Score bars with a comparison to earlier executions',
      'Click any dimension to audit the exact execution records behind the score',
      'Explicit handling of missing or unverified external evidence',
    ],
  },
  {
    id: 'replay',
    num: '04',
    name: 'Replay',
    title: 'Execution Replay',
    icon: History,
    summary:
      'Reconstruct every trade step-by-step against your original committed blueprint with historical spot context where available and split-screen deviation metrics.',
    points: [
      'Selectable execution timeline with playback speed controls',
      'Historical spot candles paired with separately recorded simulated fills',
      'Planned vs. actual entry, size, leverage, stop, and Discipline Gap audit',
    ],
  },
  {
    id: 'lantern',
    num: '05',
    name: 'Lantern',
    title: 'Evidence-Grounded AI Coaching',
    icon: Sparkles,
    summary:
      'A calm, focused coaching workspace that explains aggregate adherence patterns and asks sharp reflection questions—never issuing trade signals or executing orders.',
    points: [
      'Deterministic coaching works offline; optional AI uses aggregate stats only',
      'Explicit per-request consent and cached evidence-keyed reviews',
      'Topic-focused prompts across entry, sizing, risk, exit, and consistency',
    ],
  },
  {
    id: 'progress',
    num: '06',
    name: 'Progress',
    title: 'Discipline Progress',
    icon: TrendingUp,
    summary:
      'Track eligible adherent execution streaks, weekly score comparisons, and rest-day adherence without rewarding overtrading.',
    points: [
      'Zero daily trading quotas—rest days are respected as part of discipline',
      'Streaks advance only on complete, compliant, risk-verified executions',
      'Inspect recorded activity in a 7- or 14-day calendar',
    ],
  },
  {
    id: 'eclipse',
    num: '07',
    name: 'Eclipse',
    title: 'Calm Recovery Sanctuary',
    icon: CircleDot,
    summary:
      'Step back after emotional drawdowns or consecutive rule breaches into a quiet recovery workspace designed around reflection, not punishment.',
    points: [
      'Private reflection journal and structured return-to-trading checklist',
      'Voluntary cooldown timer while preserving full ability to close open risk',
      'Review recent behavioral deviations before resuming new entries',
    ],
  },
] as const;

export function LandingPage({
  onStart,
  onLogin,
  onPreview,
  onPractice,
}: {
  onStart: () => void;
  onLogin: () => void;
  onPreview: () => void;
  onPractice?: () => void;
}) {
  const [activeSystem, setActiveSystem] = useState<string>('commit');
  const [themeSample, setThemeSample] = useState<'dark' | 'light'>('dark');

  const currentSystem = SYSTEMS.find((s) => s.id === activeSystem) ?? SYSTEMS[0];

  return (
    <div className="ledger-landing min-h-screen bg-[var(--bg)] text-[var(--fg)] selection:bg-[var(--fg)] selection:text-[var(--bg)]">
      {/* Minimal 3-Zone Floating Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg)]/95">
        <div className="max-w-[1360px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="text-base font-bold tracking-tight text-[var(--fg)] whitespace-nowrap shrink-0">
            LEDGER
          </a>

          <nav className="ledger-landing-nav hidden md:flex items-center gap-7 text-xs font-medium text-[var(--muted)]" aria-label="Primary">
            <a href="#preview" className="hover:text-[var(--fg)] transition-colors whitespace-nowrap shrink-0">
              Preview
            </a>
            <a href="#systems" className="hover:text-[var(--fg)] transition-colors whitespace-nowrap shrink-0">
              Intelligence
            </a>
            <a href="#workflow" className="hover:text-[var(--fg)] transition-colors whitespace-nowrap shrink-0">
              Workflow
            </a>
            <a href="#themes" className="hover:text-[var(--fg)] transition-colors whitespace-nowrap shrink-0">
              Appearance
            </a>
            <a href="/trust" className="hover:text-[var(--fg)] transition-colors whitespace-nowrap shrink-0">
              Trust
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggle compact />
            <button
              type="button"
              onClick={onStart}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              Enter LEDGER
              <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Section */}
        <section className="max-w-[1360px] mx-auto px-6 pt-16 pb-14 lg:pt-24 lg:pb-20">
          <div className="max-w-4xl mx-auto text-center">
            <p className="text-xs font-mono tracking-[0.2em] uppercase text-[var(--muted)] mb-5">
              YOU VS. YOU.
            </p>
            <h1 className="text-4xl sm:text-6xl lg:text-[4.25rem] font-bold tracking-tight leading-[1.03] text-[var(--fg)]">
              Trade anywhere.
              <br />
              Improve everywhere.
            </h1>
            <p className="mt-6 text-base sm:text-lg text-[var(--muted)] max-w-2xl mx-auto leading-relaxed">
              An AI-powered trading discipline and behavioral intelligence platform. Commit structured setups, enforce personal risk rules, and review every execution against your original intent.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              {onPractice && (
                <button
                  type="button"
                  onClick={onPractice}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Try a practice trade
                  <ArrowUpRight className="w-4 h-4" strokeWidth={1.75} />
                </button>
              )}
              <button
                type="button"
                onClick={onStart}
                className={`inline-flex items-center gap-2 px-6 py-3 text-sm font-medium transition-opacity whitespace-nowrap shrink-0 cursor-pointer ${
                  onPractice
                    ? 'border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--fg)] hover:border-[var(--fg)]'
                    : 'bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90'
                }`}
              >
                Create workspace
                <ArrowUpRight className="w-4 h-4" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={onPreview}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--fg)] hover:border-[var(--fg)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Explore local preview
              </button>
              <button
                type="button"
                onClick={onLogin}
                className="inline-flex items-center gap-1.5 px-4 py-3 text-sm font-medium text-[var(--muted)] hover:text-[var(--fg)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign in
              </button>
            </div>
          </div>

        </section>

        <section id="preview" aria-label="Ledger design preview">
          <iframe
            title="Explore the seven Ledger screens using sample data"
            src={import.meta.env.BASE_URL + 'ledger-sample.html#Overview'}
            loading="lazy"
            className="block w-full border-0 bg-black"
            style={{ height: 'min(100svh, 76vw)', minHeight: 'min(740px, 90svh)' }}
          />
        </section>

        {/* Seven Intelligence Systems */}
        <section id="systems" className="max-w-[1360px] mx-auto px-6 py-20">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-mono uppercase tracking-[0.16em] text-[var(--muted)]">
              Seven Intelligence Systems
            </p>
            <h2 className="mt-2 text-2xl sm:text-4xl font-bold text-[var(--fg)]">
              Every stage of a trade, audited against intent.
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 border border-[var(--border)] bg-[var(--bg-elevated)]">
            <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-[var(--border)] divide-y divide-[var(--border)]">
              {SYSTEMS.map((sys) => {
                const Icon = sys.icon;
                const active = sys.id === activeSystem;
                return (
                  <button
                    key={sys.id}
                    type="button"
                    onClick={() => setActiveSystem(sys.id)}
                    className={`w-full text-left px-5 py-4 flex items-center justify-between gap-4 transition-colors cursor-pointer ${
                      active ? 'bg-[var(--bg-muted)] text-[var(--fg)]' : 'hover:bg-[var(--bg)] text-[var(--muted)]'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span className="font-mono text-xs">{sys.num}</span>
                      <Icon className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                      <div className="truncate">
                        <span className="text-sm font-semibold text-[var(--fg)]">{sys.name}</span>
                        <span className="ml-2 text-xs text-[var(--muted)] hidden sm:inline">{sys.title}</span>
                      </div>
                    </div>
                    <ChevronRight className={`w-4 h-4 shrink-0 transition-transform ${active ? 'translate-x-0.5 text-[var(--fg)]' : ''}`} />
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-7 p-8 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs font-mono text-[var(--muted)]">
                  <span>{currentSystem.num}</span>
                  <span>/</span>
                  <span>{currentSystem.name.toUpperCase()}</span>
                </div>
                <h3 className="mt-3 text-2xl sm:text-3xl font-bold text-[var(--fg)]">
                  {currentSystem.title}
                </h3>
                <p className="mt-4 text-sm sm:text-base text-[var(--fg-secondary)] leading-relaxed max-w-xl">
                  {currentSystem.summary}
                </p>
                <ul className="mt-8 space-y-3 border-t border-[var(--border)] pt-6">
                  {currentSystem.points.map((pt) => (
                    <li key={pt} className="flex items-start gap-3 text-sm text-[var(--fg-secondary)]">
                      <span className="font-mono text-xs text-[var(--muted)] mt-0.5">—</span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-10 pt-6 border-t border-[var(--border)] flex items-center justify-between">
                <span className="text-xs text-[var(--muted)]">Included in local preview &amp; cloud accounts</span>
                <button
                  type="button"
                  onClick={onPreview}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--fg)] hover:underline cursor-pointer"
                >
                  Inspect {currentSystem.name} in preview <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Workflow Demonstration */}
        <section id="workflow" className="border-t border-[var(--border)] bg-[var(--bg-elevated)] py-20">
          <div className="max-w-[1360px] mx-auto px-6">
            <div className="max-w-2xl mb-10">
              <p className="text-xs font-mono uppercase tracking-[0.16em] text-[var(--muted)]">
                Discipline Workflow
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[var(--fg)]">
                Better decisions. Not more trades.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 border border-[var(--border)] divide-y md:divide-y-0 md:divide-x divide-[var(--border)] bg-[var(--bg)]">
              {[
                {
                  step: '01',
                  title: 'Commit your blueprint',
                  desc: 'Lock entry boundaries, stop invalidation, target, and risk tolerance before market emotion enters.',
                },
                {
                  step: '02',
                  title: 'Evaluate with Guard',
                  desc: 'Verify leverage, daily loss, cooldowns, and rest days automatically before simulated entry.',
                },
                {
                  step: '03',
                  title: 'Reconstruct in Replay',
                  desc: 'Compare recorded entry, reductions, and exits against the exact original commitment.',
                },
                {
                  step: '04',
                  title: 'Refine with Lantern',
                  desc: 'Review evidence-grounded behavioral patterns without trade signals or hype.',
                },
              ].map((item) => (
                <article key={item.step} className="p-6 flex flex-col justify-between">
                  <div>
                    <div className="font-mono text-xs text-[var(--muted)]">{item.step}</div>
                    <h3 className="mt-3 text-base font-semibold text-[var(--fg)]">{item.title}</h3>
                    <p className="mt-2 text-sm text-[var(--muted)] leading-relaxed">{item.desc}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Light & Dark Theme Preview */}
        <section id="themes" className="max-w-[1360px] mx-auto px-6 py-20">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs font-mono uppercase tracking-[0.16em] text-[var(--muted)]">
                Dual-Surface Precision
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[var(--fg)]">
                Engineered equally for light clarity and dark focus.
              </h2>
            </div>
            <div className="inline-flex border border-[var(--border)] p-1 bg-[var(--bg-elevated)] self-start">
              <button
                type="button"
                onClick={() => {
                  setThemeSample('light');
                  applyTheme('light');
                }}
                className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  themeSample === 'light' ? 'bg-[var(--accent)] text-[var(--accent-fg)]' : 'text-[var(--muted)]'
                }`}
              >
                Light Canvas
              </button>
              <button
                type="button"
                onClick={() => {
                  setThemeSample('dark');
                  applyTheme('dark');
                }}
                className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  themeSample === 'dark' ? 'bg-[var(--accent)] text-[var(--accent-fg)]' : 'text-[var(--muted)]'
                }`}
              >
                Obsidian Terminal
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Light Specimen */}
            <div className="border border-[#d4d4d8] bg-[#f6f6f7] text-[#0b0b0c] p-6">
              <div className="flex items-center justify-between border-b border-[#dfdfe3] pb-3 text-xs">
                <span className="font-semibold">Portfolio Overview · Light</span>
                <span className="font-mono text-[#6c6c75]">#F6F6F7 / #FFFFFF</span>
              </div>
              <div className="mt-5 grid grid-cols-3 gap-3">
                <div className="bg-white border border-[#dfdfe3] p-3">
                  <div className="text-[11px] text-[#6c6c75]">Equity</div>
                  <div className="font-mono text-sm font-semibold mt-1">$10,420.00</div>
                </div>
                <div className="bg-white border border-[#dfdfe3] p-3">
                  <div className="text-[11px] text-[#6c6c75]">Plan Check</div>
                  <div className="font-mono text-sm font-semibold mt-1">88 / 100</div>
                </div>
                <div className="bg-white border border-[#dfdfe3] p-3">
                  <div className="text-[11px] text-[#6c6c75]">Guard</div>
                  <div className="font-mono text-sm font-semibold mt-1 text-[#15803d]">Coach</div>
                </div>
              </div>
            </div>

            {/* Dark Specimen */}
            <div className="border border-[#27272a] bg-[#080809] text-[#f4f4f5] p-6">
              <div className="flex items-center justify-between border-b border-[#202025] pb-3 text-xs">
                <span className="font-semibold">Execution Cockpit · Dark</span>
                <span className="font-mono text-[#84848e]">#080809 / #101012</span>
              </div>
              <div className="mt-5 grid grid-cols-3 gap-3">
                <div className="bg-[#101012] border border-[#202025] p-3">
                  <div className="text-[11px] text-[#84848e]">Spot Mark</div>
                  <div className="font-mono text-sm font-semibold mt-1">$148.62</div>
                </div>
                <div className="bg-[#101012] border border-[#202025] p-3">
                  <div className="text-[11px] text-[#84848e]">Risk / Trade</div>
                  <div className="font-mono text-sm font-semibold mt-1">1.50%</div>
                </div>
                <div className="bg-[#101012] border border-[#202025] p-3">
                  <div className="text-[11px] text-[#84848e]">Reward / Risk</div>
                  <div className="font-mono text-sm font-semibold mt-1 text-[#22c55e]">3.00R</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Final Call to Action */}
        <section className="border-t border-[var(--border)] bg-[var(--bg-elevated)] py-20">
          <div className="max-w-3xl mx-auto px-6 text-center">
            <p className="font-mono text-xs tracking-[0.2em] uppercase text-[var(--muted)]">
              YOU VS. YOU.
            </p>
            <h2 className="mt-3 text-3xl sm:text-4xl font-bold text-[var(--fg)]">
              Build discipline before taking risk.
            </h2>
            <p className="mt-4 text-sm sm:text-base text-[var(--muted)]">
              Start immediately in local paper preview or sign in with your configured Supabase account.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onStart}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity cursor-pointer"
              >
                Enter LEDGER
                <ArrowUpRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onPreview}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium border border-[var(--border-strong)] bg-[var(--bg)] text-[var(--fg)] hover:border-[var(--fg)] transition-colors cursor-pointer"
              >
                Explore local preview
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border)] py-8">
        <div className="max-w-[1360px] mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--muted)]">
          <div className="flex items-center gap-4">
            <span className="font-semibold text-[var(--fg)]">LEDGER</span>
            <span>YOU VS. YOU.</span>
          </div>
          <div className="flex items-center gap-6">
            <a href="/trust" className="hover:text-[var(--fg)] transition-colors">
              Privacy &amp; Trust
            </a>
            <span>Paper simulation · Solana Devnet read-only &amp; external sync</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
