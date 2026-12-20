import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const manifestPath = path.join(root, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const parts = String(manifest.version || '0.0.0').split('.').map(Number);
while (parts.length < 3) parts.push(0);
parts[2] += 1;
const version = parts.join('.');
manifest.version = version;
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');

for (const file of ['index.html', 'app/index.html']) {
  const full = path.join(root, file);
  if (!fs.existsSync(full)) continue;
  let html = fs.readFileSync(full, 'utf8');
  html = html.replace(/(<meta name="klsbet-version" content=")[^"]+/g, `$1${version}`);
  html = html.replace(/((?:app|admin-enhancements|network-status)\.js\?v=)[^"']+/g, `$1${version}`);
  html = html.replace(/(styles\.css\?v=)[^"']+/g, `$1${version}`);
  fs.writeFileSync(full, html);
}
console.log(`MadBet version updated to ${version}`);
