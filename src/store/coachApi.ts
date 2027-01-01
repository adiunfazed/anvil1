/**
 * Asking the coach server (the Cloudflare Worker). Shared by the Spotr chat and Spotr in a
 * workout: same sign-in, same daily limit, same plain-language errors.
 */
import { idToken } from './sync';

export const ENDPOINT = import.meta.env.VITE_COACH_ENDPOINT as string | undefined;

export interface CoachMsg {
  role: 'user' | 'assistant';
  text: string;
}
export interface CoachReply {
  ok: boolean;
  reply: string;
  /** why it failed, for Spotr's face */
  fail?: 'offline' | 'error';
  /** Spotr chat needs Premium: the app shows the plans */
  premium?: boolean;
  /** changes Spotr wants to make (untrusted; checked by parseActions before anything happens) */
  actions?: unknown[];
}

/** The model sometimes writes markdown; the app shows plain text. */
export function cleanReply(t: string): string {
  return t
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

/** `tools`: Spotr may change things in the app (the main chat; not during a workout). */
export async function askCoach(context: string, messages: CoachMsg[], tools = false): Promise<CoachReply> {
  const first = await askOnce(context, messages, tools);
  // every model busy for a moment: one quiet retry before telling the user
  if (first.busy) {
    await new Promise((r) => setTimeout(r, 2500));
    const again = await askOnce(context, messages, tools);
    delete again.busy;
    return again;
  }
  delete first.busy;
  return first;
}

async function askOnce(context: string, messages: CoachMsg[], tools: boolean): Promise<CoachReply & { busy?: boolean }> {
  if (!ENDPOINT) return { ok: false, reply: 'Chat isn’t switched on for this app yet.', fail: 'error' };
  try {
    const token = await idToken();
    if (!token) return { ok: false, reply: 'Sign in to chat with Spotr.', fail: 'error' };
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ context, messages: messages.slice(-10), ...(tools ? { tools: true } : {}) }),
    });
    const data: any = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, reply: typeof data.reply === 'string' && data.reply.trim() ? cleanReply(data.reply).slice(0, 4000) : 'I don’t have an answer for that.', actions: Array.isArray(data.actions) ? data.actions : [] };
    if (res.status === 402 || data.error === 'premium') return { ok: false, reply: typeof data.reply === 'string' ? data.reply : 'Spotr chat is part of Premium.', fail: 'error', premium: true };
    const busy = res.status === 429 && data.error === 'busy';
    const reply =
      typeof data.reply === 'string'
        ? data.reply
        : res.status === 401
          ? 'Your sign-in needs refreshing. Sign out and back in, then try again.'
          : res.status === 403
            ? 'The coach server doesn’t recognise this app’s address yet (check ALLOWED_ORIGINS on the worker).'
            : res.status === 500
              ? 'The coach server isn’t fully set up yet (missing key or project id on the worker).'
              : 'I couldn’t reach the coach. Try again in a moment.';
    return { ok: false, reply: String(reply).slice(0, 600), fail: 'error', busy };
  } catch {
    return navigator.onLine ? { ok: false, reply: 'I couldn’t reach the coach. Try again in a moment.', fail: 'error' } : { ok: false, reply: 'You’re offline. Chat needs a connection.', fail: 'offline' };
  }
}
