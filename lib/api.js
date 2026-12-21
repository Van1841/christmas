// All /api/* routes + /api/img (photos). Shared by server.js (local) and api/[...all].js (Vercel).
const crypto = require('crypto');
const { makeStore } = require('./store');

const ADMIN_KEY = process.env.ADMIN_KEY || 'pooping';
const store = makeStore(require('path').join(__dirname, '..', 'data'));
const ON_VERCEL = !!process.env.VERCEL;

function body(req, limit = 4.4e6) {
  if (ON_VERCEL && req.body !== undefined) { const b = req.body; return Promise.resolve(typeof b === 'string' ? b : Buffer.isBuffer(b) ? b.toString() : JSON.stringify(b)); }
  return new Promise((res, rej) => {
    let n = 0; const chunks = [];
    req.on('data', c => { n += c.length; if (n > limit) { rej(new Error('too big')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => res(Buffer.concat(chunks).toString()));
    req.on('error', rej);
  });
}
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
const device = ua => /iPhone|iPad|Android|Mobile/i.test(ua || '') ? 'phone' : 'desktop';
const clean = s => String(s || '').replace(/[<>]/g, '').trim().slice(0, 40);
const safeId = s => String(s || '').replace(/[^a-f0-9-]/g, '');
const uuidOk = x => /^[a-f0-9-]{36}$/.test(String(x || ''));
const jpeg = s => { const m = /^data:image\/jpeg;base64,(.+)$/.exec(s || ''); return m ? Buffer.from(m[1], 'base64') : null; };
const pub = s => ({ id: s.id, name: s.name, withVan: s.withVan, status: s.status, poses: s.poses, at: s.at, nFrames: s.nFrames });

// admin password travels in a header (never in the URL), compared in constant time, with a small brute-force limiter
const fails = new Map();
const isAdmin = req => {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0].trim(), f = fails.get(ip) || { n: 0, t: Date.now() };
  if (Date.now() - f.t > 60000) { f.n = 0; f.t = Date.now(); }
  if (f.n >= 8) return false;
  const a = Buffer.from(String(req.headers['x-admin-key'] || '')), b = Buffer.from(ADMIN_KEY);
  const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!ok) { f.n++; fails.set(ip, f); }
  return ok;
};

// returns true when the request was an API/image request (and has been answered)
async function handle(req, res) {
  const u = new URL(req.url, 'http://x'), p = u.pathname;
  const isImg = p.startsWith('/img/') || p === '/api/img';
  if (!p.startsWith('/api/') && !isImg) return false;
  try {
    if (!store) { json(res, 503, { error: 'storage not connected: add Upstash Redis + Vercel Blob to this Vercel project' }); return true; }
    if (req.method === 'POST' && p === '/api/visit') {
      const id = crypto.randomUUID(); await store.addVisit(id, device(req.headers['user-agent'])); json(res, 200, { id }); return true;
    }
    // every photo is uploaded the moment it is taken, so the host sees it live in admin
    if (req.method === 'POST' && p === '/api/shot') {
      const b = JSON.parse(await body(req)), buf = jpeg(b.image);
      if (!buf || !uuidOk(b.sid)) { json(res, 400, { error: 'bad' }); return true; }
      const i = Math.max(0, Math.min(5, parseInt(b.i) || 0));
      await store.putImg(`${b.sid}_f${i}.jpg`, buf);
      let r = await store.getStrip(b.sid);
      if (!r) r = { id: b.sid, name: 'anonymous bestie', at: Date.now(), device: device(req.headers['user-agent']), message: '', withVan: b.mode === 'van', status: 'shooting', poses: [], filter: clean(b.filter), theme: '', nFrames: 0 };
      r.nFrames = Math.max(r.nFrames || 0, i + 1); r.poses[i] = clean(b.pose); r.lastShot = Date.now();
      await store.saveStrip(r); json(res, 200, { ok: true }); return true;
    }
    // booth finished: strip auto-saved by the page (merges into the live "shooting" record if there is one)
    if (req.method === 'POST' && p === '/api/strip') {
      const b = JSON.parse(await body(req)), strip = jpeg(b.image); if (!strip) { json(res, 400, { error: 'bad image' }); return true; }
      const id = uuidOk(b.id) ? b.id : crypto.randomUUID(), withVan = b.mode === 'van';
      await store.putImg(id + '.jpg', strip);
      const r = (await store.getStrip(id)) || { id, nFrames: 0 };
      Object.assign(r, { name: r.name && r.name !== 'anonymous bestie' ? r.name : (clean(b.name) || 'anonymous bestie'), at: Date.now(), device: device(req.headers['user-agent']), message: clean(b.message), withVan, status: withVan ? 'pending' : 'solo', poses: (b.poses || []).slice(0, 6).map(clean), filter: clean(b.filter), theme: clean(b.theme) });
      await store.saveStrip(r); if (b.visit) await store.finishVisit(String(b.visit)); json(res, 200, { id }); return true;
    }
    if (req.method === 'POST' && p === '/api/strip/name') {
      const b = JSON.parse(await body(req)), s = await store.getStrip(safeId(b.id));
      if (!s) { json(res, 404, { error: 'nope' }); return true; } s.name = clean(b.name) || s.name; await store.saveStrip(s); json(res, 200, { ok: true }); return true;
    }
    let m;
    if (req.method === 'GET' && (m = /^\/api\/strip\/([a-f0-9-]+)$/.exec(p))) {
      const s = await store.getStrip(m[1]); json(res, s ? 200 : 404, s ? pub(s) : { error: 'nope' }); return true;
    }
    if (p === '/api/admin') {
      if (!isAdmin(req)) { json(res, 401, { error: 'no' }); return true; }
      if (req.method === 'DELETE') { await store.delStrip(safeId(u.searchParams.get('id'))); json(res, 200, { ok: true }); return true; }
      json(res, 200, { ...(await store.counts()), strips: await store.listStrips() }); return true;
    }
    // admin finishes a "with van" strip: body {image: together-strip jpeg, vanFrames:[jpeg...]}
    if (req.method === 'POST' && p === '/api/admin/together') {
      if (!isAdmin(req)) { json(res, 401, { error: 'no' }); return true; }
      const id = safeId(u.searchParams.get('id')), s = await store.getStrip(id); if (!s) { json(res, 404, { error: 'nope' }); return true; }
      const b = JSON.parse(await body(req)), img = jpeg(b.image); if (!img) { json(res, 400, { error: 'bad image' }); return true; }
      await store.putImg(id + '_together.jpg', img);
      for (const [i, f] of (b.vanFrames || []).slice(0, 6).entries()) { const buf = jpeg(f); if (buf) await store.putImg(`${id}_v${i}.jpg`, buf); }
      s.status = 'ready'; s.readyAt = Date.now(); await store.saveStrip(s); json(res, 200, { ok: true }); return true;
    }
    // photos are addressed by unguessable ids, so the user can open their own strip link
    if (isImg) {
      const name = (p === '/api/img' ? u.searchParams.get('file') : p.slice(5)) || '';
      const buf = /^[a-f0-9-]+(_[a-z0-9]+)?\.jpg$/.test(name) ? await store.getImg(name) : null;
      if (!buf) { res.writeHead(404); res.end(); return true; }
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-cache' }); res.end(buf); return true;
    }
    json(res, 404, { error: 'not found' }); return true;
  } catch (e) { json(res, 500, { error: String(e.message || e) }); return true; }
}
module.exports = { handle };
