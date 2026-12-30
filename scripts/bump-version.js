import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const readJson = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const writeJson = (file, value) => fs.writeFileSync(path.join(root, file), JSON.stringify(value, null, 2) + '\n');

const manifest = readJson('manifest.json');
const parts = String(manifest.version || '0.0.0').split('.').map(Number);
while (parts.length < 3) parts.push(0);
parts[2] += 1;
const version = parts.join('.');

// Keep every version source synchronized so the visible version is the deployed build.
for (const file of ['manifest.json', 'app/manifest.json']) {
  if (!fs.existsSync(path.join(root, file))) continue;
  const value = readJson(file);
  value.version = version;
  writeJson(file, value);
}
if (fs.existsSync(path.join(root, 'package.json'))) {
  const value = readJson('package.json');
  value.version = version;
  writeJson('package.json', value);
}
for (const file of ['app-version.json', 'app/app-version.json']) {
  if (!fs.existsSync(path.join(root, file))) continue;
  const value = readJson(file);
  value.version = version;
  value.deployed_at = new Date().toISOString();
  writeJson(file, value);
}

for (const file of ['app.js', 'app/app.js']) {
  const full = path.join(root, file);
  if (!fs.existsSync(full)) continue;
  let js = fs.readFileSync(full, 'utf8');
  js = js.replace(/(window\.MADBET_VERSION\|\|')[^']+/g, `$1${version}`);
  js = js.replace(/(Version )\d+\.\d+\.\d+/g, `$1${version}`);
  fs.writeFileSync(full, js);
}

for (const file of ['index.html', 'app/index.html']) {
  const full = path.join(root, file);
  if (!fs.existsSync(full)) continue;
  let html = fs.readFileSync(full, 'utf8');
  html = html.replace(/(<meta name="klsbet-version" content=")[^"]+/g, `$1${version}`);
  html = html.replace(/window\.MADBET_VERSION='[^']+'/g, `window.MADBET_VERSION='${version}'`);
  html = html.replace(/(Version )\d+\.\d+\.\d+/g, `$1${version}`);
  html = html.replace(/(<b[^>]*data-app-version[^>]*>)\d+\.\d+\.\d+(<\/b>)/g, `$1${version}$2`);
  html = html.replace(/((?:app|admin-enhancements|network-status)\.js\?v=)[^"']+/g, `$1${version}`);
  html = html.replace(/(styles\.css\?v=)[^"']+/g, `$1${version}`);
  fs.writeFileSync(full, html);
}
console.log(`MadBet version updated to ${version}`);
