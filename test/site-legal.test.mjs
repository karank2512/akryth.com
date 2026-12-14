import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const privacy = read('privacy/index.html'), terms = read('terms/index.html');
test('legal drafts link to the walkthrough, label their status, and describe the same public behavior', () => {
  for (const page of [privacy, terms]) {
    assert.match(page, /has not been reviewed by a lawyer/);
    assert.match(page, /<a href="\/demo\/">walkthrough<\/a>/);
    assert.match(page, /mailto:founders@akryth\.com/);
    assert.doesNotMatch(page, /hosted model|demo api|github\.com/i);
  }
  assert.match(privacy, /provider may keep normal request logs/);
  assert.match(privacy, /choosing a scene or step does not send any additional request/);
  assert.match(terms, /not a crisis line/);
  assert.match(terms, /href="tel:988"/);
});
