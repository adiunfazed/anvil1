// Writes public/legal/licenses.txt: every open-source package shipped in the app, with its licence.
// Runs on every build, so the list always matches what's inside the app.
import { readFileSync, writeFileSync, existsSync } from 'fs';
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
const rows = [];
for (const [path, p] of Object.entries(lock.packages ?? {})) {
  if (!path.startsWith('node_modules/') || p.dev || p.devOptional) continue;
  const name = path.slice(path.lastIndexOf('node_modules/') + 13);
  let license = p.license;
  let author = '';
  const pj = `${path}/package.json`;
  if (existsSync(pj)) {
    const m = JSON.parse(readFileSync(pj, 'utf8'));
    license ??= typeof m.license === 'string' ? m.license : m.license?.type;
    author = typeof m.author === 'string' ? m.author : m.author?.name ?? '';
  }
  rows.push(`${name} ${p.version ?? ''}  |  ${license ?? 'see package'}${author ? `  |  ${author}` : ''}`);
}
rows.sort();
const head = [
  'ANVIL uses these open-source packages. Thank you to their authors.',
  'Fonts: Geist and Mona Sans, SIL Open Font License 1.1.',
  'Camera pose model: Google MediaPipe Pose Landmarker, Apache License 2.0.',
  'Each package is used under the licence shown; full licence texts are at each package\'s home page on npmjs.com.',
  '',
];
writeFileSync('public/legal/licenses.txt', head.concat(rows).join('\n') + '\n');
console.log(`licenses.txt: ${rows.length} packages`);
