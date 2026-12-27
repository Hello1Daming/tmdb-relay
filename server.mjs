// TMDB 图片反代（零依赖，Node 18+）
// 用法：部署到 Render / Railway / Koyeb / Zeabur / Fly 等任意支持 Node 的平台
// 访问：GET /t/p/<size>/<file>.jpg  ->  https://image.tmdb.org/t/p/<size>/<file>.jpg
import http from 'node:http';
import https from 'node:https';

const PORT = process.env.PORT || 3000;
const ORIGIN = 'https://image.tmdb.org';
const UPSTREAM_TIMEOUT = 30000;

// 小型内存缓存：避免同一张图反复回源（每平台实例内存有限，最多缓存 ~60MB）
const MAX_CACHE_BYTES = 60 * 1024 * 1024;
const cache = new Map();
let cacheBytes = 0;

function cacheGet(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  // LRU: 重新插入
  cache.delete(key);
  cache.set(key, hit);
  return hit;
}
function cacheSet(key, buf, type) {
  if (buf.length > 5 * 1024 * 1024) return; // 超过 5MB 不缓存
  if (cache.has(key)) {
    cacheBytes -= cache.get(key).buf.length;
    cache.delete(key);
  }
  cache.set(key, { buf, type });
  cacheBytes += buf.length;
  while (cacheBytes > MAX_CACHE_BYTES && cache.size) {
    const oldest = cache.keys().next().value;
    cacheBytes -= cache.get(oldest).buf.length;
    cache.delete(oldest);
  }
}

function fetchUpstream(path, res, redirects = 0) {
  const req = https.get(ORIGIN + path, { headers: { 'User-Agent': 'tmdb-relay/1.0' } }, (up) => {
    if ([301, 302, 307, 308].includes(up.statusCode) && up.headers.location && redirects < 3) {
      up.resume();
      const loc = new URL(up.headers.location, ORIGIN);
      return fetchUpstream(loc.pathname + loc.search, res, redirects + 1);
    }
    const chunks = [];
    up.on('data', (c) => chunks.push(c));
    up.on('end', () => {
      const buf = Buffer.concat(chunks);
      if (up.statusCode === 200) cacheSet(path, buf, up.headers['content-type'] || 'application/octet-stream');
      res.writeHead(up.statusCode || 502, {
        'Content-Type': up.headers['content-type'] || 'application/octet-stream',
        'Content-Length': buf.length,
        'Cache-Control': 'public, max-age=2592000',
        'X-Relay': 'tmdb-relay',
      });
      res.end(buf);
    });
  });
  req.setTimeout(UPSTREAM_TIMEOUT, () => req.destroy(new Error('upstream timeout')));
  req.on('error', (e) => {
    if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'text/plain' });
    res.end('relay error: ' + e.message);
  });
}

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost');
  const p = u.pathname;
  if (p === '/' || p === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('tmdb-relay ok\n');
  }
  if (!/^\/t\/p\/[A-Za-z0-9_]+\/[A-Za-z0-9._-]+$/.test(p)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    return res.end('not found');
  }
  const hit = cacheGet(p);
  if (hit) {
    res.writeHead(200, {
      'Content-Type': hit.type,
      'Content-Length': hit.buf.length,
      'Cache-Control': 'public, max-age=2592000',
      'X-Relay': 'tmdb-relay-cache',
    });
    return res.end(hit.buf);
  }
  fetchUpstream(p, res);
}).listen(PORT, () => console.log('tmdb-relay listening on ' + PORT));
