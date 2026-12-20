// Home page: immediate first paint, honest copy, user-paced walkthrough of six approved stills,
// and every headline number linked to its study. Pure ASCII (non-ASCII via escapes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read, exists, pngSize, textOf } from './lib/site.mjs';

const html = read('index.html');
const css = read('assets/site.css');
const js = read('assets/site.js');
const text = textOf(html).replace(/\s+/g, ' ');

test('hero: the question, with actually in ember italic, and both calls to action', () => {
  assert.ok(html.includes('<h1 id="hero-h">what did the ai <em>actually</em> do?</h1>'));
  assert.match(css, /h1 em,h2 em\{font-style:italic;color:var\(--ember\)\}/);
  assert.match(css, /--ember:#c96f4a/);
  const hero = html.match(/<section class="hero"[\s\S]*?<\/section>/)[0];
  assert.match(hero, /independent verification infrastructure for ai systems that handle sensitive information, involve human reviewers or act on behalf of users/);
  assert.match(hero, /consent, sensitive disclosures and human handoffs/);
  assert.ok(hero.includes('<a class="cta" href="/request-access/">share feedback or enquire &rarr;</a>'));
  assert.ok(hero.includes('<a class="cta-quiet" href="/research/">explore the research &rarr;</a>'));
  assert.doesNotMatch(hero, /reveal/, 'hero is never hidden behind a reveal');
});

test('first paint needs no script: no intro curtain, no sticky scroll void, no scroll hijacking', () => {
  assert.doesNotMatch(html, /class="loader"|class="bars"|intro-mark|<canvas/);
  assert.doesNotMatch(css, /position:\s*sticky|\.loader|calc\(\d+ \* 100svh\)/);
  assert.doesNotMatch(js, /scrollTo|addEventListener\('scroll'|preventDefault\(\);\s*scroll/);
  assert.match(css, /\.reveal\.pending\{opacity:0/);
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)\{\.reveal,\.reveal\.pending\{transition:none;opacity:1;transform:none\}/);
  assert.match(css, /font-display:swap/);
  assert.doesNotMatch(css, /font-display:block/);
});

test('palette and type tokens are the Akryth originals', () => {
  for (const t of ['--bg:#0a0d17', '--bg-elev:rgba(20,24,38,.55)', '--ink:#dfe4f0', '--soft:#a9b0ca', '--warm:#eec9ac', '--ember:#c96f4a', '--sky-cta:#f2b08e', '--hair:rgba(223,228,240,.15)', '--hair-hi:rgba(223,228,240,.36)', '--serif:"EB Garamond","Times New Roman",Georgia,serif', '--gutter:clamp(20px,4.4vw,72px)']) {
    assert.ok(css.includes(t), t);
  }
  assert.match(css, /\.wordmark\{font:400 26px\/1 var\(--serif\)/);
  assert.match(css, /\.wordmark\{font-size:23px/);
});

test('mobile grids cannot be widened by charts or code: single columns use minmax(0,1fr)', () => {
  assert.doesNotMatch(css, /grid-template-columns:1fr[;}]/);
  assert.match(css, /figure\.fig\{[^}]*overflow-x:auto/);
  assert.match(css, /\.table-wrap\{[^}]*overflow-x:auto[^}]*scrollbar-color:var\(--hair-hi\) transparent/);
});

test('small screens: charts scale to the column, tables tighten, the wordmark is a full tap target', () => {
  assert.match(css, /\.chart\{display:block;width:100%;[^}]*height:auto/);
  assert.doesNotMatch(css, /\.chart\{[^}]*min-width/, 'no fixed chart width that would clip at 390px');
  assert.match(css, /@media \(max-width:599px\)\{\.chart text\{font-size:17px\}/);
  assert.match(css, /@media \(max-width:599px\)\{\.data\{font-size:15px\}\.data th,\.data td\{padding:8px 10px 8px 0\}\}/);
  assert.match(css, /\.wordmark\{font-size:23px;[^}]*display:inline-flex;align-items:center;min-height:44px\}/);
  assert.match(css, /\.hero\{padding:clamp\(64px,13vh,160px\) var\(--gutter\) clamp\(56px,12vh,148px\)\}/);
});

test('sections run in the agreed order, in normal document flow', () => {
  const order = ['h01-h', 'walk-h', 'sao-h', 'arch-h', 'ev-h', 'themes-h', 'close-h'].map((id) => html.indexOf(`id="${id}"`));
  assert.ok(order.every((i) => i > 0), 'all sections present');
  assert.deepEqual([...order].sort((a, b) => a - b), order);
});

const STILLS = [
  ['02s', 'neither reviewer sees an approved brief (403)'],
  ['11s', 'both see A/B/C after approval'],
  ['20s', 'both see A/C after selective withdrawal and revalidation'],
  ['27s', 'reopening confirms A/C'],
  ['34s', 'full withdrawal clears the connected views'],
  ['40s', 'retry denied (410)'],
];

test('walkthrough shows the six approved stills in order with their exact captions', () => {
  const imgs = [...html.matchAll(/<img src="\/assets\/demo-sd7\/sd7-01-(\d\ds)\.png"[^>]*><\/a>\s*<figcaption><span class="t">[^<]*<\/span>([^<]+)<\/figcaption>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(imgs, STILLS);
  for (const [t] of STILLS) {
    const size = pngSize(`assets/demo-sd7/sd7-01-${t}.png`);
    assert.deepEqual(size, { width: 1263, height: 541 }, t);
  }
  assert.equal(exists('assets/demo-sd7'), true);
  for (const [t] of STILLS) assert.ok(html.includes(`<a href="/assets/demo-sd7/sd7-01-${t}.png"><img src="/assets/demo-sd7/sd7-01-${t}.png"`), `${t} full-size link`);
});

test('walkthrough carries the mandatory scope note and synthetic label', () => {
  assert.match(text, /scope: one synthetic scenario across two connected local reviewer views, shown as cropped stills rather than raw files/);
  assert.match(text, /copies already saved, downloaded or screenshotted elsewhere are not recalled/);
  assert.match(text, /no claim about latency, uninterrupted visibility, production use, or an end-to-end run across multiple components/);
  assert.match(text, /recorded stills from one synthetic scenario\. no live user data; the product itself remains private\./);
});

test('integration status is stated honestly, with no end-to-end claim', () => {
  assert.ok(text.includes('Akryth has demonstrated recogniser advisories alongside its SDK, tested a controlled recognition-to-routing path, and separately evaluated synthetic product workflows.'));
  assert.match(text, /we have not run a single verified end-to-end pass across all three, and we do not claim one/);
  assert.doesNotMatch(text, /verified end-to-end (run|pass) (shows|showed|proves|confirmed)/i);
  assert.ok(html.indexOf('href="/eval/"><span class="t">akryth eval') < html.indexOf('href="/sdk/"><span class="t">akryth sdk'), 'eval first');
  assert.ok(text.includes('a research prototype exploring independent behavioral verification of ai implementations, without requiring our sdk or recogniser.'));
  assert.ok(text.includes('failing closed when it cannot be sure. private research prototype.'));
  assert.doesNotMatch(text, /we test what your system actually does|private early access/);
});

test('every headline number links to its study with its denominator', () => {
  const ev = html.match(/<section class="sect reveal" aria-labelledby="ev-h">[\s\S]*?<\/section>/)[0];
  const items = [...ev.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => m[1]);
  const want = [
    ['2/2 &rarr; <em>0/2</em>', '78/78', '/research/h01-revocation-exposure/'],
    ['<em>93%</em> fewer', '2/50 against 27/50', '/research/controlled-minimization/'],
    ['<em>1.6&times;</em> findings', '8 with independent evaluation', '/research/equal-budget-discovery/'],
    ['367 &rarr; <em>53</em>', '2,660 reusable runtime lines', '/research/build-vs-integrate/'],
    ['145/160', '0/170 unsupported certifications', '/research/action-verification/'],
    ['no universal winner', '27,458 rows', '/research/aegis-nemotron-tradeoffs/'],
  ];
  assert.equal(items.length, want.length);
  want.forEach(([big, denom, href], i) => {
    assert.ok(items[i].includes(big), big);
    assert.ok(items[i].includes(denom), denom);
    assert.ok(items[i].includes(`href="${href}"`), href);
  });
  assert.match(ev, /98\.9% of required context \(182\/184 spans\)/);
  assert.match(ev, /not broader coverage/);
  assert.match(ev, /under matched allowances/);
  assert.doesNotMatch(html, /equal budgets/);
});

test('H-01 summary labels the external timing as an upper bound and states the fixture and open limits', () => {
  assert.ok(text.includes('an upper bound of 9\u201311 ms measured through the browser\u2019s debugging interface'));
  assert.ok(text.includes('H-01 is a fictional fixture replayed through a new controller, not the original interface'));
  assert.ok(text.includes('with push updates turned off, an open view clears only on its next request'));
  assert.ok(text.includes('the in-flight request race remains unverified'));
});

test('research themes: four factual prototype themes, no offer of a service', () => {
  const sect = html.match(/<section class="sect reveal" aria-labelledby="themes-h">[\s\S]*?<\/section>/)[0];
  assert.ok(sect.includes('<p class="sect-label"><span class="n">06</span>research themes</p>'));
  assert.ok(sect.includes('<h2 id="themes-h">what the prototype explores.</h2>'));
  assert.ok(sect.includes('<p>akryth is an independent research prototype. our current work focuses on four areas:</p>'));
  const themes = [...sect.matchAll(/<li><span class="t">([^<]+)<\/span>/g)].map((m) => m[1]);
  assert.deepEqual(themes, ['behavioral verification on synthetic workflows', 'retestable verification checks across changes', 'disclosure boundaries, withdrawal and revocation receipts', 'exploratory questions']);
  assert.ok(sect.includes('not yet studied in detail: financial assistants, document collaboration and agent permissions.'));
  assert.ok(sect.includes('<p class="dim">nothing on this site is an offer of a service. the prototype remains private while we study these problems.</p>'));
  assert.ok(sect.includes('<a href="/eval/">how the eval prototype works</a>'));
  assert.doesNotMatch(sect, /paid|pric|pilot|design partner|enterprise|recurring|engagement|roadmap|free|fee|customers|limited spots/i);
});

test('closing section invites prototype feedback and research enquiries by email', () => {
  const sect = html.match(/<section class="sect reveal" aria-labelledby="close-h">[\s\S]*?<\/section>/)[0];
  assert.ok(sect.includes('<p class="sect-label"><span class="n">07</span>feedback &amp; enquiries</p>'));
  assert.ok(sect.includes('<h2 id="close-h">studying a similar workflow or testing these ideas?</h2>'));
  assert.ok(sect.includes('<p>tell us about a workflow you would like us to study, or share feedback on the prototype.</p>'));
  assert.ok(sect.includes('<a class="cta" href="/request-access/">share feedback or enquire &rarr;</a>'));
  assert.ok(sect.includes('<a class="cta-quiet" href="mailto:founders@akryth.com">founders@akryth.com</a>'));
  assert.doesNotMatch(sect, /early access|request access &rarr;/);
});

// ---------- walkthrough behavior (site.js in a small fake DOM) ----------
function fakeEl(extra = {}) {
  const attrs = {};
  const handlers = {};
  return {
    hidden: false, disabled: false, tabIndex: 0, textContent: '', focused: 0,
    classList: { set: new Set(), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); } },
    setAttribute(k, v) { attrs[k] = String(v); }, getAttribute(k) { return attrs[k]; },
    addEventListener(t, fn) { handlers[t] = fn; }, fire(t, e = {}) { handlers[t]({ preventDefault() {}, ...e }); },
    focus() { this.focused += 1; }, ...extra,
  };
}

function boot() {
  const tabs = Array.from({ length: 6 }, () => fakeEl());
  const panels = Array.from({ length: 6 }, () => fakeEl());
  const prev = fakeEl(), next = fakeEl(), pos = fakeEl();
  const root = fakeEl({
    querySelectorAll: (sel) => (sel === '[role="tab"]' ? tabs : sel === '[role="tabpanel"]' ? panels : []),
    querySelector: (sel) => ({ '[data-step="prev"]': prev, '[data-step="next"]': next, '[data-step="pos"]': pos })[sel],
  });
  const document = { querySelectorAll: (sel) => (sel === '[data-stepper]' ? [root] : []) };
  const window = { matchMedia: () => ({ matches: true }) };
  vm.runInNewContext(js, { window, document, matchMedia: window.matchMedia, innerHeight: 800, setTimeout: () => 0 });
  return { root, tabs, panels, prev, next, pos };
}

test('walkthrough is user paced: one still at a time, buttons and arrow keys, no autoplay', () => {
  const { root, tabs, panels, prev, next, pos } = boot();
  assert.ok(root.classList.set.has('is-live'));
  const shown = () => panels.map((p) => !p.hidden);
  assert.deepEqual(shown(), [true, false, false, false, false, false]);
  assert.equal(prev.disabled, true);
  assert.equal(pos.textContent, '1 of 6');
  next.fire('click');
  assert.deepEqual(shown(), [false, true, false, false, false, false]);
  assert.equal(tabs[1].getAttribute('aria-selected'), 'true');
  tabs[1].fire('keydown', { key: 'End' });
  assert.deepEqual(shown(), [false, false, false, false, false, true]);
  assert.equal(next.disabled, true);
  assert.equal(tabs[5].focused, 1);
  tabs[5].fire('keydown', { key: 'ArrowRight' });
  assert.equal(pos.textContent, '1 of 6', 'arrow keys wrap');
  assert.doesNotMatch(js, /setInterval|\.play\(/);
  assert.doesNotMatch(html, /\sautoplay\b/);
});

test('without the script every still and caption is still in the page', () => {
  assert.equal((html.match(/role="tabpanel"/g) || []).length, 6);
  assert.doesNotMatch(html, /role="tabpanel"[^>]*\shidden/);
  assert.match(css, /\.step-tabs\{display:none;/);
  assert.match(css, /\.stepper\.is-live \.step-tabs\{display:grid\}/);
});
