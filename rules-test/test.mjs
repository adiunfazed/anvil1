import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { doc, setDoc, getDoc, deleteDoc, getDocs, collection, writeBatch, serverTimestamp, updateDoc, query, where } from 'firebase/firestore';

const env = await initializeTestEnvironment({ projectId: 'anvil-test', firestore: { rules: readFileSync('../firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 } });
const now = Date.now();
const me = env.authenticatedContext('alice', { email: 'alice@example.com', email_verified: true }).firestore();
const admin = env.authenticatedContext('boss', { email: 'unfazed.adibiz@gmail.com', email_verified: true, firebase: { sign_in_provider: 'google.com' } }).firestore();
// same verified email, but an email/password account: must NOT be the admin
const pwAdmin = env.authenticatedContext('eve', { email: 'unfazed.adibiz@gmail.com', email_verified: true, firebase: { sign_in_provider: 'password' } }).firestore();
const fakeAdmin = env.authenticatedContext('mallory', { email: 'unfazed.adibiz@gmail.com', email_verified: false }).firestore();
const them = env.authenticatedContext('bob').firestore();
const anon = env.unauthenticatedContext().firestore();
let pass = 0, fail = 0;
async function t(name, p) { try { await p; pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, e.message?.slice(0, 120)); } }

// shapes exactly as the app writes them (after JSON strip of undefined)
const template = { id: 't1', name: 'Upper A', updatedAt: now, items: [{ uid: 'u1', exerciseId: 'bench-press', rest: 150, note: '', group: null, sets: [{ weight: 60, reps: 10 }] }] };
const workout = { id: 'w1', templateId: 't1', name: 'Upper A', startedAt: now - 3600e3, endedAt: now, updatedAt: now, items: [{ uid: 'i1', exerciseId: 'bench-press', name: 'Bench Press', section: 'Chest', mode: 'reps', rest: 150, group: null, note: '', sets: [{ uid: 's1', planWeight: 60, planReps: 10, weight: 60, reps: 10, done: true, doneAt: now, warmup: false, rpe: null, note: '' }] }] };
const body = { id: 'bw-2026-10-17', date: '2026-10-17', weightKg: 72.5, chestCm: null, armsCm: null, waistCm: null, thighsCm: null, updatedAt: now };
const exercise = { id: 'zercher-carry', name: 'Zercher Carry', section: 'Full body', muscles: ['Full body'], equipment: 'barbell', rest: 90, mode: 'reps', aliases: [], custom: true, updatedAt: now };
const profile = { name: 'Aditya', goal: 'muscle', experience: 'some', daysPerWeek: 4, sex: null, birthYear: null, heightCm: 175, weightKg: 72.5, onboarded: true, updatedAt: now };
const settings = { theme: 'dark', unit: 'kg', sound: true, restAlertsOnly: false, haptics: true, weeklyTarget: 4, barKg: 20, plates: [25, 20, 15, 10, 5, 2.5, 1.25], setsPerMuscleTarget: 12, defaultRest: 90, schedule: { kind: 'weekly', week: ['t1', null, null, null, null, null, null], cycle: [], programName: 'Upper / Lower' }, syncBody: false, updatedAt: now };

const P = (db, ...p) => doc(db, 'users', 'alice', ...p);
console.log('Owner can write and read every real document shape');
await t('template', assertSucceeds(setDoc(P(me, 'templates', 't1'), template)));
await t('workout', assertSucceeds(setDoc(P(me, 'workouts', 'w1'), workout)));
await t('bodyweight', assertSucceeds(setDoc(P(me, 'bodyweight', body.id), body)));
await t('custom exercise', assertSucceeds(setDoc(P(me, 'exercises', exercise.id), exercise)));
await t('profile', assertSucceeds(setDoc(P(me, 'profile', 'main'), profile)));
await t('settings', assertSucceeds(setDoc(P(me, 'settings', 'main'), settings)));
await t('tombstone (soft delete)', assertSucceeds(setDoc(P(me, 'templates', 't1'), { ...template, deleted: true, updatedAt: now + 1 })));
await t('read own workout', assertSucceeds(getDoc(P(me, 'workouts', 'w1'))));
await t('delete own body entry', assertSucceeds(deleteDoc(P(me, 'bodyweight', body.id))));

console.log('Nobody else gets in');
await t('other user cannot read', assertFails(getDoc(P(them, 'workouts', 'w1'))));
await t('other user cannot write', assertFails(setDoc(P(them, 'workouts', 'w2'), { ...workout, id: 'w2' })));
await t('signed-out cannot read', assertFails(getDoc(P(anon, 'profile', 'main'))));
await t('signed-out cannot write', assertFails(setDoc(P(anon, 'settings', 'main'), settings)));
await t('records are never client-writable', assertFails(setDoc(P(me, 'records', 'bench-press'), { weight: 500 })));
await t('user root doc locked', assertFails(setDoc(doc(me, 'users', 'alice'), { x: 1 })));

console.log('Bad shapes are rejected');
await t('doc id must match data id', assertFails(setDoc(P(me, 'workouts', 'wX'), workout)));
await t('absurd bodyweight', assertFails(setDoc(P(me, 'profile', 'main'), { ...profile, weightKg: 5000 })));
await t('unknown unit', assertFails(setDoc(P(me, 'settings', 'main'), { ...settings, unit: 'stone' })));
await t('appearance saved', assertSucceeds(setDoc(P(me, 'settings', 'main'), { ...settings, appearance: { theme: 'arctic', style: 'bold', reduceMotion: false } })));
await t('unknown theme', assertFails(setDoc(P(me, 'settings', 'main'), { ...settings, appearance: { theme: 'neon', style: 'bold', reduceMotion: false } })));
await t('blossom with lava switches', assertSucceeds(setDoc(P(me, 'settings', 'main'), { ...settings, appearance: { theme: 'blossom', style: 'classy', reduceMotion: false, toggle: 'lava' } })));
await t('unknown switch', assertFails(setDoc(P(me, 'settings', 'main'), { ...settings, appearance: { theme: 'dark', style: 'classy', reduceMotion: false, toggle: 'neon' } })));
await t('extra appearance field', assertFails(setDoc(P(me, 'settings', 'main'), { ...settings, appearance: { theme: 'dark', style: 'classy', reduceMotion: false, css: 'x' } })));
await t('settings at another doc id', assertFails(setDoc(P(me, 'settings', 'other'), settings)));
await t('far-future timestamp', assertFails(setDoc(P(me, 'templates', 't1'), { ...template, updatedAt: now + 10 * 864e5 })));
await t('workout name too long', assertFails(setDoc(P(me, 'workouts', 'w1'), { ...workout, name: 'x'.repeat(61) })));
await t('bad body date', assertFails(setDoc(P(me, 'bodyweight', 'b2'), { ...body, id: 'b2', date: 'yesterday' })));
await t('exercise mode must be reps/time', assertFails(setDoc(P(me, 'exercises', exercise.id), { ...exercise, mode: 'distance' })));

console.log('Accounts, plans and the admin');
const account = { uid: 'alice', email: 'alice@example.com', name: 'Aditya', createdAt: now - 864e5, lastSeenAt: now, sessions: 12, sessionsWeek: 3, firstSessionAt: now - 30 * 864e5, lastSessionAt: now - 3600e3, platform: 'android', installed: true, version: '3.3.0', updatedAt: now };
const A = (db, col, id = 'alice') => doc(db, col, id);
await t('user writes own account summary', assertSucceeds(setDoc(A(me, 'accounts'), account)));
await t('user cannot fake their email', assertFails(setDoc(A(me, 'accounts'), { ...account, email: 'someone@else.com' })));
await t('user cannot add extra fields', assertFails(setDoc(A(me, 'accounts'), { ...account, plan: 'premium' })));
await t('user cannot write another account', assertFails(setDoc(A(them, 'accounts'), account)));
await t('user cannot list accounts', assertFails(getDocs(collection(me, 'accounts'))));
await t('user cannot give themselves Premium', assertFails(setDoc(A(me, 'entitlements'), { plan: 'premium', until: null, suspended: false, updatedAt: now, updatedBy: 'alice' })));
await t('admin lists accounts', assertSucceeds(getDocs(collection(admin, 'accounts'))));
await t('unverified admin email is not admin', assertFails(getDocs(collection(fakeAdmin, 'accounts'))));
await t('password account with the admin email cannot grant Premium', assertFails(setDoc(A(pwAdmin, 'entitlements'), { plan: 'premium', until: now + 30 * 864e5, suspended: false, updatedAt: now, updatedBy: 'x' })));
await t('admin grants Premium', assertSucceeds(setDoc(A(admin, 'entitlements'), { plan: 'premium', until: now + 30 * 864e5, suspended: false, updatedAt: now, updatedBy: 'unfazed.adibiz@gmail.com' })));
await t('user reads own plan', assertSucceeds(getDoc(A(me, 'entitlements'))));
await t('other user cannot read the plan', assertFails(getDoc(A(them, 'entitlements'))));
await t('admin writes a private note', assertSucceeds(setDoc(A(admin, 'adminNotes'), { text: 'beta tester', updatedAt: now })));
await t('user cannot read admin notes', assertFails(getDoc(A(me, 'adminNotes'))));
await t('admin cannot read anyone\'s training', assertFails(getDoc(P(admin, 'workouts', 'w1'))));
await t('admin pauses the account', assertSucceeds(setDoc(A(admin, 'entitlements'), { plan: 'free', until: null, suspended: true, updatedAt: now, updatedBy: 'unfazed.adibiz@gmail.com' })));
await t('paused user cannot write training', assertFails(setDoc(P(me, 'workouts', 'w1'), { ...workout, updatedAt: now + 5 })));
await t('paused user can still read', assertSucceeds(getDoc(P(me, 'workouts', 'w1'))));
await t('admin restores', assertSucceeds(setDoc(A(admin, 'entitlements'), { plan: 'free', until: null, suspended: false, updatedAt: now, updatedBy: 'unfazed.adibiz@gmail.com' })));
await t('restored user can write again', assertSucceeds(setDoc(P(me, 'workouts', 'w1'), { ...workout, updatedAt: now + 6 })));

console.log('Premium: one free trial, ever');
const DAY = 86400000;
const carol = env.authenticatedContext('carol', { email: 'carol@example.com', email_verified: true }).firestore();
const dave = env.authenticatedContext('dave', { email: 'dave@example.com', email_verified: true }).firestore();
const unverified = env.authenticatedContext('uv', { email: 'uv@example.com', email_verified: false }).firestore();
const trialEnt = (t = Date.now()) => ({ plan: 'premium', kind: 'trial', status: 'active', until: t + 7 * DAY, startedAt: t, suspended: false, pausedLeft: null, updatedAt: t, updatedBy: 'trial' });
const startTrial = (db, uid, email, ent = trialEnt()) => {
  const b = writeBatch(db);
  b.set(doc(db, 'entitlements', uid), ent);
  b.set(doc(db, 'trials', email), { uid, at: serverTimestamp() });
  return b.commit();
};
await t('trial without its trials record is refused', assertFails(setDoc(doc(carol, 'entitlements', 'carol'), trialEnt())));
await t('trial longer than 7 days is refused', assertFails(startTrial(carol, 'carol', 'carol@example.com', { ...trialEnt(), until: Date.now() + 9 * DAY })));
await t('trial for someone else\'s email is refused', assertFails(startTrial(carol, 'carol', 'dave@example.com')));
await t('unverified email gets no trial', assertFails(startTrial(unverified, 'uv', 'uv@example.com')));
await t('a trial cannot be a paid plan', assertFails(startTrial(carol, 'carol', 'carol@example.com', { ...trialEnt(), kind: 'lifetime', until: null })));
await t('carol starts her 7-day trial', assertSucceeds(startTrial(carol, 'carol', 'carol@example.com')));
await t('carol reads her trial record', assertSucceeds(getDoc(doc(carol, 'trials', 'carol@example.com'))));
await t('a second trial is refused', assertFails(startTrial(carol, 'carol', 'carol@example.com', trialEnt(Date.now() + 1000))));
await t('the trial record cannot be deleted', assertFails(deleteDoc(doc(carol, 'trials', 'carol@example.com'))));
await t('the trial record cannot be changed', assertFails(setDoc(doc(carol, 'trials', 'carol@example.com'), { uid: 'carol', at: serverTimestamp() })));
await t('user cannot extend their own trial', assertFails(setDoc(doc(carol, 'entitlements', 'carol'), { ...trialEnt(), until: Date.now() + 30 * DAY, updatedBy: 'carol' })));
await t('user cannot give themselves lifetime', assertFails(setDoc(doc(dave, 'entitlements', 'dave'), { plan: 'premium', kind: 'lifetime', status: 'active', until: null, suspended: false, updatedAt: now, updatedBy: 'dave' })));
await t('user cannot un-revoke or edit plan fields', assertFails(updateDoc(doc(carol, 'entitlements', 'carol'), { status: 'active', kind: 'monthly' })));

console.log('Premium: UPI payments');
const pay = (uid, email, plan, amount, days, extra = {}) => ({ uid, name: 'Dave', email, plan, amount, days, provider: 'manual_upi', status: 'pending', submittedAt: serverTimestamp(), reviewedAt: null, reviewedBy: null, note: null, ...extra });
await t('owner sends a real-price monthly payment', assertSucceeds(setDoc(doc(dave, 'payments', '412345678901'), pay('dave', 'dave@example.com', 'monthly', 499, 30))));
await t('3-month and lifetime prices are accepted', assertSucceeds(setDoc(doc(dave, 'payments', '412345678902'), pay('dave', 'dave@example.com', 'quarterly', 1299, 90))));
await t('lifetime at a round ₹5,000 is refused', assertFails(setDoc(doc(dave, 'payments', '412345678912'), pay('dave', 'dave@example.com', 'lifetime', 5000, 0))));
await t('lifetime at its price', assertSucceeds(setDoc(doc(dave, 'payments', '412345678903'), pay('dave', 'dave@example.com', 'lifetime', 4999, 0))));
await t('wrong price is refused', assertFails(setDoc(doc(dave, 'payments', '412345678904'), pay('dave', 'dave@example.com', 'monthly', 1, 30))));
await t('wrong length is refused', assertFails(setDoc(doc(dave, 'payments', '412345678905'), pay('dave', 'dave@example.com', 'monthly', 499, 365))));
await t('unknown plan is refused', assertFails(setDoc(doc(dave, 'payments', '412345678906'), pay('dave', 'dave@example.com', 'yearly', 499, 30))));
await t('amount as text is refused', assertFails(setDoc(doc(dave, 'payments', '412345678907'), pay('dave', 'dave@example.com', 'monthly', '499', 30))));
await t('user cannot send it already approved', assertFails(setDoc(doc(dave, 'payments', '412345678908'), pay('dave', 'dave@example.com', 'monthly', 499, 30, { status: 'approved' }))));
await t('user cannot pre-review', assertFails(setDoc(doc(dave, 'payments', '412345678909'), pay('dave', 'dave@example.com', 'monthly', 499, 30, { reviewedBy: 'dave@example.com' }))));
await t('user cannot forge another user', assertFails(setDoc(doc(dave, 'payments', '412345678910'), pay('carol', 'carol@example.com', 'monthly', 499, 30))));
await t('user cannot back-date', assertFails(setDoc(doc(dave, 'payments', '412345678911'), pay('dave', 'dave@example.com', 'monthly', 499, 30, { submittedAt: new Date(2020, 0, 1) }))));
await t('malformed UTR is refused', assertFails(setDoc(doc(dave, 'payments', '41234567'), pay('dave', 'dave@example.com', 'monthly', 499, 30))));
await t('a used UTR cannot be sent again', assertFails(setDoc(doc(carol, 'payments', '412345678901'), pay('carol', 'carol@example.com', 'monthly', 499, 30, { name: 'Carol' }))));
await t('user cannot delete a payment', assertFails(deleteDoc(doc(dave, 'payments', '412345678901'))));
await t('user cannot approve their own payment', assertFails(updateDoc(doc(dave, 'payments', '412345678901'), { status: 'approved' })));
await t('others cannot read my payment', assertFails(getDoc(doc(carol, 'payments', '412345678901'))));
await t('a free UTR can be looked up', assertSucceeds(getDoc(doc(carol, 'payments', '499999999999'))));
await t('owner lists own payments', assertSucceeds(getDocs(query(collection(dave, 'payments'), where('uid', '==', 'dave')))));
await t('nobody lists everyone\'s payments', assertFails(getDocs(collection(dave, 'payments'))));

console.log('Premium: the host reviews and manages access');
const by = 'unfazed.adibiz@gmail.com';
const log = (action, uid, detail) => ({ action, uid, name: 'Dave', detail, by, at: serverTimestamp() });
const paid = (kind, until) => ({ plan: 'premium', kind, status: 'active', until, startedAt: now, suspended: false, pausedLeft: null, updatedAt: now, updatedBy: by });
const review = (db, utr, status, note, ent, logId) => {
  const b = writeBatch(db);
  b.update(doc(db, 'payments', utr), { status, reviewedAt: serverTimestamp(), reviewedBy: by, note });
  if (ent) b.set(doc(db, 'entitlements', 'dave'), ent);
  if (logId) b.set(doc(db, 'adminLog', logId), log(status === 'approved' ? 'approve' : 'reject', 'dave', utr));
  return b.commit();
};
await t('approval without access in the same batch is refused', assertFails(review(admin, '412345678901', 'approved', null, null, 'approve-412345678901')));
await t('approval with too little access is refused', assertFails(review(admin, '412345678901', 'approved', null, paid('monthly', Date.now() + 2 * DAY), 'approve-412345678901')));
await t('approval without the audit entry is refused', assertFails(review(admin, '412345678901', 'approved', null, paid('monthly', Date.now() + 30 * DAY), null)));
await t('host impostor cannot approve', assertFails(review(pwAdmin, '412345678901', 'approved', null, paid('monthly', Date.now() + 30 * DAY), 'approve-412345678901')));
await t('host approves: payment, access and log in one batch', assertSucceeds(review(admin, '412345678901', 'approved', null, paid('monthly', Date.now() + 30 * DAY), 'approve-412345678901')));
await t('a payment cannot be reviewed twice', assertFails(review(admin, '412345678901', 'rejected', 'again', null, 'reject-412345678901')));
await t('host rejects with a reason', assertSucceeds(review(admin, '412345678902', 'rejected', 'UTR not found in the bank statement', null, 'reject-412345678902')));
await t('the user reads the rejection', assertSucceeds(getDoc(doc(dave, 'payments', '412345678902'))));
await t('host approves lifetime', assertSucceeds(review(admin, '412345678903', 'approved', null, paid('lifetime', null), 'approve-412345678903')));
await t('host revokes lifetime', assertSucceeds(setDoc(doc(admin, 'entitlements', 'dave'), { ...paid('lifetime', null), plan: 'free', status: 'expired' })));
await t('host reactivates lifetime', assertSucceeds(setDoc(doc(admin, 'entitlements', 'dave'), paid('lifetime', null))));
await t('host grants 30 days', assertSucceeds(setDoc(doc(admin, 'entitlements', 'dave'), paid('custom', Date.now() + 30 * DAY))));
await t('host extends by 7 days', assertSucceeds(setDoc(doc(admin, 'entitlements', 'dave'), paid('custom', Date.now() + 37 * DAY))));
await t('host sets a custom end date', assertSucceeds(setDoc(doc(admin, 'entitlements', 'dave'), paid('custom', Date.UTC(2031, 0, 1)))));
await t('host pauses Premium', assertSucceeds(setDoc(doc(admin, 'entitlements', 'dave'), { ...paid('custom', null), plan: 'free', status: 'paused', pausedLeft: 20 * DAY })));
await t('host writes the audit log', assertSucceeds(setDoc(doc(admin, 'adminLog', 'grant-1'), log('grant', 'dave', '30 days'))));
await t('audit entry with a forged author is refused', assertFails(setDoc(doc(admin, 'adminLog', 'grant-2'), { ...log('grant', 'dave', '30 days'), by: 'someone@else.com' })));
await t('audit log cannot be changed', assertFails(setDoc(doc(admin, 'adminLog', 'grant-1'), log('grant', 'dave', '365 days'))));
await t('audit log cannot be deleted', assertFails(deleteDoc(doc(admin, 'adminLog', 'grant-1'))));
await t('users cannot read the audit log', assertFails(getDoc(doc(dave, 'adminLog', 'grant-1'))));
await t('users cannot write the audit log', assertFails(setDoc(doc(dave, 'adminLog', 'grant-3'), { ...log('grant', 'dave', 'x'), by: 'dave@example.com' })));
await t('host impostors cannot read payments', assertFails(getDocs(collection(fakeAdmin, 'payments'))));
await t('host lists all payments', assertSucceeds(getDocs(collection(admin, 'payments'))));
await t('old admin panels can still write the old plan shape', assertSucceeds(setDoc(doc(admin, 'entitlements', 'dave'), { plan: 'premium', until: Date.now() + DAY, suspended: false, updatedAt: now, updatedBy: by })));

// account deletion (Delete account in You)
await t('someone else cannot delete my training', assertFails(deleteDoc(P(them, 'workouts', 'w1'))));
await t('user deletes own training', assertSucceeds(deleteDoc(P(me, 'workouts', 'w1'))));
await t('user deletes own profile', assertSucceeds(deleteDoc(doc(me, 'users', 'alice', 'profile', 'main'))));
await t('someone else cannot delete my account summary', assertFails(deleteDoc(A(them, 'accounts'))));
await t('user deletes own account summary', assertSucceeds(deleteDoc(A(me, 'accounts'))));

console.log(`\n${pass} passed, ${fail} failed`);
await env.cleanup();
process.exit(fail ? 1 : 0);
