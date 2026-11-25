/**
 * Does Spotr's reply end by asking you something? Then, in a voice conversation, the mic opens
 * again by itself. A straight answer (even one with a question somewhere in the middle, or a
 * rhetorical one quoted inside it) doesn't.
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
