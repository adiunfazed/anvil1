/**
 * Spotr chat as a conversation: Spotr opens with one message and one question about what matters
 * today, offers at most two short replies, and long answers arrive as a few short messages.
 * Pure functions, unit-tested.
 */
import type { Insight } from './coach';

export interface Opener {
  text: string;
  /** one or two short replies the user can tap; gone once they say anything */
  replies: string[];
}

/** "Good evening, Aditya" */
export function greeting(name: string | null | undefined, now = new Date()): string {
  const h = now.getHours();
  const part = h < 5 ? 'Hey' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const first = (name ?? '').trim().split(/\s+/)[0];
  return first ? `${part}, ${first}` : part;
}

/** Spotr's first message: a greeting, the most important thing today, and one question. */
export function opener(top: Insight | null, name: string | null | undefined, now = new Date(), plannedToday: string | null = null): Opener {
  const hi = greeting(name, now);
  if (!top) {
    if (plannedToday) return { text: `${hi}. ${plannedToday} is on today. Want to go through it together before you start?`, replies: ['Yes, coach me through it', 'Something else'] };
    return { text: `${hi}. I’m Spotr. I can see your training, food, water and sleep. What do you want to work on today?`, replies: ['How am I doing overall?', 'Plan my food today'] };
  }
  const id = top.id;
  const say = (q: string, replies: string[]) => ({ text: `${hi}. ${top.text}${/\?\s*$/.test(top.text) ? '' : ` ${q}`}`, replies });
  if (id.startsWith('food:none') || id.startsWith('food:never')) return { text: `${hi}. There’s no food logged for today yet. What have you eaten so far?`, replies: ['Help me plan today’s meals'] };
  if (id.startsWith('food:protein')) return say('Want me to plan dinner around it?', ['Yes, plan dinner', 'I’m vegetarian']);
  if (id.startsWith('food:kcal-low')) return say('Want a few easy options?', ['Yes, give me options']);
  if (id.startsWith('food:kcal-high')) return say('Want help keeping the rest of today light?', ['Yes, what should I eat?']);
  if (id.startsWith('food')) return say('How has your eating been this week?', ['Pretty good', 'Could be better']);
  if (id.startsWith('session:')) return say('How did it feel?', ['It felt strong', 'It was tough']);
  if (id.startsWith('today:')) return say('Want to go through it before you start?', ['Yes, coach me through it']);
  if (id.startsWith('pace:') || id.startsWith('missed:')) return say('What’s getting in the way this week?', ['Short on time', 'Low energy']);
  if (id.startsWith('stall:') || id.startsWith('progress:')) return say('Want a plan for the next few sessions?', ['Yes, make a plan']);
  if (id.startsWith('sleep:')) return say('What usually keeps you up?', ['Screens late at night', 'Work or study']);
  if (id.startsWith('water:')) return say('Want a simple way to drink more without thinking about it?', ['Yes, how?']);
  if (id.startsWith('growth:') || id.startsWith('neglect:') || id.startsWith('balance:') || id.startsWith('detail:')) return say('Want me to fit it into your week?', ['Yes, adjust my plan']);
  if (id.startsWith('bw:')) return say('Want to talk through your food for the goal?', ['Yes, let’s do it']);
  if (id.startsWith('prs')) return say('Which lift do you want to push next?', ['Bench press', 'Squat']);
  return say('Want to talk it through?', ['Yes']);
}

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
