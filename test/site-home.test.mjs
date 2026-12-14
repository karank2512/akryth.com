// Home page (index.html) checks: arrival script survives blocked storage, copy stays honest,
// and the hero has a visible demo call to action. Pure ASCII on purpose.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

// The arrival block runs from its banner comment up to the fog banner comment.
const arrivalSource = () => {
  const start = html.indexOf('/* ---------- arrival ---------- */');
  const end = html.indexOf('/* ---------- fog', start);
  assert.ok(start >= 0 && end > start, 'arrival script block found in index.html');
  return html.slice(start, end);
};

// Every browser global the arrival script touches is passed explicitly, so the test does not
// depend on whether this Node version ships its own sessionStorage (Node 25 does, Node 22 does not).
const makeContext = (storage) => {
  const classes = new Set();
  const mark = {
    textContent: 'akryth',
    innerHTML: '',
    parentElement: { style: {} },
    querySelectorAll: () => [],
  };
  const document = {
    body: { classList: { add: (...c) => c.forEach((x) => classes.add(x)), contains: (c) => classes.has(c) } },
    getElementById: (id) => (id === 'intro-mark' ? mark : null),
    querySelectorAll: () => [],
  };
  const sandbox = {
    document,
    location: { search: '' },
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: (cb) => { cb(0); return 1; },
    setTimeout: (cb) => { cb(); return 1; },
  };
  if (storage !== 'throws') sandbox.sessionStorage = storage;
  const ctx = vm.createContext(sandbox);
  if (storage === 'throws') {
    // Accessors on the sandbox object do not reach the context's global, so install the
    // throwing getter from inside the context, as a browser with blocked storage behaves.
    vm.runInContext(`Object.defineProperty(globalThis, 'sessionStorage', {
      configurable: true,
      get() { const e = new Error('The operation is insecure.'); e.name = 'SecurityError'; throw e; },
    });`, ctx);
  }
  return { ctx, classes };
};

const memoryStorage = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), _m: m };
};

test('arrival script does not throw and reveals the page when sessionStorage throws', () => {
  const { ctx, classes } = makeContext('throws');
  // Sanity: the stub really throws inside the context.
  assert.throws(() => vm.runInContext('sessionStorage.getItem("x")', ctx), /insecure/);
  assert.doesNotThrow(() => vm.runInContext(arrivalSource(), ctx));
  assert.ok(classes.has('ready'), 'body gets ready');
  assert.ok(classes.has('shown'), 'body gets shown');
});

test('arrival script with working sessionStorage reveals the page and marks it seen', () => {
  const storage = memoryStorage();
  const { ctx, classes } = makeContext(storage);
  assert.doesNotThrow(() => vm.runInContext(arrivalSource(), ctx));
  assert.ok(classes.has('ready'), 'body gets ready');
  assert.ok(classes.has('shown'), 'body gets shown');
  assert.equal(storage.getItem('akryth-seen'), '1');
});

test('css-only fallback lifts the loader and reveals content if the script never runs', () => {
  assert.match(html, /\.js body:not\(\.ready\) \.loader\{animation:[^}]*\d(\.\d+)?s forwards\}/);
  assert.match(html, /\.js body:not\(\.shown\) \.chrome,\.js body:not\(\.shown\) \.rise\{animation:/);
  assert.match(html, /@keyframes unveil-out\{to\{opacity:0;visibility:hidden\}\}/);
});

test('copy no longer overclaims and states what is true', () => {
  for (const gone of [
    'reads the whole conversation',
    'the whole conversation, in order, in context',
    'that brief can never leave',
    'real screening, nothing sent',
    'against the history around it',
    'against the whole conversation',
    'the contract + code',
    'is never shown',
  ]) {
    assert.ok(!html.includes(gone), `removed: ${gone}`);
  }
  assert.ok(!html.includes('>demo code</a>'), 'obsolete demo code link is gone');
  assert.ok(html.includes('screens each user turn'), 'hero says single-turn screening');
  assert.ok(html.includes('single-turn screening, not a diagnosis'), 'chapter 01 is honest about single-turn');
  assert.ok(html.includes('still delivered as normal and queued for a human look'), 'flagged turns are not blocked');
  assert.doesNotMatch(html, /posted to a hosted model api for screening/i, 'public walkthrough does not call a model');
  assert.ok(html.includes('nothing is sent for screening'), 'prewritten scenes do not send messages');
  assert.ok(html.includes('no send, notify or outreach path'), 'states the missing outreach path');
  assert.ok(html.includes('review queue'), 'briefs stay in the review queue');
  assert.ok(html.includes('is held before delivery'), 'held draft wording');
  assert.match(html, /not deployed and has no users and no tenants/, 'prototype status is plain');
  assert.match(html, /public walkthrough is separate from the prototype/, 'site demo is distinguished from the prototype');
});

test('hero has a visible demo call to action outside the lead paragraph', () => {
  const scene = html.match(/<section class="scene"[\s\S]*?<\/section>/);
  assert.ok(scene, 'scene section found');
  const s = scene[0];
  const lead = s.match(/<p class="lead[^"]*">[\s\S]*?<\/p>/);
  assert.ok(lead, 'lead paragraph found');
  assert.ok(!lead[0].includes('<a'), 'lead holds no inline link');
  assert.match(s, /<p class="hero-cta[^"]*"><a class="demo-cta" href="\/demo\/"/);
  assert.ok(s.indexOf('class="hero-cta') > s.indexOf('class="lead'), 'cta sits below the lead');

  const rule = html.match(/\.scene \.demo-cta\{([^}]*)\}/);
  assert.ok(rule, '.scene .demo-cta rule exists');
  const r = rule[1];
  assert.match(r, /min-height:44px/);
  assert.match(r, /display:inline-flex/);
  assert.match(r, /align-items:center/);
  assert.match(r, /color:var\(--sky-cta\)/, 'own warm color, not inherited body text');
  assert.match(r, /border:1px solid var\(--sky-ember\)/, 'visible border');
  assert.match(html, /\.hero-cta\{[^}]*margin-top/);
  // The sky tokens stay fixed in the light scheme, since the hero sky is night in both themes.
  const light = html.match(/@media \(prefers-color-scheme:light\)\{\s*:root\{([^}]*)\}/);
  assert.ok(light, 'light root block found');
  assert.ok(!/--sky-cta|--sky-ember/.test(light[1]), 'cta colors are not flipped dark in light mode');
});

test('both demo calls to action use the same arrow, and the crisis line names the US and Canada', () => {
  assert.equal(html.includes('-&gt;</a>'), false, 'no ASCII arrow left on a call to action');
  const ctas = [...html.matchAll(/<a class="demo-cta" href="\/demo\/">([^<]*)<\/a>/g)].map((m) => m[1]);
  assert.deepEqual(ctas, ['try the synthetic demo &rarr;', 'try the synthetic demo &rarr;']);
  assert.match(html, /if you need help now in the us or canada,<br>call or text <a class="u" href="tel:988">988<\/a>/);
});

test('index.html is pure ASCII outside the pre-existing <title>', () => {
  const bad = html.split('\n')
    .map((line, i) => ({ n: i + 1, line }))
    .filter(({ line }) => !line.startsWith('<title>') && /[^\x00-\x7F]/.test(line));
  assert.deepEqual(bad.map(({ n, line }) => `${n}: ${line.slice(0, 80)}`), []);
});

test('hero states the demo scope before the primary call to action, without claiming multi-turn detection', () => {
  const s = html.match(/<section class="scene"[\s\S]*?<\/section>/)[0];
  const scope = s.match(/<p class="demo-scope[^"]*">([^<]*)<\/p>/);
  assert.ok(scope, 'demo scope paragraph is in the hero');
  assert.ok(s.indexOf('class="demo-scope') < s.indexOf('class="hero-cta'), 'scope paragraph sits before the cta');
  assert.match(scope[1], /the outcomes are prewritten[.] it does not run a model or demonstrate detection across messages[.]/);
  assert.match(html, /<meta name="description" content="[^"]*fictional walkthrough with prewritten outcomes/);
  assert.doesNotMatch(html, /live demo on this site/i);
  assert.equal(/try the live demo/.test(html), false, 'old live-demo label is gone');
  assert.match(html, /<a href="mailto:founders@akryth\.com">founders@akryth\.com<\/a>/, 'contact link kept');
});

test('desktop hero keeps the scope paragraph and the cta on one row, and tightens only short desktop viewports', () => {
  const s = html.match(/<section class="scene"[\s\S]*?<\/section>/)[0];
  const row = s.match(/<div class="hero-demo">([\s\S]*?)<\/div>/);
  assert.ok(row, 'hero-demo row wraps the scope paragraph and the cta');
  assert.ok(row[1].indexOf('class="demo-scope') < row[1].indexOf('class="hero-cta'), 'scope comes before the cta inside the row');
  assert.match(html, /@media \(min-width:841px\)\{\.hero-demo\{display:flex;align-items:flex-end/);
  assert.match(html, /@media \(min-width:841px\) and \(max-height:940px\)\{\.scene\{padding-top:[^}]*\}h1\{font-size:[^}]*\}\}/);
});
