import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { csvCell } from '../src/behavioral-ledger.ts';
import { rpcAllowed } from '../server/api.mjs';

test('privacy page CSV export neutralizes spreadsheet formula injection', () => {
  const src = readFileSync(new URL('../src/components/ConnectionsPrivacyPages.tsx', import.meta.url), 'utf8');
  assert.match(src, /import \{ csvCell \} from '\.\.\/behavioral-ledger'/);
  assert.doesNotMatch(src, /const csvCell = \(val: unknown\)/);
  assert.equal(csvCell('=cmd|"/C calc"!A0'), '"\'=cmd|""/C calc""!A0"');
  assert.equal(csvCell('  +SUM(A1:A2)'), '"\'  +SUM(A1:A2)"');
  assert.equal(csvCell('\t@evil'), '"\'\t@evil"');
});

test('server enforces strict RPC allowlist, Supabase HTTPS validation, and security headers', () => {
  const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  assert.match(server, /import \{ .*rpcAllowed.*validSignature.* \} from '\.\/server\/api\.mjs'/);
  assert.match(server, /validatedSupabaseOrigin/);
  assert.match(server, /X-Content-Type-Options', 'nosniff'/);
  assert.match(server, /Cache-Control', 'no-store'/);
  assert.match(server, /redirect: 'error'/);

  const arbitraryAddress = '11111111111111111111111111111111';
  assert.equal(rpcAllowed('getAccountInfo', [arbitraryAddress, { encoding: 'base64', commitment: 'confirmed' }]), false);
  assert.equal(rpcAllowed('getSignaturesForAddress', [arbitraryAddress, { limit: 1000, commitment: 'confirmed' }]), false);
});
