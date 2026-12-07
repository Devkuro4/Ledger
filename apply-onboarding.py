from pathlib import Path
import shutil, sys
root=Path(sys.argv[1] if len(sys.argv)>1 else '.').resolve()
patch=Path(__file__).resolve().parent
app=root/'src/App.tsx'
s=app.read_text(encoding='utf-8')
old='''    <WorkspaceOnboarding
      open={onboardingOpen && !walkthroughOpen}
      busy={busy}
      onClose={dismissOnboarding}
      onNavigate={handlePage}
      onStartPractice={startPracticeGuide}
    />'''
new='''        ) : onboardingOpen ? (
          <WorkspaceOnboarding
            open={onboardingOpen && !walkthroughOpen}
            busy={busy}
            page={page}
            positions={paper.positions}
            onClose={dismissOnboarding}
            onNavigate={handlePage}
            onReview={openExecution}
            onStartPractice={startPracticeGuide}
          />
        ) : undefined'''
anchor='''        ) : undefined
      }
    >'''
assert s.count(old)==1 and s.count(anchor)==1, 'App.tsx has changed; no files written. Apply manually.'
# Preserve existing onboarding tests and modal exclusion. Mount in the existing in-flow walkthrough slot.
s=s.replace(old,'').replace(anchor,new+'\n      }\n    >')
for p in ['WorkspaceOnboarding.tsx','workspace-onboarding.css']:
    assert (root/'src/components'/p).is_file(), p
app.write_text(s,encoding='utf-8')
for p in ['WorkspaceOnboarding.tsx','workspace-onboarding.css']:
    shutil.copyfile(patch/'src/components'/p,root/'src/components'/p)
print('Onboarding patch applied. Review git diff and run tests/build.')
