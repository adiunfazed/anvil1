import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { doc, setDoc, getDoc, deleteDoc } from 'firebase/firestore';

const env = await initializeTestEnvironment({ projectId: 'anvil-test', firestore: { rules: readFileSync('../firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 } });
const now = Date.now();
const me = env.authenticatedContext('alice').firestore();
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
await t('settings at another doc id', assertFails(setDoc(P(me, 'settings', 'other'), settings)));
await t('far-future timestamp', assertFails(setDoc(P(me, 'templates', 't1'), { ...template, updatedAt: now + 10 * 864e5 })));
await t('workout name too long', assertFails(setDoc(P(me, 'workouts', 'w1'), { ...workout, name: 'x'.repeat(61) })));
await t('bad body date', assertFails(setDoc(P(me, 'bodyweight', 'b2'), { ...body, id: 'b2', date: 'yesterday' })));
await t('exercise mode must be reps/time', assertFails(setDoc(P(me, 'exercises', exercise.id), { ...exercise, mode: 'distance' })));

console.log(`\n${pass} passed, ${fail} failed`);
await env.cleanup();
process.exit(fail ? 1 : 0);
