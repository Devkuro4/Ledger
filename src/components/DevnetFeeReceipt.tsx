import { useState } from 'react';
import { apiBase, apiPost } from '../api';
import { validSignature } from '../solana';

type Receipt = {
  status: 'not-found' | 'metadata-unavailable' | 'succeeded' | 'failed';
  slot: number | null;
  networkFeeLamports: number | null;
};

const statusLabels: Record<Receipt['status'], string> = {
  'not-found': 'No finalized Devnet transaction found',
  'metadata-unavailable': 'Finalized transaction · fee metadata unavailable',
  succeeded: 'Finalized transaction · succeeded',
  failed: 'Finalized transaction · failed',
};

export function DevnetFeeReceipt() {
  const [signature, setSignature] = useState('');
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const valid = validSignature(signature);

  async function check() {
    if (busy || !valid) return;
    setBusy(true);
    setReceipt(null);
    setError('');
    try {
      setReceipt(await apiPost('/api/devnet/receipt', { signature }, true));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="cx-g mt-4 space-y-3 text-xs" aria-label="Devnet fee receipt">
      <h3 className="text-sm font-semibold">Devnet fee receipt</h3>
      <p className="text-[var(--cx-muted)]">
        Look up the Solana network fee for a finalized transaction. Trading fees and fills require a separate venue record.
      </p>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); void check(); }}>
        <label className="min-w-0 flex-1 basis-56">
          Transaction signature
          <input
            className="cx-input cx-m mt-1"
            disabled={busy || !apiBase}
            maxLength={88}
            value={signature}
            onChange={(event) => { setSignature(event.target.value.trim()); setReceipt(null); setError(''); }}
          />
        </label>
        <button type="submit" disabled={busy || !valid || !apiBase} className="cx-btn !py-2 !px-3">
          {busy ? 'Checking…' : 'Check fee'}
        </button>
      </form>
      {!apiBase && <p className="text-[var(--cx-muted)]">Connect the Devnet API to check a receipt.</p>}
      {error && <p role="status">{error}</p>}
      {receipt && (
        <div role="status" className="space-y-1">
          <p>{statusLabels[receipt.status]}{receipt.slot === null ? '' : ` · slot ${receipt.slot}`}</p>
          {receipt.networkFeeLamports !== null && (
            <p>Network fee <strong>{(receipt.networkFeeLamports / 1e9).toFixed(9)} SOL</strong> ({receipt.networkFeeLamports} lamports)</p>
          )}
          {receipt.slot !== null && (
            <a className="underline" href={`https://explorer.solana.com/tx/${signature}?cluster=devnet`} target="_blank" rel="noreferrer">
              Inspect in Solana Explorer
            </a>
          )}
        </div>
      )}
    </section>
  );
}
