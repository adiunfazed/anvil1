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
const key = '<key>NSMotionUsageDescription</key>';
if (!plist.includes(key)) {
  const entry = `    ${key}\n    <string>ANVIL uses motion data to count your steps with your phone’s built-in pedometer.</string>\n`;
  const close = plist.lastIndexOf('</dict>');
  if (close < 0) throw new Error('Info.plist is not a valid plist dictionary.');
  plist = `${plist.slice(0, close)}${entry}${plist.slice(close)}`;
  fs.writeFileSync(file, plist);
}
console.log(`Motion usage description is configured in ${file}`);
