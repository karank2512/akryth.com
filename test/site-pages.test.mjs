// Every public page: metadata, structure, navigation, footer, links and leak checks. Pure ASCII.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGES, ORIGIN, read, exists, htmlFiles, listFiles, balanceError, attrValues, ids, fileForPath, withoutTemplates, withoutNoscript, templateHTML, loadApp, approvedHeader, APPROVED_FOOTER, anchorHrefs, ENGINE } from './lib/site.mjs';

const pages = PAGES.map((p) => ({ ...p, html: read(p.file) }));
// Plain documents in the approved shell (style.css, then assets/site.css); the seven app routes are
// covered in more depth in site-frontend.test.mjs.
const docs = pages.filter((p) => !p.app);
const A = loadApp();

test('the published tree contains exactly the expected HTML pages', () => {
  assert.deepEqual(htmlFiles().sort(), PAGES.map((p) => p.file).sort());
});

test('every page has a title, description, canonical, Open Graph, Twitter card, favicon and stylesheet', () => {
  for (const { path, html, app } of pages) {
    const url = ORIGIN + path;
    assert.match(html, /^<!doctype html>\n<html lang="en">/, path);
    assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1">/, path);
    const title = html.match(/<title>([^<]+)<\/title>/);
    assert.ok(title && title[1].trim().length > 5, `${path} title`);
    assert.match(html, /<meta name="description" content="[^"]{40,}">/, `${path} description`);
    assert.ok(html.includes(`<link rel="canonical" href="${url}">`), `${path} canonical`);
    assert.ok(html.includes(`<meta property="og:url" content="${url}">`), `${path} og:url`);
    for (const prop of ['og:title', 'og:description', 'og:type']) {
      assert.match(html, new RegExp(`<meta property="${prop}" content="[^"]+">`), `${path} ${prop}`);
    }
    assert.match(html, /<meta name="twitter:card" content="summary">/, `${path} twitter:card`);
    assert.match(html, /<link rel="icon" href="\/favicon.svg" type="image\/svg\+xml">/, `${path} favicon`);
    if (app) assert.match(html, /<link rel="stylesheet" href="\/style.css">\n<link rel="stylesheet" href="\/motion.css">/, `${path} stylesheets`);
    else assert.match(html, /<link rel="stylesheet" href="\/style.css">\n<link rel="stylesheet" href="\/assets\/site.css">/, `${path} stylesheets`);
  }
  assert.equal(new Set(pages.map((p) => p.html.match(/<title>([^<]+)<\/title>/)[1])).size, pages.length, 'titles are unique');
});

test('every page is well formed, has one h1, unique ids and resolvable aria references', () => {
  for (const { path, html } of pages) {
    assert.equal(balanceError(html), null, `${path}: ${balanceError(html)}`);
    assert.equal((withoutTemplates(html).match(/<h1[\s>]/g) || []).length, 1, `${path} h1 count`);
    const all = ids(html);
    // Ids must be unique within each document a browser builds: the page as served (no-script
    // fallback included), and the page once app.js has rendered a template into the app root.
    const served = ids(withoutTemplates(html));
    assert.equal(new Set(served).size, served.length, `${path} duplicate id`);
    for (const t of ['home', 'evalExample']) {
      const tpl = templateHTML(html, t);
      if (tpl === null) continue;
      const live = [...ids(withoutNoscript(withoutTemplates(html))), ...ids(tpl)];
      assert.equal(new Set(live).size, live.length, `${path} duplicate id once #${t} renders`);
    }
    for (const attr of ['aria-labelledby', 'aria-describedby', 'aria-controls']) {
      for (const v of attrValues(html, attr)) for (const ref of v.split(/\s+/)) assert.ok(all.includes(ref), `${path} ${attr} -> ${ref}`);
    }
    for (const img of html.match(/<img\b[^>]*>/g) || []) {
      assert.match(img, /\salt="[^"]{10,}"/, `${path} img alt`);
      assert.match(img, /\swidth="\d+" height="\d+"/, `${path} img size`);
    }
  }
});

test('all twenty pages carry the exact approved header, with the document pages marking their section', () => {
  for (const { path, html, app, active } of pages) {
    const top = app ? `<body>\n${approvedHeader()}<main id="app">` : `<body class="doc">\n<a class="skip" href="#main">Skip to content</a>\n${approvedHeader(active)}<main id="main">`;
    assert.ok(html.includes(top), `${path} header`);
    assert.equal((html.match(/<header>/g) || []).length, 1, `${path} one site header`);
  }
  const want = { '/eval/overview/': 'products', '/eval/playground/': 'products', '/sdk/overview/': 'products', '/recogniser/overview/': 'products', '/developers/overview/': 'developers', '/privacy/': undefined, '/terms/': undefined };
  for (const { path, active } of docs) assert.equal(active, path.startsWith('/research/') ? 'research' : want[path], path);
  assert.ok(approvedHeader('research').includes('<a href="/research/" class="active" aria-current="true">Research</a>'));
  assert.ok(approvedHeader('developers').includes('<a href="/developers/" class="active" aria-current="true">Developers</a>'));
  assert.ok(approvedHeader('products').includes('<a href="/#products" class="active">Products</a>'));
});

test('all twenty pages carry the exact approved footer, which links to Developers, not back to an overview', () => {
  for (const { path, html, app, tool } of pages) {
    const tail = app ? `\n${APPROVED_FOOTER}<script src="/motion.js"></script><script src="/app.js"></script></body></html>\n` : `</main>\n${APPROVED_FOOTER}<script src="/assets/site.js" defer></script>\n${tool ? '<script type="module" src="/assets/playground.js"></script>\n' : ''}</body>\n</html>\n`;
    assert.ok(html.endsWith(tail), `${path} footer`);
    assert.equal((html.match(/<footer\b/g) || []).length, 1, `${path} one footer`);
  }
  assert.doesNotMatch(APPROVED_FOOTER, /\/developers\/overview\//);
});

// The links a reader can follow on each page: with scripts (the rendered view of an app route, minus
// the link app.js removes on /sdk/) and without (the no-script fallback), plus the shared shell.
function views({ html, app }) {
  const shell = withoutNoscript(withoutTemplates(html));
  if (!app) return { js: html, nojs: html, content: [html.slice(html.indexOf('<main id="main">'), html.indexOf('</main>'))] };
  let view = A.pages[app]();
  if (app === 'home') view = view.replace('<div class="findings"></div>', `<div class="findings">${A.rows()}</div>`);
  if (app === 'sdk') view = view.replace('<a href="/sdk/" class="textlink">Explore the SDK</a>', '');
  const fallback = html.match(/<noscript>([\s\S]*?)<\/noscript>/)[1];
  return { js: shell.replace('<main id="app"></main>', `<main id="app">${view}</main>`), nojs: withoutTemplates(html), content: [view, fallback] };
}

// Role 4 finding 1: an overview footer link looped back to its own page. No link in any page's
// content may point at the page itself. The shared approved header and footer are the only
// exceptions, and each one is listed here: the brand on /, and the approved navigation entries
// that are themselves the current page.
const CHROME_SELF = {
  '/': ['/', '/'],
  '/research/': ['/research/', '/research/'],
  '/developers/': ['/developers/', '/developers/'],
  '/request-access/': ['/request-access/'],
  '/privacy/': ['/privacy/'],
  '/terms/': ['/terms/'],
};

test('no page links to itself, apart from the listed entries of the shared approved header and footer', () => {
  for (const p of pages) {
    const v = views(p);
    for (const content of v.content) for (const h of anchorHrefs(content)) assert.notEqual(h, p.path, `${p.path} content links to itself`);
    for (const h of [...anchorHrefs(v.js), ...anchorHrefs(v.nojs)]) assert.notEqual(h, `${ORIGIN}${p.path}`, `${p.path} absolute self link`);
    const chrome = [...anchorHrefs(approvedHeader(p.active)), ...anchorHrefs(APPROVED_FOOTER)].filter((h) => h === p.path);
    assert.deepEqual(chrome, CHROME_SELF[p.path] || [], `${p.path} shell self links`);
    const all = anchorHrefs(v.js).filter((h) => h === p.path);
    assert.deepEqual(all, CHROME_SELF[p.path] || [], `${p.path} self links with scripts`);
  }
  const dev = read('developers/overview/index.html');
  assert.equal(anchorHrefs(dev).filter((h) => h === '/developers/overview/').length, 0, 'the developers overview never links to itself');
});

// Role 4 finding 2: every same-site fragment link must land on a real target, both with scripts
// (app routes scroll only to the anchors app.js knows, and #finding falls back to #handoff on home)
// and without scripts (the served page, including its no-script fallback).
function targetIds(path, js) {
  const page = pages.find((p) => p.path === path);
  assert.ok(page, `fragment link to an unknown page ${path}`);
  if (!page.app) return ids(page.html);
  if (!js) return ids(withoutTemplates(page.html));
  const live = ids(views(page).js);
  return A.anchors.filter((a) => live.includes(a) || (a === 'finding' && page.app === 'home' && live.includes('handoff')));
}

test('every same-site fragment link has a target, with scripts and without', () => {
  let checked = 0;
  for (const p of pages) {
    const v = views(p);
    for (const [mode, html] of [['js', v.js], ['nojs', v.nojs]]) {
      for (const href of anchorHrefs(html)) {
        if (!href.includes('#') || /^(https?:|mailto:)/.test(href) && !href.startsWith(ORIGIN)) continue;
        const [where, frag] = href.replace(ORIGIN, '').split('#');
        const target = where === '' ? p.path : where;
        assert.ok(targetIds(target, mode === 'js').includes(frag), `${p.path} (${mode}) -> ${href}`);
        checked += 1;
      }
    }
  }
  assert.ok(checked >= 19 * 2, `checked ${checked} fragment links`);
  assert.ok(ids(withoutTemplates(read('index.html'))).includes('products'), '/#products resolves without scripts');
  assert.ok(A.anchors.includes('products') && ids(A.pages.home()).includes('products'), '/#products resolves with scripts');
});

test('every internal link and asset resolves, and every fragment link has a target', () => {
  for (const { path, html, app } of pages) {
    for (const v of [...attrValues(html, 'href'), ...attrValues(html, 'src')]) {
      if (v.startsWith('/') && !v.startsWith('//')) assert.ok(exists(fileForPath(v)), `${path} -> ${v}`);
      else if (v.startsWith('#')) assert.ok(ids(html).includes(v.slice(1)), `${path} -> ${v}`);
      else if (v.startsWith('mailto:')) assert.ok(v === 'mailto:founders@akryth.com' || (app && v === 'mailto:founders@akryth.com?subject=Akryth%20access%20request'), `${path} mailto ${v}`);
      else assert.match(v, /^https:\/\//, `${path} -> ${v}`);
    }
  }
});

test('pages load nothing from other origins', () => {
  for (const { path, html } of pages) {
    for (const tag of html.match(/<(script|img|link)\b[^>]*>/g) || []) {
      const m = tag.match(/\s(?:src|href)="([^"]+)"/);
      if (!m || /^<link[^>]*rel="canonical"/.test(tag)) continue;
      assert.ok(m[1].startsWith('/') && !m[1].startsWith('//'), `${path} loads ${m[1]}`);
    }
  }
});

test('no forms, inputs, submission endpoints or tracking anywhere on the site', () => {
  const files = listFiles().filter((f) => /\.(html|js|css)$/.test(f) && !f.startsWith('test/') && f !== ENGINE);
  for (const f of files) {
    const s = read(f);
    assert.doesNotMatch(s, /<form\b|<input\b|<textarea\b|<select\b/i, `${f} form element`);
    assert.doesNotMatch(s, /\/api\/|fetch\(|sendBeacon|XMLHttpRequest|localStorage|sessionStorage|document\.cookie|gtag\(|googletagmanager|google-analytics|plausible|posthog/i, `${f} tracking`);
    assert.doesNotMatch(s, /\?from=/, `${f} query tracking`);
  }
  assert.equal(exists('api'), false, 'api directory is absent');
  assert.equal(exists('api/request-access.js'), false, 'no serverless mail handler');
});

test('every request access call to action points at /request-access/', () => {
  for (const { path, html } of pages) {
    for (const href of attrValues(html, 'href').filter((h) => h.includes('request-access') && !html.includes(`<link rel="canonical" href="${h}">`))) assert.equal(href, '/request-access/', path);
  }
  const labels = { 'eval/overview/index.html': 'suggest a workflow to study &rarr;', 'sdk/overview/index.html': 'enquire about the prototype &rarr;', 'developers/overview/index.html': 'share feedback on the prototype &rarr;', 'recogniser/overview/index.html': 'enquire about the prototype &rarr;' };
  for (const [file, label] of Object.entries(labels)) assert.ok(read(file).includes(`<a class="cta" href="/request-access/">${label}</a>`), `${file} cta`);
  for (const { path, html } of pages.filter((p) => p.app)) {
    assert.ok(html.includes('<a class="request" href="/request-access/">Request access</a>\n<button id="menu"'), `${path} header request access`);
    assert.ok(html.includes('<a class="request" href="/request-access/">Request access</a><a class="email" href="mailto:founders@akryth.com">founders@akryth.com</a>'), `${path} closing request access`);
  }
});

// Document pages: eval, sdk and recogniser overviews carry two each, developers one, each article one.
// The eval overview also has the one call to action that opens the playground.
const CTA_COUNT = 14;
const RUN_CTA = 'run an evaluation &rarr;';
const CTA_LABELS = new Set(['share feedback or enquire &rarr;', 'suggest a workflow to study &rarr;', 'enquire about the prototype &rarr;', 'share feedback on the prototype &rarr;']);

test('every call to action is a research or feedback invitation to /request-access/, or opens the playground', () => {
  let count = 0;
  for (const { path, html } of pages) {
    for (const m of html.matchAll(/<a class="cta" href="([^"]+)">([^<]+)<\/a>/g)) {
      count += 1;
      if (m[2] === RUN_CTA) { assert.deepEqual([path, m[1]], ['/eval/overview/', '/eval/playground/']); continue; }
      assert.equal(m[1], '/request-access/', `${path} cta href`);
      assert.ok(CTA_LABELS.has(m[2]), `${path} cta label ${m[2]}`);
    }
    assert.doesNotMatch(html, /request an evaluation|evaluate your application|request developer access|request access &rarr;/, path);
  }
  assert.equal(count, CTA_COUNT, `cta count ${count}`);
});

// The site and README never discuss price, payment or sales, and never say whether access is free or paid.
const COMMERCIAL = [
  /\bpaid\b/i, /\bpric(e|es|ed|ing)\b/i, /\bpilot pricing\b/i, /\bdesign partners?\b/i, /\benterprise\b/i,
  /\brecurring release verification\b/i, /\bsubscri(be|bes|ption|ptions)\b/i, /\bpurchas(e|es|ed|ing)\b/i, /\brevenue\b/i,
  /\bsales\b/i, /\bfree\b/i, /\bno fees?\b/i, /\bfees?\b/i, /\bno charge\b/i, /\bcommercial\b/i, /\bbilling\b/i,
  /\bcheckout\b/i, /\bearly access\b/i, /\bengagements grow\b/i, /\broadmap\b/i, /\bcontinuous verification\b/i,
  /[$\u00a3\u20ac\u00a5]\s?\d/, /&(pound|euro|yen);/, /\b(USD|EUR|GBP|NZD|AUD)\b/, /US\$/,
];

test('no price, payment, sales or free-versus-paid wording in any published page, the page scripts or the README', () => {
  for (const f of [...htmlFiles(), 'app.js', 'motion.js', 'README.md']) {
    const s = read(f);
    for (const re of COMMERCIAL) assert.doesNotMatch(s, re, `${f} contains ${re}`);
  }
});

// Generic public-repository hygiene. Each pattern is written so that its own source text cannot match it.
const TEXT_FILE = /\.(html|js|mjs|css|txt|xml|json|md|svg|yml|yaml)$|(^|\/)(CNAME|\.vercelignore)$/;
const textFiles = () => listFiles().filter((f) => TEXT_FILE.test(f));

// The approved style sheet and app script keep their exact typographic characters (a minus sign,
// curly quotes and a multiplication sign); site-frontend.test.mjs pins those bytes and that set.
const APPROVED_TYPOGRAPHY = new Set(['style.css', 'app.js']);

test('every other text file in the repository is pure ASCII', () => {
  assert.equal(textFiles().filter((f) => APPROVED_TYPOGRAPHY.has(f)).length, 2);
  for (const f of textFiles().filter((x) => !APPROVED_TYPOGRAPHY.has(x))) assert.doesNotMatch(read(f), /[^\x00-\x7f]/, `${f} non-ASCII`);
});

test('no local filesystem paths, commit trailers or other mailboxes in any text file', () => {
  const banned = [/\/Users\//, /\/opt\//, /\/private\/tmp\//, /co-?authored-?by/i];
  for (const f of textFiles()) {
    const s = read(f);
    for (const re of banned) assert.doesNotMatch(s, re, `${f} contains ${re}`);
    if (/^(cormorant-garamond|dm-sans)\//.test(f)) continue; // third-party font licence text
    for (const m of s.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g)) assert.equal(m[0], 'founders@akryth.com', `${f} mailbox ${m[0]}`);
  }
});

test('no wait lists, price anchors or em dashes in any published text file', () => {
  const banned = [/wait-?list/i, /\$[0-9,]+/, /US\$/, /\u2014|&m[d]ash;/];
  for (const f of textFiles().filter((x) => !x.startsWith('test/') && x !== ENGINE)) {
    const s = read(f);
    for (const re of banned) assert.doesNotMatch(s, re, `${f} contains ${re}`);
  }
});

test('sitemap and robots cover every public page and never the retired demo', () => {
  const sitemap = read('sitemap.xml');
  for (const { path } of PAGES) assert.ok(sitemap.includes(`<loc>${ORIGIN}${path}</loc>`), path);
  assert.equal((sitemap.match(/<loc>/g) || []).length, PAGES.length);
  assert.doesNotMatch(sitemap, /demo/);
  assert.match(read('robots.txt'), /Sitemap: https:\/\/www\.akryth\.com\/sitemap\.xml/);
});

test('package keeps zero dependencies and the test script', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies, undefined);
  assert.equal(pkg.scripts.test, 'node --test');
});

test('prototype overview pages: research framing, unchanged technical commitments, withdrawal split into selective and full', () => {
  const evalPage = read('eval/overview/index.html');
  assert.doesNotMatch(evalPage, /working together|we test the system you ship|re-verifies it on every release|equal budgets/);
  assert.ok(evalPage.includes('under matched allowances'));
  assert.ok(evalPage.includes('<p class="sect-label"><span class="n">04</span>research scope</p>'));
  assert.ok(evalPage.includes('nothing on this site is an offer of a service. the prototype remains private while we study these problems.'));
  assert.ok(evalPage.includes('illustrative synthetic sample report.'));
  assert.ok(evalPage.includes('fictional and illustrative only. this is the shape of a report, not a customer deployment, and not a result.'));
  for (const f of ['sdk/overview/index.html', 'developers/overview/index.html', 'recogniser/overview/index.html']) {
    assert.ok(read(f).includes('private research prototype'), f);
  }
  assert.ok(read('sdk/overview/index.html').includes('<p class="kicker">akryth sdk &middot; private research prototype</p>'));
  const sdk = read('sdk/overview/index.html');
  assert.match(sdk, /<span class="t">selective withdrawal<\/span><span class="d">[^<]*revalidate and restore only the context that is still authorised/);
  assert.match(sdk, /<span class="t">full revocation<\/span><span class="d">[^<]*later retry is denied[^<]*<code>HTTP 410 CASE_REVOKED<\/code>/);
});

test('developer receipt example fits a narrow code column', () => {
  const pre = read('developers/overview/index.html').match(/<pre><code>\{[\s\S]*?<\/code><\/pre>/)[0];
  for (const line of pre.replace(/<[^>]+>/g, '').split('\n')) assert.ok(line.length <= 58, `receipt line too long: ${line}`);
  assert.match(pre, /\n  "statement": \{\n    "source": "assistant",\n    "claim": "shared context withdrawn"\n  \},/);
  assert.match(pre, /\n  "authority": \{\n    "system": "case store \(example\)",\n    "status": 410,\n    "code": "CASE_REVOKED",\n    "cache": "no-store"\n  \},/);
});

test('overview labels lead to the detailed material, never back to a landing page', () => {
  assert.ok(read('eval/overview/index.html').includes('<a href="/developers/overview/">the verification model in detail</a>'));
  assert.ok(read('sdk/overview/index.html').includes('<a class="cta-quiet" href="/developers/overview/">read the developer docs &rarr;</a>'));
  const dev = read('developers/overview/index.html');
  for (const p of ['eval', 'sdk', 'recogniser']) assert.ok(dev.includes(`<li><a href="/${p}/overview/"><span class="t">akryth ${p}</span></a>`), p);
  for (const { path, html } of docs) {
    assert.doesNotMatch(html, /href="\/developers\/">developer docs|href="\/developers\/">read the developer docs|>\/(developers|eval|sdk)\/<\/a>/, path);
  }
});
