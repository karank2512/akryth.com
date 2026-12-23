// Shared helpers for the site tests. Pure ASCII, no dependencies.
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import vm from 'node:vm';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const ORIGIN = 'https://www.akryth.com';

// app: one of the seven routes rendered by the approved front end (style.css, motion.css, motion.js, app.js).
// Twelve are plain documents in the same approved shell: style.css, then assets/site.css.
// tool: the Eval playground, a document page with its own style sheet and script (site-playground.test.mjs).
// active: which top navigation link a document page marks as its section.
export const PAGES = [
  { path: '/', file: 'index.html', app: 'home' },
  { path: '/request-access/', file: 'request-access/index.html', app: 'access' },
  { path: '/eval/', file: 'eval/index.html', app: 'eval' },
  { path: '/sdk/', file: 'sdk/index.html', app: 'sdk' },
  { path: '/recogniser/', file: 'recogniser/index.html', app: 'recogniser' },
  { path: '/developers/', file: 'developers/index.html', app: 'developers' },
  { path: '/research/', file: 'research/index.html', app: 'research' },
  { path: '/eval/overview/', file: 'eval/overview/index.html', active: 'products' },
  { path: '/eval/playground/', file: 'eval/playground/index.html', tool: true, active: 'products' },
  { path: '/sdk/overview/', file: 'sdk/overview/index.html', active: 'products' },
  { path: '/recogniser/overview/', file: 'recogniser/overview/index.html', active: 'products' },
  { path: '/developers/overview/', file: 'developers/overview/index.html', active: 'developers' },
  { path: '/research/h01-revocation-exposure/', file: 'research/h01-revocation-exposure/index.html', article: true, active: 'research' },
  { path: '/research/controlled-minimization/', file: 'research/controlled-minimization/index.html', article: true, active: 'research' },
  { path: '/research/equal-budget-discovery/', file: 'research/equal-budget-discovery/index.html', article: true, active: 'research' },
  { path: '/research/build-vs-integrate/', file: 'research/build-vs-integrate/index.html', article: true, active: 'research' },
  { path: '/research/aegis-nemotron-tradeoffs/', file: 'research/aegis-nemotron-tradeoffs/index.html', article: true, active: 'research' },
  { path: '/research/action-verification/', file: 'research/action-verification/index.html', article: true, active: 'research' },
  { path: '/privacy/', file: 'privacy/index.html' },
  { path: '/terms/', file: 'terms/index.html' },
];

export const ARTICLES = PAGES.filter((p) => p.article);
export const APP_PAGES = PAGES.filter((p) => p.app);
export const DOC_PAGES = PAGES.filter((p) => !p.app && !p.tool);

// Template content is inert until app.js clones it; noscript content shows only without scripts.
export const withoutTemplates = (html) => html.replace(/<template\b[\s\S]*?<\/template>/g, '');
export const withoutNoscript = (html) => html.replace(/<noscript>[\s\S]*?<\/noscript>/g, '');

// The approved files that must stay byte-identical to the approved handoff.
export const APPROVED_SHA256 = {
  'style.css': '383554b11dba4bc2fe43ee81f23b599abb13250a4330c199de22492e90e2ae19',
  'motion.css': 'c450cd427940f85e39cefa24ecf91401330e5fdb525beba14191a84c72aedf14',
  'motion.js': '62681a84b79241e0b0680e641574400aa2f3b92b472f4eab72e87582ce890e48',
  'cormorant-garamond/CormorantGaramond_400Regular.ttf': '7b99138ffa3baab8616d8491dc6d75961c5ae568b206c5031fbc7bb127385428',
  'cormorant-garamond/CormorantGaramond_400Regular_Italic.ttf': '64af109bd58506885c366991e35904180112c7e3359bd9ad9945202bfeb949d3',
  'cormorant-garamond/OFL.txt': '60700d351cac4650c51f3f9db318d2a420f8b45052dba2715eb5fec41f0f6956',
  'dm-sans/DMSans_400Regular.ttf': '20ccb90498d8ca511bb0be31a74eccd5f29fbe1161852ef72781b703929e98ec',
  'dm-sans/DMSans_400Regular_Italic.ttf': '2677138afc090d2b5e401bb107347601bb7eb015853be564c4cbfdf021de690a',
  'dm-sans/OFL.txt': '9af36190332437f5ecd09974de43c1f7c77a310a996cdd8ceb25628b458840e1',
};

// The vendored drawing engine: a minified subset of three.js 0.180.0. It is pinned here, and the checks that
// read prose or look for tracking calls skip it, because shader source (texelFetch) and minified names match them.
export const ENGINE = 'handoff/three.min.js';
export const ENGINE_SHA256 = '40e6b3ea91d55993b51240ecc01ab9c61c2664003d4188f9312aef197a791839';

// The approved header and footer, shared by all twenty pages. Document pages mark their section in the
// top navigation (Products by colour only; Research and Developers also with aria-current).
const NAV = { products: ['/#products', 'Products'], research: ['/research/', 'Research'], developers: ['/developers/', 'Developers'] };
export function approvedHeader(active = null) {
  const links = Object.entries(NAV).map(([key, [href, label]]) => {
    const on = key !== active ? '' : key === 'products' ? ' class="active"' : ' class="active" aria-current="true"';
    return `<a href="${href}"${on}>${label}</a>`;
  }).join('');
  return '<header><div class="wrap bar"><a class="brand" href="/" aria-label="Akryth home">akryth</a>\n'
    + `<nav id="navigation">${links}</nav>\n`
    + '<a class="request" href="/request-access/">Request access</a>\n'
    + '<button id="menu" aria-label="Menu" aria-expanded="false" aria-controls="navigation"><i></i><i></i></button>\n'
    + '</div></header>\n';
}
export const APPROVED_FOOTER = '<footer class="wrap"><a class="brand" href="/">akryth</a><div>\n'
  + '<a href="/research/">Research</a><a href="/developers/">Developers</a><a href="https://github.com/karank2512/akryth.com">GitHub</a><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a></div></footer>\n';

// Anchor hrefs (not link, script or img) in an HTML fragment.
export const anchorHrefs = (html) => [...html.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)].map((m) => m[1]);

export const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
export const exists = (rel) => existsSync(join(ROOT, rel));

export function listFiles(dir = '', out = []) {
  for (const name of readdirSync(join(ROOT, dir))) {
    if (name === '.git' || name === 'node_modules') continue;
    const rel = dir ? `${dir}/${name}` : name;
    if (statSync(join(ROOT, rel)).isDirectory()) listFiles(rel, out);
    else out.push(rel);
  }
  return out;
}

// Every HTML file in the published tree (tests and CI config are excluded from deploys).
export const htmlFiles = () => listFiles().filter((f) => f.endsWith('.html'));

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

// Minimal well-formedness check: every non-void element is closed, in order.
export function balanceError(html) {
  const s = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!doctype[^>]*>/i, '')
    .replace(/<(script|style)\b([^>]*)>[\s\S]*?<\/\1>/gi, '<$1$2></$1>');
  const stack = [];
  for (const m of s.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*?)(\/?)>/g)) {
    const [, closing, rawTag, , self] = m;
    const tag = rawTag.toLowerCase();
    if (closing) {
      const top = stack.pop();
      if (top !== tag) return `unexpected </${tag}>, expected </${top}>`;
    } else if (!VOID.has(tag) && !self) {
      stack.push(tag);
    }
  }
  return stack.length ? `unclosed: ${stack.join(' > ')}` : null;
}

export const attrValues = (html, attr) => [...html.matchAll(new RegExp(`\\s${attr}="([^"]*)"`, 'g'))].map((m) => m[1]);
export const ids = (html) => attrValues(html, 'id');
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', ndash: '\u2013', mdash: '\u2014', rsquo: '\u2019', lsquo: '\u2018', ldquo: '\u201c', rdquo: '\u201d', rarr: '\u2192', larr: '\u2190', times: '\u00d7', middot: '\u00b7', minus: '\u2212' };
export const decode = (s) => s.replace(/&([a-z]+);/g, (m, n) => (n in ENTITIES ? ENTITIES[n] : m));
export const textOf = (html) => decode(html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' '));

// Resolve a same-site link to the file that serves it.
export function fileForPath(p) {
  const clean = p.split('#')[0].split('?')[0];
  if (clean.endsWith('/')) return `${clean.slice(1)}index.html`;
  return clean.slice(1);
}

export function pngSize(rel) {
  const b = readFileSync(join(ROOT, rel));
  const sig = b.subarray(0, 8).toString('hex');
  if (sig !== '89504e470d0a1a0a') return null;
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

export function templateHTML(html, id) {
  const m = html.match(new RegExp(`<template id="${id}">([\\s\\S]*?)</template>`));
  return m ? m[1] : null;
}

// Evaluate the data and page builders of app.js (everything before it touches the live document),
// with the two templates taken from index.html.
export function loadApp() {
  const src = readFileSync(join(ROOT, 'app.js'), 'utf8');
  const index = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const cut = src.indexOf("const app=$('#app')");
  if (cut < 0) throw new Error('app.js: app root not found');
  const tpl = { '#home': templateHTML(index, 'home'), '#evalExample': templateHTML(index, 'evalExample') };
  const document = { querySelector: (s) => (s in tpl ? { innerHTML: tpl[s] } : null), querySelectorAll: () => [] };
  return vm.runInNewContext(`${src.slice(0, cut)};({studies,rows,pages,paths,anchors,meta,pageFor,walkthrough,base})`, { document });
}
