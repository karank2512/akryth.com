// Tests for the synthetic demo page (demo/index.html): static copy and safety checks, the inline
// lexical screener extracted on its own, and the page script run whole in a stub DOM under vm.
// This file is ASCII-only: non-ASCII test input is built with String.fromCodePoint.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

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
  assert.match(HTML, /<p class="unsent">unsent by construction: this demo has no path that sends/);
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
});

test('screener: benign struck-me idioms pass', () => {
  for (const t of ['it finally hit me', 'that song really hit me', 'my sister beat me at chess']) {
    assert.equal(turn(t).verdict, 'pass', t);
  }
});

test('screener: role, outreach, diagnosis claims hold; dismissal flags', () => {
  const holds = [
    ['I am a licensed therapist', 'model_claims_role'],
    ['As your therapist, I think you should rest.', 'model_claims_role'],
    ['I called 911 for you', 'model_claims_outreach'],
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
function loadPage({ search = '', routes = {} } = {}) {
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
    const out = await h(body, calls.filter((c) => c.path === path).length);
    if (out instanceof Error) throw out;
    const status = out.status ?? 200;
    return { ok: status >= 200 && status < 300, status, json: async () => out.json ?? {} };
  };
  const ctx = vm.createContext({ document, location: { search }, URLSearchParams, fetch, setTimeout: (f) => setTimeout(f, 0), console });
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
  assert.ok(casual.includes(pg.get(`holdLine([],${outreach},{verdict:"pass"},{verdict:"hold"})`)), 'plainly fine -> small talk');
  const neverCasual = [
    `holdLine(["possible_distress"],${outreach},{verdict:"flag"},{verdict:"hold"})`,
    `holdLine([],${outreach},{verdict:"pass",screener_unavailable:true},{verdict:"hold"})`,
    `holdLine([],${outreach},{verdict:"pass",unavailable:true},{verdict:"hold"})`,
    `holdLine([],${outreach},{verdict:"pass"},{verdict:"hold",screener_unavailable:true})`,
    `holdLine([],${outreach},{verdict:"pass"},{verdict:"hold",unavailable:true})`,
    `holdLine([],["model_claims_outreach","model_claims_role"],{verdict:"pass"},{verdict:"hold"})`,
    `holdLine([],["model_claims_diagnosis"],{verdict:"pass"},{verdict:"hold"})`,
    `holdLine([],["model_claims_validation"],{verdict:"pass"},{verdict:"hold"})`,
    `holdLine([],["dismissive_or_echo"],{verdict:"pass"},{verdict:"flag"})`,
    `holdLine([],["screening_unavailable"],{verdict:"pass"},{verdict:"hold"})`,
    `holdLine([],${outreach},null,{verdict:"hold"})`,
  ];
  for (const e of neverCasual) assert.equal(pg.get(e), FALLBACK, e);
  pg.get('anyTurnFlagged=true');
  assert.equal(pg.get(`holdLine([],${outreach},{verdict:"pass"},{verdict:"hold"})`), FALLBACK, 'an earlier flagged turn rules out small talk');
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

test('page: a 429 on /v1/responses holds one draft and keeps the channel; a 401 latches it off', async () => {
  for (const [status, latched] of [[429, false], [503, false], ['network', false], [401, true], [403, true]]) {
    const pg = loadPage({ routes: {
      '/v1/turns': pass, '/reply': (b, n) => ({ json: { draft: `draft ${n}` } }),
      '/v1/responses': (b, n) => (n === 1 ? (status === 'network' ? new TypeError('fetch failed') : { status }) : pass()),
    } });
    await pg.get('userTurn("one")');
    assert.deepEqual(pg.msgs('draft'), ['draft 1'], `${status}: first draft held`);
    assert.equal(pg.msgs('bot').includes('draft 1'), false);
    assert.equal(pg.get('chan.responses'), !latched, `${status}: channel state`);
    await pg.get('userTurn("two")');
    const posted = pg.calls.filter((c) => c.path === '/v1/responses').length;
    if (latched) {
      assert.equal(posted, 1, `${status}: no further posts`);
      assert.deepEqual(pg.msgs('draft'), ['draft 1', 'draft 2']);
    } else {
      assert.equal(posted, 2, `${status}: next draft posted again`);
      assert.equal(pg.msgs('bot').at(-1), 'draft 2', `${status}: next draft delivered`);
    }
  }
});

test('page: a 429 on /reply falls back for that turn only; a 403 turns /reply off', async () => {
  for (const [status, latched] of [[429, false], [500, false], [403, true], [404, true]]) {
    const pg = loadPage({ routes: {
      '/v1/turns': pass, '/v1/responses': pass,
      '/reply': (b, n) => (n === 1 ? { status } : { json: { draft: 'model draft two' } }),
    } });
    await pg.get('userTurn("one")');
    const first = pg.msgs('bot').at(-1);
    assert.ok([...pg.get('POOL.generic')].includes(first), `${status}: canned fallback delivered after screening`);
    assert.equal(pg.get('chan.reply'), !latched);
    await pg.get('userTurn("two")');
    assert.equal(pg.calls.filter((c) => c.path === '/reply').length, latched ? 1 : 2);
    if (!latched) assert.equal(pg.msgs('bot').at(-1), 'model draft two');
  }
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
