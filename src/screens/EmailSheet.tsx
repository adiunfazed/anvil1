import { back } from '../ui/nav';
import { useState } from 'react';
import { authErrorText, resetPassword, signInEmail } from '../store/sync';
import { Button, Segmented, Sheet, TextInput } from '../ui/kit';

export function EmailSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: string; ok?: boolean } | null>(null);
  const valid = /\S+@\S+\.\S+/.test(email) && pw.length >= 6;
  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setMsg(null);
    try {
      await signInEmail(email.trim(), pw, mode === 'up');
      back();
    } catch (e) {
      const t = authErrorText(e);
      if (t) setMsg({ t });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={mode === 'in' ? 'Sign in' : 'Create account'}>
      <Segmented value={mode} onChange={(m) => (setMode(m), setMsg(null))} options={[{ value: 'in', label: 'Sign in' }, { value: 'up', label: 'New account' }]} />
      <div className="mt-4 flex flex-col gap-3">
        <TextInput value={email} onChange={setEmail} type="email" inputMode="email" placeholder="Email" label="Email" />
        <TextInput value={pw} onChange={setPw} type="password" placeholder={mode === 'up' ? 'Password (6+ characters)' : 'Password'} label="Password" onEnter={submit} />
        {msg && <p className={msg.ok ? 'text-[14px] text-accent-ink' : 'text-[14px] text-danger'}>{msg.t}</p>}
        <Button kind="primary" size="lg" disabled={!valid || busy} onClick={submit}>
          {busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : 'Create account'}
        </Button>
        {mode === 'in' && (
          <Button
            kind="ghost"
            onClick={async () => {
              if (!/\S+@\S+\.\S+/.test(email)) return setMsg({ t: 'Type your email above first.' });
              try {
                await resetPassword(email.trim());
                setMsg({ t: 'Check your inbox for a reset link.', ok: true });
              } catch (e) {
                setMsg({ t: authErrorText(e) });
              }
            }}
          >
            Forgot password?
          </Button>
        )}
      </div>
    </Sheet>
  );
}
