import React, { useState } from 'react';
import type { Workspace } from '../workspace';
import type { Paper } from '../paper';
import { reports } from '../workspace';
import { riskCheck } from '../review-model';

const dateLabel = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeZone: 'UTC' });
const timeLabel = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
const numberLabel = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 8 });
const formatPrice = (value?: number) => value === undefined ? '—' : numberLabel.format(value);

const OUTCOMES = [
  { id: 'adherent', label: 'Followed plan', tone: 'positive' },
  { id: 'deviation', label: 'Deviated', tone: 'negative' },
  { id: 'insufficient_evidence', label: 'Incomplete', tone: 'uncertain' },
  { id: 'unmatched', label: 'Unmatched', tone: 'neutral' },
] as const;

const RISK = [
  { id: 'pass', label: 'Within limit', tone: 'positive' },
  { id: 'fail', label: 'Over limit', tone: 'negative' },
  { id: 'unknown', label: 'No risk evidence', tone: 'neutral' },
] as const;

export function DailyProgressReport({ w, paper, date, asOf, restDay }: {
  w: Workspace;
  paper: Paper;
  date: string;
  asOf: number;
  restDay: boolean;
}) {
  const [filter, setFilter] = useState<string | null>(null);
  const start = Date.parse(date);
  const end = start + 86400000;
  function inDay(value: string) {
    const time = Date.parse(value);
    return time >= start && time < end && time <= asOf;
  }

  const executions = w.executions.filter((execution) => inDay(execution.closedAt || execution.openedAt));
  const trades = reports({ ...w, executions }).map(({ execution, result, match }) => {
    const plan = match.status === 'matched' ? w.plans.find((item) => item.id === match.candidates[0]) : undefined;
    return {
      execution,
      at: execution.closedAt || execution.openedAt,
      outcome: result?.verdict ?? 'unmatched',
      risk: riskCheck(execution, plan).status,
    };
  }).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  const plans = w.plans.filter((plan) => inDay(plan.committedAt));
  const decisions = (w.guardState?.decisions ?? []).filter((decision) => inDay(decision.at));
  const positions = new Map(paper.positions.map((position) => [position.id, position]));
  const linkedExecutions = new Map(w.executions.filter((execution) => execution.source === 'simulation').map((execution) => [execution.id, execution]));
  const paperEntries = new Set(paper.events.filter((event) => event.kind === 'open').map((event) => event.position));
  const paperExits = new Set(paper.events.filter((event) => event.kind === 'close').map((event) => event.position));

  const activity = [
    ...paper.events.flatMap((event, index) => {
      if (!inDay(event.at) || (event.kind !== 'open' && event.kind !== 'close')) return [];
      const position = positions.get(event.position);
      const linked = linkedExecutions.get(event.position);
      const market = position?.plan.market ?? linked?.market ?? 'Paper trade';
      const action = event.kind === 'open' ? 'Simulated entry'
        : Date.parse(position?.closedAt ?? linked?.closedAt ?? '') === Date.parse(event.at) ? 'Simulated exit' : 'Simulated reduction';
      return [{ key: `fill-${index}`, at: event.at, label: `${market} · ${action} · ${formatPrice(event.price)}` }];
    }),
    ...w.executions.flatMap((execution) => {
      const simulation = execution.source === 'simulation';
      const events = [
        { key: `open-${execution.id}`, at: execution.openedAt, label: `${execution.market} · ${simulation ? 'Recorded simulated entry' : 'Reported entry'} · ${formatPrice(execution.entry)}`, covered: simulation && paperEntries.has(execution.id) },
        { key: `close-${execution.id}`, at: execution.closedAt ?? '', label: `${execution.market} · ${simulation ? 'Recorded simulated exit' : 'Reported exit'} · ${formatPrice(execution.exit)}`, covered: simulation && paperExits.has(execution.id) },
      ];
      return events.filter((event) => !event.covered && inDay(event.at));
    }),
    ...plans.map((plan) => ({ key: `plan-${plan.id}`, at: plan.committedAt, label: `${plan.market} · ${plan.draft ? 'Draft saved' : plan.supersedes ? 'Plan revised' : 'Plan committed'}` })),
    ...decisions.map((decision) => ({ key: `guard-${decision.id}-${decision.at}`, at: decision.at, label: `Guard · ${decision.outcome}${decision.warnings.length ? ` · ${decision.warnings.join(' · ')}` : ''}` })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  const filtered = filter ? trades.filter((row) => row.outcome === filter || row.risk === filter) : trades;
  const filterLabel = [...OUTCOMES, ...RISK].find(({ id }) => id === filter)?.label;

  return (
    <section id="daily-progress-report" className="ledger-day-report ledger-reveal" aria-label="Daily trading report">
      <div className="ledger-panel-heading">
        <div>
          <h2>{dateLabel.format(start)}</h2>
          <p>{restDay ? 'Scheduled rest day · UTC' : 'Daily trading report · UTC'}</p>
        </div>
        <p>{trades.length} trade {trades.length === 1 ? 'record' : 'records'} · {plans.length} {plans.length === 1 ? 'plan' : 'plans'} · {decisions.length} Guard {decisions.length === 1 ? 'decision' : 'decisions'}</p>
      </div>

      {!!trades.length && (
        <>
          <div className="ledger-detail-split">
            <DailyBreakdown title="Plan adherence" total={trades.length} filter={filter} onFilter={setFilter}
              segments={OUTCOMES.map((option) => ({ ...option, count: trades.filter(({ outcome }) => outcome === option.id).length }))} />
            <DailyBreakdown title="Risk checks" total={trades.length} filter={filter} onFilter={setFilter}
              segments={RISK.map((option) => ({ ...option, count: trades.filter(({ risk }) => risk === option.id).length }))} />
          </div>
          <div className="ledger-panel-heading ledger-report-results">
            <h3>Trade records</h3>
            <span role="status">{filterLabel ? `${filterLabel} · ${filtered.length} of ${trades.length}` : `${trades.length} records`}</span>
            {filter && <button type="button" className="ledger-button" onClick={() => setFilter(null)}>Clear filter</button>}
          </div>
          <div className="ledger-table-wrap">
            <table className="ledger-data-table ledger-report-table">
              <thead><tr>
                <th scope="col">Time (UTC)</th><th scope="col">Market</th><th scope="col">Side</th>
                <th scope="col">Entry</th><th scope="col">Exit</th><th scope="col">Plan adherence</th><th scope="col">Risk</th>
              </tr></thead>
              <tbody>
                {filtered.map(({ execution, at, outcome, risk }) => (
                  <tr key={execution.id}>
                    <td><time dateTime={at}>{timeLabel.format(Date.parse(at))}</time></td>
                    <th scope="row">{execution.market} <small>{execution.source}</small></th>
                    <td className="capitalize">{execution.side}</td>
                    <td>{formatPrice(execution.entry)}</td><td>{formatPrice(execution.exit)}</td>
                    <td>{OUTCOMES.find(({ id }) => id === outcome)?.label}</td>
                    <td>{RISK.find(({ id }) => id === risk)?.label}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {!trades.length && <p className="ledger-empty">No trade records for this UTC day.</p>}
      {activity.length > 0 && (
        <details className="ledger-more" open>
          <summary>Activity timeline</summary>
          <ul className="ledger-day-activity">
            {activity.map((record) => (
              <li key={record.key}><time dateTime={record.at}>{timeLabel.format(Date.parse(record.at))}</time><span>{record.label}</span></li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function DailyBreakdown({ title, total, segments, filter, onFilter }: {
  title: string;
  total: number;
  segments: { id: string; label: string; tone: string; count: number }[];
  filter: string | null;
  onFilter: (id: string | null) => void;
}) {
  return (
    <div className="ledger-day-breakdown">
      <h3>{title}</h3>
      <div className="ledger-day-bar" aria-hidden="true">
        {segments.map((item) => item.count > 0 && (
          <span key={item.id} data-tone={item.tone} data-selected={filter === item.id}
            style={{ flexGrow: item.count / total }} />
        ))}
      </div>
      <div className="ledger-day-legend" role="group" aria-label={`Filter trades by ${title.toLowerCase()}`}>
        {segments.map(({ id, label, tone, count }) => (
          <button key={id} type="button" className="ledger-feedback-control" aria-pressed={filter === id}
            disabled={count === 0} onClick={() => onFilter(filter === id ? null : id)}>
            <i data-tone={tone} aria-hidden="true" />
            <span>{label}</span><strong>{count}</strong>
          </button>
        ))}
      </div>
    </div>
  );
}
