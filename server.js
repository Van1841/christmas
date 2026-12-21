// Local server: static files from /public + the shared API (lib/api.js). On Vercel, api/[...all].js is used instead.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { handle } = require('./lib/api');

const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.mp3': 'audio/mpeg' };

http.createServer(async (req, res) => {
  if (await handle(req, res)) return;
  const u = new URL(req.url, 'http://x');
  const p = u.pathname === '/' ? '/index.html' : u.pathname === '/admin' ? '/admin.html' : /^\/s\/[a-f0-9-]+$/.test(u.pathname) ? '/result.html' : u.pathname;
  const f = path.normalize(path.join(PUB, p));
  if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(f).pipe(res);
}).listen(PORT, () => {
  console.log(`\n\ud83c\udf81 giftbooth running \u2192 http://localhost:${PORT}`);
  console.log(`   admin gallery    \u2192 http://localhost:${PORT}/admin  (password asked on the page)\n`);
});
