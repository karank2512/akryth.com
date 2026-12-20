// /request-access/: exact copy, mailto-only behavior, no form. Pure ASCII (non-ASCII via escapes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read, exists, textOf } from './lib/site.mjs';

const html = read('request-access/index.html');
const main = html.match(/<main id="main">([\s\S]*?)<\/main>/)[1];

test('heading and supporting copy are verbatim', () => {
  assert.match(main, /<h1 id="ra-h">request access\.<\/h1>/);
  assert.ok(main.includes('<p>Akryth is an independent research prototype exploring verification for AI systems that handle sensitive information, involve human reviewers or act on behalf of users.</p>'));
  assert.ok(main.includes("<p>Tell us about a workflow you'd like us to study, or share feedback on the prototype.</p>"));
  assert.doesNotMatch(main, /early access|opening|what you'd like to verify/i);
});

test('title and descriptions describe research enquiries and prototype feedback by email', () => {
  assert.ok(html.includes('<title>Request access &amp; research enquiries | Akryth</title>'));
  assert.ok(html.includes('<meta property="og:title" content="Request access &amp; research enquiries | Akryth">'));
  assert.ok(html.includes('<meta name="twitter:title" content="Request access &amp; research enquiries | Akryth">'));
  const want = 'Share feedback on the Akryth research prototype or suggest a workflow to study by email.';
  for (const tag of ['<meta name="description" content="', '<meta property="og:description" content="', '<meta name="twitter:description" content="']) {
    assert.ok(html.includes(`${tag}${want}">`), tag);
  }
  assert.ok(html.includes('<link rel="canonical" href="https://www.akryth.com/request-access/">'));
});

test('primary action is a plain mailto link with an explicit email-app note', () => {
  const cta = main.match(/<a class="mail-cta" href="([^"]+)" aria-describedby="mail-note">([^<]+)<\/a>/);
  assert.ok(cta, 'mail cta');
  assert.equal(cta[1], 'mailto:founders@akryth.com');
  assert.match(cta[2], /founders@akryth\.com/);
  assert.match(main, /<p class="mail-note" id="mail-note">clicking this opens your email app/);
  assert.match(main, /nothing is sent until you send it yourself/);
  assert.match(main, /or copy the address: <span>founders@akryth\.com<\/span>/);
  const css = read('assets/site.css');
  assert.match(css, /\.mail-cta\{[^}]*min-height:56px/, 'tap target at least 44px');
  assert.match(css, /\.mail-cta:focus-visible\{outline:2px solid var\(--warm\)/, 'visible focus ring');
});

test('guide says what to include and reminds visitors not to send confidential data', () => {
  const text = textOf(main).replace(/\s+/g, ' ');
  const items = [...main.matchAll(/<li><span class="t">([^<]+)<\/span>(?:<span class="d">([^<]+)<\/span>)?<\/li>/g)].map((m) => [m[1], m[2] || '']);
  assert.deepEqual(items, [
    ['your name', ''],
    ['your affiliation or team', 'optional.'],
    ['your role', 'optional.'],
    ['workflow or feedback', 'the workflow you would like us to study, a research question, or feedback on the prototype.'],
  ]);
  assert.doesNotMatch(text, /company or organisation|what you would like to verify|evaluate/);
  assert.match(text, /please do not send confidential information or real user conversations/);
});

test('privacy and home links are present, and nothing submits or tracks', () => {
  assert.ok(main.includes('We use your details only to respond to your correspondence. <a href="/privacy/">Privacy policy</a>'));
  assert.ok(main.includes('<a href="/">return to akryth</a>'));
  assert.doesNotMatch(html, /<form\b|<input\b|<textarea\b|<select\b|<button\b/i);
  assert.doesNotMatch(html, /\/api\/|fetch\(|request received/i);
  const scripts = [...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]);
  assert.deepEqual(scripts, ['<script src="/assets/site.js" defer>']);
  assert.equal(exists('assets/request-access.js'), false);
  assert.equal(exists('api/request-access.js'), false);
});

test('the request access page uses no em dash and keeps the right arrow', () => {
  assert.doesNotMatch(html, /\u2014|&mdash;/);
  assert.match(main, /&rarr;<\/a>/);
});
