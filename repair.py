from pathlib import Path
import sys, shutil
root=Path(sys.argv[1] if len(sys.argv)>1 else '.').resolve()
patch=Path(__file__).resolve().parent
app=root/'src/App.tsx'
s=app.read_text(encoding='utf-8')
old='''      onStartPractice={startPracticeGuide}
    />'''
if '<WorkspaceOnboarding' not in s: raise RuntimeError('Apply this patch to current GitHub main, not an older archive without WorkspaceOnboarding.')
start=s.index('<WorkspaceOnboarding')
end=s.index('/>',start)+2
block=s[start:end]
for prop,value in [('page','page'),('positions','paper.positions'),('onReview','openExecution')]:
    if prop+'=' not in block:
        block=block.replace('/>',f'  {prop}={{{value}}}\n    />')
s=s[:start]+block+s[end:]
# Move external guide into the existing in-flow walkthrough slot, if not already there.
anchor = "        ) : undefined\n      }\n    >"
if s.count(anchor)==1 and s.index('<WorkspaceOnboarding') > s.index('</AppShell>'):
    s=s.replace(block, '', 1).replace(anchor, '        ) : onboardingOpen ? (\n          '+block+'\n        ) : undefined\n      }\n    >', 1)
if s.index('<WorkspaceOnboarding') > s.index('</AppShell>'): raise RuntimeError('Cannot locate in-flow guide slot; no App.tsx changes written.')
# Keep guide in the in-flow walkthrough slot.
assert 'positions={paper.positions}' in block and 'onReview={openExecution}' in block and 'page={page}' in block
app.write_text(s,encoding='utf-8')
for p in ['WorkspaceOnboarding.tsx','workspace-onboarding.css']:
    shutil.copyfile(patch/'src/components'/p,root/'src/components'/p)
print('Onboarding integration repaired. Run npm run build before deploying.')
# Brand assets and browser/home-screen icon links. Idempotent.
public = root/'public'
public.mkdir(exist_ok=True)
for asset in (patch/'public').glob('ledger-icon*'):
    shutil.copyfile(asset, public/asset.name)
html = root/'index.html'
markup = html.read_text(encoding='utf-8')
links = '''    <link rel="icon" type="image/svg+xml" href="/ledger-icon.svg" />
    <link rel="icon" type="image/png" sizes="192x192" href="/ledger-icon-192.png" />
    <link rel="apple-touch-icon" sizes="180x180" href="/ledger-icon-180.png" />
'''
if '/ledger-icon.svg' not in markup:
    assert '</head>' in markup
    html.write_text(markup.replace('</head>', links+'  </head>',1),encoding='utf-8')
print('Ledger icons installed.')
# Bound the position list and focus chart overlays without modifying order logic.
terminal=root/'src/components/TerminalPage.tsx'
t=terminal.read_text(encoding='utf-8')
if 'chartPositionFocus' not in t:
    def once(old,new):
        global t
        if t.count(old)!=1: raise RuntimeError('Terminal source differs; missing/ambiguous anchor: '+old[:90])
        t=t.replace(old,new,1)
    once('const [dockCollapsed, setDockCollapsed] = useState(false);', '''const [dockCollapsed, setDockCollapsed] = useState(false);
  const [chartPositionFocus, setChartPositionFocus] = useState('latest');
  const [positionMarketFilter, setPositionMarketFilter] = useState('all');''')
    once('const openMarketPositions = openPositions.filter((p) => p.plan.market === market);', '''const allMarketPositions = openPositions.filter((p) => p.plan.market === market);
  const effectiveChartFocus = ['all','none','latest'].includes(chartPositionFocus) || allMarketPositions.some(p => p.id === chartPositionFocus) ? chartPositionFocus : 'latest';
  const openMarketPositions = effectiveChartFocus === 'all' ? allMarketPositions : effectiveChartFocus === 'none' ? [] : effectiveChartFocus === 'latest' ? allMarketPositions.slice(-1) : allMarketPositions.filter(p => p.id === effectiveChartFocus);
  const positionMarkets = Array.from(new Set(openPositions.map(p => p.plan.market)));
  const visiblePositions = openPositions.filter(p => positionMarketFilter === 'all' || p.plan.market === positionMarketFilter);''')
    once('<div className="terminal-chart-toolbar">','''<div className="ledger-chart-focus">
              <label>Position overlays <select className="cx-select" aria-label="Chart position overlays" value={effectiveChartFocus} onChange={e => setChartPositionFocus(e.target.value)}>
                <option value="latest">Latest position</option><option value="none">Hide positions</option><option value="all">All positions</option>
                {allMarketPositions.map((p,i) => <option key={p.id} value={p.id}>{p.plan.side.toUpperCase()} · {money(p.entry)} · #{i+1}</option>)}
              </select></label>
            </div>
            <div className="terminal-chart-toolbar">''')
    once('{!openPositions.length ? (','''<div className="ledger-position-controls">
                  <label>Market <select className="cx-select" aria-label="Filter open positions" value={positionMarketFilter} onChange={e => setPositionMarketFilter(e.target.value)}><option value="all">All markets</option>{positionMarkets.map(m => <option key={m} value={m}>{m}</option>)}</select></label>
                  <span>{visiblePositions.length} of {openPositions.length} open</span>
                </div>
                {!visiblePositions.length ? (''')
    once('{openPositions.map((p) => {','{visiblePositions.map((p) => {')
    # Support both recorded terminal versions, keeping existing exit controls intact.
    for old in ['<div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">\n                    {visiblePositions.map', '<div className="space-y-2">\n                    {visiblePositions.map']:
        if old in t:
            t=t.replace(old,old.replace('className="','className="ledger-position-scroll ',1),1);break
    else: raise RuntimeError('Position list wrapper not found')
    if "import './workspace-onboarding.css';" not in t: t="import './workspace-onboarding.css';\n"+t
    terminal.write_text(t,encoding='utf-8')
print('Position focus and compact dock installed.')
# Expose existing drawing controls outside the settings disclosure.
t=terminal.read_text(encoding='utf-8')
if 'ledger-drawing-toolbar' not in t:
    start=t.index('            {/* Drawing Tools Strip */}')
    end=t.index('            {showColorMenu && (',start)
    strip=t[start:end].replace('className="border-b border-[var(--border)] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 bg-[var(--bg)] text-[11px]"','className="ledger-drawing-toolbar" role="toolbar" aria-label="Chart drawing tools"',1)
    strip=strip.replace("['cursor', 'Cursor']", "['cursor', 'Cursor', Crosshair]").replace("['horizontal', 'H-Line']", "['horizontal', 'Horizontal line', Minus]").replace("['trend', 'Trend']", "['trend', 'Trend line', TrendingUp]").replace("['fib', 'Fib']", "['fib', 'Fibonacci', MoveVertical]").replace("['measure', 'Measure %']", "['measure', 'Measure', Ruler]").replace('([k, label])','([k, label, ToolIcon])').replace('onClick={() => setTool(k)}','onClick={() => setTool(k)} aria-label={label} title={label} aria-pressed={tool === k}').replace('{label}\n                  </button>','<ToolIcon size={16} aria-hidden="true" />\n                  </button>').replace('onClick={() => setSnapOhlc((s) => !s)}','onClick={() => setSnapOhlc((s) => !s)} aria-label="Snap to candle prices" title="Snap to candle prices" aria-pressed={snapOhlc}').replace('Snap OHLC\n','<Magnet size={16} aria-hidden="true" />\n').replace('title={hideDrawings ?', 'aria-label={hideDrawings ? "Show drawings" : "Hide drawings"} title={hideDrawings ?').replace('title="Undo drawing"','aria-label="Undo drawing" title="Undo drawing"').replace('title="Clear drawings"','aria-label="Clear drawings" title="Clear drawings"')
    t=t[:start]+t[end:]
    anchor='          <div id="terminal-chart-tools" hidden={!showTools}>'
    assert t.count(anchor)==1
    t=t.replace(anchor,strip+anchor,1)
    t="import { Crosshair, Minus, TrendingUp, MoveVertical, Ruler, Magnet } from 'lucide-react';\n"+t
    terminal.write_text(t,encoding='utf-8')
print('Chart drawing toolbar installed.')
# Global paper exit monitoring, independent of the selected workspace page.
shutil.copyfile(patch/'src/auto-exits.ts',root/'src/auto-exits.ts')
s=app.read_text(encoding='utf-8')
if 'pendingPaperExits' not in s:
    s="import { useLivePrices } from './live-prices';\nimport { pendingPaperExits, applyPaperExits } from './auto-exits';\n"+s
    anchor='  const savePlan = async (p: Plan) => {'
    assert s.count(anchor)==1
    s=s.replace(anchor,'''  // Keep the shared quote feed alive on every workspace page, including Eclipse.
  const exitFeed = useLivePrices();
  const exitPending = useRef(false);
  const exitRetryAt = useRef(0);
  useEffect(() => {
    if (!ready || landing || !w.profile || busy || exitPending.current || Date.now() < exitRetryAt.current) return;
    if (!local && (!session || profileLoading || loadedUser !== session.user.id || !cloud.current)) return;
    const ticks = pendingPaperExits(paper, exitFeed.quotes, Date.now());
    if (!ticks.length) return;
    exitPending.current = true;
    void commit(j => applyPaperExits(j, ticks)).then(next => {
      const closed = next.paper.positions.filter(p => ticks.some(t => t.positionId === p.id) && p.status === 'closed');
      if (closed.length) setNotice(closed.length === 1 ? `Paper position closed automatically · ${closed[0].exitReason === 'stop' ? 'Stop loss' : closed[0].exitReason === 'target' ? 'Take profit' : 'Closed'}` : `${closed.length} paper positions closed`);
    }).catch(e => {
      exitRetryAt.current = Date.now() + 3000;
      setNotice(`Automatic paper exit pending: ${e instanceof Error ? e.message : String(e)}`);
    }).finally(() => { exitPending.current = false; });
  }, [exitFeed, paper, ready, landing, w.profile, busy, local, session, profileLoading, loadedUser]);

'''+anchor,1)
    app.write_text(s,encoding='utf-8')
# Arrow-only chart annotations, keep exact prices and reason in accessible title.
import re
t=terminal.read_text(encoding='utf-8')
if 'ledger-fill-marker' not in t:
    start=t.index('{/* Actual Entry & Exit Markers on Candlesticks */}')
    end=t.index('{/* User Drawings */}',start)
    section=t[start:end]
    section=re.sub(r'\s*const labelY = [^;]+;', '', section, count=1)
    section,n=re.subn(r'<text\s+x=\{Math\.max\(36, Math\.min\(chartPlotW - 36, f\.x\)\)\}.*?</text>', '''<title>{`${isEntry ? (isLong ? 'Long entry' : 'Short entry') : f.reason === 'stop' ? 'Stop loss' : f.reason === 'target' ? 'Take profit' : 'Close / reduction'} · ${numFmt(f.price)} · ${f.size} · ${f.at}${typeof f.pnl === 'number' ? ` · Total position P&L ${money(f.pnl)}` : ''}`}</title>''',section,count=1,flags=re.S)
    assert n==1
    section=section.replace('<g key={f.key}>','<g key={f.key} className="ledger-fill-marker" tabIndex={0}>',1)
    t=t[:start]+section+t[end:]
    anchor="          pnl: pos.status === 'closed' ? pos.pnl : undefined,"
    assert t.count(anchor)==1
    t=t.replace(anchor,anchor+"\n          reason: ev.kind === 'close' && pos.closedAt === ev.at ? pos.exitReason : undefined,",1)
    terminal.write_text(t,encoding='utf-8')
replay=root/'src/components/ReplayChart.tsx'
s=replay.read_text(encoding='utf-8')
if 'ledger-replay-arrow-only' not in s:
    # Both recorded-fill chart variants already have native SVG tooltips.
    s,n=re.subn(r'<text\s+x=\{Math\.max\(left \+ (?:48|50), Math\.min\(right - (?:48|50), (?:fx|px)\)\)\}[^>]*>\s*\{roleWord\} \$\{fmtPrice\(fill\.price\)\}\s*</text>', '',s,flags=re.S)
    assert n==2, f'Expected both Replay marker labels, got {n}'
    s=s.replace('{fill.label} · {formatTimeShort(fill.time)} · ${fmtPrice(fill.price)}','{roleWord} · {formatTimeShort(fill.time)} · ${fmtPrice(fill.price)}')
    s=s.replace('const tagY = arrowUp\n            ? Math.min(priceBottom - 7, fy + 18)\n            : Math.max(top + 12, fy - 12);','').replace('const labelY = arrowUp\n          ? Math.min(bottom - 10, py + 22)\n          : Math.max(top + 14, py - 15);','')
    s='// ledger-replay-arrow-only: price and fill role remain in marker tooltip.\n'+s
    replay.write_text(s,encoding='utf-8')
# Eclipse: breathing first, explicit start/stop, no automatic recovery pause.
eclipse=root/'src/components/ProgressEclipsePages.tsx'
s=eclipse.read_text(encoding='utf-8')
if 'eclipse-breathing-first' not in s:
    start=s.index('        <div className="eclipse-orbit">')
    end=s.index('        <div className="eclipse-content">',start)
    s=s[:start]+'''        <section className="eclipse-orbit eclipse-breathing-first" aria-label="Breathing exercise">
          <div className="cx-k">Eclipse · Guided breathing</div>
          <h2>Find your rhythm.</h2>
          <WorkspaceButton aria-label="Toggle breathing guide" aria-pressed={phase !== 'rest'} className="eclipse-disc" data-phase={phase}
            onClick={() => setPhase(p => p === 'rest' ? 'in' : 'rest')} title="Toggle breathing guide" />
          <span className="eclipse-breathe-label" aria-live="polite">{phase === 'in' ? 'Breathe in · 4 seconds' : phase === 'out' ? 'Breathe out · 6 seconds' : 'Breathe in for 4 · Out for 6'}</span>
          <WorkspaceButton type="button" className="cx-pill cx-pill-btn" onClick={() => setPhase(p => p === 'rest' ? 'in' : 'rest')}>{phase === 'rest' ? 'Start breathing' : 'End session'}</WorkspaceButton>
        </section>
'''+s[end:]
    eclipse.write_text(s,encoding='utf-8')
css=root/'src/components/eclipse-guide.css'
s=css.read_text(encoding='utf-8')
if '.eclipse-breathing-first' not in s:
    s+='''\n/* Breathing is the first full-width Eclipse experience. */
.ledger-shell .calm-eclipse .eclipse-sanctuary { display:flex; flex-direction:column; align-items:center; }
.ledger-shell .calm-eclipse .eclipse-breathing-first { width:100%; text-align:center; gap:18px; padding:20px 12px 28px; border-bottom:1px solid var(--border,var(--cx-line)); }
.eclipse-breathing-first h2 { font-size:clamp(22px,4vw,34px); font-weight:500; margin:0 0 10px; }
.eclipse-breathing-first .eclipse-disc { margin:16px auto; }
@media(prefers-reduced-motion:reduce){.eclipse-breathing-first .eclipse-disc { transition:none; transform:none; }}
'''
    css.write_text(s,encoding='utf-8')
shutil.copyfile(patch/'tests/auto-exits.test.ts',root/'tests/auto-exits.test.ts')
shutil.copyfile(patch/'tests/onboarding.test.mjs',root/'tests/onboarding.test.mjs')
print('Automatic paper exits, chart arrows and breathing-first Eclipse installed.')
