import React, { useEffect, useRef, useState } from 'react';
import {
  CandlestickChart, ChevronRight, CircleDot, Compass, History, Info, LayoutGrid,
  Lock, LogOut, Menu, Network, ScanEye, ShieldCheck, Sparkles, TrendingUp, X,
} from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import './workspace-design.css';
import './ledger-glass.css';

const NAV_GROUPS = [
  { label: 'Workspace', items: ['Home', 'Trade', 'Commit', 'Guard'] },
  { label: 'Review', items: ['Mirror', 'Replay', 'Lantern', 'Progress', 'Eclipse', 'Journal'] },
  { label: 'Account', items: ['Connections', 'Privacy & Trust'] },
];

const PRIMARY_PAGES = ['Home', 'Trade', 'Commit', 'Mirror', 'Replay', 'Lantern', 'Eclipse', 'Journal'];

const PAGE_LABELS: Record<string, string> = { Home: 'Overview', Trade: 'Terminal' };

const PAGE_ICONS: Record<string, typeof LayoutGrid> = {
  Home: LayoutGrid,
  Trade: CandlestickChart,
  Commit: Compass,
  Guard: ShieldCheck,
  Mirror: ScanEye,
  Replay: History,
  Journal: History,
  Lantern: Sparkles,
  Progress: TrendingUp,
  Eclipse: CircleDot,
  Connections: Network,
  'Privacy & Trust': Lock,
};

export function AppShell({
  page, pages, onPage, userName, modeLabel, notice, onSignOut, isSignedIn,
  recoveryActive, children,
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
  const drawer = useRef<HTMLDialogElement>(null);
  const [showNote, setShowNote] = useState(false);
  const activeGroup = NAV_GROUPS.find((group) => group.items.includes(page));
  const name = userName.trim() || 'Trader';

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (!event.altKey || !/^[1-9]$/.test(event.key)) return;
      const destination = pages[Number(event.key) - 1];
      if (!destination) return;
      event.preventDefault();
      drawer.current?.close();
      onPage(destination);
      window.scrollTo(0, 0);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pages, onPage]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 900px)');
    const closeOnDesktop = () => {
      if (desktop.matches) drawer.current?.close();
    };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  function selectPage(destination: string) {
    drawer.current?.close();
    onPage(destination);
    window.scrollTo(0, 0);
  }

  function sidebar(mobile = false) {
    return (
      <>
        <div className="ledger-brand">
          <button type="button" onClick={() => selectPage('Home')} aria-label="LEDGER overview">
            <span className="ledger-brand-mark" aria-hidden="true"><i /><i /><i /></span>
            LEDGER
          </button>
          {mobile && (
            <button type="button" className="ledger-icon-button" aria-label="Close navigation" onClick={() => drawer.current?.close()}>
              <X size={17} />
            </button>
          )}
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
                    <button key={item} type="button" aria-current={page === item ? 'page' : undefined} onClick={() => selectPage(item)}>
                      <Icon size={16} strokeWidth={1.6} />
                      <span>{PAGE_LABELS[item] ?? item}</span>
                      {item === 'Eclipse' && recoveryActive && <span className="sr-only">Recovery active</span>}
                      {item === 'Eclipse' && recoveryActive && <i className="ledger-recovery-dot" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>
        <div className="ledger-profile">
          <span className="ledger-avatar" aria-hidden="true">{Array.from(name).slice(0, 2).join('').toUpperCase()}</span>
          <div className="min-w-0">
            <strong className="block truncate">{name}</strong>
            <small>{isSignedIn ? 'Cloud workspace' : 'Local preview'}</small>
          </div>
          <button type="button" className="ledger-icon-button ml-auto" aria-label={isSignedIn ? 'Sign out' : 'Reset preview'} title={isSignedIn ? 'Sign out' : 'Reset preview'} onClick={onSignOut}>
            <LogOut size={15} strokeWidth={1.6} />
          </button>
        </div>
      </>
    );
  }

  return (
    <div className="ledger-shell">
      <dialog ref={drawer} aria-label="Workspace navigation" className="ledger-drawer" onClick={(event) => {
        if (event.target === event.currentTarget) drawer.current?.close();
      }}>
        <div className="ledger-drawer-body">{sidebar(true)}</div>
      </dialog>
      <div className="ledger-workspace">
        <header className="ledger-topbar">
          <div className="ledger-breadcrumb">
            <button type="button" className="ledger-icon-button ledger-workspace-menu" onClick={() => drawer.current?.showModal()} aria-label="Open navigation" aria-haspopup="dialog">
              <Menu size={19} strokeWidth={1.65} />
            </button>
            <span className="ledger-breadcrumb-group">{activeGroup?.label}</span>
            <ChevronRight className="ledger-breadcrumb-group" size={13} aria-hidden="true" />
            <span aria-current="page">{PAGE_LABELS[page] ?? page}</span>
          </div>
          <nav className="ledger-capsule" aria-label="Main pages">
            <button type="button" className="ledger-capsule-brand" onClick={() => selectPage('Home')} aria-label="Ledger overview">LEDGER</button>
            {PRIMARY_PAGES.filter(item => pages.includes(item)).map(item => (
              <button key={item} type="button" aria-current={page === item ? 'page' : undefined} onClick={() => selectPage(item)}>
                {item === 'Trade' ? 'Trade' : PAGE_LABELS[item] ?? item}
                {item === 'Eclipse' && recoveryActive && <i className="ledger-recovery-dot" aria-label="Recovery active" />}
              </button>
            ))}
          </nav>
          <div className="ledger-top-actions">
            <button type="button" className="ledger-mode" onClick={() => setShowNote(!showNote)} aria-expanded={showNote} aria-controls="workspace-environment">
              <Info size={15} strokeWidth={1.7} />
              <span>Paper · Devnet</span>
              <span className="sr-only"> environment details</span>
            </button>
            <ThemeToggle compact />
          </div>
        </header>
        <div id="workspace-environment" hidden={!showNote} className="ledger-banner">
          <strong>{modeLabel}</strong>
          <span>Paper orders are simulated. Market references use Coinbase Exchange spot data. Blockchain lookups use Solana Devnet.</span>
        </div>
        {recoveryActive && page !== 'Eclipse' && (
          <div className="ledger-banner">
            <span className="text-[var(--fin-warn)]">Eclipse recovery is active. New paper entries are paused. Position reductions and exits are available.</span>
            <button type="button" className="ledger-button" onClick={() => selectPage('Eclipse')}>Open Eclipse</button>
          </div>
        )}
        {notice && <div className="ledger-banner" role="status">{notice}</div>}
        <main className="ledger-main" aria-label={PAGE_LABELS[page] ?? page}>{children}</main>
      </div>
    </div>
  );
}
