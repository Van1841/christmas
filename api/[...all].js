// Vercel entry: every /api/* request (and /img/* via a rewrite) lands here.
const { handle } = require('../lib/api');
module.exports = async (req, res) => { if (!(await handle(req, res))) { res.statusCode = 404; res.end('not found'); } };
