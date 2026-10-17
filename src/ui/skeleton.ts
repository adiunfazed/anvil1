/**
 * Draws the tracked body over the camera preview: bones as lines, joints as circles.
 * The joints that drive the count are larger and in the accent colour; the lines turn red
 * while the form is wrong and gold while tracking is unsure, so you can see what the counter sees.
 */
import type { MovementKey } from '../lib/repEngine';
import type { P } from '../lib/poseSignals';

const BONES: [number, number][] = [
  [11, 12], [11, 23], [12, 24], [23, 24], // torso
  [11, 13], [13, 15], [12, 14], [14, 16], // arms
  [23, 25], [25, 27], [24, 26], [26, 28], // legs
  [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32], // feet
];
const JOINTS = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];

/** The joints whose angle is being counted, per movement (both sides). */
const KEY_JOINTS: Record<MovementKey, number[]> = {
  pushup: [11, 13, 15, 12, 14, 16],
  dip: [11, 13, 15, 12, 14, 16],
  pullup: [11, 13, 15, 12, 14, 16],
  squat: [23, 25, 27, 24, 26, 28],
  lunge: [23, 25, 27, 24, 26, 28],
  'calf-raise': [25, 27, 29, 31, 26, 28, 30, 32],
  'glute-bridge': [11, 23, 25, 12, 24, 26],
  situp: [11, 23, 25, 12, 24, 26],
};

export type SkeletonState = 'ok' | 'bad' | 'unsure';
const MIN_VIS = 0.5;

export function drawSkeleton(canvas: HTMLCanvasElement, video: HTMLVideoElement, lm: P[] | undefined, key: MovementKey, state: SkeletonState, accent: string) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cw = canvas.clientWidth, ch = canvas.clientHeight;
  if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
  }
  const g = canvas.getContext('2d');
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, cw, ch);
  if (!lm || lm.length < 33 || !video.videoWidth) return;

  // the video is shown object-cover and mirrored: map landmarks the same way
  const vw = video.videoWidth, vh = video.videoHeight;
  const s = Math.max(cw / vw, ch / vh);
  const dw = vw * s, dh = vh * s;
  const ox = (cw - dw) / 2, oy = (ch - dh) / 2;
  const X = (p: P) => cw - (ox + p.x * dw);
  const Y = (p: P) => oy + p.y * dh;
  const seen = (i: number) => (lm[i]?.visibility ?? 0) >= MIN_VIS;
  const key_ = new Set(KEY_JOINTS[key]);

  const line = state === 'bad' ? 'rgba(255,79,94,0.95)' : state === 'unsure' ? 'rgba(255,207,51,0.9)' : 'rgba(255,255,255,0.9)';
  g.lineCap = 'round';
  // bones: a dark halo under each line keeps it readable on any background
  for (const pass of [0, 1]) {
    for (const [a, b] of BONES) {
      if (!seen(a) || !seen(b)) continue;
      const hot = key_.has(a) && key_.has(b);
      g.strokeStyle = pass === 0 ? 'rgba(0,0,0,0.45)' : hot && state === 'ok' ? accent : line;
      g.lineWidth = pass === 0 ? (hot ? 9 : 7) : hot ? 5 : 3;
      g.beginPath();
      g.moveTo(X(lm[a]), Y(lm[a]));
      g.lineTo(X(lm[b]), Y(lm[b]));
      g.stroke();
    }
  }
  // joints
  for (const i of JOINTS) {
    if (!seen(i)) continue;
    const hot = key_.has(i);
    const r = hot ? 8 : 5;
    g.beginPath();
    g.arc(X(lm[i]), Y(lm[i]), r, 0, Math.PI * 2);
    g.fillStyle = hot ? (state === 'ok' ? accent : line) : 'rgba(20,18,16,0.85)';
    g.fill();
    g.lineWidth = hot ? 3 : 2;
    g.strokeStyle = 'rgba(255,255,255,0.95)';
    g.stroke();
  }
  // head
  if (seen(0)) {
    g.beginPath();
    g.arc(X(lm[0]), Y(lm[0]), 6, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.fill();
  }
}
