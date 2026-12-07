import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('interactive workspace tour is wired into App and AppShell without colliding with check-in modal', () => {
  const app = read('src/App.tsx');
  assert.match(app, /import \{ WorkspaceOnboarding \} from '\.\/components\/WorkspaceOnboarding'/);
  assert.match(app, /<WorkspaceOnboarding/);
  assert.match(app, /onNavigate=\{handlePage\}/);
  assert.match(app, /onOpenOnboarding=\{\(\) => setOnboardingOpen\(true\)\}/);
  assert.match(app, /open=\{checkInOpen && !walkthroughOpen && !onboardingOpen\}/);

  const shell = read('src/components/AppShell.tsx');
  assert.match(shell, /onOpenOnboarding/);
  assert.match(shell, /Workspace tour/);

  const onboarding = read('src/components/WorkspaceOnboarding.tsx');
  assert.match(onboarding, /const TOUR_STEPS: TourStep\[\]/);
  assert.match(onboarding, /ledger-tour-highlight/);
  assert.match(onboarding, /onNavigate\(step\.page\)/);
  assert.match(onboarding, /Skip tour/);
  assert.match(onboarding, /Try a practice trade/);
});
