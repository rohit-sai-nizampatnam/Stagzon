// STAG ERP — Node.js API + static React host (single process for Hostinger Node.js apps)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { config } from './lib/config.js';
import { Router, HttpError, readBody, send } from './lib/router.js';
import { verifyToken } from './lib/auth.js';
import { loadAll, db, flushAll, tenantExists } from './lib/db.js';
import core from './routes/core.js';
import people from './routes/people.js';
import academics from './routes/academics.js';
import exams from './routes/exams.js';
import finance from './routes/finance.js';
import campus from './routes/campus.js';
import insights from './routes/insights.js';

loadAll();
config.warnings.forEach((w) => console.warn('[config]', w));

const router = new Router();
[core, people, academics, exams, finance, campus, insights].forEach((m) => m(router));

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain', '.woff2': 'font/woff2' };

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(self), microphone=()',
};

function serveStatic(req, res, pathname) {
  const dist = config.clientDist;
  if (!fs.existsSync(path.join(dist, 'index.html'))) {
    // Fallback page if the React build is missing (e.g. build step skipped)
    res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end('<h1>STAG ERP</h1><p>The web app build was not found. Run <code>npm run build</code>. The API is running at <a href="/api/health">/api/health</a>.</p>');
  }
  let file = path.normalize(path.join(dist, decodeURIComponent(pathname)));
  if (!file.startsWith(dist)) { res.writeHead(403); return res.end(); }
  let isIndex = false;
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) { file = path.join(dist, 'index.html'); isIndex = true; } // SPA fallback
  const ext = path.extname(file);
  const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', ...SECURITY_HEADERS, 'Cache-Control': isIndex || ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable' };
  const raw = fs.readFileSync(file);
  if (/gzip/.test(req.headers['accept-encoding'] || '') && /text|javascript|json|svg/.test(headers['Content-Type']) && raw.length > 1024) {
    res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' });
    return res.end(zlib.gzipSync(raw));
  }
  res.writeHead(200, headers);
  res.end(raw);
}

const server = http.createServer(async (req, res) => {
  const started = Date.now();
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;

  if (config.corsOrigin) {
    res.setHeader('Access-Control-Allow-Origin', config.corsOrigin);
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  }

  if (!pathname.startsWith('/api/')) {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    return serveStatic(req, res, pathname);
  }

  try {
    const m = router.match(req.method, pathname);
    if (!m) throw new HttpError(404, `No API route ${req.method} ${pathname}`);
    const ctx = { req, res, params: m.params, query: Object.fromEntries(url.searchParams), ip: (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim() };
    ctx.body = ['POST', 'PUT'].includes(req.method) ? await readBody(req) : {};
    if (!m.route.public) {
      const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      const payload = verifyToken(token);
      if (!tenantExists(payload.tenant)) throw new HttpError(401, 'Institution no longer exists');
      ctx.tenant = payload.tenant;
      ctx.d = db(payload.tenant);
      ctx.user = ctx.d.users.find((u) => u.id === payload.sub);
      if (!ctx.user || !ctx.user.active) throw new HttpError(401, 'Account disabled or removed — sign in again');
    }
    let out;
    for (const h of m.route.handlers) out = await h(ctx);
    if (ctx.raw) {
      res.writeHead(200, { 'Content-Type': ctx.raw.type, 'Content-Disposition': `attachment; filename="${ctx.raw.filename}"`, ...SECURITY_HEADERS });
      return res.end(ctx.raw.body);
    }
    send(res, 200, out ?? { ok: true }, { 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error('[api]', req.method, pathname, e);
    send(res, status, { error: status === 500 ? 'Something went wrong on the server. The error was logged; please retry.' : e.message, details: e.details }, SECURITY_HEADERS);
  } finally {
    if (process.env.LOG_REQUESTS) console.log(req.method, pathname, res.statusCode, `${Date.now() - started}ms`);
  }
});

server.requestTimeout = 30000;
server.listen(config.port, () => console.log(`STAG ERP running on http://localhost:${config.port}`));

function shutdown(sig) {
  console.log(`${sig} received — saving data and shutting down`);
  flushAll();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('uncaughtException', (e) => { console.error('[fatal]', e); flushAll(); });
process.on('unhandledRejection', (e) => console.error('[unhandled]', e));
