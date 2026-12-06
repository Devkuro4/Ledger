import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('market watch is visible above portfolio and retains real quote and route',()=>{
 const s=read('src/components/OverviewPage.tsx');
 assert.ok(s.indexOf('className="calm-markets"')<s.indexOf('className="calm-performance"'));
 assert.match(s,/freshQuote\(live.quotes\[id\],live.now\)/);
 assert.match(s,/onClick=\{\(\) => openMarket\(id\)\}/);
 assert.doesNotMatch(s,/<details className="calm-markets"/);
});
test('market routing discards stale preferred plan and selects matching market',()=>{
 assert.match(read('src/App.tsx'),/onSelectMarket=\{\(m\) => \{ setSelected\(''\); setPreferredMarket\(m\); \}\}/);
 assert.match(read('src/components/TerminalPage.tsx'),/committedSimPlans.find\(p => p.market === market\)/);
});
test('new Journal archive keeps search, exports, audited corrections and Replay links',()=>{
 const s=read('src/components/BehavioralJournal.tsx');
 for(const marker of ['journal-tabs','journal-row','Export CSV','Export JSON','Export Excel','Include private records','<Correction','Open in Replay','Calendar report']) assert.ok(s.includes(marker),marker);
});
test('chat remains consent-gated and is accessible on both coaching pages',()=>{
 const chat=read('src/components/LanternConversation.tsx');
 assert.match(chat,/!consent\|\|!question.trim\(\)/);
 assert.match(chat,/history:turns.slice\(-3\)/);
 assert.match(chat,/Save to Journal/);
 assert.match(chat,/onSubmit=\{ask\}/);
 for(const file of ['LanternPage','ProgressEclipsePages']) assert.match(read('src/components/'+file+'.tsx'),/<LanternConversation/);
});
