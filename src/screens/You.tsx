import { useEffect, useMemo, useRef, useState } from 'react';
import { APP_VERSION } from '../lib/version';
import { APK_URL, canOfferApk, isNative, openExternal } from '../store/native';
import { WidgetGallery } from '../ui/WidgetGallery';
import { exactAlarmsAllowed, getAlarmPrefs, pickSong, previewSound, setAlarmPrefs, stopPreview, TONES, useAlarmPrefs } from '../store/alarms';
import { Camera, Check, ChevronRight, Palette, Sparkles, Cloud, CloudOff, Crown, Download, LogOut, Music, Pencil, Play as PlayIcon, Plus, ShieldCheck, Smartphone, Square, Upload } from 'lucide-react';
import { EXPERIENCE, GOALS, setsTargetFor } from '../lib/advice';
import type { Goal, Experience, Unit } from '../lib/types';
import { fmtBody, fromDisplay, LB_PER_KG, toDisplay, trim } from '../lib/units';
import { cleanBuys, DEFAULT_PLATES_KG, DEFAULT_PLATES_LB, alive, getState, normaliseDoc, saveProfile, saveSettings, useStore, putDoc, type CollectionName } from '../store/store';
import { authErrorText, deleteAccount, firebaseConfigured, onAuth, resendVerification, signInGoogle, signOut, type AuthUser } from '../store/sync';
import { LegalLinks, LegalSheet, type LegalDoc } from '../ui/Legal';
import { Button, Card, Chip, cx, H2, Label, Segmented, Sheet, TextInput, toast, Toggle } from '../ui/kit';
import { AnvilGlyph } from '../ui/marks';
import { SpotrFace } from '../ui/SpotrFace';
import { SpotrGuide } from './SpotrGuide';
import { startTour } from '../ui/Tour';
import { Avatar, avatarFromFile } from '../ui/Avatar';
import { PageTitle } from './Workouts';
import { back } from '../ui/nav';
import { play } from '../ui/sound';
import { setUI } from '../ui/uiState';
import { EmailSheet } from './EmailSheet';
import { GEAR_ICON } from './Onboarding';
import { GEARS, GEAR_TITLE } from '../lib/gear';
import { setGear } from '../store/gear';
import { AdminScreen } from './Admin';
import { AppearanceStudio } from './Appearance';
import { useAppearance } from '../store/appearance';
import { STYLES, themeName } from '../lib/appearance';
import { isAdmin, planText, usePlan } from '../store/account';
import { getFood, getTargetOverride, importFood, setTargetOverride } from '../store/food';
import { getMeals, getSleep, getWater, getWaterGoal, importMeals, importSleep, importWater, setWaterGoal } from '../store/daily';
import { getRuns, importRuns } from '../store/run';
import { getFlows, importFlows } from '../store/yoga';
import { getStretches, importStretches } from '../store/recovery';
import { disableReminder, enableReminder, getReminder, reminderSupport, useReminder } from '../store/reminder';
import { usualTrainingTime } from '../lib/remindPlan';

export function YouTab() {
  const p = useStore((s) => s.profile);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [edit, setEdit] = useState(false);
  const [email, setEmail] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [legal, setLegal] = useState<LegalDoc | null>(null);
  const plan = usePlan();
  useEffect(() => onAuth(setUser), []);
  const goal = GOALS.find((g) => g.key === p.goal)?.title;

  return (
    <div className="px-4">
      <PageTitle>You</PageTitle>

      <button onClick={() => (play('select'), setEdit(true))} className="btn w-full text-left" aria-label="Edit profile">
        <Card className="p-4 flex items-center gap-4">
          <Avatar size={48} />
          <div className="flex-1 min-w-0">
            <div className="strong text-[20px] text-ink truncate">{p.name || 'Lifter'}</div>
            <div className="text-[14px] text-muted mt-0.5 truncate">{[goal, p.daysPerWeek ? `${p.daysPerWeek} days a week` : null].filter(Boolean).join(', ') || 'Add your goal'}</div>
          </div>
          <Pencil size={18} className="text-dim shrink-0" />
        </Card>
      </button>

      <section className="mt-8">
        <H2>Account</H2>
        <Card className="p-4">
          {user ? (
            <>
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-[14px] bg-accent/12 text-accent-ink flex items-center justify-center shrink-0">
                <Cloud size={20} />
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-[15px] font-semibold text-ink truncate">{user.email ?? user.name}</div>
                <div className="text-[13px] text-dim">{plan.suspended ? 'Backup paused' : 'Backed up and synced'}</div>
              </div>
              <Button
                size="sm"
                onClick={async () => {
                  // this phone's reminder belongs to this account: stop it before signing out
                  if (getReminder().on) await disableReminder();
                  await signOut();
                }}
              >
                <LogOut size={16} /> Sign out
              </Button>
            </div>
            {!user.emailVerified && !!user.email && <VerifyEmail />}
            {plan.premium && (
              <div className="mt-3 pt-3 border-t border-rule flex items-center gap-2 text-[14px] font-semibold text-ink">
                <Crown size={16} className="text-gold" /> {planText(plan)}
              </div>
            )}
            {plan.suspended && <div className="mt-3 pt-3 border-t border-rule text-[13px] text-muted leading-snug">This account is paused, so changes stay on this phone and don’t back up. Everything you log is still saved here.</div>}
          </>
          ) : firebaseConfigured ? (
            <>
              <div className="text-[15px] font-semibold text-ink">Back up your training</div>
              <div className="text-[14px] text-muted mt-1">Right now it lives only on this phone. Sign in and everything here comes with you.</div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Button kind="primary" onClick={async () => { try { await signInGoogle(); } catch (e) { const t = authErrorText(e); if (t) toast(t); } }}>
                  Google
                </Button>
                <Button onClick={() => setEmail(true)}>Email</Button>
              </div>
              <p className="text-[12px] text-dim mt-3 leading-snug">
                By signing in you agree to the <LegalLinks open={setLegal} />.
              </p>
            </>
          ) : (
            <div className="flex items-start gap-3">
              <CloudOff size={20} className="text-dim shrink-0 mt-0.5" />
              <div className="text-[14px] text-muted">Saved on this phone. Sign-in turns on once Firebase is connected.</div>
            </div>
          )}
        </Card>
      </section>

      {canOfferApk() && (
        <section className="mt-8">
          <Card className="p-4">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-[14px] bg-accent/12 text-accent-ink flex items-center justify-center shrink-0">
                <Smartphone size={20} />
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-[15px] font-semibold text-ink">Get the Android app</div>
                <div className="text-[13px] text-dim leading-snug">Reminders that always arrive, and updates in one tap</div>
              </div>
              <Button size="sm" kind="primary" onClick={() => (toast('Downloading. Open it when it’s done and tap Install.'), void openExternal(APK_URL))}>
                Download
              </Button>
            </div>
          </Card>
        </section>
      )}

      {isAdmin(user) && (
        <section className="mt-8">
          <H2>Admin</H2>
          <Card className="p-4">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-[14px] bg-accent/12 text-accent-ink flex items-center justify-center shrink-0">
                <ShieldCheck size={20} />
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-[15px] font-semibold text-ink">Users and plans</div>
                <div className="text-[13px] text-dim">Only you see this</div>
              </div>
              <Button size="sm" kind="primary" onClick={() => setAdmin(true)}>
                Open
              </Button>
            </div>
          </Card>
        </section>
      )}

      <Settings />
      <Data user={user} />

      <p className="text-center text-[13px] text-dim mt-10 flex items-center justify-center gap-2">
        <AnvilGlyph size={16} /> ANVIL <span className="num">{APP_VERSION}</span>
      </p>
      <p className="text-center text-[12px] text-dim mt-2 flex items-center justify-center gap-3">
        <button type="button" className="active:text-ink" onClick={() => setLegal('privacy')}>Privacy</button>
        <button type="button" className="active:text-ink" onClick={() => setLegal('terms')}>Terms</button>
        <button type="button" className="active:text-ink" onClick={() => setLegal('licenses')}>Licences</button>
      </p>
      <LegalSheet doc={legal} onClose={() => setLegal(null)} />
      <ProfileSheet open={edit} onOpenChange={setEdit} />
      <EmailSheet open={email} onOpenChange={setEmail} />
      <AdminScreen open={admin} onOpenChange={setAdmin} />
    </div>
  );
}

function ProfileSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const p = useStore((s) => s.profile);
  const unit = useStore((s) => s.settings.unit);
  const [name, setName] = useState(p.name);
  const [goal, setGoal] = useState<Goal | null>(p.goal);
  const [exp, setExp] = useState<Experience | null>(p.experience);
  const [days, setDays] = useState(p.daysPerWeek ?? 3);
  const [h, setH] = useState('');
  const [wt, setWt] = useState('');
  const [sex, setSex] = useState<'male' | 'female' | 'skip'>(p.sex ?? 'skip');
  const [year, setYear] = useState('');
  const [photo, setPhoto] = useState<string | null>(p.photo);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    setPhoto(p.photo);
    setName(p.name);
    setGoal(p.goal);
    setExp(p.experience);
    setDays(p.daysPerWeek ?? 3);
    setH(p.heightCm ? trim(Math.round(unit === 'kg' ? p.heightCm : p.heightCm / 2.54)) : '');
    setWt(p.weightKg ? fmtBody(p.weightKg, unit) : '');
    setSex(p.sex ?? 'skip');
    setYear(p.birthYear ? String(p.birthYear) : '');
  }, [open]);
  const save = () => {
    const heightCm = h ? (unit === 'kg' ? Number(h) : Number(h) * 2.54) : null;
    const weightKg = wt ? fromDisplay(Number(wt.replace(',', '.')), unit) : null;
    const expChanged = exp !== p.experience;
    saveProfile({ name: name.trim() || p.name, photo, goal, experience: exp, daysPerWeek: days, heightCm, weightKg, sex: sex === 'skip' ? null : sex, birthYear: year ? Number(year) : null });
    if (expChanged && exp) saveSettings({ setsPerMuscleTarget: setsTargetFor(exp) });
    if (weightKg && Math.abs((p.weightKg ?? 0) - weightKg) > 0.01) {
      const d = new Date();
      const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const ex = getState().body.find((b) => b.date === date && !b.deleted);
      putDoc('body', { ...(ex ?? { id: 'bw-' + date, date, chestCm: null, armsCm: null, waistCm: null, hipsCm: null, thighsCm: null }), weightKg, updatedAt: Date.now() } as any);
    }
    back();
    toast('Profile saved');
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Profile" tall footer={<Button kind="primary" size="lg" className="w-full" disabled={busy} onClick={save}>Save</Button>}>
      <div className="flex items-center gap-4 mb-5">
        <button aria-label={photo ? 'Change profile picture' : 'Add a profile picture'} disabled={busy} onClick={() => file.current?.click()} className="btn relative shrink-0 rounded-[22px]">
          <Avatar size={72} photo={photo} name={name} className={busy ? 'opacity-50' : ''} />
          <span className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-surface border border-rule flex items-center justify-center text-ink" aria-hidden>
            <Camera size={14} strokeWidth={2.4} />
          </span>
        </button>
        <div className="flex flex-col items-start gap-1">
          <button disabled={busy} onClick={() => file.current?.click()} className="text-[15px] font-semibold text-ink disabled:opacity-50">
            {busy ? 'Preparing…' : photo ? 'Change picture' : 'Add a picture'}
          </button>
          {photo && !busy && (
            <button onClick={() => (play('remove'), setPhoto(null))} className="text-[14px] font-medium text-muted">
              Remove
            </button>
          )}
        </div>
        <input
          ref={file}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            setBusy(true);
            try {
              setPhoto(await avatarFromFile(f));
              play('select');
            } catch {
              toast('That picture couldn’t be used. Try another one.');
            }
            setBusy(false);
          }}
        />
      </div>
      <Label className="mb-2">Name</Label>
      <TextInput value={name} onChange={setName} label="Name" />
      <Label className="mt-5 mb-2">Goal</Label>
      <div className="flex flex-wrap gap-2">
        {GOALS.map((g) => (
          <Chip key={g.key} active={goal === g.key} onClick={() => setGoal(g.key)}>
            {g.title}
          </Chip>
        ))}
      </div>
      <Label className="mt-5 mb-2">Experience</Label>
      <div className="flex flex-wrap gap-2">
        {EXPERIENCE.map((e) => (
          <Chip key={e.key} active={exp === e.key} onClick={() => setExp(e.key)}>
            {e.title}
          </Chip>
        ))}
      </div>
      <Label className="mt-5 mb-2">Days a week</Label>
      <div className="flex gap-2">
        {[2, 3, 4, 5, 6].map((n) => (
          <Chip key={n} active={days === n} onClick={() => setDays(n)}>
            {n}
          </Chip>
        ))}
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <div>
          <Label className="mb-2">Bodyweight ({unit})</Label>
          <TextInput value={wt} onChange={setWt} inputMode="decimal" label="Bodyweight" />
        </div>
        <div>
          <Label className="mb-2">Height ({unit === 'kg' ? 'cm' : 'in'})</Label>
          <TextInput value={h} onChange={setH} inputMode="decimal" label="Height" />
        </div>
        <div>
          <Label className="mb-2">Year of birth</Label>
          <TextInput value={year} onChange={(v) => setYear(v.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" label="Year of birth" />
        </div>
      </div>
      <Label className="mt-5 mb-2">Sex</Label>
      <Segmented value={sex} onChange={setSex} options={[{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }, { value: 'skip', label: 'Prefer not' }]} />
      <p className="text-[12px] text-dim mt-4">Changing bodyweight here also adds it to today’s body log.</p>
    </Sheet>
  );
}

/** Email accounts: Spotr needs a verified address. */
function VerifyEmail() {
  const [sent, setSent] = useState(false);
  return (
    <div className="mt-3 pt-3 border-t border-rule flex items-center gap-3">
      <p className="flex-1 text-[13px] text-dim leading-snug">Verify your email to use Spotr. Open the link we sent you.</p>
      <Button
        size="sm"
        disabled={sent}
        onClick={async () => {
          try {
            await resendVerification();
            setSent(true);
            toast('Link sent. Check your inbox.');
          } catch (e) {
            toast(authErrorText(e) || 'Couldn’t send the link. Try again later.');
          }
        }}
      >
        {sent ? 'Sent' : 'Resend'}
      </Button>
    </div>
  );
}

function Settings() {
  const st = useStore((s) => s.settings);
  const unit = st.unit;
  const [plates, setPlates] = useState(false);
  const [remind, setRemind] = useState(false);
  const [guide, setGuide] = useState(false);
  const [gearOpen, setGearOpen] = useState(false);
  const [widgets, setWidgets] = useState(false);
  const [lookOpen, setLook] = useState(false);
  const [trainingOpen, setTrainingOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const look = useAppearance();
  const rem = useReminder();
  const alarmPrefs = useAlarmPrefs();
  return (
    <section className="mt-8">
      <H2>Settings</H2>
      <Card className="p-4 flex flex-col gap-4">
        <button onClick={() => (play('select'), setLook(true))} className="btn w-full flex items-center gap-3 text-left -my-0.5">
          <span className="w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0 overflow-hidden" style={{ background: 'linear-gradient(135deg, rgb(var(--heat)), rgb(var(--heat-2)))' }}>
            <Palette size={19} className="text-on-heat" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-bold text-ink">Appearance Studio</span>
            <span className="block text-[13px] text-muted truncate">
              {themeName(look.theme)} · {STYLES.find((x) => x.id === look.style)?.name}
            </span>
          </span>
          <ChevronRight size={18} className="text-dim" />
        </button>
        <AppearanceStudio open={lookOpen} onOpenChange={setLook} />
        <div>
          <Label className="mb-2">Weights in</Label>
          <Segmented
            value={unit}
            onChange={(u: Unit) => u !== unit && saveSettings({ unit: u, plates: u === 'kg' ? DEFAULT_PLATES_KG : DEFAULT_PLATES_LB, barKg: u === 'kg' ? 20 : 45 / LB_PER_KG })}
            options={[{ value: 'kg', label: 'Kilograms' }, { value: 'lb', label: 'Pounds' }]}
          />
        </div>
      </Card>

      <Card className="px-5 py-1 mt-3 divide-y divide-rule">
        <button className="w-full flex items-center justify-between min-h-[54px] py-2 text-left" onClick={() => (play('select'), setRemind(true))}>
          <span>
            <span className="block text-[15px] font-medium text-ink">Training reminders</span>
            <span className="block text-[13px] text-dim mt-0.5 num">
              {rem.on
                ? `${[rem.time, ...(isNative && alarmPrefs.second ? [alarmPrefs.second] : [])].map(fmtTime).join(' and ')}${isNative && (alarmPrefs.alarm[0] || (alarmPrefs.second && alarmPrefs.alarm[1])) ? ', with alarm' : ''} on ${st.schedule.week.some(Boolean) ? 'training days' : 'every day'}`
                : 'Off'}
            </span>
          </span>
          <ChevronRight size={20} className="text-dim" />
        </button>
        {isNative && <Row label="Steps" detail="Step counting and your daily goal" onClick={() => setUI({ steps: true })} />}
        {isNative && <Row label="Home-screen widgets" detail="Today, steps, food and water at a glance" onClick={() => setWidgets(true)} />}
        <Toggle on={st.sound} onChange={(v) => saveSettings({ sound: v })} label="Sounds" />
        {canVibrate && <Toggle on={st.haptics} onChange={(v) => saveSettings({ haptics: v })} label="Vibration" />}
      </Card>

      <Card className="px-5 py-1 mt-3 divide-y divide-rule">
        <Row label="Training" detail={`${GEAR_TITLE[st.gear]} · ${st.schedule.week.some(Boolean) ? st.schedule.week.filter(Boolean).length : st.weeklyTarget} a week · ${st.defaultRest}s rest`} onClick={() => setTrainingOpen(true)} />
        <Row label="Help" detail="App tour and Meet Spotr" onClick={() => setHelpOpen(true)} />
      </Card>
      <Sheet open={trainingOpen} onOpenChange={setTrainingOpen} title="Training">
        <div className="-mx-1 divide-y divide-rule">
        <button className="w-full flex items-center justify-between min-h-[54px] py-2 text-left" onClick={() => (play('select'), setGearOpen(true))}>
          <span>
            <span className="block text-[15px] font-medium text-ink">Equipment</span>
            <span className="block text-[13px] text-dim mt-0.5">{GEAR_TITLE[st.gear]}</span>
          </span>
          <ChevronRight size={20} className="text-dim" />
        </button>
        {st.schedule.week.some(Boolean) ? (
          <div className="flex items-center justify-between gap-3 min-h-[54px] py-2">
            <span>
              <span className="block text-[15px] font-medium text-ink">Sessions a week</span>
              <span className="block text-[13px] text-dim mt-0.5">Set by your split</span>
            </span>
            <span className="w-12 text-center strong text-[16px] text-ink num">{st.schedule.week.filter(Boolean).length}</span>
          </div>
        ) : (
          <Stepper label="Sessions a week" value={st.weeklyTarget} min={1} max={7} onChange={(v) => saveSettings({ weeklyTarget: v })} />
        )}
        <Stepper label="Sets per muscle" detail="Weekly target" value={st.setsPerMuscleTarget} min={4} max={30} onChange={(v) => saveSettings({ setsPerMuscleTarget: v })} />
        <Stepper label="Default rest" value={st.defaultRest} min={30} max={300} step={15} fmt={(v) => `${v}s`} onChange={(v) => saveSettings({ defaultRest: v })} />
        <button className="w-full flex items-center justify-between min-h-[54px] py-2 text-left" onClick={() => (play('select'), setPlates(true))}>
          <span>
            <span className="block text-[15px] font-medium text-ink">Bar and plates</span>
            <span className="block text-[13px] text-dim mt-0.5 num">
              {trim(Math.round(toDisplay(st.barKg, unit) * 10) / 10)} {unit} bar
            </span>
          </span>
          <ChevronRight size={20} className="text-dim" />
        </button>
        </div>
      </Sheet>
      <Sheet open={helpOpen} onOpenChange={setHelpOpen} title="Help">
        <div className="-mx-1">
        <button className="w-full flex items-center gap-3 min-h-[60px] py-2 text-left" onClick={() => (play('select'), setHelpOpen(false), setTimeout(startTour, 350))}>
          <SpotrFace size={34} className="shrink-0 -ml-1" />
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-medium text-ink">App tour</span>
            <span className="block text-[13px] text-dim mt-0.5">Spotr shows you the main controls</span>
          </span>
          <ChevronRight size={20} className="text-dim" />
        </button>
        <button className="w-full flex items-center gap-3 min-h-[60px] py-2 text-left border-t border-rule" onClick={() => (play('select'), setHelpOpen(false), setTimeout(() => setGuide(true), 350))}>
          <SpotrFace size={34} mood="playful" className="shrink-0 -ml-1" />
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-medium text-ink">Meet Spotr</span>
            <span className="block text-[13px] text-dim mt-0.5">What he does, and every way to play with him</span>
          </span>
          <ChevronRight size={20} className="text-dim" />
        </button>
        </div>
      </Sheet>
      <SpotrGuide open={guide} onOpenChange={setGuide} />
      <PlatesSheet open={plates} onOpenChange={setPlates} />
      <ReminderSheet open={remind} onOpenChange={setRemind} />
      <GearSheet open={gearOpen} onOpenChange={setGearOpen} />
      {isNative && <WidgetGallery open={widgets} onOpenChange={setWidgets} />}
    </section>
  );
}

const canVibrate = typeof navigator !== 'undefined' && 'vibrate' in navigator;

/** A settings row that opens something. */
function Row({ label, detail, onClick }: { label: string; detail?: string; onClick: () => void }) {
  return (
    <button className="w-full flex items-center justify-between min-h-[54px] py-2 text-left" onClick={() => (play('select'), onClick())}>
      <span>
        <span className="block text-[15px] font-medium text-ink">{label}</span>
        {detail && <span className="block text-[13px] text-dim mt-0.5">{detail}</span>}
      </span>
      <ChevronRight size={20} className="text-dim" />
    </button>
  );
}

/** "18:30" → "6:30 pm" */
function fmtTime(t: string): string {
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
const TIMES = Array.from({ length: (23 - 5) * 4 + 4 }, (_, i) => {
  const min = 5 * 60 + i * 15;
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
});

function ReminderSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const rem = useReminder();
  const saved = useAlarmPrefs();
  const week = useStore((s) => s.settings.schedule.week);
  const [time, setTime] = useState(rem.time);
  const [second, setSecond] = useState<string | null>(saved.second);
  const [alarm, setAlarm] = useState<[boolean, boolean]>(saved.alarm);
  const [sound, setSound] = useState({ id: saved.sound, name: saved.soundName });
  const [sounds, setSounds] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    const a = getAlarmPrefs();
    setTime(rem.time);
    setSecond(a.second);
    setAlarm(a.alarm);
    setSound({ id: a.sound, name: a.soundName });
  }, [open]);
  const support = reminderSupport();
  const ws = useStore((st) => st.workouts);
  const habit = useMemo(() => usualTrainingTime(ws.filter((w) => !w.deleted && w.endedAt).map((w) => w.startedAt), Date.now()), [ws]);
  const days = week.some(Boolean) ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].filter((_, i) => week[i]).join(', ') : 'every day (no split set)';
  const changed = time !== rem.time || (isNative && (second !== saved.second || alarm[0] !== saved.alarm[0] || alarm[1] !== saved.alarm[1] || sound.id !== saved.sound));
  const anyAlarm = isNative && (alarm[0] || (second !== null && alarm[1]));
  const go = async (on: boolean) => {
    setBusy(true);
    try {
      if (on) {
        if (isNative) setAlarmPrefs({ second: second && second !== time ? second : null, alarm, sound: sound.id, soundName: sound.name });
        await enableReminder(time);
        const both = isNative && second && second !== time;
        toast(both ? `Reminders set for ${fmtTime(time)} and ${fmtTime(second!)}` : `Reminder set for ${fmtTime(time)}`);
        if (anyAlarm && !(await exactAlarmsAllowed())) toast('Your phone limits exact alarms for ANVIL, so they may ring a few minutes late. Allow “Alarms & reminders” for ANVIL in Settings.');
      } else {
        await disableReminder();
        toast('Reminders off');
      }
      back();
    } catch (e: any) {
      toast(
        e?.code === 'denied'
          ? 'Notifications are blocked for ANVIL. Allow them in your phone’s settings, then try again.'
          : e?.code === 'auth'
            ? 'Sign in first: reminders are sent by your account.'
            : e?.code === 'verify'
              ? 'Verify your email first: open the link we sent you, then try again.'
              : e?.code === 'server'
                ? 'Reminders aren’t switched on for this app yet.'
                : 'Couldn’t set the reminder. Check your connection and try again.',
      );
    }
    setBusy(false);
  };
  const timeSelect = (v: string, set: (t: string) => void, label: string) => (
    <select value={v} onChange={(e) => set(e.target.value)} aria-label={label} className="w-full h-12 px-4 rounded-[12px] bg-sunk border-2 border-transparent focus:border-accent text-[17px] font-semibold text-ink outline-none appearance-none num">
      {TIMES.map((t) => (
        <option key={t} value={t}>
          {fmtTime(t)}
        </option>
      ))}
    </select>
  );
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Training reminders"
      footer={
        support === 'ok' ? (
          <div className="flex gap-2">
            {rem.on && (
              <Button size="lg" disabled={busy} onClick={() => go(false)}>
                Turn off
              </Button>
            )}
            <Button kind="primary" size="lg" className="flex-1" disabled={busy || (rem.on && !changed)} onClick={() => go(true)}>
              {rem.on ? (changed ? 'Save' : 'Reminders on') : 'Remind me'}
            </Button>
          </div>
        ) : undefined
      }
    >
      {support === 'ok' ? (
        <>
          <p className="text-[15px] text-muted leading-snug">{week.some(Boolean) ? `On ${days}.` : 'Every day, until you set your split.'} Each one names the day’s workout and skips any day you’ve already trained.</p>
          <div className="mt-5">
            {habit && habit.remind !== time && TIMES.includes(habit.remind) && (
              <button onClick={() => (play('select'), setTime(habit.remind))} className="btn w-full mb-4 flex items-center gap-3 p-3 rounded-[14px] bg-sunk text-left fade-in">
                <span className="w-9 h-9 rounded-[11px] bg-heat/15 text-heat flex items-center justify-center shrink-0">
                  <Sparkles size={17} />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[14px] font-semibold text-ink">You usually start around {fmtTime(habit.usual)}</span>
                  <span className="block text-[12.5px] text-muted">Remind me at {fmtTime(habit.remind)}, just before</span>
                </span>
                <span className="text-[13px] font-semibold text-accent-ink shrink-0">Use</span>
              </button>
            )}
            <span className="text-[13px] font-semibold text-muted">{isNative ? 'First reminder' : 'Time'}</span>
            <div className="mt-2">{timeSelect(time, setTime, 'First reminder time')}</div>
            {isNative && <Toggle on={alarm[0]} onChange={(v) => setAlarm([v, alarm[1]])} label="Ring as an alarm" detail="Rings on time, even on silent" />}
          </div>
          {isNative &&
            (second !== null ? (
              <div className="mt-4 pt-4 border-t border-rule">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-semibold text-muted">Second reminder</span>
                  <button onClick={() => (play('remove'), setSecond(null), setAlarm([alarm[0], false]))} className="text-[13px] font-semibold text-danger active:opacity-70">
                    Remove
                  </button>
                </div>
                <div className="mt-2">{timeSelect(second, setSecond, 'Second reminder time')}</div>
                {second === time && <p className="text-[12px] text-danger mt-1.5">Pick a different time from the first reminder.</p>}
                <Toggle on={alarm[1]} onChange={(v) => setAlarm([alarm[0], v])} label="Ring as an alarm" detail="Rings on time, even on silent" />
              </div>
            ) : (
              <button onClick={() => (play('select'), setSecond(time < '12:00' ? '18:00' : '07:00'))} className="mt-3 h-11 w-full rounded-[12px] border border-dashed border-rule-strong text-[15px] font-semibold text-ink flex items-center justify-center gap-2 active:bg-sunk">
                <Plus size={17} strokeWidth={2.4} /> Add a second reminder
              </button>
            ))}
          {anyAlarm && (
            <button onClick={() => (play('select'), setSounds(true))} className="mt-4 w-full flex items-center justify-between min-h-[52px] px-4 rounded-[12px] bg-sunk text-left">
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold text-muted">Alarm sound</span>
                <span className="block text-[15px] font-semibold text-ink truncate">{sound.name}</span>
              </span>
              <ChevronRight size={18} className="text-dim shrink-0" />
            </button>
          )}
          <p className="text-[12px] text-dim mt-3">
            {anyAlarm ? 'Alarms show Stop and Snooze, even on the lock screen. ' : ''}Your phone asks to allow notifications the first time. Change your training days in Workouts → My split.
          </p>
          {isNative && <AlarmSoundSheet open={sounds} onOpenChange={setSounds} value={sound.id} onPick={(id, name) => setSound({ id, name })} />}
        </>
      ) : (
        <p className="text-[15px] text-muted leading-snug">
          {support === 'install'
            ? 'On iPhone, reminders work once ANVIL is on your Home Screen: tap Share → Add to Home Screen, open ANVIL from there, then come back here.'
            : support === 'no-server'
              ? 'Reminders aren’t switched on for this app yet.'
              : 'This browser can’t show reminders. Use Chrome on Android, or ANVIL from the Home Screen on iPhone.'}
        </p>
      )}
    </Sheet>
  );
}

/** Choose the alarm sound: a built-in tone or a song from the phone. Tap the play button to hear it. */
function AlarmSoundSheet({ open, onOpenChange, value, onPick }: { open: boolean; onOpenChange: (v: boolean) => void; value: string; onPick: (id: string, name: string) => void }) {
  const [playing, setPlaying] = useState<string | null>(null);
  const isSong = value.startsWith('content://');
  useEffect(() => {
    if (!open) {
      void stopPreview();
      setPlaying(null);
    }
  }, [open]);
  const hear = async (id: string) => {
    if (playing === id) {
      void stopPreview();
      setPlaying(null);
      return;
    }
    try {
      await previewSound(id);
      setPlaying(id);
      setTimeout(() => setPlaying((p) => (p === id ? null : p)), 5000);
    } catch {
      toast('Couldn’t play that sound. If it’s a song, choose it again.');
    }
  };
  const choose = async () => {
    play('select');
    try {
      const s = await pickSong();
      if (s) {
        onPick(s.uri, s.name);
        void hear(s.uri);
      }
    } catch {
      toast('Couldn’t open your files. Try again.');
    }
  };
  const row = (id: string, name: string, sub?: string) => {
    const on = value === id;
    return (
      <li key={id} className="flex items-center gap-3 py-1.5">
        <button onClick={() => (play('select'), onPick(id, name))} aria-pressed={on} className="flex-1 min-w-0 flex items-center gap-3 min-h-[48px] text-left">
          <span className={cx('w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0', on ? 'border-accent bg-accent' : 'border-rule-strong')}>{on && <Check size={12} strokeWidth={3.5} className="text-on-accent" />}</span>
          <span className="min-w-0">
            <span className="block text-[15px] font-semibold text-ink truncate">{name}</span>
            {sub && <span className="block text-[13px] text-dim">{sub}</span>}
          </span>
        </button>
        <button onClick={() => void hear(id)} aria-label={playing === id ? `Stop ${name}` : `Play ${name}`} className="btn w-10 h-10 rounded-full bg-sunk text-ink flex items-center justify-center shrink-0">
          {playing === id ? <Square size={14} fill="currentColor" /> : <PlayIcon size={15} fill="currentColor" className="ml-0.5" />}
        </button>
      </li>
    );
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Alarm sound">
      <ul className="divide-y divide-rule -mt-1">
        {TONES.map((t) => row(t.id, t.name))}
        {isSong && row(value, getAlarmPrefs().sound === value ? getAlarmPrefs().soundName : 'Your song', 'From your phone')}
      </ul>
      <Button className="w-full mt-4" onClick={() => void choose()}>
        <Music size={17} /> {isSong ? 'Choose another song' : 'Choose a song from your phone'}
      </Button>
      <p className="text-[12px] text-dim mt-3 leading-snug">Alarms play at your phone’s alarm volume. If a song is moved or deleted, the alarm plays Rise instead.</p>
    </Sheet>
  );
}

/** Equipment: suggestions, ready-made splits and saved workouts follow it. */
function GearSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const gear = useStore((s) => s.settings.gear);
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Equipment">
      <p className="text-[15px] text-muted leading-snug mb-4">Exercise suggestions and ready-made splits use only what you have. Your saved workouts swap any exercise you can’t do for the closest one you can; switch back and the originals return.</p>
      <div className="flex flex-col gap-2">
        {GEARS.map((g) => {
          const on = g.key === gear;
          return (
            <button
              key={g.key}
              aria-pressed={on}
              onClick={() => {
                play('select');
                back();
                if (!on) toast(setGear(g.key));
              }}
              className={cx('btn w-full flex items-center gap-3.5 p-3.5 rounded-[14px] text-left border-2', on ? 'border-accent bg-accent/10' : 'border-transparent bg-sunk')}
            >
              <span className={cx('w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0', on ? 'btn-primary' : 'bg-surface text-ink')}>{GEAR_ICON[g.key]}</span>
              <span className="flex-1 min-w-0">
                <span className="block text-[15px] font-bold text-ink">{g.title}</span>
                <span className="block text-[13px] text-muted mt-0.5">{g.detail}</span>
              </span>
              {on && <Check size={18} strokeWidth={3} className="text-accent-ink shrink-0" />}
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}

function Stepper({ label, detail, value, min, max, step = 1, fmt = String, onChange }: { label: string; detail?: string; value: number; min: number; max: number; step?: number; fmt?: (v: number) => string; onChange: (v: number) => void }) {
  const set = (v: number) => {
    play(v > value ? 'stepUp' : 'stepDown');
    onChange(Math.min(max, Math.max(min, v)));
  };
  return (
    <div className="flex items-center justify-between gap-3 min-h-[54px] py-2">
      <span>
        <span className="block text-[15px] font-medium text-ink">{label}</span>
        {detail && <span className="block text-[13px] text-dim mt-0.5">{detail}</span>}
      </span>
      <span className="flex items-center gap-1 shrink-0">
        <button aria-label={`Less ${label}`} onClick={() => set(value - step)} className="btn w-10 h-10 rounded-full bg-sunk strong text-[17px] text-ink disabled:opacity-30" disabled={value <= min}>
          −
        </button>
        <span className="w-12 text-center strong text-[16px] text-ink num">{fmt(value)}</span>
        <button aria-label={`More ${label}`} onClick={() => set(value + step)} className="btn w-10 h-10 rounded-full bg-sunk strong text-[17px] text-ink disabled:opacity-30" disabled={value >= max}>
          +
        </button>
      </span>
    </div>
  );
}

const ALL_KG = [25, 20, 15, 10, 5, 2.5, 2, 1.25, 1, 0.5];
const ALL_LB = [55, 45, 35, 25, 15, 10, 5, 2.5, 1.25];

function PlatesSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const st = useStore((s) => s.settings);
  const unit = st.unit;
  const bars = unit === 'kg' ? [20, 15, 10, 7] : [45, 35, 25, 15];
  const all = unit === 'kg' ? ALL_KG : ALL_LB;
  const barDisp = Math.round(toDisplay(st.barKg, unit) * 10) / 10;
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Bar & plates">
      <Label className="mb-2">Bar ({unit})</Label>
      <div className="flex gap-2 flex-wrap">
        {bars.map((b) => (
          <Chip key={b} active={Math.abs(barDisp - b) < 0.05} onClick={() => saveSettings({ barKg: fromDisplay(b, unit) })}>
            {b}
          </Chip>
        ))}
      </div>
      <Label className="mt-5 mb-2">Plates in your gym ({unit})</Label>
      <div className="flex gap-2 flex-wrap">
        {all.map((p) => {
          const on = st.plates.includes(p);
          return (
            <Chip key={p} active={on} onClick={() => saveSettings({ plates: on ? st.plates.filter((x) => x !== p) : [...st.plates, p].sort((a, b) => b - a) })}>
              {trim(p)}
            </Chip>
          );
        })}
      </div>
      <p className="text-[12px] text-dim mt-4">The plate calculator only uses the plates you select.</p>
    </Sheet>
  );
}

// ---------- export / import ----------

function download(name: string, text: string, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 1000);
}

function csvCell(v: unknown) {
  let s = v === null || v === undefined ? '' : String(v);
  // workout names and notes are text: never let a spreadsheet run one as a formula (numbers stay numbers)
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildCsv(): string {
  const st = getState();
  const rows = [['date', 'start_time', 'workout', 'exercise', 'set', 'warmup', 'weight_kg', 'weight_lb', 'reps_or_seconds', 'type', 'rpe', 'note']];
  for (const w of alive(st.workouts).filter((x) => x.endedAt).sort((a, b) => a.startedAt - b.startedAt)) {
    const d = new Date(w.startedAt);
    for (const it of w.items) {
      let n = 0;
      for (const s of it.sets) {
        if (!s.done) continue;
        rows.push([
          d.toISOString().slice(0, 10),
          d.toTimeString().slice(0, 5),
          w.name,
          it.name,
          s.warmup ? 'W' : s.drop ? 'D' : String(++n),
          s.warmup ? 'yes' : 'no',
          s.weight === null ? '' : String(Math.round(s.weight * 100) / 100),
          s.weight === null ? '' : String(Math.round(s.weight * LB_PER_KG * 10) / 10),
          String(s.reps ?? ''),
          it.mode === 'time' ? 'seconds' : 'reps',
          s.rpe === null ? '' : String(s.rpe),
          s.note,
        ]);
      }
    }
  }
  return rows.map((r) => r.map(csvCell).join(',')).join('\n');
}

function Data({ user }: { user: AuthUser | null }) {
  const syncBody = useStore((x) => x.settings.syncBody);
  const input = useRef<HTMLInputElement>(null);
  const [del, setDel] = useState(false);
  const stamp = new Date().toISOString().slice(0, 10);
  return (
    <section className="mt-8">
      <H2>Your data</H2>
      <Card className="p-4">
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => (download(`anvil-sets-${stamp}.csv`, buildCsv(), 'text/csv'), toast('CSV downloaded'))}>
            <Download size={17} /> Sets (CSV)
          </Button>
          <Button
            onClick={() => {
              const s = getState();
              const out = { app: 'anvil', version: 1, exportedAt: new Date().toISOString(), profile: s.profile, settings: s.settings, templates: s.templates, workouts: s.workouts, body: s.body, exercises: s.exercises, food: getFood(), foodTargets: getTargetOverride(), stretch: getStretches(), water: getWater(), waterGoal: getWaterGoal(), sleep: getSleep(), meals: getMeals(), runs: getRuns(), yogaFlows: getFlows() };
              download(`anvil-backup-${stamp}.json`, JSON.stringify(out, null, 1), 'application/json');
              toast('Backup downloaded');
            }}
          >
            <Download size={17} /> Backup
          </Button>
        </div>
        <Button className="w-full mt-2" onClick={() => input.current?.click()}>
          <Upload size={17} /> Restore a backup
        </Button>
        <p className="text-[13px] text-dim mt-3">Importing adds to what you have. Nothing gets deleted.</p>
        <div className="mt-2 -mx-1 border-t border-rule pt-1">
          <Toggle on={syncBody} onChange={(v) => saveSettings({ syncBody: v })} label="Back up body data" detail="Progress photos stay on this phone" />
        </div>
        {user && (
          <button type="button" onClick={() => (play('select'), setDel(true))} className="btn mt-4 w-full h-11 rounded-[12px] text-[15px] font-semibold text-danger active:bg-danger/10">
            Delete account
          </button>
        )}
        <DeleteAccountSheet open={del} onOpenChange={setDel} />
        <input
          ref={input}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              const data = JSON.parse(await f.text());
              if (data?.app !== 'anvil') throw new Error('not an ANVIL backup');
              let n = 0;
              for (const col of ['templates', 'workouts', 'body', 'exercises'] as CollectionName[]) {
                const cur = new Map<string, any>((getState()[col] as any[]).map((d) => [d.id, d]));
                for (const raw of Array.isArray(data[col]) ? data[col] : []) {
                  const d = normaliseDoc(col, raw);
                  if (!d) continue;
                  const c = cur.get(d.id);
                  if (!c || (d.updatedAt ?? 0) > (c.updatedAt ?? 0)) {
                    putDoc(col, d, false);
                    n++;
                  }
                }
              }
              // shields bought before stay bought (XP spent is part of the record)
              const buys = cleanBuys([...getState().settings.shieldBuys, ...(Array.isArray(data.settings?.shieldBuys) ? data.settings.shieldBuys : [])]);
              if (buys.length !== getState().settings.shieldBuys.length) saveSettings({ shieldBuys: buys });
              n += importFood(data.food);
              n += importStretches(data.stretch);
              n += importWater(data.water) + importSleep(data.sleep) + importMeals(data.meals) + importRuns(data.runs) + importFlows(data.yogaFlows);
              if (getWaterGoal() === null && typeof data.waterGoal === 'number' && data.waterGoal >= 1000 && data.waterGoal <= 6000) setWaterGoal(data.waterGoal);
              const own = getTargetOverride();
              if (own.kcal === null && own.protein === null && data.foodTargets && (typeof data.foodTargets.kcal === 'number' || typeof data.foodTargets.protein === 'number')) {
                const k = Number(data.foodTargets.kcal);
                const pr = Number(data.foodTargets.protein);
                setTargetOverride({ kcal: k >= 800 && k <= 8000 ? Math.round(k) : null, protein: pr >= 20 && pr <= 400 ? Math.round(pr) : null });
              }
              toast(`Imported ${n} item${n === 1 ? '' : 's'}`);
            } catch {
              toast('That file isn’t an ANVIL backup');
            }
          }}
        />
      </Card>
    </section>
  );
}


/** Delete the account and its cloud data. Needs a sign-in in the last few minutes (Firebase's rule). */
function DeleteAccountSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      if (getReminder().on) await disableReminder();
      await deleteAccount();
      onOpenChange(false);
      toast('Account deleted');
    } catch (e: any) {
      toast(e?.code === 'recent' ? 'For your safety, sign out, sign in again, then delete within a few minutes.' : e?.code?.includes?.('network') ? 'No connection. Nothing was deleted. Try again online.' : 'Couldn’t delete the account. Try again.');
    }
    setBusy(false);
  };
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Delete account?"
      footer={
        <div className="flex gap-2">
          <Button size="lg" className="flex-1" disabled={busy} onClick={() => onOpenChange(false)}>
            Keep it
          </Button>
          <Button kind="danger" size="lg" className="flex-1" disabled={busy} onClick={go}>
            {busy ? 'Deleting…' : 'Delete'}
          </Button>
        </div>
      }
    >
      <p className="text-[15px] text-muted leading-snug">This permanently deletes your account and everything it backed up: workouts, saved workouts, exercises, bodyweight, profile and settings. It can’t be undone.</p>
      <p className="text-[14px] text-dim leading-snug mt-3">Want a copy first? Close this and tap Backup. Food, water, sleep and photos on this phone aren’t part of your account; deleting the app removes them.</p>
    </Sheet>
  );
}
