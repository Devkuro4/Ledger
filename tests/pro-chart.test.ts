import test from 'node:test';import assert from 'node:assert/strict';import {sma,ema,fib,change,sizing} from '../src/pro-chart-model.ts';
test('moving averages require complete warmup',()=>{assert.deepEqual(sma([1,2,3,4],3),[null,null,2,3]);assert.deepEqual(ema([1,2,3,5],3),[null,null,2,3.5]);assert.deepEqual(sma([1],0),[null])});
test('Fibonacci works in both directions',()=>{assert.equal(fib(100,200)[3].price,150);assert.equal(fib(200,100)[0].price,200);assert.equal(fib(200,100).at(-1)?.price,100)});
test('measurement rejects invalid denominator',()=>{assert.equal(change(100,110),10);assert.equal(change(0,10),null)});
test('position estimates are directional and reject invalid levels',()=>{assert.deepEqual(sizing(100,95,110,2,2,'long'),{notional:200,margin:100,risk:10,reward:20,ratio:2});assert.equal(sizing(100,105,90,2,2,'short')?.ratio,2);assert.equal(sizing(100,105,110,2,2,'long'),null);assert.equal(sizing(100,95,110,2,0,'long'),null)});
import {replayWindow,replayChartWindow} from '../src/pro-chart-model.ts';
test('replay window is aligned, bounded and excludes future or overly long history',()=>{const w=replayWindow('2026-01-01T00:00:00Z','2026-01-01T01:00:00Z',Date.parse('2026-01-02'));assert.ok(w);assert.equal(w.start%w.seconds,0);assert.ok(w.end-w.start<=w.seconds*120);assert.equal(replayWindow('2026-01-02','2026-01-01'),null);assert.equal(replayWindow('2026-01-01','2027-01-01',Date.parse('2026-01-02')),null)});


test('trade chart covers normal executions and falls back to the entry for open or long trades', () => {
  const opened = '2026-01-01T00:00:30Z';
  const now = Date.parse('2026-06-01T14:00:00Z');
  const full = replayChartWindow(opened, '2026-01-01T00:25:00Z', now);
  assert.equal(full?.entryWindow, false);
  for (const closed of [undefined, '2026-05-31T20:00:00Z']) {
    const entry = replayChartWindow(opened, closed, now);
    assert.equal(entry?.entryWindow, true);
    assert.equal(entry?.interval, '1m');
    assert.equal(entry?.start, Date.parse('2025-12-31T23:55:00Z') / 1000);
    assert.equal(entry?.end, Date.parse('2026-01-01T00:06:00Z') / 1000);
  }
  assert.equal(replayChartWindow('2027-01-01', undefined, now), null);
});

test('a trade in the current minute uses only preceding completed candles', () => {
  const opened = '2026-06-01T14:00:05Z';
  const now = Date.parse('2026-06-01T14:00:30Z');
  const entry = replayChartWindow(opened, undefined, now);
  assert.equal(entry?.end, Date.parse('2026-06-01T14:00:00Z') / 1000);
  assert.equal(entry?.entryWindow, true);
});
