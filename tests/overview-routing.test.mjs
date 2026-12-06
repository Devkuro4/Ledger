import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
test('Overview is the first navigation destination and has its original label', () => {
  const shell = read('src/components/AppShell.tsx');
  assert.match(shell, /const PRIMARY_PAGES = \['Home',/);
  assert.match(shell, /Home: 'Overview'/);
  assert.doesNotMatch(shell, /Home: 'My discipline'/i);
});
test('overview URL selects the original Overview component and is explicit on navigation', () => {
  const app = read('src/App.tsx');
  assert.match(app, /page === 'Home' \? 'overview'/);
  assert.match(app, /\?\? 'Home'/);
  assert.match(app, /url\.searchParams\.set\('page', pageSlug\(destination\)\)/);
  assert.match(app, /page === 'Home' && \(\s*<OverviewPage/);
});
test('original portfolio content is retained', () => {
  const overview = read('src/components/OverviewPage.tsx');
  for (const text of ['Paper equity', 'Exposure', 'Active commitments', 'Recent executions']) assert.ok(overview.includes(text), text);
  assert.doesNotMatch(overview, /DisciplineHome|My discipline/i);
});
