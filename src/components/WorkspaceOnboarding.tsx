import { useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, X, LayoutGrid, Compass, ShieldCheck, CandlestickChart, CircleDot, ScanEye, History, BookOpen, BarChart3, Sparkles } from 'lucide-react';
import './workspace-onboarding.css';

type TourStep = { page: string; title: string; tip: string; selector: string; wait?: 'open' | 'close' };
const TOUR_STEPS: TourStep[] = [
  { page: 'Home', title: 'Your workspace', tip: 'Follow equity and discipline here. Let’s try a paper trade.', selector: '.calm-range' },
  { page: 'Commit', title: 'Plan your trade', tip: 'Set entry, stop and target. Watch the diagram change. Planning is optional.', selector: '[aria-label="Plan Preview"]' },
  { page: 'Guard', title: 'Know your limits', tip: 'Review your risk rules. Guard checks them before entry.', selector: '[aria-label="Accountability mode"]' },
  { page: 'Trade', title: 'Choose a market', tip: 'Select a market and inspect its chart.', selector: '[aria-label="Market watchlist"]' },
  { page: 'Trade', title: 'Place a paper order', tip: 'Choose Direct trade or a saved plan. Set size and submit a simulated order.', selector: '[aria-label="Trade ticket"]', wait: 'open' },
  { page: 'Trade', title: 'Manage your position', tip: 'Find your new position in Trading activity. Close it when ready.', selector: '[aria-label="Trading activity"]', wait: 'close' },
  { page: 'Mirror', title: 'Check your discipline', tip: 'Review how your execution matched your plan, when one exists.', selector: 'main svg[aria-label^="Four checks"]' },
  { page: 'Replay', title: 'See what happened', tip: 'Play or scrub the timeline to compare your fills and planned levels.', selector: '[aria-label="Replay timeline"]' },
  { page: 'Journal', title: 'Your trade is recorded', tip: 'Find your execution and reflect on the decisions you made.', selector: '.journal-tabs' },
  { page: 'Progress', title: 'Track your consistency', tip: 'Explore your discipline calendar as your history grows.', selector: '[aria-label="Trading days"]' },
  { page: 'Lantern', title: 'Reflect with Lantern', tip: 'Talk through your decisions and emotions with your coach.', selector: '.lantern-chat-form, main textarea' },
  { page: 'Eclipse', title: 'Reset when you need to', tip: 'Try the breathing guide. Taking a break is always an option.', selector: '[aria-label="Toggle breathing guide"]' },
];

const STEP_ICONS = [LayoutGrid, Compass, ShieldCheck, CandlestickChart, CandlestickChart, CircleDot, ScanEye, History, BookOpen, BarChart3, Sparkles, CircleDot];

const EMPTY_POSITIONS: readonly {id: string; status: 'open' | 'closed'}[] = [];

type Props = { open: boolean; busy: boolean; page: string; onClose: () => void; onNavigate: (page: string) => void; onStartPractice: () => void; positions: readonly {id: string; status: 'open' | 'closed'}[]; onReview: (page: 'Mirror' | 'Replay', id: string) => void };

export function WorkspaceOnboarding({ open, busy, page, onClose, onNavigate, onStartPractice, positions = EMPTY_POSITIONS, onReview }: Props) {
  const titleId = useId();
  const [stepIndex, setStepIndex] = useState(0);
  const [positionId, setPositionId] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const [interacted, setInteracted] = useState(false);
  const baseline = useRef(new Set<string>());
  const wasOpen = useRef(false);
  const step = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0];
  const StepIcon = STEP_ICONS[stepIndex] ?? LayoutGrid;
  const isLast = stepIndex === TOUR_STEPS.length - 1;
  useEffect(() => { setInteracted(false); }, [stepIndex, open]);
  useEffect(() => {
    if (!open || page !== 'Trade' || step.page !== 'Trade') return;
    const section = step.wait==='open'?'Trade ticket':step.wait==='close'?'Positions':'Markets';
    const frame = window.requestAnimationFrame(() => window.dispatchEvent(new CustomEvent('ledger:guide-terminal', {detail:section})));
    return () => window.cancelAnimationFrame(frame);
  }, [open, page, stepIndex, step]);
  useEffect(() => {
    if (!open || page !== step.page || collapsed || step.wait) return;
    const observe = (event: Event) => {
      if (!(event.target instanceof Element)) return;
      const target = event.target.closest(step.selector);
      if (!target) return;
      if (event.type === 'click' && !event.target.closest('button, a, summary, [role="button"], [role="tab"], input, select, svg')) return;
      setInteracted(true);
    };
    document.addEventListener('click', observe, true);
    document.addEventListener('input', observe, true);
    document.addEventListener('change', observe, true);
    return () => { document.removeEventListener('click', observe, true); document.removeEventListener('input', observe, true); document.removeEventListener('change', observe, true); };
  }, [open, page, step, collapsed]);
  useEffect(() => {
    if (open && !wasOpen.current) {
      baseline.current = new Set(positions.map(p => p.id));
      setStepIndex(0); setPositionId(''); setCollapsed(false);
      onNavigate('Home');
    }
    wasOpen.current = open;
  }, [open, positions, onNavigate]);
  useEffect(() => {
    if (!open || step.wait !== 'open' || positionId) return;
    const fresh = positions.find(p => !baseline.current.has(p.id));
    if (fresh) { setPositionId(fresh.id); setStepIndex(5); if(page!=='Trade') onNavigate('Trade'); }
  }, [open, step.wait, positions, positionId, page, onNavigate]);
  useEffect(() => {
    if (open && step.wait === 'close' && positionId && positions.some(p => p.id === positionId && p.status === 'closed')) {
      setStepIndex(6); onReview('Mirror', positionId);
    }
  }, [open, step.wait, positions, positionId, onReview]);
  useEffect(() => {
    if (!open || page !== step.page || collapsed) return;
    let highlighted: Element | null = null;
    let scrolled = false;
    const update = () => {
      const target = [...document.querySelectorAll(step.selector)].find(el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden');
      if (target === highlighted) return;
      highlighted?.classList.remove('ledger-tour-highlight');
      highlighted = target ?? null;
      if (highlighted) {
        highlighted.classList.add('ledger-tour-highlight');
        if (!scrolled) { highlighted.scrollIntoView({block:'nearest', inline:'nearest', behavior: 'auto'}); scrolled = true; }
      }
    };
    update();
    const root = document.querySelector('main');
    const observer = new MutationObserver(update);
    if (root) observer.observe(root, {childList:true, subtree:true, attributes:true, attributeFilter:['data-mobile-section','hidden','open']});
    window.addEventListener('resize', update);
    return () => { observer.disconnect(); window.removeEventListener('resize', update); highlighted?.classList.remove('ledger-tour-highlight'); };
  }, [open, page, step.selector, step.page, collapsed]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy && !e.defaultPrevented) onClose(); };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [open, busy, onClose]);
  function go(index: number) {
    const next = TOUR_STEPS[index]; if (!next) return;
    setStepIndex(index); setInteracted(false);
    if (positionId && (next.page === 'Mirror' || next.page === 'Replay')) onReview(next.page, positionId);
    else if (page !== next.page) onNavigate(next.page);
  }
  if (!open) return null;
  return <aside className="onboarding-inline" aria-labelledby={titleId}>
    <div className="onboarding-top">
      <span className="onboarding-kicker">LEARN LEDGER · {stepIndex + 1}/{TOUR_STEPS.length}</span>
      <progress aria-label="Tutorial progress" max={TOUR_STEPS.length} value={stepIndex + 1}/>
      <button type="button" onClick={() => setCollapsed(v => !v)} aria-expanded={!collapsed}>{collapsed ? 'Show guide' : 'Minimize'}</button>
      <button type="button" disabled={busy} onClick={onClose} aria-label="Skip tour"><X size={16}/></button>
    </div>
    {!collapsed && stepIndex===0 && page==='Home' && <div className="onboarding-journey" aria-label="Your learning journey">{[[Compass,'Plan'],[CandlestickChart,'Trade'],[ScanEye,'Review'],[BarChart3,'Grow']].map(([Icon,label])=>{const JourneyIcon=Icon as typeof Compass;return <div className="onboarding-journey-card" key={String(label)}><JourneyIcon size={18} strokeWidth={1.6}/><span>{String(label)}</span></div>;})}</div>}
    {!collapsed && <div className="onboarding-content">
      <div className="onboarding-copy" aria-live="polite"><h2 id={titleId}><StepIcon size={17} strokeWidth={1.7} aria-hidden="true"/>{step.title}</h2><p>{step.tip}</p>{!step.wait && <span className="onboarding-wait" role="status">{interacted ? '✓ Explored' : 'Try it on the workspace.'}</span>}{step.wait && <span className="onboarding-wait">{step.wait === 'open' ? 'Open a paper position to continue' : 'Close your position to continue'}</span>}</div>
      <div className="onboarding-actions">
        {page===step.page && <button type="button" onClick={()=>document.querySelector('.ledger-tour-highlight')?.scrollIntoView({block:'center',inline:'nearest'})}>Find control</button>}
        {stepIndex > 0 && <button type="button" disabled={busy} onClick={() => go(stepIndex - 1)}><ArrowLeft size={14}/> Back</button>}
        {page !== step.page ? <button type="button" className="onboarding-primary" onClick={() => onNavigate(step.page)}>Return to {step.page}</button> : step.wait === 'open' ? <><button type="button" disabled={busy} onClick={() => {onClose(); onStartPractice();}}>Use guided simulation</button><button type="button" disabled={busy} onClick={() => go(6)}>Explore without trading</button></> : step.wait === 'close' ? <button type="button" disabled={busy} onClick={() => go(6)}>Continue without closing</button> : <button type="button" className="onboarding-primary" disabled={busy} onClick={() => isLast ? onClose() : go(stepIndex + 1)}>{isLast ? 'Finish' : interacted ? 'Next step' : 'Continue'} <ArrowRight size={14}/></button>}
      </div>
    </div>}
    {collapsed && <span id={titleId} className="sr-only">{step.title}</span>}
  </aside>;
}
