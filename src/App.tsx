/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { LanternChatProvider } from './components/LanternChatSession';
import { TerminalLantern } from './components/TerminalLantern';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { authenticatedRequest, supabase } from './auth';
import { practicePlan, practiceGuard } from './practice-plan';
import { PreviewJournal, type AccountController } from './preview-journal';
import {
  appendPlan,
  availablePlans,
  cancelPlan,
  tradeMutation,
  type Journal,
  type Mutation,
  type TradeAction,
} from './account-transactions';
import { importExternal } from './intelligence';
import { initial, type Profile, type Workspace } from './workspace';
import { createPreviewSeed } from './preview-seed';
import type { Plan } from './engine';
import { freshPaper, type Paper } from './paper';
import { readSession, writeSession, sessionKey } from './paper-persistence';
import { freshGuard, updateGuard, migrateGuard } from './guard-model';
import { freshCommitment } from './commit-model';
import {
  decodeCoaching,
  decodeRecovery,
  decodeReviewSettings,
  defaultReviewSettings,
  editMatch,
  emptyRecovery,
} from './review-model';
import { changeLedger, getBehavior, recordTransitions, type LedgerAction } from './behavioral-ledger';
import { BehavioralJournal, BehavioralPrivacy } from './components/BehavioralJournal';
import { canonical } from './journal-sync';

import { LandingPage } from './components/LandingPage';
import { AppShell } from './components/AppShell';
import { ThemeToggle } from './components/ThemeToggle';
import { OverviewPage } from './components/OverviewPage';
import { TerminalPage } from './components/TerminalPage';
import { CommitPage } from './components/CommitPage';
import { GuardPage } from './components/GuardPage';
import { MirrorPage, ReplayPage } from './components/MirrorReplayPages';
import { LanternPage } from './components/LanternPage';
import { ProgressPage, EclipsePage } from './components/ProgressEclipsePages';
import {
  ConnectionsPage,
  PrivacyTrustPage,
  TrustCenterView,
} from './components/ConnectionsPrivacyPages';
import {
  PracticeWalkthrough,
  WALKTHROUGH_STEPS,
  type WalkthroughStepId,
} from './components/PracticeWalkthrough';
import { EmotionalCheckInModal } from './components/EmotionalCheckInModal';
import { WorkspaceOnboarding } from './components/WorkspaceOnboarding';

const PAGES = [
  'Home',
  'Trade',
  'Commit',
  'Guard',
  'Mirror',
  'Replay',
  'Lantern',
  'Progress',
  'Eclipse',
  'Connections',
  'Journal',
  'Privacy & Trust',
];

function pageSlug(page: string) {
  return page === 'Home' ? 'overview' : page === 'Privacy & Trust' ? 'privacy' : page.toLowerCase();
}

function pageFromLocation() {
  const slug = new URLSearchParams(window.location.search).get('page');
  return PAGES.find((page) => pageSlug(page) === slug) ?? 'Home';
}

const DEFAULT_SEED = createPreviewSeed();

function readLocalWorkspace(): Workspace {
  try {
    const raw = sessionStorage.getItem('ledger-preview');
    const saved: Workspace = raw ? JSON.parse(raw) : DEFAULT_SEED.workspace;
    if (!saved.guardState) {
      const defaults = freshGuard();
      const rules = { ...defaults.rules, ...saved.rules };
      if ((rules.mode as string) === 'strict') rules.mode = 'coach';
      saved.guardState = updateGuard(defaults, rules, 0, Date.now());
    }
    saved.guardState = migrateGuard(saved.guardState);
    saved.rules = saved.guardState.rules;
    return saved;
  } catch {
    return DEFAULT_SEED.workspace;
  }
}

function readLocalPaper(): Paper {
  try {
    const raw = sessionStorage.getItem('ledger-paper');
    return raw ? JSON.parse(raw) : DEFAULT_SEED.paper;
  } catch {
    return DEFAULT_SEED.paper;
  }
}

export default function App() {
  const [landing, setLanding] = useState(Boolean(supabase));
  const [paper, setPaper] = useState<Paper>(() =>
    supabase ? freshPaper() : readLocalPaper()
  );
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!supabase);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileLoadError, setProfileLoadError] = useState('');
  const [profileLoadAttempt, setProfileLoadAttempt] = useState(0);
  const activeUser = useRef<string | undefined>(undefined);
  const [loadedUser, setLoadedUser] = useState('');
  const [local, setLocal] = useState(!supabase);
  const [w, setW] = useState<Workspace>(() =>
    supabase ? initial() : readLocalWorkspace()
  );
  const [page, setPageState] = useState(pageFromLocation);
  const setPage = useCallback((destination: string) => {
    if (!PAGES.includes(destination)) return;
    const url = new URL(window.location.href);
    // Keep the Overview route explicit so links and refreshes return to the portfolio.
    url.searchParams.set('page', pageSlug(destination));
    if (url.href !== window.location.href) window.history.pushState(null, '', url);
    setPageState(destination);
  }, []);

  useEffect(() => {
    const restorePage = () => {
      setPageState(pageFromLocation());
      setNotice('');
    };
    window.addEventListener('popstate', restorePage);
    return () => window.removeEventListener('popstate', restorePage);
  }, []);
  const [preferredMarket, setPreferredMarket] = useState<string>('SOL-PERP');
  const [notice, setNotice] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signup, setSignup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [profile, setProfile] = useState<Profile>({
    display_name: '',
    trading_mode: 'both',
    experience: 'beginner',
    goal: '',
  });
  const [selected, setSelected] = useState('');
  const [reviewExecution, setReviewExecution] = useState('');
  const [walletAddress, setWalletAddress] = useState('');
  const [journalEpoch, setJournalEpoch] = useState(0);
  const [walkthroughOpen, setWalkthroughOpen] = useState(false);
  const [walkthroughStep, setWalkthroughStep] = useState(0);
  const [guardBlockedDemo, setGuardBlockedDemo] = useState(false);
  const [practicePlanId, setPracticePlanId] = useState('');
  const [practiceExecId, setPracticeExecId] = useState('');
  const [checkInOpen, setCheckInOpen] = useState(() => {
    try {
      return sessionStorage.getItem('ledger-entry-checkin-done') !== '1';
    } catch {
      return true;
    }
  });
  const dismissCheckIn = useCallback(() => {
    setCheckInOpen(false);
    try {
      sessionStorage.setItem('ledger-entry-checkin-done', '1');
    } catch {}
  }, []);
  const [onboardingOpen, setOnboardingOpen] = useState(() => {
    try {
      return localStorage.getItem('ledger-onboarding-done') !== '1';
    } catch {
      return true;
    }
  });
  const dismissOnboarding = useCallback(() => {
    setOnboardingOpen(false);
    try {
      localStorage.setItem('ledger-onboarding-done', '1');
    } catch {}
  }, []);
  const cloud = useRef<AccountController | null>(null);

  // Supabase auth session listener
  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (alive) {
        activeUser.current = data.session?.user.id;
        setSession(data.session);
        setReady(true);
        if (error) setNotice(error.message);
      }
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      activeUser.current = s?.user.id;
      if (event === 'SIGNED_OUT') {
        setSignup(false);
        setLanding(false);
      }
      setSession(s);
      setReady(true);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);

  // Persist local preview session
  useEffect(() => {
    if (local) {
      try {
        sessionStorage.setItem('ledger-preview', JSON.stringify(w));
        sessionStorage.setItem('ledger-paper', JSON.stringify(paper));
      } catch {
        setNotice('Browser storage unavailable; changes may be lost on reload.');
      }
    }
  }, [w, local, paper]);

  // Hydrate authenticated user profile & recovery session cache
  useEffect(() => {
    if (!session || local || !supabase) {
      setLoadedUser('');
      return;
    }
    let alive = true;
    setProfileLoading(true);
    setProfileLoadError('');
    setLoadedUser('');
    setW(initial());
    setPaper(freshPaper());
    const userId = session.user.id;
    const db = supabase;
    authenticatedRequest(async (token) => db
      .from('profiles')
      .select('display_name,trading_mode,experience,goal')
      .eq('user_id', userId)
      .maybeSingle()
      .setHeader('Authorization', `Bearer ${token}`), userId)
      .then(({ data, error, status }) => {
        if (!alive) return;
        if (error) {
          throw Error(status === 401 ? 'Your session expired. Please sign in again.' : error.message);
        }
        if (data) {
          let saved = null;
          try {
            saved = readSession(sessionStorage, session.user.id);
          } catch {
            setNotice(
              'Paper session backup could not be read. Restore your cloud journal if available.'
            );
          }
          setW({
            ...initial(),
            profile: data as Profile,
            ...(saved
              ? {
                  plans: saved.plans,
                  executions: saved.executions,
                  guardState: saved.guardState,
                  recovery: saved.recovery ?? emptyRecovery(),
                  coaching: saved.coaching,
                  reviewSettings: saved.reviewSettings,
                  rules: (saved.guardState ?? freshGuard()).rules,
                }
              : {}),
          });
          setPaper(saved?.paper ?? freshPaper());
        }
      })
      .catch((error: unknown) => {
        if (alive) setProfileLoadError(error instanceof Error ? error.message : String(error));
      })
      .finally(() => {
        if (!alive) return;
        setLoadedUser(userId);
        setProfileLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [session?.user.id, local, profileLoadAttempt]);

  // Write browser session backup for authenticated user
  useEffect(() => {
    if (
      local ||
      !session ||
      profileLoading ||
      loadedUser !== session.user.id ||
      !w.profile
    ) {
      return;
    }
    try {
      writeSession(sessionStorage, session.user.id, {
        plans: w.plans,
        executions: w.executions,
        paper,
        guardState: w.guardState,
        recovery: w.recovery,
        coaching: w.coaching,
        reviewSettings: w.reviewSettings,
      });
    } catch {
      setNotice('Browser backup unavailable; save the cloud journal before leaving.');
    }
  }, [w, paper, local, session?.user.id, loadedUser, profileLoading]);

  const run = async (fn: () => void | Promise<void>) => {
    setNotice('');
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const modeLabel = local
    ? 'Local preview · virtual funds only'
    : 'Cloud workspace · paper trading · virtual funds only';

  const saveProfile = (nextProfile: Profile = profile, beginPractice = false) =>
    run(async () => {
      if (
        !nextProfile.display_name.trim() ||
        nextProfile.display_name.length > 80 ||
        nextProfile.goal.length > 1000
      ) {
        throw Error('Enter a valid name and goal');
      }
      if (!local) {
        if (!session || !supabase) throw Error('Your session expired. Please sign in again.');
        const userId = session.user.id;
        const db = supabase;
        const { error, status } = await authenticatedRequest(async (token) => db
          .from('profiles')
          .upsert({ ...nextProfile, user_id: userId })
          .setHeader('Authorization', `Bearer ${token}`), userId);
        if (error) {
          throw Error(status === 401 ? 'Your session expired. Please sign in again.' : error.message);
        }
        if (activeUser.current !== userId) return;
      }
      setW((x) => ({ ...x, profile: nextProfile }));
      if (beginPractice) startPracticeGuide();
    });

  const signInAgain = () => run(async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) throw Error(error.message);
    setSignup(false);
    setLanding(false);
  });

  const sign = () =>
    run(async () => {
      if (!supabase) return;
      const { error } = signup
        ? await supabase.auth.signUp({ email, password })
        : await supabase.auth.signInWithPassword({ email, password });
      if (error) throw Error(error.message);
      if (signup) setNotice('Check your email for a confirmation link.');
    });

  const commit = async (change: Mutation): Promise<Journal> => {
    const id = crypto.randomUUID();
    const at = new Date().toISOString();
    const record: Mutation = (j) => recordTransitions(j, change(j), id, at);
    if (!local) {
      if (!cloud.current)
        throw Error('Account is connecting. Try again in a moment.');
      return cloud.current.commit(record);
    }
    const next = record({
      behavioral: w.behavioral,
      version: 1,
      plans: w.plans,
      executions: w.executions,
      paper,
      guardState: w.guardState,
      recovery: w.recovery,
      coaching: w.coaching,
      reviewSettings: w.reviewSettings,
    });
    setW((old) => ({
      ...old,
      behavioral: next.behavioral,
      plans: next.plans,
      executions: next.executions,
      guardState: next.guardState,
      recovery: next.recovery ?? emptyRecovery(),
      coaching: next.coaching,
      reviewSettings: next.reviewSettings,
      rules: (next.guardState ?? freshGuard()).rules,
    }));
    setPaper(next.paper);
    return next;
  };

  const savePlan = async (p: Plan) => {
    await commit((j) => appendPlan(j, p));
    setNotice(p.draft ? 'Draft saved.' : 'Plan committed. Original history retained.');
  };

  const recommit = async (p: Plan) => {
    const next = freshCommitment(
      p,
      crypto.randomUUID(),
      new Date().toISOString()
    );
    await commit((j) => appendPlan(j, next));
    return next.id;
  };

  const trade = async (action: TradeAction) => {
    const next = await commit((j) => tradeMutation(j, action));
    if (
      (action.type === 'open' || action.type === 'direct') &&
      next.guardState?.decisions.find((d) => d.id === action.id)?.outcome ===
        'blocked'
    ) {
      throw Error(
        'Guard rejected entry. Decision recorded. Review current warnings.'
      );
    }
  };

  const importTrades = async (input: unknown) => {
    let count = 0;
    await commit((j) => {
      const next = importExternal(
        { ...w, behavioral: j.behavioral, plans: j.plans, executions: j.executions },
        input
      );
      count = next.executions.length - j.executions.length;
      return { ...j, executions: next.executions };
    });
    return count;
  };

  const ledgerAction = async (action: LedgerAction) => {
    await commit(j => changeLedger(j, action));
  };

  const saveLanternCoaching = async (value: Workspace['coaching'], expected: Workspace['coaching'], expectedMemory?: string) => {
            await commit((j) => {
              if (value && canonical(getBehavior(j)) !== expectedMemory) {
                throw Error('Journal privacy or records changed during this review. Review consent and try again.');
              }
              if (canonical(j.coaching ?? null) !== canonical(expected ?? null)) {
                throw Error('Coaching cache changed; refresh and retry.');
              }
              return {
                ...j,
                coaching: value ? decodeCoaching(value) : undefined,
              };
            });
  };

  const handlePage = useCallback((destination: string) => {
    setSelected('');
    setPage(destination);
    setNotice('');
  }, [setPage]);

  const openExecution = (destination: 'Mirror' | 'Replay', id: string) => {
    setReviewExecution(id);
    handlePage(destination);
  };

  const startPracticeGuide = () => {
    setGuardBlockedDemo(false);
    setWalkthroughStep(0);
    setWalkthroughOpen(true);
    setPage('Commit');
    setNotice('');
  };

  const runWalkthroughStep = async (stepId: WalkthroughStepId) => {
    if (stepId === 'commit') {
      const id = crypto.randomUUID();
      await savePlan(practicePlan(id, Date.now()));
      setPracticePlanId(id);
      setPreferredMarket('SOL-PERP');
      setWalkthroughStep(1);
      setPage('Guard');
      return;
    }
    if (stepId === 'guard') {
      if (!guardBlockedDemo) {
        if (practiceGuard().allowed) throw Error("Practice Guard failed to flag the oversized entry.");
        setGuardBlockedDemo(true);
        setPage('Guard');
        return;
      }
      setWalkthroughStep(2);
      setPage('Trade');
      return;
    }
    if (stepId === 'trade') {
      const existingValid =
        practicePlanId &&
        availablePlans(w.plans, paper, Date.now(), w.executions).some((p) => p.id === practicePlanId);
      const planId = existingValid ? practicePlanId : crypto.randomUUID();
      const newPlan = existingValid ? null : practicePlan(planId, Date.now());
      if (newPlan) {
        setPracticePlanId(planId);
      }
      const execId = crypto.randomUUID();
      const openAt = new Date(Date.now() - 2000).toISOString();
      const closeAt = new Date(Date.now() - 500).toISOString();
      const saved = await commit((j) => {
        const base = newPlan ? appendPlan(j, newPlan) : j;
        const guard = base.guardState ?? freshGuard();
        const afterOpen = tradeMutation(base, {
          type: 'open',
          planId,
          id: execId,
          price: 150,
          at: openAt,
          rules: guard.rules,
          ack: true,
          recovery: false,
          guardVersion: guard.version,
          reviewedWarnings: [],
        });
        if (!afterOpen.paper.positions.some((p) => p.id === execId)) {
          return afterOpen;
        }
        return tradeMutation(afterOpen, {
          type: 'tick',
          market: 'SOL-PERP',
          positionId: execId,
          price: 147,
          at: closeAt,
        });
      });
      const blockedDecision = saved.guardState?.decisions.find((d) => d.id === execId && d.outcome === 'blocked');
      if (blockedDecision) {
        setNotice(`Guard blocked practice entry: ${blockedDecision.warnings.join('; ') || 'Rule cap reached.'}`);
        return;
      }
      if (!saved.executions.some((execution) => execution.id === execId && execution.exitEvidence === 'stop')) {
        throw Error('Practice trade did not reach its stop.');
      }
      setPracticeExecId(execId);
      setReviewExecution(execId);
      setNotice('Practice trade completed: 1.00 SOL entered at $150.00, stopped at $147.00 (−$3.00).');
      setWalkthroughStep(3);
      setPage('Mirror');
      return;
    }
    if (stepId === 'mirror') {
      setWalkthroughStep(4);
      if (practiceExecId) setReviewExecution(practiceExecId);
      setPage('Replay');
      return;
    }
    if (stepId === 'replay') {
      setWalkthroughStep(5);
      setPage('Lantern');
      return;
    }
    if (stepId === 'lantern') {
      setWalkthroughStep(6);
      setPage('Eclipse');
      return;
    }
    if (stepId === 'eclipse') {
      setWalkthroughStep(WALKTHROUGH_STEPS.length);
    }
  };

  const handleSignOut = () =>
    void run(async () => {
      if (session && supabase) {
        const { error } = await supabase.auth.signOut();
        if (error) throw Error(error.message);
      }
      if (session) {
        sessionStorage.removeItem(sessionKey(session.user.id));
        sessionStorage.removeItem(`ledger-cloud-baseline:${session.user.id}`);
      }
      setLoadedUser('');
      sessionStorage.removeItem('ledger-preview');
      sessionStorage.removeItem('ledger-paper');
      setW(initial());
      setPaper(freshPaper());
      setProfile({
        display_name: '',
        trading_mode: 'both',
        experience: 'beginner',
        goal: '',
      });
      setSelected('');
      setReviewExecution('');
      setLocal(!supabase);
      try {
        sessionStorage.removeItem('ledger-entry-checkin-done');
      } catch {}
      setCheckInOpen(true);
      setLanding(true);
      setPage('Home');
    });

  // Public Trust Center standalone route
  if (typeof window !== 'undefined' && window.location.pathname === '/trust') {
    return <TrustCenterView />;
  }

  // Session Hydration Gate
  if (
    !ready ||
    (!local && session && (profileLoading || loadedUser !== session.user.id))
  ) {
    return (
      <div className="ledger-entry min-h-screen bg-[var(--bg)] text-[var(--fg)] flex items-center justify-center p-6">
        <div className="border border-[var(--border)] bg-[var(--bg-elevated)] px-8 py-6 text-center space-y-2">
          <div className="font-bold tracking-tight">LEDGER</div>
          <div className="font-mono text-xs text-[var(--muted)]">
            Loading workspace session…
          </div>
        </div>
      </div>
    );
  }

  // Landing Page (shown when requested or on initial entry in cloud mode)
  if (landing && !session) {
    return (
      <LandingPage
        onStart={() => {
          if (supabase) {
            setSignup(true);
            setLocal(false);
          } else {
            setLocal(true);
          }
          setLanding(false);
        }}
        onLogin={() => {
          if (supabase) {
            setSignup(false);
            setLocal(false);
          } else {
            setLocal(true);
          }
          setLanding(false);
        }}
        onPreview={() => {
          if (!w.profile) {
            setW(DEFAULT_SEED.workspace);
            setPaper(DEFAULT_SEED.paper);
          }
          setLocal(true);
          setLanding(false);
        }}
        onPractice={() => {
          if (!w.profile) {
            setW(DEFAULT_SEED.workspace);
            setPaper(DEFAULT_SEED.paper);
          }
          dismissOnboarding();
          setLocal(true);
          setLanding(false);
          startPracticeGuide();
        }}
      />
    );
  }

  // Auth Gate (when Supabase is configured)
  if (!local && !session) {
    return (
      <div className="ledger-entry min-h-screen bg-[var(--bg)] text-[var(--fg)] flex items-center justify-center p-6">
        <section className="w-full max-w-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
            <button
              type="button"
              onClick={() => setLanding(true)}
              className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Home
            </button>
            <ThemeToggle compact />
          </div>

          <div>
            <div className="font-bold text-sm tracking-tight">LEDGER</div>
            <div className="font-mono text-[11px] tracking-[0.16em] text-[var(--muted)]">
              YOU VS. YOU.
            </div>
            <h1 className="mt-4 text-2xl font-bold tracking-tight">
              {signup ? 'Create workspace account' : 'Sign in to LEDGER'}
            </h1>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sign();
            }}
            className="space-y-4 text-xs"
          >
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--muted)]">Email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-3 py-2.5"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--muted)]">
                Password (min 8 chars)
              </span>
              <input
                type="password"
                minLength={8}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-3 py-2.5"
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 bg-[var(--accent)] text-[var(--accent-fg)] font-medium disabled:opacity-40 cursor-pointer"
            >
              {signup ? 'Create account' : 'Sign in'}
            </button>
          </form>

          {notice && (
            <p
              role="status"
              className="border border-[var(--border)] bg-[var(--bg)] p-2.5 font-mono text-[11px] text-[var(--fg)]"
            >
              {notice}
            </p>
          )}

          <div className="border-t border-[var(--border)] pt-4 flex flex-col gap-2 text-xs">
            <button
              type="button"
              onClick={() => setSignup((s) => !s)}
              className="py-2 border border-[var(--border)] text-[var(--fg)] hover:border-[var(--border-strong)] cursor-pointer"
            >
              {signup ? 'Already registered? Sign in' : 'Need an account? Sign up'}
            </button>
            <button
              type="button"
              onClick={() => {
                setW(initial());
                setLocal(true);
              }}
              className="py-2 text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
            >
              Explore local preview without an account
            </button>
          </div>
        </section>
      </div>
    );
  }

  if (!local && session && profileLoadError) {
    return (
      <div className="ledger-entry min-h-screen flex items-center justify-center p-6">
        <section className="w-full max-w-md border border-[var(--border)] bg-[var(--bg-elevated)] p-6 space-y-4">
          <h1 className="text-xl font-bold">Couldn’t load your profile</h1>
          <p role="status" className="text-sm">{notice || profileLoadError}</p>
          <div className="flex flex-wrap gap-4 text-sm">
            <button type="button" className="underline" disabled={busy} onClick={() => setProfileLoadAttempt((attempt) => attempt + 1)}>
              Try again
            </button>
            <button type="button" className="underline" disabled={busy} onClick={() => void signInAgain()}>
              Sign in again
            </button>
          </div>
        </section>
      </div>
    );
  }

  // Onboarding Profile Gate (shown also before entering local preview)
  if (!w.profile) {
    return (
      <div className="ledger-entry min-h-screen bg-[var(--bg)] text-[var(--fg)] flex items-center justify-center p-6">
        <section className="w-full max-w-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
            <div className="flex items-center gap-3">
              {!session && (
                <button
                  type="button"
                  onClick={() => setLanding(true)}
                  className="inline-flex items-center gap-1 text-xs font-mono text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Home
                </button>
              )}
              <div>
                <div className="font-bold text-sm tracking-tight">LEDGER</div>
                <div className="font-mono text-[11px] tracking-[0.16em] text-[var(--muted)]">
                  YOU VS. YOU.
                </div>
              </div>
            </div>
            <ThemeToggle compact />
          </div>

          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--muted)]">
              01 / ONBOARDING
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight">
              Make it personal.
            </h1>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Configure how LEDGER frames your review workspace and behavioral commitments.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void saveProfile();
            }}
            className="space-y-4 text-xs"
          >
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--muted)]">Display name</span>
              <input
                required
                maxLength={80}
                value={profile.display_name}
                onChange={(e) =>
                  setProfile({ ...profile, display_name: e.target.value })
                }
                placeholder="Trader alias or name"
                className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-3 py-2.5"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] text-[var(--muted)]">
                  Trading preference
                </span>
                <select
                  value={profile.trading_mode}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      trading_mode: e.target.value as Profile['trading_mode'],
                    })
                  }
                  className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-3 py-2.5"
                >
                  <option value="both">Paper trading &amp; imported history</option>
                  <option value="native">Paper trading</option>
                  <option value="connected">Imported trading history</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] text-[var(--muted)]">Experience</span>
                <select
                  value={profile.experience}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      experience: e.target.value as Profile['experience'],
                    })
                  }
                  className="w-full border border-[var(--border-strong)] bg-[var(--bg)] px-3 py-2.5 capitalize"
                >
                  {(['beginner', 'intermediate', 'advanced'] as const).map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--muted)]">
                Primary improvement goal (optional)
              </span>
              <textarea
                rows={3}
                maxLength={1000}
                value={profile.goal}
                onChange={(e) => setProfile({ ...profile, goal: e.target.value })}
                placeholder="e.g., Honor committed stops without moving invalidation levels."
                className="w-full border border-[var(--border-strong)] bg-[var(--bg)] p-3"
              />
            </label>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="submit"
                disabled={busy}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 bg-[var(--accent)] text-[var(--accent-fg)] font-medium disabled:opacity-40 cursor-pointer"
              >
                Enter workspace <ArrowUpRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  void saveProfile({ ...profile, display_name: profile.display_name.trim() || 'Trader' }, true);
                }}
                className="py-2.5 px-4 border border-[var(--border-strong)] bg-[var(--bg)] text-[var(--fg)] font-medium hover:border-[var(--fg)] disabled:opacity-40 cursor-pointer text-xs"
              >
                Try a practice trade
              </button>
            </div>
          </form>

          {notice && (
            <p
              role="status"
              className="border border-[var(--border)] bg-[var(--bg)] p-2.5 font-mono text-[11px]"
            >
              {notice}
            </p>
          )}
          {notice && !local && session && (
            <button type="button" className="text-xs underline" disabled={busy} onClick={() => void signInAgain()}>
              Sign in again
            </button>
          )}
        </section>
      </div>
    );
  }

  return (
    <LanternChatProvider key={local ? "local-preview" : session?.user.id ?? "guest"} onOpenCommit={()=>setPage('Commit')}>
    <AppShell
      page={page}
      pages={PAGES}
      onPage={handlePage}
      name={w.profile.display_name}
      modeLabel={modeLabel}
      demo={w.plans.some(p => p.id === 'plan-sol-active')}
      notice={notice}
      onSignOut={handleSignOut}
      onOpenLanding={() => setLanding(true)}
      onStartPractice={startPracticeGuide}
      onOpenOnboarding={() => setOnboardingOpen(true)}
      onOpenCheckIn={() => setCheckInOpen(true)}
      isSignedIn={Boolean(session && !local)}
      recoveryActive={w.recovery.active}
      walkthrough={
        walkthroughOpen ? (
          <PracticeWalkthrough
            stepIndex={walkthroughStep}
            guardBlockedDemo={guardBlockedDemo}
            busy={busy}
            onRunStepAction={(id) => run(() => runWalkthroughStep(id))}
            onJumpStep={(idx) => {
              setWalkthroughStep(idx);
              const target = WALKTHROUGH_STEPS[idx];
              if (target) setPage(target.page);
            }}
            onClose={() => setWalkthroughOpen(false)}
          />
        ) : undefined
      }
    >
      {session && !local && (
        <PreviewJournal
          controller={cloud}
          visible={page === 'Privacy & Trust'}
          key={`${session.user.id}:${journalEpoch}`}
          userId={session.user.id}
          w={w}
          paper={paper}
          onRestore={(j) => {
            setW((old) => ({
              ...old,
              behavioral: j.behavioral,
              plans: j.plans,
              executions: j.executions,
              guardState: j.guardState,
              recovery: j.recovery ?? emptyRecovery(),
              coaching: j.coaching,
              reviewSettings: j.reviewSettings,
              rules: (j.guardState ?? freshGuard()).rules,
            }));
            setPaper(j.paper);
          }}
        />
      )}

      {page === 'Home' && (
        <OverviewPage
          w={w}
          paper={paper}
          onPage={handlePage}
          onSelectMarket={(m) => { setSelected(''); setPreferredMarket(m); }}
          onReview={(id) => openExecution('Mirror', id)}
          onStartPractice={startPracticeGuide}
        />
      )}

      {page === 'Trade' && (
        <TerminalPage
          book={paper}
          plans={w.plans}
          executions={w.executions}
          rules={(w.guardState ?? freshGuard()).rules}
          guardVersion={w.guardState?.version ?? 0}
          recovery={w.recovery.active}
          onAction={trade}
          onRecommit={recommit}
          onNewPlan={() => handlePage('Commit')}
          preferredPlan={selected}
          initialMarket={preferredMarket}
          onLantern={() => handlePage('Lantern')}
          renderLantern={(context) => <TerminalLantern w={w} paper={paper} signedIn={Boolean(session && !local)} onSave={saveLanternCoaching} context={context} onOpenLantern={() => handlePage('Lantern')} />}
          onReplay={(id) => openExecution('Replay', id)}
        />
      )}

      {page === 'Commit' && (
        <CommitPage
          plans={w.plans}
          executions={w.executions}
          paper={paper}
          busy={busy}
          onSave={savePlan}
          onCancel={async (id) => {
            await commit((j) => cancelPlan(j, id, new Date().toISOString()));
            setNotice('Plan cancelled.');
          }}
          onTrade={(id) => {
            const plan = w.plans.find((item) => item.id === id);
            if (plan) setPreferredMarket(plan.market);
            setSelected(id);
            setPage('Trade');
            setNotice('');
          }}
        />
      )}

      {page === 'Guard' && (
        <GuardPage
          state={w.guardState ?? freshGuard()}
          equity={paper.equity}
          busy={busy}
          onOpenTrade={() => handlePage('Trade')}
          onSave={async (r, version) => {
            setBusy(true);
            try {
              await commit((j) => ({
                ...j,
                guardState: updateGuard(
                  j.guardState ?? freshGuard(),
                  r,
                  version,
                  Date.now()
                ),
              }));
              setNotice('Guard constitution saved.');
            } finally {
              setBusy(false);
            }
          }}
        />
      )}

      {page === 'Mirror' && (
        <MirrorPage
          w={w}
          initialExecution={reviewExecution}
          onSelectExecution={setReviewExecution}
          onInspectReplay={(id) => openExecution('Replay', id)}
          onOpenLantern={() => handlePage('Lantern')}
          onSaveTolerance={async (value, expected) => {
            await commit((j) => {
              if (
                (j.reviewSettings ?? defaultReviewSettings()).tolerancePct !==
                expected
              ) {
                throw Error(
                  'Review tolerance changed on another device. Refresh before saving.'
                );
              }
              return {
                ...j,
                reviewSettings: decodeReviewSettings({ tolerancePct: value }),
              };
            });
          }}
          onEditMatch={async (id, next, reason, expected) => {
            await commit((j) => ({
              ...j,
              executions: editMatch(
                j.executions,
                j.plans,
                id,
                next,
                reason,
                new Date().toISOString(),
                expected
              ),
            }));
          }}
          onGoConnections={() => handlePage('Connections')}
        />
      )}

      {page === 'Replay' && (
        <ReplayPage
          w={w}
          initialExecution={reviewExecution}
          onSelectExecution={setReviewExecution}
          onReview={(id) => openExecution('Mirror', id)}
          paper={paper}
          onEditMatch={async (id, next, reason, expected) => {
            await commit((j) => ({
              ...j,
              executions: editMatch(
                j.executions,
                j.plans,
                id,
                next,
                reason,
                new Date().toISOString(),
                expected
              ),
            }));
          }}
          onGoConnections={() => handlePage('Connections')}
        />
      )}

      {page === 'Lantern' && (
        <LanternPage
          w={w}
          paper={paper}
          signedIn={Boolean(session && !local)}
          onSaveCoaching={saveLanternCoaching}
        />
      )}

      {page === 'Journal' && (
        <BehavioralJournal journal={{ version: 1, ...w, paper }} workspace={w} onAction={ledgerAction}
          onReplay={(id) => openExecution('Replay', id)}
          onConnections={() => handlePage('Connections')} />
      )}

      {page === 'Progress' && <ProgressPage w={w} paper={paper} />}

      {page === 'Eclipse' && (
        <EclipsePage
          w={w}
          paper={paper}
          onOpenCommit={() => handlePage('Commit')}
          onReturnWorkspace={() => handlePage('Home')}
          signedIn={Boolean(session && !local)}
          onSaveCoaching={saveLanternCoaching}
          onJournal={() => handlePage('Journal')}
          onSaveRecovery={async (r, expected) => {
            await commit((j) => {
              const prior = j.recovery ?? emptyRecovery();
              if (canonical(prior) !== canonical(expected)) {
                throw Error(
                  'Recovery changed on another device. Review and retry.'
                );
              }
              return { ...j, recovery: decodeRecovery(r) };
            });
          }}
        />
      )}

      {page === 'Connections' && (
        <ConnectionsPage
          w={w}
          onImport={importTrades}
          onOpenJournal={() => handlePage('Journal')}
          walletAddress={walletAddress}
          onWalletAddress={setWalletAddress}
        />
      )}

      {page === 'Privacy & Trust' && (
        <div className="space-y-5">
          <header className="ledger-overview-heading"><h1>Privacy &amp; Trust</h1></header>
          <BehavioralPrivacy journal={w} onAction={ledgerAction} signedIn={Boolean(session && !local)} />
          <PrivacyTrustPage
            w={w}
            paper={paper}
            local={local}
            hasSession={Boolean(session)}
            userId={session?.user.id}
            onClearPreview={() => {
              setJournalEpoch((x) => x + 1);
              setW({ ...initial(), profile: w.profile });
              setPaper(freshPaper());
              sessionStorage.removeItem('ledger-preview');
              sessionStorage.removeItem('ledger-paper');
              if (session) sessionStorage.removeItem(sessionKey(session.user.id));
              setNotice('Preview records cleared.');
            }}
            onDeleteProfile={() =>
              run(async () => {
                if (!session || !supabase) return;
                const { error } = await supabase
                  .from('profiles')
                  .delete()
                  .eq('user_id', session.user.id);
                if (error) throw Error(error.message);
                setW((old) => ({ ...old, profile: null }));
                setNotice('Onboarding profile deleted. Auth account remains.');
              })
            }
          />
        </div>
      )}
    </AppShell>
    <WorkspaceOnboarding
      open={onboardingOpen && !walkthroughOpen}
      profile={w.profile}
      rules={(w.guardState ?? freshGuard()).rules}
      isLocal={local}
      busy={busy}
      onClose={dismissOnboarding}
      onSavePreferences={async (nextName, nextGoal, nextRules) => {
        const currentProfile = w.profile;
        if (currentProfile && (nextName !== currentProfile.display_name || nextGoal !== currentProfile.goal)) {
          const updatedProfile: Profile = {
            ...currentProfile,
            display_name: nextName,
            goal: nextGoal,
          };
          if (!local && session && supabase) {
            const userId = session.user.id;
            const db = supabase;
            const { error, status } = await authenticatedRequest(async (token) => db
              .from('profiles')
              .upsert({ ...updatedProfile, user_id: userId })
              .setHeader('Authorization', `Bearer ${token}`), userId);
            if (error) {
              throw Error(status === 401 ? 'Your session expired. Please sign in again.' : error.message);
            }
          }
          setW((old) => ({ ...old, profile: updatedProfile }));
        }
        const currentGuard = w.guardState ?? freshGuard();
        if (
          nextRules.mode !== currentGuard.rules.mode ||
          nextRules.maxRiskPct !== currentGuard.rules.maxRiskPct ||
          nextRules.maxLeverage !== currentGuard.rules.maxLeverage
        ) {
          await commit((j) => ({
            ...j,
            guardState: updateGuard(
              j.guardState ?? freshGuard(),
              nextRules,
              (j.guardState ?? freshGuard()).version,
              Date.now()
            ),
          }));
        }
      }}
      onStartPractice={startPracticeGuide}
      onOpenCommit={() => handlePage('Commit')}
    />
    <EmotionalCheckInModal
      open={checkInOpen && !walkthroughOpen && !onboardingOpen}
      displayName={w.profile.display_name}
      todayCount={
        getBehavior(w).checkIns.filter((c) => c.at.slice(0, 10) === new Date().toISOString().slice(0, 10)).length
      }
      onClose={dismissCheckIn}
      onSubmit={async (value) => {
        await ledgerAction({
          type: 'check-in',
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          value,
        });
        dismissCheckIn();
        setNotice('Emotional check-in saved to Journal.');
      }}
    />
    </LanternChatProvider>
  );
}
