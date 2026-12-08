import test from 'node:test';
import assert from 'node:assert/strict';
import {addPlan,initial,summary} from '../src/workspace.ts';
import type {Execution,Plan} from '../src/engine.ts';
const p:Plan={id:'p',accountId:'a',market:'SOL-PERP',side:'long',entry:100,stop:95,target:110,size:1,leverage:2,rationale:'test',committedAt:'2026-12-01T10:00:00Z'};
const e:Execution={id:'e',planId:'p',accountId:'a',market:'SOL-PERP',side:'long',entry:100,size:1,leverage:2,exit:103,exitEvidence:'manual',source:'simulation',openedAt:'2026-12-01T10:01:00Z',closedAt:'2026-12-01T10:02:00Z'};
test('manual close updates provisional score using known checks',()=>{const w=addPlan(initial(),p);assert.equal(summary(w).score,null);const s=summary({...w,executions:[e]});assert.equal(s.score,100);assert.equal(s.provisional,1);assert.equal(s.unresolved,1)});
test('unmatched external screenshot remains unassessed',()=>{const s=summary({...initial(),executions:[{...e,source:'snapshot',planId:undefined}]});assert.equal(s.score,null);assert.equal(s.unresolved,1)});
test('score recalculates when a subsequent closed trade has a deviation',()=>{const w=addPlan(initial(),p);const first={...w,executions:[e]};assert.equal(summary(first).score,100);const second={...first,executions:[e,{...e,id:'e2',entry:103}]};assert.ok(summary(second).score!<100);});
