import fs from 'node:fs';
import path from 'node:path';
const pkgPath = path.resolve('package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const parts = String(pkg.version || '0.0.0').split('.').map(Number);
while (parts.length < 3) parts.push(0);
parts[2] += 1;
pkg.version = parts.join('.');
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
for (const file of ['index.html', 'app/index.html']) {
  if (!fs.existsSync(file)) continue;
  const html = fs.readFileSync(file, 'utf8').replace(/Version \d+\.\d+\.\d+/g, `Version ${pkg.version}`).replace(/(<meta name="klsbet-version" content=")[^"]+/g, `$1${pkg.version}`).replace(/((?:app|admin-enhancements)\.js\?v=)[^"']+/g, `$1${pkg.version}`).replace(/(styles\.css\?v=)[^"']+/g, `$1${pkg.version}`);
  fs.writeFileSync(file, html);
}
console.log(`KLSBET version updated to ${pkg.version}`);
