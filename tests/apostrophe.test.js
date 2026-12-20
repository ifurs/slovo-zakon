// House style: the Ukrainian apostrophe is ’ (U+2019) everywhere a player or a reader of the repo sees it.
// The README had ʼ (U+02BC) in four places while the game used ’.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const files = [
  'README.md',
  'index.html',
  'manifest.webmanifest',
  ...readdirSync(new URL('src/', root)).filter((f) => f.endsWith('.js')).map((f) => `src/${f}`),
  ...readdirSync(new URL('src/levels/', root)).filter((f) => f.endsWith('.js')).map((f) => `src/levels/${f}`),
];

test('player-facing text and the README use ’, not ʼ (U+02BC)', () => {
  for (const f of files) {
    const lines = readFileSync(new URL(f, root), 'utf8').split('\n');
    const bad = lines.map((l, i) => (l.includes('ʼ') ? `${f}:${i + 1}` : null)).filter(Boolean);
    assert.deepEqual(bad, [], `ʼ found at ${bad.join(', ')}`);
  }
});
