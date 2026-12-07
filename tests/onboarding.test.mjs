import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('workspace onboarding is integrated in flow with current paper data',()=>{
 const app=read('src/App.tsx');const i=app.indexOf('<WorkspaceOnboarding');assert.ok(i>=0&&i<app.indexOf('</AppShell>'));
 const props=app.slice(i,app.indexOf('/>',i));for(const prop of ['page={page}','positions={paper.positions}','onReview={openExecution}','onNavigate={handlePage}'])assert.ok(props.includes(prop));
 const tour=read('src/components/WorkspaceOnboarding.tsx');assert.match(tour,/positions = EMPTY_POSITIONS/);assert.match(tour,/ledger-tour-highlight/);assert.match(tour,/setInteracted\(true\)/);assert.match(tour,/p\.status === 'closed'/);assert.match(tour,/Skip tour/);
});
test('automatic exits use the workspace shared feed rather than terminal-only state',()=>{const app=read('src/App.tsx');assert.match(app,/const exitFeed = useLivePrices\(\)/);assert.match(app,/pendingPaperExits\(paper, exitFeed\.quotes/);assert.match(app,/commit\(j => applyPaperExits\(j, ticks\)\)/);});
