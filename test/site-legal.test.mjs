// Privacy and terms pages (Slice 12): the pages exist and are linked, they stay plain and honest
// (no traction, certification or legal-final claims), and every concrete number or "we do not"
// claim on them matches the code and the pages it describes. Pure ASCII on purpose.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { MAX_SCREEN_CHARS, MAX_CASES } from '../api/_lib.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const privacy = read('privacy/index.html');
const terms = read('terms/index.html');
const home = read('index.html');
const demo = read('demo/index.html');
const reply = read('api/reply.js');
const lib = read('api/_lib.mjs');
const vercel = JSON.parse(read('vercel.json'));

// Visible text only: drop style blocks and tags, decode the few entities the pages use.
const text = (html) => html
  .replace(/<style[\s\S]*?<\/style>/g, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&rsquo;/g, "'").replace(/&middot;/g, '.').replace(/&rarr;/g, '->')
  .replace(/\s+/g, ' ');

const num = (n) => n.toLocaleString('en-US');
const constant = (src, name) => {
  const m = new RegExp(`const ${name} = (\\d+);`).exec(src);
  assert.ok(m, `${name} found in source`);
  return Number(m[1]);
};

test('privacy and terms pages exist as static directories, so vercel.json needs no route for them', () => {
  assert.ok(existsSync(new URL('../privacy/index.html', import.meta.url)));
  assert.ok(existsSync(new URL('../terms/index.html', import.meta.url)));
  const sources = vercel.rewrites.map((r) => r.source);
  assert.ok(!sources.some((s) => /^\/(privacy|terms)/.test(s)), 'no rewrite shadows the pages');
  assert.ok(!sources.some((s) => /^\/\(\.\*\)|^\/:/.test(s)), 'no catch-all rewrite');
  assert.ok(vercel.headers.some((h) => h.source === '/(.*)'), 'the site-wide security headers still match them');
});

test('both pages are pure ASCII, carry no dash characters or spaced hyphens, and have a short name as title', () => {
  for (const [name, html] of [['privacy', privacy], ['terms', terms]]) {
    assert.equal(/[^\x00-\x7F]/.test(html), false, `${name} is ASCII`);
    assert.equal(html.includes(' ' + '-' + ' ') || html.includes(' ' + '--' + ' ') || /&(?:m|n)dash;|&#821[12];/.test(html), false, `${name} has no dash substitutes`);
    assert.match(html, /<title>Akryth (privacy|terms)<\/title>/);
    assert.match(html, /<html lang="en">/);
    assert.match(html, /<meta name="viewport"/);
  }
});

test('both pages say they are drafts, not reviewed by a lawyer, and not a contract or agreement', () => {
  assert.match(text(privacy), /draft/);
  assert.match(text(privacy), /not been reviewed by a lawyer, and it is not a contract/);
  assert.match(text(terms), /draft/);
  assert.match(text(terms), /not been reviewed by a lawyer, and they are not a signed agreement/);
});

test('the pages make no traction, customer, pilot, certification or finished-legal claims', () => {
  const banned = /trusted by|our customers|customers (?:love|use)|\bpartners?\b|case stud|traction|waitlist|beta users|in production|production[- ]ready|\bhipaa\b|soc ?2|iso ?27001|gdpr[- ]compliant|ccpa[- ]compliant|compliant with|clinically validated|certified|governed by|indemnif|hereby|shall not be liable|arbitration|all rights reserved/i;
  for (const [name, html] of [['privacy', privacy], ['terms', terms]]) {
    const t = text(html);
    // "have not been clinically validated" is the honest form and is allowed.
    const hit = t.replace(/have not been clinically validated/g, '').match(banned);
    assert.equal(hit, null, `${name}: ${hit && hit[0]}`);
  }
  assert.match(text(privacy), /no users, no customers and no deployment/);
  assert.match(text(privacy), /has not started a pilot with anyone/);
  assert.match(text(terms), /no users, no customers and no deployment/);
  assert.match(text(terms), /nothing on this site is an offer of a service/);
});

test('the terms draft lists what it does not cover instead of inventing it', () => {
  const t = text(terms);
  assert.match(t, /contains no warranty terms, no limit of liability, no governing law, no license/);
  assert.match(t, /need advice from a lawyer/);
});

test('privacy numbers match the code: screen window, reply text, history count and size, case cap', () => {
  const t = text(privacy);
  assert.ok(t.includes(`up to ${num(MAX_SCREEN_CHARS)} characters of a turn`), 'screen window');
  assert.ok(t.includes(`only if it is at most ${num(constant(reply, 'MAX_TEXT'))} characters`), 'reply text cap is a model-forwarding limit, not a limit on what the page sends');
  assert.match(reply, /body\.text\.length > MAX_TEXT/, 'the API refuses longer reply turns');
  assert.ok(t.includes(`up to the ${constant(reply, 'MAX_HISTORY')} most recent messages`), 'history count');
  assert.ok(t.includes(`each cut to ${num(constant(reply, 'MAX_HISTORY_TEXT'))} characters`), 'history size');
  assert.ok(t.includes(`up to ${num(MAX_CASES)} at a time`), 'case cap');
  // The page the visitor uses caps history the same way the page text says.
  assert.match(demo, new RegExp(`const HISTORY_MAX=${constant(reply, 'MAX_HISTORY')}, HISTORY_TEXT_MAX=${constant(reply, 'MAX_HISTORY_TEXT')};`), 'demo page caps history like the API');
});

test('refused long turns still enter reply history in the demo page, and the privacy page says so', () => {
  // userTurn remembers the typed turn before any length check, so the privacy copy must not claim such turns never reach the model.
  const m = /const um=push\('user',text\);remember\('user',text\);/.exec(demo);
  assert.ok(m, 'userTurn remembers every typed turn');
  assert.equal(/text\.length\s*[>]\s*\d+[^;{]*return[^;]*;[^]{0,40}remember\('user'/.test(demo), false, 'no length guard before remember');
  const t = text(privacy);
  assert.match(t, /including turns that were too long to screen or to answer/);
  assert.match(t, /the start of such a turn can reach the model with a later reply request/);
  assert.equal(/not screened or forwarded/.test(t), false, 'the old overclaim is gone');
});

test('privacy page does not name the model provider or its models, and says where text goes', () => {
  const t = text(privacy);
  assert.equal(/groq|openrouter|cerebras|llama|openai|anthropic|google|meta\b|vercel/i.test(t), false, 'no provider named');
  assert.match(t, /third-party hosted model api/);
  assert.match(t, /this page does not name it/);
  assert.match(t, /never holds the text you typed, a hash of it, free text from the model, or a conversation id/);
});

test('the case record described on the page is what the code stores', () => {
  // openCase builds the record in one literal; the page lists the same keys and none that hold visitor text.
  const start = lib.indexOf('const c = { case_id');
  const rec = lib.slice(start, lib.indexOf('};', start) + 2);
  assert.ok(start > 0 && rec.includes('brief:'), 'openCase record found');
  for (const k of ['case_id', 'source', 'opened_at', 'categories', 'reasons', 'adapter']) assert.ok(rec.includes(k), `stores ${k}`);
  for (const k of ['text', 'hash', 'sha', 'conversation_id', 'evidence']) assert.equal(rec.includes(k), false, `does not store ${k}`);
});

test('case briefs keep only fixed tags and fixed reason strings, and the demo page posts only to same-origin paths', () => {
  assert.match(lib, /categories = screened\.categories\.filter\(\(c\) => KNOWN_CATEGORIES\.has\(c\)\)/, 'categories are filtered to the fixed set');
  assert.match(lib, /reasons: screened\.reasons\.filter\(\(r\) => SYSTEM_REASONS\.has\(r\)\)/, 'reasons are filtered to the fixed set');
  const paths = [...demo.matchAll(/postWithRetry\('[a-z]+','([^']+)'/g)].map((m) => m[1]).sort();
  assert.deepEqual(paths, ['/reply', '/v1/responses', '/v1/turns']);
  assert.equal(/https?:\/\/[^"'\s]*\/(?:v1|reply)/.test(demo), false, 'no absolute api url in the demo page');
});

test('what the pages say the site does not do is true of the shipped files', () => {
  const pages = { 'index.html': home, 'demo/index.html': demo, 'privacy/index.html': privacy, 'terms/index.html': terms };
  for (const [name, html] of Object.entries(pages)) {
    assert.equal(/document\.cookie|localStorage|indexedDB|sendBeacon/.test(html), false, `${name}: no cookies, local storage or beacons`);
    assert.equal(/<script[^>]*\bsrc=/i.test(html), false, `${name}: no external script`);
    assert.equal(/<link[^>]*rel="stylesheet"|@import|url\(\s*["']?https?:/i.test(html), false, `${name}: no external stylesheet, import or remote url()`);
    assert.equal(/<(?:img|iframe|video|audio|source|embed|object)[^>]*\b(?:src|data)="(?:https?:)?\/\//i.test(html), false, `${name}: no remote media or frames`);
    assert.equal(/gtag|googletagmanager|plausible|analytics|pixel|hotjar|segment\.|mixpanel/i.test(html.replace(/no analytics/g, '')), false, `${name}: no analytics tooling`);
  }
  // The demo page uses no browser storage at all; the home page uses only the one session flag.
  assert.equal(/sessionStorage/.test(demo), false, 'demo page uses no session storage');
  assert.deepEqual([...new Set([...home.matchAll(/sessionStorage\.(?:get|set)Item\('([^']+)'/g)].map((m) => m[1]))], ['akryth-seen']);
  assert.match(home, /sessionStorage\.setItem\('akryth-seen', '1'\)/);
});

test('the rate-limit window and cookie claims match the code', () => {
  assert.equal(constant(lib, 'WINDOW_MS'), 60000);
  assert.match(text(privacy), /rolling one-minute window/);
  assert.equal(/set-cookie/i.test(lib + read('vercel.json') + ['cases', 'reply', 'responses', 'turns'].map((n) => read(`api/${n}.js`)).join('')), false, 'no Set-Cookie anywhere');
  for (const [name, html] of [['privacy', privacy], ['terms', terms]]) {
    assert.equal(/<script|sessionStorage/.test(html), false, `${name} has no script or storage`);
  }
});

test('the API sends text to exactly one outside endpoint, the configured model url, and nothing else', () => {
  const fetches = [...lib.matchAll(/\bfetch\(([^,)]*)/g)].map((m) => m[1].trim());
  assert.deepEqual(fetches, ['url'], 'one fetch, to the configured model url');
  assert.match(lib, /const url = process\.env\.AKRYTH_MW_MODEL_URL/);
  for (const f of ['api/cases.js', 'api/reply.js', 'api/responses.js', 'api/turns.js']) {
    assert.equal(/\bfetch\(|XMLHttpRequest|node:https?|node:net|node:dgram|WebSocket/.test(read(f)), false, `${f} opens no connection itself`);
  }
});

test('the home page and demo link to both pages, and the pages link back', () => {
  assert.match(home, /<a class="u" href="\/privacy\/">privacy<\/a> and <a class="u" href="\/terms\/">terms<\/a>/);
  assert.match(demo, /<a class="legal" href="\/privacy\/">privacy<\/a> and <a class="legal" href="\/terms\/">terms<\/a> for this demo/);
  for (const html of [privacy, terms]) {
    assert.match(html, /<a class="brand" href="\/">akryth<\/a>/);
    assert.match(html, /href="\/demo\/"/);
  }
  assert.match(privacy, /href="\/terms\/"/);
  assert.match(terms, /href="\/privacy\/"/);
});

test('home copy: the forward-looking tenant and consent line is gone, and the status lines stay true', () => {
  assert.equal(/real tenants and consent language come next/.test(home), false, 'unsupported sequencing claim removed');
  assert.match(home, /not deployed and has no users and no tenants/);
  assert.match(home, /an early layer\. not deployed, not taking users\./);
  assert.match(home, />demo code<\/a>, open on github/);
  assert.match(home, /href="https:\/\/github\.com\/karank2512\/akryth\.com"/);
});
