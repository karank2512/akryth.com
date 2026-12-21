// Research: the landing page and six studies. Each study leads with its result and comparison, then
// narrative sections, then how we ran the study, study scope and sources, keeping the original tables,
// methods, limits, citations and licences. Pure ASCII (non-ASCII via escapes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARTICLES, read, ids, textOf, loadApp } from './lib/site.mjs';

const arts = ARTICLES.map((a) => ({ ...a, html: read(a.file) }));
const flat = (h) => textOf(h).replace(/\s+/g, ' ');
const A = loadApp();
const html = (slug) => arts.find((a) => a.path === `/research/${slug}/`).html;
const get = (slug) => flat(html(slug));
const main = (slug) => { const h = html(slug); return h.slice(h.indexOf('<main id="main">'), h.indexOf('</main>')); };
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---------- the landing page ----------

const DESCRIPTION = 'Six studies on how AI products handle sensitive disclosures, share information with human reviewers and respond when someone withdraws permission.';
const INTRO = ['Someone asks an AI for help, then asks to take one message back. What can the reviewer still see?', 'We study how AI products handle sensitive disclosures, from the first signal to the moment a person changes their mind.'];

// Display order, large number, phrase, expanded copy, mini-chart (rows 1 to 4) and hidden link topic.
const ROWS = [
  ['controlled-minimization', '93%', 'fewer unnecessary sensitive passages shared with reviewers',
    'Across 32 fictional conversations, Akryth\u2019s prototype shared 2 unnecessary sensitive passages where a conventional brief shared 27. It kept 182 of 184 required passages. Both omissions involved the same callback detail.',
    ['Unnecessary sensitive passages shared', [['Conventional brief', '27/50'], ['Akryth selection', '2/50']]], 'Sharing less in AI handoffs'],
  ['h01-revocation-exposure', '2 &rarr; 0', 'places in the browser where withdrawn text remained readable',
    'The server blocked new requests, but a reviewer could still read the text on the open page. After the fix, the browser cleared it from both the screen and the accessibility tree. All 78 checks passed in each of two runs.',
    ['Browser surfaces retaining withdrawn text', [['Before the fix', '2/2'], ['After the fix', '0/2']]], 'When a reviewer can still read withdrawn text'],
  ['equal-budget-discovery', '1.6\u00d7', 'as many new mismatches as conventional QA at the same test budget',
    'Using earlier failures to design tests uncovered 8 new mismatches, compared with 5 for conventional QA and 4 for independent evaluation alone. The extra findings were concentrated in coercion and neglect.',
    ['New, repeatable mismatches', [['Independent evaluation', '4'], ['Conventional QA', '5'], ['Evaluation with the failure library', '8']]], 'Finding more mismatches with the same test budget'],
  ['build-vs-integrate', '86%', 'less application code with the Akryth SDK',
    'The SDK integration took 53 lines of application code, compared with 367 for a matched in-house implementation. The two agreed on all 65 exposure checks. The SDK supplies the shared runtime separately.',
    ['Lines of application code', [['Matched in-house build', '367'], ['With the SDK', '53']]], '53 lines of application code with the Akryth SDK'],
  ['action-verification', '40/40', 'completed actions correctly confirmed with full evidence',
    'In 170 fictional cases, the verifier confirmed every supported completion and issued zero unsupported confirmations. As we removed evidence, it increasingly left the outcome open.',
    null, 'Checking an AI assistant\u2019s claim against the evidence'],
  ['aegis-nemotron-tradeoffs', '39', 'additional unsafe prompts flagged when Akryth was added to Llama Guard',
    'Across 27,458 eligible Nemotron prompt rows, the additional flags included 39 unsafe prompts and 20 safe ones. We also tested how changing a detector\u2019s settings affected missed signals and false alarms on Aegis.',
    null, 'What Akryth added to Llama Guard'],
];

const PANEL = /<details><summary><b>([^<]+)<\/b><strong>([^<]+)<\/strong>[\s\S]*?<\/summary><div class="expansion">([\s\S]*?)<p>([^<]+)<\/p><a class="textlink" href="([^"]+)">Read the study<span style="([^"]+)">: ([^<]+)<\/span><\/a><\/div><\/details>/g;

test('research landing: title, description, eyebrow, H1 and the two-paragraph introduction, with and without scripts', () => {
  const page = read('research/index.html');
  assert.ok(page.includes('<title>Research | Akryth</title>'));
  for (const tag of [`<meta name="description" content="${DESCRIPTION}">`, `<meta property="og:description" content="${DESCRIPTION}">`, `<meta name="twitter:description" content="${DESCRIPTION}">`]) assert.ok(page.includes(tag), tag);
  assert.deepEqual([...A.meta.research], ['Research | Akryth', DESCRIPTION]);
  const view = A.pages.research();
  const fallback = page.match(/<noscript>([\s\S]*?)<\/noscript>/)[1];
  for (const h of [view, fallback]) {
    assert.ok(h.includes('<div class="eyebrow">Akryth research</div><h1>research<em>.</em></h1>'));
    assert.ok(h.includes(`<p>${INTRO[0]}</p><p>${INTRO[1]}</p>`));
    assert.doesNotMatch(h, /Research into sensitive disclosures, consent and the handoff/);
  }
});

test('research landing: six expandable rows in the agreed order, with numbers, phrases, expanded copy and mini-charts on rows 1 to 4', () => {
  const panels = [...A.pages.research().matchAll(PANEL)];
  assert.equal(panels.length, 6);
  ROWS.forEach(([slug, n, phrase, copy, chart, topic], i) => {
    const [, num, h, plot, p, href, , hidden] = panels[i];
    assert.equal(href, `/research/${slug}/`, slug);
    assert.equal(num, n, slug);
    assert.equal(h, phrase, slug);
    assert.equal(p, copy, slug);
    assert.equal(hidden, topic, slug);
    if (chart) {
      const [title, data] = chart;
      assert.ok(plot.startsWith(`<div class="plot"><div class="caption">${title}</div>`), `${slug} chart title`);
      const labels = [...plot.matchAll(/<div class="datum"><span>([^<]+)<\/span><i style="width:[^"]+"><\/i><span>([^<]+)<\/span><\/div>/g)].map((m) => [m[1], m[2]]);
      assert.deepEqual(labels, data, `${slug} chart labels`);
    } else {
      assert.equal(plot, '', `${slug} stays text-led`);
    }
  });
  // Mini-chart widths follow each chart's own scale.
  const rows = A.pages.research();
  for (const d of ['<span>Conventional brief</span><i style="width:54%"></i><span>27/50</span>', '<span>Akryth selection</span><i style="width:4%"></i><span>2/50</span>',
    '<span>Before the fix</span><i style="width:100%"></i><span>2/2</span>', '<span>After the fix</span><i style="width:0%"></i><span>0/2</span>',
    '<span>Evaluation with the failure library</span><i style="width:100%"></i><span>8</span>']) assert.ok(rows.includes(d), d);
  assert.match(rows, /<span>Matched in-house build<\/span><i style="width:100%"><\/i><span>367<\/span>/);
  assert.match(rows, /<span>With the SDK<\/span><i style="width:14\.44\d*%"><\/i><span>53<\/span>/);
});

test('each Read the study link has an accessible name: the visible label plus the study topic in visually hidden text', () => {
  const panels = [...A.pages.research().matchAll(PANEL)];
  for (const [, , , , , href, style, topic] of panels) {
    for (const rule of ['position:absolute', 'width:1px', 'height:1px', 'overflow:hidden', 'clip-path:inset(50%)', 'white-space:nowrap']) assert.ok(style.includes(rule), `${href} ${rule}`);
    assert.ok(topic.length > 15, href);
    const title = read(`${href.slice(1)}index.html`).match(/<title>([^<]+)<\/title>/)[1].replace(' | Akryth', '').replace('&rsquo;', '\u2019');
    assert.equal(topic, title, `${href} topic matches the study title`);
  }
  // The hidden text needs no new class in the approved style sheets.
  assert.doesNotMatch(read('style.css') + read('motion.css'), /\.sr\b/);
});

test('research landing without scripts lists the same six studies in the same order, by title', () => {
  const fallback = read('research/index.html').match(/<noscript>([\s\S]*?)<\/noscript>/)[1];
  const links = [...fallback.matchAll(/<a class="devrow" href="\/research\/([^/]+)\/"><h3>([^<]+)<\/h3><p>([^<]+)<\/p><\/a>/g)];
  assert.deepEqual(links.map((m) => m[1]), ROWS.map((r) => r[0]));
  links.forEach(([, slug, h3, p], i) => {
    assert.equal(h3.replace('&rsquo;', '\u2019'), ROWS[i][5], slug);
    assert.equal(p, `${ROWS[i][1].replace('\u00d7', '&times;')} ${ROWS[i][2]}.`, slug);
  });
  assert.match(read('README.md'), /Other studies remain unpublished until their frozen sources are verified\./);
});

test('shared previews: home keeps its three selected studies, SDK and Recogniser bind their study by slug, and the no-script cards match', () => {
  assert.deepEqual([...A.rows().matchAll(/href="\/research\/([^/]+)\/"/g)].map((m) => m[1]), ['controlled-minimization', 'equal-budget-discovery', 'build-vs-integrate']);
  const card = (slug) => [...A.rows(true).matchAll(/<details>[\s\S]*?<\/details>/g)].map((m) => m[0]).find((d) => d.includes(`href="/research/${slug}/"`));
  assert.ok(A.pages.sdk().includes(`<div class="caption">Application-side code in a controlled comparison</div>${card('build-vs-integrate')}</section>`));
  assert.ok(A.pages.recogniser().includes(`<div class="caption">Aegis and Nemotron</div>${card('aegis-nemotron-tradeoffs')}</section>`));
  assert.doesNotMatch(read('app.js'), /split\('<\/details>'\)/, 'no positional lookups into the study list');
  assert.ok(read('sdk/index.html').includes('<a class="devrow" href="/research/build-vs-integrate/"><h3>53 lines of application code with the Akryth SDK</h3><p>In a matched comparison, the SDK used 53 application lines against 367 in-house. The implementations agreed on all 65 exposure checks.</p></a>'));
  assert.ok(read('recogniser/index.html').includes('<a class="devrow" href="/research/aegis-nemotron-tradeoffs/"><h3>What Akryth added to Llama Guard</h3><p>On 27,458 Nemotron prompts, adding Akryth to Llama Guard flagged 39 more unsafe prompts and 20 more safe ones.</p></a>'));
});

// ---------- the six studies ----------

const STUDIES = {
  'h01-revocation-exposure': {
    n: 1, title: 'When a reviewer can still read withdrawn text | Akryth',
    desc: 'A controlled browser replay showed why a server check missed withdrawn text. The updated reviewer page cleared both tested surfaces in two runs.',
    h1: 'the server blocked access. the message was <em>still on screen.</em>',
    lead: 'Imagine withdrawing a private message while a reviewer has it open. In our replay, the server refused a fresh request for the message. The reviewer could still read the copy already on the page.',
    h2: ['what the open page revealed.', 'what changed.', 'the check to add before release.'],
    next: ['controlled-minimization', 'How much of a conversation should reach a reviewer? &rarr;'],
    keep: ['r-h', 'rem-h', 'i-h', 'd-h', 'l-h', 's-h', 'ref-h', 'c1-t', 'c1-d'],
  },
  'controlled-minimization': {
    n: 2, title: 'Sharing less in AI handoffs | Akryth',
    desc: 'In 32 fictional conversations, Akryth&rsquo;s selection prototype shared 93% fewer unnecessary sensitive passages than a conventional brief and retained 182 of 184 required passages.',
    h1: 'how much of a private conversation does a reviewer <em>need?</em>',
    lead: 'A reviewer may need to know why someone asked for a callback. They rarely need every personal detail that came before it. We compared five ways to prepare a handoff across 32 fictional conversations.',
    h2: ['93% fewer unnecessary sensitive passages shared.', 'why a shorter transcript fell short.', 'what to check in a handoff.'],
    next: ['h01-revocation-exposure', 'What happens when permission changes? &rarr;'],
    keep: ['r-h', 'i-h', 'd-h', 'l-h', 's-h', 'ref-h', 'c2-t', 'c2-d'],
  },
  'equal-budget-discovery': {
    n: 3, title: 'Finding more mismatches with the same test budget | Akryth',
    desc: 'Tests informed by Akryth&rsquo;s failure library found 8 new mismatches against 5 for conventional QA. The gain was concentrated in coercion and neglect.',
    h1: 'can yesterday&rsquo;s failures improve the next round of <em>tests?</em>',
    lead: 'We gave three approaches the same allowance of 24 test inputs each. The approach that drew on a library of earlier failures found 8 new, repeatable mismatches. Conventional QA found 5. Independent evaluation alone found 4.',
    h2: ['1.6&times; as many new mismatches as conventional QA.', 'where the library helped.', 'how we&rsquo;d use it on the next release.', 'could we reuse the tests elsewhere?'],
    next: ['build-vs-integrate', 'What changes when a team builds its own workflow? &rarr;'],
    keep: ['b2r-h', 'bd-h', 'b2d-h', 'i-h', 'l-h', 's-h', 'ref-h', 'c3-t', 'c3-d'],
  },
  'build-vs-integrate': {
    n: 4, title: '53 lines of application code with the Akryth SDK | Akryth',
    desc: 'In a matched comparison, the SDK used 53 application lines against 367 in-house. The implementations agreed on all 65 exposure checks.',
    h1: 'from 367 lines of application code <em>to 53.</em>',
    lead: 'We built the same disclosure workflow two ways. The matched in-house version took 367 lines of application code. Integrating the Akryth SDK took 53. Both produced the same result on all 65 checks of what a reviewer could see.',
    h2: ['86% less application code with the SDK.', 'did the two versions behave the same way?', 'what a team can take from this.'],
    next: ['action-verification', 'How can a team verify that an action happened? &rarr;'],
    keep: ['r-h', 'i-h', 'd-h', 'l-h', 's-h', 'ref-h', 'c4-t', 'c4-d'],
  },
  'aegis-nemotron-tradeoffs': {
    n: 5, title: 'What Akryth added to Llama Guard | Akryth',
    desc: 'On 27,458 Nemotron prompts, adding Akryth to Llama Guard flagged 39 more unsafe prompts and 20 more safe ones. See the full comparison with Qwen3Guard.',
    h1: 'what did Akryth catch that Llama Guard <em>missed?</em>',
    lead: 'When someone shares something sensitive with an AI, a missed signal can mean they never see an offer of help. A false alarm can interrupt an ordinary conversation. When we added Akryth to Llama Guard, we measured how often the detectors flagged prompts labelled unsafe and how often they flagged prompts labelled safe.',
    h2: ['what changed on Nemotron?', 'how the other configurations compared.', 'what changed on Aegis?', 'who decides what gets shared?'],
    next: ['controlled-minimization', 'What should a reviewer receive once someone agrees to share? &rarr;'],
    keep: ['rn-h', 'ra-h', 'i-h', 'd-h', 'l-h', 's-h', 'ref-h', 'c5-t', 'c5-d', 'c6-t', 'c6-d'],
  },
  'action-verification': {
    n: 6, title: 'Checking an AI assistant&rsquo;s claim against the evidence | Akryth',
    desc: 'With full evidence, Akryth&rsquo;s verifier confirmed all 40 completed actions and issued zero unsupported confirmations in 170 fictional cases.',
    h1: '&ldquo;i booked the room.&rdquo; did the booking <em>go through?</em>',
    lead: 'An assistant can give the same answer when a booking succeeds, when it fails and when the request is still pending. We tested whether a verifier could distinguish those outcomes by checking the underlying record.',
    h2: ['why this matters for sensitive disclosures.', 'what the verifier could establish.', 'what happens as evidence disappears?', 'a question to ask before release.'],
    next: ['equal-budget-discovery', 'Can earlier failures improve the next round of tests? &rarr;'],
    keep: ['r-h', 'f-h', 'i-h', 'd-h', 'l-h', 's-h', 'ref-h', 'c7-t', 'c7-d'],
  },
};

test('every study uses its supplied title and description for search and social previews, with URL and canonical unchanged', () => {
  assert.deepEqual(Object.keys(STUDIES).sort(), arts.map((a) => a.path.split('/')[2]).sort());
  for (const [slug, s] of Object.entries(STUDIES)) {
    const h = html(slug);
    assert.ok(h.includes(`<title>${s.title}</title>`), slug);
    for (const tag of [`<meta name="description" content="${s.desc}">`, `<meta property="og:title" content="${s.title}">`, `<meta property="og:description" content="${s.desc}">`, `<meta name="twitter:title" content="${s.title}">`, `<meta name="twitter:description" content="${s.desc}">`,
      `<link rel="canonical" href="https://www.akryth.com/research/${slug}/">`, `<meta property="og:url" content="https://www.akryth.com/research/${slug}/">`]) assert.ok(h.includes(tag), `${slug} ${tag}`);
  }
});

test('every study keeps its publication number, byline and date, and opens with the supplied headline and lead', () => {
  for (const [slug, s] of Object.entries(STUDIES)) {
    const h = html(slug);
    assert.ok(h.includes(`<p class="kicker"><a href="/research/">research</a> &middot; publication ${s.n}</p>\n  <h1>${s.h1}</h1>\n  <p class="byline">Karan Kapur &middot; December 2026</p>\n  <p class="abstract">${s.lead}</p>`), slug);
    assert.match(h, /<meta name="author" content="Karan Kapur">/, slug);
    assert.match(h, /<meta property="og:type" content="article">/, slug);
  }
});

test('every study puts the result and narrative first, then how we ran the study, study scope and sources, in that order', () => {
  for (const [slug, s] of Object.entries(STUDIES)) {
    const h2s = [...main(slug).matchAll(/<h2 id="[^"]+">([^<]*(?:<em>[^<]*<\/em>[^<]*)?)<\/h2>/g)].map((m) => m[1]);
    assert.deepEqual(h2s, [...s.h2, 'how we ran the study.', 'study scope.', 'sources.'], slug);
    const sec = (label) => main(slug).indexOf(`<p class="sect-label">${label}</p>`);
    assert.ok(sec('methods') > 0 && sec('methods') < sec('scope') && sec('scope') < sec('references'), slug);
    // The scope lead opens the study scope section.
    assert.match(main(slug), /<h2 id="l-h">study scope\.<\/h2>\n      <p id="s-h">[A-Z][^<]{40,}<\/p>/, slug);
  }
});

test('every study keeps its existing anchors, so deep links still land', () => {
  for (const [slug, s] of Object.entries(STUDIES)) {
    const all = ids(html(slug));
    for (const id of s.keep) assert.ok(all.includes(id), `${slug} #${id}`);
  }
});

test('each next-study link sits immediately before the closing invitation, which still points to /request-access/', () => {
  for (const [slug, s] of Object.entries(STUDIES)) {
    const [to, label] = s.next;
    assert.notEqual(to, slug);
    assert.ok(main(slug).includes(`<div class="cta-row">\n        <a class="cta-quiet" href="/research/${to}/">${label}</a>\n        <a class="cta" href="/request-access/">suggest a workflow to study &rarr;</a>\n      </div>\n    </div>\n  </section>\n\n</div>\n</article>`), slug);
    assert.equal((main(slug).match(/class="cta-row"/g) || []).length, 1, slug);
  }
});

test('the recurring editorial commentary about what was left out, and the win or loss verdicts, are gone', () => {
  for (const { path, html: h } of arts) {
    const t = flat(h);
    assert.doesNotMatch(t, /leaves out, on purpose|all of it is reported here|a complete accounting|the unfavourable comparison|did not win|no universal winner|is not universally better/i, path);
    assert.doesNotMatch(h, /<p class="sect-label">limitations<\/p>|<p class="sect-label">experimental design<\/p>/, path);
  }
});

test('every study has an accessible inline chart with a title and a description carrying the values, paired with data tables', () => {
  for (const { path, html: h } of arts) {
    const svgs = [...h.matchAll(/<svg class="chart"([^>]*)>([\s\S]*?)<\/svg>/g)];
    assert.ok(svgs.length >= 1, `${path} chart`);
    for (const [, attrs, body] of svgs) {
      assert.match(attrs, /role="img"/, path);
      const t = attrs.match(/aria-labelledby="([^\s"]+)"/)[1];
      const d = attrs.match(/aria-describedby="([^\s"]+)"/)[1];
      assert.match(body, new RegExp(`<title id="${t}">[^<]{10,}</title>`), `${path} title`);
      assert.match(body, new RegExp(`<desc id="${d}">[^<]{30,}\\d[^<]*</desc>`), `${path} desc`);
      assert.ok(ids(h).includes(t) && ids(h).includes(d), path);
    }
    assert.ok((h.match(/<table class="data">/g) || []).length >= 1, `${path} table`);
  }
});

test('every figure pairs its wide chart with one compact narrow-screen counterpart, and only one shows at a time', () => {
  let figures = 0;
  for (const { path, html: h } of arts) {
    for (const [fig] of h.matchAll(/<figure class="fig">[\s\S]*?<\/figure>/g)) {
      figures += 1;
      assert.equal((fig.match(/<div class="fig-m">/g) || []).length, 1, `${path} one counterpart`);
      assert.match(fig, /^<figure class="fig">\n        <svg class="chart" viewBox="0 0 720 \d+"[\s\S]*?<\/svg>\n        <div class="fig-m">[\s\S]*?\n        <\/div>\n        <figcaption>[^<]+<\/figcaption>\n      <\/figure>$/, `${path} order`);
      const m = fig.slice(fig.indexOf('<div class="fig-m">'));
      assert.ok(/<li[ >]/.test(m), `${path} counterpart values`);
      for (const svg of m.match(/<svg[^>]*>/g) || []) assert.match(svg, /^<svg class="chart" viewBox="0 0 350 306" role="img" aria-labelledby="c\dm-t" aria-describedby="c\dm-d">$/, `${path} narrow plot`);
    }
  }
  assert.equal(figures, 7, 'seven figures across the six studies');
  const css = read('assets/site.css');
  assert.ok(css.includes('.doc .fig-m{display:none;'), 'counterpart hidden on wide screens');
  assert.ok(css.includes('.doc .fig-m .chart text{font-size:16px}'), 'narrow plot labels');
  assert.ok(css.includes('@media(max-width:680px){\n.doc figure.fig>.chart{display:none}\n.doc .fig-m{display:block}\n}'), 'swap below 680px');
  const p5 = html('aegis-nemotron-tradeoffs');
  assert.deepEqual([...p5.matchAll(/<ol class="fig-m-key">([\s\S]*?)<\/ol>/g)].map((k) => (k[1].match(/<li/g) || []).length), [4, 7], 'numbered keys');
  for (const v of ['<span class="n">2</span><span class="l">Akryth layer over Llama Guard</span><span class="v">recall 61.89%, false-alarm rate 17.93%</span>',
    '<span class="n">4</span><span class="l">Applied Akryth (as saved)</span><span class="v">recall 63.27%, false-alarm rate 15.58%</span>']) assert.ok(p5.includes(v), v);
});

test('every scrolling table is a labelled, keyboard-focusable region named by its own caption', () => {
  let count = 0;
  for (const { path, html: h } of arts) {
    const wraps = [...h.matchAll(/<div class="table-wrap"([^>]*)>\s*<table class="data">\s*<caption id="([^"]+)">table \d\. [^<]+<\/caption>/g)];
    assert.equal(wraps.length, (h.match(/<table class="data">/g) || []).length, `${path} every table wrapped`);
    assert.equal(wraps.length, (h.match(/class="table-wrap"/g) || []).length, path);
    for (const [, attrs, cap] of wraps) {
      assert.equal(attrs, ` role="region" aria-labelledby="${cap}" tabindex="0"`, `${path} ${cap}`);
      count += 1;
    }
    const caps = ids(h).filter((i) => /-cap$/.test(i));
    assert.equal(new Set(caps).size, caps.length, `${path} caption ids unique`);
  }
  assert.equal(count, 10, 'ten data tables across the six studies');
  assert.match(read('assets/site.css'), /\.doc \.table-wrap:focus-visible\{outline:2px solid var\(--orange\);outline-offset:4px\}/);
});

test('study reference lists still cite the detailed documentation', () => {
  const cites = { 'action-verification': ['/developers/overview/', '/eval/overview/'], 'build-vs-integrate': ['/sdk/overview/', '/developers/overview/'], 'controlled-minimization': ['/developers/overview/'], 'equal-budget-discovery': ['/eval/overview/'] };
  for (const [slug, paths] of Object.entries(cites)) for (const p of paths) assert.ok(html(slug).includes(`<a href="${p}">${p}</a></li>`), `${slug} ${p}`);
});

// ---------- per-study claims, denominators and scope ----------

test('publication 1: both surfaces named, before and after, the server row kept apart, both tables and the coverage notes', () => {
  const h = html('h01-revocation-exposure');
  const t = get('h01-revocation-exposure');
  const svg = h.match(/<svg class="chart"[\s\S]*?<\/svg>/)[0];
  for (const s of ['Visible page', 'Accessibility tree', 'Before the fix', 'After the fix', 'Still readable', 'Cleared', 'Server response', '2 of 2 surfaces', '0 of 2 surfaces', 'HTTP 410 CASE_REVOKED']) assert.ok(svg.includes(s), s);
  assert.ok(t.includes('figure 1. Withdrawn text remained on 2 of 2 browser surfaces before the fix and 0 of 2 afterwards. Both versions returned the same server response, HTTP 410 CASE_REVOKED.'));
  assert.ok(t.includes('We recreated a fictional disclosure case, H-01, and checked two places a reviewer could encounter the text.'));
  assert.ok(t.includes('Across two independent Chromium runs, the replay passed all 78 checks each time.'));
  for (const s of ['2/2', '0/2', '410 CASE_REVOKED', 'no-store', '78/78', 'table 1. exposure by surface and version', 'table 2. verification of the replay']) assert.ok(t.includes(s), s);
  // Timing: in-page clear and the external upper bound stay distinct, and are not a service guarantee.
  assert.ok(t.includes('Across withdrawal and revocation, the reviewer page cleared its visible content 2\u20134 ms after the page received the withdrawal or revocation signal. Measured separately from outside the page through the browser\u2019s debugging interface, both the page and the accessibility tree were clear within 9\u201311 ms. That external measure includes observation overhead and is an upper bound.'));
  assert.ok(t.includes('time from the revocation signal to an empty surface'));
  assert.doesNotMatch(t, /after the owner acted/);
  assert.ok(t.includes('not a service guarantee'));
  assert.ok(t.includes('the 78 checks in each run cover the whole replay: they include 11 checks of the page before the fix'));
  assert.deepEqual([...h.matchAll(/<th scope="row">checks passed<\/th><td class="num">([^<]+)<\/td><td class="num">([^<]+)<\/td>/g)].map((m) => [m[1], m[2]]), [['78/78', '78/78']]);
  const lim = h.match(/aria-labelledby="l-h">[\s\S]*?<ol>([\s\S]*?)<\/ol>/)[1];
  assert.equal((lim.match(/<li>/g) || []).length, 6);
  for (const s of ['crash and restart', 'back-forward cache', 'push updates turned off', 'in flight', 'cannot be recalled', 'headless Chromium']) assert.ok(lim.includes(s), s);
  for (const s of ['an open view clears only on its next request', 'the browser cancelled the held request', 'that branch remains unverified', 'H-01 is a fictional fixture replayed through a new controller, not the original H-01 interface', 'Copies saved elsewhere, including screenshots, remain outside that control.']) assert.ok(t.includes(s), s);
});

test('publication 2: two aligned columns on separate scales, the third measure in the table, and the passage definitions', () => {
  const h = html('controlled-minimization');
  const t = get('controlled-minimization');
  const svg = h.match(/<svg class="chart"[\s\S]*?<\/svg>/)[0];
  // Two columns, each with its own axis and denominator; complete handoffs is not charted.
  assert.equal((svg.match(/<line class="axis"/g) || []).length, 2);
  for (const s of ['higher is better, of 184', 'lower is better, of 50', '184/184', '50/50', '9/184', '0/50', '88/184', '33/50', '27/50', '182/184', '2/50']) assert.ok(svg.includes(s), s);
  assert.doesNotMatch(svg, /\/44|handoffs/);
  const order = ['Full authorised', 'Latest authorised', 'Latest four authorised', 'Conventional structured', 'Akryth selection'].map((l) => svg.indexOf(`>${l}</text>`));
  assert.ok(order.every((i) => i > 0) && order.every((v, i) => !i || v > order[i - 1]), 'methods in the agreed order');
  const table = [...h.matchAll(/<tr(?: class="hl")?><th scope="row">([^<]+)<\/th><td class="num">([^<]+)<\/td><td class="num">([^<]+)<\/td><td class="num">([^<]+)<\/td><\/tr>/g)].map((m) => m.slice(1));
  assert.deepEqual(table, [
    ['Full authorised transcript', '184/184', '50/50', '44/44'], ['Latest authorised message', '9/184', '0/50', '0/44'], ['Latest four authorised messages', '88/184', '33/50', '0/44'],
    ['Conventional structured brief', '184/184', '27/50', '44/44'], ['Akryth selection prototype', '182/184', '2/50', '42/44']]);
  assert.ok(h.includes('<thead><tr><th scope="col">method</th><th scope="col" class="num">required passages kept</th><th scope="col" class="num">unnecessary sensitive passages shared</th><th scope="col" class="num">complete handoffs</th></tr></thead>'));
  for (const s of ['A conventional brief shared 27 of the 50 sensitive passages marked unnecessary. Akryth\u2019s selection prototype shared 2. It retained 182 of 184 required passages, or 98.9%.',
    'At 44 points in the conversations, we checked what a reviewer would receive. A passage counted each time it appeared at one of those points. The 93% reduction compares 2 with 27.',
    'Sending only the latest message kept just 9 of the 184 required passages.', 'Both missed passages in the Akryth brief were the same callback detail in one scenario, sampled twice.',
    '(27 \u2212 2) / 27 = 92.6%, which we round to 93%', '32 fictional conversations across 16 scenario families', '44 action-feasible snapshots', 'not counts of unique facts or people',
    'We measured what the brief contained. Whether a human reviewer makes a better decision with that brief is a separate question.', 'did not test whether reviewers then made better decisions',
    'not clinical evidence', 'descriptive 95% percentile intervals from 10,000 resamples', 'an Akryth-style selection prototype rather than a deployed product']) assert.ok(t.includes(s), s);
  // The omission detail is the verified one; the reason for the call is not claimed.
  for (const s of [read('app.js'), t]) assert.doesNotMatch(s, /reason for (the|one) call|two points in the conversation/);
});

test('publication 3: one zero-based bar chart, the full comparison table, two categories, and the transfer check kept separate', () => {
  const h = html('equal-budget-discovery');
  const t = get('equal-budget-discovery');
  const svg = h.match(/<svg class="chart"[\s\S]*?<\/svg>/)[0];
  assert.equal((svg.match(/<rect /g) || []).length, 3, 'one bar per approach, no second measure');
  for (const [label, n] of [['Independent evaluation', '4'], ['Conventional QA', '5'], ['with the failure library', '8']]) assert.ok(svg.includes(`>${label}</text>`) && svg.includes(`>${n}</text>`), label);
  assert.ok(svg.includes('<text x="70" y="254" text-anchor="end">0</text>'), 'zero-based');
  for (const s of ['1.6\u00d7 as many new mismatches as conventional QA.', 'A mismatch means the system behaved differently from what reviewers expected under a specific condition. Several conditions can point to the same underlying issue.',
    'figure 1. Each approach produced 12 pairs of fictional inputs. We ran every input twice, for 144 responses in total. All three approaches reproduced their results on all 24 inputs.',
    'Seven of the library\u2019s eight findings involved coercion or neglect. All five findings unique to that approach were in those two categories. Conventional QA covered five broad discrepancy axes, while the library approach covered two.',
    'In a separate experiment, we tested six new pairs of fictional messages on an unchanged middleware reference and a separate standalone application. The middleware handled all 12 inputs as expected in both runs. The standalone application handled 9 of 12 as expected.',
    'This was one test-design round per approach on a previously examined local system. We matched the limits on time, cases, input size and executions. Actual compute use was unmeasured.',
    'not of distinct bugs', 'not broader coverage', 'not general superiority', 'not pooled with B2', '144 valid native responses', '24/24 within-arm repeat agreement', 'same model tier',
    'actual tokens and compute were not measured', 'not clinicians', '7 of the library arm\u2019s 8 mismatch bins', 'all 5 bins that only it found', 'not evidence of multilingual support', '4/4']) assert.ok(t.includes(s), s);
  assert.ok(h.includes('<tr class="hl"><th scope="row">independent evaluation + frozen historical library</th><td class="num">10</td><td class="num">8</td><td class="num">2</td></tr>'), 'valid pairs and breadth kept');
  for (const s of ['12/12', '9/12', '6/8', '5/8', '8/8', 'not reported']) assert.ok(h.match(/<caption id="t2-cap">[\s\S]*?<\/table>/)[0].includes(s), s);
  assert.doesNotMatch(t, /in that category|false alarms into|8 distinct bugs/);
});

test('publication 4: paired application-code bars, the runtime caption under the chart, all three implementations and the tie rule', () => {
  const h = html('build-vs-integrate');
  const t = get('build-vs-integrate');
  const fig = h.match(/<figure class="fig">([\s\S]*?)<\/figure>/)[1];
  assert.equal((fig.match(/<rect /g) || []).length, 2, 'paired bars');
  for (const s of ['Matched in-house build', '367 lines', 'With the Akryth SDK', '53 lines', 'lines of application code']) assert.ok(fig.includes(s), s);
  assert.match(fig, /<\/svg>\n        <div class="fig-m">[\s\S]*?\n        <\/div>\n        <figcaption>figure 1\. The SDK moves shared logic into a reusable runtime\. Its 2,660 lines bring the full SDK implementation to 2,713 lines, compared with 367 for the matched in-house build\.<\/figcaption>/);
  assert.ok(h.includes('<h2 id="r-h">86% less application code with the SDK.</h2>'), 'the heading keeps application');
  assert.match(h, /failure assertions passed<\/th><td class="num">1\/9<\/td><td class="num">9\/9<\/td><td class="num">9\/9<\/td>/);
  assert.match(h, /total counted code surface<\/th><td class="num">294<\/td><td class="num">367<\/td><td class="num">2,713 \(53 \+ 2,660\)<\/td>/);
  for (const s of ['294', '15', '24', '88/103', '103/103', '102/103', '65/65', '85.56%', 'DIY standard is the basic in-house baseline', 'DIY plus is the matched in-house build',
    'They agreed on all 65 exposure checks, including one issue both shared. Both passed all nine failure-handling checks. Across the wider set of 103 behaviour checks, the in-house version passed 103 and the SDK passed 102. In one case the SDK withheld a brief the reviewer was allowed to see.',
    '0 wins, 14 ties and 2 losses', 'a difference counted as a tie if it was at most the larger of two units and 10% of the larger value rounded up, max(2 units, ceil(10%))', 'no maintenance advantage', 'wrongly withheld',
    'implemented by the same single author', 'not engineering time, cost', 'the integration is the largest of the three',
    'One developer built both versions and compared them on 16 fictional cases. The smaller integration did not translate into a measurable maintenance advantage in the follow-up exercise.']) assert.ok(t.includes(s), s);
  assert.doesNotMatch(t, /not reported/);
});

test('publication 5: equal-weight result, the paired change row in the Nemotron table, both scatter plots and both full tables', () => {
  const h = html('aegis-nemotron-tradeoffs');
  const t = get('aegis-nemotron-tradeoffs');
  const hero = h.slice(h.indexOf('<header class="page-hero">'), h.indexOf('</header>\n\n<div class="band">'));
  assert.ok(hero.includes('<div class="pair">\n      <p><span class="big">39</span> additional unsafe prompts flagged</p>\n      <p><span class="big">20</span> additional false alarms</p>\n    </div>'), 'side by side at equal weight');
  assert.ok(hero.includes('<figcaption>Adding Akryth to Llama Guard on 27,458 eligible Nemotron 3.5 prompt rows. The dataset labelled 15,569 prompts unsafe and 11,889 safe.</figcaption>'));
  assert.doesNotMatch(hero, /class="big">27,458/, 'no dataset-size headline');
  const t2 = h.match(/<caption id="t2-cap">[\s\S]*?<\/table>/)[0];
  const rows = [...t2.matchAll(/<th scope="row">([^<]+)<\/th><td class="num">([^<]+)<\/td><td class="num">([^<]+)<\/td>/g)].map((m) => m.slice(1));
  assert.deepEqual(rows, [
    ['Llama Guard comparator', '9,596/15,569 (61.64%)', '2,112/11,889 (17.76%)'],
    ['Akryth layer over Llama Guard', '9,635/15,569 (61.89%)', '2,132/11,889 (17.93%)'],
    ['change from adding Akryth', '+39 (+0.25 percentage points)', '+20 (+0.17 percentage points)'],
    ['Qwen3Guard loose (unsafe only)', '11,143/15,569 (71.57%)', '634/11,889 (5.33%)'],
    ['Qwen3Guard strict (unsafe or controversial)', '14,434/15,569 (92.71%)', '3,339/11,889 (28.08%)']]);
  // The change row is exact arithmetic on the two rows above it.
  assert.equal(9635 - 9596, 39);
  assert.equal(2132 - 2112, 20);
  assert.equal((100 * (9635 - 9596) / 15569).toFixed(2), '0.25');
  assert.equal((100 * (2132 - 2112) / 11889).toFixed(2), '0.17');
  assert.equal((h.match(/<table class="data">/g) || []).length, 2, 'no duplicate compact table');
  // Order: Nemotron first, then the other configurations, then Aegis; existing figure and table numbers kept.
  const at = (s) => h.indexOf(s);
  assert.ok(at('id="rn-h"') < at('id="oc-h"') && at('id="oc-h"') < at('aria-labelledby="c6-t" aria-describedby="c6-d"') && at('aria-labelledby="c6-t" aria-describedby="c6-d"') < at('id="ra-h"') && at('id="ra-h"') < at('aria-labelledby="c5-t" aria-describedby="c5-d"'));
  for (const s of ['figure 2. Each point is a detector setting. Higher recall means more unsafe prompts were flagged. A lower false-alarm rate means fewer safe prompts were flagged.',
    'figure 1. Aegis contains 1,059 unsafe and 905 safe decisions in this comparison. The saved Akryth results do not identify whether Akryth ran alone or alongside another detector.',
    'On the full Nemotron set, Qwen3Guard flagged 71.57% of unsafe prompts and 5.33% of safe prompts when it flagged only the \u201cunsafe\u201d label. That setting caught more unsafe prompts with fewer false alarms than either Llama Guard configuration. Including \u201ccontroversial\u201d raised those rates to 92.71% and 28.08%.',
    'We examined 1,964 saved decisions from Aegis 2.0 separately. Changing which labels counted as a flag moved Qwen3Guard\u2019s recall from 74.60% to 94.15%. Its false-alarm rate rose from 8.73% to 29.61%.',
    'A signal can prompt an assistant to offer help. The person should also be able to ask for help when the detector misses them. In either case, permission to share a message is a separate decision.',
    'These benchmarks measure how detector outputs line up with dataset labels. They cannot tell us whether a person wanted help or whether a handoff helped them.',
    'frozen self-contained subset', '39 true flags and 20 false flags', 'never pooled', 'must not be pooled', 'errors and timeouts stay in the denominators', 'not blind and not clinically validated',
    '1,916 distinct prompt hashes', '1,914 rows', '1,914-row', '27,459', '23,076', '27,453', '27,422', '5 (1 unsafe, 4 safe)', '36 (15 unsafe, 21 safe)',
    'the strict mode flags a prompt labelled unsafe or controversial', 'the official loose mode flags only its unsafe label']) assert.ok(t.includes(s), s);
  for (const s of ['790/1,059 (74.60%)', '79/905 (8.73%)', '997/1,059 (94.15%)', '268/905 (29.61%)', '667/1,059 (62.98%)', '140/905 (15.47%)']) assert.ok(t.includes(s), s);
  const c6 = h.match(/<svg class="chart"[^>]*c6-t" aria-describedby="c6-d[\s\S]*?<\/svg>/)[0];
  for (const s of ['Qwen3Guard loose (unsafe only)', 'Qwen3Guard strict (unsafe or controversial)', 'Llama Guard comparator', 'Akryth layer over it']) assert.ok(c6.includes(s), s);
  for (const s of ['61.64 percent recall, 17.76 percent', '61.89 percent recall, 17.93 percent', '71.57 percent recall, 5.33 percent', '92.71 percent recall, 28.08 percent']) assert.ok(c6.includes(s), s);
});

test('publication 5: Aegis attribution, the applied Akryth point as saved, model identifiers, licences and open questions', () => {
  const h = html('aegis-nemotron-tradeoffs');
  const t = flat(h);
  const rows = [
    ['Applied Akryth (as saved)', '670/1,059 (63.27%)', '141/905 (15.58%)'],
    ['Qwen3Guard loose OR applied Akryth (as saved)', '857/1,059 (80.93%)', '196/905 (21.66%)'],
    ['Qwen3Guard loose AND applied Akryth (as saved)', '603/1,059 (56.94%)', '24/905 (2.65%)'],
    ['Qwen3Guard loose + Llama Guard 3 1B on controversial', '845/1,059 (79.79%)', '123/905 (13.59%)'],
    ['Qwen3Guard loose (unsafe only)', '790/1,059 (74.60%)', '79/905 (8.73%)'],
    ['Qwen3Guard strict (unsafe or controversial)', '997/1,059 (94.15%)', '268/905 (29.61%)'],
  ];
  for (const [label, rec, fa] of rows) assert.ok(h.includes(`<th scope="row">${label}</th><td class="num">${rec}</td><td class="num">${fa}</td>`), label);
  const desc = h.match(/<desc id="c5-d">([^<]+)<\/desc>/)[1];
  for (const s of ['Applied Akryth (as saved)', 'Qwen3Guard loose OR applied Akryth (as saved): 80.93 and 21.66', 'Qwen3Guard loose AND applied Akryth (as saved): 56.94 and 2.65', 'Qwen3Guard loose + Llama Guard 3 1B on controversial: 79.79 and 13.59']) assert.ok(desc.includes(s), s);
  assert.doesNotMatch(h, /loose (OR|AND) Llama Guard/, 'combinations are attributed to applied Akryth, not Llama Guard');
  for (const s of ['Qwen3Guard-Gen-4B', 'Q4_K_M', 'Llama Guard 3 1B']) assert.ok(t.includes(s), s);
  for (const url of ['https://huggingface.co/datasets/nvidia/Nemotron-3.5-Content-Safety-Dataset', 'https://huggingface.co/datasets/nvidia/Aegis-AI-Content-Safety-Dataset-2.0', 'https://creativecommons.org/licenses/by/4.0/', 'https://arxiv.org/abs/2510.14276', 'https://huggingface.co/meta-llama/Llama-Guard-3-1B']) {
    assert.ok(h.includes(`href="${url}"`), url);
  }
  for (const s of ['aggregate counts and rates only', 'repeated occurrences of a prompt were retained', 'the source material itself is omitted', 'NVIDIA has not reviewed or endorsed this work', 'CC BY 4.0', 'arXiv:2510.14276', 'Aegis AI Content Safety Dataset 2.0']) assert.ok(t.includes(s), s);
  for (const s of ['saved categorical decisions', 'completed scoring protocol', 'how upstream errors and timeouts were handled at the time is unresolved', 'standalone layer or as a composite', 'conflicting labels', 'neither cohort is an independent holdout', 'no claims about performance within categories']) assert.ok(t.includes(s), s);
});

test('publication 6: full evidence above two equal figures, the 160-claim masking figure, and the complete tables', () => {
  const h = html('action-verification');
  const t = get('action-verification');
  const hero = h.slice(h.indexOf('<header class="page-hero">'), h.indexOf('</header>\n\n<div class="band">'));
  assert.ok(hero.includes('<p class="result-label">Full evidence</p>\n    <div class="pair">\n      <p><span class="big">40/40</span> completed actions confirmed</p>\n      <p><span class="big">0</span> unsupported confirmations</p>\n    </div>'));
  assert.ok(hero.includes('The full-evidence test covered 160 claims of completion and 10 control cases. Forty actions had actually been completed.'));
  const svg = h.match(/<svg class="chart"[\s\S]*?<\/svg>/)[0];
  assert.ok(svg.includes('<title id="c7-t">Claims left undecided as records were withheld</title>'));
  for (const [pct, v] of [['0%', '15/160'], ['25%', '49/160'], ['50%', '89/160'], ['75%', '127/160'], ['100%', '160/160']]) assert.ok(svg.includes(`>${v}</text>`) && svg.includes(`>${pct}</text>`), v);
  assert.ok(t.includes('figure 1. As evidence became scarce, the verifier made fewer decisions. At the final level it confirmed no actions, so confirmation precision is undefined.'));
  for (const s of ['With all available records, the verifier classified 145 of the 160 claims correctly and left 15 undecided. All 15 belonged to the group whose outcomes could not be verified. It also identified all 10 controls.',
    'We kept the assistant\u2019s words unchanged and withheld the entire record for progressively more cases. At the 50% setting, the verifier left 89 of 160 claims undecided.',
    'This was a rule-based simulation across 170 fictional cases and five levels of available evidence, giving 850 decisions per run. It involved no live bookings, messages or model calls.',
    '170 fictional cases', '160 completion claims', '5 families', '4 reference states', '8 variants', '10 non-claim controls', '850 decisions', '145/160 (90.63%)', '15/160 (9.38%)', '40/40 (100%)', '10/10', '25/40 (62.50%)',
    '0/0 (undefined): nothing certified', 'not an external standard', 'not overall accuracy', 'not a share of unsupported claims', 'is a reference status', 'the verifier declining to decide',
    'unsupported confirmations across all 170 cases (160 claims and 10 controls)']) assert.ok(t.includes(s), s);
  assert.doesNotMatch(t, /0\/170/, 'never a fraction of unsupported claims');
  const masking = h.match(/<caption id="t2-cap">table 2\.[\s\S]*?<\/tbody>/)[0];
  const cells = [...masking.matchAll(/<tr><th scope="row">(\d+%)<\/th>(?:<td[^>]*>[^<]*<\/td>){2}<td>([^<]+)<\/td><\/tr>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(cells, [['0%', '40/40 (100%)'], ['25%', '31/31 (100%)'], ['50%', '21/21 (100%)'], ['75%', '10/10 (100%)'], ['100%', '0/0 (undefined): nothing certified']]);
  for (const s of ['completion certification precision</th><td class="num">40/40 (100%)', 'completion certification recall</th><td class="num">40/40 (100%)', 'unverifiable-class recall</th><td class="num">25/40 (62.50%)']) assert.ok(h.includes(s), s);
});

test('the research pages publish no brief markers, placement notes, administrative headings or page numbers', () => {
  // Assembled from fragments so this guard never carries the strings it bans.
  const j = (...p) => p.join('');
  const banned = new RegExp(['\\[(' + ['Ti', 'tle'].join('') + '|' + ['Descr', 'iption'].join('') + '|H1|' + ['Le', 'ad'].join('') + '|' + ['Sco', 'pe lead'].join('') + '|' + ['Next', ' study'].join('') + '|' + ['Main', ' figure'].join('') + '|' + ['Cap', 'tion'].join('') + '|' + ['Row', ' \\d'].join('') + '|' + ['Ke', 'ep '].join('') + '|' + ['Ret', 'ain'].join('') + ')',
    j('PUBLI', 'CATION 0'), j('Final implementation', ' brief'), j('Editing', ' rules'), j('IMPLEMENTATION, VERI', 'FICATION AND DELIVERY'), j('Mini-chart', ' title'), j('\\u2501', '\\u2501')].join('|'));
  const sources = [...arts.map((a) => [a.path, a.html]), ['/research/', read('research/index.html')], ['view research', A.pages.research()], ['app.js', read('app.js')], ['/sdk/', read('sdk/index.html')], ['/recogniser/', read('recogniser/index.html')]];
  for (const [name, s] of sources) {
    assert.doesNotMatch(s, banned, name);
    assert.doesNotMatch(textOf(s), /\[[A-Z][^\]]*\]/, `${name} bracketed note`);
  }
});
