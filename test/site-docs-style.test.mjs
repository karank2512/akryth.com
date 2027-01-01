// The twelve retained detail pages (four overviews, six research articles, privacy and terms) use the
// approved shell: the approved header, footer and typefaces from style.css, the final approved tokens
// and header values from motion.css restated in assets/site.css with the companion long-form styles,
// and the small-screen menu and compact header in assets/site.js. The approved routes never load
// either companion file. Pure ASCII.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, APPROVED_SHA256, read, exists, listFiles, htmlFiles, pngSize, DOC_PAGES, APP_PAGES, approvedHeader, APPROVED_FOOTER } from './lib/site.mjs';

const css = read('assets/site.css');
const js = read('assets/site.js');
const style = read('style.css');
const motion = read('motion.css');
const sha = (s) => createHash('sha256').update(s).digest('hex');

// ---------- approved files and preserved content ----------

test('the nine approved verbatim files are byte-identical to the approved handoff', () => {
  assert.equal(Object.keys(APPROVED_SHA256).length, 9);
  for (const [f, h] of Object.entries(APPROVED_SHA256)) assert.equal(sha(readFileSync(join(ROOT, f))), h, f);
});

// The long-form content of each page (everything inside <main id="main">) is pinned, so the move to
// the approved shell cannot alter any text, figure, denominator, chart, table, method, limitation,
// citation, legal sentence or link.
// The six research articles are pinned at their December 2026 editorial update (see
// site-research.test.mjs for the copy, order, denominators and scope each one must carry, and for
// the compact narrow-screen counterpart under each figure). The Eval overview is pinned at the First
// Comparison sample report (site-playground.test.mjs checks its verdicts against the scorer). The
// other overviews, privacy and terms are unchanged.
const MAIN_SHA256 = {
  '/research/h01-revocation-exposure/': '799aeb8064e8f6788173d1a0cb4a5b4ff00e60f22a7a6e4c44f58ed7ae0df3dd',
  '/research/controlled-minimization/': 'bb0e40915b32b369fc1e1d9970b9d259ab1feb92ab1b2e9db6eeb609a1ae1860',
  '/research/equal-budget-discovery/': '3225207482ca791df96c33c58fdc32fa72400cbf7d019c1c56df9a4217ca2ea5',
  '/research/build-vs-integrate/': '331c09ba06d0e2cd44449cf466e013e06883d8ecf88bea436aab5cc62325abdf',
  '/research/aegis-nemotron-tradeoffs/': 'ab0e166d957ccbf28fe563d577af9bf02135a1d83164bfd04adfef124cf93be4',
  '/research/action-verification/': '70a595d93e80d3391f4ca82ad01f0b5693bb03e22ae125ccd6ae12c2c723ad41',
  '/developers/overview/': '574127484dfc6e026b189ebb3217b01d50ae30fac61412aaa309086c6a441b89',
  '/eval/overview/': '65801aa86b10a41768c7b15b91e6f812ff3365da9de1e51bcc477c80ef622795',
  '/sdk/overview/': '003ac60381d0a8ca99ae94afede4cbdd93d001b922066941f905c96a3a8e9e77',
  '/recogniser/overview/': 'f9e789a2177e0f4ec05782d5402aaf6df6ce78fc3565f72102cf7d0b8700b35a',
  '/privacy/': '77c68cb471a2a6651c6d8304c8838c3ab11c27d1c98deaf46dae13418885f448',
  '/terms/': 'fb70583c1d316394aa0ccc0fcf5c39579177ccfa7c1483bad9a961d98f10a6b1',
};

test('the content of every detail page is byte-identical to the reviewed text', () => {
  assert.deepEqual(DOC_PAGES.map((p) => p.path).sort(), Object.keys(MAIN_SHA256).sort());
  for (const { path, file } of DOC_PAGES) {
    const html = read(file);
    const i = html.indexOf('<main id="main">') + '<main id="main">'.length;
    assert.equal(sha(html.slice(i, html.indexOf('</main>'))), MAIN_SHA256[path], path);
  }
});

// ---------- the approved shell on every detail page ----------

test('every detail page loads the approved styles first, then the companion styles and script', () => {
  for (const { path, file, active } of DOC_PAGES) {
    const html = read(file);
    const head = html.slice(0, html.indexOf('</head>'));
    // The browser chrome colour is the approved navy these pages now paint (--navy:#0d1319 from motion.css).
    assert.ok(head.includes('<meta name="theme-color" content="#0d1319">'), `${path} theme colour`);
    assert.ok(html.includes('<link rel="icon" href="/favicon.svg" type="image/svg+xml">\n<link rel="preload" href="/cormorant-garamond/CormorantGaramond_400Regular.ttf" as="font" crossorigin>\n<link rel="stylesheet" href="/style.css">\n<link rel="stylesheet" href="/assets/site.css">\n</head>'), `${path} head order`);
    assert.deepEqual([...head.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => m[1]), ['/style.css', '/assets/site.css'], path);
    assert.doesNotMatch(html, /motion\.(css|js)|\/app\.js/, `${path} loads none of the app route files`);
    assert.deepEqual([...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]), ['<script src="/assets/site.js" defer>'], path);
    assert.ok(html.includes(`<body class="doc">\n<a class="skip" href="#main">Skip to content</a>\n${approvedHeader(active)}<main id="main">`), `${path} header`);
    assert.ok(html.endsWith(`</main>\n${APPROVED_FOOTER}<script src="/assets/site.js" defer></script>\n</body>\n</html>\n`), `${path} footer`);
  }
  for (const { path, file } of APP_PAGES) assert.doesNotMatch(read(file), /assets\/site\.(css|js)|class="doc"/, path);
});

test('the retired serif, the blue mist and the old header and footer are gone', () => {
  assert.equal(exists('fonts'), false, 'fonts/ removed');
  // Assembled from fragments so the guard does not itself carry the retired face's name.
  const retired = new RegExp([['EB', ' ?Gara', 'mond'].join(''), '\\/fonts\\/', '#0a0d17'].join('|'));
  for (const f of listFiles().filter((x) => !x.startsWith('test/') && /\.(html|css|js|json|md|txt|xml)$/.test(x))) {
    assert.doesNotMatch(read(f), retired, f);
  }
  assert.doesNotMatch(css, /@font-face|body::before|\.site-head|\.wordmark|\.site-nav|\.site-foot|\.foot\b|\.nav-cta/);
  for (const f of htmlFiles()) assert.doesNotMatch(read(f), /class="(site-head|site-nav|site-foot|foot|wordmark|nav-cta)"/, f);
});

// ---------- assets/site.css ----------

// Flatten the style sheet into [selector, declarations] pairs, looking inside @media blocks.
function rules(src) {
  const out = [];
  const s = src.replace(/\/\*[\s\S]*?\*\//g, '');
  let i = 0;
  while (i < s.length) {
    const open = s.indexOf('{', i);
    if (open < 0) break;
    const sel = s.slice(i, open).trim();
    if (sel.startsWith('@')) {
      let depth = 1, j = open + 1;
      while (depth) { if (s[j] === '{') depth += 1; else if (s[j] === '}') depth -= 1; j += 1; }
      out.push(...rules(s.slice(open + 1, j - 1)).map(([a, b]) => [a, b, sel]));
      i = j;
    } else {
      const close = s.indexOf('}', open);
      out.push([sel, s.slice(open + 1, close)]);
      i = close + 1;
    }
  }
  return out;
}
const R = rules(css);

test('every companion rule is scoped to body.doc, so nothing reaches the approved routes', () => {
  assert.ok(R.length > 100);
  // The one exception is the page ground, set on the root of a body.doc page only.
  for (const [sel] of R) for (const one of sel.split(/,(?![^(]*\))/)) if (one.trim() !== ':root:has(>body.doc)') assert.match(one.trim(), /^\.doc(\s|$|\.|:|>)/, one);
  assert.deepEqual(R.filter(([s]) => s.startsWith(':root')).map(([s, d]) => [s, d]), [[':root:has(>body.doc)', 'background:#0d1319;scroll-padding-top:64px']]);
});

const TOKENS = '--navy:#0d1319;--paper:#f5f2eb;--orange:#eeb489;--line:#cbd3d433;--muted:#bfc7cd;--ease:cubic-bezier(.2,.65,.16,1)';

test('only the approved tokens: navy, paper, orange, muted, line, ease, the serif and DM Sans', () => {
  // The token values are the final approved ones from motion.css, as on the seven approved routes.
  assert.deepEqual(R.filter(([, d]) => /(^|;)--[\w-]+\s*:/.test(d)).map(([s, d]) => [s, d]), [['.doc', TOKENS]]);
  assert.ok(motion.includes(':root{--navy:#0d1319;--paper:#f5f2eb;--orange:#eeb489;--line:#cbd3d433;--muted:#bfc7cd}'), 'motion.css final tokens');
  assert.ok(motion.includes('--ease:cubic-bezier(.2,.65,.16,1)}'), 'motion.css ease');
  const decls = R.filter(([, d]) => d !== TOKENS).map(([, d]) => d).join(';');
  assert.deepEqual([...new Set(decls.match(/var\(--[\w-]+\)/g))].sort(), ['var(--ease)', 'var(--line)', 'var(--muted)', 'var(--navy)', 'var(--orange)', 'var(--paper)', 'var(--serif)']);
  // Literal colours: only the approved shell values from motion.css (page ground, compact header, nav).
  const literals = [...new Set(decls.match(/#[0-9a-f]{3,8}\b/gi))].sort();
  assert.deepEqual(literals, ['#0d1319', '#0d1319f2', '#c3cbcf']);
  for (const c of literals) assert.ok(motion.includes(c), c);
  assert.doesNotMatch(decls, /rgba?\(|hsla?\(|--[\w-]+\s*:/, 'no new colours or tokens');
  assert.ok(style.includes('--serif:CG,Georgia,serif'), 'the approved serif');
  const families = [...new Set([...decls.matchAll(/font-family:([^;]+)/g)].map((m) => m[1]))].sort();
  assert.deepEqual(families, ['DM,Arial,sans-serif', 'ui-monospace,"SFMono-Regular",Menlo,Consolas,monospace']);
  assert.ok(R.some(([s, d]) => s === '.doc code,.doc pre' && d.startsWith('font-family:ui-monospace')), 'monospace only for code');
  const shorthand = [...decls.matchAll(/(?:^|;)font:([^;]+)/g)].map((m) => m[1]);
  assert.ok(shorthand.length >= 4 && shorthand.every((v) => v.endsWith('var(--serif)')), 'serif only for headings and big figures');
  assert.match(css, /\.doc \.page-hero h1\{font:400 [^}]*var\(--serif\)/);
  assert.match(css, /\.doc \.sect h2\{font:400 [^}]*var\(--serif\)/);
  assert.match(css, /\.doc \.figs \.big\{font:400 [^}]*var\(--serif\)/);
  assert.match(css, /\.doc \.chart\{[^}]*font-family:DM,Arial,sans-serif/);
  assert.match(style, /html\{background:var\(--navy\);color:var\(--paper\);font-family:DM,Arial,sans-serif;/, 'body text, nav, labels and tables inherit DM Sans');
  assert.match(css, /\.doc\{background:var\(--navy\);/);
});

test('header Request access is the final approved ivory underline, not the copper pill, on desktop and phones', () => {
  // The final treatment on the seven approved routes, from motion.css (which these pages do not load).
  for (const s of ['.bar .request,.request{padding:0 0 .24rem;height:auto;font-size:.96rem;border-width:0 0 1px;border-color:currentColor;border-radius:0;color:var(--paper)}',
    '.bar .request{margin-left:clamp(42px,6.3vw,100px)}', '.bar .request:hover,.request:hover{background:none;color:var(--orange)}',
    '.bar .request{padding-top:.24rem}', '@media(max-width:1000px){\n .bar .request{margin-left:2.5rem}',
    '.bar{height:77px}.brand{font-size:2.2rem}.bar .request{margin-left:auto;font-size:.9rem}']) assert.ok(motion.includes(s), s);
  // The pill it replaces, from style.css, including the phone rule with its own height and side padding.
  for (const s of ['border:1px solid #f2b39199;color:#f3b693;border-radius:50px', '.bar .request{margin-left:clamp(28px,3.6vw,75px);height:2.75rem;font-size:.91rem}',
    '.bar .request{margin-left:auto;height:2.4rem;font-size:.85rem;padding-inline:1rem}', '.request:hover{background:#f9b48d;color:#151018;border-color:#f9b48d}']) assert.ok(style.includes(s), s);
  // The same final values here, at a specificity (.doc .bar .request, 0-3-0) above every style.css .request rule.
  const at = (media) => R.filter(([s, , m]) => s === '.doc .bar .request' && m === media).map(([, d]) => d);
  // line-height and letter-spacing normal: the approved header sets neither, so the link would otherwise
  // take .doc's long-form 1.62 and -.008em (a width and margin difference of about 1.8px).
  assert.deepEqual(at(undefined), ['padding:.24rem 0;height:auto;font-size:.96rem;line-height:normal;letter-spacing:normal;border-width:0 0 1px;border-color:currentColor;border-radius:0;color:var(--paper);margin-left:clamp(42px,6.3vw,100px)']);
  assert.doesNotMatch(style + motion, /(header|\.bar|nav)[^{}]*\{[^}]*(line-height|letter-spacing:(?!-\.065em))/, 'approved header line height and letter spacing are normal');
  assert.deepEqual(R.filter(([s]) => s === '.doc .bar .request:hover').map(([, d, m]) => [d, m]), [['background:none;color:var(--orange)', undefined]]);
  assert.deepEqual(at('@media(max-width:1000px)'), ['margin-left:2.5rem']);
  assert.deepEqual(at('@media(max-width:760px)'), ['margin-left:auto;font-size:.9rem']);
  // Source order: the phone margin comes after the 1000px margin, so margin-left:auto wins at 760px and below.
  assert.ok(css.indexOf('@media(max-width:1000px){.doc .bar .request') < css.lastIndexOf('.doc .bar .request{margin-left:auto;font-size:.9rem}'));
  // No rule here brings the pill back at any width: no pill radius, fixed height, side padding or outline border.
  const all = R.filter(([s]) => /\.request/.test(s));
  assert.equal(all.length, 4);
  for (const [s, d, m] of all) assert.doesNotMatch(d, /border-radius:50px|(^|;)height:(?!auto)|padding-inline|(^|;)border:|#f2b391|#f3b693|#f9b48d/, `${s} ${m || ''}`);
  // The underline keeps style.css's solid border style; only the bottom edge is drawn.
  assert.ok(style.includes('.request{display:inline-flex;justify-content:center;align-items:center;padding:0 1.45rem;height:3rem;border:1px solid'));
  // Readable on the header: ivory and its hover orange against the approved navy.
  for (const fg of ['#f5f2eb', '#eeb489']) assert.ok(ratio(fg, '#0d1319') >= 4.5, fg);
});

test('shared header shell: the final approved values from motion.css, scoped to the site header', () => {
  const rule = (sel, media) => R.filter(([s, , m]) => s === sel && m === media).map(([, d]) => d);
  // Page ground, scroll padding and .wrap.
  assert.ok(motion.includes('html{scroll-padding-top:64px}') && motion.includes('html{background:var(--navy)}') && motion.includes('body{background:var(--navy)}'));
  assert.match(css, /\.doc\{background:var\(--navy\);/);
  assert.ok(motion.includes('.wrap{width:88%;max-width:1660px}'));
  assert.deepEqual(rule('.doc .wrap'), ['width:88%;max-width:1660px']);
  // Fixed header with the compact scrolled state.
  assert.ok(motion.includes('header{position:fixed;transition:background-color .4s,backdrop-filter .4s}'));
  assert.ok(motion.includes('header.compact{background:#070b15e6;backdrop-filter:blur(17px)}') && motion.includes('header.compact{background:#0d1319f2}'));
  assert.ok(motion.includes('.bar{transition:height .5s var(--ease)}') && motion.includes('.compact .bar{height:68px}'));
  assert.deepEqual(rule('.doc>header'), ['position:fixed;transition:background-color .4s,backdrop-filter .4s']);
  assert.deepEqual(rule('.doc>header.compact'), ['background:#0d1319f2;backdrop-filter:blur(17px)']);
  assert.deepEqual(rule('.doc>header.compact .bar'), ['height:68px']);
  // Bar height, wordmark and nav, desktop and phones.
  assert.ok(motion.includes('.bar{height:clamp(84px,10vh,112px)}') && motion.includes('.brand{font-size:2.8rem;letter-spacing:-.065em}') && motion.includes('nav{color:#c3cbcf;gap:clamp(25px,3.25vw,56px)}'));
  assert.ok(motion.includes('.bar{height:77px}.brand{font-size:2.2rem}') && motion.includes(' nav{background:#0d1319}'));
  assert.ok(motion.includes('@media(max-width:760px){\n.compact nav{top:68px}\n') && motion.split('.compact nav{').length === 2, 'motion.css moves the open phone menu up only at 760px and below');
  assert.deepEqual(rule('.doc>header .bar'), ['height:clamp(84px,10vh,112px);transition:height .5s var(--ease);letter-spacing:normal;line-height:normal']);
  assert.deepEqual(rule('.doc>header .brand'), ['font-size:2.8rem;letter-spacing:-.065em;color:var(--paper)']);
  assert.deepEqual(rule('.doc>header nav'), ['color:#c3cbcf;gap:clamp(25px,3.25vw,56px)']);
  const phone = '@media(max-width:760px)';
  assert.deepEqual(rule('.doc>header .bar', phone), ['height:77px']);
  assert.deepEqual(rule('.doc>header .brand', phone), ['font-size:2.2rem']);
  assert.deepEqual(rule('.doc>header nav', phone), ['background:#0d1319']);
  assert.deepEqual(rule('.doc>header.compact nav', phone), ['top:68px']);
  assert.deepEqual(rule('.doc>header.compact nav'), [], 'desktop nav keeps top:auto, as on the approved routes');
  assert.deepEqual(rule('.doc>header,.doc>header .bar', '@media(prefers-reduced-motion:reduce)'), ['transition:none']);
  // Every shell rule targets the site header (a child of body), never the research <header class="page-hero">
  // or the chart <rect class="bar">, and the phone rules follow the base rules so they win.
  // (.doc .bar .request is safe: a chart rect never holds a Request access link.)
  for (const [s] of R) assert.doesNotMatch(s, /^\.doc (header|\.bar(?! \.request)|\.brand|nav)\b/, s);
  assert.ok(css.indexOf('.doc>header .bar{height:clamp') < css.indexOf('.doc>header .bar{height:77px}'));
  // Specificity: .doc>header .bar (0-2-1) above style.css .bar (0-1-0), and the compact rule (0-3-1) above both.
  assert.ok(style.includes('.wrap{width:88%}.bar{height:80px}.brand{font-size:2.1rem}'));
});

test('the page hero takes the approved .intro ground, clears the fixed header and lines up with .wrap', () => {
  // motion.css paints .intro plain navy on the approved routes and drops its glow.
  assert.ok(motion.includes('.opening,.approach,.examples,.problem,.passage,.intro,.close,#products{background:var(--navy)}') && motion.includes('.intro:before{display:none}'));
  assert.match(css, /\.doc \.page-hero\{position:relative;inset:auto;z-index:auto;padding:clamp\(155px,15vw,240px\) max\(6%,calc\(\(100% - 1660px\) \/ 2\)\) clamp\(56px,6vw,96px\);background:var\(--navy\)\}/);
  assert.match(css, /@media\(max-width:950px\)\{\n\.doc \.page-hero\{padding-inline:6%\}\n\.doc \.band\{width:88%\}/);
  assert.match(css, /@media\(max-width:760px\)\{\n\.doc \.page-hero\{padding-block:118px 48px\}/);
  // .wrap is 88% up to 1660px; the hero's side padding and the content band give the same box.
  assert.match(css, /\.doc \.band\{width:88%;max-width:1660px;margin-inline:auto;/);
  // The fixed header is at most 112px tall, 77px on phones and 68px when compact; the hero starts below it.
  assert.ok(155 > 112 && 118 > 77, 'hero top padding exceeds the header height at every width');
});

test('approved selectors that share names with long-form content are neutralised', () => {
  // style.css positions every <header> absolutely; the research articles use <header class="page-hero">.
  assert.match(css, /\.doc \.page-hero\{position:relative;inset:auto;z-index:auto;/);
  // style.css .lead is pointer-events:none and absolutely layered for the home hero.
  assert.match(css, /\.doc \.page-hero \.lead\{position:static;z-index:auto;pointer-events:auto;padding:0;/);
  // style.css .note is a chat bubble with an entrance animation.
  assert.match(css, /\.doc \.note\{[^}]*border:0;[^}]*border-radius:0;background:none;[^}]*animation:none\}/);
  // style.css .bar sets a CSS height, which in SVG would override each chart bar's height attribute.
  const heights = new Set();
  for (const { file } of DOC_PAGES) for (const m of read(file).matchAll(/<rect\b([^>]*)>/g)) if (/\sclass="bar"/.test(m[1])) heights.add(m[1].match(/\sheight="([^"]+)"/)[1]);
  assert.ok(heights.size >= 5);
  for (const h of heights) assert.ok(css.includes(`.doc .chart .bar[height="${h}"]{height:${h}px}`), `bar height ${h}`);
  assert.equal((css.match(/\.doc \.chart \.bar\[height="/g) || []).length, heights.size, 'no stale bar heights');
  // Inline chart strokes from the earlier palette map onto the approved one.
  for (const { file } of DOC_PAGES) for (const m of read(file).matchAll(/\sstroke="(#[0-9a-f]+)"/g)) assert.ok(css.includes(`.doc .chart [stroke="${m[1]}"]`), m[1]);
});

test('no horizontal overflow from 360px to 1920px: fluid widths, scrolling tables, figures and code', () => {
  for (const [sel, d] of R) {
    for (const m of d.matchAll(/grid-template-columns:([^;]+)/g)) assert.match(m[1], /^(minmax\(0,[\d.]+fr\)( minmax\(0,[\d.]+fr\))*|repeat\(\d,minmax\(0,1fr\)\))$/, `${sel} ${m[1]}`);
    assert.doesNotMatch(d, /(^|;)min-width:|100vw|(^|;)width:\d+px/, sel);
    if (/white-space:nowrap/.test(d)) assert.equal(sel, '.doc .data .num', 'only table figures stay on one line, inside a scrolling table');
  }
  assert.match(css, /\.doc \.table-wrap\{[^}]*max-width:100%;overflow-x:auto/);
  assert.match(css, /\.doc figure\.fig\{[^}]*max-width:100%;overflow-x:auto/);
  assert.match(css, /\.doc pre\{[^}]*max-width:100%;overflow-x:auto;white-space:pre/);
  assert.match(css, /\.doc \.chart\{display:block;width:100%;max-width:780px;height:auto;/);
  assert.match(css, /\.doc \.refs li\{[^}]*overflow-wrap:anywhere\}/);
  assert.match(css, /\.doc main svg\{max-width:100%\}/);
  assert.match(css, /@media\(max-width:950px\)\{[^}]*\}\n\.doc \.band\{width:88%\}\n\.doc \.sect\{grid-template-columns:minmax\(0,1fr\)\}/);
});

// WCAG relative luminance and contrast ratio.
const lum = (hex) => {
  const c = hex.match(/[0-9a-f]{2}/gi).map((x) => parseInt(x, 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const mix = (a, b, w) => `#${[0, 1, 2].map((i) => Math.round(parseInt(a.slice(1 + 2 * i, 3 + 2 * i), 16) * w + parseInt(b.slice(1 + 2 * i, 3 + 2 * i), 16) * (1 - w)).toString(16).padStart(2, '0')).join('')}`;

test('text colours meet 4.5:1 on every background they sit on', () => {
  const NAVY = '#0d1319', PAPER = '#f5f2eb', ORANGE = '#eeb489', MUTED = '#bfc7cd', NAV = '#c3cbcf';
  assert.ok(TOKENS.startsWith(`--navy:${NAVY};--paper:${PAPER};--orange:${ORANGE};`) && TOKENS.includes(`--muted:${MUTED}`));
  assert.match(css, /\.doc \.dim\{color:var\(--muted\);color:color-mix\(in srgb,var\(--muted\) 82%,var\(--navy\)\)\}/);
  const DIM = mix(MUTED, NAVY, 0.82);
  for (const fg of [PAPER, MUTED, ORANGE, DIM, NAV]) assert.ok(ratio(fg, NAVY) >= 4.5, `${fg} on ${NAVY}: ${ratio(fg, NAVY).toFixed(2)}`);
  assert.ok(ratio(NAVY, ORANGE) >= 4.5, 'call to action hover text');
});

test('calls to action, links and the skip link are comfortable to tap and easy to see', () => {
  assert.match(css, /\.doc \.cta\{display:inline-flex;align-items:center;justify-content:center;min-height:3rem;/);
  assert.match(css, /\.doc \.cta-quiet\{display:inline-flex;align-items:center;min-height:44px;/);
  assert.match(css, /\.doc main a:not\(\.cta\):not\(\.cta-quiet\)\{color:var\(--paper\);text-decoration:underline;/);
  assert.match(css, /\.doc \.skip\{position:absolute;[^}]*top:-100px;z-index:20;/);
  assert.match(css, /\.doc \.skip:focus\{top:\.75rem\}/);
  assert.match(style, /:focus-visible\{outline:2px solid var\(--orange\);outline-offset:6px\}/, 'approved focus ring applies');
});

test('document pages need no script for first paint: no curtain, no sticky scroll void, no scroll hijacking', () => {
  assert.doesNotMatch(css, /position:\s*sticky|\.loader|calc\(\d+ \* 100svh\)/);
  assert.doesNotMatch(js, /scrollTo|scrollBy|preventDefault\(\);\s*scroll|'wheel'|'touchmove'/);
  // The only scroll listener is the passive, read-only compact header toggle.
  assert.deepEqual([...js.matchAll(/addEventListener\('scroll'[^)]*\)/g)].map((m) => m[0]), ["addEventListener('scroll', sync, { passive: true })"]);
  assert.match(css, /\.doc \.reveal\.pending\{opacity:0;transform:translateY\(12px\)\}/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{\.doc \.reveal,\.doc \.reveal\.pending\{transition:none;opacity:1;transform:none\}\}/);
  for (const { path, file } of DOC_PAGES) assert.doesNotMatch(read(file), /class="loader"|class="bars"|intro-mark|<canvas/, path);
});

test('the six recorded walkthrough stills are kept at their approved size', () => {
  assert.equal(exists('assets/demo-sd7'), true);
  for (const t of ['02s', '11s', '20s', '27s', '34s', '40s']) {
    assert.deepEqual(pngSize(`assets/demo-sd7/sd7-01-${t}.png`), { width: 1263, height: 541 }, t);
  }
});

// ---------- assets/site.js in a small fake DOM ----------

function fakeEl(extra = {}) {
  const attrs = {};
  const handlers = {};
  return {
    hidden: false, disabled: false, tabIndex: 0, textContent: '', focused: 0,
    classList: { set: new Set(), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); }, contains(c) { return this.set.has(c); }, toggle(c, on = !this.set.has(c)) { if (on) this.set.add(c); else this.set.delete(c); return on; } },
    setAttribute(k, v) { attrs[k] = String(v); }, getAttribute(k) { return attrs[k]; },
    addEventListener(t, fn) { handlers[t] = fn; }, fire(t, e = {}) { handlers[t]({ preventDefault() {}, ...e }); },
    focus() { this.focused += 1; }, ...extra,
  };
}

function boot({ stepper = false, menu = true, header = true, scrollY = 0 } = {}) {
  const tabs = Array.from({ length: 6 }, () => fakeEl());
  const panels = Array.from({ length: 6 }, () => fakeEl());
  const prev = fakeEl(), next = fakeEl(), pos = fakeEl();
  const root = fakeEl({
    querySelectorAll: (sel) => (sel === '[role="tab"]' ? tabs : sel === '[role="tabpanel"]' ? panels : []),
    querySelector: (sel) => ({ '[data-step="prev"]': prev, '[data-step="next"]': next, '[data-step="pos"]': pos })[sel],
  });
  const nav = fakeEl(), button = fakeEl(), head = fakeEl();
  const on = {};
  const document = {
    querySelector: (sel) => ((menu ? { '#navigation': nav, '#menu': button } : {})[sel] || (header && sel === 'body > header' ? head : null)),
    querySelectorAll: (sel) => (sel === '[data-stepper]' && stepper ? [root] : []),
    addEventListener(t, fn) { (on[t] ||= []).push(fn); },
  };
  const scrolls = [];
  const window = { scrollY, matchMedia: () => ({ matches: true }), addEventListener(t, fn, opts) { if (t === 'scroll') scrolls.push({ fn, opts }); } };
  vm.runInNewContext(js, { window, document, matchMedia: window.matchMedia, innerHeight: 800, setTimeout: () => 0 });
  const key = (k) => (on.keydown || []).forEach((fn) => fn({ key: k }));
  const click = (target) => (on.click || []).forEach((fn) => fn({ target }));
  const scrollTo = (y) => { window.scrollY = y; scrolls.forEach(({ fn }) => fn()); };
  return { root, tabs, panels, prev, next, pos, nav, button, head, scrolls, scrollTo, key, click };
}

test('compact header matches the approved routes: clear at rest, compact past 48px of scroll, passive listener', () => {
  const { head, scrolls, scrollTo } = boot();
  const compact = () => head.classList.contains('compact');
  assert.equal(compact(), false, 'not compact at rest');
  assert.equal(scrolls.length, 1);
  assert.deepEqual({ ...scrolls[0].opts }, { passive: true });
  scrollTo(176);
  assert.equal(compact(), true, 'compact at 176px (390x844 check)');
  scrollTo(48);
  assert.equal(compact(), false, 'still clear at exactly 48px');
  scrollTo(49);
  assert.equal(compact(), true, 'compact from 49px');
  scrollTo(0);
  assert.equal(compact(), false, 'clear again at the top');
  assert.equal(boot({ scrollY: 200 }).head.classList.contains('compact'), true, 'a page reloaded mid-scroll starts compact');
  assert.doesNotThrow(() => boot({ header: false }), 'pages without a site header are unaffected');
  assert.equal(boot({ header: false }).scrolls.length, 0);
  // The same threshold as app.js on the approved routes.
  assert.ok(read('app.js').includes("const head=$('header'),sync=()=>head.classList.toggle('compact',scrollY>48);"));
  assert.ok(js.includes("const sync = () => head.classList.toggle('compact', window.scrollY > 48);"));
  // The menu and its Escape focus return still work with the header toggle in place.
  const { nav, button, key } = boot();
  button.onclick();
  key('Escape');
  assert.equal(nav.classList.contains('open'), false);
  assert.equal(button.focused, 1);
});

test('small-screen menu matches app.js: toggle, Escape closes and returns focus, any other click closes', () => {
  const { nav, button, key, click } = boot();
  const open = () => nav.classList.contains('open');
  assert.equal(typeof button.onclick, 'function');
  button.onclick();
  assert.equal(open(), true);
  assert.equal(button.getAttribute('aria-expanded'), 'true');
  key('ArrowDown');
  assert.equal(open(), true, 'other keys leave it open');
  key('Escape');
  assert.equal(open(), false);
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  assert.equal(button.focused, 1, 'focus returns to the menu button');
  key('Escape');
  assert.equal(button.focused, 1, 'Escape with the menu closed leaves focus alone');
  button.onclick();
  click({ closest: (s) => (s === '#menu' ? button : null) });
  assert.equal(open(), true, 'the button click itself does not close it');
  click({ closest: () => null });
  assert.equal(open(), false, 'a link or anywhere else closes it');
  button.onclick();
  button.onclick();
  assert.equal(open(), false, 'the button toggles');
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  assert.doesNotThrow(() => boot({ menu: false }), 'pages without the menu are unaffected');
  const app = read('app.js');
  assert.ok(app.includes("function menu(open){$('nav').classList.toggle('open',open);$('#menu').setAttribute('aria-expanded',open)}"));
  assert.ok(app.includes("document.addEventListener('keydown',e=>{if(e.key==='Escape'){const open=$('nav').classList.contains('open');menu(false);if(open)$('#menu').focus()}});"));
  assert.ok(app.includes("document.addEventListener('click',e=>{if(!e.target.closest('#menu'))menu(false)});"));
  assert.ok(style.includes('#menu{display:block;margin-left:15px;height:44px;width:32px}'), 'the approved 44px menu button');
  assert.ok(style.includes('nav.open{display:flex;flex-direction:column;align-items:start;font-size:1.3rem}'));
});

test('walkthrough is user paced: one still at a time, buttons and arrow keys, no autoplay', () => {
  const { root, tabs, panels, prev, next, pos } = boot({ stepper: true });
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
  for (const f of htmlFiles()) assert.doesNotMatch(read(f), /\sautoplay\b/, f);
});

test('without the script every stepper panel stays visible', () => {
  assert.match(css, /\.doc \.step-tabs\{display:none;/);
  assert.match(css, /\.doc \.stepper\.is-live \.step-tabs\{display:grid\}/);
});
