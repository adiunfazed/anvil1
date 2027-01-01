import { ChevronLeft, CircleAlert, Smartphone } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../app/AppState';
import { BrandMark } from '../components/Brand';
import { Button } from '../components/ui';
import type { PhoneSignIn } from '../data/backend';
import { DEMO_MODE, PHONE_SIGN_IN, PRODUCT_NAME } from '../config';
import { friendlyError, logError } from '../lib/errors';
import { formatPhone, normalizePhone } from '../lib/phone';
import { PLANS, TRIAL_DAYS, pickedPlan } from '../lib/plans';

function GoogleLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

type Step = 'start' | 'phone' | 'code';
// Saves SMS (Firebase bills after the first 10 a day): wait between sends, and a cap per visit.
const RESEND_SECONDS = 60;
const MAX_SENDS = 3;

export function Login() {
  const { backend } = useApp();
  const [step, setStep] = useState<Step>('start');
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [e164, setE164] = useState('');
  const [wait, setWait] = useState(0);
  const sends = useRef(0);
  const pending = useRef<PhoneSignIn | null>(null);
  const recaptcha = useRef<HTMLDivElement>(null);
  const picked = pickedPlan();

  useEffect(() => {
    if (wait <= 0) return;
    const id = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(id);
  }, [wait]);

  useEffect(() => () => pending.current?.cancel(), []);

  function go(next: Step, dir: 'next' | 'prev' = 'next') {
    setError(null);
    setDirection(dir);
    setStep(next);
  }

  async function google() {
    setBusy(true);
    setError(null);
    try {
      await backend.signInWithGoogle();
    } catch (err) {
      logError('sign-in', err);
      const msg = friendlyError(err, 'Sign-in didn’t work. Please try again.');
      if (msg !== 'Sign-in was cancelled.') setError(msg);
    } finally {
      setBusy(false);
    }
  }

  async function sendCode(e?: FormEvent) {
    e?.preventDefault();
    if (busy) return;
    const parsed = normalizePhone(phone);
    if (!parsed.ok) return setError(parsed.error);
    if (!recaptcha.current) return;
    if (sends.current >= MAX_SENDS) return setError('Too many codes for now. Try again later, or continue with Google.');
    setBusy(true);
    setError(null);
    try {
      pending.current?.cancel();
      pending.current = await backend.startPhoneSignIn(parsed.e164, recaptcha.current);
      sends.current += 1;
      setE164(parsed.e164);
      setCode('');
      setWait(RESEND_SECONDS);
      if (step !== 'code') go('code');
    } catch (err) {
      logError('phone:send', err);
      setError(friendlyError(err, 'Couldn’t send the code. Please try again.'));
    } finally {
      setBusy(false);
    }
  }

  async function verify(value = code) {
    if (busy || !pending.current) return;
    if (!/^\d{6}$/.test(value)) return setError('Enter the 6-digit code from the SMS.');
    setBusy(true);
    setError(null);
    try {
      await pending.current.confirm(value);
    } catch (err) {
      logError('phone:verify', err);
      setError(friendlyError(err, 'That code didn’t work. Please try again.'));
      setBusy(false);
    }
  }

  return (
    <>
      {DEMO_MODE && <div className="banner banner--demo">Demo — sign-in is simulated{step === 'code' ? ' · code 123456' : ''}</div>}
      <main className="auth">
        <div className="auth__inner">
          {step === 'start' ? (
            <div key="start" className={`ob__step ob__step--${direction}`} style={{ alignItems: 'center', width: '100%' }}>
              <span className="auth__logo">
                <BrandMark size={96} />
              </span>
              <h1 className="auth__title">{PRODUCT_NAME}</h1>
              <p className="auth__lead">Every customer item, from drop-off to pickup.</p>
              {picked && (
                <p className="auth__plan">
                  {picked === 'trial' ? `Starting your ${TRIAL_DAYS}-day free trial` : `Plan: ${PLANS[picked].name}`} · <Link to="/pricing">change</Link>
                </p>
              )}
              <div className="auth__cta stack gap-3">
                <button type="button" className="btn google-btn" onClick={google} disabled={busy} aria-busy={busy || undefined}>
                  {busy ? <span className="spinner" aria-hidden="true" /> : <GoogleLogo />}
                  {busy ? 'Signing in…' : 'Continue with Google'}
                </button>
                {PHONE_SIGN_IN && (
                  <Button variant="secondary" size="lg" block icon={Smartphone} onClick={() => go('phone')} disabled={busy}>
                    Continue with Phone
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <form
              key={step}
              className={`ob__step ob__step--${direction}`}
              style={{ width: '100%', textAlign: 'left' }}
              onSubmit={step === 'phone' ? sendCode : (e) => (e.preventDefault(), void verify())}
              noValidate
            >
              <button
                type="button"
                className="ob__back"
                aria-label="Back"
                onClick={() => {
                  if (step === 'code') {
                    pending.current?.cancel();
                    go('phone', 'prev');
                  } else go('start', 'prev');
                }}
                disabled={busy}
              >
                <ChevronLeft size={28} strokeWidth={2.4} aria-hidden="true" />
              </button>
              <span className="ob__badge" aria-hidden="true">
                <Smartphone size={30} strokeWidth={2} />
              </span>
              {step === 'phone' ? (
                <>
                  <h1 className="ob__title">Your phone number</h1>
                  <p className="ob__lead">We’ll send a 6-digit code by SMS.</p>
                  <div className="ob__field ob__field--prefix">
                    <span className="ob__prefix">+91</span>
                    <input
                      className="ob__input"
                      aria-label="Phone number"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel-national"
                      autoFocus
                      placeholder="98765 43210"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </div>
                </>
              ) : (
                <>
                  <h1 className="ob__title">Enter the code</h1>
                  <p className="ob__lead">Sent to {formatPhone(e164)}</p>
                  <div className="ob__field">
                    <input
                      className="ob__input ob__input--code"
                      aria-label="6-digit code"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      autoFocus
                      maxLength={6}
                      placeholder="••••••"
                      value={code}
                      onChange={(e) => {
                        const v = e.target.value.replace(/\D/g, '').slice(0, 6);
                        setCode(v);
                        setError(null);
                        if (v.length === 6) void verify(v);
                      }}
                    />
                  </div>
                </>
              )}
              {error && (
                <p className="ob__error" role="alert">
                  <CircleAlert size={15} aria-hidden="true" />
                  {error}
                </p>
              )}
              <div className="stack gap-2" style={{ marginTop: 22 }}>
                <Button type="submit" variant="primary" size="lg" block loading={busy}>
                  {step === 'phone' ? 'Send Code' : 'Verify'}
                </Button>
                {step === 'code' && (
                  <Button variant="plain" block disabled={wait > 0 || busy} onClick={() => void sendCode()}>
                    {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
                  </Button>
                )}
              </div>
            </form>
          )}

          {/* Firebase's invisible reCAPTCHA lives here (required for SMS codes). */}
          <div ref={recaptcha} aria-hidden="true" />

          {step === 'start' && error && (
            <p className="auth__error" role="alert">
              {error}
            </p>
          )}
          {step === 'start' && !picked && (
            <p className="auth__pricing">
              New to {PRODUCT_NAME}? <Link to="/pricing">See plans & pricing</Link> · {TRIAL_DAYS}-day free trial
            </p>
          )}
          <p className="auth__legal">
            By continuing you agree to the <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy</Link>.
          </p>
        </div>
      </main>
    </>
  );
}
