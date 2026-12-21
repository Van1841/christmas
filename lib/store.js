// Storage adapters. Local: files in ./data. Cloud (Vercel): Upstash Redis for records + Vercel Blob for photos.
const fs = require('fs');
const path = require('path');

function localStore(root) {
  const IMG = path.join(root, 'strips'), DB = path.join(root, 'db.json');
  fs.mkdirSync(IMG, { recursive: true });
  let db = { visits: [], strips: [] };
  try { db = JSON.parse(fs.readFileSync(DB, 'utf8')); } catch { }
  const save = () => fs.writeFileSync(DB, JSON.stringify(db, null, 1));
  return {
    kind: 'local',
    async addVisit(id, device) { db.visits.push({ id, at: Date.now(), device, finished: false }); save(); },
    async finishVisit(id) { const v = db.visits.find(x => x.id === id); if (v) { v.finished = true; save(); } },
    async counts() { return { visits: db.visits.length, finished: db.visits.filter(v => v.finished).length }; },
    async getStrip(id) { return db.strips.find(s => s.id === id) || null; },
    async saveStrip(rec) { const i = db.strips.findIndex(s => s.id === rec.id); if (i < 0) db.strips.push(rec); else db.strips[i] = rec; save(); },
    async listStrips() { return db.strips.slice().reverse(); },
    async delStrip(id) { db.strips = db.strips.filter(s => s.id !== id); save(); for (const f of fs.readdirSync(IMG)) if (f.startsWith(id)) try { fs.unlinkSync(path.join(IMG, f)); } catch { } },
    async putImg(name, buf) { fs.writeFileSync(path.join(IMG, path.basename(name)), buf); },
    async getImg(name) { const f = path.join(IMG, path.basename(name)); return fs.existsSync(f) ? fs.readFileSync(f) : null; },
  };
}

// redis: an Upstash-style client, blob: { put, del } from @vercel/blob, get: fetch
function cloudStore(redis, blob, get = fetch) {
  const K = { visits: 'gb:visits', fin: 'gb:fin', list: 'gb:strips', strip: id => 'gb:strip:' + id, imgs: 'gb:imgs' };
  return {
    kind: 'cloud',
    async addVisit() { await redis.incr(K.visits); },
    async finishVisit(id) { await redis.sadd(K.fin, id); },
    async counts() { const [v, f] = await Promise.all([redis.get(K.visits), redis.scard(K.fin)]); return { visits: +v || 0, finished: +f || 0 }; },
    async getStrip(id) { return (await redis.get(K.strip(id))) || null; },
    async saveStrip(rec) { await redis.set(K.strip(rec.id), rec); await redis.zadd(K.list, { score: rec.at || Date.now(), member: rec.id }); },
    async listStrips() {
      const ids = await redis.zrange(K.list, 0, 299, { rev: true }); if (!ids.length) return [];
      return (await redis.mget(...ids.map(K.strip))).filter(Boolean);
    },
    async delStrip(id) {
      await redis.del(K.strip(id)); await redis.zrem(K.list, id);
      const names = (await redis.hkeys(K.imgs)).filter(n => n.startsWith(id));
      if (names.length) { const urls = await redis.hmget(K.imgs, ...names); await blob.del(Object.values(urls || {}).filter(Boolean)); await redis.hdel(K.imgs, ...names); }
    },
    async putImg(name, buf) {
      const r = await blob.put('strips/' + name, buf, { access: 'public', addRandomSuffix: false, allowOverwrite: true, contentType: 'image/jpeg', cacheControlMaxAge: 60 });
      await redis.hset(K.imgs, { [name]: r.url });
    },
    async getImg(name) {
      const url = await redis.hget(K.imgs, name); if (!url) return null;
      const r = await get(url); return r.ok ? Buffer.from(await r.arrayBuffer()) : null;
    },
  };
}

function makeStore(root) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL, token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token && process.env.BLOB_READ_WRITE_TOKEN) {
    const { Redis } = require('@upstash/redis'), blob = require('@vercel/blob');
    return cloudStore(new Redis({ url, token }), blob);
  }
  if (process.env.VERCEL) return null; // deployed but storage not connected yet
  return localStore(root);
}
module.exports = { makeStore, localStore, cloudStore };
