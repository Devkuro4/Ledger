import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Connections exposes existing importer, read-only diagnostics and journal navigation',()=>{
 const s=read('src/components/ConnectionsPrivacyPages.tsx');
 for(const marker of ['<ExternalWatch onImport={onImport}', '<DevnetStatus address={walletAddress.trim()}', '<DevnetFeeReceipt/>','await onImport(parsed)','onClick={onOpenJournal}','importExternal(w, parsed)']) assert.ok(s.includes(marker),marker);
 assert.doesNotMatch(s,/Load format example/);
});
test('local watcher reports scope, freshness, source and account validation',()=>{
 const s=read('src/components/ExternalWatch.tsx');
 for(const marker of ['f.lastModified > 120000','x.source !== \'metatrader\'','x.accountId !== alias.trim()','window.clearInterval(timer)','await latest.current(records)','Leaving this source or page stops the watcher']) assert.ok(s.includes(marker),marker);
});
