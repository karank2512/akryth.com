// Shared helpers for the site tests. Pure ASCII, no dependencies.
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const ORIGIN = 'https://www.akryth.com';

export const PAGES = [
  { path: '/', file: 'index.html' },
  { path: '/request-access/', file: 'request-access/index.html' },
  { path: '/eval/', file: 'eval/index.html' },
  { path: '/sdk/', file: 'sdk/index.html' },
  { path: '/recogniser/', file: 'recogniser/index.html' },
  { path: '/developers/', file: 'developers/index.html' },
  { path: '/research/', file: 'research/index.html' },
  { path: '/research/h01-revocation-exposure/', file: 'research/h01-revocation-exposure/index.html', article: true },
  { path: '/research/controlled-minimization/', file: 'research/controlled-minimization/index.html', article: true },
  { path: '/research/equal-budget-discovery/', file: 'research/equal-budget-discovery/index.html', article: true },
  { path: '/research/build-vs-integrate/', file: 'research/build-vs-integrate/index.html', article: true },
  { path: '/research/aegis-nemotron-tradeoffs/', file: 'research/aegis-nemotron-tradeoffs/index.html', article: true },
  { path: '/research/action-verification/', file: 'research/action-verification/index.html', article: true },
  { path: '/privacy/', file: 'privacy/index.html' },
  { path: '/terms/', file: 'terms/index.html' },
];

export const ARTICLES = PAGES.filter((p) => p.article);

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
