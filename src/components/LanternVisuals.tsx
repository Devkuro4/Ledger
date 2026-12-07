import React from 'react';
import {
  sanitizeLanternProse,
  inferVisualTopics,
  type LanternTelemetry,
  type VisualTopic,
} from '../lantern-evidence';

export { sanitizeLanternProse, inferVisualTopics, type VisualTopic };

const numFmt = new Intl.NumberFormat(undefined, { maximumFractionDigits: 4 });
const usdFmt = new Intl.NumberFormat(undefined, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function fmtUsdSigned(v: number | null) {
  if (v === null || !Number.isFinite(v)) return '—';
  const abs = usdFmt.format(Math.abs(v));
  return v > 0 ? `+$${abs}` : v < 0 ? `−$${abs}` : `$${abs}`;
}

function fmtDuration(sec: number | null) {
  if (sec === null || !Number.isFinite(sec)) return '—';
  if (sec < 60) return `${sec}s`;
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  if (mins < 60) return rem ? `${mins}m ${rem}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remM = mins % 60;
  return remM ? `${hrs}h ${remM}m` : `${hrs}h`;
}

type InlineSegment = { text: string; strong: boolean };

function parseInlineBold(line: string): InlineSegment[] {
  const cleanedLine = line.replace(/`([^`]*)`/g, '$1');
  const out: InlineSegment[] = [];
  const pattern = /\*\*([^*]+)\*\*/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(cleanedLine)) !== null) {
    if (match.index > last) {
      out.push({ text: cleanedLine.slice(last, match.index).replace(/\*/g, ''), strong: false });
    }
    out.push({ text: match[1].replace(/\*/g, ''), strong: true });
    last = match.index + match[0].length;
  }
  if (last < cleanedLine.length) {
    out.push({ text: cleanedLine.slice(last).replace(/\*/g, ''), strong: false });
  }
  return out;
}

function renderInlineSegments(line: string) {
  const labelMatch = line.match(/^([A-Za-z][A-Za-z0-9 /&\-]{1,28}:)\s+(.+)$/);
  if (labelMatch && !line.includes('**')) {
    return (
      <>
        <strong className="font-semibold text-[var(--cx-text)]">{labelMatch[1].replace(/\*/g, '')} </strong>
        <span>{labelMatch[2].replace(/\*/g, '')}</span>
      </>
    );
  }
  const segs = parseInlineBold(line);
  return segs.map((s, idx) =>
    s.strong ? (
      <strong key={idx} className="font-semibold text-[var(--cx-text)]">
        {s.text}
      </strong>
    ) : (
      <React.Fragment key={idx}>{s.text}</React.Fragment>
    )
  );
}

export function LanternFormattedText({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: Array<
    | { kind: 'heading'; content: string }
    | { kind: 'list'; items: string[] }
    | { kind: 'para'; content: string }
  > = [];

  let listBuffer: string[] = [];
  let paraBuffer: string[] = [];

  const flushList = () => {
    if (listBuffer.length) {
      blocks.push({ kind: 'list', items: listBuffer });
      listBuffer = [];
    }
  };
  const flushPara = () => {
    if (paraBuffer.length) {
      blocks.push({ kind: 'para', content: paraBuffer.join(' ') });
      paraBuffer = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      flushPara();
      continue;
    }
    const headingMatch = line.match(/^#{1,6}\s+(.+)$/);
    if (headingMatch) {
      flushList();
      flushPara();
      blocks.push({ kind: 'heading', content: headingMatch[1].replace(/\*/g, '') });
      continue;
    }
    const bulletMatch = line.match(/^(?:[-•*]|\d+\.)\s+(.+)$/);
    if (bulletMatch) {
      flushPara();
      listBuffer.push(bulletMatch[1]);
      continue;
    }
    flushList();
    paraBuffer.push(line);
  }
  flushList();
  flushPara();

  if (!blocks.length) return null;

  return (
    <div className="lantern-prose space-y-2 text-[13px] leading-relaxed text-[var(--cx-text)]">
      {blocks.map((block, index) => {
        if (block.kind === 'heading') {
          return (
            <div key={index} className="cx-k pt-1 text-[11px] font-semibold">
              {block.content}
            </div>
          );
        }
        if (block.kind === 'list') {
          return (
            <ul key={index} className="space-y-1.5 pl-4 list-disc marker:text-[var(--cx-muted)]">
              {block.items.map((item, idx) => (
                <li key={idx}>{renderInlineSegments(item)}</li>
              ))}
            </ul>
          );
        }
        return <p key={index}>{renderInlineSegments(block.content)}</p>;
      })}
    </div>
  );
}

function OpenPositionLadder({ telemetry }: { telemetry: LanternTelemetry }) {
  const positions = telemetry.openTrades.slice(0, 4);
  if (!positions.length) {
    return (
      <div className="lantern-vis-empty">
        No open positions right now. Open trades will appear here with Stop, Entry, and Target levels.
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="cx-k">Open positions ({telemetry.openCount})</span>
        <span className="cx-m text-[var(--cx-muted)]">
          Notional ${usdFmt.format(telemetry.openNotional)} · Margin ${usdFmt.format(telemetry.openMarginReserved)}
        </span>
      </div>
      <div className="divide-y divide-[var(--cx-line)] border-y border-[var(--cx-line)]">
        {positions.map((pos, i) => {
          const hasStop = pos.stop > 0;
          const hasTarget = pos.target > 0;
          const prices = [pos.entry, ...(hasStop ? [pos.stop] : []), ...(hasTarget ? [pos.target] : [])];
          const minP = Math.min(...prices);
          const maxP = Math.max(...prices);
          const span = maxP - minP || pos.entry * 0.04 || 1;
          const padMin = minP - span * 0.14;
          const padMax = maxP + span * 0.14;
          const toX = (p: number) => 12 + ((p - padMin) / (padMax - padMin || 1)) * 276;

          const stopPct = hasStop ? Math.abs((pos.entry - pos.stop) / pos.entry) * 100 : null;
          const targetPct = hasTarget ? Math.abs((pos.target - pos.entry) / pos.entry) * 100 : null;

          return (
            <div key={`${pos.market}-${pos.openedAt}-${i}`} className="py-2.5 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-semibold">{pos.market}</span>
                  <span
                    className={`cx-m uppercase text-[10px] font-semibold ${
                      pos.side === 'long' ? 'text-[var(--fin-up)]' : 'text-[var(--fin-down)]'
                    }`}
                  >
                    {pos.side} {pos.leverage}×
                  </span>
                  <span className="cx-m text-[11px] text-[var(--cx-muted)]">
                    Size {numFmt.format(pos.size)}
                  </span>
                </div>
                <div className="cx-m text-[11px] text-[var(--cx-muted)]">
                  Entry ${numFmt.format(pos.entry)}
                  {hasStop ? ` · SL $${numFmt.format(pos.stop)} (−${stopPct!.toFixed(1)}%)` : ' · No stop'}
                  {hasTarget ? ` · TP $${numFmt.format(pos.target)} (+${targetPct!.toFixed(1)}%)` : ''}
                </div>
              </div>
              <svg
                viewBox="0 0 300 32"
                className="w-full h-7 overflow-visible"
                role="img"
                aria-label={`${pos.market} ${pos.side} price ladder`}
              >
                <line x1="12" y1="16" x2="288" y2="16" stroke="var(--cx-line)" strokeWidth="2" />
                {hasStop && (
                  <line
                    x1={toX(Math.min(pos.stop, pos.entry))}
                    y1="16"
                    x2={toX(Math.max(pos.stop, pos.entry))}
                    y2="16"
                    stroke="var(--fin-down)"
                    strokeOpacity="0.6"
                    strokeWidth="3"
                  />
                )}
                {hasTarget && (
                  <line
                    x1={toX(Math.min(pos.target, pos.entry))}
                    y1="16"
                    x2={toX(Math.max(pos.target, pos.entry))}
                    y2="16"
                    stroke="var(--fin-up)"
                    strokeOpacity="0.7"
                    strokeWidth="3"
                  />
                )}
                {hasStop && (
                  <g transform={`translate(${toX(pos.stop)}, 16)`}>
                    <circle r="4" fill="var(--fin-down)" />
                    <text y="13" textAnchor="middle" fontSize="8" fill="var(--cx-muted)">
                      SL
                    </text>
                  </g>
                )}
                <g transform={`translate(${toX(pos.entry)}, 16)`}>
                  <circle r="4.5" fill="var(--cx-text)" />
                  <text y="-7" textAnchor="middle" fontSize="8" fill="var(--cx-text)">
                    Entry
                  </text>
                </g>
                {hasTarget && (
                  <g transform={`translate(${toX(pos.target)}, 16)`}>
                    <circle r="4" fill="var(--fin-up)" />
                    <text y="13" textAnchor="middle" fontSize="8" fill="var(--cx-muted)">
                      TP
                    </text>
                  </g>
                )}
              </svg>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ClosedTradesChart({ telemetry }: { telemetry: LanternTelemetry }) {
  const recent = telemetry.closedTrades.slice(0, 8).reverse();
  if (!recent.length) {
    return (
      <div className="lantern-vis-empty">
        No closed trades recorded yet. Closed entries, exits, and P&amp;L bars will appear here automatically.
      </div>
    );
  }

  const pnls = recent.map((t) => t.pnl ?? 0);
  const maxAbs = Math.max(1, ...pnls.map((v) => Math.abs(v)));
  const width = 320;
  const height = 84;
  const zeroY = height / 2;
  const barSlot = (width - 24) / recent.length;
  const barW = Math.min(26, Math.max(8, barSlot * 0.62));

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="cx-k">Closed trades ({telemetry.closedCount})</span>
        <span className="cx-m text-[var(--cx-muted)]">
          {telemetry.wins}W · {telemetry.losses}L
          {telemetry.winRatePct !== null ? ` (${telemetry.winRatePct}%)` : ''} · Net {fmtUsdSigned(telemetry.totalPnl)}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-24"
        role="img"
        aria-label="Recent closed trades profit and loss bars"
      >
        <line x1="12" y1={zeroY} x2={width - 12} y2={zeroY} stroke="var(--cx-line)" strokeDasharray="3 3" />
        {recent.map((trade, idx) => {
          const val = trade.pnl ?? 0;
          const barH = Math.max(3, (Math.abs(val) / maxAbs) * (zeroY - 14));
          const x = 12 + idx * barSlot + (barSlot - barW) / 2;
          const y = val >= 0 ? zeroY - barH : zeroY;
          const fill =
            val > 0 ? 'var(--fin-up)' : val < 0 ? 'var(--fin-down)' : 'var(--cx-muted)';
          return (
            <g key={`${trade.market}-${trade.openedAt}-${idx}`}>
              <rect x={x} y={y} width={barW} height={barH} rx="2" fill={fill} fillOpacity="0.88" />
              <text
                x={x + barW / 2}
                y={height - 2}
                textAnchor="middle"
                fontSize="8"
                fill="var(--cx-muted)"
              >
                {trade.market.replace('-PERP', '')}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="divide-y divide-[var(--cx-line)] border-y border-[var(--cx-line)] text-[11px]">
        {recent
          .slice()
          .reverse()
          .slice(0, 5)
          .map((t, idx) => (
            <div
              key={`${t.market}-${t.closedAt ?? t.openedAt}-${idx}`}
              className="py-1.5 grid grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)_auto] items-center gap-2"
            >
              <div className="truncate">
                <span className="font-semibold">{t.market}</span>{' '}
                <span className="uppercase text-[10px] text-[var(--cx-muted)]">
                  {t.side} · {t.exitEvidence}
                </span>
              </div>
              <div className="cx-m text-[var(--cx-muted)] truncate">
                ${numFmt.format(t.entry)} → {t.exit !== null ? `$${numFmt.format(t.exit)}` : '—'} ·{' '}
                {fmtDuration(t.durationSec)}
              </div>
              <div
                className={`cx-m font-semibold text-right ${
                  (t.pnl ?? 0) > 0
                    ? 'text-[var(--fin-up)]'
                    : (t.pnl ?? 0) < 0
                      ? 'text-[var(--fin-down)]'
                      : 'text-[var(--cx-muted)]'
                }`}
              >
                {fmtUsdSigned(t.pnl)}
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}

function BehaviorVisual({ telemetry }: { telemetry: LanternTelemetry }) {
  const b = telemetry.behavior;
  const gauges = [
    { label: 'Stress', value: b.avgStress, tone: b.avgStress !== null && b.avgStress >= 7 ? 'var(--fin-warn)' : 'var(--cx-text)' },
    { label: 'Energy', value: b.avgEnergy, tone: b.avgEnergy !== null && b.avgEnergy <= 3 ? 'var(--fin-warn)' : 'var(--fin-up)' },
    { label: 'Confidence', value: b.avgConfidence, tone: 'var(--cx-text)' },
  ];

  const signals = [
    { label: 'Rapid re-entries (<15m)', value: b.rapidReentries, denom: b.lossOpportunities },
    { label: 'Larger size after loss', value: b.largerAfterLoss, denom: b.comparableAfterLoss },
    { label: 'Leverage over plan', value: b.leverageExceeded, denom: telemetry.closedCount },
    { label: 'Guard rule warnings', value: b.violations, denom: telemetry.closedCount },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="cx-k">Mindset &amp; behavior profile</span>
        <span className="cx-m text-[var(--cx-muted)]">
          {b.totalCheckIns} check-in{b.totalCheckIns === 1 ? '' : 's'} · {b.sessionsCount} session
          {b.sessionsCount === 1 ? '' : 's'}
        </span>
      </div>

      {b.totalCheckIns > 0 ? (
        <svg
          viewBox="0 0 320 74"
          className="w-full h-20"
          role="img"
          aria-label="Mindset check-in averages for Stress, Energy, and Confidence"
        >
          {gauges.map((g, i) => {
            const y = 14 + i * 22;
            const pct = g.value !== null ? Math.max(0, Math.min(100, (g.value / 10) * 100)) : 0;
            return (
              <g key={g.label} transform={`translate(0, ${y})`}>
                <text x="0" y="0" fontSize="10" fill="var(--cx-muted)">
                  {g.label}
                </text>
                <rect x="78" y="-8" width="196" height="8" rx="4" fill="var(--cx-line)" />
                <rect
                  x="78"
                  y="-8"
                  width={(196 * pct) / 100}
                  height="8"
                  rx="4"
                  fill={g.tone}
                />
                <text x="282" y="0" fontSize="10" fill="var(--cx-text)" fontWeight="600">
                  {g.value !== null ? `${g.value}/10` : '—'}
                </text>
              </g>
            );
          })}
        </svg>
      ) : (
        <div className="lantern-vis-empty">
          No mindset check-ins logged yet. Completing the check-in modal plots Stress, Energy, and Confidence here.
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 text-[11px]">
        {signals.map((s) => (
          <div
            key={s.label}
            className="border border-[var(--cx-line)] px-2.5 py-2 flex items-center justify-between gap-2"
          >
            <span className="text-[var(--cx-muted)] truncate">{s.label}</span>
            <span
              className={`cx-m font-semibold ${
                s.value > 0 ? 'text-[var(--fin-warn)]' : 'text-[var(--cx-text)]'
              }`}
            >
              {s.denom > 0 ? `${s.value}/${s.denom}` : s.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function AdherenceVisual({ telemetry }: { telemetry: LanternTelemetry }) {
  const score = telemetry.overallScore ?? 0;
  const r = 28;
  const circ = 2 * Math.PI * r;
  const dash = telemetry.overallScore !== null ? (score / 100) * circ : 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="cx-k">Plan adherence breakdown</span>
        <span className="cx-m text-[var(--cx-muted)]">
          Streak {telemetry.streak} (best {telemetry.bestStreak})
        </span>
      </div>

      <div className="grid grid-cols-[76px_minmax(0,1fr)] gap-4 items-center">
        <svg viewBox="0 0 74 74" className="w-[74px] h-[74px]" role="img" aria-label="Adherence score ring">
          <circle cx="37" cy="37" r={r} fill="none" stroke="var(--cx-line)" strokeWidth="6" />
          <circle
            cx="37"
            cy="37"
            r={r}
            fill="none"
            stroke="var(--cx-text)"
            strokeWidth="6"
            strokeDasharray={`${dash} ${circ}`}
            strokeLinecap="round"
            transform="rotate(-90 37 37)"
          />
          <text x="37" y="41" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--cx-text)">
            {telemetry.overallScore === null ? '—' : `${telemetry.overallScore}%`}
          </text>
        </svg>

        <div className="space-y-2">
          {telemetry.dimensions.map((d) => {
            const pct = d.score ?? 0;
            const weak = d.score !== null && d.score < 65;
            return (
              <div key={d.name} className="grid grid-cols-[62px_minmax(0,1fr)_36px] items-center gap-2 text-[11px]">
                <span className="text-[var(--cx-muted)]">{d.name}</span>
                <div className="h-2 bg-[var(--cx-line)] rounded-sm overflow-hidden">
                  <div
                    className="h-full transition-all"
                    style={{
                      width: `${pct}%`,
                      background: weak ? 'var(--fin-warn)' : 'var(--cx-text)',
                    }}
                  />
                </div>
                <span className="cx-m text-right font-semibold">
                  {d.score === null ? '—' : `${d.score}%`}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function LanternVisualPanel({
  telemetry,
  topics,
}: {
  telemetry: LanternTelemetry;
  topics: VisualTopic[];
}) {
  if (!topics.length) return null;
  return (
    <div className="lantern-vis-card space-y-4">
      {topics.includes('trades') && (
        <div className="space-y-4">
          <OpenPositionLadder telemetry={telemetry} />
          <ClosedTradesChart telemetry={telemetry} />
        </div>
      )}
      {topics.includes('behavior') && <BehaviorVisual telemetry={telemetry} />}
      {topics.includes('adherence') && <AdherenceVisual telemetry={telemetry} />}
    </div>
  );
}
