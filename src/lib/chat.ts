/**
 * Spotr chat: long answers arrive as a few short messages, the way a person texts.
 * Pure functions, unit-tested.
 */
/**
 * A long reply as up to `max` short messages: split at blank lines, keeping a list together with
 * the line that introduces it.
 */
export function splitReply(text: string, max = 3): string[] {
  const parts = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const p of parts) {
    const isList = /^(•|-|\d+[.)])\s/.test(p);
    if (out.length && (isList || /:\s*$/.test(out[out.length - 1]))) out[out.length - 1] += '\n\n' + p;
    else out.push(p);
  }
  while (out.length > max) out[max - 1] += '\n\n' + out.splice(max, 1)[0];
  return out.length ? out : [text.trim()];
}

/** A natural pause before each message: longer messages take a little longer to "type". */
export const typingMs = (text: string) => Math.min(1600, 450 + text.length * 6);
