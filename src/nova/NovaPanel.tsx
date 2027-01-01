/**
 * Talking to Nova. Type or tap the microphone, in English or Hindi; Nova adds
 * entries, changes them, records payments and answers questions about the shop
 * (see agent.ts). The conversation is kept on this device, so Nova remembers it
 * next time; New chat starts over.
 */
import { ArrowUp, Mic, Phone, SquarePen, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useReadyApp } from '../app/AppState';
import { useEntryActions } from '../app/EntryActions';
import { undoDelete, useHiddenEntries } from '../app/pendingDeletes';
import { useTheme } from '../app/theme';
import { EntryRow, WhatsAppIcon, WhatsAppLink } from '../components/entries';
import type { Entry, EntryInput, Shop } from '../data/types';
import { friendlyWriteError, logError } from '../lib/errors';
import { greeting } from '../lib/format';
import { generateEntryId } from '../lib/ids';
import { formatPhone } from '../lib/phone';
import { firstName, formatINR } from '../lib/whatsapp';
import { draftToInput, freshState, respond, type AgentCtx, type AgentState, type Draft, type Effect, type Lang, type Reply } from './agent';
import { briefing, type ShopContext } from './brain';
import { canListen, type ListenError } from './listen';
import { speakable } from './hearing';
import { VoiceChat, type Phase } from './voiceChat';
import { markSaid, novaEmit, novaLang, novaMuted, onPrefs, saidToday, setNovaLang, setNovaMuted, setNovaOn } from './live';
import { NovaFace, prefersReducedMotion, type Mood } from './NovaFace';
import { speak, stopSpeaking } from './voice';

type Msg = { key: string; from: 'me'; text: string } | { key: string; from: 'nova'; reply: Reply; lang: Lang };

interface Saved {
  v: 1;
  msgs: Msg[];
  state: AgentState;
}

interface Props {
  open: boolean;
  onClose: () => void;
  ctx: ShopContext;
  shop: Shop;
  onTour: () => void;
}

const MAX_MSGS = 60;
let seq = 0;
const key = () => `m${Date.now().toString(36)}${++seq}`;

const storeKey = (uid: string) => `rupya:nova-chat:${uid}`;
function load(uid: string, lang: Lang): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(storeKey(uid)) ?? 'null') as Saved | null;
    if (s && s.v === 1 && Array.isArray(s.msgs) && s.state) return s;
  } catch {
    // unreadable: start fresh
  }
  return { v: 1, msgs: [], state: freshState(lang) };
}
function store(uid: string, s: Saved) {
  try {
    localStorage.setItem(storeKey(uid), JSON.stringify({ ...s, msgs: s.msgs.slice(-MAX_MSGS) }));
  } catch {
    // storage full or blocked: the chat still works for now
  }
}

export function NovaPanel({ open, onClose, ctx, shop, onTour }: Props) {
  const { backend, session } = useReadyApp();
  const actions = useEntryActions();
  const hidden = useHiddenEntries();
  const { setPreference } = useTheme();
  const navigate = useNavigate();
  const ref = useRef<HTMLDialogElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const titleId = useId();

  const startLang: Lang = novaLang() ?? 'en';
  const [saved, setSaved] = useState<Saved>(() => load(session.uid, startLang));
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [mood, setMood] = useState<Mood>('happy');
  const [phase, setPhase] = useState<Phase>('off');
  const [live, setLive] = useState({ settled: '', changing: '' });
  const voiceOn = phase !== 'off';
  const listening = phase === 'listening';
  const [muted, setMuted] = useState(novaMuted());
  useEffect(() => onPrefs(() => setMuted(novaMuted())), []);
  const micLang = useRef<Lang>(novaLang() ?? 'hi');
  const chatRef = useRef<VoiceChat | null>(null);
  const openRef = useRef(open);
  openRef.current = open;
  const savedRef = useRef(saved);
  savedRef.current = saved;
  const moodTimer = useRef(0);

  const all = useMemo(() => [...ctx.active, ...ctx.delivered], [ctx.active, ctx.delivered]);
  const allRef = useRef(all);
  allRef.current = all;
  const find = (id: string) => allRef.current.find((e) => e.id === id);

  // open / close the dialog
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
    if (!open) {
      chatRef.current?.stop();
      stopSpeaking();
    }
  }, [open]);

  useEffect(
    () => () => {
      window.clearTimeout(moodTimer.current);
      chatRef.current?.stop();
    },
    [],
  );


  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [saved.msgs.length, busy, open]);

  const update = (fn: (s: Saved) => Saved) => {
    const next = fn(savedRef.current);
    savedRef.current = next;
    setSaved(next);
    store(session.uid, next);
  };

  // The first time Nova opens each day, it starts with the day at a glance (and says it).
  useEffect(() => {
    if (!open || saidToday('brief') || ctx.active.length + ctx.delivered.length === 0) return;
    markSaid('brief');
    const lang = savedRef.current.state.lang;
    const b = briefing(ctx, lang);
    const reply: Reply = { text: b.text, mood: 'happy', links: b.links.map((l) => ({ kind: 'go' as const, to: l.to, label: l.label })) };
    update((s) => ({ ...s, msgs: [...s.msgs, { key: key(), from: 'nova', reply, lang }] }));
    if (!novaMuted()) speak([{ text: speakable(b.text, lang), lang }], { onProgress: () => {}, onEnd: () => {} });
  }, [open]);

  function newChat() {
    chatRef.current?.stop();
    stopSpeaking();
    const fresh: Saved = { v: 1, msgs: [], state: freshState(savedRef.current.state.lang) };
    savedRef.current = fresh;
    setSaved(fresh);
    try {
      localStorage.removeItem(storeKey(session.uid));
    } catch {
      // nothing stored
    }
    setText('');
    setMood('happy');
    input.current?.focus();
  }

  const agentCtx = (): AgentCtx => ({
    entries: allRef.current,
    customers: ctx.customers,
    shopName: shop.shopName,
    upiId: shop.upiId,
    ownerName: ctx.ownerName,
    undoable: [...hidden],
    newId: generateEntryId,
  });

  const inputOf = (e: Entry): EntryInput => ({
    customerName: e.customerName,
    customerPhone: e.customerPhone,
    itemName: e.itemName,
    brandModel: e.brandModel,
    issueDescription: e.issueDescription,
    accessories: e.accessories,
    estimatedCost: e.estimatedCost,
    amountPaid: e.amountPaid,
    expectedCompletionDate: e.expectedCompletionDate,
    internalNotes: e.internalNotes,
  });

  /** Make the change Nova agreed to. Returns what to say after it. */
  async function run(effect: Effect, lang: Lang): Promise<Reply | null> {
    if ('go' in effect) {
      onClose();
      navigate(effect.go);
      return null;
    }
    if ('tour' in effect) {
      onClose();
      onTour();
      return null;
    }
    if ('undo' in effect) {
      effect.undo.forEach(undoDelete);
      return null;
    }
    const { op, ok } = effect;
    const failed = (err?: unknown): Reply => ({
      text: (lang === 'hi' ? 'नहीं हो पाया। ' : 'That didn’t work. ') + (err ? friendlyWriteError(err, session.isAdmin) : lang === 'hi' ? 'फिर से कोशिश कीजिए।' : 'Please try again.'),
      mood: 'sad',
    });
    try {
      switch (op.type) {
        case 'create': {
          const entryInput = draftToInput(op.draft);
          await backend.createEntry(shop.id, session.uid, op.entryId, entryInput);
          void backend.recordUsage(session.uid, { entries: 1 });
          novaEmit({ type: 'entry-created', name: entryInput.customerName, item: entryInput.itemName, returning: !!op.draft.returning });
          break;
        }
        case 'status': {
          const e = find(op.entryId);
          if (!e || !(await actions.setStatus(e, op.to, op.method))) return failed();
          break;
        }
        case 'pay': {
          const e = find(op.entryId);
          if (!e || !(await actions.pay(e, op.method))) return failed();
          break;
        }
        case 'edit': {
          const e = find(op.entryId);
          if (!e) return failed();
          await backend.updateEntry(shop.id, session.uid, e.id, { ...inputOf(e), ...op.patch });
          novaEmit({ type: 'entry-saved' });
          break;
        }
        case 'rename': {
          for (const id of op.entryIds) {
            const e = find(id);
            if (e) await backend.updateEntry(shop.id, session.uid, e.id, { ...inputOf(e), customerName: op.name });
          }
          novaEmit({ type: 'entry-saved' });
          break;
        }
        case 'delete': {
          op.entryIds.forEach((id) => {
            const e = find(id);
            if (e) actions.remove(e);
          });
          break;
        }
        case 'upi':
          await backend.updateShop(session.uid, { shopName: shop.shopName, shopPhone: shop.shopPhone, shopType: shop.shopType, upiId: op.value });
          break;
        case 'theme':
          setPreference(op.value);
          break;
        case 'novaOff':
          onClose();
          setNovaOn(false);
          break;
      }
      return ok;
    } catch (err) {
      logError(`nova:${op.type}`, err);
      return failed(err);
    }
  }

  const busyRef = useRef(false);
  async function send(raw: string) {
    const said = raw.trim().slice(0, 500);
    if (!said || busyRef.current) return;
    const chat = chatRef.current;
    const byVoice = !!chat && chat.current !== 'off';
    if (byVoice) chat.hold(); // a tapped suggestion during a voice chat is answered in it
    const talking = byVoice;
    stopSpeaking();
    setText('');
    update((s) => ({ ...s, msgs: [...s.msgs, { key: key(), from: 'me', text: said }] }));
    busyRef.current = true;
    setBusy(true);
    setMood('thinking');
    // a short beat, so the answer reads as an answer (shorter when talking: silence feels slow)
    await new Promise((r) => window.setTimeout(r, prefersReducedMotion() ? 0 : talking ? 120 : 280));
    const turn = respond(said, savedRef.current.state, agentCtx());
    const lang = turn.state.lang;
    micLang.current = lang;
    setNovaLang(lang);
    const out: Reply[] = turn.replies.filter((r) => r.text);
    update((s) => ({ ...s, state: turn.state, msgs: [...s.msgs, ...out.map((reply) => ({ key: key(), from: 'nova' as const, reply, lang }))] }));
    if (turn.effect) {
      const after = await run(turn.effect, lang);
      if (after) {
        out.push(after);
        update((s) => ({ ...s, msgs: [...s.msgs, { key: key(), from: 'nova', reply: after, lang }] }));
      }
    }
    busyRef.current = false;
    setBusy(false);
    const lastMood = out[out.length - 1]?.mood ?? 'happy';
    setMood(lastMood);
    window.clearTimeout(moodTimer.current);
    moodTimer.current = window.setTimeout(() => setMood('idle'), 6000);
    const answer = out.map((r) => r.text).join(' ');
    // In a voice chat Nova answers out loud and then listens again; typed questions are answered out loud too, unless muted.
    if (talking) {
      if (!openRef.current) chat.stop();
      else chat.say(answer, lang);
    } else if (answer && !novaMuted() && openRef.current) {
      speak([{ text: speakable(answer, lang), lang }], { onProgress: () => {}, onEnd: () => {} });
    }
  }
  const sendRef = useRef(send);
  sendRef.current = send;

  function submit(e: FormEvent) {
    e.preventDefault();
    void send(text);
  }

  // ---- voice chat ----
  const [micNote, setMicNote] = useState<string | null>(null);
  const customersRef = useRef(ctx.customers);
  customersRef.current = ctx.customers;
  function voiceChat(): VoiceChat {
    if (!chatRef.current)
      chatRef.current = new VoiceChat({
        lang: () => micLang.current,
        vocab: () => ({ names: [...new Set([...customersRef.current.map((c) => c.name), ...allRef.current.map((e) => e.customerName)])] }),
        muted: () => novaMuted(),
        onPhase: setPhase,
        onLive: (settled, changing) => setLive({ settled, changing }),
        onUtterance: (t) => void sendRef.current(t),
        onError: (err: ListenError) => {
          const hi = micLang.current === 'hi';
          setMicNote(
            err === 'denied'
              ? hi
                ? 'माइक की अनुमति नहीं मिली। ब्राउज़र की सेटिंग में इस साइट के लिए माइक चालू कीजिए।'
                : 'Microphone access is blocked. Allow it for this site in your browser settings.'
              : err === 'network'
                ? hi
                  ? 'बोलकर बताने के लिए इंटरनेट चाहिए।'
                  : 'Talking to Nova needs the internet.'
                : hi
                  ? 'इस ब्राउज़र में माइक काम नहीं कर रहा। टाइप करके बताइए।'
                  : 'The microphone isn’t working in this browser. Type instead.',
          );
        },
      });
    return chatRef.current;
  }
  function startVoice() {
    if (!canListen()) {
      setMicNote('Talking to Nova isn’t supported in this browser. Type instead.');
      return;
    }
    setMicNote(null);
    stopSpeaking();
    setText('');
    voiceChat().start();
  }
  function endVoice() {
    chatRef.current?.stop();
    window.setTimeout(() => input.current?.focus(), 0);
  }
  function toggleMute() {
    const next = !muted;
    setMuted(next);
    setNovaMuted(next);
    if (next) {
      if (chatRef.current?.current === 'speaking') chatRef.current.tap();
      else stopSpeaking();
    }
  }

  const msgs = saved.msgs;
  const lastNova = [...msgs].reverse().find((m) => m.from === 'nova');
  const faceMood: Mood = listening ? 'listening' : busy || phase === 'thinking' ? 'thinking' : mood;
  const lang = saved.state.lang;
  const hi = lang === 'hi';
  const phaseLabel =
    phase === 'listening'
      ? hi ? 'सुन रही हूँ…' : 'Listening…'
      : phase === 'thinking'
        ? hi ? 'सोच रही हूँ…' : 'Thinking…'
        : phase === 'speaking'
          ? chatRef.current?.canBarge
            ? hi ? 'बीच में बोलकर रोक सकते हैं' : 'Talk or tap to interrupt'
            : hi ? 'रोकने के लिए Nova को छुएँ' : 'Tap Nova to interrupt'
          : hi ? 'बोलने के लिए Nova को छुएँ' : 'Tap Nova to talk';
  const hello =
    lang === 'hi'
      ? `नमस्ते ${firstName(ctx.ownerName)}! बोलिए या लिखिए क्या करना है, जैसे “रवि का सैमसंग फोन आया है, स्क्रीन टूटी है, 1200 रुपये”।`
      : `${greeting()}, ${firstName(ctx.ownerName)}! Tell me what to do, like “Ravi’s Samsung phone, screen broken, ₹1,200”.`;

  return (
    <dialog
      ref={ref}
      className="dialog nova-sheet"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
        // following a link to an entry closes the panel
        else if ((e.target as Element).closest('a[href^="/"]')) onClose();
      }}
    >
      {open && (
        <div className="nova-sheet__inner">
          <header className="nova-sheet__head">
            <NovaFace size={44} mood={faceMood} className="nova-sheet__face" />
            <div className="nova-sheet__who">
              <h2 id={titleId} className="nova-sheet__name">
                Nova
              </h2>
              <p className="nova-sheet__sub" aria-live="polite">
                {voiceOn ? (hi ? 'आवाज़ में बातचीत' : muted ? 'Voice chat · Nova muted' : 'Voice chat') : busy ? (hi ? 'सोच रही हूँ…' : 'Thinking…') : hi ? 'आपकी दुकान की मददगार' : 'Your shop helper'}
              </p>
            </div>
            <button type="button" className="btn btn--plain btn--icon nova-sheet__btn" aria-label={muted ? 'Unmute Nova voice' : 'Mute Nova voice'} title={muted ? 'Unmute spoken responses' : 'Mute spoken responses'} aria-pressed={muted} onClick={toggleMute}>
              {muted ? <VolumeX size={19} aria-hidden="true" /> : <Volume2 size={19} aria-hidden="true" />}
            </button>
            <button type="button" className="btn btn--plain btn--icon nova-sheet__btn" aria-label={lang === 'hi' ? 'नई बातचीत' : 'New chat'} title={lang === 'hi' ? 'नई बातचीत' : 'New chat'} onClick={newChat} disabled={!msgs.length}>
              <SquarePen size={20} strokeWidth={2.2} aria-hidden="true" />
            </button>
            <button type="button" className="btn btn--plain btn--icon nova-sheet__btn" aria-label={lang === 'hi' ? 'बंद करें' : 'Close'} onClick={onClose}>
              <X size={22} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </header>

          <div ref={log} className="nova-log" aria-live="polite">
            {!msgs.length && (
              <div className="nova-msg nova-msg--nova">
                <p className="nova-msg__text">{hello}</p>
              </div>
            )}
            {msgs.map((m) =>
              m.from === 'me' ? (
                <p key={m.key} className="nova-msg nova-msg--me">
                  {m.text}
                </p>
              ) : (
                <NovaMessage key={m.key} msg={m} shop={shop} find={find} hidden={hidden} showQuick={m === lastNova && !busy && phase !== 'listening' && phase !== 'thinking'} onQuick={(t) => void send(t)} onGo={(to) => (onClose(), navigate(to))} onReadyMessage={actions.openReadyMessage} />
              ),
            )}
            {busy && (
              <p className="nova-msg nova-msg--nova nova-typing" aria-label="Nova is thinking">
                <span />
                <span />
                <span />
              </p>
            )}
          </div>

          {micNote && <p className="nova-mic-note">{micNote}</p>}

          {voiceOn ? (
            <div className="nova-voice" data-phase={phase}>
              <button type="button" className="nova-voice__orb" onClick={() => chatRef.current?.tap()} aria-label={phaseLabel}>
                <span className="nova-voice__ring" aria-hidden="true" />
                <NovaFace size={40} mood={faceMood} />
              </button>
              <div className="nova-voice__text" aria-live="polite">
                <p className="nova-voice__phase">{phaseLabel}</p>
                {(phase === 'listening' || phase === 'thinking') && (live.settled || live.changing) ? (
                  <p className="nova-voice__live">
                    {live.settled}
                    {live.changing && <span className="nova-voice__changing"> {live.changing}</span>}
                  </p>
                ) : phase === 'listening' ? (
                  <p className="nova-voice__hint">{hi ? 'आराम से बोलिए, रुककर सोच भी सकते हैं।' : 'Take your time — pause to think if you like.'}</p>
                ) : null}
              </div>
              <button type="button" className="nova-voice__end" onClick={endVoice} aria-label={hi ? 'आवाज़ बातचीत बंद करें' : 'End voice chat'}>
                <X size={20} strokeWidth={2.6} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <form className="nova-ask" onSubmit={submit}>
              {canListen() && (
                <button type="button" className="nova-ask__mic" aria-label={hi ? 'बोलकर बात कीजिए' : 'Talk to Nova'} title={hi ? 'बोलकर बात कीजिए' : 'Talk to Nova'} onClick={startVoice} disabled={busy}>
                  <Mic size={21} strokeWidth={2.3} aria-hidden="true" />
                </button>
              )}
              <input
                ref={input}
                className="nova-ask__input"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={hi ? 'Nova से कहिए…' : 'Tell Nova…'}
                aria-label={hi ? 'Nova से कहिए' : 'Message Nova'}
                maxLength={500}
                enterKeyHint="send"
                autoComplete="off"
              />
              <button type="submit" className="nova-ask__send" aria-label={hi ? 'भेजें' : 'Send'} disabled={!text.trim() || busy}>
                <ArrowUp size={20} strokeWidth={2.8} aria-hidden="true" />
              </button>
            </form>
          )}
        </div>
      )}
    </dialog>
  );
}

// ---------- one message from Nova ----------

function NovaMessage({
  msg,
  shop,
  find,
  hidden,
  showQuick,
  onQuick,
  onGo,
  onReadyMessage,
}: {
  msg: Extract<Msg, { from: 'nova' }>;
  shop: Shop;
  find: (id: string) => Entry | undefined;
  hidden: ReadonlySet<string>;
  showQuick: boolean;
  onQuick: (text: string) => void;
  onGo: (to: string) => void;
  onReadyMessage: (entry: Entry) => void;
}) {
  const { reply, lang } = msg;
  const entries = (reply.entryIds ?? []).map(find).filter((e): e is Entry => !!e);
  const links = (reply.links ?? []).filter((l) => (l.kind === 'undo' ? l.ids.some((id) => hidden.has(id)) : true));
  return (
    <div className="nova-msg nova-msg--nova">
      <p className="nova-msg__text">{reply.text}</p>
      {reply.draft && <DraftCard draft={reply.draft} lang={lang} />}
      {entries.length > 0 && (
        <ul className="group group--icons nova-msg__list">
          {entries.map((e) => (
            <li key={e.id}>
              <EntryRow entry={e} menu={false} />
            </li>
          ))}
        </ul>
      )}
      {links.length > 0 && (
        <div className="nova-msg__actions">
          {links.map((l, i) => {
            if (l.kind === 'whatsapp') {
              const e = find(l.entryId);
              return e ? e.status === 'ready' ? (
                <button key={i} type="button" className="btn btn--whatsapp btn--sm" onClick={() => onReadyMessage(e)}>
                  <WhatsAppIcon size={16} /> Tell customer it’s ready
                </button>
              ) : (
                <WhatsAppLink key={i} entry={e} shop={shop} className="btn btn--whatsapp btn--sm">
                  {(label) => <><WhatsAppIcon size={16} />{label}</>}
                </WhatsAppLink>
              ) : null;
            }
            if (l.kind === 'call') {
              const e = find(l.entryId);
              return e ? (
                <a key={i} className="btn btn--secondary btn--sm" href={`tel:${e.customerPhone}`}>
                  <Phone size={15} strokeWidth={2.4} aria-hidden="true" />
                  {lang === 'hi' ? 'कॉल' : 'Call'}
                </a>
              ) : null;
            }
            if (l.kind === 'undo') {
              return (
                <button key={i} type="button" className="btn btn--secondary btn--sm" onClick={() => l.ids.forEach(undoDelete)}>
                  {l.label}
                </button>
              );
            }
            if (l.kind === 'go') {
              return (
                <button key={i} type="button" className="btn btn--secondary btn--sm" onClick={() => onGo(l.to)}>
                  {l.label}
                </button>
              );
            }
            return null;
          })}
        </div>
      )}
      {showQuick && reply.quick && (
        <div className="nova-msg__quick" role="group">
          {reply.quick.map((q) => (
            <button key={q.label} type="button" className="pick" onClick={() => onQuick(q.say)}>
              {q.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function DraftCard({ draft, lang }: { draft: Draft; lang: Lang }) {
  const hi = lang === 'hi';
  const rows: [string, string][] = [];
  if (draft.customerName) rows.push([hi ? 'ग्राहक' : 'Customer', draft.customerName + (draft.returning ? (hi ? ' · पुराने' : ' · returning') : '')]);
  if (draft.customerPhone) rows.push([hi ? 'फोन' : 'Phone', formatPhone(draft.customerPhone)]);
  if (draft.itemName || draft.brandModel) rows.push([hi ? 'सामान' : 'Item', [draft.itemName, draft.brandModel].filter(Boolean).join(' · ')]);
  if (draft.issueDescription) rows.push([hi ? 'समस्या' : 'Problem', draft.issueDescription]);
  if (draft.estimatedCost !== undefined) rows.push([hi ? 'कीमत' : 'Price', formatINR(draft.estimatedCost)]);
  if (draft.amountPaid !== undefined) rows.push([hi ? 'एडवांस' : 'Advance', formatINR(draft.amountPaid)]);
  if (draft.expectedCompletionDate) {
    const [y, m, d] = draft.expectedCompletionDate.split('-').map(Number);
    rows.push([hi ? 'कब तक' : 'Ready by', new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(y, m - 1, d))]);
  }
  if (!rows.length) return null;
  return (
    <dl className="nova-draft">
      {rows.map(([k, v]) => (
        <div key={k} className="nova-draft__row">
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
