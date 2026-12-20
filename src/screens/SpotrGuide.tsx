/**
 * "Meet Spotr": what Spotr does in the app, and every way you can play with him, each shown with
 * his real face doing it. Opened from You → settings, next to the app tour.
 */
import { SpotrFace, type Fx, type Mood } from '../ui/SpotrFace';
import { Sheet } from '../ui/kit';

const DOES: { title: string; body: string }[] = [
  { title: 'Your coach in your pocket', body: 'Tap Spotr to chat about training, food, sleep or recovery. He knows your workouts and goals. The chat needs a verified account.' },
  { title: 'Tips at the right time', body: 'A dot on Spotr means he has a new tip for you. He says each one once, then it waits in the tips list.' },
  { title: 'Beside you in every workout', body: 'In a session he sits on the right edge. Tap him or pull him out for help with the exact exercise and set you are on.' },
  { title: 'Changes things for you', body: 'Ask in the chat to build or edit a workout and he does it, with an undo for every change.' },
  { title: 'Shows you around', body: 'The app tour is Spotr walking you through the main controls. Start it any time from settings.' },
];

const PLAY: { how: string; what: string; mood: Mood; fx?: Fx }[] = [
  { how: 'Hold him still', what: 'He gets shy, and little hearts float up.', mood: 'shy', fx: 'hearts' },
  { how: 'Drag and drop', what: 'Move him anywhere. He lands with a soft bounce and stays there.', mood: 'playful' },
  { how: 'Carry him around for a while', what: 'He breaks a sweat, then lets out a big phew when you put him down.', mood: 'happy', fx: 'phew' },
  { how: 'Throw him at an edge', what: 'He flies into the side of the screen, squashes against it with a knock and goes dizzy.', mood: 'confused', fx: 'dizzy' },
  { how: 'Shake him hard', what: 'He goes red, trembles and steams. He stays suspicious of you for a few seconds after.', mood: 'furious' },
  { how: 'Hit a new PR or finish a workout', what: 'He does a victory lap: runs edge to edge, flips off the wall and dances.', mood: 'celebrate' },
  { how: 'Leave him alone', what: 'After a while with nothing touched, he gets bored.', mood: 'bored' },
  { how: 'Open the app after midnight', what: 'He dozes until 5 am.', mood: 'sleeping' },
];

export function SpotrGuide({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Meet Spotr" tall>
      <div className="flex flex-col items-center text-center pt-1">
        <SpotrFace size={84} mood="playful" />
        <p className="text-[15px] text-muted mt-3 leading-snug max-w-[320px]">Your training buddy. He coaches, gives tips, and reacts to everything you do, including how you treat him.</p>
      </div>

      <div className="mt-6 text-[11px] font-bold tracking-[0.08em] text-dim">WHAT HE DOES</div>
      <ul className="mt-2 flex flex-col gap-3">
        {DOES.map((d) => (
          <li key={d.title}>
            <div className="text-[15px] font-bold text-ink">{d.title}</div>
            <div className="text-[14px] text-muted leading-snug mt-0.5">{d.body}</div>
          </li>
        ))}
      </ul>

      <div className="mt-7 text-[11px] font-bold tracking-[0.08em] text-dim">PLAY WITH HIM</div>
      <ul className="mt-1 divide-y divide-rule">
        {PLAY.map((p) => (
          <li key={p.how} className="flex items-center gap-3.5 py-3">
            <span className="w-14 h-14 rounded-[16px] bg-sunk border border-rule flex items-center justify-center shrink-0">
              <SpotrFace size={46} mood={p.mood} fx={p.fx ?? null} />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-bold text-ink">{p.how}</span>
              <span className="block text-[13px] text-muted leading-snug mt-0.5">{p.what}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="text-[12px] text-dim mt-4 mb-2 leading-snug">Sounds follow your sound setting, and the victory lap is skipped when your phone is set to reduce motion.</p>
    </Sheet>
  );
}
