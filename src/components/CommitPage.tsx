import React, { useMemo, useState } from 'react';
import {chatPlan} from '../chat-plan';
import {useLanternChatSession} from './LanternChatSession';
import { ArrowUpRight, RotateCcw, SlidersHorizontal } from 'lucide-react';
import type { Execution, Plan } from '../engine';
import type { Paper } from '../paper';
import { useLivePrices } from '../live-prices';
import { freshQuote } from '../valuation';
import { commitmentLadder } from '../commit-ladder';
import { previewGeometry, previewPrice } from '../commit-preview';
import {
  bounds,
  commitmentIssues,
  planState,
  plannedMetrics,
  type Mood,
  type Platform,
} from '../commit-model';

const fmt = (v: number | null | undefined) =>
  v == null || !Number.isFinite(v) || v <= 0
    ? '—'
    : v.toLocaleString('en-US', { minimumFractionDigits: v < 1000 ? 2 : 0, maximumFractionDigits: 2 });

const DEFAULT_FORM = {
  platform: 'simulation' as Platform,
  accountId: 'preview',
  market: 'SOL-PERP',
  side: 'long' as 'long' | 'short',
  entryMin: '',
  entryMax: '',
  stop: '',
  target: '',
  size: '1.00',
  leverage: '3',
  unitMultiplier: '1',
  riskLimit: '25',
  mood: '' as Mood | '',
  setup: '',
  expiresHours: '24',
  rationale: '',
};

function formatLockDuration(hoursStr: string): string {
  const h = Math.max(0, Math.round(Number(hoursStr) || 0));
  return `${String(h).padStart(2, '0')}:00:00`;
}

export function CommitPage({
  plans,
  executions,
  paper,
  busy,
  onSave,
  onCancel,
  onTrade,
}: {
  plans: Plan[];
  executions: Execution[];
  paper: Paper;
  busy: boolean;
  onSave: (p: Plan) => Promise<void>;
  onCancel: (id: string) => Promise<void>;
  onTrade: (id: string) => void;
}) {
  const {draft,setDraft}=useLanternChatSession();
  const [comment,setComment]=useState('');
  const [form, setForm] = useState(DEFAULT_FORM);
  React.useEffect(()=>{if(draft){setForm(old=>({...old,...draft}));setDraft(null);}},[draft,setDraft]);
  const [supersedes, setSupersedes] = useState<string | undefined>(undefined);
  const [editingInline, setEditingInline] = useState(true);
  const live = useLivePrices();
  const reference = form.platform === 'simulation' ? freshQuote(live.quotes[form.market.trim().toUpperCase()], live.now) : null;
  const [calcBalance, setCalcBalance] = useState(() => String(Number((paper.equity || 1000).toFixed(2))));
  const [balanceTouched, setBalanceTouched] = useState(false);
  const [calcRiskPct, setCalcRiskPct] = useState('1');
  const [filter, setFilter] = useState<'all' | 'committed' | 'draft' | 'history'>('all');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    if (!balanceTouched && Number.isFinite(paper.equity) && paper.equity > 0) {
      setCalcBalance(String(Number(paper.equity.toFixed(2))));
    }
  }, [paper.equity, balanceTouched]);

  const candidate: Plan = useMemo(() => {
    const eMin = Number(form.entryMin || form.entryMax);
    const eMax = Number(form.entryMax || form.entryMin);
    const entry =
      Number.isFinite(eMin) && Number.isFinite(eMax) ? (eMin + eMax) / 2 : Number(form.entryMin) || 0;
    const now = Date.now();
    const expH = Number(form.expiresHours);
    return {
      id: 'preview-blueprint',
      accountId: form.platform === 'simulation' ? 'preview' : form.accountId.trim(),
      platform: form.platform,
      market: form.market.trim().toUpperCase(),
      side: form.side,
      entry,
      entryMin: eMin,
      entryMax: eMax,
      stop: Number(form.stop),
      target: Number(form.target),
      size: Number(form.size),
      leverage: Number(form.leverage),
      unitMultiplier: form.platform === 'metatrader' ? Number(form.unitMultiplier) : 1,
      riskLimit: Number(form.riskLimit) > 0 ? Number(form.riskLimit) : undefined,
      mood: form.mood ? (form.mood as Mood) : undefined,
      setup: form.setup.trim() || undefined,
      rationale: form.rationale.trim(),
      committedAt: new Date(now).toISOString(),
      expiresAt: expH > 0 ? new Date(now + expH * 3600000).toISOString() : undefined,
      ...(supersedes ? { supersedes } : {}),
    };
  }, [form, supersedes]);

  const issues = useMemo(() => commitmentIssues(candidate), [candidate]);
  const metrics = useMemo(() => plannedMetrics(candidate), [candidate]);

  const riskCalc = useMemo(() => {
    const balance = Number(calcBalance);
    const riskPct = Number(calcRiskPct);
    const [lo, hi] = bounds(candidate);
    const worstEntry = candidate.side === 'long' ? hi : lo;
    const stopDist = candidate.side === 'long' ? worstEntry - candidate.stop : candidate.stop - worstEntry;
    const multiplier = candidate.platform === 'metatrader' ? Number(form.unitMultiplier) : 1;
    const validInputs =
      Number.isFinite(balance) &&
      balance > 0 &&
      Number.isFinite(riskPct) &&
      riskPct > 0 &&
      Number.isFinite(lo) &&
      Number.isFinite(hi) &&
      lo > 0 &&
      lo <= hi &&
      Number.isFinite(candidate.stop) && candidate.stop > 0 &&
      Number.isFinite(stopDist) &&
      stopDist > 0 &&
      Number.isFinite(multiplier) &&
      multiplier > 0;
    if (!validInputs) {
      return { valid: false as const, dollarRisk: null, size: null };
    }
    const dollarRisk = (balance * riskPct) / 100;
    const rawSize = dollarRisk / (stopDist * multiplier);
    const flooredSize = Math.floor(rawSize * 10000) / 10000;
    return {
      valid: flooredSize > 0,
      dollarRisk,
      size: flooredSize > 0 ? flooredSize : null,
    };
  }, [calcBalance, calcRiskPct, candidate, form.unitMultiplier]);

  const [dragScale, setDragScale] = useState<{low:number;high:number}|undefined>();
  const drag = React.useRef<{key:'entry'|'stop'|'target';low:number;high:number;lo:number;hi:number;entry:number}|null>(null);
  const anchor = React.useRef<{market:string;price:number}>({market:'',price:0});
  if (anchor.current.market !== candidate.market) anchor.current = {market:candidate.market,price:0};
  if (!anchor.current.price) anchor.current.price = reference?.price || (candidate.entry > 0 ? candidate.entry : 0);
  const ladder = useMemo(() => {
    const { valid } = commitmentLadder(candidate);
    const {targetY,entryY,stopY,low,high} = previewGeometry(candidate,anchor.current.price,dragScale);

    const rewardUnit = candidate.side === 'long' ? candidate.target - candidate.entry : candidate.entry - candidate.target;
    const riskUnit = candidate.side === 'long' ? candidate.entry - candidate.stop : candidate.stop - candidate.entry;
    const ratio = metrics.ratio;
    const ratioStr =
      ratio == null
        ? '—'
        : Math.abs(ratio - Math.round(ratio)) < 0.05
          ? `${Math.round(ratio)} : 1`
          : `${ratio.toFixed(1)} : 1`;
    return {
      valid, low, high,
      targetY,
      entryY,
      stopY,
      rewardMidY: Math.round((targetY + entryY) / 2) + 5,
      riskMidY: Math.round((entryY + stopY) / 2) + 8,
      rewardUnit,
      riskUnit,
      ratioStr,
    };
  }, [candidate, metrics.ratio, dragScale, reference?.price]);

  const submitPlan = async (asDraft: boolean) => {
    setError('');
    const p: Plan = {
      ...candidate,
      id: crypto.randomUUID(),
      committedAt: new Date().toISOString(),
      ...(asDraft ? { draft: true as const } : {}),
    };
    if (!asDraft && !p.rationale) {
      setError('Add a rationale in Blueprint controls before committing.');
      return;
    }
    const check = commitmentIssues(p);
    if (check.length) {
      setError(check.join(' · '));
      return;
    }
    setSaving(true);
    try {
      await onSave(p);
      setSupersedes(undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const loadIntoStudio = (p: Plan, isRevision: boolean) => {
    const [lo, hi] = bounds(p);
    setForm({
      platform: p.platform ?? (p.accountId === 'preview' ? 'simulation' : 'solana'),
      accountId: p.accountId,
      market: p.market,
      side: p.side,
      entryMin: String(lo),
      entryMax: String(hi),
      stop: String(p.stop),
      target: String(p.target),
      size: String(p.size),
      leverage: String(p.leverage),
      unitMultiplier: String(p.unitMultiplier ?? 1),
      riskLimit: p.riskLimit !== undefined ? String(p.riskLimit) : '25',
      mood: p.mood ?? '',
      setup: p.setup ?? '',
      expiresHours: '24',
      rationale: p.rationale,
    });
    setSupersedes(isRevision ? p.id : undefined);
    setError('');
  };

  const filteredPlans = useMemo(() => {
    return plans
      .slice()
      .reverse()
      .filter((p) => {
        const st = planState(p, plans, executions, paper.positions);
        if (filter === 'committed') return st === 'committed';
        if (filter === 'draft') return st === 'draft';
        if (filter === 'history') return ['completed', 'cancelled', 'expired', 'superseded', 'matched'].includes(st);
        return true;
      });
  }, [plans, executions, paper.positions, filter]);

  const hatchPaths = useMemo(() => {
    const paths: string[] = [];
    const yStart = ladder.riskMidY - 10;
    for (let x = 160; x <= 620; x += 28) {
      paths.push(`M${x} ${yStart}l24 24`);
    }
    return paths.join('');
  }, [ladder.riskMidY]);

  return (
    <div className="cx-page">
      <details className="cx-panel p-4"><summary className="cursor-pointer font-medium">Describe or update your plan</summary><div className="mt-3 flex flex-col gap-2"><textarea className="cx-input" rows={2} value={comment} onChange={e=>setComment(e.target.value)} placeholder="Long SOL at 140, stop loss 135, target 155, size 2"/><button type="button" className="cx-pill cx-pill-btn self-start" onClick={()=>{const patch=chatPlan(comment);if(!patch){setError('Enter explicit price levels or size, leverage or risk limit.');return;}setForm(old=>({...old,...patch}));setComment('');setError('');}}>Apply to chart</button><p className="text-xs text-[var(--cx-muted)]">Only explicit numeric instructions are applied. Review the plan before saving.</p></div></details>
      {/* Header Row · 5-Second Readability */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="cx-k">
            Commit · {candidate.market} <span className="capitalize">{candidate.side}</span> ·{' '}
            {form.platform === 'simulation' ? 'Paper simulation' : form.platform}
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">
            {metrics.risk != null && metrics.reward != null
              ? `Risk $${metrics.risk.toFixed(2)} to target $${metrics.reward.toFixed(2)}`
              : `${candidate.market} ${candidate.side === 'long' ? 'Long' : 'Short'}`}
          </h1>
          <p className="text-xs text-[var(--cx-subtle)] max-w-2xl">
            {metrics.risk != null
              ? `${Number(form.size || 0).toFixed(2)} units · Before fees and slippage`
              : 'Enter valid entry, stop loss, and target levels to calculate risk.'}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busy || saving || issues.length > 0 || !form.rationale.trim()}
            onClick={() => void submitPlan(false)}
            className="cx-btn !py-2 !px-4 text-xs"
          >
            {saving ? 'Committing…' : 'Review & commit plan'}
          </button>
        </div>
      </div>

      {/* Main 2-Column Aligned Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.55fr_340px] gap-5 items-stretch">
        {/* Price Ladder Card */}
        <section className="cx-g flex flex-col justify-between">
          <svg
            className="w-full h-auto"
            viewBox="0 0 700 380"
            role="img"
            onPointerMove={e=>{const d=drag.current;if(!d)return;const matrix=e.currentTarget.getScreenCTM();if(!matrix)return;const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());const price=previewPrice(point.y,d);if(price<=0)return;setForm(old=>d.key==='entry'?{...old,entryMin:String(Math.max(price+d.lo-d.entry,0.00000001)),entryMax:String(Math.max(price+d.hi-d.entry,0.00000001))}:{...old,[d.key]:String(price)});}}
            onPointerUp={()=>{drag.current=null;setDragScale(undefined);}}
            onPointerCancel={()=>{drag.current=null;setDragScale(undefined);}}
            onLostPointerCapture={()=>{drag.current=null;setDragScale(undefined);}}
            aria-label={ladder.valid ? `Target ${fmt(candidate.target)}, entry ${fmt(candidate.entry)}, stop ${fmt(candidate.stop)}` : "Illustrative price ladder. Enter valid entry, stop and target to calculate risk and reward."}
          >
            <defs>
              <linearGradient id="cm-f" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fff" stopOpacity=".22" />
                <stop offset="1" stopColor="#fff" stopOpacity="0" />
              </linearGradient>
              <filter id="cm-b" x="-5%" y="-30%" width="110%" height="160%">
                <feGaussianBlur stdDeviation="6" />
              </filter>
            </defs>
            <rect x="160" y={Math.min(ladder.targetY,ladder.entryY)} width="500" height={Math.abs(ladder.entryY-ladder.targetY)} fill="url(#cm-f)" />
            <g stroke="currentColor" strokeWidth="1" opacity=".18">
              <path d={hatchPaths} />
            </g>
            <line x1="160" y1={ladder.targetY} x2="660" y2={ladder.targetY} stroke="#fff" strokeWidth="5" opacity=".45" filter="url(#cm-b)" />
            <line x1="160" y1={ladder.targetY} x2="660" y2={ladder.targetY} stroke="currentColor" strokeWidth="2" />
            <line x1="160" y1={ladder.entryY} x2="660" y2={ladder.entryY} stroke="#d4d4d8" strokeWidth="1.5" />
            <line x1="160" y1={ladder.stopY} x2="660" y2={ladder.stopY} stroke="#a1a1aa" strokeWidth="1.5" strokeDasharray="6 5" />
            <circle cx="160" cy={ladder.entryY} r="7" fill="currentColor" />
            {(['target','entry','stop'] as const).map(key=><line key={key} x1="160" x2="660" y1={ladder[`${key}Y`]} y2={ladder[`${key}Y`]} stroke="transparent" strokeWidth="24" style={{cursor:'ns-resize',touchAction:'none'}} onPointerDown={e=>{if(candidate[key]<=0)return;const [lo,hi]=bounds(candidate);drag.current={key,low:ladder.low,high:ladder.high,lo,hi,entry:candidate.entry};setDragScale({low:ladder.low,high:ladder.high});e.currentTarget.setPointerCapture(e.pointerId);}}/>)}
            <g fontFamily="JetBrains Mono, monospace" fontSize="13" fill="currentColor">
              <text x="16" y={ladder.targetY + 5}>
                TARGET {fmt(candidate.target)}
              </text>
              <text x="16" y={ladder.entryY + 5}>
                ENTRY {fmt(candidate.entry)}
              </text>
              <text x="16" y={ladder.stopY + 5} fill="#a1a1aa">
                STOP {fmt(candidate.stop)}
              </text>
              <text x="188" y={ladder.rewardMidY} fill="#d4d4d8">
                Reward {ladder.valid ? `+${fmt(Math.max(0, ladder.rewardUnit))}` : '—'}
              </text>
              <text x="188" y={ladder.riskMidY} fill="#a1a1aa">
                Risk {ladder.valid ? `−${fmt(Math.max(0, ladder.riskUnit))}` : '—'}
              </text>
              <text x="515" y={ladder.rewardMidY} fontSize="36" fontWeight="700">
                {ladder.valid ? ladder.ratioStr : '—'}
              </text>
            </g>
            {!ladder.valid && <text x="410" y="369" textAnchor="middle" fill="currentColor" opacity=".65" fontSize="12">Preview · complete valid entry, stop and target</text>}
          </svg>
          <p className="text-xs text-[var(--cx-muted)]">Edit prices or drag an entered price line. Risk and reward update as you plan.</p>
        </section>

        {/* Right Plan & Lock Stack */}
        <div className="flex flex-col gap-5">
          <section className="cx-g flex-1 flex flex-col justify-between" aria-label="Plan Preview">
            <div>
              <div className="flex items-center justify-between">
                <div className="cx-k">{supersedes ? 'Revise plan · Preview' : 'Plan setup'}</div>
                <button
                  type="button"
                  onClick={() => setEditingInline((v) => !v)}
                  className="text-[11px] text-[var(--cx-muted)] hover:text-[var(--cx-text)] inline-flex items-center gap-1 bg-transparent border-0 p-0 cursor-pointer"
                >
                  <SlidersHorizontal size={11} />
                  {editingInline ? 'Done editing' : 'Edit prices & size'}
                </button>
              </div>
              {editingInline && form.platform === 'simulation' && <div className="mt-3 flex flex-wrap items-center gap-2 text-xs"><button type="button" disabled={!reference} className="cx-pill cx-pill-btn" onClick={() => { if(reference) setForm(old => ({ ...old, entryMin: String(reference.price), entryMax: String(reference.price) })); }}>Use live spot reference{reference ? ` · ${fmt(reference.price)}` : ' · unavailable'}</button><span className="text-[var(--cx-muted)]">Sets entry only. Choose your own stop and target.</span></div>}
              {!editingInline ? (
                <div className="mt-2">
                  <div className="cx-r cx-m">
                    <span style={{ color: 'var(--cx-muted)' }}>Entry / Stop / Target</span>
                    <span>
                      {fmt(candidate.entry)} / {fmt(candidate.stop)} / {fmt(candidate.target)}
                    </span>
                  </div>
                  <div className="cx-r cx-m">
                    <span style={{ color: 'var(--cx-muted)' }}>Size &amp; Leverage</span>
                    <span>
                      {Number(form.size || 0).toFixed(2)} units @ {form.leverage}×
                    </span>
                  </div>
                  <div className="cx-r cx-m">
                    <span style={{ color: 'var(--cx-muted)' }}>Est. risk at stop</span>
                    <span>{metrics.risk != null ? `$${metrics.risk.toFixed(2)}` : '—'}</span>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 mt-2 text-xs">
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[var(--cx-muted)]">Market</span>
                    <input
                      className="cx-input cx-m !py-1.5"
                      value={form.market}
                      onChange={(e) => setForm({ ...form, market: e.target.value })}
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[var(--cx-muted)]">Direction</span>
                    <select
                      className="cx-select !py-1.5"
                      value={form.side}
                      onChange={(e) => setForm({ ...form, side: e.target.value as 'long' | 'short' })}
                    >
                      <option value="long">Long (profit if price rises)</option>
                      <option value="short">Short (profit if price falls)</option>
                    </select>
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[var(--cx-muted)]">Entry price</span>
                    <input
                      type="number"
                      step="any"
                      className="cx-input cx-m !py-1.5"
                      value={form.entryMin}
                      onChange={(e) => setForm({ ...form, entryMin: e.target.value, entryMax: e.target.value })}
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[var(--cx-muted)]">Target (take profit)</span>
                    <input
                      type="number"
                      step="any"
                      className="cx-input cx-m !py-1.5"
                      value={form.target}
                      onChange={(e) => setForm({ ...form, target: e.target.value })}
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[var(--cx-muted)]">Stop loss (exit if wrong)</span>
                    <input
                      type="number"
                      step="any"
                      className="cx-input cx-m !py-1.5"
                      value={form.stop}
                      onChange={(e) => setForm({ ...form, stop: e.target.value })}
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[var(--cx-muted)]" title="Leverage multiplies both gains and losses on margin.">
                      Size / Lev (×)
                    </span>
                    <div className="flex gap-1">
                      <input
                        type="number"
                        step="any"
                        aria-label="Position size"
                        className="cx-input cx-m !py-1.5"
                        value={form.size}
                        onChange={(e) => setForm({ ...form, size: e.target.value })}
                      />
                      <input
                        type="number"
                        step="1"
                        min="1"
                        aria-label="Leverage"
                        className="cx-input cx-m !py-1.5 w-14"
                        value={form.leverage}
                        onChange={(e) => setForm({ ...form, leverage: e.target.value })}
                      />
                    </div>
                  </label>
                </div>
              )}
              <div className="mt-3 space-y-1">
                <span className="text-[10px] text-[var(--cx-muted)] block">
                  Why this trade? (Required before committing)
                </span>
                <input
                  type="text"
                  maxLength={240}
                  placeholder="e.g., Reclaim of support; exit if the setup fails"
                  className="cx-input !py-1.5 text-xs"
                  value={form.rationale}
                  onChange={(e) => setForm({ ...form, rationale: e.target.value })}
                />
              </div>
              <p className="mt-2 text-[10px] text-[var(--cx-muted)]">
                Leverage ({form.leverage}×) reduces margin required and magnifies gains or losses.
              </p>
            </div>

            {/* Risk-per-Trade Position Size Calculator */}
            <div className="mt-4 pt-3.5 border-t border-[var(--cx-line)] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="cx-k">Risk calculator</div>
                <div className="flex items-center gap-1">
                  {(['0.5', '1', '2'] as const).map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setCalcRiskPct(pct)}
                      aria-pressed={calcRiskPct === pct}
                      className={`cx-pill cx-pill-btn !py-0.5 !px-2 text-[10px] cx-m ${
                        calcRiskPct === pct ? 'on' : ''
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="space-y-0.5">
                  <span className="text-[10px] text-[var(--cx-muted)]">Balance ($)</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    aria-label="Account balance"
                    className="cx-input cx-m !py-1.5 text-xs"
                    value={calcBalance}
                    onChange={(e) => {
                      setBalanceTouched(true);
                      setCalcBalance(e.target.value);
                    }}
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-[var(--cx-muted)]">Risk (%)</span>
                  <input
                    type="number"
                    min="0.01"
                    max="100"
                    step="any"
                    aria-label="Risk percentage"
                    className="cx-input cx-m !py-1.5 text-xs"
                    value={calcRiskPct}
                    onChange={(e) => setCalcRiskPct(e.target.value)}
                  />
                </label>
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5 text-xs">
                <div className="cx-m text-[11px] text-[var(--cx-muted)] truncate">
                  {riskCalc.valid && riskCalc.size != null && riskCalc.dollarRisk != null ? (
                    <>
                      <span>${riskCalc.dollarRisk.toFixed(2)}</span>
                      <span> → </span>
                      <b className="text-[var(--cx-text)]">
                        {riskCalc.size} {form.platform === 'metatrader' ? 'lots' : 'units'}
                      </b>
                    </>
                  ) : (
                    <span>Enter valid balance, risk &amp; stop</span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={!riskCalc.valid || riskCalc.size == null || riskCalc.dollarRisk == null}
                  onClick={() => {
                    if (riskCalc.size == null || riskCalc.dollarRisk == null) return;
                    setForm((old) => ({
                      ...old,
                      size: String(riskCalc.size),
                      riskLimit: (Math.ceil(riskCalc.dollarRisk! * 100) / 100).toFixed(2),
                    }));
                    setError('');
                  }}
                  className="cx-pill cx-pill-btn on !py-1 !px-3 text-[11px] shrink-0 disabled:opacity-40"
                >
                  Apply size
                </button>
              </div>
            </div>
          </section>

          <section className="cx-g text-center flex flex-col justify-center">
            <div className="cx-k">Plan expiry</div>
            <div className="cx-m text-4xl font-medium my-2.5">{formatLockDuration(form.expiresHours)}</div>
            <div className="text-xs text-[var(--cx-muted)] mb-4">
              Your unused commitment expires after this period. Guard rules are managed separately.
            </div>
            <div>
              <button
                type="button"
                disabled={busy || saving || issues.length > 0}
                onClick={() => void submitPlan(false)}
                className="cx-btn w-full"
              >
                {saving ? 'Committing…' : 'Commit plan'}
              </button>
            </div>
            {error && <p className="mt-2 text-[11px] text-[var(--fin-down)]">{error}</p>}
            {!error && issues.length > 0 && <p className="mt-2 text-[11px] text-[var(--fin-warn)]">{issues[0]}</p>}
          </section>
        </div>
      </div>

      {/* Expandable More: Advanced Blueprint Controls & Mood Check-in */}
      <details className="cx-details">
        <summary>
          <span>More · Venue, entry range, expiry &amp; optional mindset check-in</span>
          <span className="cx-k">
            {form.platform === 'simulation' ? 'Paper simulation' : form.platform} · {candidate.market}
          </span>
        </summary>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-[11px] text-[var(--cx-muted)]">Venue</span>
            <select
              className="cx-select"
              value={form.platform}
              onChange={(e) => setForm({ ...form, platform: e.target.value as Platform })}
            >
              <option value="simulation">Paper simulation</option>
              <option value="solana">Solana</option>
              <option value="metatrader">MetaTrader</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[var(--cx-muted)]">Entry Min</span>
            <input
              type="number"
              step="any"
              className="cx-input cx-m"
              value={form.entryMin}
              onChange={(e) => setForm({ ...form, entryMin: e.target.value })}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[var(--cx-muted)]">Entry Max</span>
            <input
              type="number"
              step="any"
              className="cx-input cx-m"
              value={form.entryMax}
              onChange={(e) => setForm({ ...form, entryMax: e.target.value })}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[var(--cx-muted)]">Valid For (hrs)</span>
            <input
              type="number"
              min="0"
              step="1"
              className="cx-input cx-m"
              value={form.expiresHours}
              onChange={(e) => setForm({ ...form, expiresHours: e.target.value })}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[var(--cx-muted)]">Account reference</span>
            <input
              type="text"
              className="cx-input cx-m"
              disabled={form.platform === 'simulation'}
              value={form.platform === 'simulation' ? 'preview' : form.accountId}
              onChange={(e) => setForm({ ...form, accountId: e.target.value })}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[var(--cx-muted)]">Risk Limit ($)</span>
            <input
              type="number"
              min="0"
              step="any"
              className="cx-input cx-m"
              value={form.riskLimit}
              onChange={(e) => setForm({ ...form, riskLimit: e.target.value })}
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[var(--cx-muted)]">Mood (optional)</span>
            <select
              className="cx-select"
              value={form.mood}
              onChange={(e) => setForm({ ...form, mood: e.target.value as Mood | '' })}
            >
              <option value="">Skip check-in</option>
              <option value="focused">Focused</option>
              <option value="calm">Calm</option>
              <option value="anxious">Anxious</option>
              <option value="frustrated">Frustrated</option>
              <option value="excited">Excited</option>
              <option value="tired">Tired</option>
            </select>
          </label>
          <div className="flex items-end gap-2">
            <button
              type="button"
              disabled={busy || saving}
              onClick={() => void submitPlan(true)}
              className="cx-pill cx-pill-btn w-full py-2"
            >
              Save draft
            </button>
            {supersedes && (
              <button
                type="button"
                onClick={() => setSupersedes(undefined)}
                className="cx-pill cx-pill-btn py-2"
                title="Cancel revision"
              >
                <RotateCcw size={13} />
              </button>
            )}
          </div>
        </div>
      </details>

      {/* Saved Commitments Table */}
      <section className="cx-g">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="cx-k">Saved commitments ({filteredPlans.length})</div>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'committed', 'draft', 'history'] as const).map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
                className={`cx-pill cx-pill-btn capitalize ${filter === f ? 'on' : ''}`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        {filteredPlans.length ? (
          <div>
            {filteredPlans.map((p) => {
              const st = planState(p, plans, executions, paper.positions);
              return (
                <div key={p.id} className="cx-r flex-wrap">
                  <div className="min-w-0">
                    <span className="font-semibold">{p.market}</span>{' '}
                    <span className="capitalize text-[var(--cx-muted)]">{p.side}</span>
                    <span className="cx-m text-xs text-[var(--cx-muted)] ml-3">
                      Entry {fmt(p.entry)} · Stop {fmt(p.stop)} · Target {fmt(p.target)} · {p.size} @ {p.leverage}×
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="cx-pill capitalize !py-1 !px-2.5 text-[11px]">{st}</span>
                    {st === 'committed' && (p.platform ?? 'simulation') === 'simulation' && (
                      <button
                        type="button"
                        onClick={() => onTrade(p.id)}
                        className="cx-pill cx-pill-btn on !py-1 !px-3 text-[11px] inline-flex items-center gap-1"
                      >
                        Trade <ArrowUpRight size={12} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => loadIntoStudio(p, st === 'committed')}
                      className="cx-pill cx-pill-btn !py-1 !px-2.5 text-[11px]"
                    >
                      {st === 'committed' ? 'Revise' : 'Clone'}
                    </button>
                    {(st === 'committed' || st === 'draft') && (
                      <button
                        type="button"
                        onClick={() => void onCancel(p.id)}
                        className="cx-pill cx-pill-btn !py-1 !px-2.5 text-[11px]"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-[var(--cx-muted)] py-3">
            {plans.length === 0 ? 'No plans committed yet.' : 'No commitments match this filter.'}
          </p>
        )}
      </section>
    </div>
  );
}
