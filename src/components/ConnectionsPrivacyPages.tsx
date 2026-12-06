import {WalletConnect} from './WalletConnect';
import React, { useRef, useState } from 'react';
import type { Workspace } from '../workspace';
import { importExternal } from '../intelligence';
import { parseClosedCsv } from '../import-csv';
import type { Paper } from '../paper';
import { initial } from '../workspace';
import { freshPaper } from '../paper';
import { supabase } from '../auth';
import { DevnetStatus } from '../devnet-ui';
import { DevnetFeeReceipt } from './DevnetFeeReceipt';

import { ArrowUpRight, CandlestickChart, CircleDot, Database, Wallet } from 'lucide-react';
import { WorkspaceButton } from './WorkspaceButton';
import { ExternalWatch } from './ExternalWatch';
import './connections-layout.css';

export function ConnectionsPage({ w, onImport, onOpenJournal, walletAddress, onWalletAddress }: {
  w: Workspace;
  onImport: (input: unknown) => Promise<number>;
  onOpenJournal: () => void;
  walletAddress: string;
  onWalletAddress: (addr: string) => void;
}) {
  const [selectedNode, setSelectedNode] = useState('metatrader');
  const [csvSource, setCsvSource] = useState<'metatrader' | 'solana'>('metatrader');
  const [csvAccount, setCsvAccount] = useState('');
  const [jsonText, setJsonText] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState('');
  const [lastImport, setLastImport] = useState('');
  const [advanced, setAdvanced] = useState(false);
  const lock = useRef(false);
  const fileRequest = useRef(0);
  const meta = w.executions.filter(e => e.source === 'metatrader');
  const sol = w.executions.filter(e => e.source === 'solana');
  const nodes = [
    { id: 'metatrader', label: 'MetaTrader', description: 'Closed trade history', status: `${meta.length} imported`, icon: CandlestickChart },
    { id: 'solana', label: 'Solflare / Phantom', description: 'Solana Devnet wallet lookup', status: walletAddress.trim() ? 'Address entered' : 'Not configured', icon: Wallet },
    { id: 'paper', label: 'Paper trading', description: 'Simulated execution', status: 'Available', icon: CircleDot },
    { id: 'phoenix', label: 'Phoenix', description: 'Perpetual market reference', status: 'Read-only feed', icon: Database },
    { id: 'world', label: 'World ID', description: 'Optional human verification', status: 'Setup required', icon: CircleDot },
    { id: 'coinbase', label: 'Coinbase', description: 'Public spot reference', status: 'Market data source', icon: Database },
  ];
  const current = selectedNode === 'solana' ? sol : meta;
  const latestClose = current.reduce((latest, e) => Math.max(latest, Date.parse(e.closedAt ?? e.openedAt) || 0), 0);
  const aliases = [...new Set(current.map(e => e.accountId))];
  function clearDraft() { fileRequest.current++; setJsonText(''); setFileName(''); setMsg(''); }
  async function handleFile(file: File | undefined) {
    if (!file || lock.current) return;
    clearDraft(); const request = fileRequest.current;
    try {
      if (file.size > 262144) throw Error('Choose a file smaller than 256 KB.');
      const raw = await file.text();
      const parsed = file.name.toLowerCase().endsWith('.csv') ? parseClosedCsv(raw, csvSource, csvAccount.trim()) : JSON.parse(raw);
      importExternal(w, parsed);
      if (request !== fileRequest.current) return;
      setJsonText(JSON.stringify(parsed, null, 2)); setFileName(file.name);
      setMsg(`${parsed.length} closed executions validated. Review and import when ready.`);
    } catch (error) { if (request === fileRequest.current) setMsg(error instanceof Error ? error.message : String(error)); }
  }
  async function submitImport() {
    if (lock.current || !jsonText.trim()) return;
    lock.current = true; fileRequest.current++; setBusy(true); setMsg('');
    try {
      const parsed = JSON.parse(jsonText); importExternal(w, parsed);
      const count = await onImport(parsed);
      setLastImport(new Date().toISOString()); setJsonText(''); setFileName('');
      setMsg(count ? `${count} new records imported into Journal.` : 'No new records. Existing executions were kept.');
    } catch (error) { setMsg(error instanceof Error ? error.message : String(error)); }
    finally { lock.current = false; setBusy(false); }
  }
  return <div className="calm-connections">
    <header className="calm-page-heading"><div><span className="cx-k">Your workspace</span><h1>Connections</h1></div><WorkspaceButton className="calm-command" onClick={onOpenJournal}>Open Journal <ArrowUpRight size={15}/></WorkspaceButton></header>
    <div className="connections-sources" aria-label="Data sources">
      {nodes.map(({id,label,description,status,icon:Icon}) => <WorkspaceButton key={id} className="connections-source" aria-pressed={selectedNode === id} onClick={() => {setSelectedNode(id); if ((id === 'metatrader' || id === 'solana') && csvSource !== id) {setCsvSource(id); clearDraft();}}} disabled={busy}><Icon size={20} strokeWidth={1.5}/><span><strong>{label}</strong><small>{description}</small></span><span className="connections-source-status">{status}</span><ArrowUpRight size={14}/></WorkspaceButton>)}
    </div>
    <section className="connections-detail" aria-label="Selected source details">
      <div className="connections-heading"><div><span className="cx-k">Selected source</span><h2>{nodes.find(n => n.id === selectedNode)?.label}</h2></div></div>
      {(selectedNode === 'metatrader' || selectedNode === 'solana') && <div className="connections-stats"><div><small>Imported records</small><strong className="cx-m">{current.length}</strong></div><div><small>Account references</small><strong className="cx-m">{aliases.length}</strong></div><div><small>Latest recorded close</small><strong>{latestClose ? new Date(latestClose).toLocaleDateString() : '—'}</strong></div></div>}
      {selectedNode === 'metatrader' && <><p className="connections-copy">Import closed trades into Journal. Records are user-reported, not broker-verified. Optional demo sync reads a local snapshot while this page is open.</p><details className="connections-more"><summary>Automatic demo history import</summary><ExternalWatch onImport={onImport}/></details></>}
      {selectedNode === 'solana' && <><p className="connections-copy">Devnet only. Enter a public address for a read-only lookup. No private keys, signing or native order execution.</p><WalletConnect address={walletAddress} onAddress={onWalletAddress}/><DevnetStatus address={walletAddress.trim()}/><details className="connections-more"><summary>Transaction fee receipt</summary><DevnetFeeReceipt/></details></>}
      {selectedNode === 'phoenix' && <p className="connections-copy">Select Phoenix perps in Trade → Order Book to view public perpetual bids, asks and spread. The chart and simulated execution remain Coinbase spot references. Native Phoenix orders and execution history sync are not enabled. <a href="https://www.phoenix.trade/" target="_blank" rel="noreferrer">Phoenix ↗</a></p>}
      {selectedNode === 'world' && <p className="connections-copy">Optional World ID verification is planned for human accountability. A registered relying party and server-verified proof are required; no verification badge is issued by this build. <a href="https://developer.world.org/" target="_blank" rel="noreferrer">World developer portal ↗</a></p>}
      {selectedNode === 'paper' && <p className="connections-copy">Paper trading uses simulated USD collateral and reference fills against your commitments. Trades are automatically recorded in Journal. Real funds, fees, funding rates and liquidation engines are not modeled.</p>}
      {selectedNode === 'coinbase' && <p className="connections-copy">Public Coinbase Exchange spot reference prices for SOL, BTC and ETH. No account credentials are needed. Feed availability is shown in the trading terminal; these are not executable perpetual quotes.</p>}
    </section>
    <section className="connections-detail" aria-label="Import closed trades">
      <div className="connections-heading"><div><span className="cx-k">Journal</span><h2>Import closed trades</h2></div></div>
      <p className="connections-copy">Upload a normalized CSV or JSON export. Duplicate executions are skipped and conflicting records are rejected.</p>
      <div className="connections-fields"><label className="connections-field">Source<select className="cx-select" value={csvSource} disabled={busy} onChange={e=>{setCsvSource(e.target.value as 'metatrader'|'solana');clearDraft();}}><option value="metatrader">MetaTrader</option><option value="solana">Solana</option></select></label><label className="connections-field">Account reference (for CSV)<input className="cx-input cx-m" value={csvAccount} disabled={busy} onChange={e=>{setCsvAccount(e.target.value);clearDraft();}} placeholder="external-1"/></label><label className="connections-field">Upload CSV / JSON<input className="cx-input" type="file" accept=".csv,.json,text/csv,application/json" disabled={busy} onChange={e=>{void handleFile(e.target.files?.[0]);e.target.value='';}}/></label></div>
      {fileName && <p className="connections-copy">Selected: {fileName}</p>}
      <details className="connections-more" open={advanced} onToggle={e=>setAdvanced(e.currentTarget.open)}><summary>Review or paste JSON</summary><textarea className="cx-textarea cx-m" rows={6} value={jsonText} disabled={busy} onChange={e=>{fileRequest.current++;setFileName('');setJsonText(e.target.value);setMsg('');}} placeholder="Paste a normalized closed execution JSON array"/><p className="connections-copy">Required fields: id, accountId, source, market, side, openedAt, closedAt, entry, exit, size, pnl.</p></details>
      <div className="connections-actions"><WorkspaceButton className="cx-btn" disabled={busy || !jsonText.trim()} onClick={()=>void submitImport()}>{busy ? 'Importing…' : 'Validate & import'}</WorkspaceButton><WorkspaceButton className="cx-pill" disabled={busy || !jsonText} onClick={clearDraft}>Clear</WorkspaceButton><WorkspaceButton className="calm-link" onClick={onOpenJournal}>View Journal <ArrowUpRight size={13}/></WorkspaceButton></div>
      {msg && <p role="status" className="connections-copy">{msg}</p>}{lastImport && <p className="connections-copy">Last successful import this visit: {new Date(lastImport).toLocaleString()}</p>}
    </section>
  </div>;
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
