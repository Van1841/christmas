import { PROPS, propInfo, loadProps } from './props.js';
import { FILTERS, applyFilter } from './filters.js';
import { buildStrip } from './strip.js';
import { sfx, audio, startMusic, toggleMusic, mic, attachMic, updateMic } from './sound.js';
import { FilesetResolver, FaceLandmarker, HandLandmarker } from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';

const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const FACE_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const HAND_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const $ = id => document.getElementById(id);
const cv = $('c'), ctx = cv.getContext('2d');
const vid = document.createElement('video'); vid.playsInline = true; vid.muted = true; vid.autoplay = true;
vid.setAttribute('playsinline', ''); vid.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none;z-index:-1'; document.body.appendChild(vid);
const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
const wait = ms => new Promise(r => setTimeout(r, ms));

let W = 0, H = 0, DPR = 1, V = { sc: 0, ox: 0, oy: 0, dw: 1, dh: 1 };
const S = {
  stage: 'intro', camOK: false, fakeCam: false, faceLm: null, handLm: null, modelsState: 'loading', stream: null,
  face: null, lastFace: null, faceSeen: 0, faceAlpha: 0, hands: [], tick: 0,
  layers: [], particles: [], pointers: [], prev: {}, touch: { down: false, x: 0, y: 0, fresh: false },
  props: [], sel: null, frames: [], poses: [], visit: null, style: null, panelOpen: false, filter: 'booth', mode: 'solo',
  ribbons: null, autoBow: false, stripId: null, busy: false, wind: 0, pinch: [], pucker: 0, sid: null,
};
// blowing = a loud breath into the mic OR a pouty face (mouthPucker blendshape)
const blowLevel = () => Math.max(mic.blow, clamp((S.pucker - .3) / .3, 0, 1));
const POUT = ' or <em>pout &amp; blow</em> \ud83d\ude17';
const uid = () => crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });

/* ───────────────────────── layout ───────────────────────── */
function resize() {
  W = innerWidth; H = innerHeight; DPR = Math.min(devicePixelRatio || 1, 2);
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  layoutVideo();
  S.layers.forEach(L => { if (L.canvas) rescale(L); });
}
function layoutVideo() {
  const vw = vid.videoWidth || 16, vh = vid.videoHeight || 9, sc = Math.max(W / vw, H / vh);
  V = { sc, dw: vw * sc, dh: vh * sc, ox: (W - vw * sc) / 2, oy: (H - vh * sc) / 2 };
}
const toScr = (nx, ny) => ({ x: V.ox + (1 - nx) * V.dw, y: V.oy + ny * V.dh });
function mkCanvas() {
  const c = document.createElement('canvas'); c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
  const g = c.getContext('2d'); g.setTransform(DPR, 0, 0, DPR, 0, 0); return { c, g };
}
function rescale(L) { const n = mkCanvas(); n.g.drawImage(L.canvas, 0, 0, W, H); L.canvas = n.c; L.g = n.g; }
addEventListener('resize', resize);

/* ───────────────────────── drawing helpers ───────────────────────── */
function heart(g, x, y, s) { g.beginPath(); g.moveTo(x, y + s * .9); g.bezierCurveTo(x - s * 1.4, y - s * .1, x - s * .6, y - s * 1.1, x, y - s * .35); g.bezierCurveTo(x + s * .6, y - s * 1.1, x + s * 1.4, y - s * .1, x, y + s * .9); g.fill(); }
function star(g, x, y, s, n = 5, inner = .5) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const r = i % 2 ? s * inner : s, a = i * Math.PI / n - Math.PI / 2; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.fill(); }
function flake(g, x, y, s) { g.lineWidth = Math.max(1.5, s * .13); g.lineCap = 'round'; for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; g.beginPath(); g.moveTo(x + Math.cos(a) * s, y + Math.sin(a) * s); g.lineTo(x - Math.cos(a) * s, y - Math.sin(a) * s); g.stroke(); } }
function scatter(g, gap, fn) {
  const cols = Math.ceil(W / gap) + 2, rows = Math.ceil(H / (gap * .86)) + 2; let k = 0;
  for (let j = -1; j < rows; j++) for (let i = -1; i < cols; i++) fn((i + (j % 2 ? .5 : 0)) * gap + rand(-gap * .1, gap * .1), j * gap * .86 + rand(-gap * .1, gap * .1), k++);
}
const ginCache = {};
function ginPat(color, size = 24, a = .55) {
  const key = color + size; if (ginCache[key]) return ginCache[key];
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  g.fillStyle = '#fff8f0'; g.fillRect(0, 0, size, size); g.fillStyle = color; g.globalAlpha = a; g.fillRect(0, 0, size / 2, size); g.fillRect(0, 0, size, size / 2);
  return ginCache[key] = ctx.createPattern(c, 'repeat');
}
// the same bow paths as the SVG props, for the big canvas bow
const BOW = {
  tail: new Path2D('M-4 8 C-18 50 -44 90 -70 126 L-38 116 L-24 144 C-8 98 6 58 14 18Z'),
  loop: new Path2D('M0 0 C-26 -84 -150 -84 -138 -8 C-132 52 -44 60 0 0Z'),
  hole: new Path2D('M-6 -4 C-34 -60 -108 -58 -106 -10 C-104 30 -40 34 -6 -4Z'),
  knot: new Path2D(), hi: new Path2D('M-16 -14 C-48 -50 -96 -42 -104 -18'),
};
BOW.knot.roundRect(-20, -28, 40, 52, 16);
function drawBow(g, cx, cy, size, rot, alpha, pz = {}) {
  const { loop = 1, droop = 0, tail = 1, spread = 0, knot = 1, wob = 0 } = pz;
  const rb = S.style.ribbon, k = size / 280;
  const paint = g.createLinearGradient(-140, -84, 100, 120);
  if (rb.type === 'satin') { paint.addColorStop(0, rb.c3); paint.addColorStop(.5, rb.c1); paint.addColorStop(1, rb.c2); }
  const fill = rb.type === 'gingham' ? ginPat(rb.c1, 24, .6) : paint;
  const shade = g.createLinearGradient(0, -84, 0, 130); shade.addColorStop(0, 'rgba(255,255,255,.5)'); shade.addColorStop(.5, 'rgba(255,255,255,0)'); shade.addColorStop(1, 'rgba(0,0,0,.32)');
  const fillP = pth => { g.shadowColor = 'rgba(60,20,30,.4)'; g.shadowBlur = 18; g.shadowOffsetY = 8; g.fillStyle = fill; g.fill(pth); g.shadowColor = 'transparent'; g.fillStyle = shade; g.fill(pth); g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2; g.stroke(pth); };
  g.save(); g.globalAlpha = alpha; g.translate(cx, cy); g.rotate(rot); g.scale(k, k);
  for (const m of [-1, 1]) {
    g.save(); g.scale(m, 1);
    g.save(); g.rotate(spread + wob * .25); g.scale(1, tail); fillP(BOW.tail); g.restore();           // tails slide out as it loosens
    g.save(); g.rotate(-droop + wob * .12); g.scale(loop, 1 - (1 - loop) * .35); fillP(BOW.loop);       // loops shrink and droop
    g.fillStyle = 'rgba(0,0,0,.15)'; g.fill(BOW.hole); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 5; g.lineCap = 'round'; g.stroke(BOW.hi); g.restore();
    g.restore();
  }
  g.save(); g.scale(knot, knot); g.rotate(wob * .1); fillP(BOW.knot);
  g.strokeStyle = 'rgba(0,0,0,.2)'; g.lineWidth = 3; g.beginPath(); g.moveTo(-10, -18); g.quadraticCurveTo(0, -8, 10, -18); g.moveTo(-10, 2); g.quadraticCurveTo(0, 12, 10, 2); g.stroke(); g.restore();
  g.restore();
}
function miniBow(g, x, y, s, color = '#c8283a', pat = true) {
  g.save(); g.translate(x, y); g.scale(s / 140, s / 140); g.fillStyle = pat ? ginPat(color, 24, .6) : color; g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 3;
  for (const m of [-1, 1]) { g.save(); g.scale(m, 1); g.fill(BOW.tail); g.fill(BOW.loop); g.stroke(BOW.loop); g.restore(); }
  g.fill(BOW.knot); g.stroke(BOW.knot); g.restore();
}
function ginger(g, x, y, s) {
  g.save(); g.translate(x, y); g.fillStyle = '#c98a55'; g.strokeStyle = '#8a4f22'; g.lineWidth = s * .08; g.lineCap = 'round';
  g.beginPath(); g.arc(0, -s * 1.1, s * .55, 0, TAU); g.fill(); g.stroke();
  g.beginPath(); g.roundRect(-s * .55, -s * .6, s * 1.1, s * 1.4, s * .4); g.fill(); g.stroke();
  g.lineWidth = s * .46; g.strokeStyle = '#c98a55'; for (const [x1, y1, x2, y2] of [[-.4, -.35, -1.1, -.7], [.4, -.35, 1.1, -.7], [-.25, .6, -.55, 1.3], [.25, .6, .55, 1.3]]) { g.beginPath(); g.moveTo(x1 * s, y1 * s); g.lineTo(x2 * s, y2 * s); g.stroke(); }
  g.fillStyle = '#fff'; g.beginPath(); g.arc(0, -s * .1, s * .1, 0, TAU); g.arc(0, s * .25, s * .1, 0, TAU); g.fill();
  g.fillStyle = '#3b2418'; g.beginPath(); g.arc(-s * .2, -s * 1.2, s * .07, 0, TAU); g.arc(s * .2, -s * 1.2, s * .07, 0, TAU); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = s * .08; g.beginPath(); g.arc(0, -s * 1.05, s * .2, .2, Math.PI - .2); g.stroke(); g.restore();
}
function holly(g, x, y, s, rot) {
  g.save(); g.translate(x, y); g.rotate(rot);
  g.fillStyle = '#2f7a4d'; g.strokeStyle = '#1d5a3a'; g.lineWidth = s * .06;
  for (const a of [-.7, .7]) { g.save(); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s * .5, -s * .4, s, 0); g.quadraticCurveTo(s * .5, s * .4, 0, 0); g.fill(); g.stroke(); g.restore(); }
  g.fillStyle = '#c8283a'; for (const [bx, by] of [[-.12, .02], [.14, -.1], [.1, .16]]) { g.beginPath(); g.arc(bx * s, by * s, s * .16, 0, TAU); g.fill(); }
  g.fillStyle = 'rgba(255,255,255,.7)'; for (const [bx, by] of [[-.17, -.03], [.09, -.15], [.05, .11]]) { g.beginPath(); g.arc(bx * s, by * s, s * .05, 0, TAU); g.fill(); } g.restore();
}
function bauble(g, x, y, s, col = '#c8283a') {
  g.save(); g.translate(x, y); g.fillStyle = '#e6b94f'; g.fillRect(-s * .18, -s * 1.15, s * .36, s * .3); g.fillStyle = col; g.beginPath(); g.arc(0, 0, s, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = s * .16; g.beginPath(); g.arc(0, 0, s * .8, .5, Math.PI - .5); g.stroke(); g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.ellipse(-s * .4, -s * .4, s * .24, s * .13, -.7, 0, TAU); g.fill(); g.restore();
}

/* ───────────────────────── paper styles ───────────────────────── */
const STYLES = [
  { name: 'gingham christmas', base: '#fbf4ea', base2: '#f3e7d6', pal: ['#c8283a', '#fffaf0', '#2f7a4d'], ribbon: { type: 'gingham', c1: '#c8283a' },
    draw(g) { const u = Math.min(W, H) * .045; scatter(g, Math.min(W, H) * .2, (x, y, k) => { g.save(); const r = rand(-.35, .35); if (k % 4 === 0) miniBow(g, x, y, u * 2.3, '#c8283a'); else if (k % 4 === 1) { g.translate(x, y); g.rotate(r); ginger(g, 0, 0, u); } else if (k % 4 === 2) holly(g, x, y, u * 1.6, r); else bauble(g, x, y, u * .8, k % 8 === 3 ? '#c8283a' : '#fffaf0'); g.restore(); });
      g.fillStyle = '#e0a63a'; scatter(g, Math.min(W, H) * .2, (x, y) => star(g, x + u * 2.4, y + u * 1.9, u * .4, 4, .3)); g.fillStyle = '#c8283a'; scatter(g, Math.min(W, H) * .2, (x, y) => { g.beginPath(); g.arc(x - u * 2, y + u * 2.2, u * .14, 0, TAU); g.fill(); }); } },
  { name: 'cranberry', base: '#b3202f', base2: '#8f1424', pal: ['#ffffff', '#e0a63a', '#f4c9ce'], ribbon: { type: 'satin', c1: '#f4ead8', c2: '#cdb894', c3: '#fffaf0' },
    draw(g) { const u = Math.min(W, H) * .02; g.strokeStyle = 'rgba(255,255,255,.85)'; scatter(g, Math.min(W, H) * .12, (x, y, k) => { g.globalAlpha = .9; flake(g, x, y, u * (k % 3 ? 1 : 1.5)); }); g.globalAlpha = 1; g.fillStyle = '#e0a63a'; scatter(g, Math.min(W, H) * .12, (x, y) => { g.beginPath(); g.arc(x + u * 3, y + u * 2.5, u * .3, 0, TAU); g.fill(); }); g.fillStyle = 'rgba(255,255,255,.9)'; scatter(g, Math.min(W, H) * .24, (x, y) => star(g, x + u * 2, y + u * 5, u * .9, 4, .28)); } },
  { name: 'pink satin', base: '#fff1ef', base2: '#fbdede', pal: ['#f4a6bd', '#ffffff', '#e0658f'], ribbon: { type: 'satin', c1: '#f48fb1', c2: '#d4608c', c3: '#ffd1de' },
    draw(g) { const u = Math.min(W, H) * .04; scatter(g, Math.min(W, H) * .17, (x, y) => { g.save(); g.globalAlpha = .9; miniBow(g, x, y, u * 1.5, '#f4a6bd', false); g.restore(); }); g.fillStyle = '#fff'; scatter(g, Math.min(W, H) * .085, (x, y) => { g.beginPath(); g.arc(x, y, 2.5, 0, TAU); g.fill(); }); g.fillStyle = '#f4a6bd'; scatter(g, Math.min(W, H) * .17, (x, y) => heart(g, x + u * 2, y + u * 1.6, u * .3)); } },
  { name: 'candy cane', base: '#fbf1ec', base2: '#f3dfd8', pal: ['#d62839', '#ffffff', '#2f7a4d'], ribbon: { type: 'satin', c1: '#1f6b46', c2: '#134a2f', c3: '#4fae7d' },
    draw(g) { g.save(); g.rotate(-.5); const w = Math.min(W, H) * .075, L = Math.max(W, H) * 2; g.fillStyle = 'rgba(214,40,57,.9)'; for (let x = -L; x < L; x += w * 2) g.fillRect(x, -L, w, L * 2); g.restore();
      const u = Math.min(W, H) * .04; scatter(g, Math.min(W, H) * .24, (x, y, k) => { g.save(); g.fillStyle = '#fffaf0'; g.shadowColor = 'rgba(0,0,0,.18)'; g.shadowBlur = 6; g.beginPath(); g.arc(x, y, u * 1.5, 0, TAU); g.fill(); g.shadowColor = 'transparent'; if (k % 2) holly(g, x, y, u * 1.7, rand(-.5, .5)); else { g.fillStyle = '#e0a63a'; star(g, x, y, u * .9, 5, .45); } g.restore(); }); } },
  { name: 'pine & gold', base: '#1f5a3e', base2: '#133a28', pal: ['#f6d070', '#ffffff', '#d62839'], ribbon: { type: 'gingham', c1: '#c8283a' },
    draw(g) { g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = Math.min(W, H) * .03; const gp = Math.min(W, H) * .12; for (let x = 0; x < W; x += gp) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y < H; y += gp) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      const u = Math.min(W, H) * .03; g.fillStyle = '#f6d070'; scatter(g, Math.min(W, H) * .15, (x, y, k) => { if (k % 3) star(g, x + u, y + u, u * (k % 2 ? .8 : 1.2), 5, .45); else { g.fillStyle = '#d62839'; g.beginPath(); g.arc(x + u, y + u, u * .55, 0, TAU); g.arc(x + u * 2, y + u * 1.4, u * .55, 0, TAU); g.fill(); g.fillStyle = '#f6d070'; } }); } },
  { name: 'midnight 2027', base: '#1b1946', base2: '#100e30', pal: ['#f6c84f', '#ff9ab5', '#ffffff'], ribbon: { type: 'satin', c1: '#f0b429', c2: '#b07a10', c3: '#fff2b0' },
    draw(g) { const cs = ['#f6c84f', '#ff9ab5', '#9be0c6', '#ffffff']; scatter(g, Math.min(W, H) * .07, (x, y) => { g.save(); g.translate(x, y); g.rotate(rand(TAU)); g.fillStyle = pick(cs); g.globalAlpha = .9; g.fillRect(-6, -2, 12, 4); g.restore(); }); g.fillStyle = '#f6c84f'; g.globalAlpha = 1; scatter(g, Math.min(W, H) * .17, (x, y) => star(g, x + 24, y + 24, Math.min(W, H) * .034, 4, .25)); } },
  { name: 'sage & berry', base: '#cddac9', base2: '#b9cbb5', pal: ['#9d1c2d', '#fffaf0', '#2f7a4d'], ribbon: { type: 'satin', c1: '#a01e30', c2: '#6e0f1e', c3: '#d85c6d' },
    draw(g) { const u = Math.min(W, H) * .04; scatter(g, Math.min(W, H) * .18, (x, y, k) => { if (k % 2) holly(g, x, y, u * 1.6, rand(-.6, .6)); else miniBow(g, x, y, u * 2, '#9d1c2d'); }); g.fillStyle = '#fffaf0'; scatter(g, Math.min(W, H) * .09, (x, y) => { g.beginPath(); g.arc(x, y, 2.5, 0, TAU); g.fill(); }); } },
];
function paperTexture(g) {
  g.save(); g.globalAlpha = .05; g.fillStyle = '#000'; for (let y = 0; y < H; y += 9) for (let x = (y / 9 % 2) * 4.5; x < W; x += 9) { g.beginPath(); g.arc(x, y, 1.1, 0, TAU); g.fill(); } g.restore(); // embossed dot texture
  g.save(); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < Math.min(W, H) * .25; i++) { const x = rand(W), y = rand(H), r = rand(1.5, 4); g.fillStyle = `rgba(255,240,200,${rand(.12, .4).toFixed(2)})`; g.beginPath(); g.moveTo(x - r * 2.4, y); g.lineTo(x, y - r * .5); g.lineTo(x + r * 2.4, y); g.lineTo(x, y + r * .5); g.closePath(); g.fill(); g.beginPath(); g.moveTo(x, y - r * 2.4); g.lineTo(x + r * .5, y); g.lineTo(x, y + r * 2.4); g.lineTo(x - r * .5, y); g.closePath(); g.fill(); } g.restore(); // foil sparkles
  const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, 'rgba(255,255,255,.22)'); gr.addColorStop(.45, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,.10)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H); g.lineCap = 'round';
  for (let i = 0; i < 9; i++) { const x = rand(W), y = rand(H), a = rand(TAU), l = rand(.2, .5) * Math.max(W, H); g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); g.strokeStyle = 'rgba(0,0,0,.05)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 3, y + 3); g.lineTo(x + 3 + Math.cos(a) * l, y + 3 + Math.sin(a) * l); g.stroke(); }
  const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .3, W / 2, H / 2, Math.max(W, H) * .75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(60,20,30,.2)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
}
function makePaper(kind) {
  const { c, g } = mkCanvas();
  const L = { type: 'paper', kind, canvas: c, g, cols: 28, rows: 28, cells: null, got: 0, fade: 1, finishing: false, gone: false, pal: [] };
  L.cells = new Uint8Array(L.cols * L.rows);
  if (kind === 'wrap') {
    const st = S.style; L.pal = st.pal;
    const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, st.base); gr.addColorStop(1, st.base2); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    st.draw(g); paperTexture(g);
  } else {
    const col = pick([['#fdeaf0', '#f8d3df'], ['#eef6ee', '#d9eadb'], ['#fff6e1', '#f7e6b8'], ['#f3ecff', '#e2d6fb']]); L.pal = [col[1], '#ffffff', '#e0a63a'];
    L.alpha = .95; g.fillStyle = col[0]; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 110; i++) { g.beginPath(); let x = rand(W), y = rand(H); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += rand(-90, 90); y += rand(-90, 90); g.lineTo(x, y); } g.strokeStyle = i % 2 ? 'rgba(255,255,255,.6)' : 'rgba(120,70,90,.12)'; g.lineWidth = rand(1, 3.5); g.stroke(); }
    g.fillStyle = col[1]; for (let i = 0; i < 14; i++) { g.globalAlpha = .35; g.beginPath(); g.ellipse(rand(W), rand(H), rand(40, 160), rand(30, 110), rand(TAU), 0, TAU); g.fill(); } g.globalAlpha = 1;
  }
  return L;
}
const cover = L => L.got / (L.cols * L.rows);
function markCells(L, x, y, r) {
  const cw = W / L.cols, ch = H / L.rows;
  const x0 = clamp(Math.floor((x - r) / cw), 0, L.cols - 1), x1 = clamp(Math.floor((x + r) / cw), 0, L.cols - 1);
  const y0 = clamp(Math.floor((y - r) / ch), 0, L.rows - 1), y1 = clamp(Math.floor((y + r) / ch), 0, L.rows - 1);
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
    const cx = (i + .5) * cw, cy = (j + .5) * ch;
    if (Math.hypot(cx - x, cy - y) < r + 4 && !L.cells[j * L.cols + i]) { L.cells[j * L.cols + i] = 1; L.got++; }
  }
}
function blob(g, x, y, r) { g.beginPath(); const k = 11; for (let i = 0; i <= k; i++) { const a = i / k * TAU, rr = r * (.84 + Math.random() * .3); g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); }
// tear the paper: a ragged hole with a thin torn white rim, like the reference
function tornErase(L, x, y, px, py, r, quiet) {
  const g = L.g, d = Math.hypot(x - px, y - py), n = Math.max(1, Math.ceil(d / (r * .45))), pts = [];
  for (let i = 0; i <= n; i++) pts.push([lerp(px, x, i / n) + rand(-r * .12, r * .12), lerp(py, y, i / n) + rand(-r * .12, r * .12), r * rand(.85, 1.08)]);
  g.save(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#fffaf0'; for (const [cx, cy, rr] of pts) blob(g, cx, cy, rr + 6);
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; for (const [cx, cy, rr] of pts) blob(g, cx, cy, rr); g.restore();
  for (let i = 0; i <= n; i++) markCells(L, lerp(px, x, i / n), lerp(py, y, i / n), r);
  for (let i = 0; i < 2; i++) spawn({ x: x + rand(-r, r) * .7, y: y + rand(-r, r) * .7, vx: rand(-140, 140), vy: rand(-180, 40), s: rand(6, 13), shape: 'rect', col: pick(L.pal), life: rand(.7, 1.4), g: 700 });
  if (!quiet) sfx.swish();
}

/* ───────────────────────── bubble wrap ───────────────────────── */
let bubSprites = null;
function makeBubbles() {
  const r = clamp(Math.min(W, H) * .075, 26, 46), dx = r * 2.06, dy = r * 1.8;
  const L = { type: 'bubbles', r, bubs: [], popped: 0, finishing: false, gone: false, fade: 1 };
  for (let j = 0, y = r; y < H + r; j++, y += dy) for (let x = (j % 2 ? r * 2 : r); x < W + r; x += dx)
    L.bubs.push({ nx: x / W, ny: y / H, popped: false, t: 0, v: Math.floor(rand(3)), sc: rand(.94, 1) });
  const mk = popped => {
    const S2 = Math.ceil(2 * r + 6), c = document.createElement('canvas'); c.width = c.height = Math.ceil(S2 * DPR);
    const g = c.getContext('2d'); g.scale(DPR, DPR); const cx = S2 / 2, cy = S2 / 2;
    if (!popped) {
      const gr = g.createRadialGradient(cx - r * .3, cy - r * .35, r * .1, cx, cy, r); gr.addColorStop(0, 'rgba(255,255,255,.34)'); gr.addColorStop(.65, 'rgba(235,240,245,.08)'); gr.addColorStop(1, 'rgba(120,130,145,.34)');
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.5; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2.2; g.beginPath(); g.arc(cx, cy, r * .78, .35, 1.15); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.ellipse(cx - r * .38, cy - r * .42, r * .27, r * .13, -.7, 0, TAU); g.fill();
    } else {
      g.fillStyle = 'rgba(255,255,255,.08)'; g.beginPath(); g.arc(cx, cy, r * .94, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1.2; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.4; for (let i = 0; i < 5; i++) { const a = rand(TAU), l = rand(.25, .7) * r; g.beginPath(); g.moveTo(cx, cy); g.quadraticCurveTo(cx + Math.cos(a + .6) * l * .6, cy + Math.sin(a + .6) * l * .6, cx + Math.cos(a) * l, cy + Math.sin(a) * l); g.stroke(); }
    }
    return c;
  };
  bubSprites = { n: [mk(false), mk(false), mk(false)], p: [mk(true), mk(true), mk(true)], size: Math.ceil(2 * r + 6) };
  return L;
}
function popBubble(L, b, quiet) {
  if (b.popped) return; b.popped = true; b.t = .0001; L.popped++;
  if (!quiet) sfx.pop(); else if (Math.random() < .35) sfx.pop();
  const x = b.nx * W, y = b.ny * H;
  for (let i = 0; i < 4; i++) { const a = rand(TAU); spawn({ x, y, vx: Math.cos(a) * rand(60, 170), vy: Math.sin(a) * rand(60, 170), s: rand(2, 4), shape: 'circle', col: 'rgba(255,255,255,.9)', life: rand(.25, .5), g: 0 }); }
}
const bubProgress = L => L.popped / L.bubs.length;

/* ───────────────────────── particles ───────────────────────── */
function spawn(p) { if (S.particles.length < 460) S.particles.push({ rot: rand(TAU), vr: rand(-8, 8), age: 0, ...p }); }
function confetti(x, y, n, spread = 1) {
  const cols = ['#c8283a', '#e0a63a', '#2f7a4d', '#f6c9d0', '#fffaf0', '#f48fb1'];
  for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + rand(-1, 1) * spread, v = rand(300, 950); spawn({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, s: rand(6, 12), shape: pick(['rect', 'rect', 'circle', 'heart', 'star']), col: pick(cols), life: rand(1.8, 3.2), g: 900, drag: .6 }); }
}
function updateParticles(dt) {
  for (let i = S.particles.length - 1; i >= 0; i--) {
    const p = S.particles[i]; p.age += dt; if (p.age > p.life) { S.particles.splice(i, 1); continue; }
    p.vy += (p.g || 0) * dt; if (p.drag) { p.vx *= 1 - p.drag * dt; p.vy *= 1 - p.drag * dt * .5; }
    if (p.sway) p.x += Math.sin(p.age * 2 + p.rot) * p.sway * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
  }
}
function drawParticles() {
  for (const p of S.particles) {
    ctx.save(); ctx.globalAlpha = clamp((p.life - p.age) / Math.min(.4, p.life), 0, 1) * (p.a || 1); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.col;
    if (p.shape === 'rect') ctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * .66);
    else if (p.shape === 'circle') { ctx.beginPath(); ctx.arc(0, 0, p.s / 2, 0, TAU); ctx.fill(); }
    else if (p.shape === 'flake') { ctx.strokeStyle = p.col; ctx.lineWidth = Math.max(1.2, p.s * .12); ctx.lineCap = 'round'; ctx.beginPath(); for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3, c = Math.cos(a) * p.s * .5, d = Math.sin(a) * p.s * .5; ctx.moveTo(-c, -d); ctx.lineTo(c, d); } ctx.stroke(); }
    else if (p.shape === 'heart') heart(ctx, 0, 0, p.s * .5); else star(ctx, 0, 0, p.s * .6, p.shape === 'spark' ? 4 : 5, p.shape === 'spark' ? .25 : .5);
    ctx.restore();
  }
}

/* ───────────────────────── ribbons + bow ───────────────────────── */
// the ribbons cross off-centre (right side), like a real gift
const bowPt = () => ({ x: W * (W > H ? .72 : .66), y: H * (W > H ? .42 : .37) });
function makeRibbons() {
  const rw = clamp(Math.min(W, H) * .1, 44, 92);
  return { rw, bow: { state: 'idle', t: 0, hover: 0, blow: 0, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vr: 0, sc: 1, pz: {} }, h: { off: 0, vel: 0, drag: false, gone: false, flying: false }, v: { off: 0, vel: 0, drag: false, gone: false, flying: false }, drag: null };
}
function ribbonPaint(g, x, y, w, h, vertical) {
  const rb = S.style.ribbon; g.save(); g.shadowColor = 'rgba(60,20,30,.4)'; g.shadowBlur = 14; g.shadowOffsetY = 5;
  if (rb.type === 'gingham') g.fillStyle = ginPat(rb.c1, Math.round(S.ribbons.rw / 3.2), .6);
  else { const gr = vertical ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, rb.c2); gr.addColorStop(.3, rb.c1); gr.addColorStop(.5, rb.c3); gr.addColorStop(.7, rb.c1); gr.addColorStop(1, rb.c2); g.fillStyle = gr; }
  g.fillRect(x, y, w, h); g.restore();
  g.save(); g.strokeStyle = 'rgba(255,255,255,.65)'; g.lineWidth = 1.6; g.setLineDash([7, 6]); const o = 7; g.beginPath(); if (vertical) { g.moveTo(x + o, y); g.lineTo(x + o, y + h); g.moveTo(x + w - o, y); g.lineTo(x + w - o, y + h); } else { g.moveTo(x, y + o); g.lineTo(x + w, y + o); g.moveTo(x, y + h - o); g.lineTo(x + w, y + h - o); } g.stroke(); g.restore(); // stitched edges
  const sh = vertical ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h);
  sh.addColorStop(0, 'rgba(0,0,0,.3)'); sh.addColorStop(.2, 'rgba(0,0,0,0)'); sh.addColorStop(.5, 'rgba(255,255,255,.2)'); sh.addColorStop(.8, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.3)'); g.fillStyle = sh; g.fillRect(x, y, w, h);
}
function flyRibbon(k, dir) { const r = S.ribbons[k]; if (r.gone || r.flying) return; r.flying = true; r.drag = false; r.vel = dir * 1300; sfx.tear(); }
function untieBow() { const b = S.ribbons.bow; if (b.state !== 'idle') return; b.state = 'untie'; b.t = 0; b.did = false; sfx.boing(); setHint(null); }
const ease = u => u * u * (3 - 2 * u);
function updateRibbons(dt) {
  const R = S.ribbons, b = R.bow, bp = bowPt(); b.t += dt;
  if (b.state === 'idle') {
    b.rot = Math.sin(b.t * 2.2) * .035; b.sc = 1 + Math.sin(b.t * 3) * .012; b.pz = {};
    const near = S.pointers.some(p => p.kind === 'tip' && Math.hypot(p.x - bp.x, p.y - bp.y) < Math.min(W, H) * .2);
    b.hover = near ? b.hover + dt : 0; b.blow = blowLevel() > .45 ? b.blow + dt : 0;
    if (b.hover > .3 || b.blow > .2) untieBow();
  } else if (b.state === 'untie') {
    // 0-.45s: tug at the knot. then the loops go slack, shrink and droop while the tails slide out
    if (b.t < .45) { const u = b.t / .45; b.pz = { wob: Math.sin(b.t * 40) * .5 * (1 - u * .4), knot: 1 + .06 * u }; b.sc = 1 + .08 * u; b.rot = Math.sin(b.t * 34) * .05; }
    else {
      const u = clamp((b.t - .45) / .85, 0, 1), e = ease(u); if (!b.did) { b.did = true; sfx.swish(); sfx.whoosh(); }
      b.pz = { loop: lerp(1, .3, e), droop: e * 1.0, tail: 1 + .6 * e, spread: e * .6, knot: 1.06 - .4 * e, wob: Math.sin(b.t * 18) * .2 * (1 - e) }; b.sc = 1.08 - .08 * e; b.rot = lerp(0, .12, e);
      if (b.t > 1.45) { b.state = 'fall'; b.vx = rand(-90, 90); b.vy = 120; b.vr = rand(-2.5, 2.5); sfx.tear(); confetti(bp.x, bp.y, 28, 1.6); }
    }
  } else if (b.state === 'fall') {
    b.vy += 2200 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt;
    if (b.y + bp.y > H + 200) { b.state = 'gone'; S.stage = 'ribbons'; setHint('now tap the <em>ribbons</em> to send them flying,' + POUT.replace('or ', 'or ')); }
  } else if (S.stage === 'ribbons') {
    if (blowLevel() > .4) { flyRibbon('h', Math.random() < .5 ? 1 : -1); flyRibbon('v', Math.random() < .5 ? 1 : -1); }
    for (const p of S.pointers) if (p.speed > 14) {
      if (!R.h.gone && Math.abs(p.y - bp.y) < R.rw && Math.abs(p.x - p.px) > 10) flyRibbon('h', Math.sign(p.x - p.px));
      if (!R.v.gone && Math.abs(p.x - bp.x) < R.rw && Math.abs(p.y - p.py) > 10) flyRibbon('v', Math.sign(p.y - p.py));
    }
  }
  for (const k of ['h', 'v']) {
    const r = R[k], dim = k === 'h' ? W : H; if (r.gone) continue;
    if (!r.drag) {
      if (r.flying) { r.vel += Math.sign(r.vel) * 5200 * dt; r.off += r.vel * dt; if (Math.abs(r.off) > dim * 1.25) { r.gone = true; confetti(bp.x, bp.y, 20); } }
      else if (r.off) { r.vel = (r.vel - r.off * 260 * dt) * .86; r.off += r.vel * dt; if (Math.abs(r.off) < .5 && Math.abs(r.vel) < 5) { r.off = 0; r.vel = 0; } }
    }
  }
  if (R.h.gone && R.v.gone && b.state === 'gone') beginLayers();
}
function drawTag(x, y, sz, b) { // little hanging gift tag tied under the bow
  const t = performance.now() / 1000, sw = Math.sin(t * 1.6) * .07 + (b.state === 'untie' ? Math.sin(b.t * 30) * .12 : 0); ctx.save(); ctx.translate(x, y); ctx.rotate(-.35 + sw);
  const w = sz * .8, h = sz * .52; ctx.shadowColor = 'rgba(60,20,30,.35)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 5;
  ctx.fillStyle = '#fffaf0'; ctx.beginPath(); ctx.moveTo(-w / 2 + h * .25, -h / 2); ctx.lineTo(w / 2, -h / 2); ctx.lineTo(w / 2, h / 2); ctx.lineTo(-w / 2, h / 2); ctx.lineTo(-w / 2, -h / 2 + h * .25); ctx.closePath(); ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.strokeStyle = S.style.pal[0]; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]); ctx.strokeRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10); ctx.setLineDash([]);
  ctx.fillStyle = '#e8d8c0'; ctx.beginPath(); ctx.arc(-w / 2 + h * .2, -h / 2 + h * .2, 3.4, 0, TAU); ctx.fill();
  ctx.fillStyle = S.style.pal[0]; ctx.textAlign = 'center'; ctx.font = `400 ${sz * .2}px Caveat, cursive`; ctx.fillText('to: you', 0, -h * .08); ctx.font = `400 ${sz * .27}px Yellowtail, cursive`; ctx.fillText('open me', 0, h * .32); ctx.restore();
}
function drawRibbons() {
  const R = S.ribbons, rw = R.rw, b = R.bow, bp = bowPt();
  if (!R.v.gone) ribbonPaint(ctx, bp.x - rw / 2, -H * .1 + R.v.off, rw, H * 1.2, true);
  if (!R.h.gone) ribbonPaint(ctx, -W * .1 + R.h.off, bp.y - rw / 2, W * 1.2, rw, false);
  if (b.state !== 'gone') drawBow(ctx, bp.x + b.x, bp.y + b.y - Math.min(W, H) * .03, Math.min(W, H) * (W > H ? .46 : .55) * b.sc, b.rot, 1, b.pz);
  if (b.state !== 'gone') drawTag(bp.x + b.x - Math.min(W, H) * .17, bp.y + b.y + Math.min(W, H) * .08, Math.min(W, H) * .24, b);
  // a slow glint sweeping across the gift
  const t = (performance.now() % 4200) / 4200, gx = lerp(-W * .3, W * 1.3, t), gr = ctx.createLinearGradient(gx - 140, 0, gx + 140, H * .5);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, 'rgba(255,255,255,.2)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
  if (b.state === 'idle' && S.stage === 'bow') {
    const tt = performance.now() / 1000, rr = Math.min(W, H) * .2 + Math.sin(tt * 4) * 6;
    ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 4; ctx.setLineDash([2, 12]); ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(bp.x, bp.y, rr, tt, tt + TAU); ctx.stroke(); ctx.restore();
  }
}

/* ───────────────────────── detection ───────────────────────── */
let lastCT = -1;
function runDetection() {
  if (!S.camOK || S.fakeCam || vid.readyState < 2) return;
  if (vid.currentTime === lastCT) return; lastCT = vid.currentTime; S.tick++;
  if (vid.videoWidth && Math.abs(V.dw / (V.sc || 1) - vid.videoWidth) > 2) layoutVideo();
  const st = S.stage;
  const early = st === 'bow' || st === 'ribbons' || st === 'layers';
  const wantFace = st === 'studio' || st === 'reveal' || st === 'booth' || (early && S.tick % 2 === 0);
  const wantHands = st === 'bow' || st === 'ribbons' || st === 'layers' || st === 'studio';
  try {
    if (wantFace && S.faceLm) {
      const r = S.faceLm.detectForVideo(vid, performance.now()), lm = r.faceLandmarks && r.faceLandmarks[0];
      const pk = r.faceBlendshapes && r.faceBlendshapes[0] && r.faceBlendshapes[0].categories.find(c => c.categoryName === 'mouthPucker'); S.pucker = lerp(S.pucker, pk ? pk.score : 0, .55);
      if (lm) {
        const a = toScr(lm[234].x, lm[234].y), b = toScr(lm[454].x, lm[454].y), c = toScr(lm[168].x, lm[168].y);
        let dx = b.x - a.x, dy = b.y - a.y; if (dx < 0) { dx = -dx; dy = -dy; }
        const n = { x: c.x, y: c.y, s: Math.hypot(dx, dy), ang: Math.atan2(dy, dx) };
        if (S.face) { const k = .6; n.x = lerp(S.face.x, n.x, k); n.y = lerp(S.face.y, n.y, k); n.s = lerp(S.face.s, n.s, k); let d = n.ang - S.face.ang; d = Math.atan2(Math.sin(d), Math.cos(d)); n.ang = S.face.ang + d * k; }
        S.face = n; S.lastFace = n; S.faceSeen = performance.now();
      } else if (performance.now() - S.faceSeen > 450) S.face = null;
    }
    if (wantHands && S.handLm && (S.mobile ? S.tick % 2 === 1 : (st !== 'studio' || S.tick % 2 === 0))) {
      const r = S.handLm.detectForVideo(vid, performance.now());
      const hs = (r.landmarks || []).map(lm => {
        const pts = lm.map(p => toScr(p.x, p.y)); const palm = { x: (pts[0].x + pts[5].x + pts[9].x + pts[13].x + pts[17].x) / 5, y: (pts[0].y + pts[5].y + pts[9].y + pts[13].y + pts[17].y) / 5 };
        return { pts, palm, size: Math.hypot(pts[0].x - pts[9].x, pts[0].y - pts[9].y) };
      });
      const old = S.hands; S.hands = hs.map(h => {
        let best = null, bd = 260; for (const o of old) { const d = Math.hypot(o.palm.x - h.palm.x, o.palm.y - h.palm.y); if (d < bd) { bd = d; best = o; } }
        if (best) { h.palm.x = lerp(best.palm.x, h.palm.x, .65); h.palm.y = lerp(best.palm.y, h.palm.y, .65); h.pts.forEach((p, i) => { p.x = lerp(best.pts[i].x, p.x, .65); p.y = lerp(best.pts[i].y, p.y, .65); }); h.pinching = best.pinching; }
        return h;
      });
    } else if (!wantHands) S.hands = [];
  } catch (e) { console.warn('detect', e); }
}
async function loadModels() {
  try {
    const fs = await FilesetResolver.forVisionTasks(WASM);
    const mobile = matchMedia('(pointer: coarse)').matches; S.mobile = mobile;
    const mk = async (cls, path, opts, cpuFirst) => {
      for (const delegate of (cpuFirst ? ['CPU', 'GPU'] : ['GPU', 'CPU'])) { try { return await cls.createFromOptions(fs, { baseOptions: { modelAssetPath: path, delegate }, runningMode: 'VIDEO', ...opts }); } catch (e) { console.warn(delegate, e); } }
      return null;
    };
    [S.faceLm, S.handLm] = await Promise.all([mk(FaceLandmarker, FACE_URL, { numFaces: 1, outputFaceBlendshapes: true }), mk(HandLandmarker, HAND_URL, { numHands: 2, minHandDetectionConfidence: .3, minHandPresenceConfidence: .3, minTrackingConfidence: .3 }, mobile)]);
    S.modelsState = S.faceLm || S.handLm ? 'ready' : 'failed';
    if (!S.handLm) toast('hand tracking could not start on this device, touch and blowing still work', 4200);
  } catch (e) { console.warn(e); S.modelsState = 'failed'; }
}

/* ───────────────────────── camera + audio unlock ───────────────────────── */
async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('needs https');
  const video = { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } };
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
  catch { stream = await navigator.mediaDevices.getUserMedia({ video, audio: false }); }
  S.stream = stream; vid.srcObject = stream;
  await vid.play().catch(() => { });
  await new Promise(r => { if (vid.videoWidth) r(); else vid.onloadedmetadata = r; });
  layoutVideo(); S.camOK = true;
}
let unlocked = false;
function unlock() { if (unlocked) return; unlocked = true; audio(); if (S.stream) attachMic(S.stream); startMusic(); }
addEventListener('pointerdown', unlock, { capture: true });

/* ───────────────────────── ui helpers ───────────────────────── */
const MSGS = [
  ['you don\u2019t need a christmas gift,', 'you\u2019re the gift \ud83c\udf81'],
  ['plot twist,', 'the gift was you all along'],
  ['new year, same magic:', 'you\u2019re the gift \ud83c\udf80'],
  ['2027 is lucky,', 'it gets to unwrap you \ud83c\udf81'],
  ['forget the presents,', 'the world is lucky to have you \u2603\ufe0f'],
  ['no gift could compete,', 'you\u2019re the best one \ud83d\udc9d'],
  ['cheers to the new year,', 'you\u2019re already the gift \u2728'],
  ['unwrapped successfully:', 'one (1) very precious human \ud83c\udf81'],
  ['you can stop looking now,', 'you\u2019re the gift \ud83d\udc8c'],
];
const COMPS = ['look at you, so pretty, so handsome \ud83d\ude0c', 'okay but that smile? dangerous \ud83d\udc98', 'main character energy, no notes \u2728', 'the prettiest thing in this whole gift \ud83c\udf80', 'so handsome it\u2019s unfair, honestly \ud83d\ude33', 'glowing like fairy lights tonight \ud83c\udf1f', 'cutest unwrap of the year, hands down \ud83e\uddf8', 'you make the new year look good \ud83e\udd42', 'gorgeous. adorable. a lil bit trouble \ud83d\ude1d', 'the world got softer when you showed up \ud83d\udc9d'];
const POSES = ['peace sign \u270c\ufe0f', 'kiss the camera \ud83d\udc8b', 'silly face \ud83e\udd2a', 'laugh like you mean it \ud83d\ude02', 'look away, so mysterious \ud83d\udd76\ufe0f', 'heart hands \ud83e\udef6', 'hands on cheeks \ud83d\ude33', 'wink \ud83d\ude09', 'pout like a model \ud83d\ude17'];
function setHint(html) { const h = $('note'); if (!html) { h.classList.add('hidden'); h.dataset.k = ''; return; } if (h.dataset.k === html) return; h.dataset.k = html; h.classList.remove('hidden'); h.innerHTML = html; h.style.animation = 'none'; void h.offsetWidth; h.style.animation = ''; }
function setBar(p, label) { const b = $('bar'); if (p == null) { b.classList.add('hidden'); return; } b.classList.remove('hidden'); $('barfill').style.width = (p * 100).toFixed(0) + '%'; $('barlabel').textContent = label; }
function toast(t, ms = 1900) { const e = $('toast'); e.textContent = t; e.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('show'), ms); }
function setTapes(list) {
  const t = $('tapes'); t.innerHTML = ''; if (!list) { t.classList.add('hidden'); return; } t.classList.remove('hidden');
  t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
  for (const [label, fn, alt] of list) { const b = document.createElement('button'); b.className = 'tapebtn' + (alt ? ' alt' : ''); b.textContent = label; b.onclick = () => { unlock(); fn(); }; t.appendChild(b); }
}
$('musicBtn').onclick = () => { unlock(); const on = toggleMusic(); $('musicBtn').classList.toggle('off', !on); };

/* ───────────────────────── flow ───────────────────────── */
function newRound() {
  S.style = Math.random() < .12 ? STYLES.find(x => x.name === 'midnight 2027') : pick(STYLES.filter(x => x.name !== 'midnight 2027')); S.layers = []; S.particles = []; S.props = []; S.sel = null; S.frames = []; S.hands = []; S.panelOpen = false; S.autoBow = false; S.stripId = null; S.busy = false;
  S.layers.push(makePaper('wrap'));
  const inner = [makeBubbles()]; if (Math.random() < .3) inner.push(makePaper('tissue')); if (Math.random() < .5) inner.reverse();
  S.layers.push(...inner); S.ribbons = makeRibbons();
  ['reveal', 'studio', 'ctrl', 'stripModal', 'film', 'poseText', 'countdown'].forEach(i => $(i).classList.add('hidden'));
  setTapes(null); updateUsedMarks(); closeCursors();
  S.stage = 'bow'; setHint('tap the <em>bow</em> to untie it,' + POUT); setBar(null);
}
function beginLayers() { S.stage = 'layers'; S.layerShown = null; layerHint(); }
function activeLayer() { return S.layers.find(L => !L.gone && !L.finishing); }
function layerHint() {
  const L = activeLayer(); if (!L) return;
  setHint(L.type === 'bubbles' ? '<em>poke</em> bubbles with your index finger, or sweep your hand.' + POUT.replace('or ', 'or ') : L.kind === 'tissue' ? 'brush the <em>tissue</em> away,' + POUT : '<em>sweep your hands</em> across the paper to tear it off,' + POUT);
}
function buildPointers() {
  const list = [];
  S.hands.forEach((h, i) => {
    const tipR = clamp(h.size * .55, 34, 64), palmR = clamp(h.size * 1.1, 64, 140);
    list.push({ key: 'p' + i, x: h.palm.x, y: h.palm.y, r: palmR, kind: 'palm' });
    for (const f of [8, 12]) list.push({ key: 't' + f + i, x: h.pts[f].x, y: h.pts[f].y, r: tipR, kind: 'tip' });
  });
  if (S.touch.down) list.push({ key: 'touch', x: S.touch.x, y: S.touch.y, r: 62, kind: 'touch' });
  const prev = {}; for (const p of list) { const o = S.prev[p.key]; p.px = o ? o.x : p.x; p.py = o ? o.y : p.y; p.speed = Math.hypot(p.x - p.px, p.y - p.py); prev[p.key] = p; }
  S.prev = prev; S.pointers = list;
}
// pout + blow: a front of wind sweeps across the screen, tearing paper and popping bubbles as it goes
function windFront(dt, blow) { S.wind = (S.wind + dt * (.06 + .1 * blow)) % 1; return S.wind * (W + 300) - 150; }
function windStreaks(n) { for (let i = 0; i < n; i++) spawn({ x: rand(-40, W * .5), y: rand(H), vx: rand(500, 1000), vy: rand(-60, 60), s: rand(14, 34), shape: 'rect', col: 'rgba(255,255,255,.8)', life: rand(.35, .7), g: 0, vr: 0, rot: 0 }); }
// a gentle gust: a few tears per second near a slowly moving front, so it takes several good blows to clear everything
function windErase(L, dt, blow) {
  const wx = windFront(dt, blow); let n = blow * 14 * dt; n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
  for (let i = 0; i < n; i++) { const x = wx + rand(-90, 90), y = rand(-20, H + 20), r = rand(48, 88); tornErase(L, x, y, x - 40, y + rand(-25, 25), r, true); spawn({ x, y, vx: rand(400, 800), vy: rand(-100, 100), s: rand(6, 12), shape: 'rect', col: pick(L.pal), life: rand(.6, 1.1), g: 0 }); }
  if (Math.random() < dt * 20) windStreaks(1); if (Math.random() < .1) sfx.whoosh();
}
function windPop(L, dt, blow) {
  const wx = windFront(dt, blow), band = 50 + blow * 50;
  for (const b of L.bubs) if (!b.popped && Math.abs(b.nx * W - wx) < band && Math.random() < dt * 1.6) popBubble(L, b, true);
  if (Math.random() < dt * 20) windStreaks(1); if (Math.random() < .1) sfx.whoosh();
}
function updateLayers(dt) {
  for (const L of S.layers) {
    if (L.gone) continue;
    if (L.type === 'paper' && L.finishing) { L.fade -= dt * 3.5; if (L.fade <= 0) L.gone = true; }
    if (L.type === 'bubbles') {
      if (L.finishing) { L.cascadeT += dt; let left = 0; for (const b of L.bubs) if (!b.popped) { if (L.cascadeT > b.delay) popBubble(L, b, true); else left++; } if (!left) L.gone = true; }
      for (const b of L.bubs) if (b.popped && b.t > 0 && b.t < 1) b.t += dt * 4.5;
    }
  }
  const L = activeLayer();
  if (L) {
    if (L.type === 'paper') {
      const bl = blowLevel(); if (bl > .3) windErase(L, dt, bl);
      for (const p of S.pointers) { if (p.speed > 3 || (p.kind === 'touch' && S.touch.fresh)) tornErase(L, p.x, p.y, p.px, p.py, p.kind === 'palm' ? p.r * clamp(.6 + p.speed / 60, .6, 1.1) : p.r); }
      S.touch.fresh = false;
      if (cover(L) > .6 && !L.finishing) { L.finishing = true; sfx.tear(); confetti(W / 2, H * .55, 40, 1.5); }
    } else {
      const bl = blowLevel(); if (bl > .3) windPop(L, dt, bl);
      for (const p of S.pointers) {
        if (p.kind === 'tip') { // one by one: only the bubble right under the fingertip
          let best = null, bd = L.r * .85; for (const b of L.bubs) if (!b.popped) { const d = Math.hypot(b.nx * W - p.x, b.ny * H - p.y); if (d < bd) { bd = d; best = b; } }
          if (best) popBubble(L, best);
        } else {
          const rad = p.kind === 'palm' ? (p.speed > 10 ? p.r * .7 : 0) : L.r + 16;
          if (rad) { // sweep along the whole stroke so fast swipes don't skip bubbles
            const n = Math.max(1, Math.ceil(p.speed / (L.r * .6)));
            for (let i = 1; i <= n; i++) { const sx = lerp(p.px, p.x, i / n), sy = lerp(p.py, p.y, i / n); for (const b of L.bubs) if (!b.popped && Math.hypot(b.nx * W - sx, b.ny * H - sy) < L.r * b.sc + rad) popBubble(L, b); }
          }
        }
      }
      if (bubProgress(L) > .72 && !L.finishing) { L.finishing = true; L.cascadeT = 0; L.bubs.forEach(b => b.delay = rand(.02, .45)); }
    }
  }
  const prog = S.layers.reduce((a, x) => a + (x.gone || x.finishing ? 1 : x.type === 'bubbles' ? bubProgress(x) / .72 : cover(x) / .6), 0) / S.layers.length;
  setBar(clamp(prog, 0, 1), 'unwrapping ' + Math.round(clamp(prog, 0, 1) * 100) + '%');
  if (!S.layers.some(x => !x.gone)) return reveal();
  const a = activeLayer(), key = a ? a.type + a.kind : ''; if (S.layerShown !== key) { S.layerShown = key; layerHint(); }
}
function reveal() {
  S.stage = 'reveal'; setHint(null); setBar(null); S.layerShown = null; S.autoBow = true;
  const last = +localStorage.getItem('lastMsg'); let i; do i = Math.floor(rand(MSGS.length)); while (i === last); localStorage.setItem('lastMsg', i);
  $('rsmall').textContent = MSGS[i][0]; $('rbig').textContent = MSGS[i][1]; $('reveal').classList.remove('hidden');
  const cs = [...COMPS].sort(() => Math.random() - .5).slice(0, 4), rc = $('rcomp'); let ci = 0; clearInterval(reveal.iv);
  const showC = () => { if (S.stage !== 'reveal') return clearInterval(reveal.iv); rc.classList.remove('in'); void rc.offsetWidth; rc.textContent = cs[ci++ % cs.length]; rc.classList.add('in'); };
  setTimeout(showC, 1100); reveal.iv = setInterval(showC, 3200);
  sfx.chime(); confetti(W * .08, H, 55, .7); confetti(W * .92, H, 55, .7); setTimeout(() => confetti(W / 2, H, 60, 1.1), 350);
  setTapes([['photobooth', () => openStudio('solo')], ['with van', () => openStudio('van')], ['wrap me up', newRound, true]]);
  setTapes(null); clearTimeout(reveal.ct); reveal.ct = setTimeout(() => { if (S.stage === 'reveal') showChoose(); }, 2800); // pop the two options up
}
function showChoose() { const c = $('choose'); c.classList.remove('hidden', 'out'); sfx.chime(); }
function hideChoose(fn) { const c = $('choose'); c.classList.add('out'); setTimeout(() => { c.classList.add('hidden'); c.classList.remove('out'); }, 260); if (fn) fn(); }
$('chSolo').onclick = () => { unlock(); hideChoose(() => openStudio('solo')); };
$('chVan').onclick = () => { unlock(); hideChoose(() => openStudio('van')); };
$('chAgain').onclick = () => { unlock(); hideChoose(newRound); };
function setMode(m) { S.mode = m; $('modeSolo').classList.toggle('on', m === 'solo'); $('modeVan').classList.toggle('on', m === 'van'); }
function openStudio(mode) {
  if (mode) setMode(mode); S.stage = 'studio'; S.panelOpen = true; $('reveal').classList.add('hidden'); setTapes(null); $('studio').classList.remove('hidden');
  setHint('<em>pinch</em> index + thumb on a sticker to pick it, move your hand to place it, <em>spread</em> them apart to zoom, bring them close to shrink, open wide to let go. (mouse: drag, scroll to zoom)');
  setTimeout(() => { if (S.stage === 'studio') setHint(S.mode === 'van' ? 'pick your look, then <em>start booth</em>. your 3 pics show up on the left, and <em>van</em> matches your poses later' : 'dress up, pick a <em>filter</em>, then hit <em>start booth</em>: 4 pics, 3-2-1 each'); }, 9000);
}
function closeStudio() { S.panelOpen = false; $('studio').classList.add('hidden'); $('ctrl').classList.add('hidden'); setHint(null); closeCursors(); setTapes([['photobooth', () => openStudio()], ['wrap me up', newRound, true]]); }
$('closeStudio').onclick = closeStudio; $('modeSolo').onclick = () => setMode('solo'); $('modeVan').onclick = () => setMode('van');
$('again2').onclick = () => { $('stripModal').classList.add('hidden'); newRound(); };
$('retake').onclick = () => { $('stripModal').classList.add('hidden'); S.frames = []; openStudio(); };
document.querySelectorAll('.ptabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('.ptabs button').forEach(x => x.classList.toggle('on', x === b)); const f = b.dataset.tab === 'filters';
  $('tray').classList.toggle('hidden', f); $('filters').classList.toggle('hidden', !f); $('ptitle').textContent = f ? 'filters' : 'puffy stickers'; $('shint').classList.toggle('hidden', f);
});

/* ───────────────────────── face space + props ───────────────────────── */
function faceFrame() {
  const f = S.face || S.lastFace; if (f) return f;
  if (S.modelsState === 'failed' || !S.camOK || S.fakeCam || !S.faceLm) return { x: W / 2, y: H * .42, s: Math.min(W, H) * .42, ang: 0, fake: true };
  return null;
}
const axes = f => { const ux = Math.cos(f.ang), uy = Math.sin(f.ang); return { ux, uy, vx: -uy, vy: ux }; };
function propXform(p, f) { const { ux, uy, vx, vy } = axes(f); return { cx: f.x + f.s * (p.x * ux + p.y * vx), cy: f.y + f.s * (p.x * uy + p.y * vy), w: f.s * p.w, ang: f.ang + p.rot * Math.PI / 180 }; }
function screenToFace(px, py, f) { const { ux, uy, vx, vy } = axes(f), dx = px - f.x, dy = py - f.y; return { x: (dx * ux + dy * uy) / f.s, y: (dx * vx + dy * vy) / f.s }; }
let addId = 0;
function updateUsedMarks() { document.querySelectorAll('.prop').forEach(e => e.classList.toggle('used', S.props.some(p => p.id === e.dataset.id))); }
function addProp(def, sx, sy, quiet) {
  const f = faceFrame(); if (!f) { toast('I can\u2019t see your face yet'); return null; }
  if (S.props.length >= 14) { toast('that\u2019s plenty of sparkle'); return null; }
  const p = { uid: ++addId, id: def.id, x: def.x, y: def.y, w: def.w, rot: def.rot, flip: 1 };
  if (sx != null) { const l = screenToFace(sx, sy, f); p.x = l.x; p.y = l.y; }
  S.props.push(p); if (!quiet) { selectProp(p); sfx.boing(); setHint(null); } updateUsedMarks(); return p;
}
function selectProp(p) { S.sel = p; $('ctrl').classList.toggle('hidden', !p || S.stage !== 'studio'); }
function hitProp(x, y) {
  const f = faceFrame(); if (!f) return null;
  for (let i = S.props.length - 1; i >= 0; i--) {
    const p = S.props[i], d = PROPS.find(q => q.id === p.id), t = propXform(p, f), h = t.w * d.vh / d.vw;
    const c = Math.cos(-t.ang), s = Math.sin(-t.ang), dx = x - t.cx, dy = y - t.cy, lx = dx * c - dy * s, ly = dx * s + dy * c;
    if (Math.abs(lx) < Math.max(t.w / 2, 24) + 8 && Math.abs(ly) < Math.max(h / 2, 24) + 8) return p;
  }
  return null;
}
function drawProps(ui) {
  const f = faceFrame(); if (!f || !S.props.length) return;
  const seen = f.fake || performance.now() - S.faceSeen < 450;
  S.faceAlpha = lerp(S.faceAlpha, seen ? 1 : 0, .2); if (S.faceAlpha < .02) return;
  for (const p of S.props) {
    const d = PROPS.find(q => q.id === p.id), info = propInfo[p.id]; if (!info) continue;
    const t = propXform(p, f), dw = t.w * info.kx, dh = t.w * d.vh / d.vw * info.ky;
    ctx.save(); ctx.globalAlpha = S.faceAlpha; ctx.translate(t.cx, t.cy); ctx.rotate(t.ang); ctx.scale(p.flip, 1);
    ctx.shadowColor = 'rgba(60,20,30,.32)'; ctx.shadowBlur = t.w * .06; ctx.shadowOffsetY = t.w * .025; ctx.drawImage(info.img, -dw / 2, -dh / 2, dw, dh); ctx.restore();
    if (ui && p === S.sel && S.stage === 'studio') {
      const h = t.w * d.vh / d.vw; ctx.save(); ctx.translate(t.cx, t.cy); ctx.rotate(t.ang); ctx.globalAlpha = S.faceAlpha; ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 2.5; ctx.setLineDash([7, 6]); ctx.lineDashOffset = -performance.now() / 60;
      ctx.beginPath(); ctx.roundRect(-t.w / 2 - 6, -h / 2 - 6, t.w + 12, h + 12, 12); ctx.stroke(); ctx.restore();
    }
  }
}
// sticker tray + filter list
(async function buildPanel() {
  await loadProps();
  const tray = $('tray');
  PROPS.forEach(d => {
    const el = document.createElement('div'); el.className = 'prop'; el.dataset.id = d.id; el.title = d.label;
    el.innerHTML = `<img src="${propInfo[d.id].thumb}" alt="${d.label}">`; tray.appendChild(el);
    let drag = null;
    el.addEventListener('pointerdown', e => { unlock(); drag = { x0: e.clientX, y0: e.clientY, moved: false, ghost: null, id: e.pointerId }; });
    el.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.ghost && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 8) { drag.moved = true; el.setPointerCapture(e.pointerId); const g = document.createElement('img'); g.src = propInfo[d.id].thumb; g.className = 'ghostprop'; document.body.appendChild(g); drag.ghost = g; }
      if (drag.ghost) { drag.ghost.style.left = e.clientX + 'px'; drag.ghost.style.top = e.clientY + 'px'; }
    });
    const end = e => {
      if (!drag || e.pointerId !== drag.id) return; const dr = drag; drag = null; dr.ghost?.remove(); if (e.type === 'pointercancel') return;
      if (!dr.moved) return void addProp(d);
      const r = $('studio').getBoundingClientRect(); if (!(e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom)) addProp(d, e.clientX, e.clientY);
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  });
  const fl = $('filters'), desc = { booth: 'warm black & white, grain', noir: 'high contrast mono', cozy: 'golden film', rosy: 'soft pink glow', flash: 'bright y2k flash', none: 'as is' };
  FILTERS.forEach(f => { const b = document.createElement('button'); b.className = 'fchip' + (f.id === S.filter ? ' on' : ''); b.dataset.f = f.id; b.innerHTML = `${f.label}<small>${desc[f.id]}</small>`; b.onclick = () => { S.filter = f.id; fl.querySelectorAll('.fchip').forEach(x => x.classList.toggle('on', x === b)); sfx.tick(); }; fl.appendChild(b); });
})();
$('ctrl').addEventListener('click', e => {
  const a = e.target.dataset.a, p = S.sel; if (!a || !p) return;
  if (a === 'smaller') p.w *= .9; if (a === 'bigger') p.w *= 1.1; if (a === 'rotl') p.rot -= 8; if (a === 'rotr') p.rot += 8; if (a === 'flip') p.flip *= -1;
  if (a === 'del') { S.props = S.props.filter(x => x !== p); selectProp(null); updateUsedMarks(); }
});

/* ───────────────────────── pointer input on canvas ───────────────────────── */
const ptrs = new Map(); let propDrag = null, pinch = null;
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId); const x = e.clientX, y = e.clientY; ptrs.set(e.pointerId, { x, y });
  if (S.stage === 'bow' || S.stage === 'ribbons') return ribbonDown(x, y);
  if (S.stage === 'layers') { S.touch = { down: true, x, y, fresh: true }; return; }
  if (S.stage === 'studio' || S.stage === 'reveal') {
    if (ptrs.size === 2 && S.sel) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), w: S.sel.w, rot: S.sel.rot }; propDrag = null; return; }
    const p = hitProp(x, y); selectProp(p);
    if (p) { const f = faceFrame(), l = screenToFace(x, y, f); propDrag = { p, dx: p.x - l.x, dy: p.y - l.y }; S.props.push(S.props.splice(S.props.indexOf(p), 1)[0]); }
  }
});
cv.addEventListener('pointermove', e => {
  const x = e.clientX, y = e.clientY; if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x, y });
  if (S.stage === 'bow' || S.stage === 'ribbons') return ribbonMove(x, y);
  if (S.stage === 'layers' && S.touch.down) { S.touch.x = x; S.touch.y = y; }
  if (S.stage === 'studio' || S.stage === 'reveal') {
    if (pinch && ptrs.size >= 2 && S.sel) { const [a, b] = [...ptrs.values()]; S.sel.w = clamp(pinch.w * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, .08, 3); S.sel.rot = pinch.rot + (Math.atan2(b.y - a.y, b.x - a.x) - pinch.a) * 180 / Math.PI; }
    else if (propDrag) { const f = faceFrame(), l = screenToFace(x, y, f); propDrag.p.x = l.x + propDrag.dx; propDrag.p.y = l.y + propDrag.dy; }
  }
});
const up = e => { ptrs.delete(e.pointerId); propDrag = ptrs.size ? propDrag : null; if (ptrs.size < 2) pinch = null; if (S.stage === 'layers') S.touch.down = false; if (S.stage === 'bow' || S.stage === 'ribbons') ribbonUp(); };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('wheel', e => { if (S.stage === 'studio' && S.sel) { S.sel.w = clamp(S.sel.w * (e.deltaY < 0 ? 1.06 : .94), .08, 3); e.preventDefault(); } }, { passive: false });
function ribbonDown(x, y) {
  const R = S.ribbons, b = R.bow, bp = bowPt();
  if (b.state === 'idle' && Math.hypot(x - bp.x, y - bp.y) < Math.min(W, H) * .24) return untieBow();
  if (b.state !== 'gone') return;
  const dh = R.h.gone ? 1e9 : Math.abs(y - bp.y), dv = R.v.gone ? 1e9 : Math.abs(x - bp.x), lim = R.rw / 2 + 22;
  if (Math.min(dh, dv) > lim) return;
  const k = dh <= dv ? 'h' : 'v'; R.drag = { k, start: k === 'h' ? x : y, last: k === 'h' ? x : y, t: performance.now(), v: 0 }; R[k].drag = true; R[k].flying = false; R[k].vel = 0;
}
function ribbonMove(x, y) {
  const R = S.ribbons; if (!R.drag) return; const d = R.drag, r = R[d.k], cur = d.k === 'h' ? x : y, now = performance.now();
  const dp = cur - d.last; r.off += dp; d.v = lerp(d.v, dp / Math.max(1, now - d.t) * 1000, .5); d.last = cur; d.t = now; sfx.swish();
}
function ribbonUp() {
  const R = S.ribbons; if (!R.drag) return; const d = R.drag, r = R[d.k], dim = d.k === 'h' ? W : H; r.drag = false;
  if (Math.abs(r.off) < 8) { r.off = 0; flyRibbon(d.k, Math.sign(d.start - (d.k === 'h' ? bowPt().x : bowPt().y)) || 1); } // a simple tap sends it flying
  else if (Math.abs(r.off) > dim * .1 || Math.abs(d.v) > 900) { r.flying = true; r.vel = Math.sign(r.off || d.v) * Math.max(1100, Math.abs(d.v)); sfx.tear(); } else r.vel = 0;
  R.drag = null;
}

/* ───────────────────────── pinch with your hand (studio) ───────────────────────── */
const curEls = [];
function closeCursors() { curEls.forEach(e => e.remove()); curEls.length = 0; document.querySelectorAll('.prop.hover').forEach(e => e.classList.remove('hover')); S.pinch.forEach(p => p && p.ghost && p.ghost.remove()); S.pinch = []; }
function updateStudioHands() {
  if (S.stage !== 'studio') { if (curEls.length) closeCursors(); return; }
  document.querySelectorAll('.prop.hover').forEach(e => e.classList.remove('hover'));
  while (curEls.length > S.hands.length) curEls.pop().remove();
  S.hands.forEach((h, i) => {
    if (!curEls[i]) { const c = document.createElement('div'); c.className = 'cursor'; document.body.appendChild(c); curEls[i] = c; }
    const a = h.pts[8], b = h.pts[4], d = Math.hypot(a.x - b.x, a.y - b.y), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
    const st = S.pinch[i] || (S.pinch[i] = {});
    const was = !!h.pinching; h.pinching = was ? d < h.size * (st.drag ? 1.2 : .5) : d < h.size * .34; // holding a placed sticker: stay 'held' while you spread to zoom, open wide to let go
    const el = curEls[i]; el.style.left = x + 'px'; el.style.top = y + 'px'; el.classList.toggle('pinch', h.pinching); el.classList.toggle('zoom', !!st.drag);
    if (h.pinching && !was) { // grab a sticker from the panel, or a placed one off your face
      const under = document.elementFromPoint(x, y)?.closest?.('.prop');
      if (under) { const def = PROPS.find(p => p.id === under.dataset.id); const g = document.createElement('img'); g.src = propInfo[def.id].thumb; g.className = 'ghostprop'; document.body.appendChild(g); st.def = def; st.ghost = g; sfx.tick(); }
      else { const p = hitProp(x, y); if (p) { const f = faceFrame(), l = screenToFace(x, y, f); st.drag = { p, dx: p.x - l.x, dy: p.y - l.y, d0: d, w0: p.w }; selectProp(p); if (!S.zoomTold) { S.zoomTold = true; toast('now spread your index + thumb apart to zoom in \u2728', 3200); } } }
    }
    if (h.pinching) {
      if (st.ghost) { st.ghost.style.left = x + 'px'; st.ghost.style.top = y + 'px'; }
      if (st.drag) { const f = faceFrame(), l = screenToFace(x, y, f); st.drag.p.x = l.x + st.drag.dx; st.drag.p.y = l.y + st.drag.dy; st.drag.p.w = clamp(st.drag.w0 * (1 + (d - st.drag.d0) / (h.size * .5)), .08, 3); }
    } else if (was) { // let go
      if (st.ghost) { const r = $('studio').getBoundingClientRect(); st.ghost.remove(); if (!(x > r.left && x < r.right && y > r.top && y < r.bottom)) addProp(st.def, x, y); }
      st.ghost = null; st.def = null; st.drag = null;
    } else { const under = document.elementFromPoint(x, y)?.closest?.('.prop'); if (under) under.classList.add('hover'); }
  });
}

/* ───────────────────────── booth: timed photos ───────────────────────── */
function takeSnap() {
  render(false);
  const f = S.face || S.lastFace, ratio = 1.25;
  let cw = Math.min(W, H * ratio), ch = cw / ratio, cx = W / 2, cy = H / 2;
  if (f && !f.fake) { cw = clamp(f.s / .34, Math.min(W, H * ratio) * .55, Math.min(W, H * ratio)); ch = cw / ratio; cx = clamp(f.x, cw / 2, W - cw / 2); cy = clamp(f.y + ch * .04, ch / 2, H - ch / 2); }
  const out = document.createElement('canvas'); out.width = 800; out.height = 640; const g = out.getContext('2d');
  g.drawImage(cv, (cx - cw / 2) * DPR, (cy - ch / 2) * DPR, cw * DPR, ch * DPR, 0, 0, 800, 640);
  // direct-flash look: hot centre, lifted contrast
  const rg = g.createRadialGradient(400, 300, 40, 400, 320, 520); rg.addColorStop(0, 'rgba(255,255,255,.22)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.save(); g.globalCompositeOperation = 'screen'; g.fillStyle = rg; g.fillRect(0, 0, 800, 640); g.restore();
  g.save(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = .35; g.drawImage(out, 0, 0); g.restore();
  return out.toDataURL('image/jpeg', .9);
}
// every photo goes to the gift wall the moment it is taken, so the host sees it live
function uploadShot(i, url) { fetch('/api/shot', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sid: S.sid, i, image: url, pose: S.poses[i], mode: S.mode, filter: S.filter, visit: S.visit }) }).catch(() => { }); }
async function runBooth() {
  if (S.busy) return; S.busy = true; unlock();
  const n = S.mode === 'van' ? 3 : 4; S.frames = []; S.sel = null; $('ctrl').classList.add('hidden');
  S.poses = [...POSES].sort(() => Math.random() - .5).slice(0, n); S.sid = uid();
  S.panelOpen = false; $('studio').classList.add('hidden'); setHint(null); closeCursors(); S.stage = 'booth';
  const film = $('film'); film.innerHTML = ''; film.classList.remove('hidden'); for (let i = 0; i < n; i++) film.insertAdjacentHTML('beforeend', '<div class="f ph"></div>');
  await wait(500);
  for (let i = 0; i < n; i++) {
    const pt = $('poseText'); pt.classList.remove('hidden'); pt.style.animation = 'none'; void pt.offsetWidth; pt.style.animation = ''; pt.innerHTML = `<small>pose ${i + 1} of ${n}</small><b>${S.poses[i]}</b>`; sfx.go();
    await wait(1500); pt.classList.add('hidden');
    const c = $('countdown'); c.classList.remove('hidden');
    for (let k = 3; k >= 1; k--) { c.innerHTML = `<b>${k}</b>`; sfx.beep(); await wait(900); }
    c.classList.add('hidden'); sfx.shutter(); const fl = $('flash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
    const url = takeSnap(); S.frames.push(url); uploadShot(i, url);
    film.children[i].classList.remove('ph'); film.children[i].style.backgroundImage = `url(${url})`;
    confetti(W / 2, H * .6, 14, 1.6); await wait(900);
  }
  $('poseText').classList.add('hidden'); film.classList.add('hidden'); S.busy = false; await finishStrip();
}
$('startBooth').onclick = runBooth;
const THEME = { booth: 'film', noir: 'film', cozy: 'film', rosy: 'card', flash: 'card', none: 'card' };
async function finishStrip() {
  S.stage = 'result'; const van = S.mode === 'van', theme = THEME[S.filter] || 'card';
  $('stripModal').classList.remove('hidden', 'fade'); $('after').classList.add('hidden'); $('vanBox').classList.add('hidden'); $('nameIn').value = ''; $('saved').textContent = '';
  const img = $('stripImg'); img.classList.remove('printing'); document.querySelector('.stripwrap').classList.toggle('wide', van);
  const url = await buildStrip({ frames: S.frames, poses: S.poses, theme, withVan: van, vanFrames: [] });
  img.onload = () => {
    const dur = clamp(img.naturalHeight / 700 * 1.2, 3.5, 7); img.style.setProperty('--pt', dur + 's'); void img.offsetWidth; img.classList.add('printing');
    let k = 0; const iv = setInterval(() => { sfx.tick(); if (++k > dur * 15) clearInterval(iv); }, 66);
    setTimeout(() => { $('after').classList.remove('hidden'); sfx.chime(); confetti(W / 2, H * .3, 40, 1.4); }, dur * 1000 + 200);
  };
  img.src = url; $('dl').href = url;
  // auto-save: there is no save button to press
  try {
    const r = await fetch('/api/strip', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: S.sid, image: url, mode: S.mode, poses: S.poses, filter: S.filter, theme, visit: S.visit, message: $('rbig').textContent }) });
    if (!r.ok) throw 0; const { id } = await r.json(); S.stripId = id; $('saved').textContent = 'saved to the gift wall \u2713';
    if (van) { const link = location.origin + '/s/' + id; $('vanLink').value = link; $('vanBox').classList.remove('hidden'); const ids = JSON.parse(localStorage.getItem('gb_van') || '[]'); ids.push(id); localStorage.setItem('gb_van', JSON.stringify(ids.slice(-10))); }
  } catch { $('saved').textContent = 'couldn\u2019t reach the gift wall, but you can still save your strip'; }
}
$('nameIn').addEventListener('change', () => { if (S.stripId) fetch('/api/strip/name', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: S.stripId, name: $('nameIn').value }) }).then(() => toast('signed \u2713')).catch(() => { }); });
$('copyLink').onclick = () => { $('vanLink').select(); navigator.clipboard?.writeText($('vanLink').value).then(() => toast('link copied'), () => document.execCommand('copy')); };

/* ───────────────────────── render + loop ───────────────────────── */
function drawCamera() {
  if (S.camOK && !S.fakeCam && vid.readyState >= 2) { ctx.save(); ctx.translate(V.ox + V.dw, V.oy); ctx.scale(-1, 1); ctx.drawImage(vid, 0, 0, V.dw, V.dh); ctx.restore(); return; }
  const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#e8d3c4'); g.addColorStop(1, '#c9a99b'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (S.fakeCam) { ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.ellipse(W / 2, H * .42, Math.min(W, H) * .2, Math.min(W, H) * .26, 0, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(90,31,43,.5)'; ctx.beginPath(); ctx.arc(W / 2 - Math.min(W, H) * .07, H * .4, 8, 0, TAU); ctx.arc(W / 2 + Math.min(W, H) * .07, H * .4, 8, 0, TAU); ctx.fill(); }
}
function render(ui = true) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
  drawCamera();
  const graded = S.stage === 'reveal' || S.stage === 'studio' || S.stage === 'booth' || S.stage === 'result', mono = S.filter === 'booth' || S.filter === 'noir';
  if (graded && !mono) applyFilter(ctx, W, H, S.filter, !ui);
  if (graded) drawProps(ui);
  if (graded && mono) applyFilter(ctx, W, H, S.filter, !ui);
  if (!graded) for (let i = S.layers.length - 1; i >= 0; i--) {
    const L = S.layers[i]; if (L.gone) continue;
    if (L.type === 'paper') { ctx.globalAlpha = (L.alpha || 1) * L.fade; ctx.drawImage(L.canvas, 0, 0, W, H); ctx.globalAlpha = 1; } else drawBubbles(L);
  }
  if ((S.stage === 'bow' || S.stage === 'ribbons') && S.ribbons) drawRibbons();
  if (ui) drawParticles();
  if (ui && S.stage === 'layers') drawCursors();
}
function drawBubbles(L) {
  const sp = bubSprites, sz = sp.size; ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fillRect(0, 0, W, H);
  for (const b of L.bubs) {
    const x = b.nx * W, y = b.ny * H;
    if (b.popped) {
      ctx.globalAlpha = .9; ctx.drawImage(sp.p[b.v], x - sz / 2, y - sz / 2, sz, sz);
      if (b.t > 0 && b.t < 1) { ctx.globalAlpha = 1 - b.t; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3 * (1 - b.t); ctx.beginPath(); ctx.arc(x, y, L.r * (1 + b.t * .9), 0, TAU); ctx.stroke(); }
      ctx.globalAlpha = 1;
    } else { const k = b.sc; ctx.drawImage(sp.n[b.v], x - sz * k / 2, y - sz * k / 2, sz * k, sz * k); }
  }
}
function drawCursors() {
  for (const h of S.hands) {
    ctx.save(); const R = clamp(h.size * .95, 52, 120), g = ctx.createRadialGradient(h.palm.x, h.palm.y, 0, h.palm.x, h.palm.y, R); g.addColorStop(0, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(h.palm.x, h.palm.y, R, 0, TAU); ctx.fill();
    for (const i of [4, 8, 12, 16, 20]) { ctx.fillStyle = i === 8 ? '#c8283a' : 'rgba(255,255,255,.95)'; ctx.shadowColor = 'rgba(90,31,43,.5)'; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(h.pts[i].x, h.pts[i].y, i === 8 ? 9 : 5.5, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
  if (S.touch.down) { ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.beginPath(); ctx.arc(S.touch.x, S.touch.y, 28, 0, TAU); ctx.fill(); }
}
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - lastT) / 1000); lastT = now;
  runDetection(); updateMic();
  if (S.stage === 'bow' || S.stage === 'ribbons') { buildPointers(); updateRibbons(dt); }
  if (S.stage === 'layers') { buildPointers(); updateLayers(dt); }
  if (S.autoBow && (S.stage === 'reveal' || S.stage === 'studio') && faceFrame()) { S.autoBow = false; addProp(PROPS.find(p => p.id === 'gbow'), null, null, true); }
  updateStudioHands(); updateParticles(dt);
  if (S.stage !== 'booth' && Math.random() < dt * (S.stage === 'layers' ? 3 : 6)) spawn({ x: rand(W), y: -10, vx: rand(-20, 20), vy: rand(50, 120), s: rand(6, 16), shape: pick(['circle', 'flake', 'flake', 'spark']), col: '#fffaf0', life: 7, g: 0, sway: 30, a: .9 });
  render(true); requestAnimationFrame(frame);
}

/* ───────────────────────── boot ───────────────────────── */
function makeLights() {
  const L = document.createElement('div'); L.id = 'lights'; const n = Math.ceil(innerWidth / 46), cols = ['#e8283a', '#2fa36b', '#f6c84f', '#fff4d6', '#ff8fb0'];
  L.innerHTML = '<svg viewBox="0 0 100 10" preserveAspectRatio="none"><path d="M0 0 Q50 14 100 0" fill="none" stroke="#2a3a2f" stroke-width=".5" vector-effect="non-scaling-stroke"/></svg>' + Array.from({ length: n }, (_, i) => { const t = (i + .5) / n, y = 4 * 2 * t * (1 - t) * 14 / 2 * .93; return `<i style="left:${(t * 100).toFixed(2)}%;top:${(y * 1).toFixed(1)}px;--c:${cols[i % cols.length]};animation-delay:${((i * .37) % 2).toFixed(2)}s"></i>`; }).join('');
  document.body.appendChild(L);
}
async function boot() {
  makeLights();
  resize(); newRound(); S.stage = 'intro'; setHint(null);
  fetch('/api/visit', { method: 'POST' }).then(r => r.json()).then(j => S.visit = j.id).catch(() => { });
  checkVan(); loadModels(); requestAnimationFrame(frame);
  const go = () => { $('intro').classList.add('fade'); setTimeout(() => $('intro').classList.add('hidden'), 650); S.stage = 'bow'; setHint('tap the <em>bow</em> to untie it,' + POUT); };
  const tryCam = async () => {
    $('startBtn').classList.add('hidden'); $('introMsg').textContent = 'waking up the camera\u2026';
    try { await startCamera(); go(); }
    catch (e) {
      console.warn(e); const https = !navigator.mediaDevices;
      $('introMsg').innerHTML = https ? 'the camera needs a secure (https) link' : 'camera is blocked. allow it in your browser, then try again';
      $('startBtn').textContent = https ? 'continue without camera' : 'try again'; $('startBtn').classList.remove('hidden');
      $('startBtn').onclick = () => { unlock(); if (https) { S.fakeCam = true; S.camOK = true; S.modelsState = 'failed'; go(); } else tryCam(); };
    }
  };
  $('startBtn').onclick = () => { unlock(); tryCam(); };
  tryCam();
  setTimeout(() => { if (!S.camOK && $('startBtn').classList.contains('hidden')) { $('introMsg').textContent = 'tap to open the camera'; $('startBtn').classList.remove('hidden'); } }, 2500);
}
// did van finish matching an earlier request? show a link on the intro card
async function checkVan() {
  try {
    const ids = JSON.parse(localStorage.getItem('gb_van') || '[]'), seen = JSON.parse(localStorage.getItem('gb_van_seen') || '[]');
    for (const id of ids) { if (seen.includes(id)) continue; const r = await fetch('/api/strip/' + id); if (!r.ok) continue; const s = await r.json(); if (s.status === 'ready') { $('introMsg').insertAdjacentHTML('afterend', `<p><a href="/s/${id}" style="color:#c8283a;font-weight:600">van matched your poses! see your together strip</a></p>`); seen.push(id); localStorage.setItem('gb_van_seen', JSON.stringify(seen)); break; } }
  } catch { }
}
boot();
