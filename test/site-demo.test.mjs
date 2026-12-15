import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const html = read('demo/index.html');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
function createElement() {
  return { textContent: '', hidden: true, children: [], attrs: {}, handlers: {},
    setAttribute(key, value) { this.attrs[key] = value; },
    replaceChildren(...nodes) { this.children = nodes; },
    addEventListener(event, fn) { this.handlers[event] = fn; },
    focus() { this.focused = (this.focused || 0) + 1; }, click() { if (!this.disabled) this.handlers.click(); } };
}
function boot() {
  const nodes = Object.fromEntries(['back', 'next', 'dialogue', 'outcome', 'brief', 'position', 'walkthrough'].map(id => [id, createElement()]));
  const buttons = Array.from({ length: 3 }, createElement);
  vm.runInNewContext(script, { document: { getElementById: id => nodes[id], querySelectorAll: () => buttons, createElement } });
  return { nodes, buttons };
}
test('walkthrough picks prewritten frames, goes back, replays, and resets on scene change', () => {
  const { nodes, buttons } = boot();
  assert.equal(nodes.walkthrough.hidden, false);
  assert.equal(nodes.position.textContent, 'Step 1 of 2');
  assert.equal(nodes.back.disabled, true);
  assert.equal(nodes.outcome.textContent, 'No case shown');
  buttons[1].click();
  assert.equal(buttons[1].attrs['aria-pressed'], 'true');
  assert.equal(buttons[0].attrs['aria-pressed'], 'false');
  nodes.next.click();
  assert.equal(nodes.outcome.textContent, 'No case shown');
  nodes.next.click();
  assert.equal(nodes.position.textContent, 'Step 3 of 3');
  assert.equal(nodes.outcome.textContent, 'Flagged for human review');
  assert.equal(nodes.dialogue.children.length, 3);
  nodes.back.click();
  assert.equal(nodes.dialogue.children.length, 2);
  assert.equal(nodes.next.focused, undefined, 'focus does not move while Back remains enabled');
  nodes.back.click();
  assert.equal(nodes.position.textContent, 'Step 1 of 3');
  assert.equal(nodes.back.disabled, true);
  assert.equal(nodes.next.focused, 1, 'focus moves to Next only when Back becomes disabled');
  nodes.next.click();
  nodes.next.click();
  assert.equal(nodes.next.textContent, 'Replay scene');
  nodes.next.click();
  assert.equal(nodes.dialogue.children.length, 1);
  buttons[2].click();
  nodes.next.click();
  assert.equal(nodes.outcome.textContent, 'Draft held before delivery');
  assert.match(nodes.dialogue.children[1].textContent, /not delivered/);
});
test('public walkthrough exposes neither free text nor a deployed model API', () => {
  assert.doesNotMatch(html, /<(?:form|textarea|input)\b|contenteditable|<script\s+src/i);
  assert.doesNotMatch(script, /\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|eval)\b/);
  assert.match(html, /connect-src 'none'; form-action 'none'/);
  assert.equal(existsSync(new URL('../api/_lib.mjs', import.meta.url)), false);
  const config = JSON.parse(read('vercel.json'));
  assert.equal(config.functions, undefined);
  assert.equal(config.rewrites, undefined);
  const firstControl = html.indexOf('data-scene="0"');
  for (const expected of ['href="tel:988"', 'href="/privacy/"', 'href="/terms/"', 'No one monitors']) {
    const found = html.indexOf(expected);
    assert.ok(found >= 0 && found < firstControl, expected);
  }
  assert.match(html, /does not analyze messages or use a model/);
  assert.match(html, /does not show a system detecting patterns across messages/);
  assert.doesNotMatch(read('index.html') + read('privacy/index.html'), /github\.com\/karank2512\/akryth\.com/);
});
