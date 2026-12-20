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
});

test('privacy explains email correspondence, its single purpose, and the reminder', () => {
  assert.match(privacy, /opens your own email app/);
  assert.match(privacy, /correspond with us directly by email/);
  assert.match(privacy, /solely to respond to your early access enquiry/);
  assert.match(privacy, /please do not send confidential information or real user conversations/);
  assert.match(privacy, /ask us to delete your correspondence/);
});

test('terms reflect the retired demo and email-based access requests', () => {
  assert.match(terms, /the earlier interactive walkthrough has been retired/);
  assert.match(terms, /its old address now leads to the request access page/);
  assert.match(terms, /requests are made by email/);
  assert.match(terms, /does not create an agreement/);
  assert.doesNotMatch(terms, /try the (synthetic|live) demo/);
});

test('reader-facing copy never spells out a retired route (the redirects live only in vercel.json)', () => {
  const route = /(?<![\w-])\/(demo|docs)(?![\w-])/;
  for (const f of ['terms/index.html', 'privacy/index.html', 'README.md']) assert.doesNotMatch(read(f), route, f);
});
