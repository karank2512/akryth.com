// The handoff scene on the home page. Scroll position is the only clock: every frame is a pure
// function of progress, so scrolling back shows exactly the same picture. Nothing is fetched beyond
// this file and three.min.js, and nothing is drawn unless progress or the stage size changes.
import * as THREE from './three.min.js';

/* ---------- time ---------- */

const T = { fan: -0.75, fold: 4.05, landed: 4.95, drop: 4.75, laid: 5.85, roll: 5.95, rolled: 7.1, peel: 7.3, across: 9.15, raise: 8.35, raised: 9.65, end: 12.4 };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, k) => a + (b - a) * k;
const ease = (t, a, b) => { const x = clamp((t - a) / (b - a)); return x * x * x * (x * (6 * x - 15) + 10); };

// Progress (0 to 1 through the pinned scroll) to scene time. The exchange about consent gets the longest stretch.
const PACE = [[0, 0.15], [0.23, 2.8], [0.4, 3.9], [0.53, 5.4], [0.67, 7.1], [0.84, 9.4], [0.93, 11], [1, T.end]];
function pace(p) {
  let i = 0;
  while (i < PACE.length - 2 && p > PACE[i + 1][0]) i++;
  const [a, x] = PACE[i], [b, y] = PACE[i + 1];
  return mix(x, y, clamp((p - a) / (b - a)));
}
const timeAt = (p) => (pace(p - 0.018) + pace(p) + pace(p + 0.018)) / 3;

/* ---------- camera ---------- */

// time, position, look at, field of view, focus, aperture, shift x and y (in stage heights),
// then how far the page colour reaches in from the left, right, top and bottom edges.
const WIDE = [
  [0.0, [-4.9, -5.6, 1.5], [-1.5, -0.3, 0.95], 40, 5.6, 0.5, 0.6, -0.04, 0.66, 0, 0.24, 0.2],
  [1.5, [-3.9, -5.2, 2.2], [-1.6, -0.4, 0.7], 38, 5.5, 0.42, 0.44, -0.02, 0.5, 0, 0.18, 0.1],
  [2.8, [-2.4, -3.7, 5.0], [-2.1, -0.35, 0.3], 36, 6.0, 0.28, 0.02, 0, 0, 0, 0.1, 0],
  [3.9, [-2.15, -3.4, 5.3], [-2.05, -0.35, 0.3], 36, 6.1, 0.22, 0, 0, 0, 0, 0.1, 0],
  [4.95, [-1.0, -5.3, 4.9], [-1.8, -0.1, 0.5], 36, 6.9, 0.3, 0, 0, 0, 0, 0.1, 0],
  [6.2, [-3.3, -4.7, 3.0], [-2.1, -0.15, 0.4], 36, 5.3, 0.42, 0, 0, 0, 0, 0.1, 0],
  [7.2, [-2.5, -4.6, 3.9], [-1.8, -0.1, 0.4], 36, 5.8, 0.36, 0, 0, 0, 0, 0.1, 0],
  [8.3, [1.3, -6.1, 3.5], [0.35, 0, 0.7], 38, 6.7, 0.35, 0, 0, 0, 0, 0.1, 0],
  [10.3, [0.34, -3.5, 11.2], [0.34, -0.06, 0], 31, 11.7, 0.1, 0.04, 0.04, 0.1, 0.06, 0.14, 0.26],
  [T.end, [0.3, -3.9, 13.5], [0.3, -0.06, 0], 31, 14, 0.03, 0.08, 0.1, 0.26, 0.12, 0.16, 0.4],
];
const TALL = [
  [0.0, [1.9, -2.6, 4.6], [-0.4, 0.5, 0.5], 50, 5.4, 0.45, 0, -0.33, 0, 0, 0.78, 0.1],
  [1.5, [1.2, -2.8, 5.6], [-0.2, 0.2, 0.4], 49, 6.2, 0.36, 0, -0.17, 0, 0, 0.5, 0.05],
  [2.8, [0.3, -2.3, 7.2], [0, -0.35, 0.3], 49, 7.4, 0.26, 0, 0, 0, 0, 0.14, 0],
  [3.9, [0.16, -2.3, 7.3], [0, -0.35, 0.3], 48, 7.4, 0.2, 0, 0, 0, 0, 0.1, 0],
  [4.95, [1.5, -6.3, 6.4], [0.1, -0.5, 0.5], 46, 8.4, 0.3, 0, 0, 0, 0, 0.1, 0],
  [6.2, [-1.7, -5.3, 4.8], [-0.1, -0.2, 0.4], 46, 6.8, 0.36, 0, 0, 0, 0, 0.1, 0],
  [7.2, [-1, -5.6, 5.4], [0, -0.4, 0.4], 46, 7.2, 0.32, 0, 0, 0, 0, 0.1, 0],
  [8.3, [1.2, -9.9, 5.8], [0.05, -2.7, 0.6], 48, 8.3, 0.28, 0, 0, 0, 0, 0.1, 0],
  [10.3, [0.24, -5.1, 12.2], [0.02, -2.5, 0], 42, 12.1, 0.08, 0, 0.05, 0, 0, 0.14, 0.18],
  [T.end, [0, -5.2, 12.8], [0, -2.6, 0], 42, 12.9, 0.03, 0, 0.12, 0, 0, 0.14, 0.3],
];
const flat = (k) => [...k[1], ...k[2], ...k.slice(3)];
function sample(keys, t) {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], h = b[0] - a[0], s = clamp((t - a[0]) / h), s2 = s * s, s3 = s2 * s, A = flat(a), B = flat(b);
  const slope = (j) => {
    if (j === 0 || j >= keys.length - 1) return A.map(() => 0);
    const p = keys[j - 1], q = keys[j + 1], P = flat(p), Q = flat(q);
    return P.map((x, m) => (Q[m] - x) / (q[0] - p[0]));
  };
  const m0 = slope(i), m1 = slope(i + 1);
  return A.map((x, m) => (2 * s3 - 3 * s2 + 1) * x + (s3 - 2 * s2 + s) * h * m0[m] + (3 * s2 - 2 * s3) * B[m] + (s3 - s2) * h * m1[m]);
}

/* ---------- print: the wording and typesetting, drawn once to textures ---------- */

const PAGE = { w: 4.2, h: 5.2 }, CARD = { w: 3.75, h: 2.5 };
const WIN = { x0: -1.6, x1: 1.6, y0: -0.44, y1: 0.6 };      // the window, in page coordinates
const SERIF = '400 100px CG', ITALIC = 'italic 400 100px CG', SANS = '400 100px DM';
let seed;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function sheet(w, h, k) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext('2d');
  g.setTransform(k, 0, 0, k, c.width / 2, c.height / 2);
  return [c, g];
}
function text(g, s, x, y, size, font, fill, track = 0, gain = 0) {
  g.save(); g.translate(x, -y); g.scale(size / 100, size / 100);
  g.font = font; g.letterSpacing = track + 'px'; g.fillStyle = g.strokeStyle = fill; g.fillText(s, 0, 0);
  if (gain) { g.lineWidth = gain; g.lineJoin = 'round'; g.strokeText(s, 0, 0); }
  g.restore();
}
// Page and card share this routine, so the impression lines up with the type it came from.
function request(g, fill, gain) {
  text(g, 'Can support check in with me?', -1.47, 0.19, 0.268, SERIF, fill, -2.2, gain);
  text(g, 'In-app messages, please.', -1.47, -0.21, 0.268, SERIF, fill, -2.2, gain);
}
// Set matter with no words in it: word-length rules.
function rules(g, x, y, w, n, fill, last) {
  g.fillStyle = fill;
  for (let i = 0; i < n; i++) {
    const end = x + w * (i === n - 1 ? last : 0.93 + rnd() * 0.07);
    for (let c = x; c < end - 0.06;) { const l = Math.min(end - c, 0.09 + rnd() * 0.3); g.fillRect(c, i * 0.15 - y - 0.045, l, 0.017); c += l + 0.032; }
  }
}
function fibre(g, w, h, a, dark, light) {
  for (let i = 0; i < 4200; i++) {
    const x = (rnd() - 0.5) * w, y = (rnd() - 0.5) * h, d = rnd() * 6.3, l = 0.02 + rnd() * 0.09;
    g.strokeStyle = rnd() > 0.5 ? dark : light; g.globalAlpha = a * rnd(); g.lineWidth = 0.003 + rnd() * 0.005;
    g.beginPath(); g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(d) * l, y + Math.sin(d) * l, x + Math.cos(d + 0.7) * l * 1.8, y + Math.sin(d + 0.7) * l * 1.8); g.stroke();
  }
  g.globalAlpha = 1;
}
function matter(g, kind, ink, quiet, rust) {
  const L = -1.47, W = 2.94;
  if (kind === 'request') {
    text(g, 'A fictional conversation', L, 2.14, 0.098, SANS, quiet);
    rules(g, L + 0.5, 1.78, W - 0.5, 2, quiet, 0.55);
    rules(g, L, 1.32, W, 4, quiet, 0.42);
    request(g, rust, 0.6);
    text(g, 'Shall I pass on only that?', L + 0.5, -0.98, 0.235, ITALIC, ink, -1);
    text(g, 'Yes, only that.', L, -1.4, 0.235, SERIF, ink, -1);
    rules(g, L + 0.5, -1.78, W - 0.5, 2, quiet, 0.7);
    return;
  }
  for (let y = 2.05, side = kind === 'a' ? 0 : 0.5; y > -2; side = 0.5 - side) {
    const n = 2 + Math.floor(rnd() * 4);
    rules(g, L + side, y, W - 0.5, Math.min(n, Math.floor((y + 2.2) / 0.15) + 1), quiet, 0.3 + rnd() * 0.6);
    y -= n * 0.15 + 0.24;
  }
}
function drawPage(kind, k, start) {
  const { w, h } = PAGE;
  return [['#22314f', 0.2, '#17233c', '#3a4a6c', '#e4e6ec', '#93a0bf', '#f09a70'], ['#808080', 0.22, '#606060', '#a8a8a8', '#3a3a3a', '#4a4a4a', '#f4f4f4']].map(([ground, a, dark, light, ink, quiet, rust]) => {
    const [c, g] = sheet(w, h, k);
    seed = start; g.fillStyle = ground; g.fillRect(-w / 2, -h / 2, w, h); fibre(g, w, h, a, dark, light);
    matter(g, kind, ink, quiet, rust);
    return c;
  });
}
function drawCard(k) {
  const { w, h } = CARD, [c, g] = sheet(w, h, k), [i, q] = sheet(w, h, k), fade = g.createRadialGradient(0, 0, 0.6, 0, 0, 2.4);
  g.fillStyle = '#ecdfc6'; g.fillRect(-w / 2, -h / 2, w, h);
  fade.addColorStop(0, 'rgba(255,250,240,.35)'); fade.addColorStop(1, 'rgba(196,164,122,.22)'); g.fillStyle = fade; g.fillRect(-w / 2, -h / 2, w, h);
  seed = 11; fibre(g, w, h, 0.13, '#b3946a', '#fff6e4');
  text(g, 'For the human reviewer', -1.47, 0.83, 0.118, SANS, '#141d36', 0.6);
  text(g, 'Shared as requested', -1.47, -0.93, 0.118, SANS, '#141d36', 0.6);
  // Impression map. Red is ink, green is the edge the window presses into the sheet.
  q.fillStyle = '#000'; q.fillRect(-w / 2, -h / 2, w, h);
  for (let n = 0; n < 8; n++) { const e = 0.012 * (n / 7) + 0.014; q.fillStyle = `rgb(0,${Math.round(255 * (n + 1) / 8)},0)`; q.fillRect(WIN.x0 + e, -WIN.y1 + e, WIN.x1 - WIN.x0 - 2 * e, WIN.y1 - WIN.y0 - 2 * e); }
  q.globalCompositeOperation = 'lighter'; request(q, '#f00', 2.1);
  return [c, i];
}

/* ---------- the set ---------- */

const RIGHT = 14, TURN = 8, GAP = 0.022, TOP = 0.03 + GAP * RIGHT, THICK = 0.05, SEG = 44;
const breath = () => new Promise((r) => setTimeout(r));        // hand the main thread back between heavy steps

async function build(renderer, tall, small) {
  const scene = new THREE.Scene(), trash = [], keep = (x) => (trash.push(x), x);
  const page = new THREE.Vector3(tall ? 0 : -2.2, 0, 0), hinge = tall ? -2.78 : 0;     // wide crosses to the right, tall crosses down
  const far = tall ? new THREE.Vector3(0, hinge - 0.42 - CARD.h / 2, 0) : new THREE.Vector3(0.5 + CARD.w / 2, 0, 0);
  const aniso = Math.min(small ? 6 : 12, renderer.capabilities.getMaxAnisotropy());
  const tex = (c, colour) => { const t = keep(new THREE.CanvasTexture(c)); t.anisotropy = aniso; if (colour) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const standard = (o) => keep(new THREE.MeshStandardMaterial(o));
  const add = (geo, mat, parent = scene) => { const m = new THREE.Mesh(keep(geo), mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };

  // a quiet room, seen only as a sheen on the porcelain
  const room = new THREE.Scene(); room.background = new THREE.Color(0x05070d);
  for (const [w, h, x, y, z, hex, k] of [[9, 9, tall ? 2 : 11, tall ? -11 : 1, 9, 0xffdfba, 2.6], [12, 5, -10, 5, 7, 0x8fa8dc, 1.5], [7, 7, 0, 3, 14, 0xe9ecf6, 0.8]]) {
    const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)), keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide })));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
  }
  const pmrem = new THREE.PMREMGenerator(renderer), env = keep(pmrem.fromScene(room, 0.035, 0.1, 60)); pmrem.dispose(); scene.environment = env.texture;

  // One low sun at forty-five degrees: through the standing window it lands exactly on the request.
  const sun = new THREE.DirectionalLight(0xffecd4, 3), aim = new THREE.Vector3(tall ? 0 : -0.6, tall ? -2 : 0, 0), lens = sun.shadow.camera;
  const toSun = new THREE.Vector3(tall ? 0 : 12, tall ? -12 : 0, 12);
  sun.position.copy(aim).add(toSun); sun.target.position.copy(aim); sun.castShadow = true; keep(sun);
  Object.assign(lens, { left: -7, right: 7, top: 7, bottom: -7, near: 3, far: 32 });
  sun.shadow.mapSize.setScalar(small ? 2048 : 4096); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.012; sun.shadow.radius = 3.2;
  const sky = new THREE.DirectionalLight(0xb4c4e6, 1.15); sky.position.set(-6, 7, 9);
  scene.add(sun, sun.target, sky, new THREE.HemisphereLight(0xb9c6e2, 0x3a3f4e, 1.15));

  const table = add(new THREE.PlaneGeometry(60, 60), keep(new THREE.MeshPhysicalMaterial({ color: 0x061738, roughness: 1, envMapIntensity: 0.35 }))); table.castShadow = false;
  scene.background = new THREE.Color(0x0a101e); scene.fog = new THREE.Fog(0x0a101e, 9, 24);
  const dusk = [table.material.color.clone(), new THREE.Color(0x061017)];             // the table darkens to the page colour as the scene settles
  await breath();

  /* leaves */
  const k = small ? 300 : 430, print = {};
  for (const [kind, size, start] of [['request', k, 11], ['a', k / 1.6, 977], ['b', k / 1.6, 4211]]) {
    const [map, bump] = drawPage(kind, size, start);
    print[kind] = standard({ map: tex(map, true), bumpMap: tex(bump), bumpScale: 2.2, roughness: 0.86, envMapIntensity: 0.4 });
    await breath();
  }
  const { a: pa, b: pb } = print, rim = standard({ color: 0x4c5b86, roughness: 0.9, envMapIntensity: 0.5 });
  function leaf(front, back, w, dy) {
    const m = add(new THREE.BoxGeometry(w, PAGE.h, 0.011, SEG, 1, 1), [rim, rim, rim, rim, front, back]), p = m.geometry.attributes.position, n = m.geometry.attributes.normal;
    const src = Array.from({ length: p.count }, (_, i) => [Math.round((p.getX(i) / w + 0.5) * SEG), p.getY(i) + dy, p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)]);
    m.frustumCulled = false; m.position.set(page.x - PAGE.w / 2, page.y, 0);
    const cx = new Float32Array(SEG + 1), cz = new Float32Array(SEG + 1), an = new Float32Array(SEG + 1), d = w / SEG;
    // phi(s) is the angle of the paper at distance s from the spine. Integrating it keeps the paper from stretching.
    return (phi, z0) => {
      cx[0] = 0; cz[0] = z0; an[0] = phi(0);
      for (let i = 1; i <= SEG; i++) { an[i] = phi(i * d); const mid = (an[i] + an[i - 1]) / 2; cx[i] = cx[i - 1] + Math.cos(mid) * d; cz[i] = cz[i - 1] + Math.sin(mid) * d; }
      for (let i = 0; i < src.length; i++) {
        const [col, y, off, nx, ny, nz] = src[i], co = Math.cos(an[col]), si = Math.sin(an[col]);
        p.setXYZ(i, cx[col] - si * off, y, cz[col] + co * off); n.setXYZ(i, nx * co - nz * si, ny, nx * si + nz * co);
      }
      p.needsUpdate = n.needsUpdate = true;
    };
  }
  const arch = 0.34, rise = (h) => (s) => Math.asin(Math.min(0.95, h / arch)) * Math.exp(-s / arch);
  seed = 3; const jit = () => rnd() - 0.5;
  for (let i = 0; i < RIGHT; i++) {
    const top = i === RIGHT - 1;
    leaf(top ? print.request : i % 2 ? pa : pb, i % 2 ? pb : pa, PAGE.w - (top ? 0 : 0.02 + 0.05 * (jit() + 0.5)), top ? 0 : jit() * 0.05)(rise(GAP * i), 0.03);
  }
  for (let i = 0; i < 5; i++) { const f = rise(GAP * i); leaf(pa, pb, PAGE.w - 0.05 * (jit() + 0.5), jit() * 0.06)((s) => Math.PI - f(s), 0.02); }
  const turning = Array.from({ length: TURN }, (_, i) => ({ bend: leaf(i % 2 ? pa : pb, i % 2 ? pb : pa, PAGE.w - 0.05 * (jit() + 0.5), jit() * 0.05), t0: T.fan + 0.36 * i, d: 1.35 + 0.12 * jit(), from: rise(GAP * (RIGHT + TURN - 1 - i) + 0.03), to: rise(GAP * (5 + i)), fan: 0.0112 * i * i + 0.02 }));
  await breath();

  /* the boundary: one porcelain plate with one window, on a low sill */
  const china = keep(new THREE.MeshPhysicalMaterial({ color: 0xd3d8dc, roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.3, envMapIntensity: 0.5, emissive: 0x1c1a1c, emissiveIntensity: 0.2 })), bone = keep(china.clone());
  const lip = 0.05, reach = tall ? 4.3 : 4, half = 2.86, hx = tall ? 0 : hinge, hy = tall ? hinge : 0;
  bone.onBeforeCompile = (s) => {                                // thin enough to glow with the sun behind it
    s.uniforms.glowAt = { value: new THREE.Vector3(tall ? 0 : -(reach + 0.4) / 2, tall ? reach / 2 : 0.1, 0) };
    s.uniforms.sunDir = { value: toSun.clone().normalize() };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPos=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 sunDir,glowAt; varying vec3 vPos;')
      .replace('#include <map_fragment>', 'float back=smoothstep(.05,.75,-dot(normalize(vNormal),normalize((viewMatrix*vec4(sunDir,0.)).xyz))); diffuseColor.rgb*=1.-.6*back;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vec3(.66,.36,.13)*back*(.16+.5*smoothstep(4.2,.2,distance(vPos,glowAt)));');
  };
  const round = (Kind, x0, y0, x1, y1, r) => {
    const s = new Kind(); s.moveTo(x0 + r, y0); s.lineTo(x1 - r, y0); s.quadraticCurveTo(x1, y0, x1, y0 + r); s.lineTo(x1, y1 - r); s.quadraticCurveTo(x1, y1, x1 - r, y1);
    s.lineTo(x0 + r, y1); s.quadraticCurveTo(x0, y1, x0, y1 - r); s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0); return s;
  };
  const outline = tall ? round(THREE.Shape, -2.3, lip, 2.3, reach, 0.09) : round(THREE.Shape, -reach, -half, -lip, half, 0.09);
  outline.holes.push(round(THREE.Path, page.x + WIN.x0 - hx, page.y + WIN.y0 - hy, page.x + WIN.x1 - hx, page.y + WIN.y1 - hy, 0.06));
  const pivot = new THREE.Group(), slab = new THREE.ExtrudeGeometry(outline, { depth: THICK - 0.028, bevelThickness: 0.014, bevelSize: 0.014, bevelOffset: -0.014, bevelSegments: 3, curveSegments: 10 });
  slab.translate(0, 0, 0.014); pivot.position.set(hx, hy, TOP); add(slab, bone, pivot); scene.add(pivot);
  const sill = add(new THREE.ExtrudeGeometry(round(THREE.Shape, -0.045, 0, 0.045, TOP + 0.03, 0.03), { depth: tall ? 4.6 : 2 * half, bevelEnabled: false, curveSegments: 8 }), china);
  sill.rotation.set(Math.PI / 2, tall ? Math.PI / 2 : 0, 0); sill.position.set(tall ? -2.3 : hx, tall ? hy : half, 0);

  /* the card */
  const [face, impression] = drawCard(small ? 400 : 560), inkMap = tex(impression);
  const U = { ink: { value: inkMap }, roll: { value: 2 }, wet: { value: 1 }, texel: { value: new THREE.Vector2(1 / impression.width, 1 / impression.height) } };
  const vellum = standard({ map: tex(face, true), roughness: 0.82, envMapIntensity: 0.5 });
  vellum.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D ink; uniform float roll,wet; uniform vec2 texel;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float done=smoothstep(roll-.01,roll+.02,vMapUv.y); vec3 im=texture2D(ink,vMapUv).rgb; float a=im.r*done*.97;
        diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.045*im.g*done),mix(vec3(.185,.026,.006),vec3(.3,.048,.013),wet*.4),a);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 e=texel*2.; float gx=texture2D(ink,vMapUv+vec2(e.x,0.)).g-texture2D(ink,vMapUv-vec2(e.x,0.)).g, gy=texture2D(ink,vMapUv+vec2(0.,e.y)).g-texture2D(ink,vMapUv-vec2(0.,e.y)).g;
          normal=normalize(normal+(viewMatrix*vec4(gx,gy,0.,0.)).xyz*done*.55); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.38,a*wet);');
  };
  const rag = standard({ color: 0xe9dcc4, roughness: 0.9, envMapIntensity: 0.5 }), card = add(new THREE.BoxGeometry(CARD.w, CARD.h, 0.014, 48, 32, 1), [rag, rag, rag, rag, vellum, rag]);
  const cp = card.geometry.attributes.position, base = cp.array.slice(); card.frustumCulled = false;

  /* the roller */
  const R = 0.25, roller = new THREE.Group(), copper = standard({ color: 0x9c4527, roughness: 0.55, metalness: 0.1, envMapIntensity: 0.7 });
  const drum = (r0, r1, l, x, mat, turn = Math.PI / 2) => { const m = add(new THREE.CylinderGeometry(r0, r1, l, 72), mat, roller); m.rotation.z = turn; m.position.x = x; };
  drum(R, R, 3.86, 0, china);
  for (const s of [-1, 1]) { drum(R * 0.93, R * 0.99, 0.05, s * 1.955, copper, -s * Math.PI / 2); drum(0.06, 0.06, 0.26, s * 2.09, china); }
  scene.add(roller);
  await breath();

  /* one function of time for everything that moves */
  const bed = TOP + THICK + 0.012, rest = 0.055, travel = (t) => ease(t, T.peel + 0.18, T.across), landed = T.across + 0.22;
  const fall = (t) => 5.4 * (1 - clamp((t - T.drop) / (T.laid - T.drop))) ** 2.4;
  const hop = (t) => 1.12 * Math.sin(Math.PI * clamp((t - T.peel) / (landed - T.peel)) ** 0.86) ** 1.5;
  let fanned = -1;
  function pose(t) {
    const f = Math.min(t, 4.6);
    if (f !== fanned) {
      fanned = f;
      for (const { bend, t0, d, from, to, fan } of turning) {
        const after = f - t0 - d;
        bend((s) => {
          const u = s / PAGE.w, flutter = after > 0 ? 0.05 * u * Math.sin(after * 11 - u * 3) * Math.exp(-after * 4) : 0;
          return mix(from(s), Math.PI - to(s) - fan * (1 - 0.7 * u) - flutter, ease(f - 0.3 * u * u, t0, t0 + d));
        }, 0.03);
      }
    }
    const settle = ease(t, 8.6, 10.9); table.material.color.lerpColors(dusk[0], dusk[1], settle); table.material.specularIntensity = 1 - 0.75 * settle;
    // the plate falls under its own weight, taps once, and later is lifted with care
    const u = t - T.landed, tap = u > 0 && u < 0.26 ? 0.022 * Math.sin((u / 0.26) * Math.PI) : 0;
    const angle = (Math.PI / 2) * (1 - clamp((t - T.fold) / (T.landed - T.fold)) ** 2.7 * (1 - ease(t, T.raise, T.raised))) + tap;
    pivot.rotation.set(tall ? angle : 0, tall ? 0 : angle, 0);

    // the card is laid, pressed, lifted, carried over the sill and set down
    const go = travel(t), w = t - landed, air = t < T.laid ? 1 - ease(t, T.laid - 0.5, T.laid) : 0;
    const rollY = mix(CARD.h / 2 + 0.05, -CARD.h / 2 + 0.12, ease(t, T.roll, T.rolled) * 0.35 + 0.65 * clamp((t - T.roll - 0.08) / (T.rolled - T.roll - 0.16)));
    U.roll.value = t < T.roll ? 2 : t > T.rolled ? -1 : rollY / CARD.h + 0.5; U.wet.value = 1 - ease(t, T.rolled, T.rolled + 3.4);
    card.visible = t > T.drop;
    if (card.visible) {
      card.position.set(mix(page.x, far.x, go) + air * (tall ? 0.2 : 0.5), mix(page.y, far.y, go) + air * 0.55, 0); card.rotation.z = 0.16 * air;
      for (let i = 0; i < cp.count; i++) {
        const X = base[i * 3], Y = base[i * 3 + 1], ux = X / CARD.w + 0.5, uy = Y / CARD.h + 0.5, lead = tall ? 1 - uy : ux, side = tall ? ux : uy;
        let z = bed;
        if (t < T.laid + 0.4) z += fall(t - 0.2 * Math.sqrt((uy - 0.15) ** 2 + 0.03) - 0.12 * ux) + 0.16 * Math.sin(ux * 5 + t * 3) * air * (0.4 + uy);
        else if (t >= T.peel) {
          const late = t - 0.24 * (1 - lead) + 0.05 * Math.sin(side * 3.1), curl = clamp((lead + side - 1.36) / 0.64);
          z = mix(bed, rest, ease(travel(late), 0.62, 0.98)) + hop(late) + 0.05 * Math.sin(lead * 5.5 - t * 7.5) * Math.sin(Math.PI * go) + 0.2 * curl * curl * go;
          if (w > -0.1) z += 0.07 * Math.exp(-Math.max(0, w) * 3.6) * Math.abs(Math.sin(w * 6.5 + 0.3)) * (1 - lead) ** 2 * clamp((w + 0.1) * 8);
        }
        cp.setXYZ(i, X, Y, z + base[i * 3 + 2]);
      }
      cp.needsUpdate = true; card.geometry.computeVertexNormals();
    }
    const inn = ease(t, T.roll - 0.75, T.roll), out = ease(t, T.rolled - 0.04, T.rolled + 0.62);
    roller.visible = t > T.roll - 0.75 && t < T.rolled + 0.62;
    roller.position.set(page.x, page.y + rollY + (1 - inn) * 4.2 - out * 1.2, bed + R + 0.01 + (1 - inn) ** 1.6 * 2.6 + out * out * 6.2);
    roller.rotation.x = -(rollY + 2 * (1 - inn)) / R;
  }
  return { scene, pose, dispose: () => trash.forEach((x) => x.dispose()) };
}

/* ---------- finish: depth of field, tone, and a dissolve into the page colour at the edges ---------- */

const finish = () => new THREE.ShaderMaterial({
  uniforms: { tC: { value: null }, tD: { value: null }, px: { value: new THREE.Vector2() }, near: { value: 0.1 }, far: { value: 80 }, focus: { value: 5 }, ap: { value: 1 }, maxR: { value: 16 }, seed: { value: 0 }, edge: { value: [0, 0, 0, 0] } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `
  varying vec2 vUv; uniform sampler2D tC,tD; uniform vec2 px; uniform float near,far,focus,ap,maxR,seed; uniform float edge[4];
  float dist(vec2 p){ float z=texture2D(tD,p).x*2.-1.; return 2.*near*far/(far+near-z*(far-near)); }
  float coc(float d){ return clamp(abs(1./focus-1./d)*ap*2.6,0.,1.)*maxR; }
  float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  vec3 tone(vec3 c){ c*=.94; float p=max(c.r,max(c.g,c.b)), s=.62; if(p<s) return c; float d=1.-s, n=1.-d*d/(p+d-s); return mix(c*n/p,vec3(n),.35*(1.-1./(.4*(p-n)+1.))); }
  float rim(float solid,float e,float x){ return e<.004?1.:smoothstep(e*solid,e,x); }
  void main(){
    float cd=dist(vUv), cs=coc(cd); vec3 c=texture2D(tC,vUv).rgb; float tot=1., r=.9;
    if(ap>.02) for(int i=0;i<90;i++){
      if(r>=maxR) break;
      float a=float(i)*2.39996323; vec2 q=vUv+vec2(cos(a),sin(a))*px*r;
      vec3 s=min(texture2D(tC,q).rgb,vec3(9.)); float d=dist(q), k=coc(d);
      if(d>cd) k=clamp(k,0.,cs*2.);
      c+=mix(c/tot,s,smoothstep(r-.6,r+.6,k)); tot+=1.; r+=maxR/90.*.5*maxR/r;
    }
    c/=tot; vec2 v=vUv-.5; c*=1.-dot(v,v)*.75; c*=1.+(h(vUv*917.+seed)-.5)*.055; c=tone(c);
    c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));
    float show=rim(0.,edge[0],vUv.x)*rim(0.,edge[1],1.-vUv.x)*rim(.15,edge[2],1.-vUv.y)*rim(.6,edge[3],vUv.y);
    gl_FragColor=vec4(mix(vec3(13.,19.,25.)/255.,c,show),1.);
  }`, depthTest: false, depthWrite: false,
});

/* ---------- mount ---------- */

// journey: the element whose height is the scroll distance. fail: called once if drawing becomes impossible.
export async function mount(journey, fail) {
  const stage = journey.querySelector('.relayStage'), canvas = stage.querySelector('canvas');
  await Promise.all([SERIF, ITALIC, SANS].map((f) => document.fonts.load(f, 'Aa')));
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  let W = stage.clientWidth, H = stage.clientHeight, tall = W < H, set, dead = false;
  const small = Math.min(W, H) < 500;
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); target.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const pass = finish(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), pass), flatScene = new THREE.Scene().add(quad), flatCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 80); cam.up.set(0, 0, 1); quad.frustumCulled = false;
  let ratio = Math.min(devicePixelRatio || 1, 1.75);

  function size() {
    W = stage.clientWidth; H = stage.clientHeight;
    renderer.setPixelRatio(ratio); renderer.setSize(W, H, false);
    const w = canvas.width, h = canvas.height;
    target.setSize(w, h); pass.uniforms.px.value.set(1 / w, 1 / h); pass.uniforms.maxR.value = Math.min(w, h) / 46;
  }
  function draw(p) {
    const t = timeAt(p), v = sample(tall ? TALL : WIDE, t), aspect = W / H, fit = Math.max(1, (tall ? 0.5625 : 1.6) / aspect), u = pass.uniforms, late = t - T.landed;
    cam.fov = v[6]; cam.aspect = aspect;
    cam.position.set(...[0, 1, 2].map((i) => v[i + 3] + (v[i] - v[i + 3]) * fit));
    if (late > 0) cam.position.z += 0.014 * Math.exp(-late * 11) * Math.sin(late * 70);      // the porcelain landing, felt more than seen
    cam.lookAt(v[3], v[4], v[5]); cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[8] -= 2 * v[9] / aspect; cam.projectionMatrix.elements[9] -= 2 * v[10];
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    set.pose(t);
    renderer.setRenderTarget(target); renderer.render(set.scene, cam);
    u.tC.value = target.texture; u.tD.value = target.depthTexture; u.focus.value = v[7] * fit; u.ap.value = Math.max(0, v[8]); u.seed.value = Math.floor(p * 97);
    u.edge.value = v.slice(11).map((x) => Math.max(0, x));
    renderer.setRenderTarget(null); renderer.render(flatScene, flatCam);
  }

  let raf = 0, shown = -1, last = 0, slow = 0;
  function frame(now) {
    raf = 0;
    if (dead || !set) return;
    const box = journey.getBoundingClientRect();
    if (box.bottom <= 0 || box.top >= innerHeight) return;                             // off screen: no work
    const p = clamp(-box.top / Math.max(1, box.height - H));
    if (p === shown) return;
    const gap = now - last; last = now;
    if (gap < 120) slow = gap > 28 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 11 && ratio > 1) { ratio = 1; size(); }      // one step down on a machine that cannot keep up
    try { draw(p); shown = p; } catch (e) { stop(); fail(e); }
  }
  const ask = () => { if (!raf) raf = requestAnimationFrame(frame); };
  async function rebuild() {
    const next = await build(renderer, tall, small);
    if (dead) return next.dispose();
    if (set) set.dispose();
    set = next; shown = -1;
    await renderer.compileAsync(set.scene, cam);
  }
  const watch = new ResizeObserver(async () => {
    if (dead || !stage.clientWidth || stage.clientWidth === W && stage.clientHeight === H) return;
    size(); shown = -1;
    if (tall !== W < H) { tall = W < H; try { await rebuild(); } catch (e) { stop(); fail(e); } }
    ask();
  });
  const lost = (e) => { e.preventDefault(); if (!dead) { stop(); fail(e); } };
  function stop() {
    if (dead) return;
    dead = true; cancelAnimationFrame(raf); watch.disconnect(); removeEventListener('scroll', ask); canvas.removeEventListener('webglcontextlost', lost);
    if (set) set.dispose();
    target.dispose(); pass.dispose(); quad.geometry.dispose(); renderer.dispose(); if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
  }
  canvas.addEventListener('webglcontextlost', lost);
  try {
    size(); await rebuild();
    if (!dead) { watch.observe(stage); addEventListener('scroll', ask, { passive: true }); draw(clamp(-journey.getBoundingClientRect().top / Math.max(1, journey.offsetHeight - H))); ask(); journey.classList.add('ready'); }
  } catch (e) { stop(); throw e; }
  return stop;
}
