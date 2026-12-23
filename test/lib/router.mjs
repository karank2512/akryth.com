// A small fake browser for app.js routing: location, history, the app root, navigation links,
// metadata tags and listeners. app.js runs up to (not including) activate(), which is stubbed,
// so the canvas and scroll choreography are not exercised here. Pure ASCII.
import vm from 'node:vm';
import { read, templateHTML } from './site.mjs';

const app = read('app.js');

export function boot(pathname, hash = '') {
  const index = read('index.html');
  const tpl = { '#home': templateHTML(index, 'home'), '#evalExample': templateHTML(index, 'evalExample') };
  const loc = { origin: 'https://www.akryth.com', pathname, hash, get href() { return this.origin + this.pathname + this.hash; } };
  const setURL = (u) => { const url = new URL(u, loc.href); loc.pathname = url.pathname; loc.hash = url.hash; };
  const log = { history: [], scrolled: [], renders: [] };
  const history = { state: null, pushState(s, t, u) { log.history.push(['push', u]); setURL(u); }, replaceState(s, t, u) { log.history.push(['replace', u]); setURL(u); } };
  let html = '';
  const root = { get innerHTML() { return html; }, set innerHTML(v) { html = v; log.renders.push(v); } };
  const attrs = {};
  const byId = {};
  const stub = (name) => ({ name, attrs: {}, classList: { set: new Set(), toggle(c, on) { if (on) this.set.add(c); else this.set.delete(c); }, contains(c) { return this.set.has(c); } }, setAttribute(k, v) { this.attrs[k] = String(v); }, removeAttribute(k) { delete this.attrs[k]; }, scrollIntoView() { log.scrolled.push(name); }, remove() { log.removed = name; } });
  const nav = stub('nav'), menu = stub('#menu');
  const links = [['/', '#products'], ['/research/', ''], ['/developers/', '']].map(([p, h]) => Object.assign(stub(`nav ${p}${h}`), { pathname: p, hash: h }));
  const listeners = { doc: {}, win: {} };
  const on = (bag) => (t, fn) => { (bag[t] ||= []).push(fn); };
  const document = {
    title: '',
    querySelector(s) {
      if (s in tpl) return { innerHTML: tpl[s] };
      if (s === '#app') return root;
      if (s === 'nav') return nav;
      if (s === '#menu') return menu;
      if (s.startsWith('meta[') || s.startsWith('link[')) return (attrs[s] ||= stub(s));
      const id = s.match(/^#([\w-]+)$/);
      if (id) return html.includes(`id="${id[1]}"`) ? (byId[s] ||= stub(s)) : null;
      if (s === '.findings') return html.includes('class="findings"') ? (log.findings = { innerHTML: '' }) : null;
      if (s === '.replay .textlink') return html.includes('split replay') ? stub(s) : null;
      if (s === '.viewer' || s === '.viewportText') return html.includes('class="viewer"') ? {} : null;
      return null;
    },
    querySelectorAll(s) { return s === 'nav a' ? links : []; },
    addEventListener: on(listeners.doc),
  };
  const window = { addEventListener: on(listeners.win), scrollTo() { log.scrolled.push('top'); } };
  const cut = app.indexOf('function activate(){');
  const navigator = { clipboard: { async writeText(t) { if (log.clipboardFails) throw new Error('denied'); log.copied = t; } } };
  // Reduced motion: the home page keeps the still, so the handoff scene is not started here (site-handoff.test.mjs covers it).
  const matchMedia = () => ({ matches: true });
  const ctx = { document, window, location: loc, history, navigator, matchMedia };
  const api = vm.runInNewContext(`${app.slice(0, cut)}function activate(){return()=>{}};route();({route,meta,paths})`, ctx);
  const click = (href, mods = {}) => {
    const u = new URL(href, loc.href);
    const a = { href: u.href, origin: u.protocol === 'mailto:' ? 'null' : u.origin, pathname: u.pathname, hash: u.hash, target: mods.linkTarget || '' };
    const e = { target: { closest: (sel) => (sel === 'a[href]' ? a : null) }, button: 0, defaultPrevented: false, metaKey: !!mods.metaKey, preventDefault() { this.defaultPrevented = true; } };
    for (const fn of listeners.doc.click) fn(e);
    return e.defaultPrevented;
  };
  const pop = (u) => { setURL(u); for (const fn of listeners.win.popstate) fn(); };
  return { loc, log, document, links, attrs, byId, api, click, pop, html: () => html };
}
