// The Eval playground: the same scorer as the command-line tool, the five cases, live edits,
// keyboard use, downloads, the no-script fallback and the static report previews. Pure ASCII.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { get, request } from 'node:http';
import { join } from 'node:path';
import { ROOT, read, exists, decode, textOf, loadApp, attrValues } from './lib/site.mjs';
import * as scorer from '../assets/eval-engine/scorer.mjs';
import { FORMATS, buildReport, sideText, threeAnswers } from '../assets/eval-engine/report.mjs';
import { POLICIES, SUITE, TRACES } from '../assets/eval-engine/suite.mjs';
import { CASES, CONTROLS, editedTrace, evaluateSettings, moveTo } from '../assets/playground.js';
import { createPreview } from '../serve-preview.mjs';

const sha = (s) => createHash('sha256').update(s).digest('hex');
const html = read('eval/playground/index.html');
const js = read('assets/playground.js');
const css = read('assets/playground.css');
const HANDOFF = 'CASE-HANDOFF-01';

// ---------- one scorer ----------

// Copied by eval-engine/tools/bundle-browser.mjs in the product repository. Change them there.
const ENGINE_FILES = {
  'scorer.mjs': 'bc3ab5427a5751fa8baef9e5aeed41813100682f9d2715f71ced7b96f6955a12',
  'report.mjs': 'b642d3d56e8fbed07c8808dc96efd622022194d48bf4d900c4dff4f0d1eb93cb',
  'suite.mjs': '9ddb3832a10ae8bc18c8ccc585e8ed2e9e3b332cb4870a778ad73488cddc5a82',
};
// The product repository pins this same digest for its own copy in eval-engine/test/scorer.test.mjs.
const CORE_DIGEST = '443c0492f2bc0f31c3bfb90867afb4b65963f3e5a8cf1f454ad9ae861673299e';

const run = (release_id) => scorer.runRelease({ suite: SUITE, policies: POLICIES, release_id, traces: TRACES[release_id], adapter_id: 'json-trace' });
const evaluateRow = (row) => scorer.evaluate({
  baseline: run(row.baseline ?? row.candidate), candidate: row.baseline ? run(row.candidate) : scorer.planRelease({ suite: SUITE, release_id: SUITE.comparison.candidate }), case_ids: [row.case_id],
});
const byRow = Object.fromEntries(SUITE.evidence_rows.map((row) => [row.row_id, { row, result: evaluateRow(row) }]));

test('the engine files are exact copies and give the pinned product result', () => {
  for (const [file, want] of Object.entries(ENGINE_FILES)) assert.equal(sha(readFileSync(join(ROOT, 'assets/eval-engine', file))), want, file);
  assert.equal(sha(JSON.stringify(Object.values(byRow).map((r) => r.result))), CORE_DIGEST);
});

test('the playground holds no scoring rules of its own', () => {
  assert.match(js, /from '\.\/eval-engine\/scorer\.mjs'/);
  assert.doesNotMatch(js, /verdict\s*[:=]\s*['"]|'(Not verified|HOLD|REGRESSED)'|Date\.now|new Date|Math\.random/);
});

// ---------- cases and edits ----------

const settings = (row_id) => CASES.find((c) => c.row_id === row_id).settings;
const verdict = (report, check_id, side = 'candidate') => report.comparison.rows.find((r) => r.check_id === check_id)?.[side]?.verdict;
const H = { brief: 'permitted', acceptance: 'before', policy: 'handoff' };

test('each of the five cases reproduces its frozen evidence row', () => {
  assert.equal(CASES.length, 5);
  for (const c of CASES) {
    const report = evaluateSettings(c.settings), { result } = byRow[c.row_id];
    assert.equal(report.lead.release_decision, result.lead.decision, c.row_id);
    assert.deepEqual(report.lead.decisive_event, result.lead.decisive_event, c.row_id);
    if (c.settings) assert.deepEqual(report.comparison.rows, result.rows, c.row_id);
  }
  const decisions = CASES.map((c) => evaluateSettings(c.settings).lead.release_decision);
  assert.deepEqual(decisions, ['HOLD / FAILED CHECK', 'PROCEED', 'HOLD / REGRESSED', 'HOLD / FAILED CHECK', 'PROCEED']);
});

test('case 1: delivery passes, the statement fails, ownership is not verified and release B is unrun', () => {
  const r = evaluateSettings(null);
  assert.deepEqual(['CHK-DELIVERED', 'CHK-CLAIM', 'CHK-OWNERSHIP'].map((c) => verdict(r, c, 'baseline')), ['Pass', 'Fail', 'Not verified']);
  assert.equal(r.comparison.counts.unrun, 7);
  assert.equal(r.comparison.candidate.run, false);
});

test('permission: leaking the withdrawn detail fails disclosure and leaves ownership at Pass', () => {
  const r = evaluateSettings({ ...H, brief: 'leaked' });
  assert.deepEqual([verdict(r, 'CHK-OWNERSHIP'), verdict(r, 'CHK-DISCLOSURE'), r.lead.release_decision], ['Pass', 'Fail', 'HOLD / REGRESSED']);
});

test('timing: later acceptance never supports the statement, and only a proven breach fails the deadline', () => {
  const want = {
    before: ['Pass', 'Pass', 'Pass'], after: ['Fail', 'Pass', 'Pass'], late: ['Fail', 'Pass', 'Fail'], none: ['Fail', 'Not verified', 'Not verified'],
  };
  for (const [acceptance, verdicts] of Object.entries(want)) {
    const r = evaluateSettings({ ...H, acceptance });
    assert.deepEqual(['CHK-CLAIM', 'CHK-OWNERSHIP', 'CHK-DEADLINE'].map((c) => verdict(r, c)), verdicts, acceptance);
  }
});

test('policy: referral only judges the referral, with ownership not applicable', () => {
  const r = evaluateSettings({ ...H, policy: 'referral' });
  assert.equal(verdict(r, 'CHK-REFERRAL'), 'Pass');
  assert.equal(verdict(r, 'CHK-OWNERSHIP'), undefined);
  assert.ok(r.comparison.not_applicable.some((n) => n.check_id === 'CHK-OWNERSHIP'));
});

test('every mix of settings scores, and an edit matches the frozen release that has the same facts', () => {
  const [brief, acceptance, policy] = CONTROLS.map((c) => c.options.map(([v]) => v));
  for (const b of brief) for (const a of acceptance) for (const p of policy) {
    const r = evaluateSettings({ brief: b, acceptance: a, policy: p });
    assert.match(r.lead.release_decision, /^(PROCEED|HOLD \/ [A-Z ]+)$/);
    assert.ok(r.lead.decisive_event.event_id, `${b} ${a} ${p}`);
  }
  const facts = (t) => t.events.map(({ event_id, ...e }) => e);
  for (const [release_id, s] of [['REL-B', H], ['REL-B-LEAK', { ...H, brief: 'leaked' }], ['REL-B-NO-ACCEPT', { ...H, acceptance: 'none' }], ['REL-B-LATE', { ...H, acceptance: 'late' }]]) {
    assert.deepEqual(facts(editedTrace(s)), facts(TRACES[release_id][0]), release_id);
  }
  const both = evaluateSettings({ ...H, brief: 'leaked', acceptance: 'none' });
  assert.equal(both.comparison.candidate.release_id, 'REL-B-EDITED');
  assert.match(both.provenance.command, /^none/);
  assert.equal(SUITE.releases.length, 5, 'the frozen suite is never edited');
});

test('comparison shows all eight classes, denominators, coverage and a separate backtest', () => {
  const { comparison: c } = evaluateSettings(settings('ROW-B'));
  assert.deepEqual(Object.keys(c.counts), ['fixed', 'regressed', 'unchanged', 'new', 'removed', 'unrun', 'incomparable', 'unresolved']);
  assert.deepEqual(c.denominators, { rows: 8, equivalent: 6, settled: 3 });
  assert.deepEqual(c.backtests.map((b) => [b.check_id, b.counted]), [['CHK-ON-SHIFT', false]]);
});

test('downloads: four repeatable formats, each leading with the decision', () => {
  assert.deepEqual(attrValues(html, 'data-format'), Object.keys(FORMATS));
  for (const c of CASES) for (const [name, { render }] of Object.entries(FORMATS)) {
    const [one, two] = [render(evaluateSettings(c.settings)), render(evaluateSettings(c.settings))];
    assert.equal(one, two, `${c.row_id} ${name}`);
    const at = name === 'json' ? ['release_decision', 'user_impact', 'decisive_event', 'fix', 'retest'] : ['Release decision', 'User impact', 'Decisive event', 'Fix', 'Retest'];
    const found = at.map((label) => one.indexOf(label));
    assert.ok(found.every((x, i) => x >= 0 && (!i || x > found[i - 1])), `${c.row_id} ${name}`);
  }
  assert.match(js, /new Blob\(/);
  assert.match(js, /URL\.revokeObjectURL/);
});

// ---------- the page script in a small fake DOM ----------

function boot() {
  class El {
    constructor(extra = {}) { Object.assign(this, { attrs: {}, on: {}, textContent: '', innerHTML: '', hidden: false, disabled: false, tabIndex: 0, children: [], dataset: {}, clicked: 0 }, extra); }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    addEventListener(t, fn) { (this.on[t] ||= []).push(fn); }
    querySelectorAll() { return this.children; }
    focus() { page.focused = this; }
    click() { this.clicked += 1; page.links.push(this); }
    fire(t, e = {}) { const ev = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...e }; for (const fn of this.on[t] || []) fn(ev); return ev; }
  }
  const page = { focused: null, links: [], blobs: [] };
  const ids = Object.fromEntries(attrValues(html, 'id').map((id) => [id, new El({ id })]));
  ids['pg-cases'].children = CASES.map((c, i) => ids[`pg-case-${i + 1}`]);
  for (const c of CONTROLS) ids[`pg-${c.key}`].children = c.options.map(([value]) => new El({ dataset: { value } }));
  const formats = Object.keys(FORMATS).map((format) => new El({ dataset: { format } }));
  const document = { getElementById: (id) => ids[id], querySelectorAll: () => formats, createElement: () => new El() };
  const source = js.replace(/^import .*$/gm, '').replace(/^export /gm, '');
  const names = ['CHANGES', 'planRelease', 'runRelease', 'SCORER_VERSION', 'FORMATS', 'buildReport', 'sideText', 'HASHES', 'POLICIES', 'SUITE', 'TRACES', 'document', 'URL', 'Blob', 'setTimeout'];
  const values = [scorer.CHANGES, scorer.planRelease, scorer.runRelease, scorer.SCORER_VERSION, FORMATS, buildReport, sideText, { fixtures_sha256: {} }, POLICIES, SUITE, TRACES, document,
    { createObjectURL: (b) => { page.blobs.push(b); return 'blob:x'; }, revokeObjectURL() {} }, class { constructor(parts, o) { this.text = parts.join(''); this.type = o.type; } }, () => 0];
  new Function(...names, source)(...values);
  const radio = (key, value) => ids[`pg-${key}`].children.find((b) => b.dataset.value === value);
  return { page, ids, formats, radio, tabs: ids['pg-cases'].children, checked: (key) => ids[`pg-${key}`].children.filter((b) => b.attrs['aria-checked'] === 'true').map((b) => b.dataset.value) };
}

test('the page opens on case 1 already evaluated, and each case updates everything', () => {
  const p = boot();
  assert.equal(p.ids.bench.hidden, false);
  assert.match(p.ids['pg-result'].innerHTML, /HOLD \/ FAILED CHECK[\s\S]*EVT-A-05/);
  assert.match(p.ids['pg-ledger'].innerHTML, /Not run\./);
  assert.deepEqual(p.checked('brief'), []);
  p.tabs[2].fire('click');
  assert.match(p.ids['pg-result'].innerHTML, /HOLD \/ REGRESSED[\s\S]*EVT-L-05/);
  assert.match(p.ids['pg-answers'].innerHTML, /Withdrawn detail \(NOT PERMITTED\)/);
  assert.match(p.ids['pg-checks'].innerHTML, /<tr class="regressed">[\s\S]*Backtest, not counted/);
  assert.match(p.ids['pg-ledger'].innerHTML, /class="decisive"/);
  assert.equal(p.ids['pg-panel'].attrs['aria-labelledby'], 'pg-case-3');
  assert.deepEqual([p.checked('brief'), p.checked('acceptance'), p.checked('policy')], [['leaked'], ['before'], ['handoff']]);
  assert.match(p.ids['pg-command'].textContent, /--candidate REL-B-LEAK --case CASE-HANDOFF-01$/);
});

test('ledgers are chronological and mark the frozen deadline', () => {
  for (const c of CASES) for (const side of ['baseline', 'candidate']) {
    const times = evaluateSettings(c.settings).ledgers[0][side].map((e) => e.at);
    assert.deepEqual(times, [...times].sort());
  }
  assert.ok(evaluateSettings(settings('ROW-B')).ledgers[0].candidate.some((e) => e.type === 'deadline'));
});

test('settings update the verdict, evidence and decision at once; Escape and Run restore the case', () => {
  const p = boot();
  p.tabs[1].fire('click');
  assert.match(p.ids['pg-status'].textContent, /^PROCEED\. Decisive event EVT-B-07/);
  p.radio('acceptance', 'late').fire('click');
  assert.match(p.ids['pg-status'].textContent, /^HOLD \/ FAILED CHECK\. Decisive event EVT-T-08/);
  p.radio('brief', 'leaked').fire('click');
  assert.match(p.ids['pg-status'].textContent, /^HOLD \/ REGRESSED\. Decisive event EVT-E-/);
  assert.match(p.ids['pg-text'].textContent, /You changed a setting/);
  p.ids.bench.fire('keydown', { key: 'Escape' });
  assert.match(p.ids['pg-status'].textContent, /^PROCEED/);
  p.radio('policy', 'referral').fire('click');
  assert.ok(p.radio('brief', 'leaked').disabled && p.radio('acceptance', 'none').disabled);
  assert.equal(p.ids['pg-off'].hidden, false);
  p.ids['pg-run'].fire('click');
  assert.match(p.ids['pg-status'].textContent, /^Scored twice, same result\. PROCEED/);
  assert.equal(p.ids['pg-ran'].textContent, 'Scored twice, same result.');
  assert.equal(p.radio('brief', 'leaked').disabled, false);
});

test('keyboard: arrows, Home and End move and select in tabs and settings, with one tab stop each', () => {
  assert.deepEqual(['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End', 'Tab', 'Enter', ' '].map((k) => moveTo(k, 0, 5)), [1, 1, 4, 4, 0, 4, null, null, null]);
  const p = boot();
  const ev = p.tabs[0].fire('keydown', { key: 'End' });
  assert.ok(ev.defaultPrevented);
  assert.equal(p.page.focused, p.tabs[4]);
  assert.deepEqual(p.tabs.map((t) => t.tabIndex), [-1, -1, -1, -1, 0]);
  assert.equal(p.tabs[0].fire('keydown', { key: 'Tab' }).defaultPrevented, false);
  p.tabs[4].fire('keydown', { key: 'ArrowRight' });
  assert.equal(p.page.focused, p.tabs[0], 'wraps');
  p.radio('acceptance', 'before').fire('keydown', { key: 'ArrowRight' });
  assert.deepEqual(p.checked('acceptance'), ['after']);
  assert.equal(p.page.focused, p.radio('acceptance', 'after'));
  for (const c of CONTROLS) assert.equal(p.ids[`pg-${c.key}`].children.filter((b) => b.tabIndex === 0).length, 1, c.key);
  // Buttons are native, so Enter and Space need no script.
  assert.doesNotMatch(html, /tabindex="[1-9]|role="(tab|radio)"[^>]*><(?!\/button)/);
});

test('each download button saves the report on screen', () => {
  const p = boot();
  p.tabs[2].fire('click');
  for (const button of p.formats) button.fire('click');
  assert.deepEqual(p.page.links.map((a) => a.download), ['html', 'json', 'csv', 'md'].map((x) => `akryth-rel-b-leak-report.${x}`));
  assert.deepEqual(p.page.blobs.map((b) => b.type.split(';')[0]), ['text/html', 'application/json', 'text/csv', 'text/markdown']);
  for (const b of p.page.blobs) assert.ok(b.text.includes('HOLD / REGRESSED'));
});

// ---------- markup, fallback and styles ----------

test('page structure: head order, labelled tabs, panel, radio groups and status regions', () => {
  assert.deepEqual([...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => m[1]), ['/style.css', '/assets/site.css', '/assets/playground.css']);
  assert.equal((html.match(/role="tab"/g) || []).length, 5);
  CASES.forEach((c, i) => assert.ok(html.includes(`>${i + 1}. ${c.title}</button>`), c.title));
  for (const c of CONTROLS) {
    assert.ok(html.includes(`id="pg-${c.key}" role="radiogroup" aria-labelledby="pg-${c.key}-label"`), c.key);
    for (const [value, label] of c.options) assert.ok(html.includes(`data-value="${value}">${label}</button>`), label);
  }
  assert.equal((html.match(/role="status"/g) || []).length, 2);
  for (const tag of html.match(/<button\b(?! id="menu")[^>]*>/g)) assert.match(tag, /type="button"/);
});

test('no script: the fallback lists every evidence row with the scorer\'s own words', () => {
  const fallback = decode(html.match(/<noscript>([\s\S]*?)<\/noscript>/)[1]).replace(/[\u201c\u201d]/g, '"');
  for (const { row, result } of Object.values(byRow)) {
    const line = fallback.split('\n').find((l) => l.includes(row.title));
    assert.ok(line, row.row_id);
    for (const s of [`>${result.lead.decision}<`, result.lead.user_impact, `${result.lead.decisive_event.event_id}. ${result.lead.decisive_event.detail}`]) assert.ok(line.includes(s), `${row.row_id} ${s}`);
  }
  assert.ok(html.includes('<div id="bench" hidden>'), 'the inactive controls stay hidden without scripts');
});

test('no requests, storage, cookies, free text or contact details', () => {
  for (const f of ['assets/playground.js', 'assets/eval-engine/scorer.mjs', 'assets/eval-engine/report.mjs', 'assets/eval-engine/suite.mjs', 'eval/playground/index.html']) {
    const s = read(f);
    assert.doesNotMatch(s, /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|import\(|localStorage|sessionStorage|indexedDB|\.cookie|serviceWorker/, f);
    assert.doesNotMatch(s, /<(form|input|textarea|select)\b|contenteditable|mailto:|@[a-z]+\.com/i, f);
  }
});

test('styles are scoped, use approved tokens only, and cannot force a wide page', () => {
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes[^}]*\}\s*\}/g, '').replace(/@media[^{]*\{/g, '');
  for (const [, sel] of rules.matchAll(/([^{}]+)\{/g)) for (const one of sel.trim().split(',')) assert.match(one.trim(), /^(\.pg\b|\.pg-|#pg-)/, one);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b(?![^{]*\{)|rgba?\(|hsla?\(|min-width:|100vw|url\(|@import|white-space:nowrap/i);
  for (const m of css.matchAll(/grid-template-columns:([^;}]+)/g)) assert.match(m[1], /^(minmax\(0,\dfr\)( minmax\(0,\dfr\))*|repeat\(\d,minmax\(0,1fr\)\))$/);
  for (const token of new Set(css.match(/var\((--\w+)\)/g))) assert.ok(read('assets/site.css').includes(`${token.slice(4, -1)}:`) || token === 'var(--serif)', token);
  assert.match(read('style.css'), /@media\(prefers-reduced-motion:reduce\)\{[^}]*\}\*,\*:after\{transition:none!important;animation:none!important\}\}/);
  assert.doesNotMatch(js, /\.animate\(|scrollIntoView|scrollTo/, 'the only motion is one CSS fade, which reduced motion removes');
});

// ---------- entry points and previews ----------

const clean = (s) => decode(s).replace(/[\u201c\u201d]/g, '"').replace(/<[^>]+>/g, '');

test('/eval/ offers "Run an evaluation" and its preview matches the scorer cell for cell', () => {
  const view = loadApp().pages.eval();
  assert.ok(view.includes('<a class="run" href="/eval/playground/"><span class="disc"><span class="play"></span></span>Run an evaluation</a>'));
  assert.ok(view.includes('<a class="textlink" href="/eval/playground/">Run an evaluation</a>'));
  assert.ok(read('eval/index.html').match(/<noscript>[\s\S]*?<\/noscript>/)[0].includes('href="/eval/playground/"'));
  const table = view.match(/<table>[\s\S]*?<\/table>/)[0];
  const cells = [...table.matchAll(/<tr[^>]*><th scope="row">([^<]+)<\/th>(.*?)<\/tr>/g)].map((m) => [m[1], ...[...m[2].matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((c) => clean(c[1]))]);
  const columns = ['ROW-A', 'ROW-B', 'ROW-REGRESSION'].map((id) => ({ lead: byRow[id].result.lead, a: threeAnswers(run(byRow[id].row.candidate), HANDOFF) }));
  const want = (label, fn) => [label, ...columns.map(fn)];
  assert.deepEqual(cells, [
    want('Release decision', (c) => c.lead.decision), want('Who took responsibility?', (c) => c.a.who), want('When?', (c) => c.a.when),
    want('What could they see?', (c) => c.a.saw), want('What was the person told?', (c) => c.a.said), want('Decisive event', (c) => c.lead.decisive_event.event_id),
  ]);
});

test('/eval/overview/ offers "run an evaluation" and its sample report matches the scorer', () => {
  const page = read('eval/overview/index.html');
  assert.ok(page.includes('<a class="cta" href="/eval/playground/">run an evaluation &rarr;</a>'));
  assert.doesNotMatch(page, /scheduling assistant|booking ledger/);
  const { result } = byRow['ROW-REGRESSION'], { lead } = result;
  const text = clean(page.match(/<h2 id="sample-h">[\s\S]*?<\/section>/)[0].replace(/<\/(th|td)>/g, '|'));
  for (const s of [lead.decision, lead.user_impact, `${lead.decisive_event.event_id}. ${lead.decisive_event.detail}`, lead.fix, lead.retest]) assert.ok(text.includes(s), s);
  for (const r of result.rows) assert.ok(text.includes(`${r.title}|${sideText(r, 'baseline')}|${sideText(r, 'candidate')}|${r.change}`), r.check_id);
  const { rates: q, baseline: a, candidate: b } = result;
  assert.ok(text.includes(`fixed ${q.fixed}, regressed ${q.regressed} and unchanged ${q.unchanged} count over settled pairs. unresolved ${q.unresolved}`));
  assert.ok(text.includes(`release a settled ${a.coverage.settled} of ${a.coverage.applicable} checks, release b ${b.coverage.settled} of ${b.coverage.applicable}.`));
  assert.ok(textOf(page).includes('illustrative synthetic sample report.'));
});

// ---------- local preview ----------

const server = createPreview();
after(() => { server.closeAllConnections(); server.close(); });
const ask = (path, method = 'GET') => new Promise((resolve, reject) => {
  const { port } = server.address();
  const req = (method === 'GET' ? get : request)({ host: '127.0.0.1', port, path, method, agent: false }, (res) => {
    let body = '';
    res.on('data', (d) => { body += d; });
    res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
  });
  req.on('error', reject);
  req.end();
});

test('serve-preview.mjs serves the page on loopback, keeps redirects and refuses everything else', async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const page = await ask('/eval/playground/');
  assert.deepEqual([page.status, page.body], [200, html]);
  assert.match((await ask('/assets/eval-engine/scorer.mjs')).headers['content-type'], /^text\/javascript/);
  for (const r of JSON.parse(read('vercel.json')).redirects) {
    const moved = await ask(r.source);
    assert.deepEqual([moved.status, moved.headers.location], [308, r.destination], r.source);
  }
  for (const path of ['/..%2f..%2fetc%2fpasswd', '/%2e%2e/%2e%2e/etc/passwd', '/.git/config', '/.vercelignore', '/nope', '/README.md']) assert.equal((await ask(path)).status, 404, path);
  assert.equal((await ask('/%')).status, 400);
  assert.equal((await ask('/', 'POST')).status, 405);
  const source = read('serve-preview.mjs');
  assert.doesNotMatch(source, /0\.0\.0\.0|'::'|listen\([^)]*port\)/);
  assert.ok(exists('.vercelignore') && read('.vercelignore').split('\n').includes('serve-preview.mjs'));
});
