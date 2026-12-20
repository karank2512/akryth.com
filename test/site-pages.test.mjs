// Every public page: metadata, structure, navigation, footer, links and leak checks. Pure ASCII.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGES, ORIGIN, read, exists, htmlFiles, listFiles, balanceError, attrValues, ids, fileForPath } from './lib/site.mjs';

const pages = PAGES.map((p) => ({ ...p, html: read(p.file) }));

test('the published tree contains exactly the expected HTML pages', () => {
  assert.deepEqual(htmlFiles().sort(), PAGES.map((p) => p.file).sort());
});

test('every page has a title, description, canonical, Open Graph, Twitter card, favicon and stylesheet', () => {
  for (const { path, html } of pages) {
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
    assert.match(html, /<link rel="stylesheet" href="\/assets\/site.css">/, `${path} stylesheet`);
  }
});

test('every page is well formed, has one h1, unique ids and resolvable aria references', () => {
  for (const { path, html } of pages) {
    assert.equal(balanceError(html), null, `${path}: ${balanceError(html)}`);
    assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, `${path} h1 count`);
    const all = ids(html);
    assert.equal(new Set(all).size, all.length, `${path} duplicate id`);
    for (const attr of ['aria-labelledby', 'aria-describedby', 'aria-controls']) {
      for (const v of attrValues(html, attr)) for (const ref of v.split(/\s+/)) assert.ok(all.includes(ref), `${path} ${attr} -> ${ref}`);
    }
    for (const img of html.match(/<img\b[^>]*>/g) || []) {
      assert.match(img, /\salt="[^"]{10,}"/, `${path} img alt`);
      assert.match(img, /\swidth="\d+" height="\d+"/, `${path} img size`);
    }
  }
});

test('navigation is one row on every page: wordmark, eval, research, developers, request access', () => {
  for (const { path, html } of pages) {
    const nav = html.match(/<nav class="site-nav" aria-label="Primary">([\s\S]*?)<\/nav>/);
    assert.ok(nav, `${path} nav`);
    assert.match(html, /<a class="wordmark" href="\/">akryth<\/a>/, `${path} wordmark`);
    const links = [...nav[1].matchAll(/<a[^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => [m[1], m[2]]);
    assert.deepEqual(links, [['/eval/', 'eval'], ['/research/', 'research'], ['/developers/', 'developers'], ['/request-access/', 'request access']], path);
    const current = [...nav[1].matchAll(/href="([^"]+)" aria-current="(page|true)"/g)].map((m) => m[1]);
    const expected = { '/eval/': '/eval/', '/research/': '/research/', '/developers/': '/developers/', '/request-access/': '/request-access/' };
    if (path.startsWith('/research/')) assert.deepEqual(current, ['/research/'], `${path} active`);
    else if (expected[path]) assert.deepEqual(current, [expected[path]], `${path} active`);
    else assert.deepEqual(current, [], `${path} active`);
  }
  const css = read('assets/site.css');
  assert.match(css, /\.site-nav a\[aria-current\]\{[^}]*text-decoration-thickness:1px;text-decoration-style:solid;text-decoration-color:#c96f4a/);
});

test('footer on every page: email, founder, GitHub, research, developer docs, privacy, terms', () => {
  for (const { path, html } of pages) {
    const foot = html.match(/<footer class="site-foot">([\s\S]*?)<\/footer>/);
    assert.ok(foot, `${path} footer`);
    for (const needle of ['href="mailto:founders@akryth.com">founders@akryth.com</a>', 'Karan Kapur, founder', 'href="https://github.com/karank2512/akryth.com"', 'href="/research/"', 'href="/developers/">developer docs', 'href="/privacy/"', 'href="/terms/"']) {
      assert.ok(foot[1].includes(needle), `${path} footer ${needle}`);
    }
  }
});

test('every internal link and asset resolves, and every fragment link has a target', () => {
  for (const { path, html } of pages) {
    for (const v of [...attrValues(html, 'href'), ...attrValues(html, 'src')]) {
      if (v.startsWith('/') && !v.startsWith('//')) assert.ok(exists(fileForPath(v)), `${path} -> ${v}`);
      else if (v.startsWith('#')) assert.ok(ids(html).includes(v.slice(1)), `${path} -> ${v}`);
      else if (v.startsWith('mailto:')) assert.equal(v, 'mailto:founders@akryth.com', `${path} mailto`);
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
  const files = listFiles().filter((f) => /\.(html|js|css)$/.test(f) && !f.startsWith('test/'));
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
  const labels = { 'eval/index.html': 'suggest a workflow to study &rarr;', 'sdk/index.html': 'enquire about the prototype &rarr;', 'developers/index.html': 'share feedback on the prototype &rarr;', 'recogniser/index.html': 'enquire about the prototype &rarr;', 'index.html': 'share feedback or enquire &rarr;', 'research/index.html': 'suggest a workflow to study &rarr;' };
  for (const [file, label] of Object.entries(labels)) assert.ok(read(file).includes(`<a class="cta" href="/request-access/">${label}</a>`), `${file} cta`);
});

const CTA_LABELS = new Set(['share feedback or enquire &rarr;', 'suggest a workflow to study &rarr;', 'enquire about the prototype &rarr;', 'share feedback on the prototype &rarr;']);

test('every call to action is a research or feedback invitation that points at /request-access/', () => {
  let count = 0;
  for (const { path, html } of pages) {
    for (const m of html.matchAll(/<a class="cta" href="([^"]+)">([^<]+)<\/a>/g)) {
      count += 1;
      assert.equal(m[1], '/request-access/', `${path} cta href`);
      assert.ok(CTA_LABELS.has(m[2]), `${path} cta label ${m[2]}`);
    }
    assert.doesNotMatch(html, /request an evaluation|evaluate your application|request developer access|request access &rarr;/, path);
  }
  assert.ok(count >= 15, `cta count ${count}`);
});

test('the footer fine line describes the research prototype on every page', () => {
  const fine = '<p class="fine">akryth is an independent research prototype. the prototype itself is private; this site documents the model and publishes verified research.</p>';
  for (const { path, html } of pages) assert.ok(html.includes(fine), path);
});

// The site and README never discuss price, payment or sales, and never say whether access is free or paid.
const COMMERCIAL = [
  /\bpaid\b/i, /\bpric(e|es|ed|ing)\b/i, /\bpilot pricing\b/i, /\bdesign partners?\b/i, /\benterprise\b/i,
  /\brecurring release verification\b/i, /\bsubscri(be|bes|ption|ptions)\b/i, /\bpurchas(e|es|ed|ing)\b/i, /\brevenue\b/i,
  /\bsales\b/i, /\bfree\b/i, /\bno fees?\b/i, /\bfees?\b/i, /\bno charge\b/i, /\bcommercial\b/i, /\bbilling\b/i,
  /\bcheckout\b/i, /\bearly access\b/i, /\bengagements grow\b/i, /\broadmap\b/i, /\bcontinuous verification\b/i,
  /[$\u00a3\u20ac\u00a5]\s?\d/, /&(pound|euro|yen);/, /\b(USD|EUR|GBP|NZD|AUD)\b/, /US\$/,
];

test('no price, payment, sales or free-versus-paid wording in any published page or the README', () => {
  for (const f of [...htmlFiles(), 'README.md']) {
    const s = read(f);
    for (const re of COMMERCIAL) assert.doesNotMatch(s, re, `${f} contains ${re}`);
  }
});

// Generic public-repository hygiene. Each pattern is written so that its own source text cannot match it.
const TEXT_FILE = /\.(html|js|mjs|css|txt|xml|json|md|svg|yml|yaml)$|(^|\/)(CNAME|\.vercelignore)$/;
const textFiles = () => listFiles().filter((f) => TEXT_FILE.test(f));

test('every text file in the repository is pure ASCII', () => {
  for (const f of textFiles()) assert.doesNotMatch(read(f), /[^\x00-\x7f]/, `${f} non-ASCII`);
});

test('no local filesystem paths, commit trailers or other mailboxes in any text file', () => {
  const banned = [/\/Users\//, /\/opt\//, /\/private\/tmp\//, /co-?authored-?by/i];
  for (const f of textFiles()) {
    const s = read(f);
    for (const re of banned) assert.doesNotMatch(s, re, `${f} contains ${re}`);
    if (f.startsWith('fonts/')) continue; // third-party font licence text
    for (const m of s.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g)) assert.equal(m[0], 'founders@akryth.com', `${f} mailbox ${m[0]}`);
  }
});

test('no wait lists, price anchors or em dashes in any published text file', () => {
  const banned = [/wait-?list/i, /\$[0-9,]+/, /US\$/, /\u2014|&m[d]ash;/];
  for (const f of textFiles().filter((x) => !x.startsWith('test/'))) {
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

test('prototype pages: research framing, unchanged technical commitments, withdrawal split into selective and full', () => {
  const evalPage = read('eval/index.html');
  assert.doesNotMatch(evalPage, /working together|we test the system you ship|re-verifies it on every release|equal budgets/);
  assert.ok(evalPage.includes('under matched allowances'));
  assert.ok(evalPage.includes('<p class="sect-label"><span class="n">04</span>research scope</p>'));
  assert.ok(evalPage.includes('nothing on this site is an offer of a service. the prototype remains private while we study these problems.'));
  assert.ok(evalPage.includes('illustrative synthetic sample report.'));
  assert.ok(evalPage.includes('fictional and illustrative only. this is the shape of a report, not a customer deployment, and not a result.'));
  for (const f of ['sdk/index.html', 'developers/index.html', 'recogniser/index.html']) {
    assert.ok(read(f).includes('private research prototype'), f);
  }
  assert.ok(read('sdk/index.html').includes('<p class="kicker">akryth sdk &middot; private research prototype</p>'));
  const sdk = read('sdk/index.html');
  assert.match(sdk, /<span class="t">selective withdrawal<\/span><span class="d">[^<]*revalidate and restore only the context that is still authorised/);
  assert.match(sdk, /<span class="t">full revocation<\/span><span class="d">[^<]*later retry is denied[^<]*<code>HTTP 410 CASE_REVOKED<\/code>/);
});

test('developer receipt example fits a narrow code column', () => {
  const pre = read('developers/index.html').match(/<pre><code>\{[\s\S]*?<\/code><\/pre>/)[0];
  for (const line of pre.replace(/<[^>]+>/g, '').split('\n')) assert.ok(line.length <= 58, `receipt line too long: ${line}`);
  assert.match(pre, /\n  "statement": \{\n    "source": "assistant",\n    "claim": "shared context withdrawn"\n  \},/);
  assert.match(pre, /\n  "authority": \{\n    "system": "case store \(example\)",\n    "status": 410,\n    "code": "CASE_REVOKED",\n    "cache": "no-store"\n  \},/);
});
