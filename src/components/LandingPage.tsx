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
import { HeroSculpture3D } from '../three/HeroSculpture3D';
import { ThemeToggle, applyTheme } from './ThemeToggle';

const SYSTEMS = [
  {
    id: 'commit',
    num: '01',
    name: 'Commit',
    title: 'Architectural Trade Blueprint',
    icon: Compass,
    summary:
      'Define your entry zone, invalidation stop, profit target, leverage, and risk budget before opening any position. Every plan revision is immutably versioned.',
    points: [
      'Live 3D spatial elevation of entry, stop, and target zones',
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
      'Interactive 7-segment 3D shield mapping every active protection rule',
      'Optional time-locked strict commitments preventing impulsive rule loosening',
      'Risk-reducing partial exits and position closes are never blocked',
    ],
  },
  {
    id: 'mirror',
    num: '03',
    name: 'Mirror',
    title: 'Behavioral Fingerprint',
    icon: ScanEye,
    summary:
      'Measure entry discipline, position sizing, leverage adherence, and exit discipline strictly from recorded execution evidence—never invented scores.',
    points: [
      '3D wireframe fingerprint comparing current vs. prior behavioral windows',
      'Click any dimension to audit the exact execution records behind the score',
      'Explicit handling of missing or unverified external evidence',
    ],
  },
  {
    id: 'replay',
    num: '04',
    name: 'Replay',
    title: 'Immersive Execution Reconstruction',
    icon: History,
    summary:
      'Reconstruct every trade step-by-step against your original committed blueprint with historical spot context where available and split-screen deviation metrics.',
    points: [
      'Scrubbable event timeline with playback speed and 3D spatial nodes',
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
    title: 'Personal Development Landscape',
    icon: TrendingUp,
    summary:
      'Track eligible adherent execution streaks, weekly score comparisons, and rest-day adherence across a 3D topographic terrain without rewarding overtrading.',
    points: [
      'Zero daily trading quotas—rest days are respected as part of discipline',
      'Streaks advance only on complete, compliant, risk-verified executions',
      'Switch between 3D landscape bars and a 14-day calendar audit',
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
}: {
  onStart: () => void;
  onLogin: () => void;
  onPreview: () => void;
}) {
  const [activeSystem, setActiveSystem] = useState<string>('commit');
  const [previewMode, setPreviewMode] = useState<'overview' | 'terminal'>('overview');
  const [themeSample, setThemeSample] = useState<'dark' | 'light'>('dark');

  const currentSystem = SYSTEMS.find((s) => s.id === activeSystem) ?? SYSTEMS[0];

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--fg)] selection:bg-[var(--fg)] selection:text-[var(--bg)]">
      {/* Minimal 3-Zone Floating Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg)]/95">
        <div className="max-w-[1360px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="text-base font-bold tracking-tight text-[var(--fg)] whitespace-nowrap shrink-0">
            LEDGER
          </a>

          <nav className="hidden md:flex items-center gap-7 text-xs font-medium text-[var(--muted)]" aria-label="Primary">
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
              <button
                type="button"
                onClick={onStart}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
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

          {/* Cinematic 3D Discipline Sculpture */}
          <div className="mt-14 max-w-5xl mx-auto">
            <HeroSculpture3D height={380} />
            <div className="flex flex-wrap items-center justify-between gap-4 pt-3 text-xs text-[var(--muted)]">
              <span>Equilibrium Instrument — Intent balanced against execution</span>
              <span className="font-mono">Drag to inspect · Scroll to zoom · 2D schematic available</span>
            </div>
          </div>
        </section>

        {/* Interactive Product Preview */}
        <section id="preview" className="border-t border-[var(--border)] bg-[var(--bg-elevated)] py-20">
          <div className="max-w-[1360px] mx-auto px-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
              <div>
                <p className="text-xs font-mono uppercase tracking-[0.16em] text-[var(--muted)]">
                  Product Architecture
                </p>
                <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[var(--fg)]">
                  Portfolio clarity meets execution precision.
                </h2>
              </div>
              <div className="inline-flex border border-[var(--border)] bg-[var(--bg)] p-1 self-start">
                <button
                  type="button"
                  onClick={() => setPreviewMode('overview')}
                  className={`px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    previewMode === 'overview'
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'text-[var(--muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  Portfolio Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('terminal')}
                  className={`px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    previewMode === 'terminal'
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'text-[var(--muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  Trading Cockpit
                </button>
              </div>
            </div>

            <div className="border border-[var(--border-strong)] bg-[var(--bg)] grid grid-cols-1 lg:grid-cols-12">
              {/* Mock Dual Sidebar */}
              <div className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-[var(--border)] p-5 flex flex-col justify-between bg-[var(--bg-elevated)]">
                <div>
                  <div className="flex items-center justify-between pb-4 border-b border-[var(--border)]">
                    <span className="font-bold text-sm tracking-tight">LEDGER</span>
                    <span className="font-mono text-[11px] text-[var(--muted)]">PREVIEW</span>
                  </div>
                  <div className="mt-4 space-y-1 text-xs">
                    {['Overview', 'Trade Terminal', 'Commit Blueprint', 'Guard Shield', 'Mirror', 'Replay', 'Lantern', 'Progress', 'Eclipse'].map(
                      (item, idx) => (
                        <div
                          key={item}
                          className={`px-2.5 py-1.5 flex items-center justify-between ${
                            (previewMode === 'overview' && idx === 0) || (previewMode === 'terminal' && idx === 1)
                              ? 'bg-[var(--bg-muted)] text-[var(--fg)] font-medium border border-[var(--border)]'
                              : 'text-[var(--muted)]'
                          }`}
                        >
                          <span>{item}</span>
                          <span className="font-mono text-[10px]">0{idx + 1}</span>
                        </div>
                      )
                    )}
                  </div>
                </div>
                <div className="mt-6 pt-4 border-t border-[var(--border)] text-[11px] text-[var(--muted)]">
                  Illustrative workspace layout · No fabricated performance data
                </div>
              </div>

              {/* Interactive Preview Canvas */}
              <div className="lg:col-span-9 p-6">
                {previewMode === 'overview' ? (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[var(--border)] pb-4">
                      <div>
                        <div className="text-xs text-[var(--muted)]">Simulated Account Equity · USD</div>
                        <div className="font-mono text-3xl font-semibold mt-1">$10,000.00</div>
                      </div>
                      <div className="flex gap-6 text-xs font-mono">
                        <div>
                          <div className="text-[var(--muted)]">Guard Mode</div>
                          <div className="mt-0.5 text-[var(--fg)]">Coach</div>
                        </div>
                        <div>
                          <div className="text-[var(--muted)]">Committed Plans</div>
                          <div className="mt-0.5 text-[var(--fg)]">01 Active</div>
                        </div>
                        <div>
                          <div className="text-[var(--muted)]">Plan Score</div>
                          <div className="mt-0.5 text-[var(--fg)]">— / 100</div>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="md:col-span-2 border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
                        <div className="flex items-center justify-between text-xs text-[var(--muted)] mb-3">
                          <span>Equity &amp; Realized Curve</span>
                          <span className="font-mono">Paper Fills Only</span>
                        </div>
                        <svg viewBox="0 0 520 150" className="w-full h-36">
                          <line x1="0" y1="35" x2="520" y2="35" stroke="var(--border)" />
                          <line x1="0" y1="75" x2="520" y2="75" stroke="var(--border)" />
                          <line x1="0" y1="115" x2="520" y2="115" stroke="var(--border)" />
                          <path
                            d="M12 118 L84 102 L156 108 L228 82 L300 90 L372 58 L444 66 L508 38"
                            fill="none"
                            stroke="var(--fg)"
                            strokeWidth="1.75"
                          />
                        </svg>
                      </div>
                      <div className="border border-[var(--border)] bg-[var(--bg-elevated)] p-4 flex flex-col justify-between">
                        <div>
                          <div className="text-xs text-[var(--muted)]">Today&apos;s Coaching Focus</div>
                          <p className="text-xs text-[var(--fg-secondary)] mt-2 leading-relaxed">
                            Commit your entry range, stop invalidation, and maximum risk limit before opening your first simulated setup.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={onPreview}
                          className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-[var(--fg)] hover:underline cursor-pointer"
                        >
                          Open live preview <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-3 font-mono text-xs">
                      <div className="flex items-center gap-4">
                        <strong className="font-sans text-sm">SOL-PERP</strong>
                        <span className="text-[var(--muted)]">Reference: Coinbase Spot</span>
                      </div>
                      <span className="text-[var(--muted)]">Plan-First Execution · Native Perpetuals on Hold</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                      <div className="md:col-span-8 border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
                        <div className="text-[11px] font-mono text-[var(--muted)] mb-2">
                          CANDLESTICK CHART · COMMITTED STOP / TARGET OVERLAYS
                        </div>
                        <svg viewBox="0 0 460 170" className="w-full h-40">
                          <line x1="0" y1="32" x2="460" y2="32" stroke="var(--fin-up)" strokeDasharray="4 4" />
                          <text x="8" y="26" fill="var(--fin-up)" fontSize="10" fontFamily="JetBrains Mono">TARGET</text>
                          <line x1="0" y1="92" x2="460" y2="92" stroke="var(--fg)" strokeDasharray="3 3" />
                          <text x="8" y="86" fill="var(--fg)" fontSize="10" fontFamily="JetBrains Mono">ENTRY ZONE</text>
                          <line x1="0" y1="138" x2="460" y2="138" stroke="var(--fin-down)" strokeDasharray="4 4" />
                          <text x="8" y="132" fill="var(--fin-down)" fontSize="10" fontFamily="JetBrains Mono">STOP</text>
                          {[40, 75, 110, 145, 180, 215, 250, 285, 320, 355, 390, 425].map((cx, i) => {
                            const bull = i % 3 !== 1;
                            const top = 46 + ((i * 17) % 58);
                            const h = 18 + ((i * 11) % 24);
                            return (
                              <g key={cx}>
                                <line x1={cx} y1={top - 8} x2={cx} y2={top + h + 8} stroke="var(--fg)" strokeWidth="1" />
                                <rect
                                  x={cx - 5}
                                  y={top}
                                  width="10"
                                  height={h}
                                  fill={bull ? 'var(--chart-bull)' : 'var(--chart-bear)'}
                                />
                              </g>
                            );
                          })}
                        </svg>
                      </div>
                      <div className="md:col-span-4 border border-[var(--border)] bg-[var(--bg-elevated)] p-4 space-y-3 text-xs">
                        <div className="font-medium border-b border-[var(--border)] pb-2">Execution Ticket</div>
                        <div className="flex justify-between font-mono">
                          <span className="text-[var(--muted)]">Guard Check</span>
                          <span className="text-[var(--fin-up)]">Allowed</span>
                        </div>
                        <div className="flex justify-between font-mono">
                          <span className="text-[var(--muted)]">Planned R/R</span>
                          <span>3.00R</span>
                        </div>
                        <div className="flex justify-between font-mono">
                          <span className="text-[var(--muted)]">Leverage</span>
                          <span>3x</span>
                        </div>
                        <button
                          type="button"
                          onClick={onPreview}
                          className="w-full py-2 bg-[var(--accent)] text-[var(--accent-fg)] font-medium cursor-pointer"
                        >
                          Launch Interactive Terminal
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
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
            <span>Paper workspace · Native perpetual execution on hold</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
