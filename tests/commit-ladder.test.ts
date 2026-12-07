import {test} from 'node:test';
import assert from 'node:assert/strict';
import {commitmentLadder} from '../src/commit-ladder.ts';
import type {Plan} from '../src/engine.ts';
const plan:Plan={id:'ladder',accountId:'preview',market:'SOL-PERP',side:'long',entry:150,entryMin:150,entryMax:150,stop:147,target:159,size:1,leverage:3,rationale:'Test',committedAt:'2026-12-06T19:00:00Z'};
test('blank and partially entered prices keep three distinct schematic levels',()=>{
  for(const changes of [{entry:0,entryMin:0,entryMax:0,stop:0,target:0},{stop:0},{target:0},{stop:150},{entryMin:0},{entry:NaN}]){
    const g=commitmentLadder({...plan,...changes});assert.equal(g.valid,false);assert.ok(g.targetY<g.entryY&&g.entryY<g.stopY);
  }
});
test('valid long retains original price geometry',()=>{assert.deepEqual(commitmentLadder(plan),{valid:true,targetY:36,entryY:261,stopY:336});});
test('short geometry is correctly reversed and extreme prices remain separated',()=>{
 const short=commitmentLadder({...plan,side:'short',stop:159,target:147});assert.ok(short.stopY<short.entryY&&short.entryY<short.targetY);assert.equal(short.valid,true);
 const extreme=commitmentLadder({...plan,stop:149.999,target:1000});assert.ok(extreme.stopY-extreme.entryY>=52);
 const empty=commitmentLadder({...plan,side:'short',entry:0,entryMin:0,entryMax:0,stop:0,target:0});assert.equal(empty.valid,false);assert.ok(empty.stopY<empty.entryY&&empty.entryY<empty.targetY);
});
