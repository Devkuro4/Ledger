import React, { useState } from 'react';
import { apiPost } from './api';
import type { Market } from './velocity-readiness';
import { VelocityReadiness } from './velocity-readiness';
import { rpcFetcher } from './api';
import { preflight, PROGRAM, MINT } from './devnet';

type Probe = {
  network: string;
  marketCount: number;
  markets: { index: number; name: string; status: string }[];
  observedAt: string;
};

function SdkProbe() {
  const [data, setData] = useState<Probe | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  return (
    <section className="border border-[var(--border)] bg-[var(--bg)] p-4 space-y-3 text-xs">
      <div>
        <h3 className="font-semibold text-[var(--fg)]">Velocity SDK connectivity</h3>
        <p className="text-[11px] text-[var(--muted)] mt-0.5">
          Read-only market account snapshot. No orders or signatures.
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
            setData(await apiPost('/api/velocity/probe', {}));
          } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
          } finally {
            setBusy(false);
          }
        }}
        className="px-3 py-1.5 border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:border-[var(--fg)] disabled:opacity-40 cursor-pointer"
      >
        {busy ? 'Reading SDK…' : 'Run SDK connectivity probe'}
      </button>
      {error && (
        <p role="status" className="font-mono text-[11px] text-[var(--fin-down)]">
          {error}
        </p>
      )}
      {data && (
        <div className="space-y-2 border-t border-[var(--border)] pt-3">
          <p className="font-mono text-[11px] text-[var(--fin-up)]">
            SDK connected · {data.network} · {data.markets.length} market accounts returned
          </p>
          <p className="font-mono text-[11px] text-[var(--muted)]">Observed: {data.observedAt}</p>
          <ul className="divide-y divide-[var(--border)] border border-[var(--border)] bg-[var(--bg-elevated)] font-mono text-[11px]">
            {data.markets.map((m) => (
              <li key={m.index} className="px-3 py-1.5 flex items-center justify-between">
                <span>{m.name || `Market ${m.index}`}</span>
                <span className="text-[var(--muted)]">
                  #{m.index} · {m.status}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function DevnetStatus({ address }: { address: string }) {
  const [result, setResult] = useState<Awaited<ReturnType<typeof preflight>> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  return (
    <div className="space-y-4 text-xs">
      <div>
        <h3 className="text-sm font-semibold text-[var(--fg)]">Velocity Devnet Readiness</h3>
        <p className="text-[11px] text-[var(--muted)] mt-1 leading-relaxed">
          Read-only diagnostic: verifies network identity, program account, and test collateral mint. It does not verify market liquidity, faucet availability, or order execution.
        </p>
      </div>

      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setResult(null);
          setError('');
          try {
            setResult(await preflight(address || undefined, rpcFetcher));
          } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
          } finally {
            setBusy(false);
          }
        }}
        className="px-4 py-2 bg-[var(--accent)] text-[var(--accent-fg)] font-medium disabled:opacity-40 cursor-pointer"
      >
        {busy ? 'Checking Devnet…' : 'Check Devnet deployment'}
      </button>

      {error && (
        <p role="status" className="font-mono text-[11px] text-[var(--fin-down)]">
          {error}
        </p>
      )}

      {result && (
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-[11px]">
          <div className="flex justify-between gap-2">
            <dt className="font-sans text-[var(--muted)]">Devnet genesis</dt>
            <dd className="text-[var(--fin-up)]">Verified</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="font-sans text-[var(--muted)]">Program executable</dt>
            <dd>{result.executable ? 'Yes' : 'No'}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="font-sans text-[var(--muted)]">Test mint present</dt>
            <dd>{result.mintPresent ? 'Yes' : 'No'}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="font-sans text-[var(--muted)]">Wallet balance</dt>
            <dd>{result.lamports === null ? 'Not checked' : `${result.lamports / 1e9} SOL`}</dd>
          </div>
          <div className="sm:col-span-2 pt-2 border-t border-[var(--border)] font-sans text-[var(--fg-secondary)]">
            {result.readyForSdkProbe
              ? 'Ready for SDK connectivity probe, not order signing.'
              : 'Deployment checks failed.'}
          </div>
        </dl>
      )}

      <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-[var(--muted)]">
        <a
          href={`https://explorer.solana.com/address/${PROGRAM}?cluster=devnet`}
          target="_blank"
          rel="noreferrer"
          className="underline hover:text-[var(--fg)]"
        >
          Protocol program ↗
        </a>
        <a
          href={`https://explorer.solana.com/address/${MINT}?cluster=devnet`}
          target="_blank"
          rel="noreferrer"
          className="underline hover:text-[var(--fg)]"
        >
          Test mint ↗
        </a>
        <a
          href="https://faucet.solana.com/"
          target="_blank"
          rel="noreferrer"
          className="underline hover:text-[var(--fg)]"
        >
          Devnet SOL faucet ↗
        </a>
      </div>

      {result?.readyForSdkProbe && (
        <div className="space-y-4">
          <SdkProbe />
          <VelocityReadiness key={address} address={address} />
        </div>
      )}

      <p className="text-[11px] text-[var(--muted)]">
        Collateral deposits and perpetual signing are disabled until the SDK and faucet are verified.
      </p>
    </div>
  );
}

export type { Market };
