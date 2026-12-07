import React, { useEffect, useState } from 'react';
import { directPlan, directAssessment, suggestedDirectQuantity, type Paper } from '../paper';
import type { Rules, Side } from '../engine';
import type { TradeAction } from '../account-transactions';
import type { Quote } from '../valuation';

const money = (n: number) =>
  Number.isFinite(n)
    ? n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
    : '—';

export function DirectPaperTicket({
  book,
  rules,
  guardVersion,
  market,
  quote,
  lastObservedPrice,
  recovery,
  busy,
  onAction,
}: {
  book: Paper;
  rules: Rules;
  guardVersion: number;
  market: string;
  quote: Quote | null;
  lastObservedPrice?: number;
  recovery: boolean;
  busy: boolean;
  onAction: (action: TradeAction) => Promise<void>;
}) {
  const [side, setSide] = useState<Side>('long');
  const [size, setSize] = useState<string | null>(null);
  const [leverage, setLeverage] = useState('1');
  const [stop, setStop] = useState('');
  const [target, setTarget] = useState('');
  const [manual, setManual] = useState<string | null>(null);
  const [ack, setAck] = useState('');

  useEffect(() => {
    setStop('');
    setTarget('');
    setAck('');
  }, [market, side]);

  useEffect(() => {
    setManual(null);
    setSize(null);
  }, [market]);

  const observedFallback =
    lastObservedPrice !== undefined && Number.isFinite(lastObservedPrice) && lastObservedPrice > 0
      ? lastObservedPrice
      : NaN;
  const referencePrice = quote?.price ?? observedFallback;
  const price =
    manual !== null
      ? manual.trim()
        ? Number(manual)
        : NaN
      : referencePrice;

  const reserved = book.positions
    .filter((p) => p.status === 'open')
    .reduce((sum, p) => sum + (p.entry * p.remaining) / p.plan.leverage, 0);
  const available = Math.max(0, book.equity - reserved);
  const suggested = Number.isFinite(price) && price > 0 ? suggestedDirectQuantity(book, price) : 0;
  const quantity = size ?? (suggested > 0 ? String(suggested) : '');

  const draft = {
    id: 'preview',
    market,
    side,
    price,
    size: Number(quantity),
    leverage: Number(leverage),
    stop: Number(stop),
    target: Number(target),
    at: new Date().toISOString(),
  };

  let plan: ReturnType<typeof directPlan> | undefined;
  let problem = '';
  try {
    plan = directPlan(draft);
  } catch (e) {
    problem = e instanceof Error ? e.message : 'Invalid order';
  }

  const check = plan ? directAssessment(book, rules, plan, draft.at) : null;
  const warnings = check ? [...check.violations, ...check.unknown] : [];
  const warningKey = JSON.stringify([market, side, quantity, leverage, stop, target, manual, guardVersion, warnings]);
  const acknowledged = ack === warningKey;
  const margin = Number.isFinite(price) && Number.isFinite(Number(quantity)) && Number(leverage) > 0
    ? (price * Number(quantity)) / Number(leverage)
    : NaN;
  const insufficient = Number.isFinite(margin) && margin > available + 1e-8;

  const reason = busy
    ? 'Submitting simulated order…'
    : recovery
      ? 'New entries are paused in Eclipse.'
      : !Number.isFinite(price) || price <= 0
        ? 'Enter a simulation price or wait for market quote.'
        : available <= 0
          ? 'No available virtual collateral. Close a position or adjust virtual balance.'
          : !plan
            ? 'Enter a valid quantity and leverage (1–100×).'
            : insufficient
              ? 'Insufficient virtual collateral for this size.'
              : rules.mode === 'coach' && warnings.length > 0 && !acknowledged
                ? 'Guard notice: click below to acknowledge & execute.'
                : 'Ready to execute immediately — no prior plan required.';

  function applyExampleLevels() {
    if (!Number.isFinite(price) || price <= 0) return;
    setStop(String(Number((price * (side === 'long' ? 0.99 : 1.01)).toPrecision(7))));
    setTarget(String(Number((price * (side === 'long' ? 1.02 : 0.98)).toPrecision(7))));
  }

  function applyCollateralPct(pct: number) {
    if (!Number.isFinite(price) || price <= 0 || available <= 0) return;
    const lev = Math.max(1, Number(leverage) || 1);
    const rawQty = ((available * (pct / 100)) * lev) / price;
    const floored = Math.floor(rawQty * 1e6) / 1e6;
    if (floored > 0) setSize(String(floored));
  }

  async function submitDirectOrder() {
    if (!plan || busy || recovery || insufficient) return;
    const submitAt = new Date().toISOString();
    const orderId = crypto.randomUUID();
    const freshPlan = directPlan({ ...draft, id: orderId, at: submitAt });
    const latestCheck = directAssessment(book, rules, freshPlan, submitAt);
    const latestWarnings = [...latestCheck.violations, ...latestCheck.unknown];
    await onAction({
      type: 'direct',
      id: orderId,
      market,
      side,
      price,
      size: Number(quantity),
      leverage: Number(leverage),
      stop: Number(stop),
      target: Number(target),
      at: submitAt,
      ack: acknowledged || (rules.mode === 'coach' && latestWarnings.length > 0),
      guardVersion,
      reviewedWarnings: latestWarnings,
    });
    setSize(null);
    setAck('');
  }

  const displayedPrice = manual ?? (Number.isFinite(referencePrice) ? String(referencePrice) : '');

  return (
    <section className="space-y-3.5 text-xs" aria-label="Direct paper order">
      <div className="grid grid-cols-2 gap-1.5">
        {(['long', 'short'] as const).map((s) => {
          const active = side === s;
          const colorClass =
            s === 'long'
              ? active
                ? 'border-[var(--fin-up)] text-[var(--fin-up)] bg-[var(--bg)] font-semibold'
                : 'border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)]'
              : active
                ? 'border-[var(--fin-down)] text-[var(--fin-down)] bg-[var(--bg)] font-semibold'
                : 'border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)]';
          return (
            <button
              key={s}
              type="button"
              aria-pressed={active}
              onClick={() => setSide(s)}
              className={`py-2 rounded-md border text-xs cursor-pointer transition-colors ${colorClass}`}
            >
              {s === 'long' ? 'Long / Buy' : 'Short / Sell'}
            </button>
          );
        })}
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-[var(--muted)]">Execution Price (USD)</span>
          {manual !== null && Number.isFinite(referencePrice) && (
            <button
              type="button"
              onClick={() => setManual(null)}
              className="text-[11px] font-mono underline text-[var(--fg)] cursor-pointer"
            >
              Reset to spot
            </button>
          )}
        </div>
        <input
          aria-label="Simulated market fill"
          className="cx-input font-mono"
          type="number"
          min="0"
          step="any"
          value={displayedPrice}
          onChange={(e) => setManual(e.target.value)}
          placeholder="Enter price"
        />
        <p className="text-[11px] text-[var(--muted)]">
          {manual !== null
            ? 'Custom simulated price.'
            : quote
              ? 'Live Coinbase spot mark.'
              : Number.isFinite(observedFallback)
                ? 'Using latest observed candle close.'
                : 'Waiting for spot quote.'}
        </p>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-[var(--muted)]">Size &amp; Leverage</span>
          <span className="text-[11px] font-mono text-[var(--muted)]">
            Avail {money(available)}
          </span>
        </div>
        <div className="grid grid-cols-[1fr_84px] gap-2">
          <input
            aria-label="Quantity"
            className="cx-input font-mono"
            type="number"
            min="0"
            step="any"
            value={quantity}
            onChange={(e) => setSize(e.target.value)}
            placeholder="Qty"
          />
          <input
            aria-label="Leverage"
            className="cx-input font-mono"
            type="number"
            min="1"
            max="100"
            step="1"
            value={leverage}
            onChange={(e) => setLeverage(e.target.value)}
            placeholder="1×"
          />
        </div>
        <div className="grid grid-cols-4 gap-1">
          {[10, 25, 50, 100].map((pct) => (
            <button
              key={pct}
              type="button"
              disabled={available <= 0 || !Number.isFinite(price) || price <= 0}
              onClick={() => applyCollateralPct(pct)}
              className="py-1 rounded border border-[var(--border)] text-[11px] font-mono text-[var(--muted)] hover:text-[var(--fg)] hover:border-[var(--border-strong)] disabled:opacity-40 cursor-pointer"
            >
              {pct}%
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-[var(--muted)]">Stop Loss / Take Profit (optional)</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!Number.isFinite(price) || price <= 0}
              onClick={applyExampleLevels}
              className="text-[11px] underline text-[var(--fg)] disabled:opacity-40 cursor-pointer"
            >
              1% / 2%
            </button>
            {(stop || target) && (
              <button
                type="button"
                onClick={() => {
                  setStop('');
                  setTarget('');
                }}
                className="text-[11px] text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input
            aria-label="Stop loss (optional)"
            className="cx-input font-mono"
            type="number"
            min="0"
            step="any"
            value={stop}
            onChange={(e) => setStop(e.target.value)}
            placeholder="Stop loss"
          />
          <input
            aria-label="Take profit (optional)"
            className="cx-input font-mono"
            type="number"
            min="0"
            step="any"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder="Take profit"
          />
        </div>
      </div>

      {plan && (
        <dl className="terminal-ticket-estimates border-t border-[var(--border)] pt-2.5">
          <div>
            <dt>Notional</dt>
            <dd>{money(price * plan.size)}</dd>
          </div>
          <div>
            <dt>Margin used</dt>
            <dd>{money(margin)}</dd>
          </div>
          <div>
            <dt>Risk at stop</dt>
            <dd>{plan.stop > 0 ? money(Math.abs(price - plan.stop) * plan.size) : 'No stop set'}</dd>
          </div>
        </dl>
      )}

      {warnings.length > 0 && (
        <p className="text-[11px] text-[var(--fin-warn)]">
          Guard · {warnings.join(' · ')}
        </p>
      )}

      {rules.mode === 'coach' && warnings.length > 0 && (
        <label className="flex gap-2 items-center cursor-pointer text-[11px] text-[var(--fg-secondary)]">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(e) => setAck(e.target.checked ? warningKey : '')}
          />
          <span>Acknowledge current warnings</span>
        </label>
      )}

      <p role="status" className="text-[11px] text-[var(--muted)]">
        {!plan && price > 0 && Number(quantity) > 0 && problem ? problem : reason}
      </p>

      <button
        type="button"
        disabled={busy || recovery || !plan || insufficient}
        onClick={() => void submitDirectOrder()}
        className={`terminal-ticket-primary w-full py-2.5 font-semibold text-xs cursor-pointer disabled:opacity-40 ${
          side === 'long'
            ? 'bg-[var(--fin-up)] text-white'
            : 'bg-[var(--fin-down)] text-white'
        }`}
      >
        {busy
          ? 'Opening position…'
          : rules.mode === 'coach' && warnings.length > 0 && !acknowledged
            ? `Acknowledge & open paper ${side}`
            : `Open paper ${side}`}
      </button>
    </section>
  );
}
