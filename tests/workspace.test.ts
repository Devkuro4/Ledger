import {test} from 'node:test';import assert from 'node:assert/strict';import {initial,addPlan,importSample,reports,summary,validRules,check} from '../src/workspace.ts';import type {Plan} from '../src/engine.ts';
const plan:Plan={id:'p1',accountId:'preview',market:'SOL-PERP',side:'long',entry:150,stop:147,target:159,size:1,leverage:3,rationale:'Example',committedAt:'2026-12-01T10:00:00Z'};const date='2026-12-01T10:01:00Z';
test('empty dashboard has no score',()=>{assert.equal(summary(initial()).score,null)});
test('plan immutable append and duplicate prevention',()=>{const w=initial();const next=addPlan(w,plan);assert.equal(w.plans.length,0);assert.throws(()=>addPlan(next,plan));});
test('disciplined loss and profitable deviation',()=>{let w=addPlan(initial(),plan);w=importSample(w,plan,'adherent','e1',date);w=importSample(w,plan,'deviation','e2',date);assert.equal(reports(w)[0].result?.verdict,'adherent');assert.equal(reports(w)[1].result?.verdict,'deviation');assert.equal(summary(w).score,88);assert.equal(summary(w).adherent,1)});
test('duplicate sample import is idempotent',()=>{let w=addPlan(initial(),plan);w=importSample(w,plan,'adherent','e1',date);assert.equal(importSample(w,plan,'adherent','e1',date),w)});
test('invalid settings rejected',()=>{assert.equal(validRules({...initial().rules,maxTrades:2.5}),false);assert.equal(validRules({...initial().rules,maxRiskPct:101}),false)});
test('coach evaluates preview rules',()=>{const w=initial();const p={...plan,leverage:10};assert.equal(check(w,p,false).allowed,false);assert.equal(check(w,p,true).allowed,true)});
