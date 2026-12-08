import React, { useEffect, useRef } from 'react';
import { LayoutGrid, CandlestickChart, Compass, ShieldCheck, ScanEye, Play, Sparkles, TrendingUp, CircleDot, Plug, BookOpen, Lock, Menu, X, LogOut, ArrowUpRight, UserRound, ChevronDown } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import { WorkspaceButton } from './WorkspaceButton';
import './workspace-design.css';
import './ledger-glass.css';
import './concept.css';
import './profile-navigation.css';

const PRIMARY_PAGES = ['Home', 'Commit', 'Trade', 'Lantern', 'Eclipse'];
const PAGE_LABELS: Record<string, string> = { Home: 'Overview', Trade: 'Trade', Commit: 'Commit', Guard: 'Guard', Mirror: 'Mirror', Replay: 'Replay', Lantern: 'Lantern', Progress: 'Progress', Eclipse: 'Eclipse', Profile: 'Profile', Connections: 'Connections', Journal: 'Journal', 'Privacy & Trust': 'Privacy & Trust' };
const NAV_GROUPS = [
  { label: 'Workspace', items: ['Home', 'Commit', 'Trade', 'Guard'] },
  { label: 'Reflection', items: ['Journal', 'Mirror', 'Replay', 'Lantern', 'Progress', 'Eclipse'] },
  { label: 'Account', items: ['Profile', 'Connections', 'Privacy & Trust'] },
];
const PAGE_ICONS: Record<string, typeof LayoutGrid> = { Home: LayoutGrid, Trade: CandlestickChart, Commit: Compass, Guard: ShieldCheck, Mirror: ScanEye, Replay: Play, Lantern: Sparkles, Progress: TrendingUp, Eclipse: CircleDot, Profile: UserRound, Connections: Plug, Journal: BookOpen, 'Privacy & Trust': Lock };

export function AppShell({ page, pages, onPage, name, username, avatar, modeLabel, demo, isSignedIn, recoveryActive, notice, onSignOut, onOpenLanding, onStartPractice, onOpenOnboarding, walkthrough, children }: {
  page: string; pages: string[]; onPage: (p: string) => void; name: string; username?: string | null; avatar?: string | null; modeLabel: string; demo?: boolean; isSignedIn: boolean;
  recoveryActive?: boolean; notice?: string; onSignOut: () => void; onOpenLanding?: () => void;
  onStartPractice?: () => void; onOpenOnboarding?: () => void; walkthrough?: React.ReactNode; children: React.ReactNode;
}) {
  const drawer = useRef<HTMLDialogElement>(null);
  const profileMenu = useRef<HTMLDetailsElement>(null);
  const profileTrigger = useRef<HTMLElement>(null);
  useEffect(() => {
    const outside = (event: PointerEvent) => { if (!profileMenu.current?.contains(event.target as Node)) profileMenu.current?.removeAttribute('open'); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape' && profileMenu.current?.open) { profileMenu.current.open = false; profileTrigger.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, []);
  const avatarView = <span className="ledger-avatar workspace-account-avatar" aria-hidden="true">{avatar ? <img src={avatar} alt="" /> : Array.from(name || 'L').slice(0,2).join('').toUpperCase()}</span>;
  const content = useRef<HTMLElement>(null);
  const previousPage = useRef(page);
  useEffect(() => {
    document.title = `LEDGER · ${PAGE_LABELS[page] ?? page} — You vs. You.`;
    if (previousPage.current === page) return;
    previousPage.current = page;
    window.scrollTo(0, 0);
    content.current?.focus({ preventScroll: true });
  }, [page]);
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (document.querySelector('[data-ledger-modal="true"]')) return;
      if (!event.altKey || !/^[1-9]$/.test(event.key)) return;
      const destination = pages[Number(event.key) - 1];
      if (!destination) return;
      event.preventDefault(); drawer.current?.close(); onPage(destination);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pages, onPage]);
  function selectPage(destination: string) { drawer.current?.close(); profileMenu.current?.removeAttribute('open'); onPage(destination); }
  const brand = <WorkspaceButton className="workspace-brand" onClick={() => selectPage('Home')} aria-label="LEDGER overview"><BookOpen size={22} strokeWidth={1.4} /><span><strong>LEDGER</strong><small>YOU VS. YOU.</small></span></WorkspaceButton>;
  const navigation = (label: string) => <nav className="ledger-nav" aria-label={label}>{NAV_GROUPS.map(group => {
    const items = group.items.filter(item => pages.includes(item));
    if (!items.length) return null;
    return <div className="ledger-nav-group" key={group.label}><div className="ledger-nav-label">{group.label}</div>{items.map(item => {
      const Icon = PAGE_ICONS[item] ?? LayoutGrid;
      return <WorkspaceButton key={item} aria-current={page === item ? 'page' : undefined} onClick={() => selectPage(item)}><Icon size={16} strokeWidth={1.5} /><span>{PAGE_LABELS[item] ?? item}</span>{item === 'Eclipse' && recoveryActive && <span className="ledger-recovery-dot" title="Pause active" />}</WorkspaceButton>;
    })}</div>;
  })}</nav>;
  const profile = <><div className="workspace-profile"><WorkspaceButton className="workspace-profile-link" onClick={() => selectPage('Profile')}>{avatarView}<span><strong>{name || 'Preview'}</strong><small>{username ? `@${username}` : isSignedIn ? 'Cloud workspace' : modeLabel}</small></span></WorkspaceButton><WorkspaceButton className="workspace-icon" aria-label={isSignedIn ? 'Sign out' : 'Reset preview'} title={isSignedIn ? 'Sign out' : 'Reset preview'} onClick={() => { drawer.current?.close(); onSignOut(); }}><LogOut size={15} /></WorkspaceButton></div><div className="workspace-secondary-actions">{onOpenOnboarding && <WorkspaceButton onClick={() => { drawer.current?.close(); onOpenOnboarding(); }}>Workspace tour <ArrowUpRight size={12} /></WorkspaceButton>}{onStartPractice && <WorkspaceButton onClick={() => { drawer.current?.close(); onStartPractice(); }}>Try a practice trade <ArrowUpRight size={12} /></WorkspaceButton>}{onOpenLanding && <WorkspaceButton onClick={() => { drawer.current?.close(); onOpenLanding(); }}>Landing &amp; Docs <ArrowUpRight size={12} /></WorkspaceButton>}</div></>;
  const primary = PRIMARY_PAGES.filter(item => pages.includes(item)).map(item => {
    const Icon = PAGE_ICONS[item] ?? LayoutGrid;
    return <WorkspaceButton className="workspace-nav-item" title={PAGE_LABELS[item] ?? item} key={item} aria-current={page === item ? 'page' : undefined} onClick={() => selectPage(item)}><Icon size={17} strokeWidth={1.5} /><span>{PAGE_LABELS[item] ?? item}</span></WorkspaceButton>;
  });
  return <div className="cx-canvas ledger-shell" data-page={page}>
    <aside className="workspace-sidebar"><WorkspaceButton className="workspace-rail-brand" onClick={() => selectPage('Home')} aria-label="LEDGER overview" title="LEDGER"><BookOpen size={23} strokeWidth={1.3} /></WorkspaceButton><nav className="workspace-rail" aria-label="Workspace shortcuts">{primary}{pages.includes('Profile') && <WorkspaceButton className="workspace-nav-item" title="Profile" aria-label="Profile" aria-current={page==='Profile'?'page':undefined} onClick={()=>selectPage('Profile')}><UserRound size={19}/><span>Profile</span></WorkspaceButton>}</nav><WorkspaceButton className="workspace-icon" title="All workspace pages" aria-label="Open all workspace pages" aria-haspopup="dialog" onClick={() => drawer.current?.showModal()}><Menu size={19} /></WorkspaceButton></aside>
    <dialog ref={drawer} aria-label="Workspace navigation" className="ledger-drawer" onClick={event => { if (event.target === event.currentTarget) drawer.current?.close(); }}><div className="ledger-drawer-body"><div className="ledger-brand">{brand}<WorkspaceButton className="workspace-icon" aria-label="Close navigation" onClick={() => drawer.current?.close()}><X size={18} /></WorkspaceButton></div>{navigation('Workspace navigation')}{profile}</div></dialog>
    <header className="workspace-header">{brand}<div className="workspace-header-context">LEDGER <span>YOU VS. YOU.</span></div><nav className="workspace-primary" aria-label="Primary pages">{primary}</nav><div className="workspace-header-tools"><span className="workspace-mode" title={modeLabel}><i />Paper trading{demo ? ' · Demo data' : ''}</span><ThemeToggle compact plain />{pages.includes('Profile') && <details ref={profileMenu} className="workspace-account"><summary ref={profileTrigger} aria-label="Open profile menu" className="workspace-account-trigger">{avatarView}<span className="workspace-account-name"><strong>{name || 'Preview'}</strong>{username && <small>@{username}</small>}</span><ChevronDown size={14} className="workspace-account-chevron"/></summary><div className="workspace-account-menu"><div className="workspace-account-heading"><strong>{name || 'Preview'}</strong><small>{username ? `@${username}` : modeLabel}</small></div><WorkspaceButton onClick={()=>selectPage('Profile')}><UserRound size={16}/>My Profile</WorkspaceButton><WorkspaceButton onClick={()=>selectPage('Connections')}><Plug size={16}/>Connections</WorkspaceButton><WorkspaceButton onClick={()=>selectPage('Privacy & Trust')}><Lock size={16}/>Privacy &amp; Trust</WorkspaceButton><WorkspaceButton onClick={()=>{profileMenu.current?.removeAttribute('open');onSignOut()}}><LogOut size={16}/>{isSignedIn?'Sign out':'Reset preview'}</WorkspaceButton></div></details>}<WorkspaceButton className="workspace-icon workspace-menu" title="All workspace pages" aria-label="Open full workspace menu" aria-haspopup="dialog" onClick={() => drawer.current?.showModal()}><Menu size={18} /></WorkspaceButton></div></header>
    {notice && <div className="workspace-notice" role="status">{notice}</div>}
    {recoveryActive && page !== 'Eclipse' && <div className="workspace-pause-banner"><span>New entries paused · Closing positions stays available</span><WorkspaceButton onClick={() => selectPage('Eclipse')}>Open Eclipse</WorkspaceButton></div>}
    {walkthrough}
    <main ref={content} tabIndex={-1} className={page === 'Trade' ? 'ledger-main' : 'cx-stage-wrap'} aria-label={PAGE_LABELS[page] ?? page}>{children}</main>
    <nav className="workspace-mobile-nav" aria-label="Mobile pages">{['Home','Trade','Commit','Journal'].filter(item=>pages.includes(item)).map(item=>{const Icon=PAGE_ICONS[item];return <WorkspaceButton key={item} className="workspace-nav-item" aria-current={page===item?'page':undefined} onClick={()=>selectPage(item)}><Icon size={19}/><span>{item==='Commit'?'Plan':item}</span></WorkspaceButton>;})}<WorkspaceButton className="workspace-nav-item" aria-label="More workspace pages" onClick={()=>drawer.current?.showModal()}><Menu size={19}/><span>More</span></WorkspaceButton></nav>
  </div>;
}
