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

test('security headers are preserved, and both approved font folders are cached as immutable', () => {
  const all = vercel.headers.find((h) => h.source === '/(.*)');
  const map = Object.fromEntries(all.headers.map((h) => [h.key, h.value]));
  assert.deepEqual(map, { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
  for (const src of ['/cormorant-garamond/(.*)', '/dm-sans/(.*)']) {
    const h = vercel.headers.find((x) => x.source === src);
    assert.ok(h, src);
    assert.deepEqual(h.headers, [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }], src);
  }
  // The retired fonts/ folder is gone, and so is its cache rule.
  assert.equal(exists('fonts'), false);
  assert.deepEqual(vercel.headers.map((h) => h.source), ['/(.*)', '/cormorant-garamond/(.*)', '/dm-sans/(.*)']);
  assert.deepEqual(Object.keys(vercel).sort(), ['headers', 'redirects'], 'no rewrites, clean-URL or trailing-slash changes');
});

test('no page links to the retired demo', () => {
  for (const f of listFiles().filter((x) => x.endsWith('.html'))) {
    assert.doesNotMatch(read(f), /href="\/demo/, f);
  }
});
