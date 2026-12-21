// Home page (approved front end): exact copy, the two line profiles and their three quotes, the cited
// survey figure, the handoff with selective withdrawal, the three tools, selected research and the
// closing invitation. Pure ASCII (non-ASCII via escapes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read, templateHTML, textOf, loadApp, htmlFiles } from './lib/site.mjs';
import { boot } from './lib/router.mjs';

const html = read('index.html');
const home = templateHTML(html, 'home');
const evalExample = templateHTML(html, 'evalExample');
const app = read('app.js');
const text = textOf(home).replace(/\s+/g, ' ');
const A = loadApp();

test('hero: the approved headline, lead and both actions', () => {
  assert.ok(home.includes('<h1><span class="revealLine"><span>when people</span></span> <span class="revealLine"><span><em>confide</em> in AI.</span></span></h1>'));
  assert.ok(home.includes('<p>People may tell an AI more than they want another person to know. Akryth builds AI safety tools for sensitive disclosures and human support.</p>'));
  assert.ok(home.includes('<div class="heroActions"><button class="run"><span class="disc"><span class="play"></span></span>Play walkthrough</button><a class="textlink" href="#problem">Why it matters</a></div>'));
  assert.equal((home.match(/<h1>/g) || []).length, 1);
});

test('two line profiles on one canvas, a strand between them, and three quote states with pause control', () => {
  assert.ok(home.includes('<div class="seam"><canvas id="ribbon" aria-hidden="true"></canvas></div>'));
  assert.ok(home.includes('<div id="cue">&ldquo;I haven&rsquo;t told anyone yet.&rdquo;</div>'));
  assert.ok(home.includes('<div class="timeline"><button data-cue="0">Disclosure</button><button data-cue="1">Support</button><button data-cue="2">Consent</button><button class="motion" aria-label="Pause motion"><span></span></button></div>'));
  assert.ok(app.includes("const labels=['\u201cI haven\u2019t told anyone yet.\u201d','\u201cCan I talk to a person?\u201d','\u201cPlease leave my address out.\u201d'];"));
  assert.ok(app.includes("for(let side=-1;side<=1;side+=2){"), 'one pass per profile');
  assert.ok(app.includes('// A fine strand between the two voices changes rhythm with the conversation.'));
  assert.ok(app.includes("button.setAttribute('aria-label',paused?'Play motion':'Pause motion')"));
  assert.ok(app.includes("const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;"));
  for (const f of ['style.css', 'motion.css']) assert.match(read(f), /prefers-reduced-motion:reduce/, f);
});

test('the problem: approved copy and the cited survey figure with its denominator and source', () => {
  assert.ok(home.includes('<h2 id="problem-heading">asking for help shouldn&rsquo;t mean <em>sharing everything.</em></h2>'));
  assert.match(text, /A safety flag can draw attention to a conversation\. It can\u2019t decide who should step in or what they need to see\./);
  assert.match(text, /Forward the whole chat and private details can reach the wrong person\. Withdraw the whole request and someone who still wants help can lose it\./);
  assert.ok(home.includes('<div class="percent">24<span>%</span></div>'));
  assert.ok(home.includes('<figcaption>of the 758 teens surveyed who used AI companions said they&rsquo;d shared personal or private information with one.</figcaption>'));
  assert.ok(home.includes('<a href="https://www.commonsensemedia.org/sites/default/files/research/report/talk-trust-and-trade-offs_2025_web.pdf#page=12" class="source" target="_blank" rel="noopener noreferrer">Common Sense Media, 2025 &middot; Figure J</a>'));
});

test('handoff: a fictional conversation, three steps, two shared messages, then one retained with the address withdrawn', () => {
  assert.ok(home.includes('<div class="eyebrow">A fictional conversation</div>'));
  assert.ok(home.includes('<h2>take a message back.<br><em>keep the help.</em></h2>'));
  assert.ok(home.includes('<div class="stepsNav"><button data-phase="0">Ask for support</button><button data-phase="1">Share both messages</button><button data-phase="2">Take back the address</button></div>'));
  assert.ok(home.includes('<div class="caption">Illustration of selective withdrawal in a connected reviewer window.</div>'));
  assert.ok(app.includes("const messages=[[],['Could I speak to someone today?','I\u2019m staying at 14 Willow Lane.'],['Could I speak to someone today?']][step];"));
  assert.ok(app.includes("body.innerHTML='<div class=\"awaiting\">Waiting for permission to share</div>'"));
  assert.ok(app.includes("body.insertAdjacentHTML('beforeend','<div class=\"removed\">One message withdrawn</div>')"));
  assert.ok(app.includes("values[0].textContent=step?'Active':'Requested';values[1].textContent=messages.length+' of 2';"));
});

test('three tools, each linking to its canonical page, and Eval offered on its own', () => {
  const tools = [...home.matchAll(/<div><h3><a href="([^"]+)">([^<]+)<\/a><\/h3><p>([^<]+)<\/p><\/div>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(tools, [['/recogniser/', 'Recogniser'], ['/sdk/', 'SDK'], ['/eval/', 'Eval']]);
  assert.ok(home.includes('<h2>from disclosure to <em>human support.</em></h2>'));
  assert.ok(home.includes('<div class="explain"><p>Already have a handoff workflow? Eval can test it independently of the SDK and Recogniser.</p><a href="/eval/" class="textlink">Explore Eval</a></div>'));
  assert.ok(read('motion.js').includes("$$('#products .triptych>div').forEach((el,i)=>{el.insertAdjacentHTML('afterbegin',diagram(i))"), 'line illustrations for the three tools');
});

test('selected research shows three studies and links to all research', () => {
  assert.ok(home.includes('<section class="wrap pad"><div class="researchTop"><h2>selected <em>research.</em></h2><a class="textlink" href="/research/">All research</a></div>\n<div class="findings"></div></section>'));
  const b = boot('/');
  assert.equal(b.log.findings.innerHTML, A.rows());
  const slugs = [...A.rows().matchAll(/href="\/research\/([^/]+)\/"/g)].map((m) => m[1]);
  assert.deepEqual(slugs, ['controlled-minimization', 'equal-budget-discovery', 'build-vs-integrate']);
});

test('closing invitation: request access and the founders address', () => {
  assert.ok(home.includes('<h2>who sees the<br><em>next message?</em></h2>'));
  assert.ok(home.includes('<p>Building an AI product that people confide in? Tell us how your team handles sensitive conversations.</p>'));
  assert.ok(home.includes('<a class="request" href="/request-access/">Request access</a><a class="email" href="mailto:founders@akryth.com">founders@akryth.com</a>'));
});

test('sections run in the approved order', () => {
  const order = ['class="opening"', 'id="problem"', 'class="passage"', 'id="products"', 'class="researchTop"', 'class="close"'].map((n) => home.indexOf(n));
  assert.ok(order.every((i) => i >= 0), 'all sections present');
  assert.deepEqual([...order].sort((a, b) => a - b), order);
});

test('Eval example: H-01 states, the three checks and fictional labels', () => {
  assert.ok(evalExample.includes('<h2>access revoked.<br><em>still visible.</em></h2>'));
  assert.ok(evalExample.includes('<div class="stepsNav"><button data-state="0">Share a message</button><button data-state="1">Revoke permission</button><button data-state="2">Retest after the fix</button></div>'));
  assert.ok(evalExample.includes('<div class="verdict" aria-live="polite"><div>Server access <span></span></div><div>Reviewer screen <span></span></div><div>Accessibility tree <span></span></div></div>'));
  assert.ok(app.includes("const results=[['Allowed','Visible','Visible'],['Revoked','Exposed','Exposed'],['Revoked','Cleared','Cleared']][i];"));
  assert.ok(evalExample.includes('<div class="caption">Interactive illustration using a fictional message.</div>'));
  assert.ok(evalExample.includes('<h2>one claim. <em>three checks.</em></h2>'));
  assert.ok(evalExample.includes('These fictional examples illustrate how Eval compares what the assistant said, what the person authorised and what the system did.'));
  for (const s of ['The reviewer received the entire chat.', 'The address stayed visible in an open review window.', 'The system queued the message. Delivery is still unconfirmed.']) assert.ok(app.includes(s), s);
});

// Integration status must stay honest: Akryth has not made a single verified end-to-end run across
// the Recogniser, SDK and Eval, so no page, rendered view, script or README may claim one.
test('no verified end-to-end or full-stack integration claim anywhere; every mention says it has not been made', () => {
  const sources = [
    ...htmlFiles().map((f) => [f, textOf(read(f))]),
    ...Object.entries(A.pages).map(([k, fn]) => [`view ${k}`, textOf(fn())]),
    ['rows', textOf(A.rows(true))],
    ['app.js', app],
    ['README.md', read('README.md')],
  ];
  const mention = /end[- ]to[- ]end|full[- ]stack|fully integrated|integrated (across|with all)|single verified run/i;
  const negated = /has not been made|have not (run|made)|not claimed|do not claim|does not claim|no claim|is not claimed|\bopen:/i;
  const AFFIRM = [
    /verified end[- ]to[- ]end (run|pass|integration|flow)s? (shows|showed|proves|proved|confirms|confirmed|demonstrates|demonstrated|passed|succeeded)/i,
    /\b(we|akryth) (have|has) (run|made|completed|verified|demonstrated) (a|an|the) (single )?(verified )?end[- ]to[- ]end/i,
    /\b(fully|end[- ]to[- ]end|full[- ]stack) (integrated|verified|validated)\b/i,
    /full[- ]stack integration/i,
    /\bproduction[- ]ready\b/i,
  ];
  let mentions = 0;
  for (const [name, raw] of sources) {
    const flat = raw.replace(/\s+/g, ' ');
    for (const re of AFFIRM) assert.doesNotMatch(flat, re, `${name}: ${re}`);
    for (const sentence of flat.split(/(?<=[.!?])\s+/)) {
      if (!mention.test(sentence)) continue;
      mentions += 1;
      assert.match(sentence, negated, `${name}: "${sentence.trim()}" mentions end-to-end integration without saying it has not been made`);
    }
  }
  assert.ok(mentions >= 4, `found ${mentions} honest mentions`);
  assert.ok(read('README.md').replace(/\s+/g, ' ').includes('A single verified end-to-end run across Recogniser, SDK and Eval has not been made, and is not claimed.'));
  assert.ok(read('sdk/overview/index.html').includes('a single verified end-to-end run across recogniser, sdk and eval has not been made.'));
  assert.ok(read('recogniser/overview/index.html').includes('we do not claim a single verified end-to-end run across recogniser, sdk and eval.'));
  assert.ok(read('eval/overview/index.html').includes('<li><span class="t">open: end-to-end runs</span><span class="d">a single verified run across recogniser, sdk and eval has not been made.</span></li>'));
});

test('the home view is the home template, rendered before first paint by a blocking script', () => {
  assert.equal(A.pages.home(), home);
  assert.doesNotMatch(html, /<script[^>]*\s(defer|async)/);
  assert.match(html, /<main id="app"><noscript>[\s\S]*?<\/noscript><\/main>\n<template id="home">/);
});
