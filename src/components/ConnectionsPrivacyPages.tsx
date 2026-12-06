import React, { useMemo, useState } from 'react';
import type { Workspace } from '../workspace';
import { importExternal } from '../intelligence';
import { parseClosedCsv } from '../import-csv';
import type { Paper } from '../paper';
import { initial } from '../workspace';
import { freshPaper } from '../paper';
import { supabase } from '../auth';
import { DevnetStatus } from '../devnet-ui';
import { DevnetFeeReceipt } from './DevnetFeeReceipt';
import { ExternalWatch } from './ExternalWatch';

export function ConnectionsPage({
  w,
  onImport,
  onOpenJournal,
  walletAddress,
  onWalletAddress,
}: {
  w: Workspace;
  onImport: (input: unknown) => Promise<number>;
  onOpenJournal: () => void;
  walletAddress: string;
  onWalletAddress: (addr: string) => void;
}) {
  const [selectedNode, setSelectedNode] = useState<string>('solana');
  const [csvSource, setCsvSource] = useState<'metatrader' | 'solana'>('metatrader');
  const [csvAccount, setCsvAccount] = useState('');
  const [jsonText, setJsonText] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const nodes = useMemo(
    () => [
      {
        id: 'solana',
        label: 'Solana Devnet RPC',
        status: walletAddress ? `Address ${walletAddress.slice(0, 6)}…` : 'Read-only Devnet lookup',
      },
      {
        id: 'metatrader',
        label: 'MetaTrader Import',
        status: `${w.executions.filter((e) => e.source === 'metatrader').length} imported records`,
      },
      {
        id: 'paper',
        label: 'Paper Simulation',
        status: 'Active local / cloud ledger',
      },
      {
        id: 'coinbase',
        label: 'Coinbase Spot Feed',
        status: 'Public spot reference data',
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
    <div className="space-y-5">
      <header className="ledger-overview-heading">
        <div>
          <h1>Connections</h1>
          <p>External execution imports, read-only Devnet lookups, and spot feeds.</p>
        </div>
        <button type="button" className="ledger-secondary-button" onClick={onOpenJournal}>Open Journal</button>
      </header>

      <ExternalWatch onImport={onImport} />
      {/* Normalized CSV / JSON Import */}
      <section className="cx-g space-y-4 text-xs">
        <div className="border-b border-[var(--cx-line)] pb-3">
          <h2 className="text-sm font-semibold">Import closed trades</h2>
          <p className="text-[11px] text-[var(--cx-muted)] mt-0.5">
            Upload a CSV or JSON export. These trades are recorded as user-reported.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1">
            <span className="text-[11px] text-[var(--cx-muted)]">Source</span>
            <select
              value={csvSource}
              onChange={(e) => setCsvSource(e.target.value as 'metatrader' | 'solana')}
              className="cx-select text-xs"
            >
              <option value="metatrader">MetaTrader</option>
              <option value="solana">Solana</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[var(--cx-muted)]">Account Reference (matches Commit)</span>
            <input
              type="text"
              value={csvAccount}
              onChange={(e) => setCsvAccount(e.target.value)}
              placeholder="external-1"
              className="cx-input cx-m text-xs"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[var(--cx-muted)]">Upload CSV / JSON</span>
            <input
              type="file"
              accept=".csv,.json,text/csv,application/json"
              onChange={(e) => {
                void handleFile(e.target.files?.[0]);
                e.target.value = '';
              }}
              className="cx-input text-xs file:mr-2 file:rounded-full file:border-0 file:bg-[var(--cx-pill-bg)] file:px-2.5 file:py-1 file:text-[11px] file:text-[var(--cx-text)]"
            />
          </label>
        </div>

        <textarea
          rows={5}
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
          placeholder='[{"id":"trade-1","accountId":"external-1","source":"metatrader","market":"EURUSD","side":"long","openedAt":"2026-12-01T10:00:00Z","closedAt":"2026-12-01T10:30:00Z","entry":1.1,"exit":1.11,"size":1000,"pnl":10}]'
          className="cx-textarea cx-m text-[11px]"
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
            className="cx-btn !py-2 !px-4 text-xs"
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
            className="cx-pill cx-pill-btn text-xs"
          >
            Load format example
          </button>
        </div>
        {msg && (
          <div role="status" className="cx-m text-[11px] text-[var(--cx-muted)]">
            {msg}
          </div>
        )}
      </section>
      <details className="ledger-detail-panel">
        <summary>More · Data sources and Devnet diagnostics</summary>
        <div className="mt-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-6 cx-g space-y-4">
          <div className="border-b border-[var(--cx-line)] pb-3">
            <h2 className="text-sm font-semibold">Data sources</h2>
            <p className="text-[11px] text-[var(--cx-muted)] mt-0.5">
              Select a source to see its status and controls.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {nodes.map((n) => {
              const active = selectedNode === n.id;
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setSelectedNode(n.id)}
                  aria-pressed={active}
                  className="p-3 rounded-[14px] border text-left cursor-pointer transition-colors"
                  style={{
                    borderColor: active ? 'var(--cx-text)' : 'var(--cx-card-border)',
                    background: active ? 'var(--cx-card-bg)' : 'var(--cx-pill-bg)',
                  }}
                >
                  <div className="font-semibold text-[var(--cx-text)]">{n.label}</div>
                  <div className="cx-m text-[11px] text-[var(--cx-muted)] mt-1">{n.status}</div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Node Controls */}
        <section className="lg:col-span-6 cx-g space-y-4 text-xs">
          <div className="border-b border-[var(--cx-line)] pb-3">
            <h2 className="text-sm font-semibold">
              {nodes.find((n) => n.id === selectedNode)?.label ?? 'Source Controls'}
            </h2>
          </div>

          {selectedNode === 'solana' && (
            <div className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-[11px] text-[var(--cx-muted)]">Public Solana Devnet Wallet Address</span>
                <input
                  type="text"
                  value={walletAddress}
                  onChange={(e) => onWalletAddress(e.target.value)}
                  placeholder="Enter public Devnet address (read-only lookup)"
                  className="cx-input cx-m text-xs"
                />
              </label>
              <DevnetStatus address={walletAddress.trim()} />
            </div>
          )}

          {selectedNode === 'paper' && (
            <div className="space-y-2">
              <p className="text-[var(--cx-subtle)] leading-relaxed">
                Paper trading uses simulated USD collateral and fills against your committed plans. Real funds, fees, funding rates, and liquidation engines are not modeled.
              </p>
            </div>
          )}

          {selectedNode === 'coinbase' && (
            <div className="space-y-2">
              <p className="text-[var(--cx-subtle)] leading-relaxed">
                Public Coinbase Exchange spot WebSocket ticker and REST candle/order-book endpoints provide live reference marks for SOL-USD, BTC-USD, and ETH-USD.
              </p>
            </div>
          )}

          {selectedNode === 'metatrader' && (
            <div className="space-y-2">
              <p className="text-[var(--cx-subtle)] leading-relaxed">
                MT5 demo folder synchronization is optional while this page is open. Import normalized CSV or JSON closed executions below for other workflows; records are labeled user-reported.
              </p>
            </div>
          )}
        </section>
      </div>

        </div>
        <DevnetFeeReceipt />
      </details>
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
    <div className="w-full space-y-5 text-xs">
      <section className="cx-g space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--cx-line)] pb-3">
          <div>
            <h2 className="text-base font-semibold">Your Data. Your Control.</h2>
            <p className="text-[11px] text-[var(--cx-muted)] mt-0.5">
              Transparent storage, AI consent, and export controls
            </p>
          </div>
          <a href="/trust" target="_blank" rel="noreferrer" className="cx-pill cx-pill-btn text-[11px]">
            Public Trust Center ↗
          </a>
        </div>

        <p className="text-[var(--cx-subtle)] leading-relaxed">
          Optional AI coaching transmits only aggregate check statistics and incomplete counts after explicit per-request consent. Blockchain lookups are read-only on Solana Devnet with zero transaction signing. Workspace records are{' '}
          {local
            ? 'stored in your current browser session for local preview.'
            : 'synchronized to your private Supabase cloud account when each mutation confirms.'}
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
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
            className="cx-btn !py-2 !px-4 text-xs"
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
            className="cx-pill cx-pill-btn text-xs"
          >
            Export Journal CSV
          </button>

          {local && !confirmClear && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="cx-pill cx-pill-btn text-xs !text-[var(--fin-down)]"
            >
              Clear preview records
            </button>
          )}

          {local && confirmClear && (
            <div className="flex items-center gap-2 rounded-full border border-[var(--fin-down)] px-3 py-1.5 bg-[var(--cx-pill-bg)]">
              <span className="text-[11px] text-[var(--fin-down)]">Clear local preview data?</span>
              <button
                type="button"
                onClick={() => {
                  setConfirmClear(false);
                  onClearPreview();
                }}
                className="rounded-full px-2.5 py-1 bg-[var(--fin-down)] text-white text-[11px] cursor-pointer"
              >
                Confirm clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="cx-pill cx-pill-btn !py-0.5 !px-2.5 text-[11px]"
              >
                Cancel
              </button>
            </div>
          )}

          {hasSession && !local && supabase && userId && (
            <button
              type="button"
              onClick={() => void onDeleteProfile()}
              className="cx-pill cx-pill-btn text-xs !text-[var(--fin-down)]"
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
    <div className="cx-canvas min-h-screen p-6 sm:p-10">
      <div className="max-w-3xl mx-auto cx-g p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-[var(--cx-line)] pb-4">
          <div>
            <div className="font-bold text-base tracking-wider">LEDGER</div>
            <div className="cx-m text-[10px] tracking-[0.16em] text-[var(--cx-muted)]">YOU VS. YOU.</div>
          </div>
          <a href="/" className="cx-pill cx-pill-btn text-xs">
            Return to LEDGER
          </a>
        </div>
        <h1 className="text-2xl font-bold">Privacy &amp; Trust Center</h1>
        <p className="text-xs text-[var(--cx-muted)]">
          Development preview — paper simulation and read-only Devnet diagnostics only.
        </p>
        <div className="space-y-4 text-sm text-[var(--cx-subtle)] leading-relaxed">
          <div>
            <h2 className="font-semibold text-[var(--cx-text)]">Wallet Permissions</h2>
            <p className="mt-1 text-xs">Read-only public address and transaction lookups on Solana Devnet. No custody, private keys, or signed orders.</p>
          </div>
          <div>
            <h2 className="font-semibold text-[var(--cx-text)]">AI Transparency</h2>
            <p className="mt-1 text-xs">Optional Lantern AI requests transmit only aggregate adherence counts and dimension scores after explicit per-request consent. AI never issues signals or executes trades.</p>
          </div>
          <div>
            <h2 className="font-semibold text-[var(--cx-text)]">Evidence Integrity</h2>
            <p className="mt-1 text-xs">Paper fills are simulated; external CSV/JSON imports are user-reported. Native perpetual execution remains disabled until protocol verification completes.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export { initial, freshPaper };
