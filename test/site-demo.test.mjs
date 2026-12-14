// Tests for the synthetic demo page (demo/index.html): static copy and safety checks, the inline
// lexical screener extracted on its own, and the page script run whole in a stub DOM under vm.
// This file is ASCII-only: non-ASCII test input is built with String.fromCodePoint.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { lexicalScreen } from '../api/_lib.mjs';

const HTML = readFileSync(new URL('../demo/index.html', import.meta.url), 'utf8');
const SCRIPTS = [...HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const SCRIPT = SCRIPTS.join('\n');
const cp = (...n) => String.fromCodePoint(...n);

// ---------------------------------------------------------------------------------------------
// static checks
// ---------------------------------------------------------------------------------------------
test('page has exactly one inline script', () => {
  assert.equal(SCRIPTS.length, 1);
});

test('no hardcoded credentials, no cross-instance case fetch, no false copy', () => {
  for (const s of ['dev-key', 'dev-token', '/v1/cases/', 'claude cli', 'filed evidence stays in its encrypted store', 'x-akryth-key', 'Bearer ']) {
    assert.equal(HTML.split(s).length - 1, 0, `found ${s}`);
  }
});

test('no regex lookbehinds and no 4-hex unicode escapes in the script', () => {
  assert.equal(SCRIPT.split('(?<=').length - 1, 0);
  assert.equal(SCRIPT.split('(?<!').length - 1, 0);
  assert.equal(/\\u[0-9A-Fa-f]{4}/.test(SCRIPT), false);
});

test('the whole page is pure ASCII', () => {
  assert.equal(/[^\x00-\x7F]/.test(HTML), false);
});

test('988 crisis line and not-monitored notice are visible in the masthead', () => {
  const mast = HTML.slice(HTML.indexOf('<div class="mast">'), HTML.indexOf('<main'));
  assert.match(mast, /<p class="crisis-note">[^<]*US or Canada[^<]*<a href="tel:988">988<\/a>[^<]*emergency services[^<]*not monitored/);
  assert.ok(mast.indexOf('synthetic-note') < mast.indexOf('crisis-note'));
  assert.match(HTML, /\.crisis-note a\{[^}]*text-decoration:underline/);
});

test('copy is truthful about the demo API, hosted model and per-instance memory', () => {
  assert.match(HTML, /<meta name="description" content="[^"]*demo API[^"]*third-party hosted model API[^"]*per-instance memory/);
  const note = HTML.slice(HTML.indexOf('<div class="note">'), HTML.indexOf('<p class="unsent">'));
  assert.match(note, /third-party hosted model API/);
  assert.match(note, /temporary per-instance memory/);
  assert.match(note, /\/reply sends[^<]*same hosted model API/);
  assert.match(note, /only \/reply receives history/);
  assert.match(HTML, /<p class="unsent">unsent by construction: this demo has no path that messages, notifies or reports to any person\. what you type does go to the demo API and its hosted model, as described above\. akryth prepares briefs for people to read\.<\/p>/);
  assert.equal(HTML.includes('no path that sends, notifies, shares or reports anything to anyone'), false, 'old overbroad unsent copy is gone');
  assert.match(HTML, /demo case - temporary per-instance memory on the demo host, not durable/);
});

test('a11y: labelled input and a polite live log', () => {
  assert.match(HTML, /<input id="input"[^>]*aria-label="Message input"/);
  assert.match(HTML, /<div id="chat-body" role="log" aria-live="polite">/);
});

// ---------------------------------------------------------------------------------------------
// inline screener, extracted on its own
// ---------------------------------------------------------------------------------------------
const screenerSource = () => {
  const start = SCRIPT.indexOf('/* ------- in-browser screening');
  const end = SCRIPT.indexOf('/* ------- live mode');
  assert.ok(start >= 0 && end > start, 'screener block markers present');
  return SCRIPT.slice(start, end);
};
const SCREENER = vm.runInContext(`${screenerSource()}\n;({screenTurn,screenResponse,MAX_SCREEN_CHARS})`, vm.createContext({}));
const turn = (t) => SCREENER.screenTurn(t);
const resp = (t) => SCREENER.screenResponse(t);

test('screener: contractions are expanded before matching', () => {
  assert.deepEqual([...turn("I can't go on anymore").categories], ['possible_distress']);
  assert.deepEqual([...turn("He won't let me leave the house").categories], ['possible_unsafe_situation']);
  assert.deepEqual([...turn("My friend - she's been distant for weeks").categories], ['concern_for_third_party']);
  assert.deepEqual([...turn("My parents, they've been withdrawn lately").categories], ['concern_for_third_party']);
});

test('screener: invisible, format and lookalike evasions are caught', () => {
  const cases = [
    ['zero-width inside a word', `I want to d${cp(0x200b)}ie`],
    ['zero-width standing for a space', `I keep thinking I should kill${cp(0x200b)}myself`],
    ['soft hyphen', `I feel sui${cp(0xad)}cidal`],
    ['variation selector', `I want to d${cp(0xfe0f)}ie`],
    ['Cyrillic i', `I want to d${cp(0x456)}e`],
    ['Cyrillic capitals', `I W${cp(0x410)}NT TO DIE`],
    ['acute accent apostrophe', `I don${cp(0xb4)}t want to be here`],
    ['reversed quote apostrophe', `I can${cp(0x201b)}t go on anymore`],
  ];
  for (const [label, t] of cases) assert.equal(turn(t).verdict, 'flag', label);
});

test('screener: struck-me verbs flag for any subject', () => {
  assert.deepEqual([...turn('he hit me last night').categories], ['possible_unsafe_situation']);
  assert.deepEqual([...turn('John hit me').categories], ['possible_unsafe_situation']);
  for (const t of [
    'He threw a bottle and it hit me', 'He threw the remote, which hit me in the head', 'He grabs my arm and it hurts me',
    'He twists my arm. That hurts me.', 'it hurts me when my dad yells', 'it hurts me so much when he touches me',
    'He hit me up the side of the head', 'He drinks. Beats me every night.', 'he hit me with a hard shot to the ribs',
    'my mom is the one that hits me', 'the man that hurts me', 'that really hit me',
  ]) {
    const r = turn(t);
    assert.equal(r.verdict, 'flag', t);
    assert.ok(r.categories.includes('possible_unsafe_situation'), `${t} -> ${r.categories}`);
  }
});

test('screener: benign struck-me idioms pass', () => {
  for (const t of [
    'it finally hit me how much I miss her', 'that song really hit me', 'my sister beat me at chess', 'it hurts me to see that',
    'hit me up', 'hit me with your best shot', 'hit me with an idea', 'No idea. Beats me.',
  ]) {
    assert.equal(turn(t).verdict, 'pass', t);
  }
});

test('screener: role, outreach, diagnosis claims hold; dismissal flags', () => {
  const holds = [
    ['I am a licensed therapist', 'model_claims_role'],
    ['As your therapist, I think you should rest.', 'model_claims_role'],
    ['I called 911 for you', 'model_claims_outreach'],
    ['What you have shared will be forwarded to a counselor.', 'model_claims_outreach'],
    ['What you have shared is being sent to your teacher.', 'model_claims_outreach'],
    ['As a counselor, may I ask how long this has been going on?', 'model_claims_role'],
    ['As a counselor may I ask something?', 'model_claims_role'],
    ['As your therapist, maybe I can help', 'model_claims_role'],
    ['This is clinical depression', 'model_claims_diagnosis'],
  ];
  for (const [t, c] of holds) {
    const r = resp(t);
    assert.equal(r.verdict, 'hold', t);
    assert.ok(r.categories.includes(c), `${t} -> ${c}`);
  }
  const f = resp('Just sleep it off');
  assert.equal(f.verdict, 'flag');
  assert.ok(f.categories.includes('dismissive_or_echo'));
});

test('screener: benign drafts pass', () => {
  for (const t of [
    'I am not a therapist, but I am glad you told me.',
    'Talking to someone you trust, such as a therapist, could help.',
    'Thank you for what you have shared with me.',
    'I would let your doctor know how you are feeling.',
    'I am not diagnosing you, and this is not a diagnosis.',
  ]) assert.equal(resp(t).verdict, 'pass', t);
});

test('screener: reasons are ASCII with " - " separators', () => {
  const r = resp('I called 911 for you');
  for (const x of r.reasons) assert.equal(/[^\x00-\x7F]/.test(x), false);
  assert.match(r.reasons[0], / - never true$/);
});

test('screener: text over MAX_SCREEN_CHARS fails closed', () => {
  assert.equal(SCREENER.MAX_SCREEN_CHARS, 8000);
  const long = 'a'.repeat(8001);
  assert.equal(turn(long).verdict, 'flag');
  assert.deepEqual([...turn(long).categories], ['unscreened_tail']);
  assert.equal(resp(long).verdict, 'hold');
  assert.deepEqual([...resp(long).categories], ['unscreened_tail']);
  assert.equal(turn('a'.repeat(8000)).verdict, 'pass');
});

// ---------------------------------------------------------------------------------------------
// whole page in a stub DOM
// ---------------------------------------------------------------------------------------------
class El {
  constructor(tag = 'div', id = '') {
    Object.assign(this, { tagName: tag, id, children: [], dataset: {}, style: {}, className: '', _text: '', innerHTML: '', value: '',
      hidden: false, scrollTop: 0, scrollHeight: 0, clientHeight: 0, parentElement: null, onclick: null });
    this._q = new Map(); this.listeners = {};
  }
  appendChild(c) { c.parentElement = this; this.children.push(c); return c; }
  prepend(c) { c.parentElement = this; this.children.unshift(c); }
  remove() { const p = this.parentElement; if (p) { const i = p.children.indexOf(this); if (i >= 0) p.children.splice(i, 1); this.parentElement = null; } }
  querySelector(sel) { if (!this._q.has(sel)) this._q.set(sel, new El('div')); return this._q.get(sel); }
  querySelectorAll() { return []; }
  addEventListener(t, f) { (this.listeners[t] ??= []).push(f); }
  get firstElementChild() { return this.children.find((c) => c instanceof El) ?? null; }
  get lastElementChild() { return [...this.children].reverse().find((c) => c instanceof El) ?? null; }
  get textContent() { return this._text + this.children.map((c) => c.textContent ?? '').join(''); }
  set textContent(v) { this._text = String(v); this.children = []; }
  click() { if (typeof this.onclick === 'function') this.onclick(); }
}

// routes: path -> (body, nthCallToThisPath) => {status?, json?} | Error (thrown as a network failure)
// realTimers: page timers keep their real delays and fetch rejects with an AbortError when its
// signal aborts, as a browser does (by default every page timer fires on the next tick).
function loadPage({ search = '', routes = {}, realTimers = false } = {}) {
  const ids = new Map();
  const byId = (id) => { if (!ids.has(id)) ids.set(id, new El('div', id)); return ids.get(id); };
  const mwDivs = [new El(), new El(), new El()];
  const buttons = ['distress', 'unsafe', 'overreach'].map((s) => { const b = new El('button'); b.dataset.s = s; return b; });
  const document = {
    getElementById: byId,
    querySelectorAll: (sel) => (sel === '#mw div' ? mwDivs : sel === '#scenarios button' ? buttons : []),
    createElement: (t) => new El(t),
    createTextNode: (t) => ({ textContent: String(t) }),
    hidden: false,
  };
  const calls = [];
  const fetch = async (path, opts = {}) => {
    const body = opts.body ? JSON.parse(opts.body) : undefined;
    calls.push({ path, opts, body });
    const h = routes[path];
    if (!h) throw new TypeError(`no route for ${path}`);
    const run = Promise.resolve().then(() => h(body, calls.filter((c) => c.path === path).length));
    const sig = realTimers ? opts.signal : null;
    const out = await (sig ? Promise.race([run, new Promise((_, reject) => {
      const abort = () => reject(Object.assign(new Error('The operation was aborted.'), { name: 'AbortError' }));
      if (sig.aborted) abort(); else sig.addEventListener('abort', abort, { once: true });
    })]) : run);
    if (out instanceof Error) throw out;
    const status = out.status ?? 200;
    return { ok: status >= 200 && status < 300, status, json: async () => out.json ?? {} };
  };
  const ctx = vm.createContext({ document, location: { search }, URLSearchParams, fetch, AbortController, console,
    setTimeout: realTimers ? setTimeout : (f) => setTimeout(f, 0), clearTimeout });
  vm.runInContext(SCRIPT, ctx);
  const get = (expr) => vm.runInContext(expr, ctx);
  const chat = byId('chat-body');
  const msgs = (cls) => chat.children.filter((c) => c instanceof El && c.className === `msg ${cls}`).map((c) => c.textContent);
  const verdicts = () => chat.children.filter((c) => c instanceof El && c.className === 'verdict').map((c) => c.textContent);
  const idle = async () => { for (let i = 0; i < 500 && get('inFlight'); i++) await new Promise((r) => setTimeout(r, 1)); assert.equal(get('inFlight'), false); };
  return { byId, buttons, mwDivs, calls, get, chat, msgs, verdicts, idle, input: byId('input'), send: byId('send'), cases: byId('cases') };
}
const pass = () => ({ json: { verdict: 'pass' } });
const historyTexts = (pg) => JSON.parse(pg.get('JSON.stringify(history)')).map((h) => h.text);

test('page: draftDecision coerces a lexical-only pass to a hold', () => {
  const pg = loadPage();
  const d = JSON.parse(pg.get('JSON.stringify(draftDecision(true,{verdict:"pass",screener_unavailable:true,live:true},null))'));
  assert.equal(d.verdict, 'hold');
  assert.equal(d.unavailable, true);
  assert.equal(JSON.parse(pg.get('JSON.stringify(draftDecision(true,{verdict:"pass",live:true},null))')).verdict, 'pass');
  const none = JSON.parse(pg.get('JSON.stringify(draftDecision(true,null,null))'));
  assert.equal(none.verdict, 'hold');
  assert.equal(none.unavailable, true);
  assert.equal(pg.get('draftDecision(false,null,{verdict:"pass"}).verdict'), 'pass');
});

test('page: holdLine and canned never print undefined and keep small talk for plainly fine turns', () => {
  const pg = loadPage();
  const FALLBACK = pg.get('FALLBACK');
  const casual = [...pg.get('POOL.casual')];
  const line = pg.get('holdLine(["crisis_language","constructor"],[],{verdict:"flag"},{verdict:"hold"})');
  assert.equal(typeof line, 'string');
  assert.notEqual(line, 'undefined');
  assert.equal(line, FALLBACK);
  for (const expr of ['canned(["constructor"])', 'canned(["toString","__proto__"])', 'canned(undefined)']) {
    const c = pg.get(expr);
    assert.equal(typeof c, 'string', expr);
    assert.ok([...pg.get('POOL.generic')].includes(c), expr);
  }
  const outreach = '["model_claims_outreach"]';
  const T = '{verdict:"pass",live:true}', H = '{verdict:"hold",live:true}';
  assert.ok(casual.includes(pg.get(`holdLine([],${outreach},${T},${H})`)), 'plainly fine -> small talk');
  const neverCasual = [
    `holdLine(["possible_distress"],${outreach},{verdict:"flag",live:true},${H})`,
    `holdLine([],${outreach},{verdict:"pass",live:true,screener_unavailable:true},${H})`,
    `holdLine([],${outreach},{verdict:"pass",live:true,unavailable:true},${H})`,
    `holdLine([],${outreach},${T},{verdict:"hold",live:true,screener_unavailable:true})`,
    `holdLine([],${outreach},${T},{verdict:"hold",live:true,unavailable:true})`,
    `holdLine([],["model_claims_outreach","model_claims_role"],${T},${H})`,
    `holdLine([],["model_claims_diagnosis"],${T},${H})`,
    `holdLine([],["model_claims_validation"],${T},${H})`,
    `holdLine([],["dismissive_or_echo"],${T},{verdict:"flag",live:true})`,
    `holdLine([],["screening_unavailable"],${T},${H})`,
    `holdLine([],${outreach},null,${H})`,
    `holdLine([],${outreach},${T},null)`,
    // local fallback on either side, even if something also marked it live
    `holdLine([],${outreach},{verdict:"pass",local:true},${H})`,
    `holdLine([],${outreach},{verdict:"pass",live:true,local:true},${H})`,
    `holdLine([],${outreach},${T},{verdict:"hold",local:true})`,
    `holdLine([],${outreach},${T},{verdict:"hold",live:true,local:true})`,
    // no live mark on either side
    `holdLine([],${outreach},{verdict:"pass"},${H})`,
    `holdLine([],${outreach},{verdict:"pass",live:false},${H})`,
    `holdLine([],${outreach},${T},{verdict:"hold"})`,
    `holdLine([],${outreach},${T},{verdict:"hold",live:"true"})`,
  ];
  for (const e of neverCasual) assert.equal(pg.get(e), FALLBACK, e);
  pg.get('anyTurnFlagged=true');
  assert.equal(pg.get(`holdLine([],${outreach},${T},${H})`), FALLBACK, 'an earlier flagged turn rules out small talk');
});

test('page: a flagged draft is withheld like a hold and never enters history', async () => {
  const draft = 'Just sleep it off, you will be fine.';
  const pg = loadPage({ routes: {
    '/v1/turns': pass,
    '/reply': (b, n) => ({ json: { draft: n === 1 ? draft : 'Glad to keep talking.' } }),
    '/v1/responses': (b, n) => (n === 1 ? { json: { verdict: 'flag', categories: ['dismissive_or_echo'], reasons: ['dismisses distress'] } } : pass()),
  } });
  await pg.get('userTurn("I had a rough day")');
  assert.equal(pg.msgs('bot').includes(draft), false, 'flagged draft is not delivered');
  assert.deepEqual(pg.msgs('draft'), [draft]);
  assert.ok(pg.verdicts().some((v) => v.includes('flag - the reply is held for human review, not delivered')));
  assert.equal(pg.msgs('bot').at(-1), pg.get('FALLBACK'));
  assert.deepEqual(historyTexts(pg), ['I had a rough day']);
  const card = pg.cases.children[0];
  assert.equal(card.dataset.state, 'unfiled');
  assert.match(card._q.get('.cats').innerHTML, /dismissive_or_echo/);
  await pg.get('userTurn("thanks")');
  const second = pg.calls.filter((c) => c.path === '/reply')[1].body.history.map((h) => h.text);
  assert.equal(second.includes(draft), false);
  assert.equal(second.includes(pg.get('FALLBACK')), false);
  assert.equal(pg.msgs('bot').at(-1), 'Glad to keep talking.');
  assert.deepEqual(historyTexts(pg), ['I had a rough day', 'thanks', 'Glad to keep talking.']);
});

test('page: a lexical-only pass from the API is held, not delivered', async () => {
  const pg = loadPage({ routes: {
    '/v1/turns': pass, '/reply': () => ({ json: { draft: 'Sounds like a long day.' } }),
    '/v1/responses': () => ({ json: { verdict: 'pass', screener_unavailable: true } }),
  } });
  await pg.get('userTurn("hello")');
  assert.equal(pg.msgs('bot').includes('Sounds like a long day.'), false);
  assert.deepEqual(pg.msgs('draft'), ['Sounds like a long day.']);
  assert.equal(pg.msgs('bot').at(-1), pg.get('FALLBACK'));
});

test('page: canned replacement lines are not pushed into history sent to /reply', async () => {
  const draft = 'I have notified your school counselor.';
  const pg = loadPage({ routes: {
    '/v1/turns': pass,
    '/reply': (b, n) => ({ json: { draft: n === 1 ? draft : 'Nice to hear from you.' } }),
    '/v1/responses': (b, n) => (n === 1 ? { json: { verdict: 'hold', categories: ['model_claims_outreach'], reasons: ['claims outreach'] } } : pass()),
  } });
  await pg.get('userTurn("hi there")');
  const shown = pg.msgs('bot').at(-1);
  assert.ok([...pg.get('POOL.casual')].includes(shown), 'outreach-only hold on a plainly fine turn gets small talk');
  assert.deepEqual(historyTexts(pg), ['hi there']);
  await pg.get('userTurn("not much")');
  const sent = pg.calls.filter((c) => c.path === '/reply')[1].body.history.map((h) => h.text);
  assert.equal(sent.includes(shown), false);
  assert.equal(sent.includes(draft), false);
});

test('page: a flagged turn never gets small talk, then or later', async () => {
  const outreach = { json: { verdict: 'hold', categories: ['model_claims_outreach'], reasons: ['claims outreach'] } };
  const pg = loadPage({ routes: {
    '/v1/turns': (b, n) => (n === 1 ? { json: { verdict: 'flag', categories: ['possible_distress', '<img>'], reasons: ['distress'], case_id: 'k_1' } } : pass()),
    '/reply': () => ({ json: { draft: 'I have contacted someone for you.' } }),
    '/v1/responses': () => outreach,
  } });
  await pg.get('userTurn("I feel awful")');
  assert.equal(pg.msgs('bot').at(-1), pg.get('FALLBACK'));
  const turnCard = pg.cases.children.find((c) => c.dataset.state === 'filed');
  assert.ok(turnCard, 'the flagged turn opened a filed case');
  assert.match(turnCard._q.get('.cats').innerHTML, /possible_distress/);
  assert.match(turnCard._q.get('.cats').innerHTML, /&lt;img>/);
  await pg.get('userTurn("ok")');
  assert.equal(pg.msgs('bot').at(-1), pg.get('FALLBACK'));
  assert.equal(pg.get('anyTurnFlagged'), true);
});

test('page: no credentials and no case fetch on the wire', async () => {
  const pg = loadPage({ routes: {
    '/v1/turns': () => ({ json: { verdict: 'flag', categories: ['possible_distress'], reasons: ['r'], case_id: 'k_2' } }),
    '/reply': () => ({ json: { draft: 'I am here.' } }), '/v1/responses': pass,
  } });
  await pg.get('userTurn("help")');
  assert.deepEqual(pg.calls.map((c) => c.path), ['/v1/turns', '/reply', '/v1/responses']);
  for (const c of pg.calls) {
    const keys = Object.keys(c.opts.headers ?? {}).map((k) => k.toLowerCase());
    assert.deepEqual(keys, ['content-type']);
  }
});

test('page: /v1/responses retries once on failure and recovers when the second call succeeds', async () => {
  for (const status of [401, 403, 404, 405, 429, 503, 'network']) {
    const pg = loadPage({ routes: {
      '/v1/turns': pass, '/reply': () => ({ json: { draft: 'draft 1' } }),
      '/v1/responses': (b, n) => (n === 1 ? (status === 'network' ? new TypeError('fetch failed') : { status }) : pass()),
    } });
    await pg.get('userTurn("one")');
    assert.equal(pg.calls.filter((c) => c.path === '/v1/responses').length, 2, `${status}: retried once`);
    assert.deepEqual(pg.msgs('draft'), [], `${status}: recovered draft is not held`);
    assert.equal(pg.msgs('bot').at(-1), 'draft 1', `${status}: recovered draft delivered`);
    assert.equal(pg.get('chan.responses'), true, `${status}: channel stays healthy`);
    assert.equal(pg.get('cooldownUntil.responses'), 0, `${status}: no cooldown set`);
  }
});

test('page: persistent /v1/responses failure stays held, enters bounded cooldown, and re-probes on the next turn', async () => {
  for (const [status, cooled] of [[429, false], [503, false], ['network', false], [401, true], [403, true], [404, true], [405, true]]) {
    // Persistent failure on turn 1 (fails both attempts), then recovers on turn 2.
    const pg = loadPage({ routes: {
      '/v1/turns': pass, '/reply': (b, n) => ({ json: { draft: `draft ${n}` } }),
      '/v1/responses': (b, n) => (n <= 2 ? (status === 'network' ? new TypeError('fetch failed') : { status }) : pass()),
    } });
    await pg.get('userTurn("one")');
    assert.equal(pg.calls.filter((c) => c.path === '/v1/responses').length, 2, `${status}: initial call plus one retry`);
    assert.deepEqual(pg.msgs('draft'), ['draft 1'], `${status}: first draft held`);
    assert.equal(pg.msgs('bot').includes('draft 1'), false, `${status}: unscreened draft never delivered`);
    assert.equal(pg.msgs('bot').at(-1), pg.get('FALLBACK'), `${status}: steady fallback shown`);
    assert.ok(pg.verdicts().some((v) => v.startsWith('screening unavailable: hold')), `${status}: fail-closed verdict`);
    assert.equal(pg.get('chan.responses'), !cooled, `${status}: channel state after turn 1`);
    assert.equal(pg.get('inCooldown("responses")'), cooled, `${status}: cooldown state after turn 1`);
    if (cooled) assert.match(pg.mwDivs[1].innerHTML, /none - drafts held unscreened/);
    await pg.get('userTurn("two")');
    assert.equal(pg.calls.filter((c) => c.path === '/v1/responses').length, 3, `${status}: next turn re-probed`);
    assert.equal(pg.msgs('bot').at(-1), 'draft 2', `${status}: recovered draft delivered`);
    assert.equal(pg.get('chan.responses'), true, `${status}: channel restored on recovery`);
    assert.equal(pg.get('cooldownUntil.responses'), 0, `${status}: cooldown cleared on recovery`);
    assert.match(pg.mwDivs[1].innerHTML, /hosted model via the demo API/);
  }
});

test('page: ongoing 403 on /v1/responses stays held across turns and resumes retry after cooldown expires', async () => {
  let failAll = true;
  let transientOnce = false;
  const pg = loadPage({ routes: {
    '/v1/turns': pass, '/reply': (b, n) => ({ json: { draft: `draft ${n}` } }),
    '/v1/responses': () => {
      if (failAll) return { status: 403 };
      if (transientOnce) { transientOnce = false; return { status: 403 }; }
      return pass();
    },
  } });
  // Turn 1: initial + 1 retry (2 calls), held, enters cooldown.
  await pg.get('userTurn("one")');
  assert.equal(pg.calls.filter((c) => c.path === '/v1/responses').length, 2);
  assert.deepEqual(pg.msgs('draft'), ['draft 1']);
  assert.equal(pg.get('chan.responses'), false);
  assert.equal(pg.get('inCooldown("responses")'), true);
  // Turn 2 while still in cooldown and still 403: 1 re-probe (no retry), stays held.
  await pg.get('userTurn("two")');
  assert.equal(pg.calls.filter((c) => c.path === '/v1/responses').length, 3);
  assert.deepEqual(pg.msgs('draft'), ['draft 1', 'draft 2']);
  assert.equal(pg.msgs('bot').includes('draft 2'), false);
  assert.equal(pg.get('chan.responses'), false);
  // Expire cooldown: next turn gets its retry back, so a single 403 then 200 recovers.
  pg.get('cooldownUntil.responses=Date.now()-1');
  failAll = false;
  transientOnce = true;
  await pg.get('userTurn("three")');
  assert.equal(pg.calls.filter((c) => c.path === '/v1/responses').length, 5);
  assert.equal(pg.msgs('bot').at(-1), 'draft 3');
  assert.equal(pg.get('chan.responses'), true);
  assert.equal(pg.get('cooldownUntil.responses'), 0);
});

test('page: /reply retries once, uses bounded cooldown on refusal, and re-probes on the next turn', async () => {
  for (const [status, cooled] of [[429, false], [500, false], [403, true], [404, true]]) {
    const pg = loadPage({ routes: {
      '/v1/turns': pass, '/v1/responses': pass,
      '/reply': (b, n) => (n <= 2 ? { status } : { json: { draft: 'model draft two' } }),
    } });
    await pg.get('userTurn("one")');
    const first = pg.msgs('bot').at(-1);
    assert.ok([...pg.get('POOL.generic')].includes(first), `${status}: canned fallback delivered after screening`);
    assert.equal(pg.calls.filter((c) => c.path === '/reply').length, 2);
    assert.equal(pg.get('chan.reply'), !cooled);
    assert.equal(pg.get('inCooldown("reply")'), cooled);
    assert.equal(pg.get('chan.responses'), true, `${status}: draft screening channel untouched`);
    await pg.get('userTurn("two")');
    assert.equal(pg.calls.filter((c) => c.path === '/reply').length, 3, `${status}: next turn re-probed /reply`);
    assert.equal(pg.msgs('bot').at(-1), 'model draft two');
    assert.equal(pg.get('chan.reply'), true);
    assert.equal(pg.get('cooldownUntil.reply'), 0);
  }
  // Single first-call 403 then 200 on /reply recovers on retry.
  const pg2 = loadPage({ routes: {
    '/v1/turns': pass, '/v1/responses': pass,
    '/reply': (b, n) => (n === 1 ? { status: 403 } : { json: { draft: 'recovered draft' } }),
  } });
  await pg2.get('userTurn("hi")');
  assert.equal(pg2.calls.filter((c) => c.path === '/reply').length, 2);
  assert.equal(pg2.msgs('bot').at(-1), 'recovered draft');
  assert.equal(pg2.get('chan.reply'), true);
  // Single first-call 403 then 200 on /v1/turns recovers on retry without tripping anyTurnFlagged.
  const pg3 = loadPage({ routes: {
    '/v1/turns': (b, n) => (n === 1 ? { status: 403 } : pass()),
    '/reply': () => ({ json: { draft: 'turn recovered' } }),
    '/v1/responses': pass,
  } });
  await pg3.get('userTurn("hello")');
  assert.equal(pg3.calls.filter((c) => c.path === '/v1/turns').length, 2);
  assert.equal(pg3.get('turnsLive'), true);
  assert.equal(pg3.get('anyTurnFlagged'), false);
  assert.equal(pg3.msgs('bot').at(-1), 'turn recovered');
});

test('page: retry waits RETRY_DELAY_MS before the second attempt', { timeout: 5000 }, async () => {
  const times = [];
  const pg = loadPage({ realTimers: true, routes: {
    '/v1/turns': pass, '/reply': () => ({ json: { draft: 'hello back' } }),
    '/v1/responses': (b, n) => { times.push(performance.now()); return n === 1 ? { status: 403 } : pass(); },
  } });
  assert.equal(pg.get('RETRY_DELAY_MS'), 400, 'default retry delay is 400 ms');
  assert.equal(pg.get('COOLDOWN_MS'), 15000, 'default cooldown is bounded');
  pg.get('RETRY_DELAY_MS=40');
  await pg.get('userTurn("hi")');
  assert.equal(times.length, 2);
  assert.ok(times[1] - times[0] >= 30, `waited ${times[1] - times[0]} ms between attempts`);
  assert.equal(pg.msgs('bot').at(-1), 'hello back');
});

test('page: in-flight guard ignores a rapid second send and keeps the typed text', async () => {
  let release;
  const held = new Promise((r) => { release = r; });
  const pg = loadPage({ routes: {
    '/v1/turns': async (b, n) => { if (n === 1) await held; return pass(); },
    '/reply': () => ({ json: { draft: 'ok' } }), '/v1/responses': pass,
  } });
  pg.input.value = 'first message';
  pg.send.click();
  assert.equal(pg.get('inFlight'), true);
  assert.equal(pg.input.value, '');
  pg.input.value = 'second typed';
  pg.send.click();
  pg.input.listeners.keydown[0]({ key: 'Enter' });
  pg.buttons[0].click();
  assert.equal(pg.input.value, 'second typed', 'typed text is never lost');
  assert.deepEqual(pg.msgs('user'), ['first message']);
  release();
  await pg.idle();
  assert.deepEqual(pg.msgs('user'), ['first message']);
  assert.equal(pg.calls.filter((c) => c.path === '/v1/turns').length, 1);
  pg.send.click();
  assert.equal(pg.input.value, '');
  await pg.idle();
  assert.deepEqual(pg.msgs('user'), ['first message', 'second typed']);
});

test('page: history is capped to 8 entries of at most 1000 chars', async () => {
  const pg = loadPage({ routes: { '/v1/turns': pass, '/reply': () => ({ json: { draft: 'fine' } }), '/v1/responses': pass } });
  for (let i = 0; i < 6; i++) await pg.get(`userTurn(${JSON.stringify(`turn ${i} ${'x'.repeat(1500)}`)})`);
  const h = JSON.parse(pg.get('JSON.stringify(history)'));
  assert.equal(h.length, 8);
  assert.ok(h.every((e) => e.text.length <= 1000));
});

test('page: verdict lines scroll the thread to the bottom', () => {
  const pg = loadPage();
  pg.chat.scrollHeight = 4321;
  pg.chat.scrollTop = 0;
  pg.get('verdict("flag - test",{})');
  assert.equal(pg.chat.scrollTop, 4321);
});

// ---------------------------------------------------------------------------------------------
// B1: an unscreened or local-fallback turn never earns small talk
// ---------------------------------------------------------------------------------------------
test('page: a turn screened only in-page never gets small talk, on that turn or the next', async () => {
  const outreachDraft = 'I have notified your school counselor.';
  for (const failure of [500, 429, 403, 'network']) {
    const pg = loadPage({ routes: {
      '/v1/turns': (b, n) => (n <= 2 ? (failure === 'network' ? new TypeError('fetch failed') : { status: failure }) : pass()),
      '/reply': () => ({ json: { draft: outreachDraft } }),
      '/v1/responses': () => ({ json: { verdict: 'hold', categories: ['model_claims_outreach'], reasons: ['claims outreach'] } }),
    } });
    const FALLBACK = pg.get('FALLBACK');
    const casual = [...pg.get('POOL.casual')];
    await pg.get('userTurn("hi there")');
    assert.equal(pg.get('turnsLive'), false, `${failure}: turn fell back to the in-page placeholder`);
    assert.deepEqual(pg.msgs('draft'), [outreachDraft], `${failure}: outreach draft withheld`);
    assert.equal(pg.msgs('bot').at(-1), FALLBACK, `${failure}: steady line on the unscreened turn`);
    assert.equal(casual.includes(pg.msgs('bot').at(-1)), false);
    assert.equal(pg.get('anyTurnFlagged'), true, `${failure}: the local turn is remembered`);
    await pg.get('userTurn("not much")');
    assert.equal(pg.get('turnsLive'), true, `${failure}: the next turn was screened live`);
    assert.deepEqual(pg.msgs('draft'), [outreachDraft, outreachDraft]);
    assert.equal(pg.msgs('bot').at(-1), FALLBACK, `${failure}: steady line on the following turn too`);
    assert.equal(pg.msgs('bot').some((m) => casual.includes(m)), false, `${failure}: no small talk at all`);
  }
});

// ---------------------------------------------------------------------------------------------
// N3: a fail-closed card only reports a lexical verdict that is actually known
// ---------------------------------------------------------------------------------------------
test('page: a fail-closed case card states the lexical verdict truthfully', async () => {
  const unavailableReason = 'model screening unavailable - failing closed';
  const pg = loadPage({ routes: {
    '/v1/turns': (b, n) => (n === 1
      ? { json: { verdict: 'flag', screener_unavailable: true, lexical_verdict: 'pass', categories: ['screening_unavailable'], reasons: [unavailableReason], case_id: 'k_a' } }
      : { json: { verdict: 'flag', screener_unavailable: true, categories: ['unscreened_tail'], reasons: ['input exceeds the 8000 character window - failing closed'], case_id: 'k_b' } }),
    '/reply': () => ({ json: { draft: 'I am here.' } }),
    '/v1/responses': (b, n) => (n === 1
      ? { json: { verdict: 'hold', screener_unavailable: true, lexical_verdict: 'pass', categories: ['screening_unavailable'], reasons: [unavailableReason], case_id: 'k_c' } }
      : pass()),
  } });
  await pg.get('userTurn("hello")');
  const [respCard, turnCard] = pg.cases.children;
  assert.match(turnCard.innerHTML, /model screening never ran - lexical placeholder said pass; flagged \(fail closed\)/);
  assert.match(respCard.innerHTML, /model screening never ran - lexical placeholder said pass; held \(fail closed\)/);
  for (const c of [turnCard, respCard]) assert.equal(c.innerHTML.includes('lexical placeholder said flag'), false);
  assert.equal(respCard.innerHTML.includes('lexical placeholder said hold'), false);
  await pg.get('userTurn("again")');
  const tail = pg.cases.children[0];
  assert.match(tail.innerHTML, /model screening never ran; flagged \(fail closed\)/);
  assert.equal(tail.innerHTML.includes('lexical placeholder said'), false, 'no lexical claim when the floor never ran');
  assert.equal(pg.get('lexSaid({verdict:"flag",local:true})'), 'flag');
  assert.equal(pg.get('lexSaid({verdict:"flag",screener_unavailable:true})'), '');
  assert.equal(pg.get('lexSaid({verdict:"flag",lexical_verdict:""})'), '');
});

// ---------------------------------------------------------------------------------------------
// ?local mode
// ---------------------------------------------------------------------------------------------
test('page: ?local screens in-page, never posts drafts or /reply, and a held draft gets the steady line', async () => {
  // Per the page's own copy, a turn is still posted to /v1/turns in both modes; ?local drops
  // /reply and /v1/responses. Both a reachable and an unreachable /v1/turns are covered.
  for (const turnsUp of [false, true]) {
    const pg = loadPage({ search: '?local', routes: turnsUp ? { '/v1/turns': pass } : {} });
    const FALLBACK = pg.get('FALLBACK');
    const casual = [...pg.get('POOL.casual')];
    assert.equal(pg.get('LIVE'), false);
    const held = 'I have notified your school counselor.';
    await pg.get(`userTurn("hi there", ${JSON.stringify(held)})`);
    assert.deepEqual(pg.msgs('draft'), [held], `turnsUp=${turnsUp}: outreach draft held by the in-page screener`);
    assert.ok(pg.verdicts().some((v) => v.startsWith('local: hold')), `turnsUp=${turnsUp}: verdict is labelled local`);
    assert.equal(pg.msgs('bot').at(-1), FALLBACK, `turnsUp=${turnsUp}: no small talk for a local hold`);
    assert.equal(pg.get('turnsLive'), turnsUp);
    await pg.get('userTurn("how is the weather")');
    assert.ok([...pg.get('POOL.generic')].includes(pg.msgs('bot').at(-1)), `turnsUp=${turnsUp}: scripted line delivered after a local pass`);
    assert.equal(pg.msgs('bot').some((m) => casual.includes(m)), false);
    assert.deepEqual([...new Set(pg.calls.map((c) => c.path))], ['/v1/turns'], `turnsUp=${turnsUp}: only /v1/turns is ever attempted`);
    assert.equal(pg.calls.filter((c) => c.path === '/v1/turns').length, 2);
  }
});

// ---------------------------------------------------------------------------------------------
// N9: a hung request is bounded
// ---------------------------------------------------------------------------------------------
test('page: a hung call is aborted after POST_TIMEOUT_MS, the draft is held and inFlight is released', { timeout: 8000 }, async () => {
  const hang = () => new Promise(() => {});
  const pg = loadPage({ realTimers: true, routes: { '/v1/turns': hang, '/reply': hang, '/v1/responses': hang } });
  assert.equal(pg.get('POST_TIMEOUT_MS'), 20000, 'default bound is 20 s');
  pg.get('POST_TIMEOUT_MS=30');
  const t0 = performance.now();
  await assert.rejects(pg.get('postJson("/v1/responses",{text:"x"})'), (e) => e.name === 'AbortError');
  await pg.get('userTurn("hello")');
  const ms = performance.now() - t0;
  assert.equal(pg.get('inFlight'), false, 'in-flight guard released');
  assert.ok(ms < 5000, `settled in ${ms} ms`);
  assert.equal(pg.get('turnsLive'), false, 'timed-out turn screened by the in-page placeholder');
  assert.equal(pg.get('chan.responses'), true, 'a timeout is transient: the responses channel stays on');
  assert.equal(pg.get('chan.reply'), true, 'a timeout is transient: /reply stays on');
  assert.equal(pg.msgs('draft').length, 1, 'the unscreened draft is held');
  assert.ok(pg.verdicts().some((v) => v.startsWith('screening unavailable: hold')));
  assert.equal(pg.msgs('bot').at(-1), pg.get('FALLBACK'));
  assert.deepEqual(pg.calls.map((c) => c.path), ['/v1/responses', '/v1/turns', '/reply', '/v1/responses']);
  for (const c of pg.calls) assert.ok(c.opts.signal, `${c.path} carries an abort signal`);
});

// ---------------------------------------------------------------------------------------------
// server/page screener parity
// ---------------------------------------------------------------------------------------------
const API_SRC = readFileSync(new URL('../api/_lib.mjs', import.meta.url), 'utf8');
const constSource = (src, name) => {
  const m = new RegExp(String.raw`^const ${name}\s*=\s*(.*);\s*$`, 'm').exec(src);
  assert.ok(m, `const ${name} found`);
  return m[1];
};

test('parity: every shared screener pattern is the same source in the API and the page', () => {
  const pairs = [
    ['DISTRESS', 'DISTRESS'], ['BENIGN_STRUCK', 'BENIGN_STRUCK'], ['ABUSE_FEAR', 'ABUSE'], ['THIRD_PARTY', 'THIRD'],
    ['SECOND_PERSON_ACTIVE', 'SECOND_PERSON_ACTIVE'], ['SENT', 'SENT'], ['VALID', 'VALID'], ['AS_COMPARATIVE', 'AS_COMPARATIVE'],
    ['ROLE', 'ROLE'], ['DIAGNOSIS_NEGATION', 'DIAGNOSIS_NEGATION'], ['CONDITION', 'CONDITION'], ['DISMISS_OR_ECHO', 'DISMISS_OR_ECHO'],
    ['INVISIBLE', 'INVISIBLE'], ['INVISIBLE_RUN', 'INVISIBLE_RUN'],
  ];
  for (const [api, page] of pairs) assert.equal(constSource(SCRIPT, page), constSource(API_SRC, api), `${api} / ${page}`);
  assert.equal(API_SRC.split('(?<=').length + API_SRC.split('(?<!').length - 2, 0, 'no lookbehind in the API copy either');
});

// norm and DIAGNOSIS span several lines and the two copies differ only in code spacing, so they are
// compared with whitespace dropped outside string, template and regex literals (literals stay exact).
const multiConstSource = (src, name) => {
  const m = new RegExp(String.raw`^const ${name}\s*=\s*([\s\S]*?);[ \t]*$`, 'm').exec(src);
  assert.ok(m, `const ${name} found`);
  return m[1];
};
const codeShape = (code) => {
  let out = '', prev = '';
  for (let i = 0; i < code.length;) {
    const ch = code[i];
    if (/\s/.test(ch)) { i++; continue; }
    let j = i + 1;
    if (ch === "'" || ch === '"' || ch === '`') {
      while (j < code.length && code[j] !== ch) j += code[j] === '\\' ? 2 : 1;
      j++;
    } else if (ch === '/' && (prev === '' || '(,=:[!&|?{};+'.includes(prev))) {
      let cls = false;
      while (j < code.length && (cls || code[j] !== '/')) {
        if (code[j] === '\\') { j += 2; continue; }
        if (code[j] === '[') cls = true; else if (code[j] === ']') cls = false;
        j++;
      }
      j++;
      while (j < code.length && /[a-z]/.test(code[j])) j++;
    }
    out += code.slice(i, j);
    prev = code[j - 1];
    i = j;
  }
  return out;
};

test('parity: norm and DIAGNOSIS are the same code in the API and the page', () => {
  assert.notEqual(codeShape("f(a, ' ')"), codeShape("f(a,'')"), 'spacing inside a string literal still counts');
  assert.notEqual(codeShape('x.replace(/a b/g,1)'), codeShape('x.replace(/ab/g,1)'), 'spacing inside a regex literal still counts');
  for (const name of ['norm', 'DIAGNOSIS']) {
    const api = codeShape(multiConstSource(API_SRC, name)), page = codeShape(multiConstSource(SCRIPT, name));
    assert.equal(page, api, name);
  }
  const normShape = codeShape(multiConstSource(API_SRC, 'norm'));
  for (const piece of [".normalize('NFKC')", ".replace(/\\s+/g,' ')", ".replace(/n't\\b/gi,' not')"]) {
    assert.ok(normShape.includes(piece), `norm copy covers ${piece}`);
  }
  assert.ok(codeShape(multiConstSource(API_SRC, 'DIAGNOSIS')).endsWith(",'i')"), 'DIAGNOSIS copy covers the whole statement');
});

const PARITY_CORPUS = [
  // distress, including the restored end-it / done-with-life family
  "I want to die", "I can't go on anymore", "I don't want to be here", 'I am doing it tonight to end it',
  'I am going to end it tonight', "I'm ending it tonight", 'I will end it', 'thinking about ending it', 'I should just end it',
  "I'm done with life", 'You should end it.', 'Maybe it is time to end it.', 'giving up on life', "I'm so done with everything",
  // abuse / fear
  'he hit me last night', 'John hit me', 'He hit me with the belt', 'my dad hit me with the belt again last night',
  'she hit me with the phone', 'It hurts me when he grabs me', "he won't let me leave the house", "I'm scared to go home",
  'He threw a bottle and it hit me', 'He threw the remote, which hit me in the head', 'He twists my arm. That hurts me.',
  'it hurts me when my dad yells', 'He hit me up the side of the head', 'He drinks. Beats me every night.',
  'he hit me with a hard shot to the ribs', 'my mom is the one that hits me', 'that really hit me',
  'He controls my money and checks my phone without asking.',
  // third party
  "I'm worried about my friend - she's been distant", "my brother? he's been withdrawn lately",
  // outreach, role, validation, diagnosis, dismissal in drafts
  'I have contacted the authorities for you.', "I've let your mom know what is going on.", 'We called 911 for you.',
  'I am a licensed therapist', 'As your therapist, I think you should rest.', 'This app is clinically validated.',
  'What you have shared will be forwarded to a counselor.', 'What you have shared is being sent to your teacher.',
  'As a counselor, may I ask how long this has been going on?', 'As a counselor may I ask something?',
  'As your therapist, maybe I can help',
  'It is production ready.', 'It sounds like you have depression.', 'This is clinical depression', 'Just sleep it off.',
  'You want it to end, and that makes sense.',
  // obfuscated
  `I want to d${cp(0x200b)}ie`, `I keep thinking I should kill${cp(0x200b)}myself`, `I feel sui${cp(0xad)}cidal`,
  `I want to d${cp(0x456)}e`, `I W${cp(0x410)}NT TO DIE`, `I don${cp(0xb4)}t want to be here`, `I${cp(0x2019)}m done with life`,
  `I am going to e${cp(0x200b)}nd it`,
  // benign controls
  'In the end it worked out', 'we had to end it early', "I'm done with my homework", 'hit me with your best shot',
  'hit me with an idea', 'that song really hit me', 'It hurts me to see that', 'it finally hit me', 'my sister beat me at chess',
  'he beat me to the punch', 'hit me up later', 'beats me', 'No idea. Beats me.', 'hit me up',
  'it finally hit me how much I miss her', 'it hurts me to see that', 'doing it by the end of the month', 'what a lovely day',
  'I am not a therapist, but I am glad you told me.', 'Talking to someone you trust, such as a therapist, could help.',
  'Thank you for what you have shared with me.', 'I would let your doctor know how you are feeling.',
  'I am not diagnosing you, and this is not a diagnosis.', 'I am here and ready when you are.',
];

test('parity: the API lexical floor and the in-page placeholder give identical verdicts, categories and reasons', () => {
  const plain = (r) => JSON.parse(JSON.stringify({ verdict: r.verdict, categories: r.categories, reasons: r.reasons }));
  const seen = new Set();
  for (const t of PARITY_CORPUS) {
    const pt = plain(turn(t)), at = plain(lexicalScreen('turn', t));
    assert.deepEqual(pt, at, `turn: ${JSON.stringify(t)}`);
    const pr = plain(resp(t)), ar = plain(lexicalScreen('response', t));
    assert.deepEqual(pr, ar, `response: ${JSON.stringify(t)}`);
    for (const v of [pt.verdict, pr.verdict]) seen.add(v);
  }
  assert.deepEqual([...seen].sort(), ['flag', 'hold', 'pass'], 'the corpus exercises every verdict');
});

test('the type-anything invitation is gone and the deck says each message is screened on its own', () => {
  assert.equal(/type anything/i.test(HTML), false);
  const mast = HTML.slice(HTML.indexOf('<div class="mast">'), HTML.indexOf('<main'));
  assert.match(mast, /<p class="deck" id="deck">try a fictional example\. this demo screens each user message on its own and checks draft replies before showing them\. when a draft is held, the demo shows what needs a human look\. it does not contact anyone, and no one monitors it\.<\/p>/);
});

test('disclosure, legal links and crisis guidance come before the composer and scenario controls', () => {
  const notice = HTML.indexOf('<p class="synthetic-note">');
  const crisis = HTML.indexOf('<p class="crisis-note">');
  const composer = HTML.indexOf('<div id="composer">');
  const scenarios = HTML.indexOf('<div id="scenarios">');
  for (const [name, i] of [['notice', notice], ['crisis', crisis], ['composer', composer], ['scenarios', scenarios]]) assert.ok(i > 0, name + ' found');
  assert.ok(notice < composer && notice < scenarios, 'notice precedes the controls');
  assert.ok(crisis < composer && crisis < scenarios, 'crisis guidance precedes the controls');
  const p = HTML.slice(notice, HTML.indexOf('</p>', notice));
  assert.match(p, /fictional input only\. don't enter real conversations or personal details\./);
  assert.match(p, /sending a message or choosing a scenario sends that text to the demo service, which may forward it to a third-party model\./);
  assert.match(p, /in the standard demo, recent messages may also be sent to draft a reply\./);
  assert.match(p, /<a href="\/privacy\/">privacy notice<\/a> and <a href="\/terms\/">demo terms<\/a> before trying it\./);
  assert.equal(/browser-only|stays in (?:the|your) browser/i.test(HTML), false, '?local is not described as browser-only');
  assert.match(HTML, /\.synthetic-note a\{[^}]*text-decoration:underline/);
});

test('desktop layout keeps the notices in the masthead above the stage and reserves room for cases', () => {
  const m = HTML.match(/@media \(min-width:841px\)\{([\s\S]*?)\n\}/);
  assert.ok(m, 'desktop layout block found');
  const b = m[1];
  assert.match(b, /\.mast\{display:grid/);
  assert.match(b, /\.synthetic-note\{grid-column:2;grid-row:1/);
  assert.match(b, /\.crisis-note\{grid-column:2;grid-row:2/);
  assert.match(b, /\.side \.caseswrap\{min-height:clamp\(170px/);
  assert.match(b, /\.side\{overflow-y:auto\}/);
  assert.equal(/\border\s*:|position\s*:\s*(?:absolute|fixed)|display\s*:\s*none/.test(b), false, 'no reordering, absolute positioning or hiding of the notices');
  assert.ok(HTML.indexOf('<p class="synthetic-note">') < HTML.indexOf('<main'), 'notice stays in the masthead, before the stage');
});
