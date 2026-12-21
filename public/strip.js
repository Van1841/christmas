// Builds the photobooth strip image. Used by the booth and by the admin page ("together with van" strips).
export const FW = 520, FH = 416; // 5:4 frames

const loadImg = src => new Promise(r => { if (!src) return r(null); if (src instanceof HTMLImageElement || src instanceof HTMLCanvasElement) return r(src); const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
function cover(g, im, x, y, w, h) {
  const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, s = Math.max(w / iw, h / ih), dw = iw * s, dh = ih * s;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); g.restore();
}
function gingham(color = '#c8283a', size = 28, a = .5) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  g.fillStyle = '#fffaf2'; g.fillRect(0, 0, size, size); g.fillStyle = color; g.globalAlpha = a; g.fillRect(0, 0, size / 2, size); g.fillRect(0, 0, size, size / 2); return c;
}
function heart(g, x, y, s) { g.beginPath(); g.moveTo(x, y + s * .9); g.bezierCurveTo(x - s * 1.4, y - s * .1, x - s * .6, y - s * 1.1, x, y - s * .35); g.bezierCurveTo(x + s * .6, y - s * 1.1, x + s * 1.4, y - s * .1, x, y + s * .9); g.fill(); }
function star(g, x, y, s, n = 4, inner = .28) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const r = i % 2 ? s * inner : s, a = i * Math.PI / n - Math.PI / 2; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.fill(); }

// o: { frames:[url], vanFrames:[url|null], poses:[str], theme:'film'|'card', withVan:bool, date:str }
export async function buildStrip(o) {
  try { await Promise.all([document.fonts.load('48px Yellowtail'), document.fonts.load('italic 24px Fraunces'), document.fonts.load('500 20px Fraunces')]); } catch { }
  const mine = await Promise.all(o.frames.map(loadImg)), van = o.withVan ? await Promise.all((o.vanFrames || []).map(loadImg)) : [];
  const n = mine.length, cols = o.withVan ? 2 : 1, film = o.theme === 'film';
  const M = film ? 70 : 64, colGap = 36, GAP = film ? 30 : 34, TOP = o.withVan ? 170 : 130, BOT = 230;
  const SW = M * 2 + cols * FW + (cols - 1) * colGap, SH = TOP + n * FH + (n - 1) * GAP + BOT;
  const c = document.createElement('canvas'); c.width = SW; c.height = SH; const g = c.getContext('2d');
  const date = o.date || new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  const d = new Date(); const stamp = `'${String(d.getFullYear()).slice(2)}  ${String(d.getMonth() + 1).padStart(2, '0')}  ${String(d.getDate()).padStart(2, '0')}`;
  const colX = i => M + i * (FW + colGap);

  if (film) {
    g.fillStyle = '#231510'; g.fillRect(0, 0, SW, SH);
    const lg = g.createLinearGradient(0, 0, SW, 0); lg.addColorStop(0, 'rgba(255,170,90,.08)'); lg.addColorStop(.5, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(255,170,90,.08)'); g.fillStyle = lg; g.fillRect(0, 0, SW, SH);
    g.fillStyle = '#f1e2c9'; for (let y = 22; y < SH - 20; y += 54) { for (const x of [16, SW - 16 - 26]) { g.beginPath(); g.roundRect(x, y, 26, 32, 7); g.fill(); } }
    g.fillStyle = '#ff9a3c'; g.font = '500 20px Fraunces, serif'; g.textAlign = 'left';
    g.fillStyle = '#ffd7a0'; g.font = '40px Yellowtail, cursive'; g.textAlign = 'center';
    if (o.withVan) { g.fillText('you', colX(0) + FW / 2, 78); g.fillText('van', colX(1) + FW / 2, 78); g.font = 'italic 20px Fraunces, serif'; g.fillStyle = '#ff9a3c'; g.fillText('same poses, two cities', SW / 2, 118); }
    else { g.fillText('gift booth', SW / 2, 78); g.font = 'italic 20px Fraunces, serif'; g.fillStyle = '#ff9a3c'; g.fillText('ho ho ho \u2022 new year edition', SW / 2, 114); }
  } else {
    g.fillStyle = g.createPattern(gingham('#c8283a', 30, .55), 'repeat'); g.fillRect(0, 0, SW, SH);
    g.fillStyle = '#fbf3e6'; g.fillRect(22, 22, SW - 44, SH - 44);
    g.fillStyle = '#c8283a'; g.font = '62px Yellowtail, cursive'; g.textAlign = 'center';
    if (o.withVan) { g.font = '54px Yellowtail, cursive'; g.fillText('you', colX(0) + FW / 2, 92); g.fillText('& van', colX(1) + FW / 2, 92); g.fillStyle = '#7a3a45'; g.font = 'italic 20px Fraunces, serif'; g.fillText('same poses, two cities', SW / 2, 138); }
    else g.fillText('gift booth', SW / 2, 96);
  }

  for (let i = 0; i < n; i++) {
    const y = TOP + i * (FH + GAP);
    for (let col = 0; col < cols; col++) {
      const x = colX(col), im = col === 0 ? mine[i] : van[i];
      if (!film) { g.save(); g.shadowColor = 'rgba(90,31,43,.28)'; g.shadowBlur = 16; g.shadowOffsetY = 6; g.fillStyle = '#fff'; g.fillRect(x - 10, y - 10, FW + 20, FH + 20); g.restore(); }
      if (im) cover(g, im, x, y, FW, FH);
      else {
        g.fillStyle = film ? '#3a2a22' : '#f1e6d6'; g.fillRect(x, y, FW, FH); g.save(); g.setLineDash([10, 9]); g.strokeStyle = film ? '#ff9a3c' : '#c8283a'; g.lineWidth = 3; g.strokeRect(x + 14, y + 14, FW - 28, FH - 28); g.restore();
        g.textAlign = 'center'; g.fillStyle = film ? '#ffd7a0' : '#c8283a'; g.font = '44px Yellowtail, cursive'; g.fillText('van\u2019s pose', x + FW / 2, y + FH / 2 - 6);
        g.font = 'italic 22px Fraunces, serif'; g.fillStyle = film ? '#ff9a3c' : '#7a3a45'; g.fillText(((o.poses || [])[i] || 'coming soon').replace(/[^\w\s,.'!-]/g, '').trim(), x + FW / 2, y + FH / 2 + 34);
      }
      if (film) { g.strokeStyle = '#0c0705'; g.lineWidth = 4; g.strokeRect(x, y, FW, FH); }
      else { g.save(); g.translate(x + 30, y - 6); g.rotate(-.5); g.fillStyle = g.createPattern(gingham('#c8283a', 18, .7), 'repeat'); g.globalAlpha = .85; g.fillRect(-34, -11, 68, 22); g.restore(); g.save(); g.translate(x + FW - 30, y + FH + 6); g.rotate(-.5); g.fillStyle = g.createPattern(gingham('#c8283a', 18, .7), 'repeat'); g.globalAlpha = .85; g.fillRect(-34, -11, 68, 22); g.restore(); }
    }
    if (film) { g.fillStyle = '#ff9a3c'; g.font = '500 17px Fraunces, serif'; g.textAlign = 'left'; g.fillText(`\u25B8 ${i + 1}A`, 44, y + FH + 22); g.textAlign = 'right'; g.fillText(`${i + 1}`, SW - 44, y + FH + 22); }
  }
  const by = TOP + n * FH + (n - 1) * GAP + 80;
  g.textAlign = 'center';
  if (film) {
    g.fillStyle = '#ffd7a0'; g.font = '66px Yellowtail, cursive'; g.fillText(o.withVan ? 'you\u2019re both the gift' : 'you\u2019re the gift', SW / 2, by);
    g.fillStyle = '#ff9a3c'; g.font = '500 26px "Courier New", monospace'; g.fillText(stamp, SW / 2, by + 50); g.fillStyle = '#c9a77b'; g.font = 'italic 18px Fraunces, serif'; g.fillText('merry christmas \u2022 new year 2027', SW / 2, by + 84);
  } else {
    g.fillStyle = '#c8283a'; g.font = '70px Yellowtail, cursive'; g.fillText(o.withVan ? 'you\u2019re both the gift' : 'you\u2019re the gift', SW / 2, by);
    g.fillStyle = '#7a3a45'; g.font = 'italic 22px Fraunces, serif'; g.fillText(`merry christmas \u2022 new year 2027 \u2022 ${date}`, SW / 2, by + 44);
    g.fillStyle = '#c8283a'; heart(g, SW / 2 - 70, by + 88, 9); heart(g, SW / 2, by + 88, 12); heart(g, SW / 2 + 70, by + 88, 9);
    g.fillStyle = '#e0a63a'; for (let i = 0; i < 16; i++) star(g, 50 + Math.random() * (SW - 100), by - 40 + Math.random() * 150, 4 + Math.random() * 5);
  }
  return c.toDataURL('image/jpeg', .85);
}
