import React, { useMemo, useState } from 'react';
import type { Workspace } from '../workspace';
import { importExternal } from '../intelligence';
import { parseClosedCsv } from '../import-csv';
import type { Paper } from '../paper';
import { initial } from '../workspace';
import { freshPaper } from '../paper';
import { supabase } from '../auth';
import { DevnetStatus } from '../devnet-ui';
import { ConnectionsNetwork3D, type ConnectionNodeInfo } from '../three/LandscapeEclipseNetwork3D';

export function ConnectionsPage({
  w,
  onImport,
  walletAddress,
  onWalletAddress,
}: {
  w: Workspace;
  onImport: (input: unknown) => Promise<number>;
  walletAddress: string;
  onWalletAddress: (addr: string) => void;
}) {
  const [selectedNode, setSelectedNode] = useState<string>('solana');
  const [csvSource, setCsvSource] = useState<'metatrader' | 'solana'>('metatrader');
  const [csvAccount, setCsvAccount] = useState('');
  const [jsonText, setJsonText] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const nodes: ConnectionNodeInfo[] = useMemo(
    () => [
      {
        id: 'solana',
        label: 'Solana Devnet RPC',
        status: walletAddress ? `Address ${walletAddress.slice(0, 6)}…` : 'Read-only Devnet lookup',
        active: true,
      },
      {
        id: 'metatrader',
        label: 'MetaTrader Import',
        status: `${w.executions.filter((e) => e.source === 'metatrader').length} imported records`,
        active: w.executions.some((e) => e.source === 'metatrader'),
      },
      {
        id: 'paper',
        label: 'Paper Simulation',
        status: 'Active local / cloud ledger',
        active: true,
      },
      {
        id: 'coinbase',
        label: 'Coinbase Spot Feed',
        status: 'Public spot reference data',
        active: true,
      },
    ],
    [walletAddress, w.executions]
  );

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      if (file.size > 262144) throw Error('Choose a file smaller than 256 KB.');
      const raw = await file.text();
      const parsed = file.name.toLowerCase().endsWith('.csv')
        ? parseClosedCsv(raw, csvSource, csvAccount.trim())
        : JSON.parse(raw);
      importExternal(w, parsed);
      setJsonText(JSON.stringify(parsed, null, 2));
      setMsg('File validated. Review records below and click Validate & import.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="space-y-6">
      {/* Interactive 3D Ecosystem Network */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-6 border border-[var(--border)] bg-[var(--bg-elevated)] p-5 space-y-4">
          <div className="border-b border-[var(--border)] pb-3">
            <h2 className="text-sm font-semibold">Trading Ecosystem Network</h2>
            <p className="text-[11px] text-[var(--muted)]">
              Click any node to inspect connection status, data availability, and account controls
            </p>
          </div>
          <ConnectionsNetwork3D
            nodes={nodes}
            selectedId={selectedNode}
            onSelect={setSelectedNode}
            height={280}
          />
          <div className="grid grid-cols-2 gap-2 text-xs">
            {nodes.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => setSelectedNode(n.id)}
                className={`p-2.5 border text-left cursor-pointer ${
                  selectedNode === n.id
                    ? 'border-[var(--fg)] bg-[var(--bg-muted)]'
                    : 'border-[var(--border)] bg-[var(--bg)]'
                }`}
              >
                <div className="font-semibold">{n.label}</div>
                <div className="text-[11px] font-mono text-[var(--muted)] mt-0.5">{n.status}</div>
              </button>
            ))}
          </div>
        </section>

        {/* Node Controls */}
        <section className="xl:col-span-6 border border-[var(--border)] bg-[var(--bg-elevated)] p-5 space-y-4 text-xs">
          <div className="border-b border-[var(--border)] pb-3">
            <h2 className="text-sm font-semibold">
              {nodes.find((n) => n.id === selectedNode)?.label ?? 'Source Controls'}
            </h2>
            <p className="text-[11px] text-[var(--muted)]">
              Unsupported live broker streaming is never implied as active
            </p>
          </div>

          {selectedNode === 'solana' && (
            <div className="space-y-4">
              <label className="block space-y-1">
                <span className="text-[11px] text-[var(--muted)]">Public Solana Devnet Wallet Address</span>
                <input
                  type="text"
                  value={walletAddress}
                  onChange={(e) => onWalletAddress(e.target.value)}
                  placeholder="Enter public Devnet address (read-only lookup)"
                  className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2 font-mono"
                />
              </label>
              <DevnetStatus address={walletAddress.trim()} />
            </div>
          )}

          {selectedNode === 'paper' && (
            <div className="space-y-2">
              <p className="text-[var(--fg-secondary)] leading-relaxed">
                Paper trading uses simulated USD collateral and fills against your committed plans. Real funds, fees, funding rates, and liquidation engines are not modeled.
              </p>
            </div>
          )}

          {selectedNode === 'coinbase' && (
            <div className="space-y-2">
              <p className="text-[var(--fg-secondary)] leading-relaxed">
                Public Coinbase Exchange spot WebSocket ticker and REST candle/order-book endpoints provide live reference marks for SOL-USD, BTC-USD, and ETH-USD.
              </p>
            </div>
          )}

          {selectedNode === 'metatrader' && (
            <div className="space-y-2">
              <p className="text-[var(--fg-secondary)] leading-relaxed">
                Continuous automated MT4/MT5 broker sync is not enabled. Import normalized CSV or JSON closed executions below; imported records are labeled user-reported.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Normalized CSV / JSON Import */}
      <section className="border border-[var(--border)] bg-[var(--bg-elevated)] p-5 space-y-4 text-xs">
        <div className="border-b border-[var(--border)] pb-3">
          <h2 className="text-sm font-semibold">External Journal Import (Normalized CSV / JSON)</h2>
          <p className="text-[11px] text-[var(--muted)]">
            User-reported closed executions only. TradingView alerts cannot be treated as fills.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1">
            <span className="text-[11px] text-[var(--muted)]">Source</span>
            <select
              value={csvSource}
              onChange={(e) => setCsvSource(e.target.value as 'metatrader' | 'solana')}
              className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2"
            >
              <option value="metatrader">MetaTrader</option>
              <option value="solana">Solana</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[var(--muted)]">Account Reference (matches Commit)</span>
            <input
              type="text"
              value={csvAccount}
              onChange={(e) => setCsvAccount(e.target.value)}
              placeholder="external-1"
              className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-2.5 py-2 font-mono"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[var(--muted)]">Upload CSV / JSON</span>
            <input
              type="file"
              accept=".csv,.json,text/csv,application/json"
              onChange={(e) => {
                void handleFile(e.target.files?.[0]);
                e.target.value = '';
              }}
              className="w-full border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5"
            />
          </label>
        </div>

        <textarea
          rows={5}
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
          placeholder='[{"id":"trade-1","accountId":"external-1","source":"metatrader","market":"EURUSD","side":"long","openedAt":"2026-12-01T10:00:00Z","closedAt":"2026-12-01T10:30:00Z","entry":1.1,"exit":1.11,"size":1000,"pnl":10}]'
          className="w-full border border-[var(--border-strong)] bg-[var(--bg)] p-3 font-mono text-[11px]"
        />

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={busy || !jsonText.trim()}
            onClick={async () => {
              setBusy(true);
              try {
                const count = await onImport(JSON.parse(jsonText));
                setMsg(`${count} records imported.`);
                setJsonText('');
              } catch (e) {
                setMsg(e instanceof Error ? e.message : String(e));
              } finally {
                setBusy(false);
              }
            }}
            className="px-4 py-2 bg-[var(--accent)] text-[var(--accent-fg)] font-medium disabled:opacity-40 cursor-pointer"
          >
            Validate &amp; import
          </button>
          <button
            type="button"
            onClick={() =>
              setJsonText(
                JSON.stringify(
                  [
                    {
                      id: 'example-1',
                      accountId: 'external-1',
                      source: 'metatrader',
                      market: 'EURUSD',
                      side: 'long',
                      openedAt: '2026-12-01T10:00:00Z',
                      closedAt: '2026-12-01T10:30:00Z',
                      entry: 1.1,
                      exit: 1.11,
                      size: 1000,
                      pnl: 10,
                    },
                  ],
                  null,
                  2
                )
              )
            }
            className="px-3 py-2 border border-[var(--border)] cursor-pointer"
          >
            Load format example
          </button>
        </div>
        {msg && (
          <div role="status" className="font-mono text-[11px] text-[var(--muted)]">
            {msg}
          </div>
        )}
      </section>
    </div>
  );
}

export function PrivacyTrustPage({
  w,
  paper,
  local,
  hasSession,
  userId,
  onClearPreview,
  onDeleteProfile,
}: {
  w: Workspace;
  paper: Paper;
  local: boolean;
  hasSession: boolean;
  userId?: string;
  onClearPreview: () => void;
  onDeleteProfile: () => Promise<void>;
}) {
  const csvCell = (val: unknown) => {
    const s = val == null ? '' : String(val);
    return `"${s.replaceAll('"', '""')}"`;
  };

  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <div className="max-w-4xl space-y-6 text-xs">
      <section className="border border-[var(--border)] bg-[var(--bg-elevated)] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div>
            <h2 className="text-base font-semibold">Your Data. Your Control.</h2>
            <p className="text-[11px] text-[var(--muted)]">
              Transparent storage, AI consent, and export controls
            </p>
          </div>
          <a href="/trust" target="_blank" rel="noreferrer" className="font-mono underline">
            Public Trust Center ↗
          </a>
        </div>

        <p className="text-[var(--fg-secondary)] leading-relaxed">
          Optional AI coaching transmits only aggregate check statistics and incomplete counts after explicit per-request consent. Blockchain lookups are read-only on Solana Devnet with zero transaction signing. Workspace records are{' '}
          {local
            ? 'stored in your current browser session for local preview.'
            : 'synchronized to your private Supabase cloud account when each mutation confirms.'}
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => {
              const url = URL.createObjectURL(
                new Blob([JSON.stringify({ workspace: w, paper }, null, 2)], { type: 'application/json' })
              );
              const a = document.createElement('a');
              a.href = url;
              a.download = 'ledger-export.json';
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="px-4 py-2 bg-[var(--accent)] text-[var(--accent-fg)] font-medium cursor-pointer"
          >
            Export JSON
          </button>

          <button
            type="button"
            onClick={() => {
              const keys = ['id', 'source', 'accountId', 'market', 'side', 'openedAt', 'closedAt', 'entry', 'exit', 'size', 'leverage', 'pnl'] as const;
              const csv = [keys.join(','), ...w.executions.map((e) => keys.map((k) => csvCell(e[k])).join(','))].join('\n');
              const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
              const a = document.createElement('a');
              a.href = url;
              a.download = 'ledger-journal.csv';
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="px-4 py-2 border border-[var(--border-strong)] cursor-pointer"
          >
            Export Journal CSV
          </button>

          {local && !confirmClear && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="px-4 py-2 border border-[var(--border)] text-[var(--fin-down)] cursor-pointer"
            >
              Clear preview records
            </button>
          )}

          {local && confirmClear && (
            <div className="flex items-center gap-2 border border-[var(--fin-down)] px-3 py-1.5 bg-[var(--bg)]">
              <span className="text-[11px] text-[var(--fin-down)]">Clear local preview data?</span>
              <button
                type="button"
                onClick={() => {
                  setConfirmClear(false);
                  onClearPreview();
                }}
                className="px-2 py-1 bg-[var(--fin-down)] text-white text-[11px] cursor-pointer"
              >
                Confirm clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-2 py-1 border border-[var(--border)] text-[11px] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          {hasSession && !local && supabase && userId && (
            <button
              type="button"
              onClick={() => void onDeleteProfile()}
              className="px-4 py-2 border border-[var(--border)] text-[var(--fin-down)] cursor-pointer"
            >
              Delete onboarding profile
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

export function TrustCenterView() {
  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--fg)] p-6 sm:p-10">
      <div className="max-w-3xl mx-auto border border-[var(--border)] bg-[var(--bg-elevated)] p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
          <div>
            <div className="font-bold text-base">LEDGER</div>
            <div className="font-mono text-[10px] tracking-[0.16em] text-[var(--muted)]">YOU VS. YOU.</div>
          </div>
          <a href="/" className="text-xs font-mono underline">
            Return to LEDGER
          </a>
        </div>
        <h1 className="text-2xl font-bold">Privacy &amp; Trust Center</h1>
        <p className="text-xs text-[var(--muted)]">
          Development preview — paper simulation and read-only Devnet diagnostics only.
        </p>
        <div className="space-y-4 text-sm text-[var(--fg-secondary)] leading-relaxed">
          <div>
            <h2 className="font-semibold text-[var(--fg)]">Wallet Permissions</h2>
            <p className="mt-1 text-xs">Read-only public address and transaction lookups on Solana Devnet. No custody, private keys, or signed orders.</p>
          </div>
          <div>
            <h2 className="font-semibold text-[var(--fg)]">AI Transparency</h2>
            <p className="mt-1 text-xs">Optional Lantern AI requests transmit only aggregate adherence counts and dimension scores after explicit per-request consent. AI never issues signals or executes trades.</p>
          </div>
          <div>
            <h2 className="font-semibold text-[var(--fg)]">Evidence Integrity</h2>
            <p className="mt-1 text-xs">Paper fills are simulated; external CSV/JSON imports are user-reported. Native perpetual execution remains disabled until protocol verification completes.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export { initial, freshPaper };
