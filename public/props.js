// Stylish photobooth props / puffy stickers, drawn as inline SVG.
// Placement is in "face space": origin = between the eyes, x along the eye line, unit = face width.
// (x,y) = default centre, w = default width (in face widths), rot = default tilt (deg), sticker = die-cut white outline.
const P = (id, label, vb, body, d = {}) => ({ id, label, vw: vb[2], vh: vb[3], x: 0, y: 0, w: 1, rot: 0, sticker: false, ...d,
  svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(' ')}">${body}</svg>` });

const gloss = (id, a = .55) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="${a}"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></linearGradient>`;
const ging = (id, c = '#d6303f') => `<pattern id="${id}" width="24" height="24" patternUnits="userSpaceOnUse"><rect width="24" height="24" fill="#fff8f0"/><rect width="12" height="24" fill="${c}" opacity=".55"/><rect width="24" height="12" fill="${c}" opacity=".55"/></pattern>`;
// big multi-loop bow, knot at (0,0)
const bow = (fill, ov, stroke) => {
  const half = `
   <path d="M-4 8 C-18 50 -44 90 -70 126 L-38 116 L-24 144 C-8 98 6 58 14 18Z" fill="${fill}"/><path d="M-4 8 C-18 50 -44 90 -70 126 L-38 116 L-24 144 C-8 98 6 58 14 18Z" fill="${ov}" opacity=".7" stroke="${stroke}" stroke-opacity=".45" stroke-width="2"/>
   <path d="M0 0 C-26 -84 -150 -84 -138 -8 C-132 52 -44 60 0 0Z" fill="${fill}"/><path d="M0 0 C-26 -84 -150 -84 -138 -8 C-132 52 -44 60 0 0Z" fill="${ov}" stroke="${stroke}" stroke-opacity=".45" stroke-width="2"/>
   <path d="M-6 -4 C-34 -60 -108 -58 -106 -10 C-104 30 -40 34 -6 -4Z" fill="#000" opacity=".14"/>
   <path d="M-16 -14 C-48 -50 -96 -42 -104 -18" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="5" stroke-linecap="round"/>`;
  return `<g>${half}</g><g transform="scale(-1 1)">${half}</g><rect x="-20" y="-28" width="40" height="52" rx="16" fill="${fill}"/><rect x="-20" y="-28" width="40" height="52" rx="16" fill="${ov}" stroke="${stroke}" stroke-opacity=".5" stroke-width="2"/><path d="M-10 -18 Q0 -8 10 -18 M-10 2 Q0 12 10 2" stroke="#000" stroke-opacity=".18" stroke-width="3" fill="none"/>`;
};
const pearls = (pts, r) => pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#pe)"/>`).join('');
const arcPts = (cx, cy, rx, ry, a0, a1, n) => Array.from({ length: n }, (_, i) => { const a = (a0 + (a1 - a0) * i / (n - 1)) * Math.PI / 180; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
const gem = (x, y, s, c = '#bfe6ff') => `<g transform="translate(${x} ${y})"><path d="M0 -${s} L${s * .8} -${s * .2} L0 ${s} L-${s * .8} -${s * .2}Z" fill="${c}" stroke="#fff" stroke-width="2"/><path d="M-${s * .8} -${s * .2} H${s * .8} M0 -${s} L-${s * .3} -${s * .2} L0 ${s} L${s * .3} -${s * .2}Z" stroke="#fff" stroke-opacity=".8" stroke-width="1.5" fill="none"/></g>`;

export const PROPS = [
  P('gbow', 'gingham bow', [-150, -90, 300, 260],
    `<defs>${ging('gb')}${gloss('gbs')}</defs>${bow('url(#gb)', 'url(#gbs)', '#8f1424')}`, { x: .34, y: -.64, w: .56, rot: -16 }),

  P('pbow', 'satin bow', [-150, -90, 300, 260],
    `<defs><linearGradient id="ps" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd1de"/><stop offset=".5" stop-color="#f48fb1"/><stop offset="1" stop-color="#e0658f"/></linearGradient>${gloss('pss', .65)}</defs>${bow('url(#ps)', 'url(#pss)', '#a83a62')}`, { x: -.34, y: -.64, w: .56, rot: 14 }),

  P('vbow', 'velvet bow', [-150, -90, 300, 260],
    `<defs><linearGradient id="vv" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b2a33"/><stop offset="1" stop-color="#0e0a0d"/></linearGradient>${gloss('vvs', .4)}</defs>${bow('url(#vv)', 'url(#vvs)', '#000')}`, { x: 0, y: -.7, w: .6, rot: 0 }),

  P('santa', 'santa hat', [0, 0, 240, 200],
    `<defs>${gloss('sh', .35)}</defs><path d="M22 160 C28 50 120 0 192 78 C176 56 128 48 106 84 C80 120 48 138 22 160Z" fill="#c8283a"/><path d="M22 160 C28 50 120 0 192 78 C210 110 206 150 206 160Z" fill="#c8283a"/><path d="M22 160 C28 50 120 0 192 78 C210 110 206 150 206 160Z" fill="url(#sh)"/>
     <path d="M70 70 q20 -26 60 -20" stroke="#fff" stroke-opacity=".3" stroke-width="6" fill="none" stroke-linecap="round"/>
     <rect x="8" y="140" width="214" height="46" rx="23" fill="#fff8ef"/><g fill="#eadcc8">${Array.from({ length: 14 }, (_, i) => `<circle cx="${22 + i * 14.5}" cy="${150 + (i % 3) * 9}" r="3"/>`).join('')}</g><circle cx="204" cy="70" r="26" fill="#fff8ef"/><g fill="#eadcc8"><circle cx="196" cy="62" r="3"/><circle cx="212" cy="76" r="3"/><circle cx="200" cy="82" r="2.5"/></g>`, { x: .06, y: -.78, w: 1.18, rot: 6 }),

  P('pearls', 'pearl band', [0, 0, 320, 120],
    `<defs><radialGradient id="pe" cx=".35" cy=".3"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#f3e6dc"/><stop offset="1" stop-color="#c9b3a6"/></radialGradient></defs>${pearls(arcPts(160, 116, 150, 100, 198, 342, 17), 11)}`, { y: -.56, w: 1.12 }),

  P('earmuffs', 'earmuffs', [0, 0, 340, 210],
    `<defs>${gloss('em', .4)}</defs><path d="M36 130 C30 -10 310 -10 304 130" fill="none" stroke="#2b2b30" stroke-width="12" stroke-linecap="round"/>
     ${[[44, 140], [296, 140]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="46" fill="#c8283a"/><circle cx="${x}" cy="${y}" r="46" fill="url(#em)"/><g fill="#ff8a96" opacity=".7">${Array.from({ length: 16 }, (_, i) => `<circle cx="${x + Math.cos(i * 1.7) * (10 + (i % 4) * 8)}" cy="${y + Math.sin(i * 1.7) * (10 + (i % 4) * 8)}" r="4"/>`).join('')}</g>`).join('')}`, { y: .04, w: 1.62 }),

  P('holly', 'holly', [0, 0, 150, 130],
    `<defs><linearGradient id="hl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3f9a64"/><stop offset="1" stop-color="#1d5a3a"/></linearGradient><radialGradient id="hb" cx=".35" cy=".3"><stop offset="0" stop-color="#ff7d86"/><stop offset="1" stop-color="#b3182c"/></radialGradient></defs>
     <g fill="url(#hl)" stroke="#16452c" stroke-width="2"><path d="M70 66 q-20 -40 -64 -32 q8 14 0 22 q12 6 6 18 q14 2 14 14 q28 8 44 -22z"/><path d="M80 66 q30 -44 66 -22 q-14 12 -4 24 q-14 6 -8 18 q-16 2 -16 16 q-34 2 -38 -36z"/></g>
     <circle cx="62" cy="86" r="15" fill="url(#hb)"/><circle cx="86" cy="94" r="15" fill="url(#hb)"/><circle cx="74" cy="72" r="15" fill="url(#hb)"/><g fill="#fff" opacity=".7"><circle cx="57" cy="81" r="4"/><circle cx="81" cy="89" r="4"/><circle cx="69" cy="67" r="4"/></g>`, { x: .52, y: -.5, w: .4, rot: 20, sticker: true }),

  P('y2k', 'Y2K shades', [0, 0, 320, 120],
    `<defs><linearGradient id="yl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9ccb" stop-opacity=".78"/><stop offset="1" stop-color="#7a5bff" stop-opacity=".82"/></linearGradient></defs>
     <circle cx="82" cy="62" r="50" fill="url(#yl)" stroke="#e6b94f" stroke-width="7"/><circle cx="238" cy="62" r="50" fill="url(#yl)" stroke="#e6b94f" stroke-width="7"/><path d="M130 52 Q160 34 190 52" stroke="#e6b94f" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M32 54 L2 44 M288 54 L318 44" stroke="#e6b94f" stroke-width="7" stroke-linecap="round"/>
     <path d="M52 40 q16 -14 36 -10" stroke="#fff" stroke-opacity=".75" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M208 40 q16 -14 36 -10" stroke="#fff" stroke-opacity=".75" stroke-width="6" fill="none" stroke-linecap="round"/>`, { y: .02, w: 1.12 }),

  P('cateye', 'cat-eye', [0, 0, 340, 120],
    `<defs>${gloss('ce', .4)}</defs><path d="M10 40 Q30 20 90 28 Q140 36 140 70 Q130 104 84 102 Q30 100 20 70Z" fill="#17131a"/><path d="M330 40 Q310 20 250 28 Q200 36 200 70 Q210 104 256 102 Q310 100 320 70Z" fill="#17131a"/>
     <path d="M10 40 Q30 20 90 28 Q140 36 140 70 Q130 104 84 102 Q30 100 20 70Z" fill="url(#ce)"/><path d="M330 40 Q310 20 250 28 Q200 36 200 70 Q210 104 256 102 Q310 100 320 70Z" fill="url(#ce)"/>
     <path d="M138 52 Q170 38 202 52" stroke="#17131a" stroke-width="9" fill="none"/><path d="M40 40 q24 -10 52 -6" stroke="#fff" stroke-opacity=".5" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M4 28 l18 14 -26 4z" fill="#17131a"/><g fill="#ffd45e"><path d="M318 30 l4 9 9 4 -9 4 -4 9 -4 -9 -9 -4 9 -4z"/></g>`, { y: .04, w: 1.15 }),

  P('y2027', '2027 specs', [0, 0, 320, 120],
    `<defs><linearGradient id="g27" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff2b0"/><stop offset=".5" stop-color="#f6c84f"/><stop offset="1" stop-color="#c98a1a"/></linearGradient></defs>
     <rect x="8" y="12" width="136" height="98" rx="38" fill="none" stroke="url(#g27)" stroke-width="12"/><rect x="176" y="12" width="136" height="98" rx="38" fill="none" stroke="url(#g27)" stroke-width="12"/><path d="M144 48 Q160 36 176 48" stroke="url(#g27)" stroke-width="10" fill="none"/>
     <rect x="14" y="18" width="124" height="86" rx="32" fill="#fff" opacity=".12"/><rect x="182" y="18" width="124" height="86" rx="32" fill="#fff" opacity=".12"/>
     <text x="76" y="82" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="56" fill="url(#g27)" stroke="#9a6410" stroke-width="1.5">20</text><text x="244" y="82" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="56" fill="url(#g27)" stroke="#9a6410" stroke-width="1.5">27</text>`, { y: .03, w: 1.2 }),

  P('gems', 'face gems', [0, 0, 320, 90],
    `${gem(28, 30, 11)}${gem(52, 54, 8, '#ffc9e0')}${gem(18, 62, 6)}${gem(292, 30, 11)}${gem(268, 54, 8, '#ffc9e0')}${gem(302, 62, 6)}${gem(160, 14, 6, '#fff3b0')}`, { y: .3, w: 1.08 }),

  P('freckles', 'freckles', [0, 0, 320, 70],
    `<g fill="#b9714f" opacity=".7">${Array.from({ length: 22 }, (_, i) => { const l = i < 11, k = i % 11; return `<circle cx="${l ? 50 + (k % 4) * 22 + (k > 7 ? 10 : 0) : 270 - (k % 4) * 22 - (k > 7 ? 10 : 0)}" cy="${18 + Math.floor(k / 4) * 18 + (k % 2) * 4}" r="${2.4 + (k % 3) * .6}"/>`; }).join('')}</g>`, { y: .24, w: 1.0 }),

  P('blush', 'blush', [0, 0, 320, 70],
    `<defs><radialGradient id="bl"><stop offset="0" stop-color="#ff6f98" stop-opacity=".7"/><stop offset="1" stop-color="#ff6f98" stop-opacity="0"/></radialGradient></defs><ellipse cx="55" cy="36" rx="55" ry="30" fill="url(#bl)"/><ellipse cx="265" cy="36" rx="55" ry="30" fill="url(#bl)"/>`, { y: .36, w: 1.04 }),

  P('starcheek', 'glitter star', [0, 0, 120, 120],
    `<defs><linearGradient id="sg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6c0"/><stop offset="1" stop-color="#f0b429"/></linearGradient></defs><path d="M60 8 L74 46 L114 52 L82 76 L92 114 L60 92 L28 114 L38 76 L6 52 L46 46Z" fill="url(#sg)" stroke="#d99416" stroke-width="3" stroke-linejoin="round"/><path d="M60 24 L68 48 L60 56Z" fill="#fff" opacity=".6"/>`, { x: .4, y: .3, w: .2, rot: 10, sticker: true }),

  P('candy', 'candy cane', [0, 0, 100, 150],
    `<path d="M62 140 V54 C62 22 22 20 22 52" fill="none" stroke="#fff" stroke-width="22" stroke-linecap="round"/><path d="M62 140 V54 C62 22 22 20 22 52" fill="none" stroke="#c8283a" stroke-width="22" stroke-linecap="round" stroke-dasharray="14 14"/><path d="M52 130 V54 C52 30 32 28 30 50" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="4" stroke-linecap="round"/>`, { x: -.58, y: .4, w: .2, rot: -20, sticker: true }),

  P('ginger', 'gingerbread', [0, 0, 130, 150],
    `<defs><radialGradient id="gi" cx=".4" cy=".3"><stop offset="0" stop-color="#e2a468"/><stop offset="1" stop-color="#a8642f"/></radialGradient></defs>
     <path d="M65 12 C88 12 92 36 84 50 C100 46 120 50 122 66 C124 80 106 84 96 84 C104 100 116 116 108 134 C100 146 82 138 74 124 C70 116 60 116 56 124 C48 138 30 146 22 134 C14 116 26 100 34 84 C24 84 6 80 8 66 C10 50 30 46 46 50 C38 36 42 12 65 12Z" fill="url(#gi)" stroke="#8a4f22" stroke-width="3"/>
     <path d="M26 66 q22 12 40 0 q20 12 38 0" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="56" cy="30" r="4" fill="#3b2418"/><circle cx="76" cy="30" r="4" fill="#3b2418"/><path d="M56 42 q10 8 20 0" stroke="#3b2418" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="65" cy="88" r="6" fill="#c8283a"/><circle cx="65" cy="106" r="6" fill="#2f8f5a"/><path d="M30 112 q8 8 16 0 M84 112 q8 8 16 0" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>`, { x: -.62, y: -.1, w: .3, rot: -12, sticker: true }),

  P('snowman', 'snowman', [0, 0, 120, 170],
    `<defs><radialGradient id="sn" cx=".35" cy=".3"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#cfdcec"/></radialGradient></defs>
     <circle cx="60" cy="116" r="46" fill="url(#sn)" stroke="#a7b8cf" stroke-width="2"/><circle cx="60" cy="58" r="34" fill="url(#sn)" stroke="#a7b8cf" stroke-width="2"/>
     <path d="M36 36 L84 36 L78 12 L42 12Z" fill="#c8283a"/><rect x="30" y="32" width="60" height="10" rx="5" fill="#2f2f36"/><path d="M40 12 Q60 2 80 12Z" fill="#2f2f36"/>
     <circle cx="49" cy="54" r="4" fill="#222"/><circle cx="71" cy="54" r="4" fill="#222"/><path d="M60 62 L84 68 L60 72Z" fill="#ff8a3c"/><path d="M38 86 Q60 100 82 86 L82 96 Q60 110 38 96Z" fill="#c8283a"/><circle cx="60" cy="118" r="4" fill="#222"/><circle cx="60" cy="134" r="4" fill="#222"/>`, { x: .64, y: -.05, w: .28, rot: 10, sticker: true }),

  P('ornament', 'ornament', [0, 0, 110, 130],
    `<defs><radialGradient id="or" cx=".35" cy=".3"><stop offset="0" stop-color="#ff8c95"/><stop offset="1" stop-color="#a8121f"/></radialGradient></defs><rect x="44" y="6" width="22" height="18" rx="4" fill="#e6b94f"/><circle cx="55" cy="74" r="44" fill="url(#or)"/><path d="M14 66 Q55 90 96 66" stroke="#fff" stroke-width="7" fill="none" opacity=".9"/><path d="M14 82 Q55 106 96 82" stroke="#e6b94f" stroke-width="4" fill="none"/><ellipse cx="38" cy="50" rx="10" ry="6" fill="#fff" opacity=".6" transform="rotate(-30 38 50)"/>`, { x: -.5, y: .62, w: .2, rot: -8, sticker: true }),

  P('giftbox', 'tiny gift', [0, 0, 130, 130],
    `<defs>${ging('gg')}</defs><rect x="12" y="52" width="106" height="72" rx="8" fill="url(#gg)" stroke="#8f1424" stroke-opacity=".4" stroke-width="2"/><rect x="6" y="36" width="118" height="26" rx="8" fill="#c8283a"/><rect x="56" y="36" width="18" height="88" fill="#fff8f0" opacity=".9"/><path d="M65 36 C42 -4 12 10 36 32Z M65 36 C88 -4 118 10 94 32Z" fill="#fff8f0" stroke="#e6d8c6" stroke-width="2"/>`, { x: .56, y: .72, w: .26, rot: 10, sticker: true }),

  P('tree', 'tree', [0, 0, 120, 160],
    `<defs><linearGradient id="tr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4fae76"/><stop offset="1" stop-color="#1d6a43"/></linearGradient></defs><rect x="50" y="130" width="20" height="24" rx="3" fill="#8a5a33"/><path d="M60 18 L96 66 H78 L108 106 H12 L42 66 H24Z" fill="url(#tr)" stroke="#16573a" stroke-width="3" stroke-linejoin="round"/><path d="M60 0 l6 14 15 2 -11 10 3 15 -13 -8 -13 8 3 -15 -11 -10 15 -2z" fill="#f6c84f" stroke="#d99416" stroke-width="2"/><circle cx="48" cy="80" r="5" fill="#c8283a"/><circle cx="72" cy="94" r="5" fill="#f6c84f"/><circle cx="58" cy="56" r="4" fill="#c8283a"/>`, { x: -.66, y: .36, w: .26, rot: -6, sticker: true }),

  P('antlers', 'reindeer antlers', [0, 0, 320, 190],
    `<defs>${gloss('an', .3)}</defs>${[0, 1].map(m => `<g transform="${m ? 'translate(320 0) scale(-1 1)' : ''}"><path d="M96 176 C88 120 70 92 44 56 M80 120 C60 118 40 104 30 80 M66 92 C84 84 94 68 94 44" fill="none" stroke="#7a4a2a" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/><path d="M96 176 C88 120 70 92 44 56 M80 120 C60 118 40 104 30 80 M66 92 C84 84 94 68 94 44" fill="none" stroke="#b07a4c" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity=".8"/></g>`).join('')}<path d="M40 178 C110 150 210 150 280 178" fill="none" stroke="#c8283a" stroke-width="12" stroke-linecap="round"/><circle cx="160" cy="160" r="0" fill="none"/><g fill="#2f7a4d"><circle cx="118" cy="164" r="9"/><circle cx="202" cy="164" r="9"/></g><g fill="#c8283a"><circle cx="128" cy="170" r="5"/><circle cx="192" cy="170" r="5"/></g>`, { x: 0, y: -.66, w: 1.2, rot: 0, sticker: true }),

  P('rednose', 'rudolph nose', [0, 0, 100, 100],
    `<defs><radialGradient id="rn" cx=".35" cy=".3"><stop offset="0" stop-color="#ffb0a8"/><stop offset=".35" stop-color="#e8283a"/><stop offset="1" stop-color="#8f1424"/></radialGradient></defs><circle cx="50" cy="50" r="42" fill="url(#rn)"/><ellipse cx="36" cy="32" rx="14" ry="8" fill="#fff" opacity=".7" transform="rotate(-30 36 32)"/>`, { x: 0, y: .36, w: .2, rot: 0, sticker: true }),

  P('halo', 'halo', [0, 0, 220, 70],
    `<defs><linearGradient id="ha" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f6c84f"/><stop offset=".5" stop-color="#fff2b0"/><stop offset="1" stop-color="#f6c84f"/></linearGradient></defs><ellipse cx="110" cy="38" rx="92" ry="20" fill="none" stroke="url(#ha)" stroke-width="10"/><g fill="#fff6c0"><path d="M24 8 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3z"/><path d="M200 12 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2z"/></g>`, { y: -.98, w: .7 }),

  P('sparkles', 'sparkles', [0, 0, 300, 110],
    `<g fill="#fff6c0" stroke="#f0b429" stroke-width="2" stroke-linejoin="round">${[[40, 60, 30], [96, 26, 16], [250, 50, 26], [206, 22, 14], [150, 84, 12]].map(([x, y, s]) => `<path d="M${x} ${y - s} L${x + s * .26} ${y - s * .26} L${x + s} ${y} L${x + s * .26} ${y + s * .26} L${x} ${y + s} L${x - s * .26} ${y + s * .26} L${x - s} ${y} L${x - s * .26} ${y - s * .26}Z"/>`).join('')}</g>`, { y: -.62, w: 1.25 }),
];

// ── rendered images (with die-cut sticker outline where wanted) ──
export const propInfo = {};
const SC = 2, PAD = 12;
function render(p) {
  return new Promise(res => {
    const im = new Image(), bw = Math.round(p.vw * SC), bh = Math.round(p.vh * SC);
    im.onload = () => {
      if (!p.sticker) { const c = document.createElement('canvas'); c.width = bw; c.height = bh; c.getContext('2d').drawImage(im, 0, 0, bw, bh); propInfo[p.id] = { img: c, kx: 1, ky: 1, thumb: c.toDataURL() }; return res(); }
      const w = bw + PAD * 2, h = bh + PAD * 2, sil = document.createElement('canvas'); sil.width = w; sil.height = h; const g = sil.getContext('2d');
      for (let a = 0; a < 24; a++) g.drawImage(im, PAD + Math.cos(a / 24 * Math.PI * 2) * PAD * .85, PAD + Math.sin(a / 24 * Math.PI * 2) * PAD * .85, bw, bh);
      g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fffdf8'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
      g.drawImage(im, PAD, PAD, bw, bh);
      propInfo[p.id] = { img: sil, kx: w / bw, ky: h / bh, thumb: sil.toDataURL() }; res();
    };
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(p.svg);
  });
}
export const loadProps = () => Promise.all(PROPS.map(render));
