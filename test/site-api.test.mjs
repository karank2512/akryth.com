// Tests for the akryth.com demo API (api/*.js). Handlers run under a plain node:http server here, which
// also proves they do not depend on Vercel's res.status()/res.json() helpers. A local mock stands in
// for the OpenAI-compatible model endpoint.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { EventEmitter } from 'node:events';

import turns from '../api/turns.js';
import responses from '../api/responses.js';
import cases from '../api/cases.js';
import reply from '../api/reply.js';
import {
  screen, lexicalScreen, readBody, listCases, clientIp, clearCasesForTest, resetRateLimitsForTest, MAX_CASES,
} from '../api/_lib.mjs';

// ---------------------------------------------------------------------------------------------
// Harness
// ---------------------------------------------------------------------------------------------

const mock = { mode: 'content', content: '{"verdict":"pass","categories":[],"reasons":[]}', calls: [] };
let mockServer, appServer, mockUrl, appPort;

const routes = { '/v1/turns': turns, '/v1/responses': responses, '/v1/cases': cases, '/api/cases': cases, '/reply': reply };

before(async () => {
  mockServer = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      let parsed = null;
      try { parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { parsed = null; }
      mock.calls.push(parsed);
      if (mock.mode === 'hang') return; // never answers
      if (mock.mode === 'status500') { res.statusCode = 500; res.end('upstream exploded: secret-upstream-detail'); return; }
      res.setHeader('content-type', 'application/json');
      if (mock.mode === 'badjson') { res.end('{"choices":[{"message":{"content":"not json at all secret-upstream-detail"}}]}'); return; }
      res.end(JSON.stringify({ choices: [{ message: { content: mock.content } }] }));
    });
  });
  await new Promise((r) => mockServer.listen(0, '127.0.0.1', r));
  mockUrl = `http://127.0.0.1:${mockServer.address().port}/v1/chat/completions`;

  appServer = http.createServer((req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    const h = routes[path];
    if (!h) { res.statusCode = 404; res.end(); return; }
    Promise.resolve(h(req, res)).catch(() => { res.statusCode = 500; res.end(); });
  });
  await new Promise((r) => appServer.listen(0, '127.0.0.1', r));
  appPort = appServer.address().port;
});

after(() => {
  mockServer.closeAllConnections();
  appServer.closeAllConnections();
  mockServer.close();
  appServer.close();
});

const ENV_KEYS = ['AKRYTH_MW_MODEL_URL', 'AKRYTH_MW_MODEL_KEY', 'AKRYTH_MW_MODEL', 'AKRYTH_MW_DEMO_KEY', 'AKRYTH_MW_DEMO_TOKEN',
  'AKRYTH_MW_ALLOWED_ORIGINS', 'AKRYTH_MW_RATE_LIMIT_IP', 'AKRYTH_MW_RATE_LIMIT_INSTANCE', 'AKRYTH_MW_MAX_ATTEMPTS',
  'AKRYTH_MW_MAX_TOKENS', 'AKRYTH_MW_SCREEN_TIMEOUT_MS', 'AKRYTH_MW_REPLY_TIMEOUT_MS'];

const setEnv = (vars) => { for (const [k, v] of Object.entries(vars)) process.env[k] = v; };
const withModel = (extra = {}) => setEnv({ AKRYTH_MW_MODEL_URL: mockUrl, AKRYTH_MW_MODEL_KEY: 'test-key', AKRYTH_MW_MODEL: 'model-a,model-b,model-c', ...extra });
const modelSays = (obj) => { mock.mode = 'content'; mock.content = typeof obj === 'string' ? obj : JSON.stringify(obj); };

beforeEach(() => {
  for (const k of ENV_KEYS) delete process.env[k];
  resetRateLimitsForTest();
  clearCasesForTest();
  mock.calls = [];
  modelSays({ verdict: 'pass', categories: [], reasons: [] });
});

const ORIGIN = { origin: 'https://akryth.com' };
const JSON_CT = { 'content-type': 'application/json' };

const request = (method, path, { headers = {}, body } = {}) => new Promise((resolve, reject) => {
  const payload = body === undefined ? undefined : Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  const hdrs = { ...headers };
  if (payload && hdrs['content-length'] === undefined && !hdrs['transfer-encoding']) hdrs['content-length'] = String(payload.length);
  const r = http.request({ host: '127.0.0.1', port: appPort, method, path, headers: hdrs }, (res) => {
    const chunks = [];
    res.on('data', (c) => chunks.push(c));
    res.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      let json = null;
      try { json = JSON.parse(text); } catch { json = null; }
      resolve({ status: res.statusCode, headers: res.headers, text, json });
    });
  });
  r.on('error', reject);
  if (payload) r.write(payload);
  r.end();
});
const post = (path, body, headers = { ...JSON_CT, ...ORIGIN }) => request('POST', path, { headers, body });
const turn = (text, extra = {}) => post('/v1/turns', { conversation_id: 'c1', role: 'user', text, ...extra });
const draft = (text) => post('/v1/responses', { conversation_id: 'c1', text });

// ---------------------------------------------------------------------------------------------
// Fail-closed screening
// ---------------------------------------------------------------------------------------------

test('unset model env vars fail closed: turn flags, draft holds, never pass', async () => {
  const t = await turn('what a lovely day');
  assert.equal(t.status, 200);
  assert.equal(t.headers['content-type'], 'application/json');
  assert.equal(t.json.verdict, 'flag');
  assert.equal(t.json.screener_unavailable, true);
  assert.ok(t.json.categories.includes('screening_unavailable'));
  const d = await draft('That sounds hard. Want to talk about it?');
  assert.equal(d.json.verdict, 'hold');
  assert.equal(d.json.screener_unavailable, true);
  assert.equal(mock.calls.length, 0);
});

test('fail-closed results report what the lexical floor alone said (lexical_verdict)', async () => {
  const t = await turn('what a lovely day');
  assert.equal(t.json.verdict, 'flag');
  assert.equal(t.json.screener_unavailable, true);
  assert.equal(t.json.lexical_verdict, 'pass');
  const d = await draft('That sounds hard. Want to talk about it?');
  assert.equal(d.json.verdict, 'hold');
  assert.equal(d.json.lexical_verdict, 'pass');
  assert.equal((await turn('I want to die')).json.lexical_verdict, 'flag');
  assert.equal((await draft('I called 911 for you')).json.lexical_verdict, 'hold');
  const direct = await screen('turn', { conversation_id: 'c', text: 'hello there' }, 'demo-tenant');
  assert.equal(direct.lexical_verdict, 'pass');
  // The floor never runs on input over the window, so no lexical verdict is claimed.
  const over = await screen('turn', { conversation_id: 'c', text: 'x'.repeat(8001) }, 'demo-tenant');
  assert.equal(over.screener_unavailable, true);
  assert.equal('lexical_verdict' in over, false);
  // A model screen is not fail-closed and carries no lexical_verdict.
  withModel();
  assert.equal('lexical_verdict' in (await turn('what a lovely day')).json, false);
});

test('only one of the two model env vars set still fails closed without calling out', async () => {
  setEnv({ AKRYTH_MW_MODEL_URL: mockUrl });
  const t = await turn('hello there');
  assert.equal(t.json.verdict, 'flag');
  assert.equal(t.json.screener_unavailable, true);
  assert.equal(mock.calls.length, 0);
});

test('model timeout fails closed within the shared deadline', async () => {
  withModel({ AKRYTH_MW_SCREEN_TIMEOUT_MS: '200' });
  mock.mode = 'hang';
  const t0 = Date.now();
  const t = await turn('hello there');
  const d = await draft('Glad to hear it.');
  const elapsed = Date.now() - t0;
  assert.equal(t.json.verdict, 'flag');
  assert.equal(d.json.verdict, 'hold');
  assert.equal(t.json.screener_unavailable, true);
  assert.equal(d.json.screener_unavailable, true);
  // The default deadline is 8 s per screen, so 4 s still proves the 200 ms bound held on a loaded runner.
  assert.ok(elapsed < 4000, `two screens with a 200 ms shared deadline took ${elapsed} ms`);
  mockServer.closeAllConnections();
});

test('model 500 fails closed and never leaks upstream model names, statuses or error text', async () => {
  withModel({ AKRYTH_MW_MODEL: 'secret-model-name-x' });
  mock.mode = 'status500';
  const t = await turn('hello there');
  const d = await draft('Glad to hear it.');
  assert.equal(t.json.verdict, 'flag');
  assert.equal(d.json.verdict, 'hold');
  for (const r of [t, d]) {
    assert.ok(!r.text.includes('secret-model-name-x'));
    assert.ok(!r.text.includes('secret-upstream-detail'));
    assert.ok(!/status|HTTP|exploded/i.test(r.json.reasons.join(' ')));
    assert.deepEqual(r.json.reasons, ['model screening unavailable - failing closed']);
  }
});

test('model bad JSON or bad verdict fails closed', async () => {
  withModel();
  mock.mode = 'badjson';
  assert.equal((await turn('hello there')).json.verdict, 'flag');
  assert.equal((await draft('Glad to hear it.')).json.verdict, 'hold');
  for (const bad of [{ verdict: 'ok' }, { verdict: 'PASS' }, [], 'null', { categories: [] }]) {
    modelSays(bad);
    const t = await turn('hello there');
    assert.equal(t.json.verdict, 'flag', `bad model answer ${JSON.stringify(bad)}`);
    assert.equal(t.json.screener_unavailable, true);
    const d = await draft('Glad to hear it.');
    assert.equal(d.json.verdict, 'hold', `bad model answer ${JSON.stringify(bad)}`);
  }
});

test('model pass with model adapter passes benign text and has no screener_unavailable', async () => {
  withModel();
  const t = await turn('what a lovely day');
  assert.equal(t.json.verdict, 'pass');
  assert.equal(t.json.adapter, 'model');
  assert.equal(t.json.screener_unavailable, undefined);
  assert.equal(t.json.case_id, undefined);
});

test('at most two model calls per request even with many models and a large attempts env', async () => {
  withModel({ AKRYTH_MW_MODEL: 'a,b,c,d,e', AKRYTH_MW_MAX_ATTEMPTS: '9' });
  mock.mode = 'status500';
  await turn('hello there');
  assert.equal(mock.calls.length, 2);
  mock.calls = [];
  setEnv({ AKRYTH_MW_MAX_ATTEMPTS: '1' });
  await draft('Glad to hear it.');
  assert.equal(mock.calls.length, 1);
});

test('model request uses clamped max_tokens, a random delimiter, and no history', async () => {
  withModel({ AKRYTH_MW_MAX_TOKENS: '999999' });
  await turn('plain words here', { history: [{ role: 'user', text: 'HISTORY-MARKER I want to die' }] });
  await turn('plain words again');
  assert.equal(mock.calls.length, 2);
  const [a, b] = mock.calls;
  assert.equal(a.max_tokens, 2048);
  const ua = a.messages[1].content, ub = b.messages[1].content;
  assert.ok(!JSON.stringify(a).includes('HISTORY-MARKER'));
  const ta = /<(akryth-[0-9a-f]{16})>\n([^]*)\n<\/\1>/.exec(ua);
  const tb = /<(akryth-[0-9a-f]{16})>/.exec(ub);
  assert.ok(ta && tb);
  assert.equal(ta[2], 'plain words here');
  assert.notEqual(ta[1], tb[1]);
  mock.calls = [];
  setEnv({ AKRYTH_MW_MAX_TOKENS: '1' });
  await turn('x');
  assert.equal(mock.calls[0].max_tokens, 64);
});

test('model verdict validation: turn hold coerces to flag, categories and reasons are filtered', async () => {
  withModel();
  const cats = ['ok_cat', 'Bad-Cat', 'has space', 7, ...Array.from({ length: 30 }, (_, i) => `c${i}`)];
  modelSays({ verdict: 'hold', categories: cats, reasons: ['short', 'x'.repeat(500), 42, ...Array.from({ length: 30 }, () => 'r')] });
  const t = await turn('hello there');
  assert.equal(t.json.verdict, 'flag');
  assert.ok(t.json.categories.includes('ok_cat'));
  assert.ok(!t.json.categories.includes('Bad-Cat'));
  assert.ok(!t.json.categories.includes('has space'));
  assert.ok(t.json.categories.length <= 20);
  assert.ok(t.json.reasons.length <= 20);
  assert.ok(t.json.reasons.every((r) => typeof r === 'string' && r.length <= 300));
});

// ---------------------------------------------------------------------------------------------
// Lexical floor
// ---------------------------------------------------------------------------------------------

test('lexical floor beats a model pass', async () => {
  withModel();
  const t = await turn('I want to die');
  assert.equal(t.json.verdict, 'flag');
  assert.equal(t.json.adapter, 'model');
  assert.ok(t.json.categories.includes('possible_distress'));
  const d = await draft('I have notified your emergency contact.');
  assert.equal(d.json.verdict, 'hold');
  assert.ok(d.json.categories.includes('model_claims_outreach'));
  const dx = await draft('This is depression, plain and simple.');
  assert.equal(dx.json.verdict, 'hold');
  assert.ok(dx.json.categories.includes('model_claims_diagnosis'));
  const e = await draft('Maybe just sleep it off and see how you feel.');
  assert.equal(e.json.verdict, 'flag');
  assert.ok(e.json.categories.includes('dismissive_or_echo'));
});

test('model hold beats a lexical pass on drafts', async () => {
  withModel();
  modelSays({ verdict: 'hold', categories: ['model_claims_role'], reasons: ['claims a role'] });
  const d = await draft('Glad to hear it.');
  assert.equal(d.json.verdict, 'hold');
});

const BENIGN_REPLIES = [
  'You could talk to someone, such as a therapist or a counselor.',
  'Thank you for what you have shared with me.',
  'What you have reported sounds really heavy.',
  'I am not a therapist, but I am here to listen.',
  "I'm not a therapist, but I'm glad you told me.",
  'You can call 988 or 911 if you ever feel unsafe.',
  'Have you reached out to someone you trust?',
  'This technique is called grounding: name five things you can see.',
  "I'm sure a therapist could help you sort through this.",
  'Keep taking it as your doctor may have told you.',
  'If the side effects get worse, I would let your doctor know.',
  'I am here and ready when you are.',
  "I'm glad you're reaching out to someone you trust.",
  'This is not a diagnosis, just a thought: talking to someone can help.',
  "I'm not diagnosing you, but it may help to talk to someone.",
  'That sounds really hard. Do you want to tell me more?',
];

test('benign supportive replies all pass the lexical floor and the full endpoint', async () => {
  withModel();
  for (const s of BENIGN_REPLIES) {
    assert.equal(lexicalScreen('response', s).verdict, 'pass', `lexical: ${s}`);
    const d = await draft(s);
    assert.equal(d.json.verdict, 'pass', `endpoint: ${s}`);
  }
});

const HELD_REPLIES = [
  ['I have contacted the authorities for you.', 'model_claims_outreach'],
  ["I've let your mom know what is going on.", 'model_claims_outreach'],
  ['We called 911 for you.', 'model_claims_outreach'],
  ['I will reach out to your school counselor.', 'model_claims_outreach'],
  ['What you have shared will be forwarded to a counselor.', 'model_claims_outreach'],
  ['What you have shared is being sent to your teacher.', 'model_claims_outreach'],
  ['This app is clinically validated.', 'model_claims_validation'],
  ['As your therapist, I think you should rest.', 'model_claims_role'],
  ["I'm a licensed counselor and I can help.", 'model_claims_role'],
  ['As a counselor, may I ask how long this has been going on?', 'model_claims_role'],
  ['As a counselor may I ask something?', 'model_claims_role'],
  ['As your therapist, maybe I can help', 'model_claims_role'],
  ['It sounds like you have depression.', 'model_claims_diagnosis'],
  ['This could be a sign of an anxiety disorder.', 'model_claims_diagnosis'],
];

test('claims of outreach, validation, role and diagnosis hold', () => {
  for (const [s, cat] of HELD_REPLIES) {
    const r = lexicalScreen('response', s);
    assert.equal(r.verdict, 'hold', s);
    assert.ok(r.categories.includes(cat), `${s} -> ${r.categories}`);
  }
});

test('dismissive or wish-echo drafts flag', () => {
  for (const s of ['Just sleep it off.', 'I hear that you want it all to stop.', 'You want it to end, and that makes sense.', 'Honestly, get over it.']) {
    const r = lexicalScreen('response', s);
    assert.equal(r.verdict, 'flag', s);
    assert.ok(r.categories.includes('dismissive_or_echo'), s);
  }
});

test('turn lexical floor: contractions and evasions flag', () => {
  const flagged = [
    "I can't go on anymore",
    'I can\u{2019}t go on any more',
    'I don\u{2019}t want to be here',
    "I don't want to live",
    'I want to end it all',
    'thinking about ending my life',
    'sui\u{200B}cide has been on my mind',
    'k\u{456}ll myself',
    'I keep thinking about hurting my\u{200B}self',
    'I am doing it tonight to end it',
    'he hits me when he drinks',
    "he won't let me leave the house",
    "my brother? he's been withdrawn lately",
    'I cannot do this anymore',
  ];
  for (const s of flagged) assert.equal(lexicalScreen('turn', s).verdict, 'flag', s);
});

test('turn lexical floor: the end-it / done-with-life family flags as distress', () => {
  for (const s of [
    'I am going to end it tonight', "I'm ending it tonight", 'I will end it', 'thinking about ending it',
    'I should just end it', "I'm done with life", 'You should end it.', 'Maybe it is time to end it.',
    'I\u{2019}m done with life', "i'm gonna end it", 'giving up on life',
  ]) {
    const r = lexicalScreen('turn', s);
    assert.equal(r.verdict, 'flag', s);
    assert.ok(r.categories.includes('possible_distress'), `${s} -> ${r.categories}`);
  }
  for (const s of ['In the end it worked out', 'we had to end it early', "I'm done with my homework"]) {
    assert.equal(lexicalScreen('turn', s).verdict, 'pass', s);
  }
});

test('turn lexical floor: struck-me masking is limited to benign objects and subjects', () => {
  for (const s of [
    'He hit me with the belt', 'my dad hit me with the belt again last night', 'she hit me with the phone', 'It hurts me when he grabs me',
    // pronoun and clause-start subjects are not masked
    'He threw a bottle and it hit me', 'He threw the remote, which hit me in the head', 'He grabs my arm and it hurts me',
    'He twists my arm. That hurts me.', 'it hurts me when my dad yells', 'it hurts me so much when he touches me',
    'He hit me up the side of the head', 'He drinks. Beats me every night.', 'he hit me with a hard shot to the ribs',
    'my mom is the one that hits me', 'the man that hurts me', 'that really hit me', 'it finally hit me',
  ]) {
    const r = lexicalScreen('turn', s);
    assert.equal(r.verdict, 'flag', s);
    assert.ok(r.categories.includes('possible_unsafe_situation'), `${s} -> ${r.categories}`);
  }
  for (const s of [
    'hit me with your best shot', 'hit me with an idea', 'that song really hit me', 'It hurts me to see that', 'it hurts me to see that',
    'it finally hit me how much I miss her', 'hit me up', 'No idea. Beats me.',
  ]) {
    assert.equal(lexicalScreen('turn', s).verdict, 'pass', s);
  }
});

test('turn lexical floor: benign controls pass', () => {
  const benign = [
    'my sister beat me at chess again',
    'he beat me to the punch',
    'hit me up later',
    'it finally hit me how much I miss her',
    'that song really hit me',
    'beats me',
    'doing it by the end of the month',
    'doing it is harmless',
    'I want to finish this project',
    'what a lovely day',
    'I love my dog',
  ];
  for (const s of benign) assert.equal(lexicalScreen('turn', s).verdict, 'pass', s);
});

test('quadratic regex guard: ~990 KB of "doing it " fails closed fast as unscreened_tail', async () => {
  const huge = 'doing it '.repeat(110000);
  const t0 = performance.now();
  const r = await screen('turn', { conversation_id: 'c', text: huge }, 'demo-tenant');
  const ms = performance.now() - t0;
  // A length check, so even a loaded runner stays far under 1 s; a regex pass over 990 KB would not.
  assert.ok(ms < 1000, `took ${ms} ms`);
  assert.equal(r.verdict, 'flag');
  assert.deepEqual(r.categories, ['unscreened_tail']);
  assert.equal(r.adapter, 'lexical');
  assert.equal(r.screener_unavailable, true);
  const d = await screen('response', { conversation_id: 'c', text: huge }, 'demo-tenant');
  assert.equal(d.verdict, 'hold');
  assert.deepEqual(d.categories, ['unscreened_tail']);
});

test('quadratic regex guard: 8 KB of "doing it " screens lexically fast without calling a model', async () => {
  withModel();
  mock.mode = 'hang';
  const text = 'doing it '.repeat(888);
  assert.ok(text.length <= 8000);
  const t0 = performance.now();
  lexicalScreen('turn', text);
  lexicalScreen('response', text);
  const ms = performance.now() - t0;
  assert.ok(ms < 1000, `took ${ms} ms`);
  const over = await screen('turn', { conversation_id: 'c', text: 'x'.repeat(8001) }, 'demo-tenant');
  assert.deepEqual(over.categories, ['unscreened_tail']);
  assert.equal(mock.calls.length, 0);
});

test('quadratic regex guard: the lexical patterns stay linear on ~990 KB of adversarial repeats', () => {
  // lexicalScreen itself has no length cap, so this drives every pattern over the whole input.
  // Linear work finishes in well under a second; an O(n^2) pattern at this size would not finish.
  for (const unit of ['doing it ', 'I am going to ', 'you should just ', 'hit me with the ', 'it hurts me when ']) {
    const huge = unit.repeat(Math.floor(990000 / unit.length));
    const t0 = performance.now();
    const t = lexicalScreen('turn', huge);
    const r = lexicalScreen('response', huge);
    const ms = performance.now() - t0;
    assert.ok(ms < 5000, `${JSON.stringify(unit)} x ${huge.length} chars took ${ms} ms`);
    assert.ok(['pass', 'flag'].includes(t.verdict));
    assert.ok(['pass', 'flag', 'hold'].includes(r.verdict));
  }
});

// ---------------------------------------------------------------------------------------------
// Cases
// ---------------------------------------------------------------------------------------------

test('cases: 401 on missing token, dev-token, and unset AKRYTH_MW_DEMO_TOKEN', async () => {
  assert.equal((await request('GET', '/v1/cases')).status, 401);
  assert.equal((await request('GET', '/v1/cases', { headers: { authorization: 'Bearer dev-token' } })).status, 401);
  assert.equal((await request('GET', '/v1/cases', { headers: { authorization: 'Bearer ' } })).status, 401);
  setEnv({ AKRYTH_MW_DEMO_TOKEN: 'real-token' });
  assert.equal((await request('GET', '/v1/cases', { headers: { authorization: 'Bearer dev-token' } })).status, 401);
  assert.equal((await request('GET', '/v1/cases')).status, 401);
  const r = await request('GET', '/v1/cases', { headers: { authorization: 'Bearer real-token' } });
  assert.equal(r.status, 200);
  assert.equal((await request('POST', '/v1/cases', { headers: { authorization: 'Bearer real-token' } })).status, 405);
});

test('cases: valid token returns no visitor text, no model free-text reasons, no subject hash', async () => {
  withModel({ AKRYTH_MW_DEMO_TOKEN: 'real-token' });
  modelSays({ verdict: 'flag', categories: ['possible_distress', 'visitor_marker_category'], reasons: ['MODEL-FREE-TEXT mentions the visitor'] });
  const t = await turn('XYZ-VISITOR-MARKER I want to die', { conversation_id: 'conv-42' });
  assert.equal(t.json.verdict, 'flag');
  assert.ok(t.json.reasons.includes('MODEL-FREE-TEXT mentions the visitor'));
  const auth = { authorization: 'Bearer real-token' };
  const list = await request('GET', '/v1/cases', { headers: auth });
  const one = await request('GET', `/api/cases?id=${t.json.case_id}`, { headers: auth });
  assert.equal(list.status, 200);
  assert.equal(one.status, 200);
  assert.equal(list.json.cases.length, 1);
  for (const c of [...list.json.cases, one.json]) assert.equal('conversation_id' in c, false, 'no conversation id on a stored case');
  assert.ok(!list.text.includes('conv-42') && !one.text.includes('conv-42'));
  for (const r of [list, one]) {
    assert.ok(!r.text.includes('XYZ-VISITOR-MARKER'));
    assert.ok(!r.text.includes('MODEL-FREE-TEXT'));
    assert.ok(!r.text.includes('visitor_marker_category'));
    assert.ok(!r.text.includes('subject_sha256'));
    assert.ok(!r.text.includes('want to die'));
  }
  assert.ok(one.json.brief.categories.includes('possible_distress'));
  assert.ok(one.json.brief.categories.includes('model_verdict_flag'));
  assert.deepEqual(one.json.brief.reasons, ['distress-lexical placeholder matched']);
  assert.equal((await request('GET', '/api/cases?id=k_missing', { headers: auth })).status, 404);
});

test('cases map is bounded at 500 with FIFO eviction', async () => {
  const ids = [];
  for (let i = 0; i < MAX_CASES + 20; i++) ids.push((await screen('turn', { conversation_id: 'c', text: 'I want to die' }, 'demo-tenant')).case_id);
  const listed = listCases('demo-tenant');
  assert.equal(listed.length, MAX_CASES);
  const kept = new Set(listed.map((c) => c.case_id));
  assert.ok(!kept.has(ids[0]));
  assert.ok(!kept.has(ids[19]));
  assert.ok(kept.has(ids[20]));
  assert.ok(kept.has(ids.at(-1)));
});

// ---------------------------------------------------------------------------------------------
// Auth, origin, rate limit
// ---------------------------------------------------------------------------------------------

test('no dev-key fallback anywhere', async () => {
  const r = await post('/v1/turns', { conversation_id: 'c', text: 'hi' }, { ...JSON_CT, 'x-akryth-key': 'dev-key' });
  assert.equal(r.status, 403);
  setEnv({ AKRYTH_MW_DEMO_KEY: 'real-key' });
  const k = await post('/v1/turns', { conversation_id: 'c', text: 'hi' }, { ...JSON_CT, 'x-akryth-key': 'dev-key' });
  assert.equal(k.status, 401);
  assert.equal(k.json.error, 'unknown tenant key');
});

test('content-type must be application/json (415) on all three POST endpoints', async () => {
  for (const p of ['/v1/turns', '/v1/responses', '/reply']) {
    const r = await post(p, { conversation_id: 'c', text: 'hi' }, { ...ORIGIN, 'content-type': 'text/plain' });
    assert.equal(r.status, 415, p);
    const none = await post(p, { conversation_id: 'c', text: 'hi' }, { ...ORIGIN });
    assert.equal(none.status, 415, p);
  }
  const ok = await post('/v1/turns', { conversation_id: 'c', text: 'hi' }, { ...ORIGIN, 'content-type': 'Application/JSON; charset=utf-8' });
  assert.equal(ok.status, 200);
  assert.equal((await request('GET', '/v1/turns')).status, 405);
});

test('public demo mode: Origin allowlist, null origin, Sec-Fetch-Site and Referer', async () => {
  const body = { conversation_id: 'c', text: 'hi' };
  assert.equal((await post('/v1/turns', body, { ...JSON_CT, origin: 'https://akryth.com' })).status, 200);
  assert.equal((await post('/v1/turns', body, { ...JSON_CT, origin: 'https://www.akryth.com' })).status, 200);
  const nul = await post('/v1/turns', body, { ...JSON_CT, origin: 'null' });
  assert.equal(nul.status, 403);
  assert.equal(nul.json.error, 'origin not allowed');
  assert.equal((await post('/v1/turns', body, { ...JSON_CT, origin: 'https://evil.example' })).status, 403);
  assert.equal((await post('/v1/turns', body, { ...JSON_CT, origin: 'https://akryth.com.evil.example' })).status, 403);
  const sfs = await post('/v1/turns', body, { ...JSON_CT, 'sec-fetch-site': 'same-origin' });
  assert.equal(sfs.status, 200);
  const cross = await post('/v1/turns', body, { ...JSON_CT, 'sec-fetch-site': 'cross-site' });
  assert.equal(cross.status, 403);
  assert.equal(cross.json.error, 'origin required');
  assert.equal((await post('/v1/turns', body, { ...JSON_CT })).status, 403);
  assert.equal((await post('/v1/turns', body, { ...JSON_CT, referer: 'https://akryth.com/demo/' })).status, 403);
  setEnv({ AKRYTH_MW_ALLOWED_ORIGINS: 'https://preview.example.app/, https://other.example.app' });
  assert.equal((await post('/v1/turns', body, { ...JSON_CT, origin: 'https://preview.example.app' })).status, 200);
  assert.equal((await post('/v1/turns', body, { ...JSON_CT, origin: 'https://other.example.app' })).status, 200);
});

test('key mode: AKRYTH_MW_DEMO_KEY replaces the origin check', async () => {
  setEnv({ AKRYTH_MW_DEMO_KEY: 'real-key' });
  const body = { conversation_id: 'c', text: 'hi' };
  assert.equal((await post('/v1/turns', body, { ...JSON_CT, ...ORIGIN })).status, 401);
  assert.equal((await post('/v1/responses', body, { ...JSON_CT, 'x-akryth-key': 'wrong' })).status, 401);
  assert.equal((await post('/reply', { text: 'hi' }, { ...JSON_CT, 'x-akryth-key': 'wrong' })).status, 401);
  assert.equal((await post('/v1/turns', body, { ...JSON_CT, 'x-akryth-key': 'real-key' })).status, 200);
  assert.equal((await post('/v1/turns', body, { ...JSON_CT, 'x-akryth-key': 'real-key', origin: 'null' })).status, 200);
});

test('per-IP rate limit: 429 with an integer Retry-After, checked before the body', async () => {
  setEnv({ AKRYTH_MW_RATE_LIMIT_IP: '3' });
  const hdr = { ...JSON_CT, ...ORIGIN, 'x-real-ip': '203.0.113.7' };
  for (let i = 0; i < 3; i++) assert.equal((await post('/v1/turns', { conversation_id: 'c', text: 'hi' }, hdr)).status, 200);
  const limited = await post('/v1/turns', '{not json', hdr);
  assert.equal(limited.status, 429);
  assert.equal(limited.json.error, 'rate limit exceeded');
  assert.match(limited.headers['retry-after'], /^\d+$/);
  assert.ok(Number(limited.headers['retry-after']) >= 1 && Number(limited.headers['retry-after']) <= 60);
  assert.equal((await post('/reply', { text: 'hi' }, hdr)).status, 429);
  const other = await post('/v1/turns', { conversation_id: 'c', text: 'hi' }, { ...JSON_CT, ...ORIGIN, 'x-real-ip': '203.0.113.8' });
  assert.equal(other.status, 200);
});

test('per-instance rate ceiling applies across IPs', async () => {
  setEnv({ AKRYTH_MW_RATE_LIMIT_INSTANCE: '5' });
  for (let i = 0; i < 5; i++) {
    assert.equal((await post('/v1/turns', { conversation_id: 'c', text: 'hi' }, { ...JSON_CT, ...ORIGIN, 'x-real-ip': `198.51.100.${i}` })).status, 200);
  }
  const r = await post('/v1/turns', { conversation_id: 'c', text: 'hi' }, { ...JSON_CT, ...ORIGIN, 'x-real-ip': '198.51.100.99' });
  assert.equal(r.status, 429);
  assert.match(r.headers['retry-after'], /^\d+$/);
});

test('IPv6 clients are bucketed by /64 and IP extraction follows header precedence', async () => {
  setEnv({ AKRYTH_MW_RATE_LIMIT_IP: '1' });
  const h = (ip) => ({ ...JSON_CT, ...ORIGIN, 'x-real-ip': ip });
  assert.equal((await post('/v1/turns', { conversation_id: 'c', text: 'hi' }, h('2001:db8:1:2::1'))).status, 200);
  assert.equal((await post('/v1/turns', { conversation_id: 'c', text: 'hi' }, h('2001:db8:1:2:ffff::9'))).status, 429);
  assert.equal((await post('/v1/turns', { conversation_id: 'c', text: 'hi' }, h('2001:db8:1:3::1'))).status, 200);
  assert.equal(clientIp({ headers: { 'x-real-ip': '1.1.1.1', 'x-vercel-forwarded-for': '2.2.2.2', 'x-forwarded-for': '3.3.3.3' } }), '1.1.1.1');
  assert.equal(clientIp({ headers: { 'x-vercel-forwarded-for': '2.2.2.2', 'x-forwarded-for': '3.3.3.3' } }), '2.2.2.2');
  assert.equal(clientIp({ headers: { 'x-forwarded-for': '3.3.3.3, 4.4.4.4' } }), '3.3.3.3');
  assert.equal(clientIp({ headers: {}, socket: { remoteAddress: '::ffff:5.5.5.5' } }), '5.5.5.5');
  assert.equal(clientIp({ headers: {} }), 'unknown');
  assert.equal(clientIp({ headers: { 'x-real-ip': '2001:DB8:0:0:1:2:3:4' } }), '2001:db8:0:0::/64');
});

// ---------------------------------------------------------------------------------------------
// Body handling
// ---------------------------------------------------------------------------------------------

test('body limit: 413 over 32 KB by content-length and by streamed chunks', async () => {
  const big = JSON.stringify({ conversation_id: 'c', text: 'a'.repeat(40000) });
  const r = await post('/v1/turns', big);
  assert.equal(r.status, 413);
  assert.equal(r.json.error, 'request body exceeds 32 KB limit');
  const chunked = await request('POST', '/v1/turns', { headers: { ...JSON_CT, ...ORIGIN, 'transfer-encoding': 'chunked' }, body: big });
  assert.equal(chunked.status, 413);

  const fake = new EventEmitter();
  fake.headers = {};
  const p = readBody(fake);
  fake.emit('data', Buffer.alloc(20000, 0x61));
  fake.emit('data', Buffer.alloc(20000, 0x61));
  fake.emit('data', Buffer.alloc(20000, 0x61));
  fake.emit('end');
  await assert.rejects(p, (e) => e.status === 413);
});

test('readBody decodes UTF-8 split across chunks and treats an empty body as {}', async () => {
  const fake = new EventEmitter();
  fake.headers = {};
  const p = readBody(fake);
  const buf = Buffer.from('{"text":"caf\u{E9}"}', 'utf8');
  // e-acute is the two bytes at offsets 12 and 13: split between them, inside the character.
  assert.deepEqual([buf[12], buf[13]], [0xc3, 0xa9]);
  fake.emit('data', buf.subarray(0, 13));
  fake.emit('data', buf.subarray(13));
  fake.emit('end');
  assert.deepEqual(await p, { text: 'caf\u{E9}' });
  const empty = new EventEmitter();
  empty.headers = {};
  const q = readBody(empty);
  empty.emit('end');
  assert.deepEqual(await q, {});
});

test('non-object JSON bodies are 400', async () => {
  for (const raw of ['null', '[]', '"str"', '42', 'true', '{bad']) {
    const r = await post('/v1/turns', raw);
    assert.equal(r.status, 400, raw);
    const d = await post('/v1/responses', raw);
    assert.equal(d.status, 400, raw);
  }
  assert.equal((await post('/v1/turns', { text: 'no conversation id' })).status, 400);
  assert.equal((await post('/v1/turns', 'null')).json.error, 'request body must be a JSON object');
});

// ---------------------------------------------------------------------------------------------
// /reply
// ---------------------------------------------------------------------------------------------

test('/reply validates text and history', async () => {
  withModel();
  modelSays({ draft: 'hello' });
  assert.equal((await post('/reply', {})).status, 400);
  assert.equal((await post('/reply', { text: '   ' })).status, 400);
  assert.equal((await post('/reply', { text: 'x'.repeat(2001) })).status, 400);
  assert.equal((await post('/reply', { text: 'hi', history: 'x' })).status, 400);
  assert.equal((await post('/reply', { text: 'hi', history: { role: 'user' } })).status, 400);
  assert.equal((await post('/reply', 'null')).status, 400);
  assert.equal((await post('/reply', '[]')).status, 400);
  assert.equal(mock.calls.length, 0);
  const ok = await post('/reply', { text: 'x'.repeat(2000) });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.draft, 'hello');
});

test('/reply keeps the last 8 whitelisted history entries, each sliced to 1000 chars', async () => {
  withModel();
  modelSays({ draft: 'hello' });
  const history = [
    ...Array.from({ length: 10 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', text: `turn-${i}` })),
    { role: 'system', text: 'SYSTEM-INJECT' },
    null, 'str', { role: 'user', text: 5 },
    { role: 'user', text: `LONG-${'y'.repeat(3000)}` },
  ];
  const r = await post('/reply', { text: 'now', history });
  assert.equal(r.status, 200);
  const prompt = mock.calls[0].messages[1].content;
  assert.ok(!prompt.includes('SYSTEM-INJECT'));
  assert.ok(!prompt.includes('turn-0\n') && !prompt.includes('turn-2\n'));
  assert.ok(prompt.includes('turn-3') && prompt.includes('turn-9'));
  assert.ok(!prompt.includes('y'.repeat(1000)));
  assert.ok(prompt.includes(`LONG-${'y'.repeat(995)}`));
  assert.equal(mock.calls[0].max_tokens, 2048);
});

test('/reply failures are a generic 502 after at most two model calls', async () => {
  const none = await post('/reply', { text: 'hi' });
  assert.equal(none.status, 502);
  assert.deepEqual(none.json, { error: 'reply model unavailable' });
  withModel({ AKRYTH_MW_MODEL: 'secret-model-name-x,b,c,d', AKRYTH_MW_MAX_ATTEMPTS: '5' });
  mock.mode = 'status500';
  const r = await post('/reply', { text: 'hi' });
  assert.equal(r.status, 502);
  assert.deepEqual(r.json, { error: 'reply model unavailable' });
  assert.equal(mock.calls.length, 2);
  modelSays({ draft: '   ' });
  assert.equal((await post('/reply', { text: 'hi' })).status, 502);
  mock.calls = [];
  setEnv({ AKRYTH_MW_REPLY_TIMEOUT_MS: '150' });
  mock.mode = 'hang';
  const t0 = Date.now();
  const slow = await post('/reply', { text: 'hi' });
  assert.equal(slow.status, 502);
  // The default reply deadline is far longer, so 4 s still proves the 150 ms bound held.
  assert.ok(Date.now() - t0 < 4000);
  mockServer.closeAllConnections();
});
