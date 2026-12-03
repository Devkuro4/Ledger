import React, { useEffect, useState } from 'react';
import {
  LayoutGrid,
  CandlestickChart,
  Compass,
  ShieldCheck,
  ScanEye,
  History,
  Sparkles,
  TrendingUp,
  CircleDot,
  Network,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  LogOut,
  Info,
} from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';

export const NAV_GROUPS = [
  {
    id: 'Workspace',
    label: 'Workspace',
    description: 'Portfolio intelligence & simulated cockpit',
    items: ['Home', 'Trade'],
  },
  {
    id: 'Discipline',
    label: 'Discipline',
    description: 'Plan blueprints, risk rules & execution review',
    items: ['Commit', 'Guard', 'Mirror', 'Replay'],
  },
  {
    id: 'Intelligence',
    label: 'Intelligence',
    description: 'AI coaching, long-term trajectory & recovery',
    items: ['Lantern', 'Progress', 'Eclipse'],
  },
  {
    id: 'Account',
    label: 'Account',
    description: 'External data sources, sync & privacy controls',
    items: ['Connections', 'Privacy & Trust'],
  },
] as const;

export const PAGE_LABELS: Record<string, string> = {
  Home: 'Overview',
  Trade: 'Terminal',
  Commit: 'Commit',
  Guard: 'Guard',
  Mirror: 'Mirror',
  Replay: 'Replay',
  Lantern: 'Lantern',
  Progress: 'Progress',
  Eclipse: 'Eclipse',
  Connections: 'Connections',
  'Privacy & Trust': 'Privacy & Trust',
};

const PAGE_ICONS: Record<string, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  Home: LayoutGrid,
  Trade: CandlestickChart,
  Commit: Compass,
  Guard: ShieldCheck,
  Mirror: ScanEye,
  Replay: History,
  Lantern: Sparkles,
  Progress: TrendingUp,
  Eclipse: CircleDot,
  Connections: Network,
  'Privacy & Trust': Lock,
};

export function AppShell({
  page,
  pages,
  onPage,
  userName,
  modeLabel,
  notice,
  onSignOut,
  isSignedIn,
  recoveryActive,
  children,
}: {
  page: string;
  pages: string[];
  onPage: (p: string) => void;
  userName: string;
  modeLabel: string;
  notice: string;
  onSignOut: () => void;
  isSignedIn: boolean;
  recoveryActive: boolean;
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showNote, setShowNote] = useState(false);

  const activeGroup = NAV_GROUPS.find((g) => (g.items as readonly string[]).includes(page)) ?? NAV_GROUPS[0];

  // Keyboard navigation shortcuts (1-9 for primary pages when not typing)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target as HTMLElement)?.isContentEditable) {
        return;
      }
      if (e.altKey && e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        if (pages[idx]) {
          e.preventDefault();
          onPage(pages[idx]);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pages, onPage]);

  const selectPage = (p: string) => {
    onPage(p);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[var(--bg)] text-[var(--fg)]">
      {/* Desktop Dual Sidebar */}
      <aside className="hidden lg:flex shrink-0 border-r border-[var(--border)] bg-[var(--bg-elevated)] sticky top-0 h-screen">
        {/* Primary Icon Rail */}
        <div className="w-14 border-r border-[var(--border)] flex flex-col items-center justify-between py-3 bg-[var(--bg)]">
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => selectPage('Home')}
              aria-label="LEDGER overview"
              className="w-9 h-9 border border-[var(--border-strong)] bg-[var(--bg-elevated)] font-bold text-sm flex items-center justify-center hover:border-[var(--fg)] transition-colors cursor-pointer"
            >
              L
            </button>
            <div className="w-6 h-px bg-[var(--border)] my-1" />
            {NAV_GROUPS.map((g) => {
              const firstAvailable = g.items.find((item) => pages.includes(item));
              if (!firstAvailable) return null;
              const Icon = PAGE_ICONS[firstAvailable] ?? LayoutGrid;
              const active = g.id === activeGroup.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  title={g.label}
                  aria-label={g.label}
                  onClick={() => selectPage(firstAvailable)}
                  className={`w-9 h-9 flex items-center justify-center border transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--fg)] bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'border-transparent text-[var(--muted)] hover:text-[var(--fg)] hover:border-[var(--border)]'
                  }`}
                >
                  <Icon className="w-4 h-4" strokeWidth={1.5} />
                </button>
              );
            })}
          </div>

          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!collapsed}
              className="w-9 h-9 flex items-center justify-center border border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)] transition-colors cursor-pointer"
            >
              {collapsed ? <PanelLeftOpen className="w-4 h-4" strokeWidth={1.5} /> : <PanelLeftClose className="w-4 h-4" strokeWidth={1.5} />}
            </button>
          </div>
        </div>

        {/* Contextual Secondary Sidebar */}
        {!collapsed ? (
          <div className="w-56 flex flex-col justify-between p-4 overflow-y-auto">
            <div>
              <div className="pb-3 border-b border-[var(--border)]">
                <div className="text-sm font-bold tracking-tight">LEDGER</div>
                <div className="text-[10px] font-mono tracking-[0.16em] text-[var(--muted)] mt-0.5">
                  YOU VS. YOU.
                </div>
              </div>

              <div className="mt-4 mb-5">
                <div className="text-xs font-semibold text-[var(--fg)]">{activeGroup.label}</div>
                <p className="text-[11px] text-[var(--muted)] mt-1 leading-snug">{activeGroup.description}</p>
              </div>

              <nav aria-label="Workspace navigation" className="space-y-4">
                {[activeGroup, ...NAV_GROUPS.filter((g) => g.id !== activeGroup.id)].map((g) => {
                  const groupItems = g.items.filter((item) => pages.includes(item));
                  if (!groupItems.length) return null;
                  return (
                    <div key={g.id}>
                      <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--muted)] px-2 mb-1">
                        {g.label}
                      </div>
                      <div className="space-y-0.5">
                        {groupItems.map((item) => {
                          const Icon = PAGE_ICONS[item] ?? LayoutGrid;
                          const active = page === item;
                          return (
                            <button
                              key={item}
                              type="button"
                              aria-current={active ? 'page' : undefined}
                              onClick={() => selectPage(item)}
                              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 text-xs transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[var(--bg-muted)] text-[var(--fg)] font-semibold border border-[var(--border-strong)]'
                                  : 'text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--bg)] border border-transparent'
                              }`}
                            >
                              <span className="flex items-center gap-2.5 truncate">
                                <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                                <span className="truncate">{PAGE_LABELS[item] ?? item}</span>
                              </span>
                              {item === 'Eclipse' && recoveryActive && (
                                <span className="font-mono text-[10px] text-[var(--fin-warn)]">ACTIVE</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </nav>
            </div>

            <div className="pt-4 mt-4 border-t border-[var(--border)] flex items-center gap-2.5">
              <div className="w-8 h-8 border border-[var(--border-strong)] bg-[var(--bg)] flex items-center justify-center font-mono text-xs font-semibold shrink-0">
                {(userName || 'L').slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium truncate">{userName || 'Trader'}</div>
                <div className="text-[10px] font-mono text-[var(--muted)] truncate">
                  {isSignedIn ? 'Cloud sync · Devnet' : 'Local preview · Devnet'}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="w-12 flex flex-col items-center py-3 gap-1 overflow-y-auto">
            {pages.map((item) => {
              const Icon = PAGE_ICONS[item] ?? LayoutGrid;
              const active = page === item;
              return (
                <button
                  key={item}
                  type="button"
                  title={PAGE_LABELS[item] ?? item}
                  aria-label={PAGE_LABELS[item] ?? item}
                  onClick={() => selectPage(item)}
                  className={`w-8 h-8 flex items-center justify-center border transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--fg)] bg-[var(--bg-muted)] text-[var(--fg)]'
                      : 'border-transparent text-[var(--muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              );
            })}
          </div>
        )}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-72 max-w-[85vw] bg-[var(--bg-elevated)] border-r border-[var(--border)] p-4 flex flex-col justify-between overflow-y-auto">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
                <div>
                  <div className="text-sm font-bold">LEDGER</div>
                  <div className="text-[10px] font-mono text-[var(--muted)]">YOU VS. YOU.</div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation"
                  className="p-1.5 border border-[var(--border)] text-[var(--fg)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="mt-4 space-y-4">
                {NAV_GROUPS.map((g) => {
                  const groupItems = g.items.filter((item) => pages.includes(item));
                  if (!groupItems.length) return null;
                  return (
                    <div key={g.id}>
                      <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--muted)] mb-1">
                        {g.label}
                      </div>
                      <div className="space-y-1">
                        {groupItems.map((item) => {
                          const Icon = PAGE_ICONS[item] ?? LayoutGrid;
                          return (
                            <button
                              key={item}
                              type="button"
                              onClick={() => selectPage(item)}
                              className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs border ${
                                page === item
                                  ? 'border-[var(--fg)] bg-[var(--bg-muted)] font-semibold'
                                  : 'border-transparent text-[var(--muted)]'
                              }`}
                            >
                              <Icon className="w-4 h-4" strokeWidth={1.5} />
                              <span>{PAGE_LABELS[item] ?? item}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </nav>
            </div>
            <div className="pt-4 border-t border-[var(--border)] text-xs text-[var(--muted)]">
              Signed in as <strong className="text-[var(--fg)]">{userName}</strong>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Workspace Top Bar */}
        <header className="sticky top-0 z-30 h-14 border-b border-[var(--border)] bg-[var(--bg)]/95 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--fg)]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs text-[var(--muted)] min-w-0">
              <span className="hidden sm:inline font-mono">{activeGroup.label}</span>
              <span className="hidden sm:inline">/</span>
              <h1 className="text-sm sm:text-base font-semibold text-[var(--fg)] truncate">
                {PAGE_LABELS[page] ?? page}
              </h1>
              <span className="hidden md:inline text-[11px] font-mono text-[var(--muted)]">· {modeLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowNote((v) => !v)}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-mono border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--muted)] hover:text-[var(--fg)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Workspace environment details"
            >
              <Info className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Paper · Devnet</span>
            </button>
            <ThemeToggle />
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--fg)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>{isSignedIn ? 'Sign out' : 'Reset'}</span>
            </button>
          </div>
        </header>

        {showNote && (
          <div className="border-b border-[var(--border)] bg-[var(--bg-muted)] px-4 sm:px-6 py-2.5 text-xs text-[var(--fg-secondary)] flex items-center justify-between gap-4">
            <span>
              Paper trading simulation is active. Live quotes &amp; depth reflect Coinbase Exchange spot reference feeds; native perpetual execution is temporarily on hold and blockchain lookups target Solana Devnet only.
            </span>
            <button
              type="button"
              onClick={() => setShowNote(false)}
              className="text-xs font-mono text-[var(--muted)] hover:text-[var(--fg)] shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {recoveryActive && page !== 'Eclipse' && (
          <div className="border-b border-[var(--border)] bg-[var(--bg-elevated)] px-4 sm:px-6 py-2.5 text-xs flex flex-wrap items-center justify-between gap-3">
            <span className="text-[var(--fin-warn)] font-medium">
              Eclipse recovery mode is active — new simulated entries are paused while safe position reductions and exits remain available.
            </span>
            <button
              type="button"
              onClick={() => selectPage('Eclipse')}
              className="font-mono text-xs underline text-[var(--fg)] cursor-pointer"
            >
              Open Eclipse
            </button>
          </div>
        )}

        {notice && (
          <div role="status" className="border-b border-[var(--border)] bg-[var(--bg-elevated)] px-4 sm:px-6 py-2 text-xs font-mono text-[var(--fg)]">
            {notice}
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
