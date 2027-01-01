/**
 * Nova, the floating shop helper. It sits at the edge of the screen, steps aside when it would
 * cover a button or a field, follows your taps with its eyes, reacts to what you do, pops up a
 * short tip when something needs attention, and opens a panel with answers about your shop.
 * The app tour (NovaTour) runs separately. Everything runs on this device.
 */
import { X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useCustomers, useEntries, useOnline, useReadyApp } from '../app/AppState';
import { useEntryActions } from '../app/EntryActions';
import { WhatsAppIcon, WhatsAppLink } from '../components/entries';
import { firstName, WHATSAPP_ACTION } from '../lib/whatsapp';
import { insights, shopFacts, type NovaAction, type NovaLine, type ShopContext } from './brain';
import { nightNow, novaEmit, novaLang, novaOn, novaSpot, onNova, onPrefs, markSaid, saidToday, setNovaSpot, tourSeen, type NovaEvent } from './live';
import { NovaFace, prefersReducedMotion, type Gaze, type Mood } from './NovaFace';
import { NovaPanel } from './NovaPanel';
import './nova.css';

/** What Nova must never cover. List rows are fine: they scroll past. */
const IMPORTANT = [
  'button',
  'input',
  'textarea',
  'select',
  'summary',
  '[role="button"]',
  '[role="radio"]',
  '[role="switch"]',
  '[role="tab"]',
  '.btn',
  '.tile',
  '.action',
  '.pick',
  '.save-bar',
  '.tabbar',
  '.compact-bar',
  '.row__trail', // status and money due in lists
  '.row__time',
  '.dues__remind',
  '.inline-link', // phone numbers
  '.toast',
  '[data-nova-avoid]',
].join(',');
const TYPING = 'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, [contenteditable="true"]';
const MARGIN = 12;
const STEP = 26;
const TIP_GAP = 3 * 60e3; // at most one tip on its own every 3 minutes
const IDLE_BORED = 2 * 60e3;
const IDLE_DROWSY = 5 * 60e3;

interface Place {
  x: number;
  y: number;
  side: 'left' | 'right';
  peek: boolean;
}

interface Bubble {
  key: number;
  text: string;
  action?: NovaAction;
}

const coarse = () => {
  try {
    return matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
};

function bounds(size: number) {
  const vw = document.documentElement.clientWidth || window.innerWidth;
  const vh = window.innerHeight;
  const tab = document.querySelector<HTMLElement>('.tabbar');
  const tr = tab?.getBoundingClientRect();
  const bottom = tr && tr.height > 0 && tr.top < vh ? tr.top : vh;
  const side = document.querySelector<HTMLElement>('.sidebar');
  const sr = side?.getBoundingClientRect();
  const minX = sr && sr.width > 0 ? sr.right : 0;
  const top = 72;
  return { vw, vh, minX, top, bottom: Math.max(top + size, bottom - 14), size };
}
type Bounds = ReturnType<typeof bounds>;

const xFor = (b: Bounds, side: 'left' | 'right') => (side === 'right' ? b.vw - b.size - MARGIN : b.minX + MARGIN);
const homeY = (b: Bounds, lift: number) => Math.max(b.top, b.bottom - b.size - lift);

/** Is anything important under Nova at this spot? (Nova's own parts don't count.) */
function blocked(x: number, y: number, size: number): boolean {
  for (const fx of [0.18, 0.5, 0.82]) {
    for (const fy of [0.15, 0.5, 0.85]) {
      const stack = document.elementsFromPoint(x + fx * size, y + fy * size);
      const under = stack.find((el) => !el.closest('[data-nova]'));
      if (under?.closest(IMPORTANT)) return true;
    }
  }
  return false;
}

/** The nearest free spot to Nova's home, up or down its own edge; otherwise it tucks in at the edge. */
function choosePlace(b: Bounds, home: { side: 'left' | 'right'; lift: number }): Place {
  const y0 = homeY(b, home.lift);
  const offsets = [0];
  for (let i = 1; i <= 14; i++) offsets.push(-i * STEP);
  for (let i = 1; i <= 4; i++) offsets.push(i * STEP);
  // Stay on its own edge: hopping to the other side covers the list's icons and names.
  const sides: ('left' | 'right')[] = [home.side];
  for (const side of sides) {
    const x = xFor(b, side);
    for (const o of offsets) {
      const y = y0 + o;
      if (y < b.top || y > b.bottom - b.size) continue;
      if (!blocked(x, y, b.size)) return { x, y, side, peek: false };
    }
  }
  // nowhere free: tuck mostly off the edge, still tappable
  return { x: xFor(b, home.side), y: y0, side: home.side, peek: true };
}

export function Nova() {
  const { user, shop } = useReadyApp();
  const entryActions = useEntryActions();
  const { active, delivered, loading } = useEntries();
  const { customers } = useCustomers();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const online = useOnline();

  const [on, setOn] = useState(novaOn);
  useEffect(() => onPrefs(() => setOn(novaOn())), []);

  const ctx = useMemo<ShopContext>(() => ({ active, delivered, customers, ownerName: user.ownerName }), [active, delivered, customers, user.ownerName]);
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;

  const [panel, setPanel] = useState(false);
  const [tour, setTour] = useState(false);
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const [reaction, setReaction] = useState<Mood | null>(null);
  const [typing, setTyping] = useState(false);
  const [idle, setIdle] = useState<0 | 1 | 2>(0);
  const [asleep, setAsleep] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [place, setPlace] = useState<Place | null>(null);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const [size, setSize] = useState(() => (window.innerWidth >= 900 ? 64 : 58));

  const root = useRef<HTMLDivElement>(null);
  const gaze = useRef<Gaze | null>(null);
  const reactTimer = useRef(0);
  const bubbleTimer = useRef(0);
  const lastTip = useRef(0);
  const lastActivity = useRef(Date.now());
  const busy = panel || tour;
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  // ---------- reactions ----------

  const react = useCallback((mood: Mood, ms = 3200) => {
    window.clearTimeout(reactTimer.current);
    setReaction(mood);
    reactTimer.current = window.setTimeout(() => setReaction(null), ms);
  }, []);

  const say = useCallback(
    (text: string, mood: Mood, action?: NovaAction, ms?: number) => {
      window.clearTimeout(bubbleTimer.current);
      const life = ms ?? Math.min(11000, 4500 + text.length * 45);
      bubbleAt.current = Date.now();
      setBubble({ key: Date.now(), text, action });
      react(mood, Math.min(life, 5000));
      bubbleTimer.current = window.setTimeout(() => setBubble(null), life);
    },
    [react],
  );

  // a tip from the last screen doesn't follow you to the next one
  const bubbleAt = useRef(0);
  useEffect(() => {
    if (Date.now() - bubbleAt.current > 1500) {
      window.clearTimeout(bubbleTimer.current);
      setBubble(null);
    }
  }, [pathname]);

  const hush = useCallback(() => {
    window.clearTimeout(bubbleTimer.current);
    setBubble(null);
  }, []);

  useEffect(
    () => () => {
      window.clearTimeout(reactTimer.current);
      window.clearTimeout(bubbleTimer.current);
    },
    [],
  );

  // touching anything else closes the bubble
  useEffect(() => {
    if (!bubble) return;
    const away = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest?.('[data-nova]')) hush();
    };
    window.addEventListener('pointerdown', away, true);
    return () => window.removeEventListener('pointerdown', away, true);
  }, [bubble, hush]);

  // what the rest of the app reports
  useEffect(
    () =>
      onNova((e: NovaEvent) => {
        if (e.type === 'open') {
          hush();
          setPanel(true);
          return;
        }
        if (e.type === 'tour-open') {
          hush();
          setPanel(false);
          setTour(true);
          return;
        }
        if (e.type === 'tour-done') {
          setTour(false);
          if (e.finished) lastTip.current = Date.now(); // let the goodbye breathe; tips come later
          if (e.finished && novaOn())
            say(
              e.lang === 'hi' ? 'सब तैयार है! जब भी मदद चाहिए, मुझे दबाइए।' : 'You’re all set! Tap me whenever you need a hand.',
              'celebrate',
              undefined,
              5000,
            );
          else react('shy', 2000);
          return;
        }
        if (!novaOn()) return;
        const f = shopFacts(ctxRef.current);
        switch (e.type) {
          case 'entry-created': {
            const name = firstName(e.name);
            // the new entry may or may not be in the list yet
            if (f.total <= 1) say(`Your first entry! Open it and tap WhatsApp to tell ${name} you’ve got their ${e.item}.`, 'celebrate');
            else if (e.returning) say(`${name} is back! Saved as another visit.`, 'happy');
            else if (f.total < 5) say(`Saved! Tip: tap WhatsApp to send ${name} a “we’ve got it” message.`, 'happy');
            else react('happy');
            break;
          }
          case 'entry-saved':
            react('happy', 2200);
            break;
          case 'status': {
            const name = firstName(e.name);
            if (e.status === 'ready') {
              if (!saidToday('tip:ready')) {
                markSaid('tip:ready');
                say(`${name}’s ${e.item} is ready! Tap “${WHATSAPP_ACTION.ready}” to send ${name} a WhatsApp.`, 'excited');
              } else react('excited');
            } else if (e.status === 'delivered') {
              const week = f.deliveredWeek.filter((x) => x.id !== e.id).length + 1;
              if (week > 0 && week % 10 === 0) say(`That’s ${week} delivered this week. Brilliant!`, 'celebrate');
              else react('proud');
            } else react('working', 2400);
            break;
          }
          case 'whatsapp':
            react('happy', 2600);
            break;
          case 'deleted':
            react('sad', 2400);
            break;
          case 'paid':
            react('happy', 2400);
            break;
          case 'failed':
            react('scared', 2600);
            break;
          case 'search-empty':
            react('confused', 2400);
            break;
        }
      }),
    [navigate, react, say, hush],
  );
  // online / offline
  const wasOnline = useRef(online);
  useEffect(() => {
    if (wasOnline.current && !online) react('sad', 4000);
    if (!wasOnline.current && online) react('happy', 2600);
    wasOnline.current = online;
  }, [online, react]);

  // ---------- activity: typing, idle, sleep, gaze ----------

  useEffect(() => {
    let gazeTimer = 0;
    const look = (x: number, y: number) => {
      const el = root.current?.querySelector('.nova__body');
      if (!el) return;
      const r = el.getBoundingClientRect();
      const dx = x - (r.left + r.width / 2);
      const dy = y - (r.top + r.height / 2);
      gaze.current = {
        y: Math.max(-32, Math.min(32, (dx / Math.max(320, window.innerWidth)) * 70)),
        x: Math.max(-22, Math.min(22, (-dy / Math.max(480, window.innerHeight)) * 60)),
      };
      window.clearTimeout(gazeTimer);
      gazeTimer = window.setTimeout(() => (gaze.current = null), 2600);
    };
    const wake = () => {
      lastActivity.current = Date.now();
      setIdle(0);
      setAsleep((was) => {
        if (was) react('waking', 1600);
        return false;
      });
    };
    const onDown = (e: PointerEvent) => {
      wake();
      look(e.clientX, e.clientY);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') look(e.clientX, e.clientY);
    };
    const onFocus = () => {
      const a = document.activeElement;
      setTyping(!!a && a.matches(TYPING) && !a.closest('[data-nova]'));
    };
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('keydown', wake);
    window.addEventListener('scroll', wake, { passive: true });
    const onBlur = () => window.setTimeout(onFocus, 0);
    document.addEventListener('focusin', onFocus);
    document.addEventListener('focusout', onBlur);
    const tick = window.setInterval(() => {
      const quiet = Date.now() - lastActivity.current;
      setIdle(quiet > IDLE_DROWSY ? 2 : quiet > IDLE_BORED ? 1 : 0);
      setAsleep(nightNow() && quiet > 45e3);
    }, 10e3);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('keydown', wake);
      window.removeEventListener('scroll', wake);
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('focusout', onBlur);
      window.clearInterval(tick);
      window.clearTimeout(gazeTimer);
    };
  }, [react]);

  const mood: Mood = dragging
    ? 'surprised'
    : (reaction ?? (!online ? 'sad' : typing ? 'listening' : asleep ? 'sleeping' : idle === 2 ? 'drowsy' : idle === 1 ? 'bored' : 'idle'));

  // ---------- placement: home spot, stepping aside, peeking while typing ----------

  const [home, setHome] = useState(novaSpot);
  const placeNow = useCallback(() => {
    if (!root.current) return;
    const s = window.innerWidth >= 900 ? 64 : 58;
    setSize(s);
    const b = bounds(s);
    if (tour) {
      setPlace({
        x: xFor(b, home.side),
        y: homeY(b, home.lift),
        side: home.side,
        peek: false,
      });
      return;
    }
    const p = choosePlace(b, home);
    // on phones Nova tucks away while you type, so it never sits on the keyboard's edge
    if (typing && coarse()) p.peek = true;
    setPlace((old) => (old && old.x === p.x && old.y === p.y && old.peek === p.peek && old.side === p.side ? old : p));
  }, [home, typing, tour]);

  useEffect(() => {
    if (!on) return;
    let frame = 0;
    let settle = 0;
    const soon = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        placeNow();
      });
      // and once more after things stop moving (scroll momentum, sheet animations)
      window.clearTimeout(settle);
      settle = window.setTimeout(placeNow, 260);
    };
    soon();
    window.addEventListener('scroll', soon, { passive: true });
    window.addEventListener('resize', soon);
    window.visualViewport?.addEventListener('resize', soon);
    const main = document.getElementById('main');
    const mo = new MutationObserver(soon);
    if (main)
      mo.observe(main, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'hidden', 'open'],
      });
    const safety = window.setInterval(placeNow, 1500);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(settle);
      window.removeEventListener('scroll', soon);
      window.removeEventListener('resize', soon);
      window.visualViewport?.removeEventListener('resize', soon);
      mo.disconnect();
      window.clearInterval(safety);
    };
  }, [on, placeNow, pathname]);

  // ---------- drag to move ----------

  const press = useRef<{
    id: number;
    sx: number;
    sy: number;
    ox: number;
    oy: number;
    moved: boolean;
  } | null>(null);
  const justDragged = useRef(false);

  function onPointerDown(e: ReactPointerEvent<HTMLButtonElement>) {
    if (!place || e.button !== 0) return;
    press.current = {
      id: e.pointerId,
      sx: e.clientX,
      sy: e.clientY,
      ox: e.clientX - place.x,
      oy: e.clientY - place.y,
      moved: false,
    };
  }
  function onPointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    if (!p.moved && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) < 8) return;
    if (!p.moved) {
      p.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragging(true);
      hush();
    }
    const b = bounds(size);
    setDrag({
      x: Math.max(b.minX, Math.min(b.vw - size, e.clientX - p.ox)),
      y: Math.max(b.top, Math.min(b.bottom - size, e.clientY - p.oy)),
    });
  }
  function onPointerUp(e: ReactPointerEvent<HTMLButtonElement>) {
    const p = press.current;
    press.current = null;
    if (!p || p.id !== e.pointerId || !p.moved) return;
    justDragged.current = true;
    window.setTimeout(() => (justDragged.current = false), 50);
    const b = bounds(size);
    const x = drag?.x ?? place?.x ?? 0;
    const y = drag?.y ?? place?.y ?? 0;
    const side = x + size / 2 < (b.minX + b.vw) / 2 ? 'left' : 'right';
    const lift = Math.max(0, b.bottom - size - y);
    setNovaSpot(side, lift);
    setHome({ side, lift });
    setDrag(null);
    setDragging(false);
    react('happy', 1800);
  }

  function onClick() {
    if (justDragged.current) return;
    hush();
    setPanel(true);
  }

  // ---------- tips on their own ----------

  useEffect(() => {
    if (!on || loading || busy || pathname !== '/' || !tourSeen()) return;
    const t = window.setTimeout(() => {
      if (Date.now() - lastTip.current < TIP_GAP || document.querySelector('dialog[open]')) return;
      // first thing each day: offer the day at a glance (the panel opens with it)
      const c = ctxRef.current;
      if (!saidToday('brief') && !saidToday('brief-tip') && c.active.length + c.delivered.length > 0) {
        lastTip.current = Date.now();
        markSaid('brief-tip');
        const hi = novaLang() === 'hi';
        say(hi ? 'आज का हाल तैयार है। देखने के लिए टैप कीजिए।' : 'Your day at a glance is ready. Tap to see it.', 'happy', { kind: 'ask', label: hi ? 'आज का हाल' : 'Today’s brief', question: 'brief' });
        return;
      }
      const next = insights(c).find((l) => !saidToday(l.id));
      if (!next) return;
      lastTip.current = Date.now();
      markSaid(next.id);
      say(next.text, next.mood, next.actions?.[0]);
    }, 2600);
    return () => window.clearTimeout(t);
  }, [on, loading, busy, pathname, say, ctx]);

  function runAction(a: NovaAction) {
    hush();
    if (a.kind === 'go') navigate(a.to);
    else if (a.kind === 'tour') novaEmit({ type: 'tour' });
    else if (a.kind === 'ask') setPanel(true);
  }

  if (!on) return null;

  const pos = drag ?? place;
  const peek = !drag && !!place?.peek && !busy;
  const side = place?.side ?? home.side;
  const style: CSSProperties = pos
    ? ({
        '--nova-size': `${size}px`,
        transform: `translate3d(${pos.x + (peek ? (side === 'right' ? size * 0.58 : -size * 0.58) : 0)}px, ${pos.y}px, 0)`,
      } as CSSProperties)
    : { visibility: 'hidden' };
  const bubbleBelow = (pos?.y ?? 999) < 190;
  const bubbleEntry = bubble?.action?.kind === 'whatsapp' ? active.find((x) => x.id === (bubble.action as { entryId: string }).entryId) : undefined;

  return (
    <div ref={root} data-nova="">
      <div className={`nova${drag ? ' nova--drag' : ''}${peek ? ' nova--peek' : ''}${panel ? ' nova--away' : ''}`} style={style} data-side={side}>
        {bubble && !busy && !drag && (
          <div key={bubble.key} className={`nova-bubble nova-bubble--${side}${bubbleBelow ? ' nova-bubble--below' : ''}`} role="status">
            <p className="nova-bubble__text">{bubble.text}</p>
            {bubble.action &&
              (bubble.action.kind === 'whatsapp' ? (
                bubbleEntry && (bubbleEntry.status === 'ready' ? (
                  <button type="button" className="btn btn--whatsapp btn--sm nova-bubble__act" onClick={() => entryActions.openReadyMessage(bubbleEntry)}>
                    <WhatsAppIcon size={16} /> {bubble.action.label}
                  </button>
                ) : (
                  <WhatsAppLink entry={bubbleEntry} shop={shop} className="btn btn--whatsapp btn--sm nova-bubble__act">
                    {() => <><WhatsAppIcon size={16} />{bubble.action!.label}</>}
                  </WhatsAppLink>
                ))
              ) : (
                <button type="button" className="btn btn--primary btn--sm nova-bubble__act" onClick={() => runAction(bubble.action!)}>
                  {bubble.action.label}
                </button>
              ))}
            <button type="button" className="nova-bubble__close" aria-label="Close" onClick={hush}>
              <X size={14} strokeWidth={2.6} aria-hidden="true" />
            </button>
          </div>
        )}
        <button
          type="button"
          className="nova__button"
          data-tour="nova"
          aria-label="Nova, your shop helper"
          aria-haspopup="dialog"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onClick={onClick}
        >
          <span className="nova__shadow" aria-hidden="true" />
          <NovaFace size={size} mood={mood} gaze={gaze} className="nova__body" animate={!prefersReducedMotion()} />
        </button>
      </div>

      <NovaPanel open={panel} onClose={() => setPanel(false)} ctx={ctx} shop={shop} onTour={() => novaEmit({ type: 'tour' })} />
    </div>
  );
}

export type { NovaLine };
