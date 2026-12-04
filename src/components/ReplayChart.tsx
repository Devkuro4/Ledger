import React, { useEffect, useState } from 'react';
import { apiPost } from '../api';
import type { Execution, Plan } from '../engine';
import { replayChartWindow } from '../pro-chart-model';
import { planLevels, priceScale, type VisualEvent } from '../visual-model';

type Candle = { time: number; open: number; high: number; low: number; close: number };
type ReplayRange = NonNullable<ReturnType<typeof replayChartWindow>>;
type CandleResult = { status: 'loading' | 'failed' } | { status: 'ready'; candles: Candle[] };

const PAPER_MARKETS = new Set(['SOL-PERP', 'BTC-PERP', 'ETH-PERP']);
const priceFormatter = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 7 });
const timestamp = (value: number) => new Date(value * 1000).toLocaleString(undefined, {
  month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
});

function isCandle(value: unknown): value is Candle {
  if (!value || typeof value !== 'object') return false;
  const candle = value as Candle;
  return [candle.time, candle.open, candle.high, candle.low, candle.close].every(Number.isFinite)
    && candle.low > 0 && candle.low <= Math.min(candle.open, candle.close)
    && candle.high >= Math.max(candle.open, candle.close);
}

export function ReplayChart({ execution, plan, events, cursor, onSelect }: {
  execution: Execution;
  plan?: Plan;
  events: VisualEvent[];
  cursor: number;
  onSelect: (index: number) => void;
}) {
  const [now, setNow] = useState(Date.now);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<CandleResult>({ status: 'loading' });
  const [inspection, setInspection] = useState<{ cursor: number; index: number } | null>(null);
  const [follow, setFollow] = useState(false);
  const eligible = execution.source === 'simulation' && PAPER_MARKETS.has(execution.market);
  const range = eligible ? replayChartWindow(execution.openedAt, execution.closedAt, now) : null;
  const { start, end, interval } = range ?? {};

  useEffect(() => {
    if (start === undefined || end === undefined || interval === undefined) return;
    let current = true;
    setResult({ status: 'loading' });
    setInspection(null);
    void apiPost('/api/market/candles', { market: execution.market, interval, start, end })
      .then((response) => {
        if (!current) return;
        const rows: unknown[] = Array.isArray(response?.candles) ? response.candles : [];
        const candles = rows.filter(isCandle).filter(({ time }) => time >= start && time < end)
          .sort((a, b) => a.time - b.time);
        setResult(candles.length ? { status: 'ready', candles } : { status: 'failed' });
      })
      .catch(() => {
        if (current) setResult({ status: 'failed' });
      });
    return () => { current = false; };
  }, [execution.market, start, end, interval, revision]);

  const eventTime = Date.parse(events[cursor]?.at ?? execution.openedAt) / 1000;
  const candleData = range && result.status === 'ready' ? result.candles : null;
  const fills = events.flatMap((event, index) =>
    typeof event.price === 'number' && Number.isFinite(event.price) && event.price > 0
      ? [{ ...event, price: event.price, time: Date.parse(event.at) / 1000, index }]
      : []
  );

  return (
    <section className="ledger-detail-panel ledger-chart-panel space-y-4" aria-label="Trade chart">
      <div className="ledger-panel-heading">
        <div>
          <h2>{eligible ? 'Chart at the trade' : 'Recorded execution prices'}</h2>
          <p>{eligible ? `${execution.market.replace('-PERP', ' / USD')} · Coinbase spot reference` : execution.market}</p>
        </div>
        {range && candleData && (
          <button
            type="button"
            aria-pressed={follow}
            className="ledger-button ledger-feedback-control"
            onClick={() => {
              setFollow(!follow);
              setInspection(null);
            }}
          >
            Follow timeline
          </button>
        )}
      </div>

      {range && candleData ? (
        <HistoricalPlot
          candles={candleData}
          range={range}
          openedAt={Date.parse(execution.openedAt) / 1000}
          plan={plan}
          fills={fills}
          cursor={cursor}
          eventTime={eventTime}
          follow={follow}
          inspectedIndex={inspection?.cursor === cursor ? inspection.index : null}
          onInspect={(index) => setInspection(index === null ? null : { cursor, index })}
          onSelect={onSelect}
        />
      ) : (
        <>
          {range && result.status === 'loading' ? (
            <div role="status" className="ledger-chart-placeholder">Loading the historical chart…</div>
          ) : (
            <>
              <div className="ledger-chart-message">
                <span role="status">
                  {!eligible
                    ? 'A historical feed is unavailable for this execution source.'
                    : range ? 'Historical candles are unavailable for this time window.' : 'No completed candle window is available yet.'}
                </span>
                {eligible && (
                  <button className="ledger-button" type="button" onClick={() => {
                    setResult({ status: 'loading' });
                    setNow(Date.now());
                    setRevision((value) => value + 1);
                  }}>Retry chart</button>
                )}
              </div>
              <RecordedPlot fills={fills} cursor={cursor} onSelect={onSelect} />
            </>
          )}
        </>
      )}
    </section>
  );
}

type Fill = VisualEvent & { price: number; time: number; index: number };

function HistoricalPlot({
  candles, range, openedAt, plan, fills, cursor, eventTime, follow, inspectedIndex, onInspect, onSelect,
}: {
  candles: Candle[];
  range: ReplayRange;
  openedAt: number;
  plan?: Plan;
  fills: Fill[];
  cursor: number;
  eventTime: number;
  follow: boolean;
  inspectedIndex: number | null;
  onInspect: (index: number | null) => void;
  onSelect: (index: number) => void;
}) {
  const chartEnd = Math.max(openedAt, range.end);
  const inWindow = fills.filter((fill) => fill.time >= range.start && fill.time <= chartEnd);
  const levels = plan && planLevels(plan);
  const guides = levels ? [{ label: 'Stop', price: levels.stop }, { label: 'Target', price: levels.target }] : [];
  const scale = priceScale([...candles.flatMap((candle) => [candle.low, candle.high]), ...inWindow.map((fill) => fill.price)])!;
  const visibleGuides = guides.filter(({ price }) => price > scale.lo && price < scale.hi);
  const followsEvent = follow && Number.isFinite(eventTime) && eventTime >= range.start && eventTime <= chartEnd;
  const visible = followsEvent ? candles.filter(({ time }) => time + range.seconds <= eventTime) : candles;
  const nearest = (followsEvent || (eventTime >= range.start && eventTime <= chartEnd))
    ? visible.findIndex(({ time }) => eventTime >= time && eventTime < time + range.seconds)
    : -1;
  const activeIndex = Math.min(inspectedIndex ?? (nearest >= 0 ? nearest : visible.length - 1), visible.length - 1);
  const candle = visible[activeIndex];
  const left = 58;
  const right = 650;
  const x = (time: number) => left + (right - left) * (time - range.start) / (chartEnd - range.start);
  const y = (price: number) => 18 + 198 * (scale.hi - price) / (scale.hi - scale.lo);
  const width = Math.max(.8, (x(range.start + range.seconds) - left) * .68);

  return (
    <>
      <svg className="ledger-candle-plot" viewBox="0 0 670 246" role="img" aria-label="Historical candlestick chart with trade entry and exit markers">
        {[0, .25, .5, .75, 1].map((fraction) => {
          const price = scale.hi - (scale.hi - scale.lo) * fraction;
          return (
            <g key={fraction}>
              <text x="50" y={y(price) + 4} textAnchor="end" className="ledger-chart-axis">{priceFormatter.format(price)}</text>
              <line x1={left} x2={right} y1={y(price)} y2={y(price)} stroke="var(--border)" />
            </g>
          );
        })}
        {visibleGuides.map(({ label, price }) => (
          <g key={label}>
            <line x1={left} x2={right} y1={y(price)} y2={y(price)} stroke="var(--muted)" strokeDasharray="4 5" />
            <text x={right - 4} y={y(price) - 4} textAnchor="end" className="ledger-chart-axis">{label}</text>
          </g>
        ))}
        {candle && (
          <line x1={x(candle.time + range.seconds / 2)} x2={x(candle.time + range.seconds / 2)}
            y1="18" y2="216" stroke="var(--muted)" strokeDasharray="2 4" />
        )}
        {visible.map((bar, index) => {
          const center = x(bar.time + range.seconds / 2);
          const color = bar.close >= bar.open ? 'var(--chart-bull)' : 'var(--chart-bear)';
          return (
            <g key={bar.time} onPointerMove={() => onInspect(index)} onClick={() => onInspect(index)}>
              <rect x={center - width / 2} y="18" width={width} height="198" fill="transparent" />
              <line x1={center} x2={center} y1={y(bar.high)} y2={y(bar.low)} stroke={color} />
              <rect x={center - width / 2} y={Math.min(y(bar.open), y(bar.close))}
                width={width} height={Math.max(1, Math.abs(y(bar.open) - y(bar.close)))} fill={color} />
            </g>
          );
        })}
        {inWindow.filter((fill) => !followsEvent || fill.time <= eventTime).map((fill) => (
          <g key={fill.index} className="ledger-plot-point" onClick={() => {
            onInspect(null);
            onSelect(fill.index);
          }}>
            <line x1={x(fill.time)} x2={x(fill.time)} y1={y(fill.price)} y2="216"
              stroke={fill.index === cursor ? 'var(--ledger-chart-focus)' : 'var(--muted)'} strokeDasharray="2 4" />
            <circle cx={x(fill.time)} cy={y(fill.price)} r={fill.index === cursor ? 9 : 7}
              fill={fill.index === cursor ? 'var(--ledger-chart-focus)' : 'var(--fg)'} />
            <text x={x(fill.time)} y={y(fill.price) + 3} textAnchor="middle" fill="var(--bg)" fontSize="9" fontWeight="700">
              {fill.label.endsWith('entry') ? 'E' : fill.label.endsWith('exit') ? 'X' : 'R'}
            </text>
            <title>{fill.label} · {timestamp(fill.time)} · {priceFormatter.format(fill.price)}</title>
          </g>
        ))}
        <text x={left} y="236" className="ledger-chart-axis">{timestamp(range.start)}</text>
        <text x={right} y="236" textAnchor="end" className="ledger-chart-axis">{timestamp(chartEnd)}</text>
      </svg>
      <div className="ledger-chart-caption">
        <span>{range.interval} candles · Local time{range.entryWindow ? ' · Entry window' : ''}</span>
        <span>E Entry · R Reduction · X Exit</span>
      </div>
      {candle && (
        <div className="ledger-candle-inspector">
          <label className="text-xs">
            <span>{timestamp(candle.time)}</span>
            <input type="range" min={0} max={visible.length - 1} value={activeIndex}
              onChange={(event) => onInspect(Number(event.target.value))}
              aria-label="Inspect historical candle" aria-valuetext={timestamp(candle.time)} />
          </label>
          <dl>
            {(['open', 'high', 'low', 'close'] as const).map((field) => (
              <div key={field}><dt className="capitalize">{field}</dt><dd>{priceFormatter.format(candle[field])}</dd></div>
            ))}
          </dl>
        </div>
      )}
      {followsEvent && !visible.length && <p className="text-xs text-[var(--muted)]">No completed candles before this event.</p>}
    </>
  );
}

function RecordedPlot({ fills, cursor, onSelect }: { fills: Fill[]; cursor: number; onSelect: (index: number) => void }) {
  const scale = priceScale(fills.map(({ price }) => price));
  if (!scale) return <p className="ledger-empty">No recorded prices for this execution.</p>;
  const first = fills[0].time;
  const duration = fills[fills.length - 1].time - first;
  const x = (time: number, index: number) => 64 + 428 * (duration > 0 ? (time - first) / duration : index / Math.max(1, fills.length - 1));
  const y = (price: number) => 20 + 160 * (scale.hi - price) / (scale.hi - scale.lo);

  return (
    <svg viewBox="0 0 510 200" className="ledger-replay-plot" role="img" aria-label="Recorded execution prices by time">
      {[scale.hi, (scale.hi + scale.lo) / 2, scale.lo].map((price) => (
        <g key={price}>
          <text x="54" y={y(price) + 4} textAnchor="end" className="ledger-chart-axis">{priceFormatter.format(price)}</text>
          <line x1="64" x2="493" y1={y(price)} y2={y(price)} stroke="var(--border-strong)" />
        </g>
      ))}
      {fills.map((fill, position) => (
        <circle key={fill.index} cx={x(fill.time, position)} cy={y(fill.price)}
          r={fill.index === cursor ? 7 : 4} fill={fill.index === cursor ? 'var(--ledger-chart-focus)' : 'var(--muted)'}
          className="ledger-plot-point" onClick={() => onSelect(fill.index)}>
          <title>{fill.label} · {priceFormatter.format(fill.price)}</title>
        </circle>
      ))}
    </svg>
  );
}
