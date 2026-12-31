import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// Teste la formule réellement présente dans verifier.html
const html = fs.readFileSync(new URL('../verifier.html', import.meta.url), 'utf8');
const src = html.match(/function expectedCrash\([\s\S]*?\n}\n/)[0];
const expectedCrash = new Function(src + 'return expectedCrash;')();
const v2 = n => expectedCrash(n.toString(16).padStart(12, '0').padEnd(64, '0'), 'X-V2').crash;

test('V2 : bornes 1.01x et 1000x', () => {
  assert.equal(v2(0), 1.01);
  assert.equal(v2(2 ** 48 - 1), 1000);
});

test('V2 : le retour joueur ne dépasse jamais 97 %', () => {
  const N = 100000, points = Array.from({ length: N }, (_, i) => v2(Math.floor((i + 0.5) / N * 2 ** 48)));
  for (const m of [1.01, 1.26, 1.5, 2, 5, 10, 100]) {
    const rtp = m * points.filter(c => c > m).length / N;
    assert.ok(rtp <= 0.971, `${m}x : ${rtp}`);
  }
});

test('les anciens tours gardent la formule V1', () => {
  assert.equal(expectedCrash('0'.repeat(64), 'KLSBET-JETX').crash, 1.01);
  assert.equal(expectedCrash('000000000aae60' + '0'.repeat(50), 'KLSBET-JETX').bucket, 700000);
});
