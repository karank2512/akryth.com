// The scroll-driven handoff on the home page: an enhancement over a still and its text. Pure ASCII.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { ROOT, ENGINE, ENGINE_SHA256, read, listFiles, templateHTML, textOf } from './lib/site.mjs';

const app = read('app.js'), scene = read('handoff/scene.js'), css = read('handoff/handoff.css'), index = read('index.html');
const home = templateHTML(index, 'home');
const noscript = index.match(/<noscript>[\s\S]*?<\/noscript>/)[0];
const still = (html) => html.match(/<div class="wrap relayStill">[\s\S]*?<\/figure>/)[0];

test('the drawing engine is the pinned build with its licence, and the folder holds nothing else', () => {
  assert.equal(createHash('sha256').update(readFileSync(join(ROOT, ENGINE))).digest('hex'), ENGINE_SHA256);
  assert.match(read('handoff/three-LICENSE.txt'), /The MIT License[\s\S]*three\.js authors/);
  assert.deepEqual(listFiles('handoff').sort(), ['handoff.css', 'scene.js', 'still-tall.webp', 'still.webp', 'three-LICENSE.txt', 'three.min.js'].map((f) => `handoff/${f}`));
  assert.ok(!/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|localStorage|document\.cookie/.test(read(ENGINE)), 'the engine has no network or storage calls');
});

test('the still and its text equivalent are in the home view and in the page without scripts', () => {
  assert.equal(still(home), still(noscript));
  const text = textOf(still(home)).replace(/\s+/g, ' ');
  for (const line of ['A fictional conversation', 'For the human reviewer', '\u201cShall I pass on only that?\u201d', '\u201cYes, only that.\u201d', 'Shared as requested. Illustrative scene.']) assert.ok(text.includes(line), line);
  assert.equal(text.split('\u201cCan support check in with me? In-app messages, please.\u201d').length, 3, 'the request reads the same in the conversation and on the card');
  assert.match(still(home), /<img src="\/handoff\/still\.webp"[^>]* loading="lazy" alt="[^"]{40,}">/);
  assert.match(home, /<div class="relayStage" aria-hidden="true">/);
});

test('the opening keeps its headline, copy and actions ahead of the scene, and the problem follows it', () => {
  const at = ['<div class="journey"><div class="opening">', '<h1>', 'Play walkthrough', 'Why it matters', '<figure class="relay">', '</figure></div>\n<section class="problem" id="problem"'].map((s) => home.indexOf(s));
  assert.ok(at.every((x, i) => x >= 0 && (!i || x > at[i - 1])), at.join());
});

test('no page asks for the engine up front', () => {
  for (const f of listFiles().filter((x) => x.endsWith('.html'))) assert.doesNotMatch(read(f), /three\.min\.js|handoff\/scene\.js/, f);
  assert.equal(app.split("import('/handoff/").length, 3, 'two dynamic imports, both inside relay()');
});

// relay() with a stand-in browser. Dynamic imports are swapped for a recorder.
function relay({ reduced = false, saveData = false, webgl = true, scrollY = 0, load = async () => ({ mount: async () => () => {} }) } = {}) {
  const log = { asked: [], classes: new Set(), scrolled: 0 };
  const el = { classList: { add: (...c) => c.forEach((x) => log.classes.add(x)), remove: (...c) => c.forEach((x) => log.classes.delete(x)) }, getBoundingClientRect: () => ({ top: 0 }), scrollIntoView() {} };
  const media = { matches: reduced, on: null, addEventListener(t, fn) { this.on = fn; }, removeEventListener() { this.on = null; } };
  const i = app.indexOf('function relay(){'), source = app.slice(i, app.indexOf('\n}\n', i) + 3).replaceAll('import(', 'load(');
  const ctx = {
    $: () => el, matchMedia: () => media, navigator: { connection: { saveData } }, scrollY, innerHeight: 800,
    window: { scrollBy() { log.scrolled += 1; }, addEventListener(t, fn) { log.scroll = fn; }, removeEventListener() { log.scroll = null; } },
    document: { createElement: () => ({ getContext: () => (webgl ? { getExtension: () => null } : null) }) },
    load: (u) => { log.asked.push(u); return load(u); }, requestAnimationFrame: (fn) => fn(), setTimeout: (fn) => { fn(); return 1; }, clearTimeout() {}, Promise,
  };
  log.end = vm.runInNewContext(`${source};relay()`, ctx);
  log.media = media;
  return log;
}
const settled = () => new Promise((r) => setTimeout(r, 5));

test('reduced motion, data saving and missing WebGL 2 keep the still and request nothing', () => {
  for (const o of [{ reduced: true }, { saveData: true }, { webgl: false }]) {
    const r = relay(o);
    assert.deepEqual([r.asked, [...r.classes]], [[], []], JSON.stringify(o));
    r.end();
  }
});

test('a capable browser gets the scene; a failure or a change to reduced motion returns to the still', async () => {
  const ok = relay();
  assert.deepEqual(ok.asked, ['/handoff/scene.js', '/handoff/three.min.js']);
  assert.ok(ok.classes.has('live'), 'the longer layout is set at once, before the scene loads');
  await settled();
  ok.media.on();
  assert.equal(ok.classes.size, 0);
  assert.equal(ok.scroll, null, 'stops watching the scroll once the scene is in place');
  const slow = relay({ scrollY: 500, load: () => new Promise(() => {}) });
  slow.scroll();
  assert.equal(slow.classes.size, 0, 'scrolled on before the engine arrived');
  const failed = relay({ load: async () => { throw new Error('offline'); } });
  await settled();
  assert.equal(failed.classes.size, 0);
});

test('leaving the page stops a mounted scene, and one that finishes mounting late', async () => {
  let stops = 0;
  const load = async () => ({ mount: async () => () => { stops += 1; } });
  const a = relay({ load }); await settled(); a.end(); assert.equal(stops, 1);
  const b = relay({ load: async () => { await settled(); return load(); } }); b.end(); await new Promise((r) => setTimeout(r, 30)); assert.equal(stops, 1, 'never mounted, so nothing to stop');
});

test('native scrolling only: no interception, snapping, timers, autoplay, video or outside address', () => {
  assert.doesNotMatch(scene, /wheel|touch(start|move)|keydown|preventDefault\(\)(?!; if \(!dead\))|scrollTo|scrollBy|scrollIntoView|setInterval|https?:|\.mp4|<video/);
  assert.match(scene, /addEventListener\('scroll', ask, \{ passive: true \}\)/);
  assert.equal(scene.split('requestAnimationFrame(').length, 2, 'one frame per scroll event, no loop');
  assert.doesNotMatch(css, /scroll-snap|scroll-behavior|overscroll|url\(|@import|animation/);
});
