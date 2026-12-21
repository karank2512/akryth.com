// Privacy and terms describe the actual mailto-only behavior and the retired walkthrough. Pure ASCII.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read, textOf } from './lib/site.mjs';

const privacy = textOf(read('privacy/index.html')).replace(/\s+/g, ' ');
const terms = textOf(read('terms/index.html')).replace(/\s+/g, ' ');

test('both drafts state their status and give the contact address', () => {
  for (const t of [privacy, terms]) {
    assert.match(t, /not been reviewed by a lawyer/);
    assert.match(t, /founders@akryth\.com/);
  }
});

test('privacy states there are no forms, no server-side collection and no tracking', () => {
  assert.match(privacy, /no web submission forms, no server-side form collection and no submission tracking/);
  assert.match(privacy, /sets no cookies, runs no analytics scripts and uses no browser storage/);
  assert.match(privacy, /hosting provider, which may keep normal request logs/);
  assert.match(privacy, /its pages load only files from this site: pages, stylesheets, scripts that run the animations and fictional interactive examples, self-hosted fonts and images/);
  assert.match(privacy, /run entirely in your browser; they send nothing about you/);
  assert.doesNotMatch(privacy, /a small script for gentle reveals and the walkthrough|walkthrough on the home page only loads its images/);
});

test('privacy describes the request access page as it is: a mailto draft and a Copy address button', () => {
  assert.match(privacy, /the request access page has no form\. its link opens your own email app with a draft message to founders@akryth\.com ?, and nothing is sent unless you send it yourself\. its copy address button only copies that address to your clipboard\./);
});

test('privacy explains email correspondence, its single purpose, and the reminder', () => {
  assert.match(privacy, /opens your own email app/);
  assert.match(privacy, /correspond with us directly by email/);
  assert.match(privacy, /solely to respond to your research enquiry or prototype feedback/);
  assert.doesNotMatch(privacy, /early access/);
  assert.match(privacy, /please do not send confidential information or real user conversations/);
  assert.match(privacy, /ask us to delete your correspondence/);
});

test('terms reflect the retired demo and email-based access requests', () => {
  assert.match(terms, /the earlier interactive walkthrough has been retired/);
  assert.match(terms, /its old address now leads to the request access page/);
  assert.match(terms, /research enquiries and prototype feedback are sent by email/);
  assert.match(terms, /sending an email does not create an agreement, and it does not oblige either side to anything/);
  assert.match(terms, /nothing on this site is an offer of a service/);
  assert.doesNotMatch(terms, /early access/);
  assert.doesNotMatch(terms, /try the (synthetic|live) demo/);
  assert.match(terms, /shows fictional, illustrative interactive examples/);
  assert.doesNotMatch(terms, /recorded stills/);
});

test('reader-facing copy never spells out a retired route (the redirects live only in vercel.json)', () => {
  const route = /(?<![\w-])\/(demo|docs)(?![\w-])/;
  for (const f of ['terms/index.html', 'privacy/index.html', 'README.md']) assert.doesNotMatch(read(f), route, f);
});

test('privacy and terms metadata refer to request access by email, not a form', () => {
  const tags = [
    /<meta name="description" content="([^"]+)">/,
    /<meta property="og:description" content="([^"]+)">/,
    /<meta name="twitter:description" content="([^"]+)">/,
  ];
  for (const f of ['privacy/index.html', 'terms/index.html']) {
    const html = read(f);
    for (const rx of tags) {
      const m = html.match(rx);
      assert.ok(m, `${f} missing meta tag ${rx}`);
      assert.match(m[1], /request access by email/i, `${f} meta must describe request access by email`);
      assert.doesNotMatch(m[1], /request access form/i, `${f} meta must not refer to a form`);
    }
  }
});
