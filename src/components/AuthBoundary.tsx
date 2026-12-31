'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { Cloud, Feather, Loader2, ShieldCheck } from 'lucide-react';
import { browserAuthClient } from '@/lib/auth-browser';
import { resetIntentions } from '@/lib/use-intentions';
import { resetTasks } from '@/lib/use-tasks';
import { flushCloudDraft } from '@/lib/use-cloud-draft';
import { disableWebPushAlerts } from '@/lib/push-client';
import {
  bindOutboxAccount,
  discardUnsyncedForAccount,
  drainOutbox,
  getUnsyncedCountForAccount,
} from '@/lib/capture-outbox';
import { AndroidDownload } from './AndroidDownload';
import { ThemeToggle } from './ThemeToggle';

const Context = createContext<User | null>(null);
const SignOutContext = createContext<{ signOut: () => Promise<void>; busy: boolean }>({
  signOut: async () => {},
  busy: false,
});
export function useAccount() {
  const user = useContext(Context);
  if (!user) throw new Error('Sign in to access this journal.');
  return user;
}
export function useSignOut() {
  return useContext(SignOutContext);
}

export function AuthBoundary({ children }: { children: ReactNode }) {
  const client = browserAuthClient();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(client !== null);
  const [busy, setBusy] = useState(false);
  const [connectCalendar, setConnectCalendar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingSignOutCount, setPendingSignOutCount] = useState<number>(0);
  const [googleEnabled, setGoogleEnabled] = useState<boolean | null>(client ? null : false);
  const accountId = useRef<string | null>(null);
  useEffect(() => {
    if (!client) return;
    let active = true;
    const change = (next: User | null) => {
      if (!active) return;
      if (accountId.current !== (next?.id || null)) {
        if (accountId.current && accountId.current !== (next?.id || null)) {
          // Account switch or sign-out: revoke/clear active notifications to prevent cross-account exposure
          void disableWebPushAlerts();
        }
        accountId.current = next?.id || null;
        bindOutboxAccount(accountId.current);
        resetIntentions();
        resetTasks();
        window.dispatchEvent(new Event('august-account-changed'));
      }
      setUser(next); setLoading(false);
    };
    const { data: subscription } = client.auth.onAuthStateChange((_event, session) => change(session?.user || null));
    client.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      const query = new URLSearchParams(location.search);
      if (error) setError('Your session could not be restored. Please sign in again.');
      else if (query.get('auth') === 'failed') setError('Sign-in could not be completed. Please try again.');
      else if (!data.session && query.get('calendar') === 'error' && query.get('reason') === 'session') {
        setError('Your August session expired. Sign in, then connect Calendar again.');
        history.replaceState(history.state, '', location.pathname);
      }
      change(data.session?.user || null);
    }).catch(() => { if (active) { setError('Your session could not be restored. Please sign in again.'); setLoading(false); } });
    fetch('/api/auth/config').then(response => response.json()).then(config => { if (active) setGoogleEnabled(Boolean(config.googleEnabled)); }).catch(() => { if (active) setGoogleEnabled(false); });
    return () => { active = false; subscription.subscription.unsubscribe(); };
  }, [client]);

  async function signIn() {
    if (!client) return;
    setBusy(true); setError(null);
    document.cookie = `august_connect_calendar=${connectCalendar ? 'yes' : ''}; Path=/auth/callback; Max-Age=${connectCalendar ? 600 : 0}; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
    const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}/auth/callback`, queryParams: { prompt: 'select_account' } } });
    if (error) { setError('Google sign-in could not start. Please try again once account setup is complete.'); setBusy(false); }
  }
  async function completeSignOut() {
    if (!client) return;
    setBusy(true);
    setError(null);
    await disableWebPushAlerts().catch(() => {});
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) { setError('Sign-out failed. Please try again.'); setBusy(false); return; }
    setPendingSignOutCount(0);
    location.reload();
  }

  async function signOut() {
    if (!client || !user) return;
    setBusy(true); setError(null);
    if (!(await flushCloudDraft(user.id))) {
      setError('Your latest draft is still in this tab. Resolve the cloud save before signing out.');
      setBusy(false);
      return;
    }
    const unsyncedBefore = await getUnsyncedCountForAccount(user.id);
    if (unsyncedBefore > 0) {
      const drained = await drainOutbox(user.id, { forceRetry: true });
      if (drained.remaining > 0) {
        setPendingSignOutCount(drained.remaining);
        setBusy(false);
        return;
      }
    }
    await completeSignOut();
  }
  if (loading) return <main className="flex min-h-dvh flex-1 items-center justify-center px-6 py-14"><div className="w-full max-w-md"><p role="status" className="mb-7 flex items-center justify-center gap-3 text-sm text-muted"><Loader2 className="animate-spin text-accent" size={18} /> Opening your journal…</p><AndroidDownload /></div></main>;
  if (!user) return <main className="flex min-h-dvh flex-1 items-center justify-center bg-background px-6 py-14">
    <div className="w-full max-w-md">
      <div className="mb-9 flex items-center justify-between gap-2">
        <p className="font-serif text-2xl italic text-accent min-[360px]:text-3xl">August</p>
        <div className="w-48 shrink-0"><ThemeToggle /></div>
      </div>
      <div className="mb-7 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/10 text-accent"><Feather size={23} /></div>
      <h1 className="font-serif text-4xl leading-tight tracking-tight">Your words.<br /><em className="text-accent">Your little world.</em></h1>
      <p className="mb-8 mt-5 text-sm leading-7 text-muted">Keep your moments, ideas, and progress together. Sign in with the same Google account on your phone and the web.</p>
      <label className="mb-4 flex items-center gap-3 text-sm"><input type="checkbox" checked={connectCalendar} disabled={busy} onChange={event => setConnectCalendar(event.target.checked)} /> Also connect Google Calendar</label>
      <button type="button" onClick={() => void signIn()} disabled={busy || googleEnabled !== true} className="flex min-h-12 w-full items-center justify-center gap-3 rounded-xl bg-accent px-5 py-3 text-sm font-medium text-white disabled:opacity-45 dark:text-background">
        {busy ? <Loader2 size={17} className="animate-spin" /> : <span className="font-sans text-lg font-semibold" aria-hidden="true">G</span>} Continue with Google
      </button>
      {googleEnabled === false && <p role="status" className="mt-4 text-sm leading-6 text-muted">Google sign-in is being configured. Your existing local drafts are preserved.</p>}
      {error && <p role="alert" className="mt-4 text-sm text-rose-700 dark:text-rose-300">{error}</p>}
      <div className="mt-7"><AndroidDownload /></div>
      <div className="mt-8 space-y-3 border-t border-border pt-6 text-xs leading-6 text-muted">
        <p className="flex items-center gap-2"><Cloud size={15} /> Saved progress follows your account across devices.</p>
        <p className="flex items-center gap-2"><ShieldCheck size={15} /> Sign-in uses your Google identity, without reading your Gmail inbox.</p>
      </div>
    </div>
  </main>;
  return (
    <Context.Provider value={user}>
      <SignOutContext.Provider value={{ signOut, busy }}>
        <div key={user.id} className="contents">
          {children}
          {pendingSignOutCount > 0 && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Unsynced notes before sign-out"
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
            >
              <div className="august-card w-full max-w-md rounded-3xl p-5 space-y-3.5">
                <h2 className="font-serif text-xl font-medium text-foreground">
                  {pendingSignOutCount} {pendingSignOutCount === 1 ? 'note is' : 'notes are'} still saved on this device
                </h2>
                <p className="text-sm text-muted leading-relaxed">
                  They are locked to your account and won’t appear for anyone else. Sync when connected, keep them here for when you sign back in, or discard them.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void signOut()}
                    className="min-h-[44px] rounded-full bg-accent px-4 py-2 text-xs font-semibold text-white dark:text-background cursor-pointer"
                  >
                    Retry sync
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void completeSignOut()}
                    className="min-h-[44px] rounded-full border border-border bg-surface px-4 py-2 text-xs font-medium text-foreground cursor-pointer"
                  >
                    Keep locked &amp; sign out
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      if (user) await discardUnsyncedForAccount(user.id);
                      await completeSignOut();
                    }}
                    className="min-h-[44px] rounded-full border border-rose-500/35 px-3.5 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 cursor-pointer"
                  >
                    Discard &amp; sign out
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingSignOutCount(0)}
                    className="min-h-[44px] px-3 py-2 text-xs text-muted hover:text-foreground cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}
          {error && <p role="alert" className="fixed bottom-20 right-4 z-40 rounded-xl bg-surface border border-border p-4 text-sm text-accent shadow-md">{error}</p>}
        </div>
      </SignOutContext.Provider>
    </Context.Provider>
  );
}
