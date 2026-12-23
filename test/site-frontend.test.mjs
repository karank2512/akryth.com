// The approved front end: byte-exact assets, load order, seven canonical route entry points,
// generated page content and the History API router with legacy hash compatibility. Pure ASCII.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { ROOT, ORIGIN, APP_PAGES, PAGES, APPROVED_SHA256, read, exists, listFiles, htmlFiles, attrValues, ids, fileForPath, templateHTML, loadApp, balanceError, approvedHeader, APPROVED_FOOTER } from './lib/site.mjs';
import { boot } from './lib/router.mjs';

const sha = (rel) => createHash('sha256').update(readFileSync(join(ROOT, rel))).digest('hex');
const app = read('app.js');
const A = loadApp();
const KEYS = ['home', 'eval', 'sdk', 'recogniser', 'developers', 'research', 'access'];

// ---------- approved files ----------

test('approved styles, motion script and fonts are byte-identical to the approved handoff', () => {
  const want = APPROVED_SHA256;
  assert.equal(Object.keys(want).length, 9);
  for (const [f, h] of Object.entries(want)) assert.equal(sha(f), h, f);
  for (const dir of ['cormorant-garamond', 'dm-sans']) {
    assert.deepEqual(listFiles(dir).map((f) => f.slice(dir.length + 1)).sort(), Object.keys(want).filter((f) => f.startsWith(`${dir}/`)).map((f) => f.slice(dir.length + 1)).sort(), dir);
    assert.match(read(`${dir}/OFL.txt`), /SIL OPEN FONT LICENSE Version 1\.1/, `${dir} licence`);
  }
});

test('every font the approved styles reference is served from this site', () => {
  const css = read('style.css') + read('motion.css');
  const urls = [...css.matchAll(/url\(([^)]+)\)/g)].map((m) => m[1].replace(/["']/g, ''));
  assert.ok(urls.includes('/cormorant-garamond/CormorantGaramond_400Regular.ttf'));
  assert.ok(urls.includes('/cormorant-garamond/CormorantGaramond_400Regular_Italic.ttf'));
  assert.ok(urls.includes('/dm-sans/DMSans_400Regular.ttf'));
  for (const u of urls) {
    assert.ok(u.startsWith('/') && !u.startsWith('//'), `remote asset ${u}`);
    assert.ok(exists(fileForPath(u)), u);
  }
});

const slice = (a, b) => {
  const i = app.indexOf(a);
  const j = app.indexOf(b, i + a.length);
  assert.ok(i >= 0 && j > i, `${a} .. ${b}`);
  return app.slice(i, j);
};

// The only behavioral changes to app.js since the approved handoff are the two authorized rollout
// fixes (Escape returns focus to the menu button, and inner routes compact the header on scroll) and the
// December 2026 research update: new study copy and order, with home, /sdk/ and /recogniser/ choosing
// their studies by slug rather than by position.
test('app.js keeps the approved drawing, reveal, handoff, studies, walkthrough, menu and copy logic byte for byte', () => {
  const between = (a, b) => createHash('sha256').update(slice(a, b)).digest('hex');
  assert.equal(between('const studies=[', '\n\nconst pages={'), '07b8fd29baadc9c3ddc695e984f51c14dd5fdb5c497c378bb4d95888fbb71957', 'studies, rows, intro, devrow (December 2026 research update)');
  assert.equal(between('function walkthroughStep(i){', '\n}\n'), '74cb2c69bc83cde9f75361d2afde03ed23b5ff17545383436546be58938ff0d0', 'walkthroughStep');
  assert.equal(between('function menu(open){', '\nfunction route(){'), 'bc45af38ceda8e084759eb8e510df330be0d5d901d32d72a2c5cbe0d72460e6a', 'menu, with Escape focus return');
  assert.equal(between(" if($('.findings'))", '\n const t=target()'), 'eeb2cf514c60c0d1812193641f04e9e5d83111aca491d4057e1df6b7e329c5c7', 'render steps and Copy address');
  assert.equal(between('function compact(){', '\nfunction activate(){'), 'b210915829e0fa9603d7feffcca2f7cb8581d1f5a6db823561a3f18140a4cc80', 'inner-route compact header');
  assert.equal(between('function activate(){', '\nroute()'), '6400ee62a50bab98fabbbb050333fddfce126f562e3e1f5aab785cc7fd77fb57', 'activate and art');
  assert.equal(between('function art(reduce){', '\nroute()'), '93879166b06c7cf1a14b19ec55ddd73abdb5fc01ccf999e4b3466987c03495ea', 'art, unchanged from the approved handoff');
  const activate = slice('function activate(){', '\nfunction art(reduce){');
  assert.equal(activate.replace("\n else endMotion=compact();", '').length, activate.length - "\n else endMotion=compact();".length, 'activate gains exactly one line');
  assert.ok(app.endsWith('\nroute()\n'), 'renders synchronously on load');
});

const classes = () => {
  const set = new Set();
  return { set, toggle(c, on = !set.has(c)) { if (on) set.add(c); else set.delete(c); return on; }, contains: (c) => set.has(c), add: (c) => set.add(c), remove: (c) => set.delete(c) };
};

// activate() for an inner route (no #ribbon, #finding or .scenarios) in a small fake browser.
function activateInner() {
  const head = { classList: classes() };
  const listeners = {};
  const win = {
    scrollY: 0,
    addEventListener(t, fn) { (listeners[t] ||= []).push(fn); },
    removeEventListener(t, fn) { listeners[t] = (listeners[t] || []).filter((f) => f !== fn); },
  };
  const ctx = {
    window: win, $: (s) => (s === 'header' ? head : null), $$: () => [],
    matchMedia: () => ({ matches: false }), IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} },
    setTimeout: () => 0, clearTimeout: () => {}, innerHeight: 844, innerWidth: 390,
  };
  Object.defineProperty(ctx, 'scrollY', { get: () => win.scrollY });
  vm.runInNewContext(`${slice('function compact(){', '\nfunction art(reduce){')}\nglobalThis.cleanup=activate();`, ctx);
  const scroll = (y) => { win.scrollY = y; for (const fn of listeners.scroll || []) fn(); };
  return { head, listeners, scroll, cleanup: ctx.cleanup };
}

test('inner routes compact the header past 48px of scroll, never at rest, and release it on route change', () => {
  const r = activateInner();
  assert.equal(r.head.classList.contains('compact'), false, 'at rest the header keeps the approved at-rest look');
  assert.equal((r.listeners.scroll || []).length, 1);
  r.scroll(176);
  assert.equal(r.head.classList.contains('compact'), true, '/eval/ at 390x844, scrollY 176');
  r.scroll(48);
  assert.equal(r.head.classList.contains('compact'), false, 'exactly 48px is still at rest');
  r.scroll(49);
  assert.equal(r.head.classList.contains('compact'), true);
  r.cleanup();
  assert.equal(r.head.classList.contains('compact'), false, 'route change removes it');
  assert.equal((r.listeners.scroll || []).length, 0, 'route change removes the scroll listener');
  // Home keeps the approved choreography, which owns the same toggle and threshold.
  assert.match(slice('function activate(){', '\nfunction art(reduce){'), /\n if\(\$\('#ribbon'\)\)\{\n[\s\S]*\n \}\n else endMotion=compact\(\);\n if\(\$\('\.scenarios'\)\)\{/);
  assert.ok(read('motion.js').includes("head.classList.toggle('compact',y>48);"));
  assert.ok(read('motion.js').includes("const end=()=>{head.classList.remove('compact');"));
  const motion = read('motion.css');
  for (const rule of ['header{position:fixed;', 'header.compact{background:#070b15e6;backdrop-filter:blur(17px)}', '.compact .bar{height:68px}', '.compact nav{top:68px}']) assert.ok(motion.includes(rule), rule);
  assert.match(slice('function route(){', '\nwindow.addEventListener'), /shown=key;stop\(\);app\.innerHTML=pages\[key\]\(\);window\.scrollTo\(\{top:0,behavior:'instant'\}\);[\s\S]*stop=activate\(\);/, 'the old route is cleaned up before the new one activates, after the jump to the top');
});

test('Escape closes the open menu and returns focus to the menu button; other keys and clicks behave as approved', () => {
  const nav = { classList: classes() };
  const button = { attrs: {}, focused: 0, setAttribute(k, v) { this.attrs[k] = String(v); }, focus() { this.focused += 1; } };
  const on = {};
  const document = { addEventListener(t, fn) { (on[t] ||= []).push(fn); } };
  vm.runInNewContext(slice('function menu(open){', '\nfunction route(){'), { $: (s) => (s === 'nav' ? nav : s === '#menu' ? button : null), document });
  const key = (k) => on.keydown.forEach((fn) => fn({ key: k }));
  const click = (onButton) => on.click.forEach((fn) => fn({ target: { closest: (s) => (s === '#menu' && onButton ? button : null) } }));
  button.onclick();
  assert.equal(nav.classList.contains('open'), true);
  assert.equal(button.attrs['aria-expanded'], 'true');
  key('Tab');
  assert.equal(nav.classList.contains('open'), true, 'other keys leave it open');
  key('Escape');
  assert.equal(nav.classList.contains('open'), false);
  assert.equal(button.attrs['aria-expanded'], 'false');
  assert.equal(button.focused, 1, 'focus returns to the menu button');
  key('Escape');
  assert.equal(button.focused, 1, 'Escape with the menu closed does not move focus');
  button.onclick();
  click(true);
  assert.equal(nav.classList.contains('open'), true, 'the button click itself does not close the menu');
  click(false);
  assert.equal(nav.classList.contains('open'), false, 'a click anywhere else, including a menu link, closes it');
  assert.equal(button.focused, 1, 'clicks never move focus');
});

test('app.js and motion.js carry only typographic characters beyond ASCII, and no em dash', () => {
  const allowed = new Set(['\u2018', '\u2019', '\u201c', '\u201d', '\u00d7']);
  for (const f of ['app.js', 'motion.js', 'motion.css']) {
    for (const ch of read(f).match(/[^\x00-\x7f]/g) || []) assert.ok(allowed.has(ch), `${f} U+${ch.codePointAt(0).toString(16)}`);
  }
  assert.deepEqual([...new Set(read('style.css').match(/[^\x00-\x7f]/g))], ['\u2212'], 'style.css: the approved minus sign only');
});

test('app.js links stay on this site with root-relative paths and never point back at the live domain', () => {
  assert.equal(A.base, '/research/');
  const absolute = [...app.matchAll(/https?:\/\/[^'"`\s)]+/g)].map((m) => m[0]);
  assert.deepEqual([...new Set(absolute)], ['https://www.akryth.com'], 'only the canonical origin used for metadata');
  assert.doesNotMatch(app, /href="#|,'#(eval|sdk|recogniser|access|research|developers)'/);
  assert.doesNotMatch(app, /fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|document\.cookie/);
});

// ---------- route entry points ----------

const pages = APP_PAGES.map((p) => ({ ...p, html: read(p.file) }));

test('seven canonical routes, each with its own entry point and metadata matching the router', () => {
  assert.deepEqual(Object.keys(A.paths), KEYS);
  assert.deepEqual(pages.map((p) => p.app).sort(), [...KEYS].sort());
  for (const { path, html, app: key } of pages) {
    assert.equal(A.paths[key], path, key);
    const [title, desc] = A.meta[key];
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    assert.ok(html.includes(`<title>${esc(title)}</title>`), `${path} title`);
    for (const tag of [`<meta name="description" content="${esc(desc)}">`, `<meta property="og:title" content="${esc(title)}">`, `<meta property="og:description" content="${esc(desc)}">`, `<meta name="twitter:title" content="${esc(title)}">`, `<meta name="twitter:description" content="${esc(desc)}">`, `<link rel="canonical" href="${ORIGIN}${path}">`, `<meta property="og:url" content="${ORIGIN}${path}">`]) {
      assert.ok(html.includes(tag), `${path} ${tag}`);
    }
    assert.ok(desc.length >= 60 && title.includes('Akryth'), key);
  }
  assert.equal(new Set(KEYS.map((k) => A.meta[k][0])).size, 7, 'titles are unique');
});

test('no page is hidden from search engines', () => {
  for (const f of htmlFiles()) assert.doesNotMatch(read(f), /noindex|nofollow|name="robots"/i, f);
  assert.match(read('robots.txt'), /^User-agent: \*\nAllow: \/\n/);
});

test('style.css loads before motion.css, motion.js before app.js, and the display face is preloaded', () => {
  for (const { path, html } of pages) {
    const head = html.slice(0, html.indexOf('</head>'));
    const sheets = [...head.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => m[1]);
    assert.deepEqual(sheets, ['/style.css', '/motion.css', '/handoff/handoff.css'], path);
    assert.ok(head.includes('<link rel="preload" href="/cormorant-garamond/CormorantGaramond_400Regular.ttf" as="font" crossorigin>'), path);
    assert.ok(head.indexOf('rel="preload"') < head.indexOf('href="/style.css"'), `${path} preload first`);
    const scripts = [...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]);
    assert.deepEqual(scripts, ['<script src="/motion.js">', '<script src="/app.js">'], path);
    assert.ok(html.endsWith('<script src="/motion.js"></script><script src="/app.js"></script></body></html>\n'), `${path} scripts run at the end of the body`);
    assert.doesNotMatch(html, /assets\/site\.(css|js)/, path);
  }
});

const body = (html) => html.slice(html.indexOf('<body>'), html.indexOf('</body>'));
const noscriptless = (html) => body(html).replace(/<noscript>[\s\S]*?<\/noscript>/, '');

test('all seven entry points share the approved header, app root, templates and footer exactly', () => {
  const first = noscriptless(pages[0].html);
  for (const { path, html } of pages) assert.equal(noscriptless(html), first, path);
  assert.ok(first.includes('<main id="app"></main>'), 'the app root holds only the fallback');
  assert.ok(first.startsWith(`<body>\n${approvedHeader()}<main id="app">`));
  assert.ok(first.includes(APPROVED_FOOTER));
  assert.equal(templateHTML(pages[0].html, 'home') !== null && templateHTML(pages[0].html, 'evalExample') !== null, true);
});

test('each entry point has a no-script fallback inside the app root with working plain links', () => {
  for (const { path, html, app: key } of pages) {
    const main = html.match(/<main id="app"><noscript>([\s\S]*?)<\/noscript><\/main>/);
    assert.ok(main, `${path} fallback`);
    const fb = main[1];
    assert.equal(balanceError(fb), null, `${path} fallback balance`);
    assert.equal((fb.match(/<h1>/g) || []).length, 1, `${path} fallback h1`);
    // The home fallback carries the one #products target that /#products needs without scripts.
    assert.deepEqual(ids(fb), key === 'home' ? ['products'] : [], `${path} fallback ids`);
    const hrefs = attrValues(fb, 'href');
    assert.ok(hrefs.length >= 1, path);
    for (const h of hrefs) {
      if (h.startsWith('mailto:')) assert.equal(h, 'mailto:founders@akryth.com?subject=Akryth%20access%20request', path);
      else assert.ok(h.startsWith('/') && exists(fileForPath(h)) && !APP_PAGES.some((p) => p.path === h && p.app === key), `${path} -> ${h}`);
    }
  }
  const fb = (key) => pages.find((p) => p.app === key).html;
  assert.ok(fb('sdk').includes('href="/sdk/overview/"'));
  assert.ok(fb('recogniser').includes('href="/recogniser/overview/"'));
  assert.ok(fb('eval').includes('href="/eval/overview/"'));
  assert.ok(fb('developers').includes('href="/developers/overview/"'));
  for (const s of ['h01-revocation-exposure', 'controlled-minimization', 'equal-budget-discovery', 'build-vs-integrate', 'aegis-nemotron-tradeoffs', 'action-verification']) assert.ok(fb('research').includes(`href="/research/${s}/"`), s);
  assert.ok(fb('access').includes('The email link opens a draft in your mail app.'));
});

// ---------- generated page content ----------

const rendered = Object.fromEntries(KEYS.map((k) => [k, A.pages[k]()]));

test('every link in every rendered view resolves, with no view linking an overview label back to itself', () => {
  for (const [key, html] of Object.entries(rendered)) {
    const all = [...attrValues(html, 'href'), ...attrValues(html, 'src')];
    for (const v of all) {
      if (v.startsWith('/') && !v.startsWith('//')) assert.ok(exists(fileForPath(v)), `${key} -> ${v}`);
      else if (v.startsWith('#')) assert.ok(ids(html).includes(v.slice(1)), `${key} -> ${v}`);
      else if (v.startsWith('mailto:')) assert.ok(['mailto:founders@akryth.com', 'mailto:founders@akryth.com?subject=Akryth%20access%20request'].includes(v), `${key} mailto ${v}`);
      else assert.equal(v, 'https://www.commonsensemedia.org/sites/default/files/research/report/talk-trust-and-trade-offs_2025_web.pdf#page=12', `${key} -> ${v}`);
    }
    assert.doesNotMatch(html, /akryth\.com\/(?!sites)/, `${key} live-domain link`);
  }
  assert.ok(rendered.developers.includes('<a class="textlink" href="/developers/overview/">Read the technical overview</a>'));
  assert.ok(rendered.sdk.includes('<a class="textlink" href="/sdk/overview/">Read the SDK overview</a>'));
  assert.ok(rendered.recogniser.includes('<a class="textlink" href="/recogniser/overview/">Read the Recogniser overview</a>'));
  for (const [k, href] of [['eval', '/eval/'], ['sdk', '/sdk/'], ['recogniser', '/recogniser/']]) assert.ok(rendered.developers.includes(`<a class="devrow" href="${href}">`), k);
  assert.ok(rendered.eval.includes('<a class="textlink" href="/request-access/">Request access</a>'));
  assert.ok(rendered.eval.includes('<a class="textlink" href="/research/h01-revocation-exposure/">Read the study</a>'));
  assert.ok(rendered.eval.includes('<a class="textlink" href="/research/equal-budget-discovery/">Read the comparison</a>'));
  assert.ok(rendered.eval.includes('<a href="/sdk/" class="textlink">Explore the SDK</a>'));
});

test('request access: an email draft with the agreed subject, a Copy address button and no form', () => {
  const html = rendered.access;
  assert.ok(html.includes('<h1>request <em>access.</em></h1>'));
  assert.ok(html.includes('Please leave out sensitive information and real conversations.'));
  assert.ok(html.includes('<a class="request" href="mailto:founders@akryth.com?subject=Akryth%20access%20request">Email founders@akryth.com</a>'));
  assert.ok(html.includes('<button id="copy" aria-live="polite">Copy address</button>'));
  assert.ok(html.includes('<div class="caption">The email link opens a draft in your mail app.</div>'));
  assert.doesNotMatch(html, /<form\b|<input\b|<textarea\b|<select\b/i);
  assert.match(app, /navigator\.clipboard\.writeText\('founders@akryth\.com'\);b\.textContent='Copied'\}catch\{b\.textContent='founders@akryth\.com'\}/);
  const file = read('request-access/index.html');
  assert.doesNotMatch(file, /<form\b|<input\b|<textarea\b|<select\b/i);
  assert.equal(exists('api'), false);
});

// Display order on /research/: the large number on each panel, its study, phrases from the panel and the
// matching figures carried by the full study.
const STUDIES = [
  ['93%', 'controlled-minimization', ['2 unnecessary sensitive passages', 'a conventional brief shared 27', '182 of 184'], ['27/50', '2/50', '182/184']],
  ['2 &rarr; 0', 'h01-revocation-exposure', ['The server blocked new requests', 'accessibility tree', '78 checks'], ['2/2', '0/2', '78/78']],
  ['1.6\u00d7', 'equal-budget-discovery', ['8 new mismatches', '5 for conventional QA', '4 for independent evaluation alone'], ['1.6&times;', '>8</text>', '>5</text>', '>4</text>']],
  ['86%', 'build-vs-integrate', ['53 lines of application code', '367 for a matched in-house implementation', 'all 65 exposure checks'], ['367', '53', '2,660', '65/65', '86%']],
  ['40/40', 'action-verification', ['170 fictional cases', 'zero unsupported confirmations'], ['40/40', '170 fictional cases']],
  ['39', 'aegis-nemotron-tradeoffs', ['27,458 eligible Nemotron prompt rows', '39 unsafe prompts and 20 safe ones'], ['27,458', '+39', '+20']],
];

test('research view: six study panels with their figures, each linking to its full study', () => {
  const html = rendered.research;
  const panels = [...html.matchAll(/<details><summary><b>([^<]+)<\/b>[\s\S]*?<a class="textlink" href="([^"]+)">Read the study<span [^>]+>: [^<]+<\/span><\/a><\/div><\/details>/g)];
  assert.equal(panels.length, 6);
  STUDIES.forEach(([n, slug, copy, source], i) => {
    assert.equal(panels[i][1], n, slug);
    assert.equal(panels[i][2], `/research/${slug}/`, slug);
    for (const c of copy) assert.ok(panels[i][0].includes(c), `${slug}: ${c}`);
    const study = read(`research/${slug}/index.html`);
    for (const s of source) assert.ok(study.includes(s), `${slug} study carries ${s}`);
  });
  assert.equal((rendered.home.match(/class="findings"/g) || []).length, 1, 'home lists selected research');
  assert.equal((A.rows().match(/<details>/g) || []).length, 3, 'three selected studies on home');
  assert.ok(A.rows().includes('<div class="datum"><span>Conventional brief</span><i style="width:54%"></i><span>27/50</span></div>'));
  assert.ok(A.rows().includes('<div class="datum"><span>Akryth selection</span><i style="width:4%"></i><span>2/50</span></div>'));
});

test('SDK and Recogniser views show the build versus integrate and Aegis and Nemotron panels', () => {
  assert.ok(rendered.sdk.includes('<h2>build or integrate?</h2>'));
  assert.ok(rendered.sdk.includes('href="/research/build-vs-integrate/"'));
  assert.equal((rendered.sdk.match(/<details>/g) || []).length, 1);
  assert.ok(rendered.recogniser.includes('<h2>what does a detector miss?</h2>'));
  assert.ok(rendered.recogniser.includes('href="/research/aegis-nemotron-tradeoffs/"'));
  assert.equal((rendered.recogniser.match(/<details>/g) || []).length, 1);
  assert.ok(rendered.sdk.includes('<button data-step="1" aria-pressed="false">Withdraw B</button>'));
});

// ---------- router behavior ----------


test('direct loads of each clean URL render that view and set its metadata', () => {
  for (const key of KEYS) {
    const b = boot(A.paths[key]);
    assert.equal(b.html(), A.pages[key](), key);
    assert.equal(b.document.title, A.meta[key][0], key);
    assert.equal(b.attrs['link[rel="canonical"]'].attrs.href, ORIGIN + A.paths[key], key);
    assert.equal(b.attrs['meta[name="description"]'].attrs.content, A.meta[key][1], key);
    assert.equal(b.attrs['meta[property="og:url"]'].attrs.content, ORIGIN + A.paths[key], key);
    assert.deepEqual(b.log.history, [], `${key} needs no URL rewrite`);
  }
  assert.equal(boot('/eval/index.html').html(), A.pages.eval());
  assert.equal(boot('/sdk').html(), A.pages.sdk());
  assert.equal(boot('/index.html').html(), A.pages.home());
});

test('legacy hash routes map to their canonical URLs', () => {
  const map = { home: '/', eval: '/eval/', sdk: '/sdk/', recogniser: '/recogniser/', developers: '/developers/', research: '/research/', access: '/request-access/' };
  for (const [hash, path] of Object.entries(map)) {
    const b = boot('/', `#${hash}`);
    assert.deepEqual(b.log.history, [['replace', path]], hash);
    assert.equal(b.loc.pathname + b.loc.hash, path, hash);
    assert.equal(b.html(), A.pages[hash](), hash);
    assert.equal(b.document.title, A.meta[hash][0], hash);
  }
});

test('home anchors scroll to their sections, and #finding falls back to the handoff on home', () => {
  for (const id of ['products', 'problem', 'handoff']) {
    const b = boot('/', `#${id}`);
    assert.equal(b.html(), A.pages.home(), id);
    assert.deepEqual(b.log.scrolled, ['top', `#${id}`], id);
    assert.deepEqual(b.log.history, [], `${id} keeps its URL`);
  }
  const f = boot('/', '#finding');
  assert.deepEqual(f.log.scrolled, ['top', '#handoff']);
  const e = boot('/eval/', '#finding');
  assert.equal(e.html(), A.pages.eval());
  assert.deepEqual(e.log.scrolled, ['top', '#finding']);
});

test('active navigation follows the route: Research and Developers, never Products', () => {
  const active = (b) => b.links.filter((a) => a.classList.contains('active')).map((a) => [a.pathname + a.hash, a.attrs['aria-current']]);
  assert.deepEqual(active(boot('/research/')), [['/research/', 'page']]);
  assert.deepEqual(active(boot('/developers/')), [['/developers/', 'page']]);
  for (const p of ['/', '/eval/', '/sdk/', '/recogniser/', '/request-access/']) assert.deepEqual(active(boot(p)), [], p);
  const b = boot('/research/');
  b.click('/eval/');
  assert.deepEqual(active(b), [], 'cleared on navigation');
});

test('in-app links use pushState, same-URL clicks only scroll, and other links navigate normally', () => {
  const b = boot('/');
  assert.equal(b.log.renders.length, 1);
  assert.equal(b.click('/research/'), true);
  assert.deepEqual(b.log.history.at(-1), ['push', 'https://www.akryth.com/research/']);
  assert.equal(b.html(), A.pages.research());
  assert.equal(b.document.title, A.meta.research[0]);
  assert.equal(b.click('/research/'), true, 'same URL');
  assert.equal(b.log.renders.length, 2, 'no re-render on the same URL');
  assert.equal(b.log.scrolled.at(-1), 'top');
  assert.equal(b.click('/#products'), true);
  assert.equal(b.html(), A.pages.home());
  assert.equal(b.log.scrolled.at(-1), '#products');
  assert.equal(b.click('#problem'), true);
  assert.equal(b.log.renders.length, 3, 'section links on home do not re-render');
  assert.equal(b.log.scrolled.at(-1), '#problem');
  assert.deepEqual(b.log.history.at(-1), ['push', 'https://www.akryth.com/#problem']);
  assert.equal(b.click('/request-access/'), true);
  assert.equal(b.html(), A.pages.access());
  const before = b.log.history.length;
  for (const href of ['/research/h01-revocation-exposure/', '/developers/overview/', '/privacy/', '/terms/', 'https://github.com/karank2512/akryth.com', 'mailto:founders@akryth.com?subject=Akryth%20access%20request']) {
    assert.equal(b.click(href), false, href);
  }
  assert.equal(b.click('/eval/', { metaKey: true }), false, 'modifier keys open normally');
  assert.equal(b.click('/eval/', { linkTarget: '_blank' }), false, 'target opens normally');
  assert.equal(b.log.history.length, before);
});

test('back and forward re-render from the URL', () => {
  const b = boot('/');
  b.click('/eval/');
  b.click('/sdk/');
  b.pop('/eval/');
  assert.equal(b.html(), A.pages.eval());
  assert.equal(b.document.title, A.meta.eval[0]);
  b.pop('/');
  assert.equal(b.html(), A.pages.home());
  assert.equal(b.attrs['link[rel="canonical"]'].attrs.href, `${ORIGIN}/`);
  b.pop('/#products');
  assert.equal(b.log.scrolled.at(-1), '#products');
  b.pop('/sdk/');
  assert.equal(b.log.removed, '.replay .textlink', 'SDK view drops its own Explore the SDK link');
});

// ---------- publication hygiene ----------

test('no handoff, checksum, archive, QA or reference material is in the repository', () => {
  // The patterns are assembled from fragments so this guard never carries the strings it bans.
  const join = (...parts) => parts.join('');
  const leakPath = new RegExp([join('START', '-HERE'), join('SHA256', 'SUMS'), join('\\.', 'zip$'), '(^|\\/)reference\\/',
    '(^|\\/)qa\\b', join('\\.', 'env$'), join('preview-se', 'cret')].join('|'), 'i');
  const leakText = new RegExp([join('START', '-HERE'), join('SHA256', 'SUMS'), join('Akryth-Approved', '-Website'),
    join('akryth-cus', 'tody'), join('anti', 'gravity'), join('Cl', 'aude'), join('Co', 'dex'), join('\\/Us', 'ers\\/'),
    join('t3-lane', '-router'), join('W9', '-1B'), join('akryth-fix', '-20261208'), join('q', 'a-', 'r', '[23]')].join('|'), 'i');
  const files = listFiles();
  for (const f of files) assert.doesNotMatch(f, leakPath, f);
  for (const f of files.filter((x) => /\.(html|js|css|md|json|txt|xml)$/.test(x) && !x.startsWith('test/'))) {
    assert.doesNotMatch(read(f), leakText, f);
  }
});

test('the sitemap lists every page, including the overviews, and the overviews are canonical to themselves', () => {
  const sitemap = read('sitemap.xml');
  for (const p of PAGES) assert.ok(sitemap.includes(`<loc>${ORIGIN}${p.path}</loc>`), p.path);
  for (const p of ['eval', 'sdk', 'recogniser', 'developers']) {
    const html = read(`${p}/overview/index.html`);
    assert.ok(html.includes(`<link rel="canonical" href="${ORIGIN}/${p}/overview/">`), p);
    assert.ok(html.includes(`<meta property="og:url" content="${ORIGIN}/${p}/overview/">`), p);
  }
});
