// Photobooth-style looks, built only from canvas blend modes so they also work on Safari/iPhone.
export const FILTERS = [
  { id: 'booth', label: 'booth sepia' },
  { id: 'noir', label: 'noir' },
  { id: 'cozy', label: 'cozy film' },
  { id: 'rosy', label: 'rosy glow' },
  { id: 'flash', label: 'y2k flash' },
  { id: 'none', label: 'natural' },
];
let grain, bloom;
function makeGrain() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), id = g.createImageData(256, 256);
  for (let i = 0; i < id.data.length; i += 4) { const v = 128 + (Math.random() - .5) * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
  g.putImageData(id, 0, 0); return c;
}
// ctx is assumed to already have its DPR transform; w,h are css-pixel sizes of the area to grade.
export function applyFilter(ctx, w, h, id, still = false) {
  if (!id || id === 'none') return;
  grain ||= makeGrain();
  const cv = ctx.canvas;
  const full = (style, op, a = 1) => { ctx.save(); ctx.globalCompositeOperation = op; ctx.globalAlpha = a; ctx.fillStyle = style; ctx.fillRect(0, 0, w, h); ctx.restore(); };
  const contrast = a => { ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = a; ctx.drawImage(cv, 0, 0, cv.width, cv.height, 0, 0, w, h); ctx.restore(); };
  const vignette = a => { const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .3, w / 2, h / 2, Math.max(w, h) * .75); g.addColorStop(0, 'rgba(20,8,4,0)'); g.addColorStop(1, `rgba(20,8,4,${a})`); full(g, 'source-over'); };
  const film = a => { ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = a; ctx.fillStyle = ctx.createPattern(grain, 'repeat'); const ox = still ? 0 : Math.random() * 256, oy = still ? 0 : Math.random() * 256; ctx.translate(-ox, -oy); ctx.fillRect(0, 0, w + 256, h + 256); ctx.restore(); };
  const glow = a => {
    bloom ||= document.createElement('canvas'); const bw = Math.max(8, Math.round(w / 10)), bh = Math.max(8, Math.round(h / 10)); if (bloom.width !== bw) { bloom.width = bw; bloom.height = bh; }
    bloom.getContext('2d').drawImage(cv, 0, 0, cv.width, cv.height, 0, 0, bw, bh);
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = a; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(bloom, 0, 0, w, h); ctx.restore();
  };
  switch (id) {
    case 'booth': full('#808080', 'saturation'); full('#b98a5a', 'color', .7); contrast(.6); full('rgba(255,228,196,.08)', 'screen'); vignette(.55); film(.3); break;
    case 'noir': full('#808080', 'saturation'); contrast(.9); vignette(.6); film(.38); break;
    case 'cozy': full('#ff9a5c', 'soft-light', .5); full('rgba(20,50,90,.12)', 'lighten'); contrast(.3); vignette(.32); film(.16); break;
    case 'rosy': glow(.45); full('#ff8fb1', 'soft-light', .55); full('rgba(255,215,225,.10)', 'screen'); vignette(.12); film(.08); break;
    case 'flash': full('rgba(255,255,255,.10)', 'screen'); contrast(.7); full('#8fb4ff', 'soft-light', .2); film(.12); break;
  }
}
