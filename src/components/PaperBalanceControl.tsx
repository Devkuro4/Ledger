import React, { useEffect, useState } from 'react';
import type { Paper } from '../paper';
import type { TradeAction } from '../account-transactions';

export function PaperBalanceControl({
  book,
  onAction,
}: {
  book: Paper;
  onAction: (action: TradeAction) => Promise<void>;
}) {
  const formattedEquity = String(Math.max(0, Math.round(book.equity * 100) / 100));
  const [amount, setAmount] = useState(formattedEquity);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  useEffect(() => {
    setAmount(String(Math.max(0, Math.round(book.equity * 100) / 100)));
  }, [book.equity]);

  const open = book.positions.some((p) => p.status === 'open');
  const parsed = Number(amount);
  const valid = Boolean(amount.trim()) && Number.isFinite(parsed) && parsed >= 0;

  async function save() {
    if (busy || open || !valid) return;
    setBusy(true);
    setStatus('');
    try {
      await onAction({
        type: 'fund',
        id: crypto.randomUUID(),
        amount: parsed,
        at: new Date().toISOString(),
      });
      setStatus('Balance updated. Trading history retained.');
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Unable to update balance.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="text-xs border-b border-[var(--border)] pb-3">
      <summary className="cursor-pointer flex items-center justify-between gap-2 text-[var(--fg-secondary)] hover:text-[var(--fg)] py-1">
        <span>Manage virtual balance</span>
        <span className="font-mono text-[var(--fg)] font-semibold">
          {book.equity.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}
        </span>
      </summary>
      <div className="pt-2.5 space-y-2.5">
        <p className="text-[11px] text-[var(--muted)] leading-relaxed">
          Simulated USD collateral only. Adjusting balance does not count as profit or clear your history.
          {open ? ' Close open positions before resetting balance.' : ''}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {[1000, 5000, 10000, 50000].map((n) => (
            <button
              type="button"
              className="cx-pill cx-pill-btn !py-1 !px-2.5 text-[11px] font-mono"
              disabled={open || busy}
              key={n}
              onClick={() => {
                setAmount(String(n));
                setStatus('');
              }}
            >
              ${n.toLocaleString()}
            </button>
          ))}
        </div>
        <div className="flex items-end gap-2">
          <label className="flex-1 space-y-1">
            <span className="text-[11px] text-[var(--muted)]">Virtual balance (USD)</span>
            <input
              type="number"
              min="0"
              max="100000000"
              step="0.01"
              className="cx-input font-mono"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setStatus('');
              }}
              disabled={open || busy}
            />
          </label>
          <button
            type="button"
            className="cx-btn !py-2 !px-3.5 text-xs shrink-0"
            disabled={open || busy || !valid}
            onClick={() => void save()}
          >
            {busy ? 'Saving…' : 'Set balance'}
          </button>
        </div>
        {status && (
          <p role="status" className="text-[11px] text-[var(--muted)]">
            {status}
          </p>
        )}
      </div>
    </details>
  );
}
