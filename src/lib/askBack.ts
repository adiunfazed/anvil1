/**
 * When Spotr's reply ends by asking you something, in a voice conversation the mic opens again by
 * itself, but only for short, chatty replies, and only after you've had time to read it.
 *
 * - `asksBack`: the last sentence is a question (not one in the middle, not a quoted one).
 * - `reopenAfter`: how long to wait before opening the mic, or null to leave it closed: a long
 *   reply, a plan or a list is something to read, not to answer straight away.
 */
export function asksBack(reply: string): boolean {
  const t = reply
    .trim()
    // trailing emoji, quotes, brackets and spaces don't change what the last sentence is
    .replace(/[\s"'”’)\]\p{Extended_Pictographic}‍️]+$/u, '');
  if (!t.endsWith('?')) return false;
  // the last sentence, from the last full stop, ! or line break before it
  const last = t.split(/(?<=[.!?])\s+|\n+/).filter(Boolean).pop() ?? '';
  return last.trim().length > 1;
}

/** Longest reply (characters) the mic still opens after. About three short sentences. */
export const CHATTY_MAX = 260;

export function reopenAfter(reply: string): number | null {
  const t = reply.trim();
  if (!asksBack(t) || t.length > CHATTY_MAX) return null;
  // a list or several paragraphs is a plan to read
  if (/\n\s*(?:\d+[.)]|[-•*])\s/.test(t) || (t.match(/\n\s*\n/g) ?? []).length >= 1) return null;
  // reading time: about 2 s to notice it, then ~25 characters a second, from 2.5 to 8 s
  return Math.round(Math.min(8000, Math.max(2500, 2000 + t.length * 40)));
}
