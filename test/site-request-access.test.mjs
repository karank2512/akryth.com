// /request-access/: exact copy, mailto-only behavior, no form. Pure ASCII (non-ASCII via escapes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read, exists, textOf } from './lib/site.mjs';

const html = read('request-access/index.html');
const main = html.match(/<main id="main">([\s\S]*?)<\/main>/)[1];

test('heading and supporting copy are verbatim', () => {
  assert.match(main, /<h1 id="ra-h">request access\.<\/h1>/);
  assert.ok(main.includes('<p>Akryth is opening early access to teams building AI systems that handle sensitive information, involve human reviewers or act on behalf of users.</p>'));
  assert.ok(main.includes("<p>Tell us what you're building and what you'd like to verify.</p>"));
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
  for (const needle of ['your name', 'your company or organisation', 'your role', 'optional.', 'what you would like to verify', 'the AI application, the workflows you are building']) {
    assert.ok(text.includes(needle), needle);
  }
  assert.match(text, /please do not send confidential information or real user conversations/);
});

test('privacy and home links are present, and nothing submits or tracks', () => {
  assert.ok(main.includes('We use your details to respond to your enquiry. <a href="/privacy/">Privacy policy</a>'));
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
