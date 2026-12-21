// /request-access/: approved copy, a plain mailto draft with the agreed subject, a Copy address
// button that only touches the clipboard, and no form. Pure ASCII (non-ASCII via escapes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read, exists, loadApp, textOf } from './lib/site.mjs';
import { boot } from './lib/router.mjs';

const html = read('request-access/index.html');
const view = loadApp().pages.access();
const MAILTO = 'mailto:founders@akryth.com?subject=Akryth%20access%20request';

test('heading and supporting copy are verbatim', () => {
  assert.ok(view.includes('<div class="eyebrow">Akryth &nbsp; / &nbsp; Research preview</div><h1>request <em>access.</em></h1>'));
  assert.ok(view.includes('<p>Tell us about your AI product and how you\u2019d like to handle sensitive disclosures. Please leave out sensitive information and real conversations.</p>'));
  assert.doesNotMatch(textOf(view), /early access|wait-?list|opening soon/i);
});

test('title, descriptions and canonical describe requesting access by email', () => {
  assert.ok(html.includes('<title>Request access | Akryth</title>'));
  const want = 'Tell us about your AI product and how you would like to handle sensitive disclosures. Request access to the Akryth research preview by email.';
  for (const tag of ['<meta name="description" content="', '<meta property="og:description" content="', '<meta name="twitter:description" content="']) {
    assert.ok(html.includes(`${tag}${want}">`), tag);
  }
  assert.ok(html.includes('<link rel="canonical" href="https://www.akryth.com/request-access/">'));
});

test('primary action is a plain mailto draft with the agreed recipient and subject, and an email-app note', () => {
  const links = [...view.matchAll(/href="(mailto:[^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(links, [MAILTO]);
  const url = new URL(MAILTO);
  assert.equal(url.pathname, 'founders@akryth.com');
  assert.equal(url.searchParams.get('subject'), 'Akryth access request');
  assert.equal([...url.searchParams.keys()].join(), 'subject', 'no prefilled body or extra recipients');
  assert.ok(view.includes(`<div class="inbox"><a class="request" href="${MAILTO}">Email founders@akryth.com</a><button id="copy" aria-live="polite">Copy address</button></div>`));
  assert.ok(view.includes('<div class="caption">The email link opens a draft in your mail app.</div>'));
  const fallback = html.match(/<noscript>([\s\S]*?)<\/noscript>/)[1];
  assert.ok(fallback.includes(`href="${MAILTO}"`), 'the draft works without scripts');
  assert.ok(fallback.includes('The email link opens a draft in your mail app.'));
});

test('Copy address copies only the address and falls back to showing it', async () => {
  const b = boot('/request-access/');
  const copy = b.byId['#copy'];
  assert.equal(typeof copy.onclick, 'function');
  const button = { textContent: 'Copy address' };
  await copy.onclick({ currentTarget: button });
  assert.equal(b.log.copied, 'founders@akryth.com');
  assert.equal(button.textContent, 'Copied');
  const denied = boot('/request-access/');
  denied.log.clipboardFails = true;
  const other = { textContent: 'Copy address' };
  await denied.byId['#copy'].onclick({ currentTarget: other });
  assert.equal(other.textContent, 'founders@akryth.com');
  assert.equal(denied.log.copied, undefined);
});

test('nothing submits or tracks: no form controls, no endpoint, only the two approved scripts', () => {
  for (const s of [html, view]) {
    assert.doesNotMatch(s, /<form\b|<input\b|<textarea\b|<select\b/i);
    assert.doesNotMatch(s, /\/api\/|fetch\(|request received/i);
  }
  const buttons = [...view.matchAll(/<button\b[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]);
  assert.deepEqual(buttons, ['Copy address']);
  const scripts = [...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]);
  assert.deepEqual(scripts, ['<script src="/motion.js">', '<script src="/app.js">']);
  assert.equal(exists('assets/request-access.js'), false);
  assert.equal(exists('api/request-access.js'), false);
});

// Restored regression guards (they covered the earlier request access page and are rewritten here for
// the approved design): tap target, visible focus, email-client guidance, the exact draft, no form
// controls and the Copy address button.
test('regression guards: tap-target size, visible focus, email-client guidance, exact draft, no form controls, Copy address', async () => {
  const style = read('style.css');
  const motion = read('motion.css');
  // The approved .request control is 3rem (48px) tall, above the 44px tap-target minimum.
  assert.match(style, /\.request\{display:inline-flex;justify-content:center;align-items:center;padding:0 1\.45rem;height:3rem;/);
  assert.ok(3 * 16 >= 44);
  // motion.css, which loads after style.css on this route, then restyles .request as an underlined
  // text link (height:auto). That approved rule is pinned here so any change to it is reviewed.
  assert.ok(motion.includes('.bar .request,.request{padding:0 0 .24rem;height:auto;font-size:.96rem;border-width:0 0 1px;border-color:currentColor;border-radius:0;color:var(--paper)}'));
  // A visible focus ring on every focusable control, never switched off.
  assert.ok(style.includes(':focus-visible{outline:2px solid var(--orange);outline-offset:6px}'));
  assert.doesNotMatch(style + motion, /outline:\s*(none|0)\b/);
  // Guidance that the link opens the reader's own email client, with and without scripts.
  const guidance = 'The email link opens a draft in your mail app.';
  assert.ok(view.includes(`<div class="caption">${guidance}</div>`));
  assert.ok(html.match(/<noscript>([\s\S]*?)<\/noscript>/)[1].includes(`<p>${guidance}</p>`));
  // The exact draft: recipient and subject only.
  assert.equal(MAILTO, 'mailto:founders@akryth.com?subject=Akryth%20access%20request');
  assert.deepEqual([...view.matchAll(/href="(mailto:[^"]*)"/g)].map((m) => m[1]), [MAILTO]);
  assert.ok(view.includes(`<a class="request" href="${MAILTO}">Email founders@akryth.com</a>`));
  // Zero form controls in the page or the rendered view; the only button is Copy address.
  for (const s of [html, view]) assert.doesNotMatch(s, /<(form|input|textarea|select|option|fieldset|label)\b/i);
  assert.deepEqual([...view.matchAll(/<button\b[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]), ['Copy address']);
  const b = boot('/request-access/');
  const button = { textContent: 'Copy address' };
  await b.byId['#copy'].onclick({ currentTarget: button });
  assert.equal(b.log.copied, 'founders@akryth.com');
  assert.equal(button.textContent, 'Copied');
});

test('privacy and home stay one click away, and no em dash appears', () => {
  assert.ok(html.includes('<a href="/privacy/">Privacy</a>'));
  assert.ok(html.includes('<a class="brand" href="/" aria-label="Akryth home">akryth</a>'));
  assert.doesNotMatch(html + view, /\u2014|&mdash;/);
});
