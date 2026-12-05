import assert from 'node:assert/strict';
import test from 'node:test';
import {freshPaper, type Paper} from '../src/paper.ts';
import {balanceHistory,equityWindow} from '../src/components/overview-history.ts';

test('the week starts at the prior realized balance, including all fills in that week', () => {
  const now = Date.parse('2026-03-31T12:00:00Z');
  const paper = freshPaper();
  const position = {id:'p', entry:10, plan:{side:'long'}} as Paper['positions'][number];
  paper.positions.push(position);
  for (const [age, gain] of [[1, 3],[10, 5],[3, 2]]) {
    paper.events.push({position:'p', kind:'close', at:new Date(now-age*86400000).toISOString(),price:10+gain,size:1});
  }
  const history = balanceHistory(paper);
  const week = equityWindow(history,'1W',now,paper.equity+4);
  assert.deepEqual(week.map(p=>p.value),[995,997,1000,1004]);
  assert.equal(equityWindow(history,'All',now,null)[0].value,990);
});

test('short months clamp the day and empty history has no fabricated gains', () => {
  const now = new Date(2026,2,31,12).getTime();
  const window = equityWindow(balanceHistory(freshPaper()),'1M',now,null);
  assert.equal(new Date(window[0].time).getDate(),28);
  assert.equal(window[0].value,window.at(-1)?.value);
});
