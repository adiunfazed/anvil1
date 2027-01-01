import { BadgeIndianRupee, ChevronRight, CircleAlert, FileSpreadsheet, FileText, LogOut, Map as MapIcon, Monitor, Moon, ShieldCheck, Smartphone, Sun, Trash2, Volume2, type LucideIcon } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useReadyApp } from '../app/AppState';
import { useTheme, type ThemePreference } from '../app/theme';
import { useInstallPrompt } from '../app/useInstallPrompt';
import { liveBuild, relaunch } from '../app/updates';
import { Dialog } from '../components/Dialog';
import { useToast } from '../components/Toast';
import { Button, Field, FieldRow, initials } from '../components/ui';
import { PRODUCT_NAME, SHOP_TYPES, type ShopType } from '../config';
import { downloadText, entriesToCsv } from '../lib/csv';
import { friendlyError, friendlyWriteError, logError } from '../lib/errors';
import { focusFirstInvalid, todayISO } from '../lib/format';
import { formatPhone, normalizePhone } from '../lib/phone';
import { normalizeUpiId } from '../lib/payments';
import { novaEmit, novaMuted, novaOn, onPrefs, setNovaMuted, setNovaOn } from '../nova/live';
import { NovaFace } from '../nova/NovaFace';
import { SubscriptionSection } from './Billing';

export function Settings() {
  const { user, session } = useReadyApp();

  return (
    <div className="page">
      <h1 className="large-title">Settings</h1>

      <div className="group">
        <div className="profile-card">
          <span className="avatar avatar--lg" style={{ width: 56, height: 56, fontSize: 20 }} aria-hidden="true">
            {initials(user.ownerName)}
          </span>
          <span className="row__body">
            <span className="profile-card__name">{user.ownerName}</span>
            <span className="row__sub">{session.email ?? (session.phone ? formatPhone(session.phone) : 'Signed in')}</span>
          </span>
        </div>
      </div>

      <SubscriptionSection />
      {session.isAdmin && (
        <section className="section">
          <p className="group-label">Host</p>
          <ul className="group group--icons">
            <li>
              <LinkRow to="/host/billing" icon={BadgeIndianRupee} label="Subscriptions & Payments" />
            </li>
          </ul>
        </section>
      )}
      <Appearance />
      <NovaSettings />
      <ShopForm />

      <section className="section">
        <p className="group-label">App</p>
        <ul className="group group--icons">
          <li>
            <InstallRow />
          </li>
          <li>
            <ExportRow />
          </li>
        </ul>
      </section>

      <section className="section">
        <p className="group-label">About</p>
        <ul className="group group--icons">
          <li>
            <LinkRow to="/privacy" icon={ShieldCheck} label="Privacy" />
          </li>
          <li>
            <LinkRow to="/terms" icon={FileText} label="Terms" />
          </li>
        </ul>
      </section>

      <SignOut />
      <DeleteAccount />
    </div>
  );
}

function RowIcon({ icon: Icon, tone = 'var(--accent)' }: { icon: LucideIcon; tone?: string }) {
  return (
    <span className="row__icon" style={{ background: tone }} aria-hidden="true">
      <Icon size={18} strokeWidth={2.2} />
    </span>
  );
}

function LinkRow({ to, icon, label }: { to: string; icon: LucideIcon; label: string }) {
  return (
    <Link to={to} className="row">
      <RowIcon icon={icon} />
      <span className="row__body">
        <span className="row__title">{label}</span>
      </span>
      <ChevronRight size={18} className="row__chev" aria-hidden="true" />
    </Link>
  );
}

// ---------------------------------------------------------------------------

const THEMES: { value: ThemePreference; label: string; icon: LucideIcon }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'Auto', icon: Monitor },
];

function Appearance() {
  const { preference, setPreference } = useTheme();
  return (
    <section className="section">
      <p className="group-label" id="appearance-label">
        Appearance
      </p>
      <div className="group" style={{ padding: 12 }}>
        <div className="segmented" role="radiogroup" aria-labelledby="appearance-label">
          {THEMES.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={preference === value}
              className="segmented__option"
              style={{ minHeight: 36 }}
              onClick={() => setPreference(value)}
            >
              <Icon size={16} strokeWidth={2.2} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </div>
      <p className="group-note">Auto follows your phone or computer.</p>
    </section>
  );
}

// ---------------------------------------------------------------------------

function NovaSettings() {
  const [on, setOn] = useState(novaOn);
  const [voice, setVoice] = useState(() => !novaMuted());
  useEffect(
    () =>
      onPrefs(() => {
        setOn(novaOn());
        setVoice(!novaMuted());
      }),
    [],
  );
  return (
    <section className="section">
      <p className="group-label">Nova</p>
      <ul className="group group--icons">
        <li>
          <button type="button" className="row" role="switch" aria-checked={on} onClick={() => setNovaOn(!on)}>
            <span className="row__icon row__icon--nova" aria-hidden="true">
              <NovaFace size={30} mood="happy" animate={false} />
            </span>
            <span className="row__body">
              <span className="row__title">Show Nova</span>
              <span className="row__sub">Your helper for reminders and answers</span>
            </span>
            <span className="switch" aria-hidden="true" />
          </button>
        </li>
        {on && (
          <li>
            <button type="button" className="row" role="switch" aria-checked={voice} onClick={() => setNovaMuted(voice)}>
              <RowIcon icon={Volume2} />
              <span className="row__body">
                <span className="row__title">Speak answers</span>
                <span className="row__sub">Nova says her replies out loud, in Hindi or English</span>
              </span>
              <span className="switch" aria-hidden="true" />
            </button>
          </li>
        )}
        <li>
          <button type="button" className="row" onClick={() => novaEmit({ type: 'tour' })}>
            <RowIcon icon={MapIcon} />
            <span className="row__body">
              <span className="row__title">App tour</span>
            </span>
            <ChevronRight size={18} className="row__chev" aria-hidden="true" />
          </button>
        </li>
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------------------

function ShopForm() {
  const { backend, session, user, shop } = useReadyApp();
  const toast = useToast();
  const [ownerName, setOwnerName] = useState(user.ownerName);
  const [shopName, setShopName] = useState(shop.shopName);
  const [shopPhone, setShopPhone] = useState(formatPhone(shop.shopPhone));
  const [shopType, setShopType] = useState<ShopType>(shop.shopType);
  const [city, setCity] = useState(shop.city ?? '');
  const [upiId, setUpiId] = useState(shop.upiId ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const parsed = normalizePhone(shopPhone);
  const phoneChanged = parsed.ok ? parsed.e164 !== shop.shopPhone : shopPhone.trim() !== formatPhone(shop.shopPhone);
  const upi = normalizeUpiId(upiId);
  const upiChanged = upi.ok ? upi.value !== shop.upiId : true;
  const cityChanged = city.trim() !== (shop.city ?? '');
  const shopChanged = shopName.trim() !== shop.shopName || shopType !== shop.shopType || phoneChanged || upiChanged || cityChanged;
  const nameChanged = ownerName.trim() !== user.ownerName;
  const dirty = shopChanged || nameChanged;

  function reset() {
    setOwnerName(user.ownerName);
    setShopName(shop.shopName);
    setShopPhone(formatPhone(shop.shopPhone));
    setShopType(shop.shopType);
    setCity(shop.city ?? '');
    setUpiId(shop.upiId ?? '');
    setErrors({});
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (saving || !dirty) return;
    const next: Record<string, string> = {};
    if (!ownerName.trim()) next.ownerName = 'Please type your name.';
    if (!shopName.trim()) next.shopName = 'Please type your shop’s name.';
    if (!parsed.ok) next.shopPhone = parsed.error;
    if (!upi.ok) next.upiId = upi.error;
    setErrors(next);
    if (Object.keys(next).length || !parsed.ok || !upi.ok) return focusFirstInvalid();
    setSaving(true);
    try {
      const tasks = [];
      if (nameChanged) tasks.push(backend.updateOwnerName(session.uid, ownerName));
      if (shopChanged) {
        tasks.push(
          backend.updateShop(session.uid, { shopName, shopPhone: parsed.e164, shopType, ...(upi.value !== shop.upiId ? { upiId: upi.value } : {}), ...(cityChanged ? { city: city.trim() || null } : {}) }),
        );
      }
      await Promise.all(tasks);
      setShopPhone(formatPhone(parsed.e164));
      setUpiId(upi.value ?? '');
      toast.show({ title: 'Saved' });
    } catch (err) {
      logError('settings:profile', err);
      toast.show({ tone: 'error', title: 'Couldn’t save', text: friendlyWriteError(err, session.isAdmin) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="section" onSubmit={save} noValidate>
      <p className="group-label">Shop</p>
      <div className="field-group">
        <FieldRow label="Your name" error={errors.ownerName}>
          {(p) => <input {...p} autoComplete="name" maxLength={80} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} />}
        </FieldRow>
        <FieldRow label="Shop name" error={errors.shopName}>
          {(p) => <input {...p} autoComplete="organization" maxLength={80} value={shopName} onChange={(e) => setShopName(e.target.value)} />}
        </FieldRow>
        <FieldRow label="Shop phone" error={errors.shopPhone}>
          {(p) => <input {...p} type="tel" inputMode="tel" autoComplete="tel" value={shopPhone} onChange={(e) => setShopPhone(e.target.value)} />}
        </FieldRow>
        <FieldRow label="City">
          {(p) => <input {...p} autoComplete="address-level2" maxLength={60} value={city} onChange={(e) => setCity(e.target.value)} />}
        </FieldRow>
        <FieldRow label="Shop type">
          {(p) => (
            <select {...p} value={shopType} onChange={(e) => setShopType(e.target.value as ShopType)}>
              {SHOP_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          )}
        </FieldRow>
        <FieldRow label="UPI ID" optional error={errors.upiId}>
          {(p) => (
            <input
              {...p}
              inputMode="email"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="done"
              placeholder="yourshop@okaxis"
              maxLength={100}
              value={upiId}
              onChange={(e) => {
                setUpiId(e.target.value);
                if (errors.upiId) setErrors((er) => ({ ...er, upiId: '' }));
              }}
            />
          )}
        </FieldRow>
      </div>
      {dirty ? (
        <div className="stack gap-2" style={{ marginTop: 6 }}>
          <Button type="submit" variant="primary" size="lg" block loading={saving}>
            Save Changes
          </Button>
          <Button variant="plain" block onClick={reset} disabled={saving}>
            Undo changes
          </Button>
        </div>
      ) : (
        <p className="group-note">Your shop name goes in WhatsApp messages. With a UPI ID, customers can pay what’s due straight from the message.</p>
      )}
    </form>
  );
}

// ---------------------------------------------------------------------------

function InstallRow() {
  const { state, install } = useInstallPrompt();
  const toast = useToast();

  let value: ReactNode = null;
  let onClick = () => {};
  if (state === 'installed') value = 'Installed';
  else if (state === 'available')
    onClick = async () => {
      if (await install()) toast.show({ title: `${PRODUCT_NAME} installed` });
    };
  else if (state === 'ios')
    onClick = () => toast.show({ tone: 'info', title: 'Tap Share, then “Add to Home Screen”', duration: 6000 });
  else onClick = () => toast.show({ tone: 'info', title: 'Use your browser menu → “Install app”', duration: 6000 });

  return (
    <button type="button" className="row" onClick={onClick} disabled={state === 'installed'}>
      <RowIcon icon={Smartphone} />
      <span className="row__body">
        <span className="row__title">Add to Home Screen</span>
      </span>
      {value ? <span className="row__value">{value}</span> : <ChevronRight size={18} className="row__chev" aria-hidden="true" />}
    </button>
  );
}

function ExportRow() {
  const { backend, shop } = useReadyApp();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function exportCsv() {
    if (busy) return;
    setBusy(true);
    try {
      const entries = await backend.exportEntries(shop.id);
      if (!entries.length) return toast.show({ tone: 'info', title: 'Nothing to download yet' });
      downloadText(`rupya-entries-${todayISO()}.csv`, entriesToCsv(entries));
      toast.show({ title: `Downloaded ${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}` });
    } catch (err) {
      logError('settings:export', err);
      toast.show({ tone: 'error', title: 'Download failed', text: friendlyError(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" className="row" onClick={exportCsv} aria-busy={busy || undefined}>
      <RowIcon icon={FileSpreadsheet} />
      <span className="row__body">
        <span className="row__title">Download all entries</span>
        <span className="row__sub">Opens in Excel or Google Sheets</span>
      </span>
      {busy ? <span className="spinner" aria-hidden="true" /> : <ChevronRight size={18} className="row__chev" aria-hidden="true" />}
    </button>
  );
}

function SignOut() {
  const { backend } = useReadyApp();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <div className="group">
      <button
        type="button"
        className="row row--danger"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await backend.signOut();
          } catch (err) {
            logError('sign-out', err);
            toast.show({ tone: 'error', title: 'Couldn’t sign out', text: friendlyError(err) });
            setBusy(false);
          }
        }}
      >
        {busy ? <span className="spinner" aria-hidden="true" /> : <LogOut size={18} aria-hidden="true" />}
        Sign Out
      </button>
    </div>
  );
}

function DeleteAccount() {
  const { backend, session, shop } = useReadyApp();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const matches = typed.trim().toLowerCase() === shop.shopName.trim().toLowerCase();

  function close() {
    if (busy) return;
    setOpen(false);
    setTyped('');
    setError(null);
  }

  async function confirm() {
    if (!matches || busy) return;
    setBusy(true);
    setError(null);
    try {
      await backend.deleteAccount(session);
      toast.show({ title: 'Account deleted' });
    } catch (err) {
      logError('account:delete', err);
      setError(friendlyError(err, 'Couldn’t delete your account. Nothing was removed.'));
      setBusy(false);
    }
  }

  return (
    <section className="section">
      <div className="group">
        <button type="button" className="row row--danger" onClick={() => setOpen(true)}>
          <Trash2 size={18} aria-hidden="true" />
          Delete Account
        </button>
      </div>
      <p className="group-note">Removes your shop and every entry for good.</p>
      <VersionLine />

      <Dialog
        open={open}
        onClose={close}
        busy={busy}
        icon={Trash2}
        title="Delete your account?"
        description="Your shop and all customer entries will be removed for good. Google will ask you to confirm."
      >
        <Field label={`Type “${shop.shopName}” to confirm`}>
          {(p) => <input {...p} className="input" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />}
        </Field>
        {error && (
          <p className="field__error" role="alert" style={{ justifyContent: 'center' }}>
            <CircleAlert size={14} aria-hidden="true" />
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button variant="danger" size="lg" block disabled={!matches} loading={busy} onClick={confirm}>
            Delete Everything
          </Button>
          <Button variant="plain" size="lg" block onClick={close} disabled={busy}>
            Cancel
          </Button>
        </div>
      </Dialog>
    </section>
  );
}

/** "Rupya 1.6.1" at the bottom. Tapping it checks for a new version right away. */
function VersionLine() {
  const toast = useToast();
  const [checking, setChecking] = useState(false);
  async function check() {
    if (checking) return;
    if (__APP_BUILD__ === 'dev') return toast.show({ title: `${PRODUCT_NAME} ${__APP_VERSION__} is up to date` });
    setChecking(true);
    const live = await liveBuild();
    setChecking(false);
    if (!live) return toast.show({ tone: 'error', title: 'Couldn’t check for updates', text: 'Check your connection and try again.' });
    if (live.build === __APP_BUILD__) return toast.show({ title: `${PRODUCT_NAME} ${__APP_VERSION__} is up to date` });
    toast.show({ title: `Updating to ${PRODUCT_NAME} ${live.version}…` });
    void relaunch();
  }
  return (
    <button type="button" className="settings-version" onClick={() => void check()} aria-label={`${PRODUCT_NAME} ${__APP_VERSION__}. Check for updates`}>
      {checking ? 'Checking…' : `${PRODUCT_NAME} ${__APP_VERSION__}`}
    </button>
  );
}
