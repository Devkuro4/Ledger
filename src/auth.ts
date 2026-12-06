import { createClient } from '@supabase/supabase-js';
import { sessionRequest } from './session-request';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const supabase = url && key ? createClient(url, key) : null;

type Token = { token: string; user: string };
let refreshing: Promise<Token> | null = null;

async function getToken(): Promise<Token> {
  if (!supabase) throw Error('Authentication is not configured');
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) throw Error('Your session expired. Please sign in again.');
  return { token: data.session.access_token, user: data.session.user.id };
}

async function refresh(previous: Token): Promise<Token> {
  const current = await getToken();
  if (current.user !== previous.user) throw Error('Account changed. Please retry from your current workspace.');
  if (current.token !== previous.token) return current;
  if (!refreshing) {
    refreshing = supabase!.auth.refreshSession().then(({ data, error }) => {
      if (error || !data.session) throw Error('Your session expired. Please sign in again.');
      return { token: data.session.access_token, user: data.session.user.id };
    }).finally(() => { refreshing = null; });
  }
  return refreshing;
}

export function authenticatedRequest<T extends { status: number }>(
  send: (token: string) => Promise<T>,
  expectedUser?: string,
): Promise<T> {
  return sessionRequest(async () => {
    const current = await getToken();
    if (expectedUser && current.user !== expectedUser) {
      throw Error('Account changed. Please retry from your current workspace.');
    }
    return current;
  }, refresh, send);
}
