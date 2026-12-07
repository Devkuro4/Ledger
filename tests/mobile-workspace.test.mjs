import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('mobile order shortcuts select the requested direct-paper direction and reveal the ticket',()=>{
 const terminal=read('src/components/TerminalPage.tsx'),ticket=read('src/components/DirectPaperTicket.tsx');
 assert.match(terminal,/openMobileOrder\('long'\)/);assert.match(terminal,/openMobileOrder\('short'\)/);
 assert.match(terminal,/setMobileDirection\(side\); setOrderRevision/);assert.match(terminal,/initialSide=\{mobileDirection\}/);
 assert.match(ticket,/useState<Side>\(initialSide\)/);
 assert.match(terminal,/jumpTo\('Trade ticket', ticketSection.current\)/);
});
test('guide can reveal mobile panels and waits for actual paper position transitions',()=>{
 const tour=read('src/components/WorkspaceOnboarding.tsx'),terminal=read('src/components/TerminalPage.tsx');
 assert.match(tour,/ledger:guide-terminal/);assert.match(terminal,/ledger:guide-terminal/);
 assert.match(tour,/positions\.find\(p => !baseline\.current\.has\(p\.id\)\)/);
 assert.match(tour,/p\.id === positionId && p\.status === 'closed'/);
 assert.match(tour,/onReview\('Mirror', positionId\)/);
 assert.match(tour,/onboarding-journey/);
});
test('responsive stylesheet keeps action bar above shared nav and preserves financial colors',()=>{
 const css=read('src/components/mobile-workspace.css');
 assert.match(read('src/main.tsx'),/mobile-workspace\.css/);
 assert.match(css,/\.mobile-order-actions\{[^}]*bottom:var\(--mobile-nav-height\)/);
 assert.match(css,/\.mobile-order-actions button\{background:var\(--order-color\)/);
 assert.match(css,/\.ledger-position-scroll\{max-height:58dvh;overflow-y:auto/);
 assert.match(read('src/styles.css'),/--trade-long: #22c55e; --trade-short: #ef4444/);
});
