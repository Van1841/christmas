// Vercel entry: vercel.json rewrites every /api/* and /img/* request here (the original URL is kept in req.url).
const { handle } = require('../lib/api');
module.exports = async (req, res) => { if (!(await handle(req, res))) { res.statusCode = 404; res.end('not found'); } };
