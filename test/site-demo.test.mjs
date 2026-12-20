// The interactive /demo/ walkthrough is retired: gone from the tree, redirected permanently. Pure ASCII.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read, exists, listFiles } from './lib/site.mjs';

const vercel = JSON.parse(read('vercel.json'));

test('demo directory is retired from the working tree', () => {
  assert.equal(exists('demo'), false);
  assert.equal(listFiles().some((f) => f.startsWith('demo/')), false);
});

test('vercel.json redirects /demo permanently to /request-access/ and /docs to /developers/', () => {
  const r = Object.fromEntries(vercel.redirects.map((x) => [x.source, x]));
  for (const src of ['/demo', '/demo/', '/demo/index.html']) {
    assert.equal(r[src].destination, '/request-access/', src);
    assert.equal(r[src].permanent, true, `${src} is permanent (308)`);
  }
  for (const src of ['/docs', '/docs/']) {
    assert.equal(r[src].destination, '/developers/', src);
    assert.equal(r[src].permanent, true, `${src} is permanent (308)`);
  }
  assert.equal(vercel.redirects.length, 5);
});

test('existing security and font cache headers are preserved', () => {
  const all = vercel.headers.find((h) => h.source === '/(.*)');
  const map = Object.fromEntries(all.headers.map((h) => [h.key, h.value]));
  assert.deepEqual(map, { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
  const fonts = vercel.headers.find((h) => h.source === '/fonts/(.*)');
  assert.deepEqual(fonts.headers, [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }]);
});

test('no page links to the retired demo', () => {
  for (const f of listFiles().filter((x) => x.endsWith('.html'))) {
    assert.doesNotMatch(read(f), /href="\/demo/, f);
  }
});
