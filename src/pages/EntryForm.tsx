import { CircleAlert, Package, StickyNote, Tag, User } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useCustomers, useEntries, useReadyApp } from '../app/AppState';
import { DevicePicker } from '../components/DevicePicker';
import { useCustomerEntries } from '../app/useCustomerEntries';
import { CustomerAvatar, TierIcon, pastItems } from '../components/customers';
import { visitsLabel } from '../lib/customers';
import { useEntry } from '../app/useEntry';
import { useToast } from '../components/Toast';
import { Button, ErrorState, FieldRow, SkeletonRows } from '../components/ui';
import { NovaEmpty } from '../nova/NovaEmpty';
import { AppError, type Entry } from '../data/types';
import { friendlyWriteError, logError } from '../lib/errors';
import { focusFirstInvalid, todayISO } from '../lib/format';
import { generateEntryId } from '../lib/ids';
import { formatPhone, normalizePhone } from '../lib/phone';
import { EMPTY, validateEntry, type Errors, type FormValues } from '../lib/entryValidation';
import { itemPhrase } from '../lib/whatsapp';
import { novaEmit } from '../nova/live';

const QUICK_DATES = [
  { label: 'Today', days: 0 },
  { label: 'Tomorrow', days: 1 },
  { label: 'In 3 days', days: 3 },
  { label: 'In a week', days: 7 },
];

function fromEntry(e: Entry): FormValues {
  return {
    customerName: e.customerName,
    customerPhone: formatPhone(e.customerPhone),
    itemName: e.itemName,
    brandModel: e.brandModel ?? '',
    issueDescription: e.issueDescription ?? '',
    accessories: e.accessories ?? '',
    estimatedCost: e.estimatedCost != null ? String(e.estimatedCost) : '',
    amountPaid: e.amountPaid > 0 ? String(e.amountPaid) : '',
    expectedCompletionDate: e.expectedCompletionDate ?? '',
    internalNotes: e.internalNotes ?? '',
  };
}

export function NewEntry() {
  const [params] = useSearchParams();
  const { customers, loading } = useCustomers();
  const customerId = params.get('customer');
  if (customerId && loading) {
    return (
      <div className="page">
        <div className="group">
          <SkeletonRows rows={3} />
        </div>
      </div>
    );
  }
  const preset = customerId ? customers.find((c) => c.id === customerId) : undefined;
  return <EntryForm mode="create" preset={preset ? { name: preset.name, phone: preset.phone } : undefined} />;
}

export function EditEntry() {
  const { id } = useParams();
  const { state, retry } = useEntry(id);
  if (state.status === 'loading')
    return (
      <div className="page">
        <div className="group">
          <SkeletonRows rows={5} />
        </div>
      </div>
    );
  if (state.status === 'error')
    return (
      <div className="page">
        <div className="group">
          <ErrorState text={state.error} onRetry={retry} />
        </div>
      </div>
    );
  if (!state.data)
    return (
      <div className="page">
        <div className="group">
          <NovaEmpty mood="confused" icon={CircleAlert} text="This entry isn’t here any more. It may have been deleted." action={<Link to="/" className="btn btn--secondary">Go Home</Link>} />
        </div>
      </div>
    );
  return <EntryForm mode="edit" entry={state.data} />;
}

function EntryForm({ mode, entry, preset }: { mode: 'create' | 'edit'; entry?: Entry; preset?: { name: string; phone: string } }) {
  const { backend, shop, session } = useReadyApp();
  const { byPhone } = useCustomers();
  const toast = useToast();
  const navigate = useNavigate();
  // The ID is fixed when the form opens, so a double submit can never create two entries.
  const [entryId] = useState(() => entry?.id ?? generateEntryId());
  const [values, setValues] = useState<FormValues>(() =>
    entry ? fromEntry(entry) : preset ? { ...EMPTY, customerName: preset.name, customerPhone: formatPhone(preset.phone) } : EMPTY,
  );
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const [initial] = useState(values);
  const dirty = JSON.stringify(values) !== JSON.stringify(initial);

  useEffect(() => {
    if (!dirty || saving) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, saving]);

  const set = (key: keyof FormValues) => (e: { target: { value: string } }) => {
    setValues((v) => ({ ...v, [key]: e.target.value }));
    if (errors[key]) setErrors((er) => ({ ...er, [key]: undefined }));
  };

  // Returning customer: recognised by phone number (names can repeat, numbers can't).
  const parsedPhone = normalizePhone(values.customerPhone);
  const known = mode === 'create' && parsedPhone.ok ? byPhone.get(parsedPhone.e164) : undefined;
  const { entries: knownEntries } = useCustomerEntries(known?.phone);
  const suggestions = knownEntries ? pastItems(knownEntries) : [];

  function setPhone(e: { target: { value: string } }) {
    const value = e.target.value;
    const p = normalizePhone(value);
    const match = mode === 'create' && p.ok ? byPhone.get(p.e164) : undefined;
    setValues((v) => ({ ...v, customerPhone: value, customerName: match && !v.customerName.trim() ? match.name : v.customerName }));
    if (errors.customerPhone || (match && errors.customerName)) setErrors((er) => ({ ...er, customerPhone: undefined, customerName: undefined }));
  }

  const { active, delivered } = useEntries();
  const history = useMemo(() => [...(knownEntries ?? []), ...active, ...delivered], [knownEntries, active, delivered]);
  const [pickerKey, setPickerKey] = useState(0);

  function setItem(itemName: string, brandModel: string) {
    setValues((v) => ({ ...v, itemName, brandModel }));
    if (errors.itemName || errors.brandModel) setErrors((er) => ({ ...er, itemName: undefined, brandModel: undefined }));
  }

  function pickItem(item: { itemName: string; brandModel: string | null }) {
    setValues((v) => ({ ...v, itemName: item.itemName, brandModel: item.brandModel ?? '' }));
    setPickerKey((k) => k + 1); // reload the device picker with these values
    setErrors((er) => ({ ...er, itemName: undefined }));
    requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('[data-focus="problem"]')?.focus());
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (submitting.current) return;
    const { errors: next, input } = validateEntry(values);
    setErrors(next);
    if (!input) {
      focusFirstInvalid();
      return;
    }

    submitting.current = true;
    setSaving(true);
    setSubmitError(null);
    try {
      const res =
        mode === 'create'
          ? await backend.createEntry(shop.id, session.uid, entryId, input)
          : await backend.updateEntry(shop.id, session.uid, entryId, input);
      if (mode === 'create') void backend.recordUsage(session.uid, { entries: 1 });
      novaEmit(mode === 'create' ? { type: 'entry-created', name: input.customerName, item: itemPhrase(input.itemName, input.brandModel), returning: !!known } : { type: 'entry-saved' });
      toast.show({
        tone: 'success',
        title: mode === 'create' ? 'Entry added' : 'Saved',
        text: res.queued ? 'Will sync when you’re online' : undefined,
      });
      // Editing returns to the page it came from; a new entry opens its page.
      if (mode === 'edit' && (window.history.state?.idx ?? 0) > 0) navigate(-1);
      else navigate(`/entries/${entryId}`, { replace: true });
    } catch (err) {
      if (err instanceof AppError && err.code === 'duplicate') {
        // Already saved (e.g. a retry after a slow network). Show it.
        navigate(`/entries/${entryId}`, { replace: true });
        return;
      }
      logError(mode === 'create' ? 'entry:create' : 'entry:update', err);
      setSubmitError(friendlyWriteError(err, session.isAdmin, 'We couldn’t save this entry. Please try again.'));
      novaEmit({ type: 'failed' });
      submitting.current = false;
      setSaving(false);
    }
  }

  function cancel() {
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
    else if (mode === 'edit') navigate(`/entries/${entryId}`, { replace: true });
    else navigate('/');
  }

  // The keyboard's Next key moves to the next field instead of submitting the form.
  function nextField(e: KeyboardEvent<HTMLFormElement>) {
    const t = e.target as HTMLElement;
    if (e.key !== 'Enter' || t.tagName !== 'INPUT' || (t as HTMLInputElement).type === 'search' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    const fields = [...e.currentTarget.querySelectorAll<HTMLElement>('input:not([type=hidden]):not(:disabled), textarea:not(:disabled), select:not(:disabled)')];
    const next = fields[fields.indexOf(t) + 1];
    if (next) next.focus();
    else t.blur();
  }

  const hasPrice = !!values.estimatedCost.replace(/[₹,\s]/g, '') || !!values.amountPaid;

  return (
    <form className="page" onSubmit={submit} onKeyDown={nextField} noValidate>
      <div className="page-header" style={{ alignItems: 'center', minHeight: 0 }}>
        <Button variant="plain" onClick={cancel} disabled={saving} style={{ marginLeft: -8 }} data-compact-left="">
          Cancel
        </Button>
      </div>
      <h1 className="large-title">{mode === 'edit' ? 'Edit' : known ? 'New Visit' : 'New Entry'}</h1>

      <section className="section">
        <p className="group-label">
          <User size={13} strokeWidth={2.6} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 6 }} />
          Customer
        </p>
        <div className="field-group">
          <FieldRow label="Name" error={errors.customerName}>
            {(p) => (
              <input {...p} autoComplete="off" autoCapitalize="words" enterKeyHint="next" placeholder="Customer’s name" value={values.customerName} maxLength={80} onChange={set('customerName')} autoFocus={mode === 'create' && !preset} />
            )}
          </FieldRow>
          <FieldRow label="Phone number" error={errors.customerPhone}>
            {(p) => <input {...p} type="tel" inputMode="tel" autoComplete="off" enterKeyHint="next" placeholder="98765 43210" value={values.customerPhone} onChange={setPhone} />}
          </FieldRow>
          {known && (
            <div className="field-row match-card" role="status">
              <CustomerAvatar customer={known} />
              <span className="row__body">
                <span className="row__title row__title--strong">Returning customer</span>
                <span className="row__sub">
                  {known.name} · {visitsLabel(known.visitCount)}
                </span>
              </span>
              <TierIcon visits={known.visitCount} size={15} />
            </div>
          )}
        </div>
      </section>

      <section className="section">
        <p className="group-label">
          <Package size={13} strokeWidth={2.6} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 6 }} />
          Item
        </p>
        <div className="field-group">
          {suggestions.length > 0 && (
            <div className="field-row">
              <span className="field-row__label">Same item as before?</span>
              <div className="chips-row" style={{ paddingTop: 6 }}>
                {suggestions.map((it) => {
                  const label = [it.itemName, it.brandModel].filter(Boolean).join(' · ');
                  const picked = values.itemName === it.itemName && (values.brandModel || '') === (it.brandModel ?? '');
                  return (
                    <button key={label} type="button" className="pick" aria-pressed={picked} onClick={() => pickItem(it)}>
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <DevicePicker
            key={pickerKey}
            itemName={values.itemName}
            brandModel={values.brandModel}
            shopType={shop.shopType}
            history={history}
            error={errors.itemName ?? errors.brandModel}
            onChange={setItem}
          />
          <FieldRow label="Problem" optional error={errors.issueDescription}>
            {(p) => <textarea {...p} data-focus="problem" rows={2} placeholder="What needs to be done?" value={values.issueDescription} maxLength={1000} onChange={set('issueDescription')} />}
          </FieldRow>
          <FieldRow label="Came with" optional error={errors.accessories}>
            {(p) => <input {...p} autoComplete="off" enterKeyHint="next" placeholder="Charger, cover, box…" value={values.accessories} maxLength={300} onChange={set('accessories')} />}
          </FieldRow>
        </div>
      </section>

      <section className="section">
        <p className="group-label">
          <Tag size={13} strokeWidth={2.6} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 6 }} />
          Price &amp; date
        </p>
        <div className="field-group">
          <FieldRow label="Price" optional prefix="₹" error={errors.estimatedCost}>
            {(p) => <input {...p} inputMode="numeric" pattern="[0-9]*" autoComplete="off" enterKeyHint="next" placeholder="0" value={values.estimatedCost} onChange={set('estimatedCost')} />}
          </FieldRow>
          {hasPrice && (
            <FieldRow label={mode === 'edit' ? 'Paid so far' : 'Advance'} optional prefix="₹" error={errors.amountPaid}>
              {(p) => <input {...p} inputMode="numeric" pattern="[0-9]*" autoComplete="off" enterKeyHint="next" placeholder="0" value={values.amountPaid} onChange={set('amountPaid')} />}
            </FieldRow>
          )}
          <FieldRow label="Ready by" optional error={errors.expectedCompletionDate}>
            {(p) => (
              <div className="date-field">
                <input
                  {...p}
                  type="date"
                  data-empty={values.expectedCompletionDate ? undefined : ''}
                  min={mode === 'create' ? todayISO() : undefined}
                  value={values.expectedCompletionDate}
                  onChange={set('expectedCompletionDate')}
                  onClick={(e) => {
                    // open the phone's date picker from anywhere in the field
                    try {
                      e.currentTarget.showPicker?.();
                    } catch {
                      // not allowed here; the field still works by typing
                    }
                  }}
                />
                {!values.expectedCompletionDate && (
                  <span className="date-field__placeholder" aria-hidden="true">
                    Choose a date
                  </span>
                )}
              </div>
            )}
          </FieldRow>
          <div className="field-row" style={{ paddingTop: 4 }}>
            <div className="chip-scroll" role="group" aria-label="Quick dates" style={{ marginTop: 0 }}>
              {QUICK_DATES.map(({ label, days }) => {
                const iso = todayISO(new Date(Date.now() + days * 86400000));
                const on = values.expectedCompletionDate === iso;
                return (
                  <button
                    key={label}
                    type="button"
                    className="pick"
                    aria-pressed={on}
                    onClick={() => setValues((v) => ({ ...v, expectedCompletionDate: on ? '' : iso }))}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <p className="group-label">
          <StickyNote size={13} strokeWidth={2.6} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 6 }} />
          Notes
        </p>
        <div className="field-group">
          <FieldRow label="Only you see these" optional error={errors.internalNotes}>
            {(p) => <textarea {...p} rows={2} placeholder="Anything to remember" value={values.internalNotes} maxLength={2000} onChange={set('internalNotes')} />}
          </FieldRow>
        </div>
      </section>

      {submitError && (
        <p className="field__error" role="alert" style={{ justifyContent: 'center' }}>
          <CircleAlert size={15} aria-hidden="true" />
          {submitError}
        </p>
      )}

      <div className="save-bar">
        <Button type="submit" variant="primary" size="lg" loading={saving}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </form>
  );
}
