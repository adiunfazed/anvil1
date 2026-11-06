/**
 * How Spotr's face reacts: to a tip it's saying, to what you write in chat, and to its own answer.
 * Pure functions, unit-tested. Mood names are animations in src/ui/freddy.json, plus 'furious'
 * (the red angry-brows expression) and 'uneasy' (the blue, nervous one).
 */
import type { Mood } from '../ui/SpotrFace';

/** The face Spotr makes while saying a tip out loud. */
export function tipMood(id: string): Mood {
  if (id.startsWith('prs:') || id.startsWith('progress:')) return 'excited';
  if (id.startsWith('session:') || id.startsWith('first-session')) return 'proud';
  if (id.startsWith('sleep:') || id.startsWith('rest:') || id.startsWith('deload:')) return 'drowsy';
  if (id.startsWith('missed:') || id.startsWith('pace:') || id.startsWith('neglect:') || id.startsWith('stall:')) return 'suspicious';
  if (id.startsWith('today:')) return 'excited';
  return 'curious';
}

const has = (t: string, re: RegExp) => re.test(t.toLowerCase());
const RUDE = /\b(stupid|idiot|dumb|useless|shut up|hate you|trash|garbage|moron|worst bot|you suck|stfu)\b/;
const LAUGH = /\b(haha+|hehe+|lol|lmao|rofl)\b|😂|🤣/;
const THANKS = /\b(thanks|thank you|thx|ty|love (it|you|this)|awesome|amazing|perfect|you('re| are) (the best|great))\b|❤️|🙏/;
const BRAG = /\b(new (pr|record|best)|hit a pr|personal best|pr'?d|crushed it|smashed it|finally did|i did it|beat my)\b/;
const SAD = /\b(sad|depressed|demotivated|unmotivated|gave up|give up|failed|feel(ing)? (bad|awful|terrible|down))\b|😢|😞/;
const HURT = /\b(pain|hurts?|injur(y|ed)|sprain|pulled|tweaked|sore back|sharp)\b/;
const TIRED = /\b(tired|exhausted|sleepy|no sleep|didn'?t sleep|insomnia|fatigued?)\b/;

/**
 * Spotr's face when you send a message. Null means "nothing special": it just thinks.
 * Rudeness makes it furious (red) for a moment.
 */
export function heardMood(user: string): Mood | null {
  if (has(user, RUDE)) return 'furious';
  if (has(user, BRAG)) return 'excited';
  if (has(user, LAUGH)) return 'laughing';
  if (has(user, THANKS)) return 'happy';
  if (has(user, HURT)) return 'scared';
  if (has(user, SAD)) return 'sad';
  if (has(user, TIRED)) return 'drowsy';
  return null;
}

/** Spotr's face once its answer has arrived, from what was asked and what it said. */
export function answerMood(user: string, reply: string): Mood {
  const r = reply.toLowerCase();
  if (has(user, RUDE)) return 'sad';
  if (/\b(congrat|well done|great job|nice work|new pr|personal best|proud of you|huge|crushed)/.test(r) || has(user, BRAG)) return 'celebrate';
  if (has(user, LAUGH)) return 'laughing';
  if (/\b(pain|injur|doctor|physio|stop (the|that|if)|sharp|swelling)/.test(r)) return 'scared';
  if (/\b(sleep|rest day|recover|deload|nap)/.test(r)) return 'drowsy';
  if (has(user, THANKS)) return 'happy';
  if (/\?\s*$/.test(reply.trim())) return 'curious';
  return 'happy';
}

/**
 * Shaking the floating Spotr. Feed it each drag position; it reports when the drag has turned
 * into a vigorous shake: four or more fast changes of direction within a second and a bit.
 */
export class ShakeMeter {
  private last: { x: number; y: number; t: number } | null = null;
  private dir = { x: 0, y: 0 };
  private flips: number[] = [];
  constructor(
    private speed = 0.6, // px per ms that counts as a fast move (a quick finger shake is 0.7–2)
    private window = 1200,
    private need = 4,
  ) {}
  reset() {
    this.last = null;
    this.dir = { x: 0, y: 0 };
    this.flips = [];
  }
  /** Returns true while the movement counts as shaking. */
  feed(x: number, y: number, t: number): boolean {
    const l = this.last;
    this.last = { x, y, t };
    if (l && t > l.t) {
      const dt = t - l.t;
      for (const k of ['x', 'y'] as const) {
        const v = (k === 'x' ? x - l.x : y - l.y) / dt;
        if (Math.abs(v) < this.speed) continue;
        const s = Math.sign(v);
        if (this.dir[k] && s !== this.dir[k]) this.flips.push(t);
        this.dir[k] = s;
      }
    }
    this.flips = this.flips.filter((f) => t - f <= this.window);
    return this.flips.length >= this.need;
  }
}

export interface Idea {
  /** what Spotr says in its bubble */
  text: string;
  /** what's sent to the chat when you tap it */
  ask: string;
}

/**
 * A conversation idea for today: something Spotr can actually help with right now, from the time
 * of day and today's plan. A different one each day when several fit.
 */
export function ideaFor(now: Date, day: { train: string | null; done: boolean; rest: boolean }): Idea {
  const h = now.getHours();
  const pool: Idea[] = [];
  if (day.train && !day.done && h < 18) pool.push({ text: `${day.train} today? I can walk you through the warm-up.`, ask: `How should I warm up for ${day.train} today?` });
  if (day.done) pool.push({ text: 'Good session today. Want to know what to eat to recover?', ask: 'What should I eat after today’s session to recover well?' });
  if (day.rest) pool.push({ text: 'Rest day. Want a 10-minute mobility routine?', ask: 'Give me a 10-minute mobility routine for my rest day.' });
  if (h >= 5 && h < 11) pool.push({ text: 'Want a quick breakfast with about 30 g of protein?', ask: 'Suggest a quick breakfast with about 30 g of protein.' });
  if (h >= 17) pool.push({ text: 'Want dinner ideas that close today’s protein gap?', ask: 'What should I eat for dinner to hit my protein today?' });
  if (h >= 20) pool.push({ text: 'Sleep moves your lifts too. Want a few tips for tonight?', ask: 'How can I sleep better tonight to recover for training?' });
  pool.push({ text: 'Ask me how your training week is going so far.', ask: 'How is my training week going so far?' });
  pool.push({ text: 'Stuck on a lift? I can spot which one is stalling.', ask: 'Which of my lifts is stalling, and how do I get it moving again?' });
  const dayNo = Math.floor((now.getTime() - now.getTimezoneOffset() * 6e4) / 864e5);
  return pool[dayNo % pool.length];
}

/** Asking for a walkthrough of the app ("show me around", "how does this app work"). */
export const TOUR_REPLY = 'Start the tour';
const TOUR_ASK = /\b(tour|walk ?through|walk me through|show me around|(how|what) (does|do|can) (this|the) app|how (do i|to) use (this|the) app|what can (you|this app|anvil) do|app (features|overview)|features of (this|the) app|overview of (this|the) app|what('s| is) (in )?(this|the) app)\b/;
export const wantsTour = (t: string) => TOUR_ASK.test(t.toLowerCase());
