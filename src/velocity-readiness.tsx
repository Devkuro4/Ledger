import React, { useState } from 'react';
import { apiPost } from './api';

export type Market = {
  index: number;
  name: string;
  status: string;
  oracle?: {
    price: string | null;
    confidence: string | null;
    slot: string | null;
    slotLag: string | null;
    usableForDisplay: boolean;
  } | null;
  initialMarginRatioRaw?: string | null;
  maintenanceMarginRatioRaw?: string | null;
  marginPrecision?: string | null;
};

type Snapshot = {
  independent?: {
    publicSlot?: number;
    heliusSlot: number;
    slotDifference?: number;
    error?: string;
  };
  observedAt: string;
  markets: Market[];
  wallet?: {
    address: string;
    error?: string;
    accountAddress?: string;
    accountStatus?: string;
    walletTokenBalance?: {
      raw: string;
      decimals: number | null;
      accounts: number;
    } | null;
  };
};

function amount(raw: string, decimals: number | null) {
  if (decimals === null) return raw === '0' ? '0 (no token accounts)' : 'Unavailable';
  const d = raw.padStart(decimals + 1, '0');
  return decimals ? `${d.slice(0, -decimals)}.${d.slice(-decimals)}` : d;
}

function ratio(raw?: string | null, precision?: string | null) {
  if (!raw || !precision || Number(precision) <= 0) return 'Unavailable';
  const n = (Number(raw) / Number(precision)) * 100;
  return Number.isFinite(n) ? `${n.toFixed(2)}%` : 'Unavailable';
}

export function VelocityReadiness({ address = '' }: { address?: string }) {
  const [data, setData] = useState<Snapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  return (
    <section className="border border-[var(--border)] bg-[var(--bg)] p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-[var(--fg)]">Velocity Devnet · Native Market Readiness</h3>
          <p className="text-[11px] text-[var(--muted)] mt-0.5">
            Primary oracle snapshots, not executable quotes. Spot candles above are reference data only. No signing or deposits.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError('');
            setData(null);
            try {
              setData(await apiPost('/api/velocity/probe', address ? { address } : {}));
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
            } finally {
              setBusy(false);
            }
          }}
          className="px-3 py-1.5 border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:border-[var(--fg)] disabled:opacity-40 cursor-pointer shrink-0"
        >
          {busy ? 'Reading protocol…' : `Read Devnet market data${address ? ' & wallet' : ''}`}
        </button>
      </div>

      {error && (
        <p role="status" className="font-mono text-[11px] text-[var(--fin-down)]">
          {error}
        </p>
      )}

      {data && (
        <div className="space-y-3 border-t border-[var(--border)] pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[var(--muted)]">
            <span>
              Independent Devnet RPC:{' '}
              {data.independent?.error ??
                (data.independent?.publicSlot !== undefined
                  ? `public slot ${data.independent.publicSlot} · Helius slot ${data.independent.heliusSlot} · diff ${data.independent.slotDifference}`
                  : 'Not checked')}
            </span>
            <span>Snapshot: {data.observedAt} · refresh manually</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {data.markets.map((m) => (
              <div key={m.index} className="border border-[var(--border)] bg-[var(--bg-elevated)] p-3 space-y-1.5 font-mono">
                <div className="flex items-center justify-between font-sans">
                  <strong className="text-xs">{m.name}</strong>
                  <span className="text-[11px] font-mono uppercase text-[var(--muted)]">{m.status}</span>
                </div>
                <div className="text-sm font-semibold">
                  {m.oracle?.usableForDisplay ? `$${m.oracle.price}` : 'Oracle unavailable / stale'}
                </div>
                <div className="text-[11px] text-[var(--muted)]">
                  Slot {m.oracle?.slot ?? 'Unknown'} · lag {m.oracle?.slotLag ?? 'Unknown'} · conf{' '}
                  {m.oracle?.confidence ?? 'Unknown'}
                </div>
                <div className="text-[11px] text-[var(--fg-secondary)]">
                  Init {ratio(m.initialMarginRatioRaw, m.marginPrecision)} · Maint{' '}
                  {ratio(m.maintenanceMarginRatioRaw, m.marginPrecision)}
                </div>
              </div>
            ))}
          </div>

          {address && data.wallet?.address === address && (
            <div className="border border-[var(--border)] bg-[var(--bg-elevated)] p-3 space-y-1 font-mono text-[11px]">
              <div className="font-sans font-semibold text-xs">Wallet readiness · Subaccount 0</div>
              <div>{data.wallet.error || data.wallet.accountStatus}</div>
              {data.wallet.accountAddress && (
                <div className="text-[11px] text-[var(--muted)] break-all">{data.wallet.accountAddress}</div>
              )}
              <div>
                Wallet test collateral:{' '}
                {data.wallet.walletTokenBalance
                  ? amount(data.wallet.walletTokenBalance.raw, data.wallet.walletTokenBalance.decimals)
                  : 'Unavailable'}{' '}
                dUSDT
              </div>
              <p className="font-sans text-[11px] text-[var(--muted)]">
                Wallet tokens are not deposited margin. Account ownership is not a full account validity check.
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
