// Tiny dependency-free server: serves /public, stores photobooth strips + events, a "with van" workflow and an admin gallery.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || 'pooping';
const PUB = path.join(__dirname, 'public');
const DATA = path.join(__dirname, 'data');
const IMG = path.join(DATA, 'strips');
const DB = path.join(DATA, 'db.json');
fs.mkdirSync(IMG, { recursive: true });

let db = { visits: [], strips: [] };
try { db = JSON.parse(fs.readFileSync(DB, 'utf8')); } catch { }
const save = () => fs.writeFileSync(DB, JSON.stringify(db, null, 1));

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.mp3': 'audio/mpeg' };

function body(req, limit = 30e6) {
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
// admin password travels in a header (never in the URL), compared in constant time, with a small brute-force limiter
const fails = new Map();
const isAdmin = req => {
  const ip = req.socket.remoteAddress, f = fails.get(ip) || { n: 0, t: Date.now() };
  if (Date.now() - f.t > 60000) { f.n = 0; f.t = Date.now(); }
  if (f.n >= 8) return false;
  const a = Buffer.from(String(req.headers['x-admin-key'] || '')), b = Buffer.from(ADMIN_KEY);
  const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!ok) { f.n++; fails.set(ip, f); }
  return ok;
};
const safeId = s => String(s || '').replace(/[^a-f0-9-]/g, '');
const jpeg = s => { const m = /^data:image\/jpeg;base64,(.+)$/.exec(s || ''); return m ? Buffer.from(m[1], 'base64') : null; };
const pub = s => ({ id: s.id, name: s.name, withVan: s.withVan, status: s.status, poses: s.poses, at: s.at, nFrames: s.nFrames });

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (req.method === 'POST' && u.pathname === '/api/visit') {
      const id = crypto.randomUUID();
      db.visits.push({ id, at: Date.now(), device: device(req.headers['user-agent']), finished: false });
      save(); return json(res, 200, { id });
    }
    const uuidOk = x => /^[a-f0-9-]{36}$/.test(String(x || ''));
    // every photo is uploaded the moment it is taken, so the host sees it live in admin
    if (req.method === 'POST' && u.pathname === '/api/shot') {
      const b = JSON.parse(await body(req)); const buf = jpeg(b.image);
      if (!buf || !uuidOk(b.sid)) return json(res, 400, { error: 'bad' });
      const i = Math.max(0, Math.min(5, parseInt(b.i) || 0));
      fs.writeFileSync(path.join(IMG, `${b.sid}_f${i}.jpg`), buf);
      let r = db.strips.find(x => x.id === b.sid);
      if (!r) { r = { id: b.sid, name: 'anonymous bestie', at: Date.now(), device: device(req.headers['user-agent']), message: '', withVan: b.mode === 'van', status: 'shooting', poses: [], filter: clean(b.filter), theme: '', nFrames: 0 }; db.strips.push(r); }
      r.nFrames = Math.max(r.nFrames || 0, i + 1); r.poses[i] = clean(b.pose); r.lastShot = Date.now();
      save(); return json(res, 200, { ok: true });
    }
    // booth finished: strip auto-saved by the page (merges into the live "shooting" record if there is one)
    if (req.method === 'POST' && u.pathname === '/api/strip') {
      const b = JSON.parse(await body(req));
      const strip = jpeg(b.image); if (!strip) return json(res, 400, { error: 'bad image' });
      const id = uuidOk(b.id) ? b.id : crypto.randomUUID();
      fs.writeFileSync(path.join(IMG, id + '.jpg'), strip);
      const withVan = b.mode === 'van';
      let r = db.strips.find(x => x.id === id);
      if (!r) { r = { id, nFrames: 0 }; db.strips.push(r); }
      Object.assign(r, { name: r.name && r.name !== 'anonymous bestie' ? r.name : (clean(b.name) || 'anonymous bestie'), at: Date.now(), device: device(req.headers['user-agent']), message: clean(b.message), withVan, status: withVan ? 'pending' : 'solo', poses: (b.poses || []).slice(0, 6).map(clean), filter: clean(b.filter), theme: clean(b.theme) });
      const v = db.visits.find(x => x.id === b.visit); if (v) v.finished = true;
      save(); return json(res, 200, { id });
    }
    if (req.method === 'POST' && u.pathname === '/api/strip/name') {
      const b = JSON.parse(await body(req)); const s = db.strips.find(x => x.id === safeId(b.id));
      if (!s) return json(res, 404, { error: 'nope' }); s.name = clean(b.name) || s.name; save(); return json(res, 200, { ok: true });
    }
    let m;
    if (req.method === 'GET' && (m = /^\/api\/strip\/([a-f0-9-]+)$/.exec(u.pathname))) {
      const s = db.strips.find(x => x.id === m[1]); return s ? json(res, 200, pub(s)) : json(res, 404, { error: 'nope' });
    }
    if (u.pathname === '/api/admin') {
      if (!isAdmin(req)) return json(res, 401, { error: 'no' });
      if (req.method === 'DELETE') {
        const id = safeId(u.searchParams.get('id')); db.strips = db.strips.filter(s => s.id !== id); save();
        for (const f of fs.readdirSync(IMG)) if (f.startsWith(id)) try { fs.unlinkSync(path.join(IMG, f)); } catch { }
        return json(res, 200, { ok: true });
      }
      return json(res, 200, { visits: db.visits.length, finished: db.visits.filter(v => v.finished).length, strips: db.strips.slice().reverse() });
    }
    // admin finishes a "with van" strip: body {image: together-strip jpeg, vanFrames:[jpeg...]}
    if (req.method === 'POST' && u.pathname === '/api/admin/together') {
      if (!isAdmin(req)) return json(res, 401, { error: 'no' });
      const id = safeId(u.searchParams.get('id')), s = db.strips.find(x => x.id === id); if (!s) return json(res, 404, { error: 'nope' });
      const b = JSON.parse(await body(req)), img = jpeg(b.image); if (!img) return json(res, 400, { error: 'bad image' });
      fs.writeFileSync(path.join(IMG, id + '_together.jpg'), img);
      (b.vanFrames || []).slice(0, 6).forEach((f, i) => { const buf = jpeg(f); if (buf) fs.writeFileSync(path.join(IMG, `${id}_v${i}.jpg`), buf); });
      s.status = 'ready'; s.readyAt = Date.now(); save(); return json(res, 200, { ok: true });
    }
    // images are addressed by unguessable ids, so the user can open their own strip link
    if (u.pathname.startsWith('/img/')) {
      const f = path.join(IMG, path.basename(u.pathname));
      if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-cache' }); return fs.createReadStream(f).pipe(res);
    }
    let p = u.pathname === '/' ? '/index.html' : u.pathname === '/admin' ? '/admin.html' : /^\/s\/[a-f0-9-]+$/.test(u.pathname) ? '/result.html' : u.pathname;
    const f = path.normalize(path.join(PUB, p));
    if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(f).pipe(res);
  } catch (e) { json(res, 500, { error: String(e.message || e) }); }
});

server.listen(PORT, () => {
  console.log(`\n\ud83c\udf81 giftbooth running \u2192 http://localhost:${PORT}`);
  console.log(`   admin gallery    \u2192 http://localhost:${PORT}/admin  (password asked on the page)\n`);
});
