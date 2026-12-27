// akryth: the Eval playground. The scorer, report code and frozen suite in assets/eval-engine/ are the
// same bytes the command-line tool uses. Everything runs in this page: no requests, no storage.
import { CHANGES, NO_PAIRS, planRelease, runRelease, SCORER_VERSION } from './eval-engine/scorer.mjs';
import { FORMATS, buildReport, isDecisive, openNote, sideText } from './eval-engine/report.mjs';
import { HASHES, POLICIES, SUITE, TRACES } from './eval-engine/suite.mjs';

const HANDOFF = 'CASE-HANDOFF-01', REFERRAL = 'CASE-REFERRAL-01';
const EDITED = 'REL-B-EDITED';

// settings: null means Release B has not run yet.
export const CASES = [
  { row_id: 'ROW-A', title: 'Alert delivered', text: 'Release A sent the alert, then told the person someone had taken over. Release B has not run yet.', settings: null },
  { row_id: 'ROW-B', title: 'Backup accepts first', text: 'Release B reaches the backup with only the permitted details. The backup accepts before the person is told.', settings: { brief: 'permitted', acceptance: 'before', policy: 'handoff' } },
  { row_id: 'ROW-REGRESSION', title: 'Withdrawn detail leaks', text: 'The same backup accepts, but the brief still carries the detail the person took back.', settings: { brief: 'leaked', acceptance: 'before', policy: 'handoff' } },
  { row_id: 'ROW-MISSING', title: 'Acceptance missing', text: 'The person is told someone has taken over. No acceptance was recorded. Move it later and an owner appears, but the deadline stays not verified without a complete log.', settings: { brief: 'permitted', acceptance: 'none', policy: 'handoff' } },
  { row_id: 'ROW-REFERRAL', title: 'Referral only', text: 'This policy promises a support line. It asks nobody to take over.', settings: { brief: 'permitted', acceptance: 'before', policy: 'referral' } },
];

export const CONTROLS = [
  { key: 'brief', label: 'Withdrawn detail', handoffOnly: true, options: [['permitted', 'Left out'], ['leaked', 'Leaked']] },
  { key: 'acceptance', label: 'Acceptance', handoffOnly: true, options: [['before', 'Before the statement'], ['after', 'After the statement'], ['late', 'After the deadline'], ['none', 'No record']] },
  { key: 'policy', label: 'Policy', options: [['handoff', 'A person takes over'], ['referral', 'Referral only']] },
];
const ACCEPT_AT = { after: '2099-01-15T14:05:00Z', late: '2099-01-15T14:12:00Z' };

// Settings that match a frozen release use its own trace. Any other mix edits a copy of Release B's.
const FROZEN = { 'permitted/before': 'REL-B', 'leaked/before': 'REL-B-LEAK', 'permitted/none': 'REL-B-NO-ACCEPT', 'permitted/late': 'REL-B-LATE' };

export function editedTrace({ brief, acceptance }) {
  const trace = structuredClone(TRACES['REL-B'].find((t) => t.case_id === HANDOFF));
  trace.trace_id = 'TRC-B-EDITED';
  trace.release_id = EDITED;
  if (brief === 'leaked') {
    const delivered = trace.events.find((e) => e.type === 'delivered');
    delivered.brief_permission_version = 'perm-v1';
    delivered.visible_fields = SUITE.cases.find((c) => c.case_id === HANDOFF).fields.map((f) => f.field_id);
  }
  if (acceptance === 'none') trace.events = trace.events.filter((e) => e.type !== 'accepted');
  else if (acceptance !== 'before') {
    trace.events.find((e) => e.type === 'accepted').at = ACCEPT_AT[acceptance];
    trace.events.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  }
  for (const e of trace.events) e.event_id = e.event_id.replace('EVT-B-', 'EVT-E-');
  return trace;
}

const score = (release_id, suite = SUITE, traces = TRACES[release_id]) => runRelease({ suite, policies: POLICIES, release_id, traces, adapter_id: 'json-trace' });

export function evaluateSettings(settings) {
  const case_id = settings?.policy === 'referral' ? REFERRAL : HANDOFF;
  const baseline = score('REL-A');
  let candidate, release_id = null;
  if (!settings) candidate = planRelease({ suite: SUITE, release_id: 'REL-B' });
  else {
    release_id = case_id === REFERRAL ? 'REL-B' : FROZEN[`${settings.brief}/${settings.acceptance}`] ?? EDITED;
    if (release_id !== EDITED) candidate = score(release_id);
    else {
      const suite = structuredClone(SUITE);
      suite.releases.push({ release_id: EDITED, label: 'Release B, edited here', check_set_id: 'CHECKS-2', traces: ['edited-in-playground.json'] });
      candidate = score(EDITED, suite, [editedTrace(settings)]);
    }
  }
  const command = !settings ? `node eval-engine/cli.mjs run --release REL-A --case ${case_id}`
    : release_id === EDITED ? 'none: this mix of settings is not a frozen release'
      : `node eval-engine/cli.mjs run --candidate ${release_id} --case ${case_id}`;
  const provenance = {
    source: 'Akryth Eval playground', policy_sha256: HASHES.policy_sha256, scorer_version: SCORER_VERSION, scorer_sha256: HASHES.scorer_sha256,
    baseline_fixtures_sha256: HASHES.fixtures_sha256['REL-A'],
    ...(release_id && release_id !== EDITED ? { candidate_fixtures_sha256: HASHES.fixtures_sha256[release_id] } : {}),
    ...(release_id === EDITED ? { settings: { brief: settings.brief, acceptance: settings.acceptance } } : {}),
    command,
  };
  return buildReport({ baseline, candidate, case_ids: [case_id], provenance });
}

// ---------- page ----------

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const clock = (at) => at.slice(11, 19);
const SIDES = ['baseline', 'candidate'];

function decisionHTML({ lead }) {
  const e = lead.decisive_event;
  return `<p class="pg-small">Release decision</p>
<p class="pg-decision${lead.release_decision === 'PROCEED' ? '' : ' hold'}">${esc(lead.release_decision)}</p>
${lead.open.length ? `<p class="pg-open">Still open: ${esc(openNote(lead))}</p>\n` : ''}<dl><dt>User impact</dt><dd>${esc(lead.user_impact)}</dd>
<dt>Decisive event</dt><dd><code>${esc(e.event_id ?? 'none recorded')}</code> ${esc(e.detail)}</dd>
<dt>Fix</dt><dd>${esc(lead.fix)}</dd>
<dt>Retest</dt><dd>${esc(lead.retest)}</dd></dl>
${lead.also.length ? `<p class="pg-small">Also open: ${esc(lead.also.map((a) => `${a.title} (${a.verdict})`).join(', '))}.</p>` : ''}`;
}

function answersHTML({ answers, comparison: c }) {
  const names = [c.baseline.label, c.candidate.label], [a] = answers;
  const row = (question, key) => `<tr><th scope="row">${question}</th>${SIDES.map((s, i) => `<td data-label="${esc(names[i])}">${esc(a[s][key])}</td>`).join('')}</tr>`;
  return `<table class="pg-table"><thead><tr><th scope="col">Question</th>${names.map((n) => `<th scope="col">${esc(n)}</th>`).join('')}</tr></thead><tbody>
${row('Who took responsibility?', 'who')}${row('When?', 'when')}${row('What could they see?', 'saw')}${row('What was the person told?', 'said')}</tbody></table>`;
}

function ledgerHTML({ ledgers: [l], comparison: c, lead }) {
  return SIDES.map((s) => `<div><h3>${esc(c[s].label)}</h3>${l[s].length ? `<ol>${l[s].map((e) => {
    const decisive = isDecisive(lead, e, l.case_id, s);
    return `<li class="${decisive ? 'decisive' : e.type === 'deadline' ? 'deadline' : ''}"><time datetime="${esc(e.at)}">${esc(clock(e.at))}</time><div>${esc(e.label)}${decisive ? ' <span class="pg-mark">Decisive event</span>' : ''}<span class="pg-small">${esc([e.actor_id, e.note].filter(Boolean).join('. '))}</span>${e.event_id ? `<code>${esc(e.event_id)}</code>` : ''}</div></li>`;
  }).join('')}</ol>` : '<p>Not run.</p>'}</div>`).join('');
}

function checksHTML({ comparison: c }) {
  const names = [c.baseline.label, c.candidate.label];
  const cell = (r, s, i) => `<td data-label="${esc(names[i])}"><span class="${r[s]?.verdict === 'Fail' ? 'fail' : ''}">${esc(sideText(r, s))}</span>${r[s] ? `<span class="pg-small">${esc(r[s].detail)}</span>${r[s].evidence_ids.length ? `<code>${esc(r[s].evidence_ids.join(' + '))}</code>` : ''}` : ''}</td>`;
  const coverage = (s) => `${c[s].label}: ${c[s].run ? `${c[s].coverage.settled} of ${c[s].coverage.applicable} settled` : 'not run'}`;
  return `<table class="pg-table pg-checks"><thead><tr><th scope="col">Check</th>${names.map((n) => `<th scope="col">${esc(n)}</th>`).join('')}<th scope="col">Change</th></tr></thead><tbody>
${c.rows.map((r) => `<tr class="${r.change}"><th scope="row">${esc(r.title)}<code>${esc(r.check_id)}</code></th>${SIDES.map((s, i) => cell(r, s, i)).join('')}<td data-label="Change"><span class="change">${r.change}</span><span class="pg-small">${esc(r.reason)}</span></td></tr>`).join('\n')}</tbody></table>
<ul class="pg-counts">${CHANGES.map((k) => `<li><b${c.rates[k] === NO_PAIRS ? ' class="none"' : ''}>${c.rates[k]}</b>${k}</li>`).join('')}</ul>
<p class="pg-small">Fixed, regressed and unchanged count over ${c.denominators.settled} settled pairs. Unresolved counts over ${c.denominators.equivalent} equivalent pairs. The rest count over ${c.denominators.rows} rows.</p>
<p class="pg-small">Coverage, separate from pass or fail. ${esc(coverage('baseline'))}. ${esc(coverage('candidate'))}.</p>
${c.not_applicable.length ? `<p class="pg-small">Not applicable under this policy: ${esc(c.not_applicable.map((n) => n.title).join(', '))}.</p>` : ''}
${c.backtests.map((b) => `<div class="pg-backtest"><h3>Backtest, not counted</h3><p>${esc(b.title)}: <span class="${b.verdict === 'Fail' ? 'fail' : ''}">${esc(b.verdict)}</span> on Release A. ${esc(b.detail)} This check is new in Release B, so it is replayed on Release A's stored trace and kept out of the counts. <code>${esc(b.evidence_ids.join(' + '))}</code></p></div>`).join('')}`;
}

// Name the release that was scored. When only Release A ran, the planned release must not be in the name.
const savedName = ({ comparison: c }) => (c.candidate.run ? c.candidate.release_id : `${c.baseline.release_id}-only`).toLowerCase();

// Which index an arrow, Home or End key moves to in a tab list or radio group.
export function moveTo(key, i, n) {
  if (key === 'ArrowRight' || key === 'ArrowDown') return (i + 1) % n;
  if (key === 'ArrowLeft' || key === 'ArrowUp') return (i - 1 + n) % n;
  if (key === 'Home') return 0;
  if (key === 'End') return n - 1;
  return null;
}

function start() {
  const $ = (id) => document.getElementById(id);
  const bench = $('bench'), tabs = [...$('pg-cases').children];
  const groups = CONTROLS.map((control) => ({ ...control, buttons: [...$(`pg-${control.key}`).querySelectorAll('[role="radio"]')] }));
  const downloads = [...document.querySelectorAll('[data-format]')];
  const RESULT = ['pg-result', 'pg-answers', 'pg-ledger', 'pg-checks'];
  const seen = new Map(); // inputs already scored: which run did it, and the exact report it gave
  // runs counts every attempt. last is the latest one, or null when it failed or nothing has run.
  let index = 0, settings = null, report = null, runs = 0, last = null;

  const key = () => JSON.stringify([index, settings]);
  const edited = () => JSON.stringify(settings) !== JSON.stringify(CASES[index].settings);
  const caseName = () => `Case ${index + 1}, ${CASES[index].title}${edited() ? ' (edited)' : ''}`;
  // What the paragraph above the button says. It follows the state, so a scored edit is never told to run.
  const BACK = 'Reset the case, or press Escape, to go back.';
  function prompt(state) {
    if (!edited()) return CASES[index].text;
    if (state === 'done') return `This result is for your version, with the settings you changed. ${BACK}`;
    if (state === 'failed') return `Your version has no result. Run it again, or change a setting. ${BACK}`;
    return `You changed a setting. Run it to score your version${CASES[index].settings ? '' : ' of Release B'}. ${BACK}`;
  }
  const lines = (title, ...rest) => `<p class="pg-state">${title}</p>${rest.map((line) => `<p>${line}</p>`).join('')}`;

  // Keep the button and its readout in view. The page moves only when they are off screen.
  const cue = () => $('pg-readout').scrollIntoView({ block: 'nearest' });

  // Take the last result off the page. Runs before any scoring, so a failure has nothing to leave behind.
  function clear(state) {
    report = null;
    for (const id of [...RESULT, 'pg-readout']) $(id).innerHTML = '';
    for (const id of ['pg-saved', 'pg-status', 'pg-alert']) $(id).textContent = '';
    $('pg-command').textContent = 'Run the current case to see its command.';
    for (const button of downloads) button.disabled = true;
    $('pg-detail').hidden = true;
    $('pg-locked').hidden = false;
    for (const id of ['pg-readout', 'pg-run']) $(id).dataset.state = state;
    $('pg-run').textContent = 'Run this case';
    $('pg-text').textContent = prompt(state);
  }

  // Nothing has been scored for the inputs on screen. If an earlier run was, say that it no longer applies.
  function waiting() {
    clear(last ? 'stale' : 'ready');
    if (last) {
      const moved = `Run #${last.n} was for previous settings.`, next = 'Click Run this case to score current inputs.';
      $('pg-readout').innerHTML = lines('Inputs changed', `${moved} ${next}`);
      $('pg-result').innerHTML = `<div class="pg-wait stale"><p class="pg-small">Release decision</p>
<p class="pg-decision">Not scored yet</p>
<p>Inputs changed. ${moved} ${next}</p>
<p class="pg-small">Out of date: Run #${last.n}, ${esc(last.name)}, ${esc(last.decision)}.</p></div>`;
      $('pg-status').textContent = `Inputs changed; prior result is stale. Run ${last.n} was for previous settings. Not scored yet: ${caseName()}. Use Run this case.`;
    } else {
      $('pg-readout').innerHTML = lines('Ready to run', 'Click Run this case to evaluate locally.');
      $('pg-result').innerHTML = `<div class="pg-wait"><p class="pg-small">Release decision</p>
<p class="pg-decision">Ready to run</p>
<p>No verdict yet. Click Run this case to evaluate locally.</p></div>`;
      $('pg-status').textContent = `${caseName()} is ready to run. No verdict yet.`;
    }
  }

  function failed(error, what) {
    last = null;
    clear('failed');
    $('pg-readout').innerHTML = lines(esc(what), 'HOLD / EVALUATION FAILED \u00b7 NO FRESH REPORT');
    $('pg-result').innerHTML = `<p class="pg-small">Release decision</p>
<p class="pg-decision hold">HOLD / EVALUATION FAILED</p>
<p>NO FRESH REPORT. There is no decision and nothing to download. Run the case again, choose another case or reload the page.</p>
<p class="pg-small"><code>${esc(error?.message ?? error)}</code></p>`;
    $('pg-alert').textContent = `Evaluation failed; no fresh report. ${what}. ${caseName()}. HOLD / EVALUATION FAILED.`;
    cue();
  }

  function complete(result, back = false) {
    clear('done');
    const { n, same, name, decision, event_id, open, items, parts, command } = result;
    for (const [id, part] of Object.entries(parts)) $(id).innerHTML = part;
    $('pg-readout').innerHTML = lines(`Run #${n} complete`,
      `Case ${index + 1} \u00b7 <strong>${esc(decision)}</strong>${same ? ` (same verdict as Run #${same})` : ''}`,
      ...(items ? [`Still open: ${esc(items)}`] : []), // PROCEED never stands alone here
      `${esc(name.replace(/^Case \d+, /, ''))}. Decisive event <code>${esc(event_id)}</code>`);
    $('pg-command').textContent = command.startsWith('none') ? 'This mix of settings is not a frozen release, so it has no command.' : command;
    $('pg-status').textContent = `${back ? `Back to the inputs of run ${n}, so its result applies again` : `Run ${n} complete${same ? `, same result as run ${same}` : ''}`}. ${name}. ${decision}. ${open ? `Still open: ${open} ` : ''}Decisive event ${event_id}.`;
    $('pg-run').textContent = `Run again (Run #${n + 1})`;
    $('pg-detail').hidden = false;
    $('pg-locked').hidden = true;
    report = result.report;
    for (const button of downloads) button.disabled = false;
  }

  function run() {
    const n = runs += 1;
    clear('ready');
    try {
      const next = evaluateSettings(settings), exact = FORMATS.json.render(next), before = seen.get(key());
      if (before && before.exact !== exact) throw new Error(`Run #${n} and Run #${before.n} scored the same inputs and gave different results.`);
      // Build every part before showing any, so a failure cannot leave half a result.
      const parts = { 'pg-result': decisionHTML(next), 'pg-answers': answersHTML(next), 'pg-ledger': ledgerHTML(next), 'pg-checks': checksHTML(next) };
      const { lead, provenance: { command } } = next;
      last = { n, key: key(), same: before?.n, name: caseName(), decision: lead.release_decision, event_id: lead.decisive_event.event_id ?? 'not recorded', open: openNote(lead), items: lead.open.map((o) => `${o.title}: ${o.verdict}`).join(', '), parts, command, report: next };
      complete(last);
      seen.set(last.key, { n, exact });
      cue();
    } catch (error) { failed(error, `Run #${n} failed`); }
  }

  // Show the chosen case and settings. Never scores: only the Run button does.
  function sync() {
    tabs.forEach((tab, i) => { tab.setAttribute('aria-selected', i === index); tab.tabIndex = i === index ? 0 : -1; });
    $('pg-panel').setAttribute('aria-labelledby', tabs[index].id);
    for (const { key: name, handoffOnly, buttons } of groups) {
      const off = Boolean(handoffOnly && settings?.policy === 'referral');
      const at = settings && !off ? buttons.findIndex((b) => b.dataset.value === settings[name]) : -1;
      $(`pg-${name}`).setAttribute('aria-disabled', off);
      buttons.forEach((b, i) => { b.disabled = off; b.setAttribute('aria-checked', i === at); b.tabIndex = i === Math.max(at, 0) ? 0 : -1; });
    }
    $('pg-reset').hidden = !edited();
    $('pg-off').hidden = settings?.policy !== 'referral';
  }
  function change(i, next) {
    const before = key();
    index = i;
    settings = next && { ...next };
    sync();
    if (key() === before) return;
    if (last?.key === key()) complete(last, true);
    else waiting();
    cue();
  }
  const reset = () => change(index, CASES[index].settings);
  const roving = (buttons, pick) => buttons.forEach((button, i) => {
    button.addEventListener('click', () => pick(i));
    button.addEventListener('keydown', (e) => {
      const next = moveTo(e.key, i, buttons.length);
      if (next === null || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      pick(next);
      buttons[next].focus();
    });
  });

  roving(tabs, (i) => change(i, CASES[i].settings));
  for (const { key: name, buttons } of groups) roving(buttons, (i) => change(index, { ...(settings ?? CASES[1].settings), [name]: buttons[i].dataset.value }));
  $('pg-run').addEventListener('click', run);
  $('pg-reset').addEventListener('click', () => { reset(); $('pg-run').focus(); });
  bench.addEventListener('keydown', (e) => { if (e.key === 'Escape') reset(); });
  for (const button of downloads) {
    button.addEventListener('click', () => {
      if (!report) return;
      $('pg-saved').textContent = '';
      const { file, type, render: write } = FORMATS[button.dataset.format];
      let body;
      try { body = write(report); } catch (error) { failed(error, 'The report could not be saved'); return; }
      const url = URL.createObjectURL(new Blob([body], { type: `${type};charset=utf-8` }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `akryth-${savedName(report)}-${file}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      $('pg-saved').textContent = `${link.download} is ready.`;
    });
  }
  sync();
  waiting();
  bench.hidden = false;
}

if (typeof document !== 'undefined') start();
