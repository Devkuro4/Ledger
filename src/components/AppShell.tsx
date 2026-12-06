import React, { useEffect, useRef } from 'react';
import {
  LayoutGrid,
  CandlestickChart,
  Compass,
  ShieldCheck,
  ScanEye,
  Play,
  Sparkles,
  TrendingUp,
  CircleDot,
  Plug,
  BookOpen,
  Lock,
  Menu,
  X,
  LogOut,
  Info,
} from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import './workspace-design.css';
import './ledger-glass.css';
import './concept.css';

const PRIMARY_PAGES = ['Home', 'Journal', 'Commit', 'Guard', 'Mirror', 'Lantern', 'Eclipse'];

const PAGE_LABELS: Record<string, string> = {
  Home: 'My discipline',
  Trade: 'Trade',
  Commit: 'Commit',
  Guard: 'Guard',
  Mirror: 'Mirror',
  Replay: 'Replay',
  Lantern: 'Lantern',
  Progress: 'Progress',
  Eclipse: 'Eclipse',
  Connections: 'Connections',
  Journal: 'Journal',
  'Privacy & Trust': 'Privacy & Trust',
};

const NAV_GROUPS = [
  { label: 'My journey', items: ['Home', 'Journal', 'Commit', 'Guard'] },
  { label: 'Understand & improve', items: ['Mirror', 'Replay', 'Lantern', 'Progress', 'Eclipse'] },
  { label: 'Trading tools', items: ['Trade', 'Connections', 'Privacy & Trust'] },
];

const PAGE_ICONS: Record<string, typeof LayoutGrid> = {
  Home: LayoutGrid,
  Trade: CandlestickChart,
  Commit: Compass,
  Guard: ShieldCheck,
  Mirror: ScanEye,
  Replay: Play,
  Lantern: Sparkles,
  Progress: TrendingUp,
  Eclipse: CircleDot,
  Connections: Plug,
  Journal: BookOpen,
  'Privacy & Trust': Lock,
};

export function AppShell({
  page,
  pages,
  onPage,
  name,
  modeLabel,
  isSignedIn,
  recoveryActive,
  notice,
  onSignOut,
  onOpenLanding,
  onStartPractice,
  walkthrough,
  children,
}: {
  page: string;
  pages: string[];
  onPage: (p: string) => void;
  name: string;
  modeLabel: string;
  isSignedIn: boolean;
  recoveryActive?: boolean;
  notice?: string;
  onSignOut: () => void;
  onOpenLanding?: () => void;
  onStartPractice?: () => void;
  walkthrough?: React.ReactNode;
  children: React.ReactNode;
}) {
  const drawer = useRef<HTMLDialogElement>(null);
  const content = useRef<HTMLElement>(null);
  const previousPage = useRef(page);

  useEffect(() => {
    document.title = `Ledger · ${PAGE_LABELS[page] ?? page}`;
    if (previousPage.current === page) return;
    previousPage.current = page;
    window.scrollTo(0, 0);
    content.current?.focus({ preventScroll: true });
  }, [page]);
  const isConceptPage = page !== 'Trade' && PRIMARY_PAGES.includes(page);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (document.querySelector('[data-ledger-modal="true"]')) return;
      if (!event.altKey || !/^[1-9]$/.test(event.key)) return;
      const destination = pages[Number(event.key) - 1];
      if (!destination) return;
      event.preventDefault();
      drawer.current?.close();
      onPage(destination);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pages, onPage]);

  function selectPage(destination: string) {
    drawer.current?.close();
    onPage(destination);
  }

  return (
    <div className="cx-canvas ledger-shell" data-page={page}>
      {page === 'Eclipse' && <div className="cx-eclipse-glow" aria-hidden="true" />}

      {/* Full Workspace Drawer */}
      <dialog
        ref={drawer}
        aria-label="Workspace navigation"
        className="ledger-drawer"
        onClick={(event) => {
          if (event.target === event.currentTarget) drawer.current?.close();
        }}
      >
        <div className="ledger-drawer-body">
          <div className="ledger-brand">
            <button type="button" onClick={() => selectPage('Home')} aria-label="LEDGER overview">
              <span className="ledger-brand-mark" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              LEDGER
            </button>
            <button
              type="button"
              className="ledger-icon-button"
              aria-label="Close navigation"
              onClick={() => drawer.current?.close()}
            >
              <X size={17} />
            </button>
          </div>
          <nav className="ledger-nav" aria-label="Workspace navigation">
            {NAV_GROUPS.map((group) => {
              const items = group.items.filter((item) => pages.includes(item));
              if (!items.length) return null;
              return (
                <div key={group.label} className="ledger-nav-group">
                  <div className="ledger-nav-label">{group.label}</div>
                  {items.map((item) => {
                    const Icon = PAGE_ICONS[item] ?? LayoutGrid;
                    return (
                      <button
                        key={item}
                        type="button"
                        aria-current={page === item ? 'page' : undefined}
                        onClick={() => selectPage(item)}
                      >
                        <Icon size={16} strokeWidth={1.6} />
                        <span>{PAGE_LABELS[item] ?? item}</span>
                        {item === 'Eclipse' && recoveryActive && (
                          <span className="sr-only">Recovery active</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </nav>
          <div className="ledger-user space-y-2">
            <div className="flex items-center gap-2.5 w-full">
              <span className="ledger-avatar" aria-hidden="true">
                {Array.from(name || 'L').slice(0, 2).join('').toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <strong className="block truncate text-xs">{name || 'Preview'}</strong>
                <small className="text-[11px]">{isSignedIn ? 'Cloud workspace' : modeLabel}</small>
              </div>
              <button
                type="button"
                className="ledger-icon-button"
                aria-label={isSignedIn ? 'Sign out' : 'Reset preview'}
                title={isSignedIn ? 'Sign out' : 'Reset preview'}
                onClick={() => {
                  drawer.current?.close();
                  onSignOut();
                }}
              >
                <LogOut size={15} strokeWidth={1.6} />
              </button>
            </div>
            {onStartPractice && (
              <button
                type="button"
                className="w-full text-left text-[11px] text-[var(--cx-text)] font-medium hover:underline pt-1 cursor-pointer"
                onClick={() => {
                  drawer.current?.close();
                  onStartPractice();
                }}
              >
                Try a practice trade
              </button>
            )}
            {onOpenLanding && (
              <button
                type="button"
                className="w-full text-left text-[11px] text-[var(--cx-muted)] hover:text-[var(--cx-text)] pt-1 cursor-pointer"
                onClick={() => {
                  drawer.current?.close();
                  onOpenLanding();
                }}
              >
                View Landing &amp; Docs
              </button>
            )}
          </div>
        </div>
      </dialog>

      {/* Top Floating Navigation matching sample .nav */}
      <header className="cx-topbar">
        <div className="cx-corner-left">
          <button
            type="button"
            className="cx-corner-pill"
            onClick={() => drawer.current?.showModal()}
            aria-label="Open full workspace menu"
            aria-haspopup="dialog"
          >
            <Menu size={15} strokeWidth={1.7} />
            <span>More</span>
          </button>
          {recoveryActive && page !== 'Eclipse' && isConceptPage && (
            <button
              type="button"
              className="cx-corner-pill !text-[var(--fin-warn)]"
              onClick={() => selectPage('Eclipse')}
              title="Eclipse pause is active. New paper entries are paused; exits remain open."
            >
              <CircleDot size={13} strokeWidth={2} />
              <span className="hidden md:inline">Pause active</span>
            </button>
          )}
        </div>

        <nav className="cx-nav" aria-label="Primary pages">
          <button
            type="button"
            className="cx-nav-brand"
            onClick={() => selectPage('Home')}
          >
            LEDGER
          </button>
          {PRIMARY_PAGES.filter((item) => pages.includes(item)).map((item) => (
            <button
              key={item}
              type="button"
              className={`cx-nav-item ${page === item ? 'on' : ''}`}
              aria-current={page === item ? 'page' : undefined}
              onClick={() => selectPage(item)}
            >
              {PAGE_LABELS[item] ?? item}
            </button>
          ))}
        </nav>

        <div className="cx-corner-right">
          <button
            type="button"
            className="cx-corner-pill"
            onClick={() => selectPage('Guard')}
            title="Guard Risk Limits"
          >
            <Info size={14} strokeWidth={1.7} />
            <span className="hidden sm:inline">Guard</span>
          </button>
          <div className="cx-corner-pill !px-1">
            <ThemeToggle compact plain />
          </div>
        </div>
      </header>

      {notice && !isConceptPage && (
        <div className="w-[min(1100px,calc(100%-32px))] mx-auto mt-3 cx-g !py-2.5 !px-4 text-xs flex items-center justify-between" role="status">
          <span>{notice}</span>
        </div>
      )}

      {notice && isConceptPage && (
        <div
          className="fixed bottom-4 right-4 z-40 cx-g !py-2 !px-3.5 text-xs shadow-lg max-w-sm"
          role="status"
        >
          <span>{notice}</span>
        </div>
      )}

      {recoveryActive && page !== 'Eclipse' && !isConceptPage && (
        <div className="w-[min(1100px,calc(100%-32px))] mx-auto mt-3 cx-g !py-2.5 !px-4 text-xs flex items-center justify-between gap-3">
          <span className="text-[var(--fin-warn)]">
            Eclipse pause is active. New paper entries are paused; exits remain open.
          </span>
          <button type="button" className="cx-pill cx-pill-btn on" onClick={() => selectPage('Eclipse')}>
            Open Eclipse
          </button>
        </div>
      )}

      {walkthrough}

      <main ref={content} tabIndex={-1} className={isConceptPage ? 'cx-stage-wrap' : 'ledger-main'} aria-label={PAGE_LABELS[page] ?? page}>
        {children}
      </main>
    </div>
  );
}
