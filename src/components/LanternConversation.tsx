import React, { useMemo, useRef, useState, useEffect } from 'react';
import { ArrowUp, History, SquarePen, Sparkles, Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import './lantern-conversation.css';
import { chatPlan } from '../chat-plan';
import { apiPost } from '../api';
import { canonical } from '../journal-sync';
import { getBehavior } from '../behavioral-ledger';
import { saveCoaching, type Coaching, behavior } from '../review-model';
import { coachingPayload } from '../intelligence';
import type { Workspace } from '../workspace';
import type { Paper } from '../paper';
import { collectLanternTelemetry, buildCoachTradeSnapshot } from '../lantern-evidence';
import {
  LanternFormattedText,
  LanternVisualPanel,
  inferVisualTopics,
  sanitizeLanternProse,
} from './LanternVisuals';
import { useLanternChatSession } from './LanternChatSession';
import { useLanternVoice } from './useLanternVoice';
import type { TerminalCoachContext } from '../terminal-coach';

export function LanternConversation({
  w,
  paper,
  signedIn,
  onSave,
  recovery = false,
  terminal,
}: {
  recovery?: boolean;
  terminal?: TerminalCoachContext;
  w: Workspace;
  paper?: Paper;
  signedIn: boolean;
  onSave: (
    value: Coaching | undefined,
    expected: Coaching | undefined,
    expectedMemory?: string
  ) => Promise<void>;
}) {
  const {
    setDraft,
    onOpenCommit,
    question,
    Q,
    turns,
    T,
    consent,
    C,
    persist,
    P,
    busy,
    B,
    status,
    S,
    lock,
    alive,
  } = useLanternChatSession();
  const end = useRef<HTMLDivElement>(null);
  const [voiceConsent, V] = useState(false);
  const voice = useLanternVoice(
    (text) => Q((old) => [old.trim(), text].filter(Boolean).join(' ').slice(0, 700)),
    S
  );

  const telemetry = useMemo(() => collectLanternTelemetry(w, paper), [w, paper]);

  useEffect(() => {
    if (turns.length) end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [turns.length]);

  const saved = [w.coaching, ...(w.coaching?.previous ?? [])]
    .filter((c): c is Coaching => !!c)
    .filter((c) => c.key.startsWith('conversation:'))
    .slice(0, 3)
    .reverse()
    .flatMap((c) => {
      const n = Number(c.key.split(':').at(-1));
      if (!Number.isInteger(n) || n < 1 || n > 700 || !c.text.startsWith('Question: ')) return [];
      const qText = c.text.slice(10, 10 + n);
      const separator = '\nLantern: ';
      if (c.text.slice(10 + n, 10 + n + separator.length) !== separator) return [];
      return [{ question: qText, answer: sanitizeLanternProse(c.text.slice(10 + n + separator.length)) }];
    });

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    if (lock.current || !consent || !question.trim() || question.length > 700) return;
    voice.stopMic();
    lock.current = true;
    B(true);
    S('');
    const q = question.trim();
    const parsed = !recovery ? chatPlan(q) : null;
    if (parsed) {
      const previous = turns.filter((t) => t.plan).at(-1)?.plan;
      const plan = { ...previous, ...parsed };
      T((old) => [
        ...old,
        {
          question: q,
          answer:
            'I have prepared an editable draft from your stated levels. Review all fields in Commit before saving. No order has been placed.',
          plan,
        },
      ]);
      Q('');
      lock.current = false;
      B(false);
      return;
    }
    if (!consent) {
      lock.current = false;
      B(false);
      return;
    }
    const snapshot = canonical(getBehavior(w));
    try {
      const b = behavior(w);
      const openOrIncomplete =
        telemetry.openCount + w.executions.filter((ex) => !ex.closedAt && ex.exit === undefined).length;
      const evidence = {
        ...coachingPayload(w),
        openOrIncomplete,
        topic: 'overview',
        summary: {
          count: b.count,
          unmatched: b.unmatched,
          ambiguous: b.ambiguous,
          leverage: b.leverage,
          rapid: b.rapid,
          lossOpportunities: b.lossOpportunities,
          violations: b.violations,
          largerAfterLoss: b.largerAfterLoss,
          comparableAfterLoss: b.comparableAfterLoss,
        },
      };
      const tradeSnapshot = buildCoachTradeSnapshot(telemetry);
      const result = await apiPost(
        '/api/coach',
        {
          consent: true,
          includeMindset: signedIn && getBehavior(w).memory,
          evidence,
          tradeSnapshot,
          question: q,
          ...(terminal ? { terminal } : {}),
          history:turns.slice(-3).map((t) => ({
            question: t.question,
            answer: t.answer.slice(0, 350),
          })),
        },
        signedIn
      );
      if (!alive.current) return;
      if (typeof result.text !== 'string' || !result.text.trim()) {
        throw Error('No coaching response returned.');
      }
      const answer = sanitizeLanternProse(result.text.trim().slice(0, 7000));
      T((old) => [...old, { question: q, answer }]);
      Q('');
      if (persist) {
        try {
          await onSave(
            saveCoaching(w.coaching, {
              key: 'conversation:' + crypto.randomUUID() + ':' + q.length,
              at: new Date().toISOString(),
              text: `Question: ${q}\nLantern: ${answer}`,
            }),
            w.coaching,
            snapshot
          );
          S('Conversation turn saved privately in Journal.');
        } catch (err) {
          S(
            'Answer received, but not saved: ' +
              (err instanceof Error ? err.message : String(err))
          );
        }
      }
    } catch (err) {
      if (alive.current) S(err instanceof Error ? err.message : String(err));
    } finally {
      lock.current = false;
      if (alive.current) B(false);
    }
  }

  const promptOptions = terminal
    ? [
        'Review my open & closed trades',
        'Is this plan within my rules?',
        'How is my stress and recent behavior?',
      ]
    : recovery
      ? [
          'Help me reflect on my recent decisions.',
          'Show my behavior and recent trade exits.',
          'How can I reset after a loss?',
        ]
      : [
          'Show my open & closed trade performance',
          'How are my behavior and mindset check-ins?',
          'Where did my entries, sizing, or exits break rules?',
        ];

  return (
    <section
      className="lantern-chat"
      aria-label={recovery ? 'Eclipse conversation' : 'Lantern conversation'}
    >
      <header className="lantern-chat-header">
        <span className="lantern-chat-mark">
          <Sparkles size={17} />
        </span>
        <div className="min-w-0">
          <h2>{recovery ? 'Reflect with Lantern' : 'Lantern Coach'}</h2>
          <p className="cx-m">
            {telemetry.openCount} open · {telemetry.closedCount} closed · {telemetry.behavior.totalCheckIns} check-ins
          </p>
        </div>
        <div className="lantern-chat-actions">
          {saved.length > 0 && (
            <button
              type="button"
              disabled={busy}
              title="Resume recent saved turns"
              aria-label="Resume recent saved turns"
              onClick={() => {
                T(saved);
                S('Recent saved turns loaded. They will be shared only if you consent and ask another question.');
              }}
            >
              <History size={16} />
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            title="New conversation"
            aria-label="New conversation"
            onClick={() => {
              voice.stopMic();
              voice.stopSpeech();
              T([]);
              Q('');
              S('New conversation. Saved turns remain in Journal.');
            }}
          >
            <SquarePen size={16} />
          </button>
        </div>
      </header>

      <div className="lantern-chat-messages" role="log" aria-live="polite" aria-label="Conversation">
        {!turns.length && (
          <div className="lantern-chat-welcome">
            <Sparkles size={22} />
            <h3>{recovery ? 'Take a moment to reflect.' : 'Ask Lantern about your trades & habits'}</h3>
            <p>
              Grounded in your open positions, closed executions, adherence scores, and behavioral check-ins—with inline visual breakdowns.
            </p>
            <div className="lantern-chat-suggestions">
              {promptOptions.map((prompt) => (
                <button key={prompt} type="button" onClick={() => Q(prompt)} disabled={busy}>
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        {turns.map((t, i) => {
          const visualTopics = t.plan ? [] : inferVisualTopics(t.question, t.answer);
          return (
            <React.Fragment key={i}>
              <div className="lantern-chat-user">
                <span>You</span>
                <p>{t.question}</p>
              </div>
              <article className="lantern-chat-answer">
                <span className="lantern-chat-role">Lantern</span>
                <LanternFormattedText text={sanitizeLanternProse(t.answer)} />
                {visualTopics.length > 0 && (
                  <div className="mt-3">
                    <LanternVisualPanel telemetry={telemetry} topics={visualTopics} />
                  </div>
                )}
                {t.plan && !recovery && (
                  <button
                    type="button"
                    className="cx-pill cx-pill-btn mt-2"
                    onClick={() => {
                      setDraft(t.plan!);
                      onOpenCommit();
                    }}
                  >
                    Review in Commit
                  </button>
                )}
              </article>
            </React.Fragment>
          );
        })}

        {busy && (
          <div className="lantern-chat-answer" role="status">
            <span className="lantern-chat-role">Lantern</span>
            <p className="text-[var(--cx-muted)]">Reviewing open trades, closed executions, and behavior records…</p>
          </div>
        )}
        <div ref={end} />
      </div>

      <form className="lantern-chat-form" onSubmit={ask}>
        <div className="lantern-chat-composer">
          <textarea
            aria-label="Message Lantern"
            rows={2}
            maxLength={700}
            value={question}
            disabled={busy}
            onChange={(e) => Q(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder={
              recovery
                ? 'Talk through what happened…'
                : 'Ask about open/closed trades, P&L, stress, or rule adherence…'
            }
          />
          {terminal && voice.recognitionAvailable && (
            <button
              type="button"
              aria-label={voice.listening ? 'Stop microphone' : 'Dictate message'}
              title={voice.listening ? 'Stop microphone' : 'Dictate message'}
              disabled={busy || !voiceConsent}
              onClick={voice.mic}
            >
              {voice.listening ? <MicOff size={17} /> : <Mic size={17} />}
            </button>
          )}
          <button
            type="submit"
            aria-label="Send message"
            title="Send message"
            disabled={busy||!consent||!question.trim()}
          >
            <ArrowUp size={18} />
          </button>
        </div>

        {terminal && (
          <div className="lantern-voice-options">
            {voice.recognitionAvailable ? (
              <label>
                <input
                  type="checkbox"
                  checked={voiceConsent}
                  onChange={(e) => {
                    V(e.target.checked);
                    if (!e.target.checked) voice.stopMic();
                  }}
                />{' '}
                Allow browser speech recognition (may use a remote speech service). Dictation stays in the composer until sent.
              </label>
            ) : (
              <span>Voice input is not supported in this browser; text remains available.</span>
            )}
            {voice.speechAvailable && turns.length > 0 && (
              <button
                type="button"
                onClick={() => voice.speak(turns[turns.length - 1].answer)}
              >
                {voice.speaking ? <VolumeX size={14} /> : <Volume2 size={14} />}{' '}
                {voice.speaking ? 'Stop reading' : 'Read latest answer'}
              </button>
            )}
          </div>
        )}

        <div className="lantern-chat-options">
          <label>
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => C(e.target.checked)}
              disabled={busy}
            />{' '}
            {terminal
              ? 'Allow AI requests with paper plan and Guard context'
              : 'Allow AI requests with open/closed trade & behavior summary'}
          </label>
          <label>
            <input
              type="checkbox"
              checked={persist}
              onChange={(e) => P(e.target.checked)}
              disabled={busy}
            />{' '}
            Save to Journal
          </label>
          <details>
            <summary>Privacy &amp; memory</summary>
            <p>
              With permission, your question, up to three recent turns, open/closed trade stats, adherence scores, and behavioral check-in averages (excluding private journal notes and wallet addresses) are sent to the configured AI provider. Saving retains up to five recent coaching records in Journal.
            </p>
          </details>
        </div>
      </form>
      <p className="lantern-chat-status" role="status">
        {status}
      </p>
    </section>
  );
}
