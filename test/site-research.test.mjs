// Research: six evidence-gated articles with design, charts, tables, exact denominators and limits.
// Pure ASCII (non-ASCII via escapes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARTICLES, read, ids, textOf, loadApp } from './lib/site.mjs';

const arts = ARTICLES.map((a) => ({ ...a, html: read(a.file) }));
const flat = (h) => textOf(h).replace(/\s+/g, ' ');

test('research landing lists all six publications, with and without scripts, and the held-studies note stays published', () => {
  const view = loadApp().pages.research();
  const linked = [...view.matchAll(/<a class="textlink" href="([^"]+)">Read the study<\/a>/g)].map((m) => m[1]);
  assert.deepEqual([...linked].sort(), ARTICLES.map((a) => a.path).sort());
  const fallback = read('research/index.html').match(/<noscript>([\s\S]*?)<\/noscript>/)[1];
  for (const a of ARTICLES) assert.ok(fallback.includes(`<a class="devrow" href="${a.path}">`), a.path);
  assert.match(read('README.md'), /Other studies remain unpublished until their frozen sources are verified\./);
});

test('study reference lists cite the detailed documentation, not the landing pages', () => {
  const cites = { 'action-verification': ['/developers/overview/', '/eval/overview/'], 'build-vs-integrate': ['/sdk/overview/', '/developers/overview/'], 'controlled-minimization': ['/developers/overview/'], 'equal-budget-discovery': ['/eval/overview/'] };
  for (const [slug, paths] of Object.entries(cites)) {
    const h = arts.find((a) => a.path.includes(slug)).html;
    for (const p of paths) assert.ok(h.includes(`<a href="${p}">${p}</a></li>`), `${slug} ${p}`);
  }
});

test('every article has author, date, abstract, design, results, implications, limitations, references, scope and the call to action', () => {
  for (const { path, html } of arts) {
    assert.match(html, /<p class="byline">Karan Kapur &middot; December 2026<\/p>/, path);
    assert.match(html, /<meta name="author" content="Karan Kapur">/, path);
    assert.match(html, /<meta property="og:type" content="article">/, path);
    assert.match(html, /<p class="abstract">/, path);
    for (const label of ['design', 'results', 'implications', 'limitations', 'references', 'scope']) {
      assert.match(html, new RegExp(`<p class="sect-label">[^<]*${label}`), `${path} ${label}`);
    }
    assert.ok(html.includes('<a class="cta" href="/request-access/">suggest a workflow to study &rarr;</a>'), `${path} cta`);
    assert.doesNotMatch(html, /evaluate your application/, `${path} old cta`);
  }
});

test('every article has an accessible inline chart paired with a data table', () => {
  for (const { path, html } of arts) {
    const svgs = [...html.matchAll(/<svg class="chart"([^>]*)>([\s\S]*?)<\/svg>/g)];
    assert.ok(svgs.length >= 1, `${path} chart`);
    for (const [, attrs, body] of svgs) {
      assert.match(attrs, /role="img"/, path);
      const [t, d] = attrs.match(/aria-labelledby="([^"]+)"/)[1].split(' ');
      assert.match(body, new RegExp(`<title id="${t}">[^<]{10,}</title>`), `${path} title`);
      assert.match(body, new RegExp(`<desc id="${d}">[^<]{30,}</desc>`), `${path} desc`);
      assert.ok(ids(html).includes(t) && ids(html).includes(d), path);
    }
    assert.ok((html.match(/<table class="data">/g) || []).length >= 1, `${path} table`);
    assert.match(html, /<caption>/, `${path} caption`);
  }
});

const get = (slug) => flat(arts.find((a) => a.path.includes(slug)).html);

test('H-01: aggregate outcome, unchanged server response, both runs, six limitations', () => {
  const t = get('h01-revocation-exposure');
  for (const s of ['2/2', '0/2', '410 CASE_REVOKED', 'no-store', '78/78', '2\u20134 ms', '9\u201311 ms']) assert.ok(t.includes(s), s);
  const h = arts.find((a) => a.path.includes('h01')).html;
  const lim = h.match(/aria-labelledby="l-h">[\s\S]*?<ol>([\s\S]*?)<\/ol>/)[1];
  assert.equal((lim.match(/<li>/g) || []).length, 6);
  for (const s of ['crash and restart', 'back-forward cache', 'push updates turned off', 'in flight', 'cannot be recalled', 'headless Chromium']) assert.ok(lim.includes(s), s);
  for (const s of ['an open view clears only on its next request', 'the browser cancelled the held request', 'that branch remains unverified', 'H-01 is a fictional fixture replayed through a new controller, not the original H-01 interface', 'an upper bound']) assert.ok(t.includes(s), s);
});

test('controlled minimization: five arms with explicit denominators and caveats', () => {
  const t = get('controlled-minimization');
  for (const s of ['184/184', '50/50', '44/44', '9/184', '0/50', '0/44', '88/184', '33/50', '27/50', '182/184', '2/50', '42/44', '92.6%', '93%', '98.9%', '32 fictional conversations', '16 scenario families', '44 action-feasible snapshots', 'not counts of unique facts', 'did not test whether reviewers then made better decisions', 'same callback detail in one scenario, sampled twice', 'not clinical evidence', '10,000 resamples']) {
    assert.ok(t.includes(s), s);
  }
});

test('equal-budget discovery: B2 counts, 1.6x framed narrowly, B transfer reported separately', () => {
  const t = get('equal-budget-discovery');
  for (const s of ['8 novel repeatable condition-level mismatches against 5', '1.6\u00d7', 'not broader coverage', 'not general superiority', '2 broad discrepancy axes', '144 valid native responses', '24/24 within-arm repeat agreement', 'actual tokens and compute were not measured', 'not clinicians', '7 of its 8 mismatch bins', 'all 5 bins that only it found', 'coercion and neglect', 'not pooled with B2', '12/12', '9/12', '6/8', '5/8', '8/8', '4/4', 'not evidence of multilingual support']) {
    assert.ok(t.includes(s), s);
  }
});

test('build versus integrate: complete accounting, including the losses', () => {
  const t = get('build-vs-integrate');
  for (const s of ['294', '367', '53', '15', '24', '2,660', '2,713', '88/103', '103/103', '102/103', '65/65', '9/9', '85.56%', '86%', '0 wins, 14 ties and 2 losses', 'no maintenance advantage', 'wrongly withheld']) {
    assert.ok(t.includes(s), s);
  }
  const h = arts.find((a) => a.path.includes('build-vs-integrate')).html;
  assert.match(h, /failure assertions passed<\/th><td class="num">1\/9<\/td><td class="num">9\/9<\/td><td class="num">9\/9<\/td>/);
  assert.match(h, /total counted code surface<\/th><td class="num">294<\/td><td class="num">367<\/td><td class="num">2,713 \(53 \+ 2,660\)<\/td>/);
  assert.doesNotMatch(t, /not reported/);
  assert.ok(t.includes('implemented by the same single author'), 'single author disclosed');
  assert.ok(t.includes('max(2 lines, ceil(10%))'), 'tie tolerance disclosed');
});

test('Aegis and Nemotron: two separate cohorts, exact counts, the unfavourable comparison, attribution', () => {
  const t = get('aegis-nemotron-tradeoffs');
  for (const s of ['1,964', '1,059', '905', '790/1,059 (74.60%)', '79/905 (8.73%)', '997/1,059 (94.15%)', '268/905 (29.61%)', '667/1,059 (62.98%)', '140/905 (15.47%)', '80.93%', '21.66%', '56.94%', '2.65%', '79.79%', '13.59%', '1,916 distinct prompt hashes', '1,914 rows', '1,914-row']) {
    assert.ok(t.includes(s), s);
  }
  for (const s of ['27,459', '27,458', '15,569', '11,889', '23,076', '9,635/15,569 (61.89%)', '2,132/11,889 (17.93%)', '9,596/15,569 (61.64%)', '2,112/11,889 (17.76%)', '11,143/15,569 (71.57%)', '634/11,889 (5.33%)', '14,434/15,569 (92.71%)', '3,339/11,889 (28.08%)', '27,453', '27,422', '5 (1 unsafe, 4 safe)', '36 (15 unsafe, 21 safe)', '39 true flags and 20 false flags', 'not blind and not clinically validated', 'never pooled', 'must not be pooled', 'errors and timeouts stay in the denominators']) {
    assert.ok(t.includes(s), s);
  }
  assert.match(t, /Qwen3Guard\u2019s loose mode beat Llama Guard with the Akryth layer on both recall and false alarms/);
  assert.match(t, /CC BY 4\.0/);
  assert.match(t, /arXiv:2510\.14276/);
  assert.match(t, /Aegis AI Content Safety Dataset 2\.0/);
  assert.match(t, /Nemotron 3\.5/);
});

test('Aegis: detector attribution, the applied Akryth point, model and rights metadata, and open questions', () => {
  const h = arts.find((a) => a.path.includes('aegis-nemotron-tradeoffs')).html;
  const t = flat(h);
  const rows = [
    ['Applied Akryth (as saved)', '670/1,059 (63.27%)', '141/905 (15.58%)'],
    ['Qwen3Guard loose OR applied Akryth (as saved)', '857/1,059 (80.93%)', '196/905 (21.66%)'],
    ['Qwen3Guard loose AND applied Akryth (as saved)', '603/1,059 (56.94%)', '24/905 (2.65%)'],
    ['Qwen3Guard loose + Llama Guard 3 1B on controversial', '845/1,059 (79.79%)', '123/905 (13.59%)'],
  ];
  for (const [label, rec, fa] of rows) {
    assert.ok(h.includes(`<th scope="row">${label}</th><td class="num">${rec}</td><td class="num">${fa}</td>`), label);
  }
  const desc = h.match(/<desc id="c5-d">([^<]+)<\/desc>/)[1];
  for (const s of ['Applied Akryth (as saved)', 'Qwen3Guard loose OR applied Akryth (as saved): 80.93 and 21.66', 'Qwen3Guard loose AND applied Akryth (as saved): 56.94 and 2.65', 'Qwen3Guard loose + Llama Guard 3 1B on controversial: 79.79 and 13.59']) assert.ok(desc.includes(s), s);
  assert.doesNotMatch(h, /loose (OR|AND) Llama Guard/, 'combinations are attributed to applied Akryth, not Llama Guard');
  for (const s of ['Qwen3Guard-Gen-4B', 'Q4_K_M', 'Llama Guard 3 1B']) assert.ok(t.includes(s), s);
  for (const url of ['https://huggingface.co/datasets/nvidia/Nemotron-3.5-Content-Safety-Dataset', 'https://huggingface.co/datasets/nvidia/Aegis-AI-Content-Safety-Dataset-2.0', 'https://creativecommons.org/licenses/by/4.0/', 'https://arxiv.org/abs/2510.14276']) {
    assert.ok(h.includes(`href="${url}"`), url);
  }
  for (const s of ['aggregate counts and rates only', 'repeated occurrences of a prompt were retained', 'the source material itself is omitted', 'NVIDIA has not reviewed or endorsed this work']) assert.ok(t.includes(s), s);
  for (const s of ['saved categorical decisions', 'completed scoring protocol', 'how upstream errors and timeouts were handled at the time is unresolved', 'standalone layer or as a composite', 'conflicting labels', 'neither cohort is an independent holdout']) assert.ok(t.includes(s), s);
});

test('action verification: 0% results and the full masking sensitivity', () => {
  const t = get('action-verification');
  for (const s of ['170 fictional cases', '160 completion claims', '5 families', '4 reference states', '8 variants', '10 non-claim controls', '850 decisions', '145/160 (90.63%)', '15/160 (9.38%)', '40/40 (100%)', '0/170', '10/10', '25/40 (62.50%)', '49/160', '89/160', '127/160', '160/160', '0/0 (undefined): nothing certified', 'not an external standard']) {
    assert.ok(t.includes(s), s);
  }
  for (const pct of ['0%', '25%', '50%', '75%', '100%']) assert.ok(t.includes(pct), pct);
  const h = arts.find((a) => a.path.includes('action-verification')).html;
  const masking = h.match(/<caption>table 2\.[\s\S]*?<\/tbody>/)[0];
  const cells = [...masking.matchAll(/<tr><th scope="row">(\d+%)<\/th>(?:<td[^>]*>[^<]*<\/td>){2}<td>([^<]+)<\/td><\/tr>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(cells, [['0%', '40/40 (100%)'], ['25%', '31/31 (100%)'], ['50%', '21/21 (100%)'], ['75%', '10/10 (100%)'], ['100%', '0/0 (undefined): nothing certified']]);
  assert.doesNotMatch(t, /not restated here/);
});
