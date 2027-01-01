/**
 * The app tour. The screen dims and only the control being explained stays lit, with a card from
 * Nova. First Nova asks Hindi or English; then each step is shown (and spoken, if the device has a
 * voice) in that language, captions following the voice. Runs once per device the first time Home
 * opens; Settings → App tour replays it. Skip, Got it, Escape and the phone's back button close it.
 */
import { RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { markTourSeen, novaEmit, novaLang, novaMuted, onNova, setNovaLang, setNovaMuted, tourSeen } from './live';
import { NovaFace, prefersReducedMotion, type Mood } from './NovaFace';
import { bestVoice, loadVoices, sentencesOf, speak, speechSupported, stopSpeaking, type Lang, type Progress, type Segment } from './voice';

type Both = Record<Lang, string>;

interface Step {
  target: string;
  mood: Mood;
  title: Both;
  body: Both;
}

// Every line says what the control does today. Button names stay in English in the Hindi lines,
// because that's what people see on screen. Nova speaks as "she" in Hindi.
const STEPS: Step[] = [
  {
    target: 'new-entry',
    mood: 'working',
    title: { en: 'Add an item', hi: 'नया सामान जोड़ें' },
    body: {
      en: 'When a customer hands you something, tap New Entry. Name, phone number and device are needed; the problem, price and date are optional.',
      hi: 'जब कोई कस्टमर सामान दे, तो New Entry दबाइए। नाम, फ़ोन नंबर और डिवाइस ज़रूरी हैं; खराबी, दाम और तारीख़ चाहें तो लिखिए।',
    },
  },
  {
    target: 'tiles',
    mood: 'curious',
    title: { en: 'Your counts', hi: 'आपकी गिनती' },
    body: {
      en: 'How many items are in progress and ready for pickup. Tap one to show only those below, and tap again to show all. Due is money still owed on items you’ve given back: tap it to send reminders.',
      hi: 'कितना सामान In Progress में है और कितना Ready है, यहाँ दिखता है। किसी पर दबाने से नीचे सिर्फ़ वही दिखेंगे, दोबारा दबाने पर सब। Due में वो पैसे हैं जो दिए हुए सामान पर बाकी हैं: दबाकर याद दिला सकते हैं।',
    },
  },
  {
    target: 'search',
    mood: 'searching',
    title: { en: 'Search', hi: 'सर्च' },
    body: {
      en: 'Find an entry by customer name, phone number, item, model or entry number.',
      hi: 'कस्टमर का नाम, फ़ोन नंबर, सामान, मॉडल या एंट्री नंबर लिखकर कोई भी एंट्री ढूँढिए।',
    },
  },
  {
    target: 'nav-customers',
    mood: 'proud',
    title: { en: 'Customers', hi: 'कस्टमर' },
    body: {
      en: 'Everyone you’ve served, most visits first. Open a customer to see every visit, or tap New Visit to start an entry with their details filled in.',
      hi: 'आपके सारे कस्टमर, सबसे ज़्यादा आने वाले सबसे ऊपर। किसी कस्टमर को खोलकर उनकी हर विज़िट देखिए, या New Visit दबाकर उनकी जानकारी भरी हुई नई एंट्री शुरू कीजिए।',
    },
  },
  {
    target: 'nova',
    mood: 'happy',
    title: { en: 'That’s me, Nova', hi: 'मैं हूँ नोवा' },
    body: {
      en: 'Tap me to see what’s ready or late, and to ask about your shop. Drag me anywhere; I move aside when I’m over a button.',
      hi: 'मुझे दबाकर देखिए क्या Ready है या लेट है, और अपनी दुकान के बारे में पूछिए। मुझे कहीं भी खिसका सकते हैं; बटन के ऊपर आने पर मैं खुद हट जाती हूँ।',
    },
  },
];

const ASK: Segment[] = [
  { lang: 'hi', text: 'नमस्ते! आप कौन सी भाषा पसंद करेंगे, हिन्दी या English?' },
  { lang: 'en', text: 'Hi! Would you like Hindi or English?' },
];

const UI: Record<Lang, Record<string, string>> = {
  en: {
    skip: 'Skip',
    next: 'Next',
    done: 'Got it',
    mute: 'Mute Nova',
    unmute: 'Turn Nova’s voice on',
    replay: 'Say it again',
    noVoice: 'This device has no English voice, so I’ll show the words only.',
  },
  hi: {
    skip: 'छोड़ें',
    next: 'आगे',
    done: 'ठीक है',
    mute: 'आवाज़ बंद करें',
    unmute: 'आवाज़ चालू करें',
    replay: 'फिर से सुनें',
    noVoice: 'इस फ़ोन में हिन्दी आवाज़ नहीं है, इसलिए मैं सिर्फ़ लिखकर दिखाऊँगी।',
  },
};

const PAD = 8;
const IDLE: Progress = { sentence: -1, spokenTo: null };

const find = (target: string) =>
  [...document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`)].find((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  }) ?? null;

/** The target's own corner radius; for a plain wrapper, its first child's. */
function radiusOf(el: HTMLElement): number {
  const own = parseFloat(getComputedStyle(el).borderTopLeftRadius);
  if (own > 0) return own;
  const child = el.firstElementChild as HTMLElement | null;
  const inner = child ? parseFloat(getComputedStyle(child).borderTopLeftRadius) : 0;
  return inner > 0 ? inner : 12;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
}

/** The words, lighting up as Nova says them. */
function Caption({ segments, progress, speaking, id }: { segments: Segment[]; progress: Progress; speaking: boolean; id?: string }) {
  const sentences = sentencesOf(segments);
  return (
    <p className={`nova-caption${speaking ? ' is-speaking' : ''}`} id={id}>
      {sentences.map((s, n) => {
        const brk = n > 0 && sentences[n - 1].lang !== s.lang;
        const gap = n > 0 && !brk ? ' ' : '';
        if (!speaking) {
          return (
            <span key={n} lang={s.lang}>
              {brk && <br />}
              {gap}
              {s.text}
            </span>
          );
        }
        const state = n < progress.sentence ? 'said' : n === progress.sentence ? 'now' : 'next';
        let said = '';
        let rest = s.text;
        if (state === 'now' && progress.spokenTo != null) {
          const cut = Math.max(0, Math.min(s.text.length, progress.spokenTo - s.start));
          said = s.text.slice(0, cut);
          rest = s.text.slice(cut);
        }
        return (
          <span key={n} lang={s.lang} className={`nova-caption__s nova-caption__s--${state}`}>
            {brk && <br />}
            {gap}
            {said && <span className="nova-caption__said">{said}</span>}
            {rest}
          </span>
        );
      })}
    </p>
  );
}

export function NovaTour({ onDone }: { onDone: (finished: boolean, lang: Lang) => void }) {
  // only steps whose control is on this screen (no Nova when it's turned off, and so on)
  const [steps] = useState(() => STEPS.filter((s) => find(s.target)));
  const [lang, setLang] = useState<Lang | null>(null); // null = still asking
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [muted, setMuted] = useState(novaMuted);
  const [progress, setProgress] = useState<Progress>(IDLE);
  const [speaking, setSpeaking] = useState(false);
  const [noVoice, setNoVoice] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const asking = lang === null;
  const step = steps[Math.min(i, steps.length - 1)];
  const last = i >= steps.length - 1;
  const canSpeak = speechSupported();
  const t = UI[lang ?? 'en'];

  // ---------- voice ----------

  const sayLine = useCallback(
    (segments: Segment[], quiet: boolean): boolean => {
      setProgress(IDLE);
      if (quiet || !canSpeak) {
        stopSpeaking();
        setSpeaking(false);
        return true;
      }
      let ended = false;
      let failed = false;
      const ok = speak(segments, {
        onProgress: setProgress,
        onEnd: (completed) => {
          ended = true;
          failed = !completed;
          setSpeaking(false);
        },
      });
      setSpeaking(ok && !ended);
      return ok && !failed;
    },
    [canSpeak],
  );

  const sayStep = (index: number, l: Lang, quiet = muted) => {
    const s = steps[Math.min(index, steps.length - 1)];
    if (!s) return;
    const ok = sayLine([{ lang: l, text: s.body[l] }], quiet);
    setNoVoice(!quiet && canSpeak && !ok);
  };
  const askAloud = (quiet = muted) =>
    sayLine(
      ASK.filter((s) => bestVoice(s.lang)),
      quiet,
    );

  // ask the question out loud when the tour opens (in whichever languages this device can speak)
  useEffect(() => {
    let gone = false;
    void loadVoices().then(() => {
      if (!gone && !novaMuted())
        sayLine(
          ASK.filter((s) => bestVoice(s.lang)),
          false,
        );
    });
    return () => {
      gone = true;
      stopSpeaking();
    };
  }, [sayLine]);

  // stop talking if the app goes to the background
  useEffect(() => {
    const away = () => {
      if (document.visibilityState === 'hidden') {
        stopSpeaking();
        setSpeaking(false);
      }
    };
    document.addEventListener('visibilitychange', away);
    return () => document.removeEventListener('visibilitychange', away);
  }, []);

  // Speaking starts inside the tap that moves the tour on, so phones that only allow sound after a
  // tap (iPhone) still play it.
  function choose(l: Lang) {
    setNovaLang(l);
    setLang(l);
    setI(0);
    sayStep(0, l);
  }
  function next() {
    if (!lang) return;
    if (last) return finish(true);
    setI(i + 1);
    sayStep(i + 1, lang);
  }
  const finish = useCallback(
    (done: boolean) => {
      stopSpeaking();
      onDone(done, lang ?? novaLang() ?? 'en');
    },
    [onDone, lang],
  );
  function toggleMute() {
    const m = !muted;
    setMuted(m);
    setNovaMuted(m);
    if (m) {
      stopSpeaking();
      setSpeaking(false);
      setProgress(IDLE);
    } else if (lang) sayStep(i, lang, false);
    else askAloud(false);
  }
  function replay() {
    if (lang) sayStep(i, lang, false);
    else askAloud(false);
  }

  // ---------- spotlight ----------

  const target = asking ? null : (step?.target ?? null);
  const measure = useCallback(() => {
    const el = target ? find(target) : null;
    if (!el) return setBox(null);
    const r = el.getBoundingClientRect();
    const h = r.height + PAD * 2;
    setBox({ x: r.left - PAD, y: r.top - PAD, w: r.width + PAD * 2, h, r: Math.min(radiusOf(el) + PAD, h / 2) });
  }, [target]);

  useLayoutEffect(() => {
    const el = target ? find(target) : null;
    // bring it into view first (never the fixed tab bar or side bar), then measure once it settles
    if (el && !el.closest('.tabbar, .sidebar, [data-nova]')) {
      const r = el.getBoundingClientRect();
      const fits = r.top >= 80 && r.bottom <= window.innerHeight - 260;
      if (!fits) window.scrollTo({ top: Math.max(0, window.scrollY + r.top - 120), behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    }
    measure();
    const tm = window.setTimeout(measure, 380);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, { passive: true });
    return () => {
      window.clearTimeout(tm);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure);
    };
  }, [target, measure]);

  // focus the main button of each card
  useEffect(() => {
    primary.current?.focus({ preventScroll: true });
  }, [i, asking]);

  // the page underneath can't scroll while the tour is open
  useEffect(() => {
    const html = document.documentElement;
    const prev = [html.style.overflow, document.body.style.overflow];
    html.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      html.style.overflow = prev[0];
      document.body.style.overflow = prev[1];
    };
  }, []);

  // Escape closes; Tab stays inside the card
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        finish(false);
      } else if (e.key === 'Tab') {
        const buttons = [...(cardRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
        if (!buttons.length) return;
        const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
        e.preventDefault();
        buttons[(at + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finish]);

  if (!steps.length) return null;

  // the card: 14px below the lit control when there's room, otherwise 14px above
  const vh = window.innerHeight;
  const below = box ? box.y + box.h + 230 < vh : true;
  const cardStyle: CSSProperties = box
    ? below
      ? { top: `max(${box.y + box.h + 14}px, calc(env(safe-area-inset-top) + 16px))` }
      : { bottom: `max(${vh - box.y + 14}px, calc(env(safe-area-inset-bottom) + 16px))` }
    : { top: '50%', transform: 'translateY(-50%)' };

  const voiceButtons = canSpeak && (
    <div className="tour-card__voice">
      <button type="button" className="tour-card__icon" onClick={replay} aria-label={t.replay} disabled={muted}>
        <RotateCcw size={16} strokeWidth={2.4} aria-hidden="true" />
      </button>
      <button type="button" className="tour-card__icon" onClick={toggleMute} aria-label={muted ? t.unmute : t.mute} aria-pressed={muted}>
        {muted ? <VolumeX size={17} strokeWidth={2.4} aria-hidden="true" /> : <Volume2 size={17} strokeWidth={2.4} aria-hidden="true" />}
      </button>
    </div>
  );

  return createPortal(
    <div className="tour" role="dialog" aria-modal="true" aria-label="App tour" data-nova="">
      {/* the spotlight: a lit window onto the real control, everything else dimmed */}
      <div
        className="tour__spot"
        aria-hidden="true"
        data-target={box ? target : undefined}
        style={
          box
            ? {
                left: box.x,
                top: box.y,
                width: box.w,
                height: box.h,
                borderRadius: box.r,
                boxShadow: '0 0 0 200vmax var(--tour-scrim), 0 0 0 1.5px var(--tour-ring)',
              }
            : { left: '50%', top: '50%', width: 0, height: 0, borderRadius: 0, boxShadow: '0 0 0 200vmax var(--tour-scrim)' }
        }
      />
      {/* catches every tap so nothing underneath can be pressed */}
      <div className="tour__catch" onClick={(e) => e.stopPropagation()} />

      {asking ? (
        <div ref={cardRef} key="ask" className="tour-card" style={{ top: '50%', transform: 'translateY(-50%)' }}>
          <div className="tour-card__head">
            <NovaFace size={52} mood={speaking ? 'happy' : 'curious'} />
            <div className="tour-card__text">
              <h2 className="tour-card__title" lang="hi">
                भाषा चुनें · Language
              </h2>
              <Caption segments={ASK} progress={progress} speaking={speaking} />
            </div>
            {voiceButtons}
          </div>
          <div className="tour-card__langs">
            <button ref={primary} type="button" className={`nova-lang${novaLang() === 'hi' ? ' is-last' : ''}`} lang="hi" onClick={() => choose('hi')}>
              <span className="nova-lang__big">हिन्दी</span>
              <span className="nova-lang__small">Hindi</span>
            </button>
            <button type="button" className={`nova-lang${novaLang() === 'en' ? ' is-last' : ''}`} onClick={() => choose('en')}>
              <span className="nova-lang__big">English</span>
              <span className="nova-lang__small" lang="hi">
                अंग्रेज़ी
              </span>
            </button>
          </div>
          <div className="tour-card__foot tour-card__foot--center">
            <button type="button" className="btn btn--plain btn--sm" onClick={() => finish(false)}>
              Skip
            </button>
          </div>
        </div>
      ) : (
        <div ref={cardRef} key={step.target} className="tour-card" style={cardStyle} lang={lang}>
          <div className="tour-card__head">
            <NovaFace size={52} mood={step.mood} />
            <div className="tour-card__text">
              <h2 className="tour-card__title">{step.title[lang]}</h2>
              <Caption segments={[{ lang, text: step.body[lang] }]} progress={progress} speaking={speaking} />
              {noVoice && <p className="tour-card__note">{UI[lang].noVoice}</p>}
            </div>
            {voiceButtons}
          </div>
          <div className="tour-card__foot">
            <div className="tour-card__dots" aria-label={`${i + 1} / ${steps.length}`}>
              {steps.map((s, k) => (
                <span key={s.target} className={k === i ? 'is-on' : undefined} />
              ))}
            </div>
            <div className="tour-card__buttons">
              {!last && (
                <button type="button" className="btn btn--plain btn--sm" onClick={() => finish(false)}>
                  {t.skip}
                </button>
              )}
              <button ref={primary} type="button" className="btn btn--primary btn--sm tour-card__next" onClick={next}>
                {last ? t.done : t.next}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}

/**
 * Starts the tour once per device the first time Home opens (about a second after it loads, when
 * nothing else is open), and whenever something asks for it (Settings → App tour, Nova).
 */
export function AppTour() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const pathRef = useRef(pathname);
  pathRef.current = pathname;

  // first visit to Home on this device
  useEffect(() => {
    if (open || pathname !== '/' || tourSeen()) return;
    const tick = window.setInterval(() => {
      if (pathRef.current !== '/' || document.querySelector('dialog[open], .nova-bubble')) return;
      window.clearInterval(tick);
      setOpen(true);
    }, 1000);
    return () => window.clearInterval(tick);
  }, [pathname, open]);

  // replay on request: Home first, then start
  useEffect(
    () =>
      onNova((e) => {
        if (e.type !== 'tour') return;
        if (pathRef.current !== '/') navigate('/');
        window.setTimeout(() => setOpen(true), 400);
      }),
    [navigate],
  );

  // the phone's back button closes the tour instead of leaving the screen
  useEffect(() => {
    if (!open) return;
    novaEmit({ type: 'tour-open' });
    if (!window.history.state?.rupyaTour) window.history.pushState({ ...window.history.state, rupyaTour: true }, '');
    const onPop = () => {
      if (!window.history.state?.rupyaTour) close(false, novaLang() ?? 'en', true);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
    // close is stable enough here: it only reads setters
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function close(finished: boolean, lang: Lang, fromBack = false) {
    markTourSeen();
    setOpen(false);
    if (!fromBack && window.history.state?.rupyaTour) window.history.back();
    novaEmit({ type: 'tour-done', finished, lang });
  }

  return open ? <NovaTour onDone={(f, l) => close(f, l)} /> : null;
}
