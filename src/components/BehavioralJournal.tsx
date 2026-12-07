import React, { useRef, useState } from 'react';
import {
  Search,
  ChevronRight,
  CandlestickChart,
  Compass,
  ShieldCheck,
  Sparkles,
  CircleDot,
  BookOpen,
  Bookmark,
  ArrowUpRight,
} from 'lucide-react';
import type { Journal } from '../account-transactions';
import { DailyProgressReport } from './DailyProgressReport';
import type { Workspace } from '../workspace';
import type { Execution } from '../engine';
import {
  blankNote,
  correctionFields,
  csvCell,
  getBehavior,
  timeline,
  type CorrectionField,
  type LedgerAction,
  type Mindset,
  type Note,
} from '../behavioral-ledger';
import './behavioral-journal.css';

type ActionHandler = (action: LedgerAction) => Promise<void>;
const kinds = ['trade', 'plan', 'guard', 'behavior', 'coaching', 'recovery', 'session', 'mindset', 'account', 'goal', 'correction'];
const dateKey = (date: Date) => [
  date.getUTCFullYear(), String(date.getUTCMonth() + 1).padStart(2, '0'), String(date.getUTCDate()).padStart(2, '0'),
].join('-');
const dateLabel = (at: string) =>
  at
    ? new Date(at).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'UTC',
      }) + ' UTC'
    : 'Current';
const identity = () => ({ id: crypto.randomUUID(), at: new Date().toISOString() });

const HIDDEN_DETAIL_KEYS = new Set(['id', 'accountId', 'planId', 'matchOverride', 'matchHistory']);
const DETAIL_LABELS: Record<string, string> = {
  market: 'Market',
  side: 'Side',
  openedAt: 'Opened',
  closedAt: 'Closed',
  entry: 'Entry',
  exit: 'Exit',
  size: 'Size',
  leverage: 'Leverage',
  pnl: 'Realized P/L',
  fees: 'Fees',
  funding: 'Funding',
  currency: 'Currency',
  source: 'Source',
  exitEvidence: 'Exit proof',
  reportedStop: 'Reported stop',
  stress: 'Stress',
  energy: 'Energy',
  confidence: 'Confidence',
  note: 'Reflection',
  stop: 'Stop',
  target: 'Target',
  committedAt: 'Committed',
};

function formatDetailValue(key: string, value: string | number) {
  if (typeof value === 'string' && (key.endsWith('At') || key === 'at') && Number.isFinite(Date.parse(value))) {
    return dateLabel(value);
  }
  if (typeof value === 'number') {
    if (key === 'pnl') {
      return `${value >= 0 ? '+' : '−'}$${Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    if (key === 'leverage') return `${value}×`;
    return value.toLocaleString('en-US', { maximumFractionDigits: 6 });
  }
  return value;
}

function download(name: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function spreadsheet(rows: (string | number | undefined)[][]) {
  const escape = (value: string) =>
    value
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
  const data = rows
    .map(
      (row) =>
        '<Row>' +
        row
          .map(
            (value) =>
              '<Cell><Data ss:Type="' +
              (typeof value === 'number' ? 'Number' : 'String') +
              '">' +
              escape(String(value ?? '')) +
              '</Data></Cell>'
          )
          .join('') +
        '</Row>'
    )
    .join('');
  return (
    '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>' +
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
    '<Worksheet ss:Name="Ledger"><Table>' +
    data +
    '</Table></Worksheet></Workbook>'
  );
}

function useLedgerAction(onAction: ActionHandler) {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const act = async (action: LedgerAction, message: string) => {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setStatus('');
    try {
      await onAction(action);
      setStatus(message);
      return true;
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return { act, busy, status };
}

export function BehavioralPrivacy({
  journal,
  onAction,
  signedIn,
}: {
  journal: Pick<Journal, 'behavioral'>;
  onAction: ActionHandler;
  signedIn: boolean;
}) {
  const { act, busy, status } = useLedgerAction(onAction);
  const b = getBehavior(journal);
  return (
    <section className="ledger-detail-panel ledger-records">
      <h2>Behavioral records and Lantern memory</h2>
      <p>
        Check-ins are voluntary. Signed-in records sync to your private account. Lantern receives only aggregate
        check-in counts when memory is enabled and you consent to a coaching request.
      </p>
      <label>
        <input
          type="checkbox"
          checked={b.memory}
          disabled={busy || !signedIn}
          onChange={(e) => void act({ type: 'memory', enabled: e.target.checked }, 'Lantern memory updated.')}
        />{' '}
        Include mindset counts in Lantern reviews
      </label>
      {!signedIn && <p>Sign in to use mindset memory.</p>}
      <p>Turning memory off clears saved Lantern reviews. You can delete individual check-ins in Journal.</p>
      <button
        className="ledger-secondary-button"
        disabled={busy}
        onClick={() => {
          if (
            window.confirm(
              'Delete all mindset check-ins, journal annotations, Eclipse notes, bookmarks, archive settings and saved Lantern reviews?'
            )
          ) {
            void act({ type: 'clear-reflections' }, 'Personal reflections and Lantern reviews deleted.');
          }
        }}
      >
        Delete personal reflections
      </button>
      <p role="status">{status}</p>
    </section>
  );
}

export function BehavioralJournal({
  journal,
  workspace,
  onAction,
  onReplay,
  onConnections,
}: {
  journal: Journal;
  workspace: Workspace;
  onAction: ActionHandler;
  onReplay: (id: string) => void;
  onConnections: () => void;
}) {
  const { act, busy, status } = useLedgerAction(onAction);
  const b = getBehavior(journal);
  const active = b.sessions.find((s) => !s.endedAt);
  const [mindset, setMindset] = useState<Mindset>({ stress: 5, energy: 5, confidence: 5, note: '' });
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [date, setDate] = useState('');
  const [month, setMonth] = useState(() => dateKey(new Date()).slice(0, 7));
  const [range, setRange] = useState('day');
  const [visibility, setVisibility] = useState('active');
  const [oldest, setOldest] = useState(false);
  const [limit, setLimit] = useState(40);
  const [includePrivate, setIncludePrivate] = useState(false);

  const records = timeline(journal, workspace.profile?.goal);
  const noteFor = (id: string) => (Object.hasOwn(b.notes, id) ? b.notes[id] : blankNote);
  const counts = new Map<string, number>();
  for (const r of records) {
    if (!r.at) continue;
    const day = dateKey(new Date(r.at));
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  const monthStart = new Date(month + '-01T12:00:00Z');
  const days = Number.isFinite(monthStart.getTime())
    ? new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 0)).getUTCDate()
    : 0;
  const [start, end] = (() => {
    if (!date) return ['', ''];
    const start = new Date(date + 'T12:00:00Z');
    const end = new Date(start);
    if (range === 'week') {
      start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
      end.setTime(start.getTime());
      end.setUTCDate(end.getUTCDate() + 6);
    }
    if (range === 'month') {
      start.setUTCDate(1);
      end.setUTCMonth(end.getUTCMonth() + 1, 0);
    }
    if (range === 'year') {
      start.setUTCMonth(0, 1);
      end.setUTCMonth(11, 31);
    }
    return [dateKey(start), dateKey(end)];
  })();
  const inPeriod = (at: string) => {
    if (!date) return true;
    if (!at) return false;
    const day = dateKey(new Date(at));
    return day >= start && day <= end;
  };
  const report = records.filter((r) => inPeriod(r.at));
  const settled = journal.executions.filter(
    (e) => inPeriod(e.closedAt ?? e.openedAt) && (e.closedAt || e.exit !== undefined) && e.pnl !== undefined
  );
  const totals = new Map<string, number>();
  for (const trade of settled) {
    if (!trade.currency && trade.source !== 'simulation') continue;
    const key = trade.currency ?? 'Paper USD';
    totals.set(key, (totals.get(key) ?? 0) + (trade.pnl ?? 0));
  }
  const search = query.trim().toLowerCase();
  const filtered = report.filter((r) => {
    const note = noteFor(r.id);
    return (
      (!kind || r.kind === kind) &&
      (visibility === 'all' || (visibility === 'archived' ? note.archived : !note.archived)) &&
      (visibility !== 'bookmarked' || note.bookmarked) &&
      (!search ||
        [r.title, r.detail, r.kind, note.text, JSON.stringify(r.data ?? {})].some((text) =>
          text.toLowerCase().includes(search)
        ))
    );
  });
  if (oldest) filtered.reverse();

  const exportRows = filtered
    .filter((r) => includePrivate || !['mindset', 'recovery', 'coaching', 'goal', 'correction'].includes(r.kind))
    .map((r) =>
      includePrivate
        ? { ...r, annotation: noteFor(r.id) }
        : {
            id: r.id,
            at: r.at,
            kind: r.kind,
            title: r.title,
            detail: r.kind === 'plan' || r.kind === 'behavior' ? '' : r.detail,
            data:
              r.kind === 'trade'
                ? (() => {
                    const { market, side, openedAt, closedAt, entry, exit, size, leverage, pnl, fees, funding, currency, source } =
                      r.data as Execution;
                    return { market, side, openedAt, closedAt, entry, exit, size, leverage, pnl, fees, funding, currency, source };
                  })()
                : undefined,
          }
    );

  const columns = ['Date', 'Category', 'Title', 'Detail', 'Annotation', 'Source', 'Entry', 'Exit', 'Size', 'Leverage', 'P/L', 'Fees', 'Funding', 'Currency'];
  const exportTable = [
    columns,
    ...exportRows.map((r) => {
      const trade = r.kind === 'trade' ? (r.data as Execution) : undefined;
      return [
        r.at,
        r.kind,
        r.title,
        r.detail,
        'annotation' in r ? r.annotation?.text : '',
        trade?.source,
        trade?.entry,
        trade?.exit,
        trade?.size,
        trade?.leverage,
        trade?.pnl,
        trade?.fees,
        trade?.funding,
        trade?.currency,
      ];
    }),
  ];

  const tradeDays = new Map<string, number>();
  for (const r of report) {
    if (r.kind !== 'trade') continue;
    const day = dateKey(new Date(r.at));
    tradeDays.set(day, (tradeDays.get(day) ?? 0) + 1);
  }
  const activityDays = Array.from(tradeDays).sort(([a], [b]) => a.localeCompare(b));
  const peakActivity = Math.max(1, ...tradeDays.values());
  const primaryTotal = Array.from(totals.entries())[0];
  const tradeCountInPeriod = report.filter((r) => r.kind === 'trade').length;
  const guardCountInPeriod = report.filter((r) => r.kind === 'guard').length;

  return (
    <div className="ledger-detail-page ledger-records journal-refresh">
      <header className="ledger-overview-heading">
        <div>
          <div className="cx-k">Journal · Audit &amp; mindset archive</div>
          <h1>Journal</h1>
          <p>Chronological record of trades, commitments, Guard checks, and check-ins.</p>
        </div>
        <div className="journal-header-actions">
          <button
            type="button"
            className="cx-pill cx-pill-btn"
            disabled={busy}
            onClick={() => {
              const now = identity();
              void act(
                active ? { ...now, id: active.id, type: 'end' } : { ...now, type: 'start' },
                active ? 'Session ended.' : 'Session started.'
              );
            }}
          >
            {active ? 'End session' : 'Start session'}
          </button>
          <button type="button" className="cx-pill cx-pill-btn on" onClick={onConnections}>
            Import trades
          </button>
        </div>
      </header>

      {/* Hairline Summary KPI Strip */}
      <section className="journal-summary-strip" aria-label="Journal period summary">
        <div className="journal-stat">
          <span className="cx-k">Records</span>
          <strong className="cx-m">{report.length}</strong>
          <small>{date ? (start === end ? start : `${start} – ${end}`) : 'All dates'}</small>
        </div>
        <div className="journal-stat">
          <span className="cx-k">Executions</span>
          <strong className="cx-m">{tradeCountInPeriod}</strong>
          <small>{guardCountInPeriod} Guard checks</small>
        </div>
        <div className="journal-stat">
          <span className="cx-k">Recorded P/L</span>
          <strong
            className={`cx-m ${
              primaryTotal ? (primaryTotal[1] >= 0 ? 'text-[var(--fin-up)]' : 'text-[var(--fin-down)]') : ''
            }`}
          >
            {primaryTotal
              ? `${primaryTotal[1] >= 0 ? '+' : '−'}${Math.abs(primaryTotal[1]).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${primaryTotal[0]}`
              : '—'}
          </strong>
          <small>{settled.length} settled</small>
        </div>
        <div className="journal-stat">
          <span className="cx-k">Session</span>
          <strong>{active ? 'Active' : 'Idle'}</strong>
          <small>{active ? dateLabel(active.at) : 'Click Start session anytime'}</small>
        </div>
      </section>

      {/* Optional Session & Mindset Disclosure */}
      <details className="journal-optional">
        <summary>
          <span>Trading session &amp; mindset log</span>
          <span className="cx-details-meta">{active ? `Started ${dateLabel(active.at)}` : 'Idle'}</span>
        </summary>
        <div className="journal-session-body">
          <div className="journal-session-row">
            <div>
              <strong>{active ? 'Session in progress' : 'No active trading session'}</strong>
              <p className="journal-muted">
                {active ? `Opened ${dateLabel(active.at)}.` : 'Track when you start and stop a trading block.'}
              </p>
            </div>
            <button
              type="button"
              className="cx-pill cx-pill-btn"
              disabled={busy}
              onClick={() => {
                const now = identity();
                void act(
                  active ? { ...now, id: active.id, type: 'end' } : { ...now, type: 'start' },
                  active ? 'Session ended.' : 'Session started.'
                );
              }}
            >
              {active ? 'End session' : 'Start session'}
            </button>
          </div>

          <details className="cx-details">
            <summary>
              <span>Log mindset check-in</span>
              <span className="cx-details-meta">Stress · Energy · Confidence</span>
            </summary>
            <form
              className="journal-checkin-form"
              onSubmit={async (e) => {
                e.preventDefault();
                if (await act({ ...identity(), type: 'check-in', value: mindset }, 'Check-in saved.')) {
                  setMindset({ stress: 5, energy: 5, confidence: 5, note: '' });
                }
              }}
            >
              <div className="ledger-record-controls">
                {(['stress', 'energy', 'confidence'] as const).map((field) => (
                  <label key={field}>
                    <span className="capitalize">{field} (0–10)</span>
                    <input
                      type="number"
                      min="0"
                      max="10"
                      required
                      value={Number.isNaN(mindset[field]) ? '' : mindset[field]}
                      onChange={(e) => setMindset({ ...mindset, [field]: e.target.valueAsNumber })}
                    />
                  </label>
                ))}
              </div>
              <label className="journal-full-field">
                <span>Optional reflection</span>
                <textarea
                  maxLength={1000}
                  value={mindset.note}
                  onChange={(e) => setMindset({ ...mindset, note: e.target.value })}
                  placeholder="Quick note about focus or market pace"
                />
              </label>
              <div>
                <button className="cx-pill cx-pill-btn on" disabled={busy}>
                  Save check-in
                </button>
              </div>
            </form>
          </details>
        </div>
      </details>

      {/* Calendar Filter & Period Report Disclosure */}
      <details className="ledger-record-report">
        <summary>
          <span>Calendar report · UTC</span>
          <span className="cx-details-meta">{date ? (start === end ? start : `${start} – ${end}`) : 'All dates'}</span>
        </summary>
        <div className="journal-calendar-wrap">
          <div className="ledger-record-controls">
            <label>
              <span>Calendar month</span>
              <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
            </label>
            <label>
              <span>Report date</span>
              <input
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  if (e.target.value) setMonth(e.target.value.slice(0, 7));
                }}
              />
            </label>
            <label>
              <span>Period</span>
              <select value={range} onChange={(e) => setRange(e.target.value)}>
                <option value="day">Day</option>
                <option value="week">Week</option>
                <option value="month">Month</option>
                <option value="year">Year</option>
              </select>
            </label>
            <button type="button" className="cx-pill cx-pill-btn" onClick={() => setDate('')}>
              All dates
            </button>
          </div>

          <div className="ledger-record-calendar" aria-label="Calendar">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
              <span key={day} className="journal-cal-weekday">
                {day}
              </span>
            ))}
            {Array.from({ length: days }, (_, index) => {
              const key = month + '-' + String(index + 1).padStart(2, '0');
              const count = counts.get(key) ?? 0;
              return (
                <button
                  key={key}
                  type="button"
                  className={count > 0 ? 'has-records' : undefined}
                  style={index ? undefined : { gridColumnStart: ((monthStart.getUTCDay() + 6) % 7) + 1 }}
                  aria-label={`${key}, ${count} records`}
                  aria-pressed={date === key}
                  onClick={() => {
                    setDate(key);
                    setRange('day');
                  }}
                >
                  <span>{index + 1}</span>
                  {count > 0 && <small>{count}</small>}
                </button>
              );
            })}
          </div>

          <p className="journal-muted">
            {date ? (start === end ? start : start + ' to ' + end) : 'All dates'} · {report.length} records ·{' '}
            {tradeCountInPeriod} executions · {guardCountInPeriod} Guard records
          </p>

          {activityDays.length > 0 && (
            <details className="cx-details">
              <summary>
                <span>Execution activity by day</span>
                <span className="cx-details-meta">{activityDays.length} days</span>
              </summary>
              <ul className="ledger-record-chart">
                {activityDays.map(([day, count]) => (
                  <li key={day}>
                    <span className="cx-m">{day}</span>
                    <meter min={0} max={peakActivity} value={count} aria-label={day + ' execution count'} />
                    <span className="cx-m text-right">{count}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {settled.some((e) => e.source !== 'simulation' && !e.currency) && (
            <p className="journal-muted">
              Executions with an unreported currency appear in the history and are excluded from currency totals.
            </p>
          )}
          {Array.from(totals, ([currency, total]) => (
            <p key={currency} className="cx-m">
              Recorded P/L{' '}
              <strong className={total >= 0 ? 'text-[var(--fin-up)]' : 'text-[var(--fin-down)]'}>
                {total >= 0 ? '+' : '−'}
                {Math.abs(total).toLocaleString(undefined, { maximumFractionDigits: 4 })} {currency}
              </strong>
            </p>
          ))}
        </div>
      </details>

      {date && range === 'day' && (
        <DailyProgressReport
          key={date}
          w={workspace}
          paper={journal.paper}
          date={date}
          asOf={Date.now()}
          restDay={workspace.guardState?.rules.restDays.includes(new Date(date).getUTCDay()) ?? false}
        />
      )}

      {/* Main Activity History Section */}
      <section className="journal-history-section">
        <div className="journal-history-head">
          <h2>Activity history</h2>
          <span role="status" className="journal-status-count cx-m">
            {status || `${filtered.length} matching records`}
          </span>
        </div>

        <div className="journal-tabs" aria-label="Record categories">
          {[
            ['', 'All records'],
            ['trade', 'Trades'],
            ['plan', 'Plans'],
            ['guard', 'Guard'],
            ['behavior', 'Behavior'],
            ['coaching', 'Lantern'],
            ['recovery', 'Eclipse'],
          ].map(([value, label]) => (
            <button
              type="button"
              key={label}
              aria-pressed={kind === value}
              onClick={() => {
                setKind(value);
                setLimit(40);
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="ledger-record-controls journal-filters">
          <label className="journal-search">
            <span>
              <Search size={13} /> Search
            </span>
            <input
              type="search"
              placeholder="Market, action, note, or ID"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(40);
              }}
            />
          </label>
          <label>
            <span>Category</span>
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="">All categories</option>
              {kinds.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Show</span>
            <select value={visibility} onChange={(e) => setVisibility(e.target.value)}>
              <option value="active">Active</option>
              <option value="archived">Archived</option>
              <option value="bookmarked">Bookmarked</option>
              <option value="all">All records</option>
            </select>
          </label>
          <label>
            <span>Order</span>
            <select value={oldest ? 'oldest' : 'newest'} onChange={(e) => setOldest(e.target.value === 'oldest')}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </label>
        </div>

        <details className="cx-details">
          <summary>
            <span>Export records</span>
            <span className="cx-details-meta">{exportRows.length} rows</span>
          </summary>
          <div className="ledger-record-controls journal-export-bar">
            <button
              type="button"
              className="cx-pill cx-pill-btn"
              disabled={!exportRows.length}
              onClick={() =>
                download('ledger-records.json', 'application/json', JSON.stringify(exportRows, null, 2))
              }
            >
              Export JSON
            </button>
            <button
              type="button"
              className="cx-pill cx-pill-btn"
              disabled={!exportRows.length}
              onClick={() => {
                download(
                  'ledger-records.csv',
                  'text/csv;charset=utf-8',
                  '\uFEFF' + exportTable.map((row) => row.map(csvCell).join(',')).join('\r\n')
                );
              }}
            >
              Export CSV
            </button>
            <button
              type="button"
              className="cx-pill cx-pill-btn"
              disabled={!exportRows.length}
              onClick={() =>
                download('ledger-records.xml', 'application/vnd.ms-excel', spreadsheet(exportTable))
              }
            >
              Export Excel
            </button>
            <button
              type="button"
              className="cx-pill cx-pill-btn"
              disabled={!exportRows.length}
              onClick={() => window.print()}
            >
              Print / Save PDF
            </button>
            <label className="journal-private-toggle">
              <input
                type="checkbox"
                checked={includePrivate}
                onChange={(e) => setIncludePrivate(e.target.checked)}
              />
              <span>Include private records in exports</span>
            </label>
          </div>
        </details>

        {!filtered.length && (
          <p className="journal-empty">No matching records. Adjust filters or import trading history.</p>
        )}

        <div className="journal-feed">
          {filtered.slice(0, limit).map((r) => {
            const note = noteFor(r.id);
            const trade = r.kind === 'trade' ? (r.data as Execution) : undefined;
            const visibleEntries = r.data
              ? Object.entries(r.data).filter(
                  ([key, value]) =>
                    !HIDDEN_DETAIL_KEYS.has(key) &&
                    (typeof value === 'number' || (typeof value === 'string' && value.trim() !== ''))
                )
              : [];

            return (
              <details className="ledger-record-entry" key={r.id}>
                <summary className="journal-row">
                  <span className="journal-icon">
                    {r.kind === 'trade' ? (
                      <CandlestickChart size={16} />
                    ) : r.kind === 'plan' ? (
                      <Compass size={16} />
                    ) : r.kind === 'guard' ? (
                      <ShieldCheck size={16} />
                    ) : r.kind === 'coaching' ? (
                      <Sparkles size={16} />
                    ) : r.kind === 'recovery' ? (
                      <CircleDot size={16} />
                    ) : (
                      <BookOpen size={16} />
                    )}
                  </span>
                  <span className="journal-row-title">
                    <strong>{r.title}</strong>
                    <small>
                      <span className="capitalize">{r.kind}</span>
                      {trade && typeof trade.pnl === 'number' && (
                        <>
                          {' · '}
                          <span className={trade.pnl >= 0 ? 'text-[var(--fin-up)]' : 'text-[var(--fin-down)]'}>
                            {trade.pnl >= 0 ? '+' : '−'}${Math.abs(trade.pnl).toFixed(2)}
                          </span>
                        </>
                      )}
                      {note.text && ` · "${note.text.slice(0, 48)}${note.text.length > 48 ? '…' : ''}"`}
                      {note.bookmarked && (
                        <span className="inline-flex items-center gap-0.5 ml-1.5 text-[var(--fg)]">
                          · <Bookmark size={10} /> Bookmarked
                        </span>
                      )}
                    </small>
                  </span>
                  <time className="journal-row-time cx-m">{dateLabel(r.at)}</time>
                  <ChevronRight size={15} className="journal-chevron" />
                </summary>

                <div className="journal-entry-body">
                  {r.detail && <p className="journal-entry-detail">{r.detail}</p>}

                  {visibleEntries.length > 0 && (
                    <dl className="journal-dl">
                      {visibleEntries.map(([key, value]) => (
                        <div key={key} className="journal-dl-cell">
                          <dt>{DETAIL_LABELS[key] ?? key}</dt>
                          <dd className="cx-m">{formatDetailValue(key, value as string | number)}</dd>
                        </div>
                      ))}
                    </dl>
                  )}

                  <RecordNote
                    key={JSON.stringify(note)}
                    note={note}
                    busy={busy}
                    save={(value) =>
                      void act({ type: 'note', id: r.id, expected: note, value }, 'Record updated.')
                    }
                  />

                  <div className="journal-entry-actions">
                    {r.kind === 'trade' && (
                      <button
                        type="button"
                        className="cx-pill cx-pill-btn on inline-flex items-center gap-1"
                        onClick={() => onReplay((r.data as Execution).id)}
                      >
                        Open in Replay <ArrowUpRight size={12} />
                      </button>
                    )}
                    {r.kind === 'mindset' && (
                      <button
                        type="button"
                        className="cx-pill cx-pill-btn"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm('Delete this check-in and clear saved Lantern reviews?')) {
                            void act({ type: 'delete-check-in', id: r.id.slice(8) }, 'Check-in deleted.');
                          }
                        }}
                      >
                        Delete check-in
                      </button>
                    )}
                  </div>

                  {r.kind === 'mindset' && (
                    <CheckInEdit key={JSON.stringify(r.data)} id={r.id.slice(8)} entry={r.data as Mindset} busy={busy} act={act} />
                  )}
                  {r.kind === 'trade' && (r.data as Execution).source !== 'simulation' && (
                    <Correction trade={r.data as Execution} busy={busy} act={act} />
                  )}
                </div>
              </details>
            );
          })}
        </div>

        {filtered.length > limit && (
          <div className="journal-more-wrap">
            <button type="button" className="cx-pill cx-pill-btn" onClick={() => setLimit(limit + 40)}>
              Show more ({filtered.length - limit} remaining)
            </button>
          </div>
        )}
      </section>

      <section className="ledger-print-records">
        <h1>Ledger report</h1>
        <p>{date ? start + ' to ' + end : 'All dates'}</p>
        {exportRows.map((r) => (
          <article key={r.id}>
            <h2>{r.title}</h2>
            <p>
              {dateLabel(r.at)} · {r.kind}
            </p>
            <p>{r.detail}</p>
            {r.kind === 'trade' && r.data && (
              <p>
                {(r.data as Execution).source} · Entry {(r.data as Execution).entry} · Size {(r.data as Execution).size}
                {(r.data as Execution).pnl !== undefined ? ' · P/L ' + (r.data as Execution).pnl : ''}
              </p>
            )}
            {'annotation' in r && r.annotation?.text && <p>{r.annotation.text}</p>}
          </article>
        ))}
      </section>
    </div>
  );
}

function CheckInEdit({
  id,
  entry,
  busy,
  act,
}: {
  id: string;
  entry: Mindset;
  busy: boolean;
  act: ReturnType<typeof useLedgerAction>['act'];
}) {
  const { stress, energy, confidence, note } = entry;
  const expected = { stress, energy, confidence, note };
  const [value, setValue] = useState(expected);
  return (
    <details className="cx-details">
      <summary>
        <span>Edit check-in</span>
        <span className="cx-details-meta">Stress {value.stress} · Energy {value.energy}</span>
      </summary>
      <form
        className="journal-checkin-form"
        onSubmit={(e) => {
          e.preventDefault();
          void act({ type: 'edit-check-in', id, expected, value }, 'Check-in updated.');
        }}
      >
        <div className="ledger-record-controls">
          {(['stress', 'energy', 'confidence'] as const).map((field) => (
            <label key={field}>
              <span className="capitalize">{field} (0–10)</span>
              <input
                type="number"
                min="0"
                max="10"
                required
                value={Number.isNaN(value[field]) ? '' : value[field]}
                onChange={(e) => setValue({ ...value, [field]: e.target.valueAsNumber })}
              />
            </label>
          ))}
        </div>
        <label className="journal-full-field">
          <span>Reflection</span>
          <textarea
            maxLength={1000}
            value={value.note}
            onChange={(e) => setValue({ ...value, note: e.target.value })}
          />
        </label>
        <div>
          <button className="cx-pill cx-pill-btn on" disabled={busy}>
            Save check-in changes
          </button>
        </div>
      </form>
    </details>
  );
}

function RecordNote({
  note,
  busy,
  save,
}: {
  note: Note;
  busy: boolean;
  save: (note: Note) => void;
}) {
  const [text, setText] = useState(note.text);
  return (
    <form
      className="journal-note-form"
      onSubmit={(e) => {
        e.preventDefault();
        save({ ...note, text });
      }}
    >
      <label className="journal-full-field">
        <span>Annotation</span>
        <textarea
          maxLength={1000}
          value={text}
          placeholder="Add context, lesson, or execution notes…"
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="ledger-record-controls">
        <button className="cx-pill cx-pill-btn on" disabled={busy || text === note.text}>
          Save annotation
        </button>
        <button
          className="cx-pill cx-pill-btn"
          type="button"
          disabled={busy}
          onClick={() => save({ ...note, text, bookmarked: !note.bookmarked })}
        >
          {note.bookmarked ? 'Remove bookmark' : 'Bookmark'}
        </button>
        <button
          className="cx-pill cx-pill-btn"
          type="button"
          disabled={busy}
          onClick={() => save({ ...note, text, archived: !note.archived })}
        >
          {note.archived ? 'Restore to active' : 'Archive'}
        </button>
      </div>
    </form>
  );
}

function Correction({
  trade,
  busy,
  act,
}: {
  trade: Execution;
  busy: boolean;
  act: ReturnType<typeof useLedgerAction>['act'];
}) {
  const [field, setField] = useState<CorrectionField>('entry');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [expected, setExpected] = useState<number | null>(trade.entry);
  return (
    <details className="cx-details">
      <summary>
        <span>Correct imported value</span>
        <span className="cx-details-meta">Audit trail</span>
      </summary>
      <form
        className="journal-checkin-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            await act(
              { ...identity(), type: 'correct', tradeId: trade.id, field, expected, value: Number(value), reason },
              'Correction recorded.'
            )
          ) {
            setExpected(Number(value));
            setValue('');
            setReason('');
          }
        }}
      >
        <div className="ledger-record-controls">
          <label>
            <span>Field</span>
            <select
              value={field}
              onChange={(e) => {
                const next = e.target.value as CorrectionField;
                setField(next);
                setExpected(trade[next] ?? null);
              }}
            >
              {correctionFields.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
          <label>
            <span>New value</span>
            <input type="number" step="any" required value={value} onChange={(e) => setValue(e.target.value)} />
          </label>
          <label className="journal-search">
            <span>Reason</span>
            <input required maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
        </div>
        <p className="journal-muted">Current value: {trade[field] ?? 'unrecorded'}</p>
        <div className="ledger-record-controls">
          {expected !== (trade[field] ?? null) && (
            <button
              className="cx-pill cx-pill-btn"
              type="button"
              onClick={() => setExpected(trade[field] ?? null)}
            >
              Use current value
            </button>
          )}
          <button
            className="cx-pill cx-pill-btn on"
            disabled={busy || expected !== (trade[field] ?? null)}
          >
            Save audited correction
          </button>
        </div>
      </form>
    </details>
  );
}
