import React, { useState, useRef, useEffect } from 'react';
import { supabase } from './auth';
import type { Workspace } from './workspace';
import type { Paper } from './paper';
import { decodeJournal } from './account-codec';
import { emptyJournal, snapshot, transact } from './account-transactions';
import type { Journal, AccountRow, Mutation, Store } from './account-transactions';

export type AccountController = {
  commit: (change: Mutation) => Promise<Journal>;
  refresh: () => Promise<void>;
};

const errorText = (e: unknown) =>
  e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);

export function PreviewJournal({
  userId,
  w,
  paper,
  onRestore,
  visible,
  controller,
}: {
  userId: string;
  w: Workspace;
  paper: Paper;
  onRestore: (j: Journal) => void;
  visible: boolean;
  controller: React.RefObject<AccountController | null>;
}) {
  const [status, setStatus] = useState('Connecting account…');
  const [busy, setBusy] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmRecover, setConfirmRecover] = useState(false);

  const alive = useRef(false);
  const tail = useRef<Promise<unknown>>(Promise.resolve());
  const known = useRef<string | undefined>(undefined);
  const pending = useRef(false);
  const refreshing = useRef(false);
  const current = useRef({ onRestore, w, paper });
  current.current = { onRestore, w, paper };

  const recoveryKey = `ledger-sync-recovery-v4:${userId}`;
  const temporaryRecovery = useRef<string | null>(null);

  function recoveryCopy() {
    try {
      return sessionStorage.getItem(recoveryKey) ?? temporaryRecovery.current;
    } catch {
      return temporaryRecovery.current;
    }
  }

  function capture(j: Journal) {
    if (!recoveryCopy()) {
      const raw = JSON.stringify(j);
      temporaryRecovery.current = raw;
      try {
        sessionStorage.setItem(recoveryKey, raw);
      } catch {}
    }
    setRecovery(true);
  }

  function clearRecovery() {
    temporaryRecovery.current = null;
    try {
      sessionStorage.removeItem(recoveryKey);
    } catch {}
    setRecovery(false);
  }

  function enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const job = tail.current
      .catch(() => {})
      .then(() => {
        if (!alive.current) throw Error('Account changed');
        return fn();
      });
    tail.current = job;
    return job;
  }

  const store: Store = {
    async read() {
      const db = supabase!;
      const { data, error } = await db
        .from('preview_journal')
        .select('payload,revision')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw error;
      return data ? { revision: data.revision, payload: decodeJournal(data.payload) } : null;
    },
    async write(j, expected) {
      const db = supabase!;
      decodeJournal(j);
      if (!alive.current) throw Error('Account changed');
      const query =
        expected === null
          ? db.from('preview_journal').insert({ user_id: userId, payload: j })
          : db
              .from('preview_journal')
              .update({ payload: j })
              .eq('user_id', userId)
              .eq('revision', expected);
      const { data, error } = await query.select('payload,revision').maybeSingle();
      if (error) {
        if (error.code === '23505' && expected === null) return null;
        throw error;
      }
      return data ? { revision: data.revision, payload: decodeJournal(data.payload) } : null;
    },
  };

  function apply(row: AccountRow | null, force = false) {
    if (!alive.current) return;
    const rev = row?.revision ?? 'empty';
    if (force || known.current !== rev) {
      known.current = rev;
      const j = row?.payload ?? emptyJournal();
      try {
        sessionStorage.setItem(`ledger-cloud-baseline:${userId}`, snapshot({ ...j, behavioral: undefined }));
      } catch {}
      current.current.onRestore(j);
    }
  }

  async function hydrate() {
    const row = await store.read();
    if (!alive.current) return;
    const { w: curW, paper: curPaper } = current.current;
    const cached: Journal = {
      version: 1,
      plans: curW.plans,
      executions: curW.executions,
      paper: curPaper,
      recovery: curW.recovery,
      coaching: curW.coaching,
      reviewSettings: curW.reviewSettings,
      ...(curW.guardState ? { guardState: curW.guardState } : {}),
    };
    if (
      snapshot(cached) !== snapshot(emptyJournal()) &&
      snapshot(cached) !== snapshot({ ...(row?.payload ?? emptyJournal()), behavioral: undefined })
    ) {
      let previous: string | null = null;
      try {
        previous = sessionStorage.getItem(`ledger-cloud-baseline:${userId}`);
      } catch {}
      if (previous !== snapshot(cached)) capture(cached);
    }
    apply(row, true);
    setStatus('Account connected · live sync');
    try {
      sessionStorage.removeItem(`ledger-cloud-paused-v2:${userId}`);
      sessionStorage.removeItem(`ledger-cloud-paused:${userId}`);
      if (recoveryCopy()) setRecovery(true);
    } catch {}
  }

  async function readLatest() {
    if (known.current === undefined) await hydrate();
    else {
      const row = await store.read();
      apply(row);
      if (alive.current) setStatus('Account connected · live sync');
    }
  }

  function refresh() {
    if (refreshing.current) {
      pending.current = true;
      return Promise.resolve();
    }
    refreshing.current = true;
    return enqueue(readLatest)
      .catch((e) => {
        if (alive.current) setStatus('Cloud connection: ' + errorText(e) + ' · retrying');
      })
      .finally(() => {
        refreshing.current = false;
        if (pending.current && alive.current) {
          pending.current = false;
          void refresh();
        }
      });
  }

  async function commit(change: Mutation) {
    const id = crypto.randomUUID();
    return enqueue(async () => {
      if (known.current === undefined) await hydrate();
      if (alive.current) {
        setBusy(true);
        setStatus('Submitting account change…');
      }
      try {
        const row = await transact(store, id, change);
        apply(row, true);
        if (alive.current) setStatus('Saved to cloud · live sync');
        return row.payload;
      } catch (e) {
        try {
          apply(await store.read());
        } catch {}
        if (alive.current) setStatus('Account action: ' + errorText(e));
        throw e;
      } finally {
        if (alive.current) setBusy(false);
      }
    });
  }

  useEffect(() => {
    alive.current = true;
    const handle = { commit, refresh };
    controller.current = handle;
    const db = supabase!;
    const check = () => {
      void refresh();
    };
    void refresh();
    const channel = db
      .channel(`ledger-account-v4-${userId}-${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'preview_journal', filter: `user_id=eq.${userId}` },
        check
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'preview_journal', filter: `user_id=eq.${userId}` },
        check
      )
      .subscribe((st) => {
        if (st === 'SUBSCRIBED') check();
      });
    const timer = window.setInterval(check, 3000);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      alive.current = false;
      if (controller.current === handle) controller.current = null;
      window.clearInterval(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
      void db.removeChannel(channel);
    };
  }, [userId]);

  async function remove() {
    setBusy(true);
    setConfirmDelete(false);
    try {
      await enqueue(async () => {
        const row = await store.read();
        if (row) {
          const { data, error } = await supabase!
            .from('preview_journal')
            .delete()
            .eq('user_id', userId)
            .eq('revision', row.revision)
            .select('revision')
            .maybeSingle();
          if (error) throw error;
          if (!data) throw Error('Account changed; retry deletion.');
        }
        apply(null, true);
        setStatus('Cloud journal deleted.');
        clearRecovery();
      });
    } catch (e) {
      setStatus(errorText(e));
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  function download() {
    const raw = recoveryCopy();
    if (!raw) return;
    const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ledger-recovered-local-journal.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function recover() {
    setConfirmRecover(false);
    try {
      const raw = recoveryCopy();
      if (!raw) throw Error('No recovery copy');
      const backup = decodeJournal(JSON.parse(raw));
      await commit((j) => {
        if (snapshot(j) !== snapshot(emptyJournal()))
          throw Error('Cloud account is not empty. Export the recovery copy; it will not overwrite existing trades.');
        return { ...backup, appliedOps: j.appliedOps };
      });
      clearRecovery();
    } catch (e) {
      setStatus(errorText(e));
    }
  }

  if (!visible) {
    return (
      <p className="mb-4 font-mono text-[11px] text-[var(--muted)]" role="status">
        {status}
        {recovery ? ' · Older local backup available in Privacy & Trust' : ''}
      </p>
    );
  }

  return (
    <section className="max-w-4xl mb-6 border border-[var(--border)] bg-[var(--bg-elevated)] p-6 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div>
          <h2 className="text-base font-semibold">Private Account Journal</h2>
          <p className="text-[11px] text-[var(--muted)] mt-0.5">
            Cloud-synchronized optimistic concurrency via Supabase
          </p>
        </div>
        <span className="font-mono text-[11px] text-[var(--muted)]" role="status">
          {status}
        </span>
      </div>

      <p className="text-[var(--fg-secondary)] leading-relaxed">
        Your cloud account is authoritative. Trade actions are confirmed against the latest account revision, and other signed-in devices receive updates automatically. No manual save or restore is required.
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void refresh()}
          className="px-4 py-2 bg-[var(--accent)] text-[var(--accent-fg)] font-medium disabled:opacity-40 cursor-pointer"
        >
          Refresh account
        </button>

        {!confirmDelete ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirmDelete(true)}
            className="px-4 py-2 border border-[var(--border)] text-[var(--fin-down)] disabled:opacity-40 cursor-pointer"
          >
            Delete cloud journal
          </button>
        ) : (
          <div className="flex items-center gap-2 border border-[var(--fin-down)] px-3 py-1.5 bg-[var(--bg)]">
            <span className="text-[11px] text-[var(--fin-down)]">Delete all cloud trades &amp; balance?</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => void remove()}
              className="px-2 py-1 bg-[var(--fin-down)] text-white text-[11px] cursor-pointer"
            >
              Confirm delete
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="px-2 py-1 border border-[var(--border)] text-[11px] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {recovery && (
        <div className="border-t border-[var(--border)] pt-4 space-y-2">
          <p className="text-[var(--muted)]">
            An older browser-only journal was retained separately. It will not overwrite your cloud account.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={download}
              className="px-3 py-1.5 border border-[var(--border-strong)] cursor-pointer"
            >
              Export recovery copy
            </button>
            {!confirmRecover ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmRecover(true)}
                className="px-3 py-1.5 border border-[var(--border)] cursor-pointer"
              >
                Recover if cloud is empty
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void recover()}
                  className="px-2.5 py-1 bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                >
                  Confirm restore
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRecover(false)}
                  className="px-2.5 py-1 border border-[var(--border)] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
