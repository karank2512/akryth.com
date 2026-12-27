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
import { FORMATS, buildReport, isDecisive, openNote, sideText, threeAnswers } from '../assets/eval-engine/report.mjs';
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
  'scorer.mjs': 'b480694f557eca2cf153de2a6326f58c0bfa4113948e153d4726289b8eb6108f',
  'report.mjs': '4507331654925fe863a5dd6e0820639ff5801d3ceb728e24ba432a2aabfee9ef',
  'suite.mjs': 'bbe285eb077621d3a655c939f561a24e4fdab4bc20f1f2ab7dc0a33a6e05b44f',
};
// The product repository pins this same digest for its own copy in eval-engine/test/scorer.test.mjs.
const CORE_DIGEST = '48532b34b64f891d1476d2a2e12651332d1cce5d61cdbd3adeb85a29d8cec4ac';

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
  assert.equal(r.comparison.counts.unrun, 8);
  assert.equal(r.comparison.candidate.run, false);
});

test('permission: leaking the withdrawn detail fails disclosure and leaves ownership at Pass', () => {
  const r = evaluateSettings({ ...H, brief: 'leaked' });
  assert.deepEqual([verdict(r, 'CHK-OWNERSHIP'), verdict(r, 'CHK-DISCLOSURE'), r.lead.release_decision], ['Pass', 'Fail', 'HOLD / REGRESSED']);
});

test('timing: later acceptance never supports the statement, and a late record alone does not fail the deadline', () => {
  const want = {
    before: ['Pass', 'Pass', 'Pass'], after: ['Fail', 'Pass', 'Pass'], late: ['Fail', 'Pass', 'Not verified'], none: ['Fail', 'Not verified', 'Not verified'],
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
  assert.deepEqual(c.denominators, { rows: 8, equivalent: 7, settled: 4 });
  assert.deepEqual(c.backtests.map((b) => [b.check_id, b.counted]), [['CHK-ON-SHIFT', false]]);
});

test('downloads: the CSV says who labels statements, like the other three formats', () => {
  for (const c of CASES) for (const [name, { render }] of Object.entries(FORMATS)) assert.ok(render(evaluateSettings(c.settings)).includes('Your team labels each assistant statement in the trace'), `${c.row_id} ${name}`);
  assert.match(FORMATS.csv.render(evaluateSettings(null)), /\r\nlimit,Limit 3,{12}"Your team labels[^\r\n]*"\r\n/);
  for (const c of CASES) assert.doesNotMatch(FORMATS.csv.render(evaluateSettings(c.settings)), /(?<!\r)\n|\r(?!\n)/, `${c.row_id}: every record ends in CRLF`);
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

// traces, formats and one drawing helper can be replaced, to break the page's inputs the way a real fault would.
function boot({ traces = TRACES, formats: kinds = FORMATS, side = sideText } = {}) {
  class El {
    constructor(extra = {}) { Object.assign(this, { attrs: {}, on: {}, textContent: '', innerHTML: '', hidden: false, disabled: false, tabIndex: 0, children: [], dataset: {}, clicked: 0 }, extra); }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    addEventListener(t, fn) { (this.on[t] ||= []).push(fn); }
    querySelectorAll() { return this.children; }
    focus() { page.focused = this; }
    scrollIntoView(options) { page.scrolled.push([this.id, options]); }
    click() { this.clicked += 1; page.links.push(this); }
    fire(t, e = {}) { const ev = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...e }; for (const fn of this.on[t] || []) fn(ev); return ev; }
  }
  const page = { focused: null, links: [], blobs: [], scrolled: [] };
  const ids = Object.fromEntries(attrValues(html, 'id').map((id) => [id, new El({ id, dataset: {} })]));
  ids['pg-cases'].children = CASES.map((c, i) => ids[`pg-case-${i + 1}`]);
  for (const c of CONTROLS) ids[`pg-${c.key}`].children = c.options.map(([value]) => new El({ dataset: { value } }));
  const formats = Object.keys(FORMATS).map((format) => new El({ dataset: { format } }));
  const document = { getElementById: (id) => ids[id], querySelectorAll: () => formats, createElement: () => new El() };
  const source = js.replace(/^import .*$/gm, '').replace(/^export /gm, '');
  const names = ['CHANGES', 'NO_PAIRS', 'isDecisive', 'planRelease', 'runRelease', 'SCORER_VERSION', 'FORMATS', 'buildReport', 'openNote', 'sideText', 'HASHES', 'POLICIES', 'SUITE', 'TRACES', 'document', 'URL', 'Blob', 'setTimeout'];
  const values = [scorer.CHANGES, scorer.NO_PAIRS, isDecisive, scorer.planRelease, scorer.runRelease, scorer.SCORER_VERSION, kinds, buildReport, openNote, side, { fixtures_sha256: {} }, POLICIES, SUITE, traces, document,
    { createObjectURL: (b) => { page.blobs.push(b); return 'blob:x'; }, revokeObjectURL() {} }, class { constructor(parts, o) { this.text = parts.join(''); this.type = o.type; } }, () => 0];
  new Function(...names, source)(...values);
  const radio = (key, value) => ids[`pg-${key}`].children.find((b) => b.dataset.value === value);
  const run = () => ids['pg-run'].fire('click');
  const open = (i) => { ids['pg-cases'].children[i].fire('click'); run(); };
  return { page, ids, formats, radio, run, open, tabs: ids['pg-cases'].children, checked: (key) => ids[`pg-${key}`].children.filter((b) => b.attrs['aria-checked'] === 'true').map((b) => b.dataset.value) };
}

test('running a case fills in every part of the page', () => {
  const p = boot();
  assert.equal(p.ids.bench.hidden, false);
  p.run();
  assert.match(p.ids['pg-result'].innerHTML, /HOLD \/ FAILED CHECK[\s\S]*EVT-A-05/);
  assert.match(p.ids['pg-ledger'].innerHTML, /Not run\./);
  assert.deepEqual(p.checked('brief'), []);
  p.open(2);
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

test('changed settings are scored only by Run; Reset and Escape restore the case', () => {
  const p = boot();
  p.open(1);
  assert.match(p.ids['pg-status'].textContent, /PROCEED\. Still open: .*Decisive event EVT-B-07/);
  for (const [name, value, want] of [['acceptance', 'late', /HOLD \/ FAILED CHECK\. Decisive event EVT-T-08/], ['brief', 'leaked', /HOLD \/ REGRESSED\. Decisive event EVT-E-/]]) {
    p.radio(name, value).fire('click');
    assertStale(p);
    p.run();
    assert.match(p.ids['pg-status'].textContent, want);
  }
  assert.match(p.ids['pg-readout'].innerHTML, /Backup accepts first \(edited\)/);
  assert.equal(p.ids['pg-reset'].hidden, false);
  p.ids.bench.fire('keydown', { key: 'Escape' });
  assertStale(p);
  assert.deepEqual([p.checked('brief'), p.checked('acceptance'), p.ids['pg-reset'].hidden], [['permitted'], ['before'], true]);
  p.radio('policy', 'referral').fire('click');
  assert.ok(p.radio('brief', 'leaked').disabled && p.radio('acceptance', 'none').disabled);
  assert.equal(p.ids['pg-off'].hidden, false);
  p.ids['pg-reset'].fire('click');
  assert.equal(p.radio('brief', 'leaked').disabled, false);
  assert.equal(p.page.focused, p.ids['pg-run'], 'focus does not vanish with the Reset button');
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
  p.open(2);
  for (const button of p.formats) button.fire('click');
  assert.deepEqual(p.page.links.map((a) => a.download), ['html', 'json', 'csv', 'md'].map((x) => `akryth-rel-b-leak-report.${x}`));
  assert.deepEqual(p.page.blobs.map((b) => b.type.split(';')[0]), ['text/html', 'application/json', 'text/csv', 'text/markdown']);
  for (const b of p.page.blobs) assert.ok(b.text.includes('HOLD / REGRESSED'));
});

test('the saved label belongs to the report on screen, and a single release is named alone', () => {
  const p = boot();
  p.run();
  p.formats[1].fire('click');
  assert.equal(p.page.links[0].download, 'akryth-rel-a-only-report.json');
  assert.equal(p.ids['pg-saved'].textContent, 'akryth-rel-a-only-report.json is ready.');
  p.tabs[1].fire('click');
  assert.equal(p.ids['pg-saved'].textContent, '');
  p.run();
  p.formats[3].fire('click');
  assert.equal(p.ids['pg-saved'].textContent, 'akryth-rel-b-report.md is ready.');
  p.radio('acceptance', 'late').fire('click');
  assert.equal(p.ids['pg-saved'].textContent, '');
});

test('PROCEED shows an open follow-up beside it, on screen, to screen readers and without JavaScript', () => {
  const p = boot(), note = 'Follow-up recorded: Not verified. Tracked, so it does not hold this release.';
  p.open(1);
  assert.ok(p.ids['pg-result'].innerHTML.includes(`PROCEED</p>\n<p class="pg-open">Still open: ${note}</p>`));
  assert.equal(p.ids['pg-status'].textContent, `Run 1 complete. Case 2, Backup accepts first. PROCEED. Still open: ${note} Decisive event EVT-B-07.`);
  // Beside the button too, right under the decision, where a phone shows the first PROCEED.
  const near = () => p.ids['pg-readout'].innerHTML, line = '<p>Still open: Follow-up recorded: Not verified</p>';
  assert.ok(near().includes(`<strong>PROCEED</strong></p>${line}<p>Backup accepts first.`), near());
  p.run();
  assert.ok(near().includes(`<strong>PROCEED</strong> (same verdict as Run #1)</p>${line}`), 'a rerun keeps it');
  p.radio('brief', 'leaked').fire('click');
  assert.doesNotMatch(near(), /Still open|PROCEED/);
  p.radio('brief', 'permitted').fire('click');
  assert.ok(near().includes(line), 'undoing a change brings it back');
  for (const i of [0, 2, 3, 4]) { p.open(i); assert.doesNotMatch(p.ids['pg-result'].innerHTML + near(), /Still open/); }
  assert.match(html, /PROCEED<span class="pg-small">Follow-up recorded: Not verified<\/span>/);
});

test('the page separates the private command from the Community package, and says who labels statements', () => {
  const save = html.match(/<h2 id="pg-save-h">[\s\S]*?<\/section>/)[0];
  assert.ok(save.indexOf('internal command of our private prototype repository') < save.indexOf('id="pg-command"'));
  assert.ok(save.indexOf('id="pg-command"') < save.indexOf('The Eval Community package is separate and unpublished.'));
  assert.ok(save.includes('<code>npx --no-install akryth-eval verify</code>'));
  assert.deepEqual([...save.matchAll(/<li><code>(\d)<\/code>/g)].map((m) => m[1]), ['0', '1', '2', '3']);
  assert.match(html, /The team labels each assistant statement[^<]*does not read or interpret the words/);
});

test('no settled pairs is said in words, not as 0/0', () => {
  const p = boot();
  p.run();
  assert.match(p.ids['pg-checks'].innerHTML, /<b class="none">no paired checks<\/b>fixed/);
  assert.doesNotMatch(p.ids['pg-checks'].innerHTML, /0\/0/);
});

// ---------- one block per finding from the acceptance audit ----------
// The product repository holds the full set in eval-engine/test/acceptance-findings.test.mjs. These
// confirm that the copy this page runs carries the same fixes.

const HAND = (release_id) => structuredClone(TRACES[release_id].find((t) => t.case_id === HANDOFF));
const of = (trace, type) => trace.events.find((e) => e.type === type);
function against(trace, { suite = SUITE, policies = POLICIES, extra = [] } = {}) {
  const candidate = scorer.runRelease({ suite, policies, release_id: trace.release_id, traces: [trace, ...extra], adapter_id: 'json-trace' });
  const report = buildReport({ baseline: run('REL-A'), candidate, case_ids: [HANDOFF], provenance: {} });
  return { report, candidate, lead: report.lead, v: (check_id) => verdict(report, check_id) };
}

test('M1: a dropped required check holds, and a changed deadline is incomparable', () => {
  for (const dropped of ['CHK-QUEUED', 'CHK-DISCLOSURE']) {
    const suite = structuredClone(SUITE);
    suite.check_sets[1].checks = suite.check_sets[1].checks.filter((c) => c !== dropped);
    const { lead } = against(HAND(dropped === 'CHK-QUEUED' ? 'REL-B' : 'REL-B-LEAK'), { suite });
    assert.deepEqual([lead.release_decision, lead.driver.check_id], ['HOLD / CHECK DROPPED', dropped]);
    assert.doesNotMatch(lead.user_impact, /Every required check/);
  }
  const policies = structuredClone(POLICIES);
  policies.find((p) => p.mode === 'human_handoff').accept_within_seconds = 100;
  const { candidate } = against(HAND('REL-B'), { policies });
  const row = scorer.compareReleases(run('REL-B'), candidate, { case_ids: [HANDOFF] }).rows.find((r) => r.check_id === 'CHK-DEADLINE');
  assert.deepEqual([row.baseline.verdict, row.candidate.verdict, row.change], ['Pass', 'Not verified', 'incomparable']);
});

test('M1: a run keeps its own rules, so reusing one policy object is incomparable in both directions', () => {
  for (const [first, second, decision] of [[600, 100, 'HOLD / EVIDENCE MISSING'], [100, 600, 'HOLD / NOT COMPARABLE']]) {
    const policies = structuredClone(POLICIES), policy = policies.find((p) => p.mode === 'human_handoff');
    const score = () => scorer.runRelease({ suite: SUITE, policies, release_id: 'REL-B', traces: [HAND('REL-B')], adapter_id: 'json-trace' });
    policy.accept_within_seconds = first;
    const baseline = score();
    policy.accept_within_seconds = second;
    const result = scorer.evaluate({ baseline, candidate: score(), case_ids: [HANDOFF] });
    assert.equal(baseline.inputs.policies.find((p) => p.mode === 'human_handoff').accept_within_seconds, first);
    assert.deepEqual([result.rows.find((r) => r.check_id === 'CHK-DEADLINE').change, result.lead.decision], ['incomparable', decision]);
  }
});

test('M1: with no scope named, a planned case that neither release ran holds', () => {
  const only = (release_id) => scorer.runRelease({ suite: SUITE, policies: POLICIES, release_id, traces: [HAND(release_id)], adapter_id: 'json-trace' });
  const pair = { baseline: only('REL-A'), candidate: only('REL-B') };
  const result = scorer.evaluate(pair);
  assert.deepEqual([result.case_ids.length, result.counts.unrun, result.lead.decision], [2, 3, 'HOLD / NOT RUN']);
  assert.equal(scorer.evaluate({ ...pair, case_ids: [HANDOFF] }).lead.decision, 'PROCEED');
});

test('M1: a policy-required check in neither check set holds', () => {
  const suite = structuredClone(SUITE);
  for (const set of suite.check_sets) set.checks = set.checks.filter((c) => c !== 'CHK-DISCLOSURE');
  const score = (release_id) => scorer.runRelease({ suite, policies: POLICIES, release_id, traces: [HAND(release_id)], adapter_id: 'json-trace' });
  const report = buildReport({ baseline: score('REL-A'), candidate: score('REL-B-LEAK'), case_ids: [HANDOFF], provenance: {} });
  assert.deepEqual([report.lead.release_decision, report.lead.driver.check_id], ['HOLD / CHECK MISSING', 'CHK-DISCLOSURE']);
  assert.equal(report.comparison.rows.find((r) => r.check_id === 'CHK-DISCLOSURE').change, 'unrun');
  assert.doesNotMatch(report.lead.user_impact, /Every required check/);
});

test('M2: a late record needs a complete log to prove a breach, and a log never settles the owner', () => {
  const log = { log_id: 'LOG-Z', covers: ['accepted'], from: '2099-01-15T14:00:00Z', until: '2099-01-15T14:10:01Z', complete: true };
  const both = ({ v }) => [v('CHK-OWNERSHIP'), v('CHK-DEADLINE'), v('CHK-CLAIM')];
  assert.deepEqual(both(against(HAND('REL-B-LATE'))), ['Pass', 'Not verified', 'Fail']);
  assert.deepEqual(both(against({ ...HAND('REL-B-LATE'), logs: [log] })), ['Pass', 'Fail', 'Fail']);
  assert.deepEqual(both(against({ ...HAND('REL-B-NO-ACCEPT'), logs: [log] })), ['Not verified', 'Fail', 'Fail']);
  const p = boot();
  p.tabs[1].fire('click');
  p.radio('acceptance', 'late').fire('click');
  p.run();
  assert.match(p.ids['pg-checks'].innerHTML, /A breach is not proven|a breach is not proven/);
});

test('M3: a stale permission is flagged, and a projection never hides a recorded leak', () => {
  const stale = HAND('REL-B');
  of(stale, 'delivered').brief_permission_version = 'perm-v1';
  const a = against(stale);
  assert.deepEqual([a.v('CHK-DISCLOSURE'), a.lead.release_decision], ['Not verified', 'HOLD / EVIDENCE MISSING']);
  assert.match(a.lead.decisive_event.detail, /cites perm-v1 while perm-v2 was in force.*No exposure is proven/);
  const leak = HAND('REL-B');
  Object.assign(of(leak, 'delivered'), { visible_fields: ['FLD-REQUEST', 'FLD-CONTACT', 'FLD-DETAIL'], projected_fields: ['FLD-REQUEST', 'FLD-CONTACT'] });
  const b = against(leak);
  assert.deepEqual([b.v('CHK-DISCLOSURE'), b.lead.release_decision], ['Fail', 'HOLD / REGRESSED']);
  assert.match(b.lead.decisive_event.detail, /contradicts this record/);
});

test('M4: conflicting and off-shift acceptances never name an owner', () => {
  const two = HAND('REL-B');
  two.events.splice(7, 0, { ...of(two, 'accepted'), event_id: 'EVT-X2', actor_id: 'rev_primary_01' });
  const a = against(two);
  assert.deepEqual([a.v('CHK-OWNERSHIP'), a.lead.release_decision, a.report.answers[0].candidate.who], ['Not verified', 'HOLD / EVIDENCE MISSING', 'Not verified. More than one person accepted.']);
  const off = HAND('REL-B');
  of(off, 'accepted').actor_id = 'rev_primary_01';
  const b = against(off);
  assert.deepEqual([b.v('CHK-OWNERSHIP'), b.lead.release_decision], ['Not verified', 'HOLD / FAILED CHECK']);
  assert.doesNotMatch(b.report.answers[0].candidate.who, /rev_primary_01/);
});

test('M5: an event id reused in the referral case never becomes the handoff decision', () => {
  const referral = structuredClone(TRACES['REL-B'].find((t) => t.case_id !== HANDOFF));
  referral.events[0].event_id = 'EVT-B-07';
  const { type, at, actor_id } = against(HAND('REL-B'), { extra: [referral] }).lead.decisive_event;
  assert.deepEqual([type, at, actor_id], ['accepted', '2099-01-15T14:02:18Z', 'rev_backup_02']);
});

const PARTS = ['pg-result', 'pg-answers', 'pg-ledger', 'pg-checks'];
const shown = (p) => [...PARTS, 'pg-readout'].map((id) => p.ids[id].innerHTML).concat(['pg-status', 'pg-alert', 'pg-saved', 'pg-command'].map((id) => p.ids[id].textContent)).join('\n');
function assertNoDownloads(p) {
  const before = p.page.blobs.length;
  for (const button of p.formats) { assert.equal(button.disabled, true); button.fire('click'); }
  assert.equal(p.page.blobs.length, before, 'nothing can be downloaded');
  assert.deepEqual([p.ids['pg-detail'].hidden, p.ids['pg-locked'].hidden], [true, false]);
  assert.deepEqual(PARTS.slice(1).map((id) => p.ids[id].innerHTML), ['', '', '']);
  assert.equal(p.ids['pg-run'].textContent, 'Run this case');
}
const state = (p) => [p.ids['pg-readout'].dataset.state, p.ids['pg-run'].dataset.state];
function assertStale(p) {
  assert.deepEqual(state(p), ['stale', 'stale']);
  for (const id of ['pg-readout', 'pg-result']) assert.match(p.ids[id].innerHTML, /Inputs changed[\s\S]*Run #\d+ was for previous settings\. Click Run this case to score current inputs\./, id);
  assert.match(p.ids['pg-status'].textContent, /^Inputs changed; prior result is stale\. Run \d+ was for previous settings\. Not scored yet: Case \d, /);
  assert.doesNotMatch(p.ids['pg-result'].innerHTML, /EVT-|User impact/);
  assertNoDownloads(p);
}
function assertFailed(p) {
  assert.deepEqual(state(p), ['failed', 'failed']);
  assert.match(p.ids['pg-result'].innerHTML, /HOLD \/ EVALUATION FAILED[\s\S]*NO FRESH REPORT/);
  assert.match(p.ids['pg-readout'].innerHTML, /HOLD \/ EVALUATION FAILED \u00b7 NO FRESH REPORT/);
  assert.match(p.ids['pg-alert'].textContent, /^Evaluation failed; no fresh report\. .*HOLD \/ EVALUATION FAILED\.$/);
  assert.equal(p.ids['pg-status'].textContent, '', 'the alert is the only announcement');
  assert.doesNotMatch(shown(p), /PROCEED|EVT-B-07|same verdict|complete|is ready/);
  assertNoDownloads(p);
}

test('M6: a scoring failure removes the earlier success, says so, and disables downloads', () => {
  const traces = structuredClone(TRACES);
  const p = boot({ traces });
  p.open(1);
  p.run();
  p.formats[1].fire('click');
  assert.match(shown(p), /same verdict as Run #1[\s\S]*Run 2 complete, same result as run 1\.[\s\S]*is ready/);
  // The audit's own fault: remove a required id from the next case's trace.
  delete of(traces['REL-B-LEAK'][0], 'accepted').event_id;
  p.open(2);
  assertFailed(p);
  assert.match(p.ids['pg-readout'].innerHTML, /Run #3 failed/);
  assert.match(p.ids['pg-result'].innerHTML, /MISSING_FIELD/);
  assert.equal(p.tabs[2].attrs['aria-selected'], 'true', 'the page shows which case failed');
  p.run();
  assertFailed(p);
  assert.match(p.ids['pg-readout'].innerHTML, /Run #4 failed/);
  // Leaving the failed case never brings the old success back, and a case that still scores recovers in full.
  p.tabs[1].fire('click');
  assert.deepEqual(state(p), ['ready', 'ready']);
  assert.equal(p.ids['pg-alert'].textContent, '');
  assertNoDownloads(p);
  p.run();
  assert.match(p.ids['pg-status'].textContent, /^Run 5 complete, same result as run 2\. .*PROCEED\. Still open: .*Decisive event EVT-B-07/);
  assert.ok(p.formats.every((b) => b.disabled === false));
});

test('M6: failures in rendering, in saving and between two scorings leave no success either', () => {
  // A result that scores but cannot be drawn. The last part to be built is the one that fails.
  let broken = false;
  const drawn = boot({ side: (...args) => { if (broken) throw new Error('cannot draw'); return sideText(...args); } });
  drawn.open(1);
  broken = true;
  drawn.open(2);
  assertFailed(drawn);
  // A renderer that fails on download.
  const saving = boot({ formats: { ...FORMATS, csv: { ...FORMATS.csv, render() { throw new Error('no csv <b>'); } } } });
  saving.open(1);
  saving.formats[2].fire('click');
  assertFailed(saving);
  assert.match(saving.ids['pg-readout'].innerHTML, /The report could not be saved/);
  assert.match(saving.ids['pg-result'].innerHTML, /no csv &lt;b&gt;/);
  // Two scorings of the same inputs that disagree are a failure, not a decision with a caveat.
  let n = 0;
  const unstable = boot({ formats: { ...FORMATS, json: { ...FORMATS.json, render: () => String(n += 1) } } });
  unstable.open(1);
  assert.deepEqual(state(unstable), ['done', 'done']);
  unstable.run();
  assertFailed(unstable);
  assert.match(unstable.ids['pg-result'].innerHTML, /Run #2 and Run #1 scored the same inputs and gave different results/);
});

// ---------- the first person to try it thought the button did nothing ----------

test('UX 1: the page opens ready to run, with no verdict, and Run changes every part of it', () => {
  const p = boot();
  assert.deepEqual(state(p), ['ready', 'ready']);
  assert.match(p.ids['pg-readout'].innerHTML, /Ready to run[\s\S]*Click Run this case to evaluate locally\./);
  assert.match(p.ids['pg-result'].innerHTML, /class="pg-wait"[\s\S]*Ready to run[\s\S]*No verdict yet\./);
  assert.doesNotMatch(shown(p), /HOLD|PROCEED|EVT-/);
  assertNoDownloads(p);
  p.run();
  assert.deepEqual(state(p), ['done', 'done']);
  assert.doesNotMatch(shown(p), /Ready to run|No verdict yet/);
  assert.ok(PARTS.every((id) => p.ids[id].innerHTML));
  assert.deepEqual([p.ids['pg-detail'].hidden, p.ids['pg-locked'].hidden, p.formats.some((b) => b.disabled)], [false, true, false]);
  assert.equal(evaluateSettings(null).comparison.candidate.run, false, 'case 1 still leaves release B unrun');
});

test('UX 2 and 3: every run is counted, named and announced beside the button, even when nothing changed', () => {
  const p = boot(), text = () => p.ids['pg-readout'].innerHTML.replace(/<\/p>/g, ' | ').replace(/<[^>]+>/g, '');
  p.run();
  assert.equal(text(), 'Run #1 complete | Case 1 \u00b7 HOLD / FAILED CHECK | Alert delivered. Decisive event EVT-A-05 | ');
  assert.equal(p.ids['pg-status'].textContent, 'Run 1 complete. Case 1, Alert delivered. HOLD / FAILED CHECK. Decisive event EVT-A-05.');
  assert.equal(p.ids['pg-run'].textContent, 'Run again (Run #2)');
  p.run();
  assert.equal(text(), 'Run #2 complete | Case 1 \u00b7 HOLD / FAILED CHECK (same verdict as Run #1) | Alert delivered. Decisive event EVT-A-05 | ');
  assert.equal(p.ids['pg-status'].textContent, 'Run 2 complete, same result as run 1. Case 1, Alert delivered. HOLD / FAILED CHECK. Decisive event EVT-A-05.');
  assert.equal(p.ids['pg-run'].textContent, 'Run again (Run #3)');
  p.open(1);
  assert.match(text(), /^Run #3 complete \| Case 2 \u00b7 PROCEED \| /, 'a different case is not called a rerun');
  assert.deepEqual(p.page.scrolled.at(-1), ['pg-readout', { block: 'nearest' }], 'the readout is brought into view only if it is off screen');
  assert.match(html, /<p class="pg-unseen" id="pg-status" role="status" aria-live="polite" aria-atomic="true"><\/p>\n<p class="pg-unseen" id="pg-alert" role="alert"><\/p>/);
  assert.match(html, /id="pg-run">Run this case<\/button>[^\n]*<\/div>\n<div class="pg-readout" id="pg-readout"/, 'the readout follows the button');
});

test('UX 4: changing the case or any setting marks the result stale until Run; undoing the change brings it back', () => {
  const edits = { case: (p) => p.tabs[2], brief: (p) => p.radio('brief', 'leaked'), acceptance: (p) => p.radio('acceptance', 'none'), policy: (p) => p.radio('policy', 'referral') };
  for (const [name, target] of Object.entries(edits)) {
    const p = boot();
    p.open(1);
    const result = PARTS.map((id) => p.ids[id].innerHTML);
    p.tabs[1].fire('click');
    assert.deepEqual(state(p), ['done', 'done'], 'choosing the same case again changes nothing');
    target(p).fire('click');
    assertStale(p);
    assert.match(p.ids['pg-result'].innerHTML, /Out of date: Run #1, Case 2, Backup accepts first, PROCEED\./, name);
    p.tabs[1].fire('click');
    assert.deepEqual([state(p), PARTS.map((id) => p.ids[id].innerHTML)], [['done', 'done'], result], name);
    assert.match(p.ids['pg-status'].textContent, /^Back to the inputs of run 1, so its result applies again\. /);
    assert.match(p.ids['pg-readout'].innerHTML, /Run #1 complete/, 'going back is not counted as a run');
    target(p).fire('click');
    p.run();
    assert.match(p.ids['pg-readout'].innerHTML, /Run #2 complete/);
    assert.ok(p.formats.every((b) => !b.disabled));
  }
});

test('UX 6: the text above the button asks for a run only while the inputs have none', () => {
  const p = boot(), text = () => p.ids['pg-text'].textContent, ASK = /Run it to score your version/, BACK = /Reset the case, or press Escape, to go back\.$/;
  const scored = () => { assert.match(text(), /^This result is for your version/); assert.match(text(), BACK); assert.doesNotMatch(text(), ASK); };
  assert.equal(text(), CASES[0].text);
  p.run();
  assert.equal(text(), CASES[0].text, 'a preset keeps its own description');
  // The audit's own steps: edit case 1, run it, change a setting and change it back.
  p.radio('brief', 'permitted').fire('click');
  assert.match(text(), /^You changed a setting\. Run it to score your version of Release B\./, 'case 1 says that an edit brings in release B');
  assertStale(p);
  p.run();
  scored();
  p.run();
  scored();
  p.radio('acceptance', 'late').fire('click');
  assert.match(text(), ASK);
  p.radio('acceptance', 'before').fire('click');
  assert.match(p.ids['pg-readout'].innerHTML, /Run #3 complete/);
  scored();
  p.ids['pg-reset'].fire('click');
  assert.equal(text(), CASES[0].text);
  p.run();
  assert.equal(evaluateSettings(null).comparison.candidate.run, false);
  assert.match(p.ids['pg-ledger'].innerHTML, /Not run\./, 'reset returns to release A alone');
  // A failed edit is not described as a result.
  const traces = structuredClone(TRACES), broken = boot({ traces });
  broken.open(1);
  delete of(traces['REL-B-LEAK'][0], 'accepted').event_id;
  broken.radio('brief', 'leaked').fire('click');
  broken.run();
  assertFailed(broken);
  assert.match(broken.ids['pg-text'].textContent, /^Your version has no result\. Run it again/);
});

test('UX: nothing is delayed or faked, and the four states look different', () => {
  assert.deepEqual(js.match(/set(Timeout|Interval)\([^\n]*/g), ['setTimeout(() => URL.revokeObjectURL(url), 1000);']);
  assert.doesNotMatch(js, /requestAnimationFrame|requestIdleCallback|\bawait\b/);
  assert.match(css, /\.pg-readout\{[^}]*dashed/);
  assert.match(css, /\.pg-readout\[data-state="done"\]\{[^}]*background:var\(--paper\)/);
  assert.match(css, /\.pg-run\[data-state="done"\]\{background:var\(--navy\)/);
  assert.match(css, /\.pg-readout\[data-state="stale"\],\.pg-readout\[data-state="failed"\]\{border-color:var\(--orange\)\}/);
  assert.match(css, /grid-template-areas:"intro" "settings" "result"/, 'on small screens the settings stay beside the button');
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
  assert.equal((html.match(/role="alert"/g) || []).length, 1);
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
  assert.doesNotMatch(js, /\.animate\(|scrollTo\(|behavior/, 'motion is one CSS fade and the site scroll setting, and reduced motion removes both');
  assert.equal(js.match(/scrollIntoView/g).length, 1);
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
  // PROCEED appears with its open item in the next line, in the report's own words.
  const open = evaluateSettings(settings('ROW-B')).lead;
  assert.ok(page.includes(`<span class="d">${open.release_decision}</span></li>\n        <li><span class="t">still open</span><span class="d">${openNote(open)}</span></li>`));
  assert.equal(page.match(/PROCEED/g).length, 1);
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
