/**
 * Yoga, built like workouts: ready-made templates (Surya Namaskar and classical sequences) and
 * your own, where you pick the asanas and set how long to hold each. Start plays a guided timer:
 * a ring counting down each hold, the next pose shown ahead, a tick between poses and a chime at
 * the end of each hold.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, ChevronRight, Flower2, Minus, Pause, Play, Plus, Search, SkipBack, SkipForward, Sun, X } from 'lucide-react';
import {
  ASANAS, asanaById, BUILT_IN, flowPlan, FLOW_MAX, fmtHold, fmtTotal, HOLD_MAX, HOLD_MIN, planSeconds, SURYA, SURYA_ROUNDS, suryaPlan, YOGA_GROUPS,
  type Asana, type FlowItem, type YogaFlow, type YogaStep,
} from '../lib/yoga';
import { uid } from '../lib/programs';
import { dayKey } from '../lib/streak';
import { addStretch } from '../store/recovery';
import { putFlow, removeFlow, useFlows } from '../store/yoga';
import { Figure } from '../ui/Figure';
import { Button, Card, Confirm, cx, IconButton, Screen, Sheet, toast } from '../ui/kit';
import { haptic, play } from '../ui/sound';
import { setUI, useUI } from '../ui/uiState';

const flowSecs = (f: YogaFlow) => planSeconds(flowPlan(f.items));
const SURYA_BREATH = [4, 5, 6, 8];

export function Yoga() {
  const open = useUI((u) => u.yoga);
  const mine = useFlows();
  const [viewId, setViewId] = useState<string | null>(null);
  const [draft, setDraft] = useState<YogaFlow | null>(null);
  const [plan, setPlan] = useState<{ steps: YogaStep[]; title: string } | null>(null);
  const [info, setInfo] = useState<Asana | null>(null);
  const [library, setLibrary] = useState(false);
  const all = [...BUILT_IN, ...mine];
  const view = all.find((f) => f.id === viewId) ?? null;
  return (
    <>
      <Screen open={open} onOpenChange={(v) => setUI({ yoga: v })}>
        {(close) => <Home close={close} mine={mine} onOpen={setViewId} onNew={() => setDraft({ id: '', name: '', items: [], createdAt: 0 })} onLibrary={() => setLibrary(true)} />}
      </Screen>
      <Screen open={!!view} onOpenChange={(v) => !v && setViewId(null)} z={45}>
        {(close) =>
          view ? (
            <FlowView
              f={view}
              close={close}
              onStart={(steps) => setPlan({ steps, title: view.name })}
              onEdit={() => setDraft(view.builtIn ? { id: '', name: `${view.name} (mine)`, items: view.items.map((x) => ({ ...x })), createdAt: 0 } : { ...view, items: view.items.map((x) => ({ ...x })) })}
              onInfo={setInfo}
            />
          ) : null
        }
      </Screen>
      <Screen open={!!draft} onOpenChange={(v) => !v && setDraft(null)} z={50}>
        {(close) => (draft ? <Editor draft={draft} close={close} onSaved={(id) => setViewId(id)} onDeleted={() => setViewId(null)} onInfo={setInfo} /> : null)}
      </Screen>
      <Screen open={!!plan} onOpenChange={(v) => !v && setPlan(null)} z={55}>
        {(close) => (plan ? <Session steps={plan.steps} title={plan.title} close={close} /> : null)}
      </Screen>
      <Library open={library} onOpenChange={setLibrary} onPick={setInfo} />
      <PoseInfo a={info} onClose={() => setInfo(null)} onPractise={(a, secs) => (setInfo(null), setPlan({ steps: flowPlan([{ asana: a.id, secs }]), title: a.sanskrit }))} />
    </>
  );
}

function Header({ close, title, right }: { close: () => void; title: string; right?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 px-4 pt-safe-4 pb-3">
      <IconButton label="Close" onClick={close}>
        <X size={22} />
      </IconButton>
      <h1 className="display text-[24px] text-ink flex-1 min-w-0 truncate">{title}</h1>
      {right}
    </div>
  );
}

/** A template as a glass tile: its first pose drawn, the name, how many poses and how long. */
function FlowTile({ f, onOpen }: { f: YogaFlow; onOpen: () => void }) {
  const first = asanaById(f.cover ?? f.items[0]?.asana ?? '');
  return (
    <button onClick={() => (play('select'), onOpen())} className="btn text-left">
      <Card className="h-full p-3 flex flex-col">
        <span className="h-[72px] rounded-[12px] bg-sunk flex items-center justify-center overflow-hidden">{first ? <Figure id={first.pose} size={84} at={0} decorative /> : <Flower2 size={24} className="text-dim" />}</span>
        <span className="block text-[15px] font-bold text-ink mt-2.5 leading-tight line-clamp-2">{f.name}</span>
        <span className="block text-[12px] text-muted mt-1 num">
          {f.items.length} {f.items.length === 1 ? 'pose' : 'poses'} · {fmtTotal(flowSecs(f))}
        </span>
      </Card>
    </button>
  );
}

function Home({ close, mine, onOpen, onNew, onLibrary }: { close: () => void; mine: YogaFlow[]; onOpen: (id: string) => void; onNew: () => void; onLibrary: () => void }) {
  const sorted = [...mine].sort((a, b) => a.createdAt - b.createdAt);
  const surya = BUILT_IN.find((f) => f.surya)!;
  return (
    <div className="flex-1 flex flex-col min-h-0">
      <Header
        close={close}
        title="Yoga"
        right={
          <Button size="sm" onClick={() => (play('select'), onNew())}>
            <Plus size={16} /> New
          </Button>
        }
      />
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-8">
        {/* Surya Namaskar, the classic: a featured card */}
        <button onClick={() => (play('select'), onOpen(surya.id))} className="btn w-full text-left">
          <Card className="relative overflow-hidden p-4 flex items-center gap-4">
            <span aria-hidden className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(120% 140% at 100% 0%, rgb(var(--heat) / 0.16), transparent 60%)' }} />
            <span className="relative w-[84px] h-[84px] rounded-[18px] bg-sunk flex items-center justify-center shrink-0">
              <Figure id="yoga-hasta-uttanasana" size={92} at={0} decorative />
            </span>
            <span className="relative flex-1 min-w-0">
              <span className="flex items-center gap-1.5 text-[12px] font-semibold text-heat">
                <Sun size={13} /> Sun salutation
              </span>
              <span className="block display text-[22px] text-ink mt-0.5 leading-tight">Surya Namaskar</span>
              <span className="block text-[13px] text-muted mt-1">12 positions on the breath</span>
            </span>
            <ChevronRight size={20} className="relative text-dim shrink-0" />
          </Card>
        </button>
        <button onClick={() => (play('select'), onLibrary())} className="btn w-full text-left mt-2.5">
          <Card className="p-3.5 flex items-center gap-3.5">
            <span className="w-12 h-12 rounded-[14px] bg-sunk flex items-center justify-center shrink-0 overflow-hidden">
              <Figure id="yoga-vrikshasana" size={52} at={0} decorative />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-[16px] font-bold text-ink">Single poses</span>
              <span className="block text-[13px] text-muted mt-0.5 num">{ASANAS.length} asanas · hold any one with your own timer</span>
            </span>
            <ChevronRight size={20} className="text-dim shrink-0" />
          </Card>
        </button>
        <h3 className="text-[13px] font-semibold text-muted mt-7 mb-2 px-1">Ready-made</h3>
        <div className="grid grid-cols-2 gap-2.5">
          {BUILT_IN.filter((f) => !f.surya).map((f) => (
            <FlowTile key={f.id} f={f} onOpen={() => onOpen(f.id)} />
          ))}
        </div>
        <h3 className="text-[13px] font-semibold text-muted mt-7 mb-2 px-1">Yours</h3>
        {sorted.length ? (
          <div className="grid grid-cols-2 gap-2.5">
            {sorted.map((f) => (
              <FlowTile key={f.id} f={f} onOpen={() => onOpen(f.id)} />
            ))}
          </div>
        ) : (
          <p className="text-[14px] text-dim px-1 leading-snug">Tap New to make your own: pick the poses and set how long to hold each.</p>
        )}
      </div>
    </div>
  );
}

function PoseRow({ it, onInfo }: { it: FlowItem; onInfo: (a: Asana) => void }) {
  const a = asanaById(it.asana);
  if (!a) return null;
  return (
    <button onClick={() => (play('select'), onInfo(a))} className="w-full flex items-center gap-3 px-3 py-2.5 text-left active:bg-sunk">
      <span className="w-[56px] h-[46px] rounded-[10px] bg-sunk flex items-center justify-center shrink-0 overflow-hidden">
        <Figure id={a.pose} size={56} at={0} decorative />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] font-bold text-ink truncate">{a.sanskrit}</span>
        <span className="block text-[13px] text-muted truncate">{a.english}</span>
      </span>
      <span className="text-[13px] text-dim shrink-0 text-right num">
        {fmtHold(it.secs)}
        {a.sides && <span className="block text-[11px]">each side</span>}
      </span>
    </button>
  );
}

function FlowView({ f, close, onStart, onEdit, onInfo }: { f: YogaFlow; close: () => void; onStart: (s: YogaStep[]) => void; onEdit: () => void; onInfo: (a: Asana) => void }) {
  const [rounds, setRounds] = useState(3);
  const [breath, setBreath] = useState(5);
  const plan = useMemo(() => (f.surya ? suryaPlan(rounds, breath) : flowPlan(f.items)), [f, rounds, breath]);
  const total = planSeconds(plan);
  return (
    <div className="flex-1 flex flex-col min-h-0">
      <Header
        close={close}
        title={f.name}
        right={
          !f.surya && (
            <Button size="sm" onClick={() => (play('select'), onEdit())}>
              {f.builtIn ? 'Copy' : 'Edit'}
            </Button>
          )
        }
      />
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-4">
        <p className="text-[14px] text-muted px-1 -mt-1 mb-4 leading-snug">
          {f.note ? `${f.note}. ` : ''}
          {!f.surya && (
            <span className="num">
              {f.items.length} {f.items.length === 1 ? 'pose' : 'poses'}, about {fmtTotal(total)}. Tap a pose to see how.
            </span>
          )}
        </p>
        {f.surya ? (
          <>
            <div className="text-[13px] font-semibold text-muted mb-2 px-1">Rounds (right leg, then left)</div>
            <div className="grid grid-cols-4 gap-2">
              {SURYA_ROUNDS.map((r) => (
                <button key={r} onClick={() => (play('select'), setRounds(r))} className={cx('btn h-11 rounded-[12px] text-[15px] font-semibold num', rounds === r ? 'bg-ink text-ground' : 'bg-sunk text-ink')}>
                  {r}
                </button>
              ))}
            </div>
            <div className="text-[13px] font-semibold text-muted mt-4 mb-2 px-1">Seconds a position</div>
            <div className="grid grid-cols-4 gap-2">
              {SURYA_BREATH.map((b) => (
                <button key={b} onClick={() => (play('select'), setBreath(b))} className={cx('btn h-11 rounded-[12px] text-[15px] font-semibold num', breath === b ? 'bg-ink text-ground' : 'bg-sunk text-ink')}>
                  {b} s
                </button>
              ))}
            </div>
            <Card className="mt-5 divide-y divide-rule overflow-hidden">
              {SURYA.map((p, k) => (
                <div key={k} className="flex items-center gap-3 px-3 py-2">
                  <span className="w-5 text-[13px] font-bold text-heat num text-center shrink-0">{k + 1}</span>
                  <span className="w-[52px] h-[43px] rounded-[9px] bg-sunk flex items-center justify-center shrink-0 overflow-hidden">
                    <Figure id={p.pose} size={52} at={0} decorative />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-semibold text-ink truncate">{p.name}</span>
                    <span className="block text-[12px] text-muted truncate">{p.english}</span>
                  </span>
                </div>
              ))}
            </Card>
            <p className="text-[12px] text-dim text-center mt-3 leading-snug">Leave it out if you’re pregnant or have a back, wrist or heart problem.</p>
          </>
        ) : (
          <Card className="divide-y divide-rule overflow-hidden">
            {f.items.map((it, k) => (
              <PoseRow key={k} it={it} onInfo={onInfo} />
            ))}
          </Card>
        )}
      </div>
      <div className="px-4 pt-2" style={{ paddingBottom: 'calc(16px + env(safe-area-inset-bottom))' }}>
        <Button kind="primary" size="lg" className="w-full" disabled={!plan.length} onClick={() => (play('select'), onStart(plan))}>
          Start · {fmtTotal(total)}
        </Button>
      </div>
    </div>
  );
}

/** Make or change a template: a name, the poses in order, and how long to hold each. */
function Editor({ draft, close, onSaved, onDeleted, onInfo }: { draft: YogaFlow; close: () => void; onSaved: (id: string) => void; onDeleted: () => void; onInfo: (a: Asana) => void }) {
  const [name, setName] = useState(draft.name);
  const [items, setItems] = useState<FlowItem[]>(draft.items);
  const [picking, setPicking] = useState(false);
  const [del, setDel] = useState(false);
  const isNew = !draft.id;
  const can = name.trim().length > 0 && items.length > 0;
  const total = planSeconds(flowPlan(items));
  const set = (k: number, it: FlowItem | null) => setItems((xs) => (it ? xs.map((x, j) => (j === k ? it : x)) : xs.filter((_, j) => j !== k)));
  const move = (k: number, d: -1 | 1) =>
    setItems((xs) => {
      const j = k + d;
      if (j < 0 || j >= xs.length) return xs;
      const next = [...xs];
      [next[k], next[j]] = [next[j], next[k]];
      return next;
    });
  const step = (s: number, d: 1 | -1) => {
    const by = s < 60 || (s === 60 && d < 0) ? 5 : 15;
    return Math.max(HOLD_MIN, Math.min(HOLD_MAX, s + d * by));
  };
  const save = () => {
    if (!can) return;
    const id = draft.id || uid();
    putFlow({ id, name: name.trim().slice(0, 40), items, createdAt: draft.createdAt || Date.now() });
    play('select');
    toast(isNew ? 'Template saved' : 'Changes saved');
    close();
    if (isNew) setTimeout(() => onSaved(id), 0);
  };
  return (
    <div className="flex-1 flex flex-col min-h-0">
      <Header
        close={close}
        title={isNew ? 'New template' : 'Edit template'}
        right={
          <Button size="sm" kind="primary" disabled={!can} onClick={save}>
            Save
          </Button>
        }
      />
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-8">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          autoCapitalize="words"
          enterKeyHint="done"
          onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && e.currentTarget.blur()}
          placeholder="Name, e.g. Morning yoga"
          aria-label="Template name"
          className="w-full h-12 px-4 rounded-[14px] bg-sunk border border-rule text-[16px] text-ink placeholder:text-dim outline-none focus:border-rule-strong"
        />
        <div className="flex items-baseline justify-between mt-6 mb-2 px-1">
          <span className="text-[13px] font-semibold text-muted">Poses</span>
          {items.length > 0 && <span className="text-[13px] text-dim num">about {fmtTotal(total)}</span>}
        </div>
        {items.length > 1 && (
          <div className="flex items-center gap-1.5 mb-2.5 overflow-x-auto no-scrollbar">
            <span className="text-[12px] font-semibold text-dim shrink-0 pr-1">Hold every pose</span>
            {[30, 45, 60, 120].map((v) => (
              <button key={v} onClick={() => (play('select'), setItems((xs) => xs.map((x) => ({ ...x, secs: v }))))} className={cx('btn h-8 px-3 rounded-full text-[12px] font-bold num shrink-0 border', items.every((x) => x.secs === v) ? 'bg-heat text-on-heat border-heat' : 'bg-sunk text-muted border-rule')}>
                {fmtHold(v)}
              </button>
            ))}
          </div>
        )}
        {items.length > 0 && (
          <Card className="divide-y divide-rule overflow-hidden">
            {items.map((it, k) => {
              const a = asanaById(it.asana)!;
              return (
                <div key={`${it.asana}-${k}`} className="px-3 py-2.5">
                  <div className="flex items-center gap-3">
                    <button onClick={() => (play('select'), onInfo(a))} className="flex-1 min-w-0 flex items-center gap-3 text-left" aria-label={`About ${a.sanskrit}`}>
                      <span className="w-[48px] h-[40px] rounded-[9px] bg-sunk flex items-center justify-center shrink-0 overflow-hidden">
                        <Figure id={a.pose} size={48} at={0} decorative />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[15px] font-bold text-ink truncate">{a.sanskrit}</span>
                        <span className="block text-[12px] text-muted truncate">{a.english}</span>
                      </span>
                    </button>
                    <IconButton label="Remove" onClick={() => set(k, null)}>
                      <X size={17} />
                    </IconButton>
                  </div>
                  <div className="flex items-center gap-2 mt-2 pl-[60px]">
                    <button className="btn w-9 h-9 rounded-full bg-sunk flex items-center justify-center" aria-label="Shorter" onClick={() => (play('stepDown'), set(k, { ...it, secs: step(it.secs, -1) }))}>
                      <Minus size={16} />
                    </button>
                    <span className="w-[74px] text-center text-[15px] font-semibold text-ink num">
                      {fmtHold(it.secs)}
                      {a.sides && <span className="block text-[11px] font-normal text-dim -mt-0.5">each side</span>}
                    </span>
                    <button className="btn w-9 h-9 rounded-full bg-sunk flex items-center justify-center" aria-label="Longer" onClick={() => (play('stepUp'), set(k, { ...it, secs: step(it.secs, 1) }))}>
                      <Plus size={16} />
                    </button>
                    <span className="flex-1" />
                    <IconButton label="Move up" disabled={k === 0} onClick={() => move(k, -1)}>
                      <ArrowUp size={17} />
                    </IconButton>
                    <IconButton label="Move down" disabled={k === items.length - 1} onClick={() => move(k, 1)}>
                      <ArrowDown size={17} />
                    </IconButton>
                  </div>
                </div>
              );
            })}
          </Card>
        )}
        <Button className="w-full mt-3" disabled={items.length >= FLOW_MAX} onClick={() => (play('select'), setPicking(true))}>
          <Plus size={17} /> Add poses
        </Button>
        {!isNew && (
          <button type="button" onClick={() => (play('select'), setDel(true))} className="btn mt-8 w-full h-11 rounded-[12px] text-[15px] font-semibold text-danger active:bg-danger/10">
            Delete template
          </button>
        )}
      </div>
      <Picker
        open={picking}
        onOpenChange={setPicking}
        room={FLOW_MAX - items.length}
        onAdd={(ids) => setItems((xs) => [...xs, ...ids.map((id) => ({ asana: id, secs: asanaById(id)?.hold ?? 30 }))].slice(0, FLOW_MAX))}
      />
      <Confirm
        open={del}
        onOpenChange={setDel}
        title="Delete this template?"
        confirm="Delete"
        danger
        onConfirm={() => {
          const id = draft.id;
          setTimeout(() => {
            close();
            onDeleted();
            setTimeout(() => removeFlow(id), 60);
          }, 0);
        }}
      />
    </div>
  );
}


/** Matches a search against the Sanskrit and English names (ignores case and accents). */
const norm = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const matches = (a: Asana, q: string) => !q.trim() || norm(`${a.sanskrit} ${a.english}`).includes(norm(q.trim()));

function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative mb-4">
      <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-dim pointer-events-none" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search, e.g. tree or Vrikshasana"
        enterKeyHint="search" autoCapitalize="none" onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && e.currentTarget.blur()}
        aria-label="Search poses"
        className="w-full h-11 pl-10 pr-4 rounded-[14px] bg-sunk border border-rule text-[15px] text-ink placeholder:text-dim outline-none focus:border-rule-strong"
      />
    </div>
  );
}

/** Every asana, to read about one and hold it with your own timer. */
function Library({ open, onOpenChange, onPick }: { open: boolean; onOpenChange: (v: boolean) => void; onPick: (a: Asana) => void }) {
  const [q, setQ] = useState('');
  useEffect(() => {
    if (open) setQ('');
  }, [open]);
  const shown = ASANAS.filter((a) => matches(a, q));
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Single poses" tall>
      <SearchBox value={q} onChange={setQ} />
      {!shown.length && <p className="text-[14px] text-muted px-1">No pose by that name.</p>}
      {YOGA_GROUPS.map((g) => {
        const xs = shown.filter((a) => a.group === g);
        if (!xs.length) return null;
        return (
          <section key={g} className="mb-5">
            <h3 className="text-[13px] font-semibold text-muted mb-2 px-1">{g}</h3>
            <Card className="divide-y divide-rule overflow-hidden">
              {xs.map((a) => (
                <button key={a.id} onClick={() => (play('select'), onPick(a))} className="w-full flex items-center gap-3 px-3 py-2 text-left active:bg-sunk">
                  <span className="w-[52px] h-[43px] rounded-[9px] bg-sunk flex items-center justify-center shrink-0 overflow-hidden">
                    <Figure id={a.pose} size={52} at={0} decorative />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-bold text-ink truncate">{a.sanskrit}</span>
                    <span className="block text-[12px] text-muted truncate">{a.english}</span>
                  </span>
                  <span className="text-[12px] font-semibold text-dim num shrink-0">{fmtHold(a.hold)}</span>
                  <ChevronRight size={18} className="text-dim shrink-0" />
                </button>
              ))}
            </Card>
          </section>
        );
      })}
    </Sheet>
  );
}

/** Choose asanas to add, grouped like the library. */
function Picker({ open, onOpenChange, room, onAdd }: { open: boolean; onOpenChange: (v: boolean) => void; room: number; onAdd: (ids: string[]) => void }) {
  const [sel, setSel] = useState<string[]>([]);
  const [q, setQ] = useState('');
  useEffect(() => {
    if (open) (setSel([]), setQ(''));
  }, [open]);
  const toggle = (id: string) => {
    play('select');
    setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length < room ? [...s, id] : s));
  };
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Add poses"
      tall
      footer={
        <Button
          kind="primary"
          size="lg"
          className="w-full"
          disabled={!sel.length}
          onClick={() => {
            onAdd(sel);
            onOpenChange(false);
          }}
        >
          {sel.length ? `Add ${sel.length} ${sel.length === 1 ? 'pose' : 'poses'}` : 'Choose poses'}
        </Button>
      }
    >
      <SearchBox value={q} onChange={setQ} />
      {YOGA_GROUPS.filter((g) => ASANAS.some((a) => a.group === g && matches(a, q))).map((g) => (
        <section key={g} className="mb-5">
          <h3 className="text-[13px] font-semibold text-muted mb-2 px-1">{g}</h3>
          <Card className="divide-y divide-rule overflow-hidden">
            {ASANAS.filter((a) => a.group === g && matches(a, q)).map((a) => {
              const on = sel.includes(a.id);
              return (
                <button key={a.id} onClick={() => toggle(a.id)} className="w-full flex items-center gap-3 px-3 py-2 text-left active:bg-sunk" aria-pressed={on}>
                  <span className="w-[52px] h-[43px] rounded-[9px] bg-sunk flex items-center justify-center shrink-0 overflow-hidden">
                    <Figure id={a.pose} size={52} at={0} decorative />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-bold text-ink truncate">{a.sanskrit}</span>
                    <span className="block text-[12px] text-muted truncate">{a.english}</span>
                  </span>
                  <span className={cx('w-6 h-6 rounded-full flex items-center justify-center shrink-0 border', on ? 'bg-heat border-heat text-on-heat' : 'border-rule-strong')}>{on && <Check size={15} strokeWidth={3} />}</span>
                </button>
              );
            })}
          </Card>
        </section>
      ))}
    </Sheet>
  );
}

/** How to do one pose: diagram, steps, breath, why, and when to leave it out. */
const PRACTISE = [15, 30, 45, 60, 120, 180, 300] as const;
function PoseInfo({ a, onClose, onPractise }: { a: Asana | null; onClose: () => void; onPractise: (a: Asana, secs: number) => void }) {
  const [secs, setSecs] = useState<number | null>(null);
  useEffect(() => setSecs(null), [a?.id]);
  const hold = secs ?? a?.hold ?? 30;
  return (
    <Sheet
      open={!!a}
      onOpenChange={(v) => !v && onClose()}
      title={a?.sanskrit ?? ''}
      tall
      footer={
        a && (
          <div>
            <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-2.5 no-scrollbar" role="radiogroup" aria-label="Hold for">
              {[...new Set([...PRACTISE, a.hold])].sort((x, y) => x - y).map((o) => (
                <button key={o} role="radio" aria-checked={hold === o} onClick={() => (play('select'), setSecs(o))} className={cx('btn h-9 px-3.5 rounded-full text-[13px] font-bold num shrink-0', hold === o ? 'bg-heat text-on-heat' : 'bg-sunk text-muted border border-rule')}>
                  {fmtHold(o)}
                </button>
              ))}
            </div>
            <Button kind="primary" size="lg" className="w-full" onClick={() => onPractise(a, hold)}>
              <Play size={17} fill="currentColor" /> Hold for {fmtHold(hold)}
              {a.sides ? ' each side' : ''}
            </Button>
          </div>
        )
      }
    >
      {a && (
        <>
          <p className="text-[15px] text-muted -mt-1">{a.english}</p>
          <div className="rounded-[20px] bg-sunk flex items-center justify-center py-3 mt-3">
            <Figure id={a.pose} size={210} animate={a.pose === 'yoga-marjaryasana'} />
          </div>
          <ol className="mt-4 space-y-2.5">
            {a.steps.map((t, k) => (
              <li key={k} className="flex gap-3 text-[15px] text-ink leading-snug">
                <span className="w-4 shrink-0 font-bold text-heat num">{k + 1}</span>
                <span>{t}</span>
              </li>
            ))}
          </ol>
          <p className="text-[15px] text-ink leading-snug mt-4">
            <b className="font-semibold">Breath.</b> <span className="text-muted">{a.breath}</span>
          </p>
          <p className="text-[15px] text-ink leading-snug mt-2">
            <b className="font-semibold">Why.</b> <span className="text-muted">{a.benefits}</span>
          </p>
          <Card className="px-4 py-3 mt-4">
            <p className="text-[14px] leading-snug">
              <b className="font-semibold text-ink">Leave it out if:</b> <span className="text-muted">{a.avoid}</span>
            </p>
          </Card>
        </>
      )}
    </Sheet>
  );
}

/** The guided timer. Time only runs while it's on screen and not paused. */
function Session({ steps, title, close }: { steps: YogaStep[]; title: string; close: () => void }) {
  const [i, setI] = useState(0);
  const [left, setLeft] = useState(steps[0].secs * 1000);
  const [paused, setPaused] = useState(false);
  const [done, setDone] = useState(false);
  const [extra, setExtra] = useState(0); // ms added to this hold
  const held = useRef(0);
  const logged = useRef(false);
  const step = steps[i];
  const next = steps[i + 1] ?? null;
  const quick = step.secs <= 8; // moving between poses or a flow on the breath ticks; a hold chimes

  // keep the screen awake during practice, when the phone allows it
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    void nav.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => {});
    return () => void lock?.release().catch(() => {});
  }, []);

  useEffect(() => {
    if (paused || done) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const dt = now - last;
      last = now;
      held.current += dt;
      setLeft((l) => l - dt);
    }, 200);
    return () => clearInterval(id);
  }, [paused, done, i]);

  const finish = () => {
    setDone(true);
    play('chime');
    haptic('chime');
    const secs = Math.round(held.current / 1000);
    if (!logged.current && secs >= 60) {
      logged.current = true;
      addStretch({ date: dayKey(Date.now()), at: Date.now(), mode: 'full', seconds: secs, workoutId: null });
    }
  };

  const go = (to: number) => {
    if (to >= steps.length) return finish();
    const k = Math.max(0, to);
    setI(k);
    setLeft(steps[k].secs * 1000);
    setExtra(0);
  };

  useEffect(() => {
    if (left > 0 || done) return;
    if (quick) play('tick');
    else {
      play('chime');
      haptic('chime');
    }
    go(i + 1);
  }, [left <= 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const frac = Math.max(0, Math.min(1, 1 - left / (step.secs * 1000 + extra)));
  const size = 248;
  const r = (size - 10) / 2;
  const c = 2 * Math.PI * r;
  const shown = Math.max(0, Math.ceil(left / 1000));

  if (done)
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <Figure id="yoga-pranamasana" size={180} />
        <h2 className="display text-[28px] text-ink mt-4">Namaste</h2>
        <p className="text-[15px] text-muted mt-1">
          {title} · {fmtTotal(Math.max(1, Math.round(held.current / 1000)))}
        </p>
        {logged.current && <p className="text-[13px] text-dim mt-1">Counts towards your stretch XP today</p>}
        <Button kind="primary" size="lg" className="w-full max-w-[320px] mt-8" onClick={close}>
          Done
        </Button>
      </div>
    );

  return (
    <div className="flex-1 flex flex-col min-h-0" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="flex items-center gap-2 px-4 pt-safe-4">
        <IconButton label="End practice" onClick={close}>
          <X size={22} />
        </IconButton>
        <span className="flex-1 text-center text-[13px] text-muted truncate">{step.sub}</span>
        <span className="w-10 text-right text-[13px] text-dim num">
          {i + 1}/{steps.length}
        </span>
      </div>
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center px-6">
        <div className="relative" style={{ width: size, height: size }}>
          <svg width={size} height={size} className="absolute inset-0" aria-hidden>
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--rule))" strokeWidth={6} />
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--heat))" strokeWidth={6} strokeLinecap="round" strokeDasharray={`${c * frac} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <Figure id={step.pose} size={190} animate={step.pose === 'yoga-marjaryasana'} />
          </div>
        </div>
        <h2 className="display text-[26px] text-ink mt-5 text-center leading-tight">{step.name}</h2>
        <p className="text-[15px] text-muted mt-1 text-center leading-snug max-w-[340px]">{step.cue}</p>
        <div className="display-num num text-[54px] text-ink mt-2 leading-none">
          {Math.floor(shown / 60)}:{String(shown % 60).padStart(2, '0')}
        </div>
        <button onClick={() => (play('add'), setLeft((l) => l + 15000), setExtra((e) => e + 15000))} className={cx('btn mt-3 h-9 px-4 rounded-full bg-sunk border border-rule text-[13px] font-bold text-ink num', quick && 'invisible')}>
          +15 s
        </button>
      </div>
      <div className="px-4 pb-5">
        <Card className="px-4 py-2.5 flex items-center gap-2 min-h-[44px]">
          <span className="text-[12px] text-dim">Next</span>
          <span className="text-[14px] font-semibold text-ink truncate">{!next ? 'Finish' : next.name !== step.name ? next.name : next.cue === 'Change sides.' ? 'Change sides' : `Hold for ${fmtHold(next.secs)}`}</span>
        </Card>
        <div className="flex gap-3 mt-3">
          <Button size="lg" className="flex-1" aria-label="Previous" disabled={i === 0} onClick={() => go(i - 1)}>
            <SkipBack size={20} />
          </Button>
          <Button size="lg" kind="primary" className="flex-1" aria-label={paused ? 'Resume' : 'Pause'} onClick={() => setPaused((p) => !p)}>
            {paused ? <Play size={20} /> : <Pause size={20} />}
          </Button>
          <Button size="lg" className="flex-1" aria-label="Skip" onClick={() => go(i + 1)}>
            <SkipForward size={20} />
          </Button>
        </div>
      </div>
    </div>
  );
}
