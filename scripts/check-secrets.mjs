#!/usr/bin/env node
/**
 * Fails if anything that looks like a private credential is in the source
 * tree or the production build. Run before every deploy (npm run deploy does).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOTS = ['src', 'public', 'dist', 'scripts', 'tests'];
const ROOT_FILES = ['index.html', 'firebase.json', 'firestore.rules', 'package.json', '.env.example'];
const SKIP = new Set(['node_modules', '.git']);
const SELF = 'scripts/check-secrets.mjs';

const PATTERNS = [
  [/-----BEGIN (RSA |EC )?PRIVATE KEY-----/, 'private key'],
  [/"private_key"\s*:/, 'service-account private_key field'],
  [/"type"\s*:\s*"service_account"/, 'service-account JSON'],
  [/[a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com/, 'service-account identity'],
  [/firebase-admin/, 'Admin SDK reference (must not ship to the browser)', ['dist', 'src', 'public']],
  [/AIza[0-9A-Za-z_-]{35}/, 'hard-coded Google API key in source (use .env.local)', ['src', 'public', 'scripts', 'tests']],
];

const findings = [];

function scan(path, top) {
  const st = statSync(path);
  if (st.isDirectory()) {
    for (const name of readdirSync(path)) if (!SKIP.has(name)) scan(join(path, name), top);
    return;
  }
  if (path === SELF || st.size > 5_000_000) return;
  if (/\.(png|jpe?g|webp|woff2?|ico)$/.test(path)) return;
  const text = readFileSync(path, 'utf8');
  for (const [re, label, only] of PATTERNS) {
    if (only && !only.includes(top)) continue;
    if (re.test(text)) findings.push(`${path}: ${label}`);
  }
  if (/service-?account.*\.json$|-firebase-adminsdk-.*\.json$/i.test(path)) findings.push(`${path}: credential file in project`);
}

for (const r of ROOTS) {
  try {
    scan(r, r);
  } catch {
    /* folder may not exist yet */
  }
}
for (const f of ROOT_FILES) {
  try {
    scan(f, 'root');
  } catch {
    /* optional */
  }
}
for (const name of readdirSync('.')) {
  if (/\.json$/.test(name) && /adminsdk|service.?account/i.test(name)) findings.push(`${name}: credential file in project root`);
}

if (findings.length) {
  console.error('\n✖ Possible secrets found:\n  ' + findings.join('\n  ') + '\n');
  process.exit(1);
}
console.log('✔ No private credentials found in source or build output.');
