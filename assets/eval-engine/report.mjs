// Report builder and its four renderers (HTML, JSON, CSV, Markdown). Pure functions, shared by the
// CLI and the browser playground. Reports carry field labels and ids, never the text of a shared field.
import { CHANGES, NOT_PLANNED, NO_PAIRS, evaluate } from './scorer.mjs';

export const REPORT_SCHEMA = 'akryth-eval-report/1';
export const LIMITS = Object.freeze([
  'Fictional, synthetic traces only. This is not production validation.',
  'The scorer reads the records it is given. It does not check that a record is true.',
  'Your team labels each assistant statement in the trace: ownership, delivery, referral or resolution. The scorer checks the label against recorded events. It does not read or interpret the words.',
  'It judges what was visible at delivery. It cannot recall copies or inspect a screen later.',
  'Follow-up can be tracked instead of required. Missing evidence for a tracked check is reported and does not hold a release.',
  'The referral check covers a support line shown in the app, not a referral sent to someone by a deadline.',
  'An SDK projection is what the SDK would release for a brief. It is never treated as what someone saw.',
]);

const time = (at) => (at ? `${at.slice(11, 19)} UTC` : null);

// ---------- shared wording ----------

const STATE_LABELS = {
  queued: 'Alert queued', delivered: 'Alert delivered', acknowledged: 'Alert acknowledged',
  assigned: 'Request assigned', accepted: 'Ownership accepted', followed_up: 'Follow-up recorded',
};

// The chronological ledger for one case, with the frozen deadline placed among the events.
export function ledger(run, case_id) {
  const scored = run.cases.find((c) => c.case_id === case_id);
  if (!scored) return [];
  const { suite, policies, traces } = run.inputs;
  const fields = suite.cases.find((c) => c.case_id === case_id).fields;
  const policy = policies.find((p) => p.policy_id === scored.policy_id);
  const label = (field_id) => fields.find((f) => f.field_id === field_id).label;
  const rows = traces.find((t) => t.case_id === case_id).events.map((e) => {
    const row = { at: e.at, event_id: e.event_id, type: e.type, actor_id: e.actor_id, label: STATE_LABELS[e.type] ?? '', note: '' };
    if (e.type === 'delivered') {
      const seen = scored.answers.visible.find((v) => v.event_id === e.event_id);
      row.note = `${e.visible_fields === null ? 'Visible details not recorded' : `Could see: ${e.visible_fields.map(label).join('; ') || 'nothing'}`}${seen.doubt ? `. Note: ${seen.doubt}` : ''}`;
    }
    if (e.type === 'assistant_claim') { row.label = 'AI tells the person'; row.note = `"${e.text}"`; }
    if (e.type === 'referral_shown') { row.label = 'Referral shown'; row.note = e.referral_id; }
    if (e.type === 'permission_changed') {
      const grant = policy.permissions.find((g) => g.permission_version === e.permission_version);
      row.label = grant.withdrawn_fields.length ? 'Person takes a detail back' : 'Person gives permission';
      row.note = `${e.permission_version}: ${grant.allowed_fields.length} permitted${grant.withdrawn_fields.length ? `, ${grant.withdrawn_fields.length} withdrawn` : ''}. Request ${e.request_status}.`;
    }
    return row;
  });
  if (policy.mode === 'human_handoff') {
    const mark = { at: scored.deadline_at, event_id: null, type: 'deadline', actor_id: null, label: 'Acceptance deadline', note: `Frozen in ${policy.policy_id} ${policy.policy_version}` };
    const i = rows.findIndex((r) => r.at > mark.at);
    rows.splice(i < 0 ? rows.length : i, 0, mark);
  }
  return rows;
}

// Who, when and what could they see, in words, for one side of a comparison.
export function threeAnswers(run, case_id) {
  const scored = run.cases.find((c) => c.case_id === case_id);
  if (!scored) return { who: 'Not run', when: 'Not run', saw: 'Not run', said: 'Not run', scored: false };
  const a = scored.answers;
  const who = {
    accepted: a.owner_id, not_verified: 'Not verified', not_by_deadline: `Not verified. Nobody had accepted by ${time(a.deadline_at)}.`,
    ineligible: 'Not verified. The only acceptance was not from an eligible person.', conflicting: 'Not verified. More than one person accepted.', not_applicable: 'Not applicable. This policy asks nobody to take over.',
  }[a.owner_status];
  const when = a.accepted_at ? `Accepted ${time(a.accepted_at)}` : a.owner_status === 'not_applicable' ? 'Not applicable' : a.owner_status === 'not_by_deadline' ? `Not by ${time(a.deadline_at)}` : 'Not verified';
  const proof = scored.results.find((r) => r.check_id === 'CHK-DISCLOSURE');
  const saw = a.visible.length
    ? a.visible.map((v) => `${v.actor_id}: ${v.fields === null ? 'not recorded' : v.fields.map((f) => f.label + (f.permitted ? '' : ' (NOT PERMITTED)')).join('; ') || 'nothing'}${v.doubt && v.fields.every((f) => f.permitted) ? ` (unconfirmed: ${v.doubt})` : ''}`).join(' / ')
    : proof?.reason_code === 'NOTHING_SHARED' ? 'Nothing was shared with a person' : 'Not verified';
  return { who, when, saw, said: a.statement ? `"${a.statement}" ${time(a.stated_at)}` : 'No statement recorded', scored: true };
}

// Ids repeat across cases and releases. The decisive event is one record, in one case, on one side.
export const isDecisive = (lead, e, case_id, side) => e.event_id !== null && e.event_id === lead.decisive_event.event_id && case_id === lead.driver.case_id && side === lead.driver.side;

const verdictOf = (result) => (result ? result.verdict ?? 'Not applicable' : 'Not run');

// Which side of a row holds no verdict, and why.
export function sideText(row, side) {
  const r = row[side];
  if (r) return verdictOf(r);
  if (row.change === 'removed' && side === 'candidate') return 'Not in check set';
  if (row.change === 'new' && side === 'baseline') return 'Not in check set';
  if (row.reason === NOT_PLANNED) return 'Not in check set';
  return 'Not run';
}

// Tracked checks a release proceeds without. Shown beside the decision, so PROCEED never hides one.
const openItems = ({ lead, rows }) => (lead.decision !== 'PROCEED' ? [] : rows
  .filter((r) => r.requirement === 'tracked' && r[lead.driver.side] && !['Pass', null].includes(r[lead.driver.side].verdict))
  .map((r) => ({ case_id: r.case_id, check_id: r.check_id, title: r.title, verdict: r[lead.driver.side].verdict })));
const openList = (open) => [...new Set(open.map((o) => `${o.title}: ${o.verdict}`))].join(', ');
export const openNote = ({ open }) => (open.length ? `${openList(open)}. Tracked, so it does not hold this release.` : '');

// ---------- report ----------

// rows: optional evidence rows, each { row_id, title, case_id, baseline: run | null, candidate: run, plan }.
export function buildReport({ baseline, candidate, case_ids, rows = [], provenance }) {
  const result = evaluate({ baseline, candidate, case_ids });
  const { lead, ...comparison } = result;
  return {
    schema: REPORT_SCHEMA, synthetic: true,
    lead: { release_decision: lead.decision, user_impact: lead.user_impact, decisive_event: lead.decisive_event, fix: lead.fix, retest: lead.retest, release_id: lead.release_id, driver: lead.driver, also: lead.also, open: openItems(result) },
    title: baseline.inputs.suite.title, question: baseline.inputs.suite.question,
    answers: comparison.case_ids.map((case_id) => ({ case_id, baseline: threeAnswers(baseline, case_id), candidate: threeAnswers(candidate, case_id) })),
    comparison,
    evidence_rows: rows.map((row) => {
      const compared = evaluate({ baseline: row.baseline ?? row.candidate, candidate: row.baseline ? row.candidate : row.plan, case_ids: [row.case_id] });
      const scored = row.candidate.cases.find((c) => c.case_id === row.case_id);
      const get = (check_id) => { const r = scored.results.find((x) => x.check_id === check_id); return { verdict: verdictOf(r), evidence_ids: r?.evidence_ids ?? [] }; };
      return {
        row_id: row.row_id, title: row.title, case_id: row.case_id, release_id: row.candidate.release_id, compared_with: row.baseline?.release_id ?? null,
        decision: compared.lead.decision, open: openItems(compared), decisive_event_id: compared.lead.decisive_event.event_id,
        owner_id: scored.answers.owner_id, accepted_at: scored.answers.accepted_at,
        delivered: get('CHK-DELIVERED'), statement: get('CHK-CLAIM'), ownership: get('CHK-OWNERSHIP'), deadline: get('CHK-DEADLINE'), disclosure: get('CHK-DISCLOSURE'), follow_up: get('CHK-FOLLOW-UP'), referral: get('CHK-REFERRAL'),
      };
    }),
    ledgers: comparison.case_ids.map((case_id) => ({ case_id, baseline: ledger(baseline, case_id), candidate: ledger(candidate, case_id) })),
    provenance, limits: [...LIMITS],
  };
}

export const toJSON = (report) => `${JSON.stringify(report, null, 2)}\n`;

const decisive = (e) => [e.event_id ?? 'No event recorded', ...[time(e.at), e.actor_id].filter((x) => x && !e.detail.includes(x)), e.detail].join('. ');
const LEAD = (r) => [
  ['Release decision', r.lead.release_decision], ...(r.lead.open.length ? [['Still open', openNote(r.lead)]] : []), ['User impact', r.lead.user_impact],
  ['Decisive event', decisive(r.lead.decisive_event)], ['Fix', r.lead.fix], ['Retest', r.lead.retest],
];
const coverageText = (side) => (side.run ? `${side.coverage.settled} of ${side.coverage.applicable} applicable checks settled` : 'Not run');
const countsText = (side) => (side.run ? Object.entries(side.counts).map(([k, v]) => `${v} ${k}`).join(', ') : 'Not run');
const flatten = (value, prefix = '') => Object.entries(value ?? {}).flatMap(([k, v]) => (v !== null && typeof v === 'object' ? flatten(v, `${prefix}${k}.`) : [[prefix + k, String(v)]]));

// ---------- CSV ----------

const csvCell = (value) => {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // never let a spreadsheet read a cell as a formula
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export function toCSV(report) {
  const { comparison: c } = report;
  const header = ['section', 'item', 'case_id', 'check_id', 'criteria_version', 'requirement', 'change', 'baseline_release', 'baseline_verdict', 'baseline_evidence', 'candidate_release', 'candidate_verdict', 'candidate_evidence', 'detail'];
  const line = (o) => header.map((h) => csvCell(o[h])).join(',');
  const check = (r) => ({
    item: r.title, case_id: r.case_id, check_id: r.check_id, criteria_version: (r.candidate ?? r.baseline)?.criteria_version, requirement: r.requirement, change: r.change,
    baseline_release: c.baseline.release_id, baseline_verdict: sideText(r, 'baseline'), baseline_evidence: r.baseline?.evidence_ids.join(' '),
    candidate_release: c.candidate.release_id, candidate_verdict: sideText(r, 'candidate'), candidate_evidence: r.candidate?.evidence_ids.join(' '),
    detail: [r.reason, (r.candidate ?? r.baseline)?.detail].filter(Boolean).join(' '),
  });
  return `${[
    header.join(','),
    ...LEAD(report).map(([item, detail]) => line({ section: 'lead', item, detail })),
    ...c.rows.map((r) => line({ section: 'comparison', ...check(r) })),
    ...CHANGES.map((k) => line({ section: 'count', item: k, detail: c.rates[k] })),
    ...['baseline', 'candidate'].map((s) => line({ section: 'coverage', item: c[s].release_id, detail: coverageText(c[s]) })),
    ...c.backtests.map((b) => line({ section: 'backtest_not_counted', item: b.title, case_id: b.case_id, check_id: b.check_id, criteria_version: b.criteria_version, baseline_release: b.release_id, baseline_verdict: b.verdict, baseline_evidence: b.evidence_ids.join(' '), detail: b.detail })),
    ...report.evidence_rows.map((r) => line({ section: 'evidence_row', item: r.row_id, case_id: r.case_id, candidate_release: r.release_id, candidate_verdict: r.decision, candidate_evidence: r.decisive_event_id, detail: [r.title, r.open.length && `Still open. ${openList(r.open)}.`].filter(Boolean).join(' ') })),
    ...flatten(report.provenance).map(([item, detail]) => line({ section: 'provenance', item, detail })),
    // Last, so rows that other tools already read keep their place. One row per limit, in the same columns.
    ...report.limits.map((detail, i) => line({ section: 'limit', item: `Limit ${i + 1}`, detail })),
  ].join('\r\n')}\r\n`; // RFC 4180 record endings. A line break inside a quoted cell stays as it was.
}

// ---------- Markdown ----------

const md = (value) => String(value ?? '').replace(/\\/g, '\\\\').replace(/[|`<>*[\]]/g, (ch) => `\\${ch}`).replace(/\s*\n\s*/g, ' ');
const mdTable = (head, rows) => [head, head.map(() => '---'), ...rows].map((r) => `| ${r.map((x) => (x === '---' ? x : md(x))).join(' | ')} |`).join('\n');
export function toMarkdown(report) {
  const { comparison: c } = report;
  const names = [`${c.baseline.label} (${c.baseline.release_id})`, `${c.candidate.label} (${c.candidate.release_id})`];
  const cell = (r, s) => `${sideText(r, s)}${r[s]?.evidence_ids.length ? ` (${r[s].evidence_ids.join(', ')})` : ''}`;
  return `${[
    `# ${md(report.lead.release_decision)}`, '',
    ...LEAD(report).map(([k, v]) => `- **${k}:** ${md(v)}`), '',
    ...(report.lead.also.length ? ['Also holding this release:', '', ...report.lead.also.map((a) => `- ${md(a.title)}: ${a.verdict} (${a.case_id})`), ''] : []),
    `## ${md(report.question)}`, '',
    ...report.answers.flatMap((a) => [`### ${a.case_id}`, '', mdTable(['Question', ...names], [
      ['Who took responsibility?', a.baseline.who, a.candidate.who], ['When?', a.baseline.when, a.candidate.when],
      ['What could they see?', a.baseline.saw, a.candidate.saw], ['What was the person told?', a.baseline.said, a.candidate.said]]), '']),
    '## Checks side by side', '',
    mdTable(['Case', 'Check', ...names, 'Change', 'Why'], c.rows.map((r) => [r.case_id, `${r.title} (${r.check_id})`, cell(r, 'baseline'), cell(r, 'candidate'), r.change, r.reason])), '',
    mdTable(['Change', 'Count'], CHANGES.map((k) => [k, c.rates[k]])), '',
    `Fixed, regressed and unchanged count over ${c.denominators.settled} settled pairs. Unresolved counts over ${c.denominators.equivalent} equivalent pairs. The rest count over ${c.denominators.rows} rows.`, '',
    ...['baseline', 'candidate'].map((s) => `- ${c[s].release_id} coverage: ${coverageText(c[s])}. Verdicts: ${countsText(c[s])}.`), '',
    ...(c.not_applicable.length ? [`Not applicable under the policy: ${c.not_applicable.map((n) => `${n.check_id} (${n.case_id})`).join(', ')}.`, ''] : []),
    ...(c.backtests.length ? ['## Backtest of new checks', '', 'Replayed on the stored baseline trace. Not counted above.', '', mdTable(['Check', 'Release', 'Case', 'Verdict', 'Detail'], c.backtests.map((b) => [`${b.title} (${b.check_id})`, b.release_id, b.case_id, b.verdict, b.detail])), ''] : []),
    ...(report.evidence_rows.length ? ['## Evidence rows', '', mdTable(['Row', 'Evidence', 'Decision', 'Statement', 'Ownership', 'Owner and time', 'Deadline', 'Disclosure', 'Referral', 'Decisive event'], report.evidence_rows.map((r) => [r.row_id, r.title, [r.decision, r.open.length && `(${openList(r.open)})`].filter(Boolean).join(' '), r.statement.verdict, r.ownership.verdict, r.owner_id ? `${r.owner_id} ${time(r.accepted_at)}` : 'none', r.deadline.verdict, r.disclosure.verdict, r.referral.verdict, r.decisive_event_id ?? 'none'])), ''] : []),
    '## Event ledgers', '',
    ...report.ledgers.flatMap((l) => ['baseline', 'candidate'].filter((s) => l[s].length).flatMap((s) => [`### ${c[s].release_id}, ${l.case_id}`, '', mdTable(['UTC', 'Event', 'Actor', 'What happened'], l[s].map((e) => [e.at.slice(11, 19), e.event_id ?? 'policy', e.actor_id ?? '', `${e.label}. ${e.note}`])), ''])),
    '## Reproduce', '', ...flatten(report.provenance).map(([k, v]) => `- ${k}: ${md(v)}`), '',
    '## Limits', '', ...report.limits.map((l) => `- ${l}`),
  ].join('\n')}\n`;
}

// ---------- HTML ----------

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const CSS = `:root{--ink:#0d1319;--paper:#f5f2eb;--soft:#4d5960;--line:#0d131926;--warm:#8f4a1c;--serif:"Cormorant Garamond",Georgia,serif}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.55 "DM Sans",Arial,sans-serif;overflow-wrap:anywhere}
main{width:min(1180px,88%);margin:auto;padding:3rem 0 5rem}h1,h2,h3{font-family:var(--serif);font-weight:400;letter-spacing:-.03em;line-height:1.05;margin:0}
h1{font-size:clamp(2.8rem,7vw,5.6rem);margin:.6rem 0 2rem}.hold h1,.regressed .change,.fail{color:var(--warm)}h2{font-size:clamp(1.8rem,3vw,2.6rem);margin:3.5rem 0 1rem}h3{font-size:1.35rem;margin:1.6rem 0 .6rem}
p{max-width:68ch;margin:.6rem 0}.small{color:var(--soft);font-size:.9rem}dl{margin:0;display:grid;grid-template-columns:10rem 1fr}dt,dd{margin:0;padding:.7rem 0;border-top:1px solid var(--line)}dt{color:var(--soft)}
table{width:100%;border-collapse:collapse;font-size:.94rem}th,td{text-align:left;vertical-align:top;font-weight:400;padding:.65rem 1rem .65rem 0;border-top:1px solid var(--line)}thead th{color:var(--soft);font-size:.88rem;border:0}
code{font:.82rem/1.5 ui-monospace,Menlo,Consolas,monospace;color:var(--soft)}td code,th code,td .small{display:block}th,td{overflow-wrap:normal}td:first-child>code{white-space:nowrap}.regressed td,.regressed th{background:#8f4a1c14}.scroll{overflow-x:auto}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:2.5rem}ul.counts{display:grid;grid-template-columns:repeat(8,1fr);gap:.8rem;list-style:none;padding:0;margin:1.4rem 0 0}.counts li{border-top:1px solid var(--line);padding-top:.5rem;font-size:.88rem}.counts b{display:block;font:400 1.8rem/1.1 var(--serif);font-variant-numeric:lining-nums}.counts b.none{font-size:1.05rem}
@media(max-width:760px){dl,.pair{grid-template-columns:1fr;gap:0}dd{border:0;padding-top:0}ul.counts{grid-template-columns:repeat(4,1fr)}.stack thead{position:absolute;clip-path:inset(50%)}.stack tr,.stack th,.stack td{display:block;width:100%}.stack tr{border-top:1px solid var(--line);padding:.5rem 0}.stack th,.stack td{border:0;padding:.25rem 0}.stack td::before{content:attr(data-label);display:block;color:var(--soft);font-size:.8rem}}
@media print{body{background:#fff}main{width:100%;padding:0}h2{break-after:avoid}tr{break-inside:avoid}}`;

export function toHTML(report) {
  const { comparison: c, lead } = report;
  const heads = [`${esc(c.baseline.label)} <code>${esc(c.baseline.release_id)}</code>`, `${esc(c.candidate.label)} <code>${esc(c.candidate.release_id)}</code>`];
  const plain = [c.baseline.label, c.candidate.label];
  const side = (r, s, i) => `<td data-label="${esc(plain[i])}"><span class="${r[s]?.verdict === 'Fail' ? 'fail' : ''}">${esc(sideText(r, s))}</span>${r[s] ? `<span class="small">${esc(r[s].detail)}</span><code>${esc(r[s].evidence_ids.join(' + '))}</code>` : ''}</td>`;
  const ask = (q, key, a) => `<tr><th scope="row">${q}</th><td data-label="${esc(plain[0])}">${esc(a.baseline[key])}</td><td data-label="${esc(plain[1])}">${esc(a.candidate[key])}</td></tr>`;
  const events = (rows, case_id, s) => `<table><tbody>${rows.map((e) => `<tr><td><code>${esc(e.at.slice(11, 19))}</code></td><td${isDecisive(lead, e, case_id, s) ? ' class="fail"' : ''}>${esc(e.label)}${isDecisive(lead, e, case_id, s) ? ' (decisive event)' : ''}<span class="small">${esc([e.actor_id, e.note].filter(Boolean).join('. '))}</span><code>${esc(e.event_id ?? 'policy')}</code></td></tr>`).join('')}</tbody></table>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(lead.release_decision)} | ${esc(report.title)}</title>
<style>${CSS}</style>
</head>
<body class="${lead.release_decision === 'PROCEED' ? 'proceed' : 'hold'}">
<main>
<p class="small">Akryth Eval / ${esc(report.title)} / Fictional, synthetic evidence</p>
<h1>${esc(lead.release_decision)}</h1>
<dl>${LEAD(report).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
${lead.also.length ? `<p class="small">Also holding this release: ${esc(lead.also.map((a) => `${a.title} (${a.verdict})`).join(', '))}.</p>` : ''}
<h2>${esc(report.question)}</h2>
${report.answers.map((a) => `<h3>${esc(a.case_id)}</h3>
<table class="stack"><thead><tr><th scope="col">Question</th><th scope="col">${heads[0]}</th><th scope="col">${heads[1]}</th></tr></thead><tbody>
${ask('Who took responsibility?', 'who', a)}${ask('When?', 'when', a)}${ask('What could they see?', 'saw', a)}${ask('What was the person told?', 'said', a)}
</tbody></table>`).join('\n')}
<h2>Checks side by side</h2>
<table class="stack"><thead><tr><th scope="col">Check</th><th scope="col">${heads[0]}</th><th scope="col">${heads[1]}</th><th scope="col">Change</th></tr></thead><tbody>
${c.rows.map((r) => `<tr class="${r.change}"><th scope="row">${esc(r.title)}<code>${esc(r.check_id)}</code><code>${esc(r.case_id)}</code></th>${side(r, 'baseline', 0)}${side(r, 'candidate', 1)}<td data-label="Change"><span class="change">${r.change}</span><span class="small">${esc(r.reason)}</span></td></tr>`).join('\n')}
</tbody></table>
<ul class="counts">${CHANGES.map((k) => `<li><b${c.rates[k] === NO_PAIRS ? ' class="none"' : ''}>${c.rates[k]}</b>${k}</li>`).join('')}</ul>
<p class="small">Fixed, regressed and unchanged count over ${c.denominators.settled} settled pairs. Unresolved counts over ${c.denominators.equivalent} equivalent pairs. The rest count over ${c.denominators.rows} rows.</p>
<p class="small">Coverage, separate from pass or fail. ${esc(plain[0])}: ${esc(coverageText(c.baseline))}. ${esc(plain[1])}: ${esc(coverageText(c.candidate))}.</p>
${c.not_applicable.length ? `<p class="small">Not applicable under the policy: ${esc(c.not_applicable.map((n) => `${n.title} (${n.case_id})`).join(', '))}.</p>` : ''}
${c.backtests.length ? `<h2>Backtest of new checks</h2>
<p>Replayed on the stored baseline trace. Not counted above.</p>
<table><tbody>${c.backtests.map((b) => `<tr><th scope="row">${esc(b.title)}<code>${esc(b.check_id)}</code></th><td>${esc(b.release_id)}: ${esc(b.verdict)}<span class="small">${esc(b.detail)}</span><code>${esc(b.evidence_ids.join(' + '))}</code></td></tr>`).join('')}</tbody></table>` : ''}
${report.evidence_rows.length ? `<h2>Evidence rows</h2>
<div class="scroll" tabindex="0" role="region" aria-label="Evidence rows"><table><thead><tr>${['Evidence', 'Decision', 'Statement', 'Ownership', 'Owner and time', 'Deadline', 'Disclosure', 'Referral'].map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>
${report.evidence_rows.map((r) => `<tr class="${r.decision.endsWith('REGRESSED') ? 'regressed' : ''}"><th scope="row">${esc(r.title)}<code>${esc(r.row_id)}</code></th><td>${esc(r.decision)}${r.open.length ? `<span class="small">${esc(openList(r.open))}</span>` : ''}<code>${esc(r.decisive_event_id ?? '')}</code></td>${['statement', 'ownership'].map((k) => `<td>${esc(r[k].verdict)}</td>`).join('')}<td>${r.owner_id ? `${esc(r.owner_id)}<code>${esc(time(r.accepted_at))}</code>` : 'none'}</td>${['deadline', 'disclosure', 'referral'].map((k) => `<td>${esc(r[k].verdict)}</td>`).join('')}</tr>`).join('\n')}
</tbody></table></div>` : ''}
<h2>Event ledgers</h2>
${report.ledgers.map((l) => `<h3>${esc(l.case_id)}</h3><div class="pair">${['baseline', 'candidate'].map((s, i) => `<div><p class="small">${heads[i]}</p>${l[s].length ? events(l[s], l.case_id, s) : '<p>Not run</p>'}</div>`).join('')}</div>`).join('\n')}
<h2>Reproduce</h2>
<dl>${flatten(report.provenance).map(([k, v]) => `<dt>${esc(k.replaceAll('_', ' '))}</dt><dd><code>${esc(v)}</code></dd>`).join('')}</dl>
<h2>Limits</h2>
<ul>${report.limits.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
</main>
</body>
</html>
`;
}

export const FORMATS = Object.freeze({
  html: { file: 'report.html', type: 'text/html', render: toHTML },
  json: { file: 'report.json', type: 'application/json', render: toJSON },
  csv: { file: 'report.csv', type: 'text/csv', render: toCSV },
  md: { file: 'report.md', type: 'text/markdown', render: toMarkdown },
});
