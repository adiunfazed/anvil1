import fs from 'node:fs';
import path from 'node:path';

const candidates = [
  path.resolve('ios/App/App/Info.plist'),
  path.resolve('ios/App/Info.plist'),
];
const file = candidates.find((p) => fs.existsSync(p));
if (!file) {
  console.error('iOS Info.plist not found. Run `npx cap add ios` first, on a Mac.');
  process.exit(1);
}
let plist = fs.readFileSync(file, 'utf8');
const entries = [
  ['NSMotionUsageDescription', 'ANVIL uses motion data to count your steps with your phone’s built-in pedometer.'],
  ['NSPhotoLibraryAddUsageDescription', 'ANVIL saves workout cards to your Photos library when you choose Save image.'],
];
let changed = false;
for (const [keyName, description] of entries) {
  const key = `<key>${keyName}</key>`;
  if (plist.includes(key)) continue;
  const entry = `    ${key}\n    <string>${description}</string>\n`;
  const close = plist.lastIndexOf('</dict>');
  if (close < 0) throw new Error('Info.plist is not a valid plist dictionary.');
  plist = `${plist.slice(0, close)}${entry}${plist.slice(close)}`;
  changed = true;
}
if (changed) fs.writeFileSync(file, plist);
console.log(`Motion and Photos usage descriptions are configured in ${file}`);
