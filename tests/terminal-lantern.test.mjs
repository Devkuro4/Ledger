import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {terminalSnapshot,conversation} from '../server/coach-conversation.mjs';
import {terminalCoachContext} from '../src/terminal-coach.ts';
const rules={mode:'coach',maxRiskPct:2,maxLeverage:5,maxTrades:3,maxDailyLossPct:5,requirePlan:true};
const plan={id:'private-plan',accountId:'private-account',market:'SOL-PERP',side:'long',entry:100,stop:95,target:110,size:2,leverage:3,rationale:'private notes',committedAt:'2026-12-06T10:00:00Z'};
const book={equity:1000,positions:[{status:'open',plan},{status:'closed',plan},{status:'open',plan:{...plan,market:'BTC-PERP'}}],events:[]};
test('terminal context uses current market and selected matching plan without private IDs',()=>{
 const ctx=terminalCoachContext('SOL-PERP',book,rules,false,plan,{allowed:true},'101');
 assert.equal(ctx.openPositions,1);assert.equal(ctx.plan.entry,101);assert.equal(ctx.guardStatus,'allowed');
 assert.equal(ctx.plan.id,undefined);assert.equal(ctx.plan.rationale,undefined);assert.deepEqual(terminalSnapshot(ctx),ctx);
 const other=terminalCoachContext('ETH-PERP',book,rules,true,plan,{allowed:true},'101');
 assert.equal(other.openPositions,0);assert.equal(other.plan,undefined);assert.equal(other.guardStatus,'not-evaluated');assert.equal(other.recoveryActive,true);
});
test('terminal snapshot is opt-in, bounded, and strips private or unsupported fields',()=>{
 const ctx=terminalCoachContext('SOL-PERP',book,rules,false,plan,{allowed:false},'');
 assert.throws(()=>conversation({question:'hello',terminal:ctx}));
 const result=conversation({consent:true,question:'hello',terminal:{...ctx,secret:'hidden',plan:{...ctx.plan,accountId:'hidden'}}});
 assert.equal(result.terminal.secret,undefined);assert.equal(result.terminal.plan.accountId,undefined);
 assert.throws(()=>terminalSnapshot({...ctx,source:'live'}));assert.throws(()=>terminalSnapshot({...ctx,openPositions:-1}));assert.throws(()=>terminalSnapshot({...ctx,plan:{...ctx.plan,size:Infinity}}));
});
test('all chat views share the workspace provider and the terminal coach cannot invoke trade actions',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const app=read('src/App.tsx'), mini=read('src/components/TerminalLantern.tsx'), chat=read('src/components/LanternConversation.tsx');
 assert.match(app,/<LanternChatProvider key=/);assert.match(app,/renderLantern=\{\(context\) => <TerminalLantern/);
 assert.match(mini,/<LanternConversation.*terminal=\{context\}/);assert.match(chat,/useLanternChatSession\(\)/);
 assert.match(chat,/voice\.recognitionAvailable/);assert.match(chat,/!voiceConsent/);assert.doesNotMatch(mini,/onAction|tradeMutation|apiPost/);
});
