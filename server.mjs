import http from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import { dirname, extname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isIP } from 'node:net';

const HERE = dirname(fileURLToPath(import.meta.url));
const MAX_BODY_BYTES = 16 * 1024 * 1024;
const MAX_RESPONSE_BYTES = 16 * 1024 * 1024;
const MODEL_TIMEOUT_MS = 180_000;
const ROUTES = new Map([
  ['/api/tags', 'GET'],
  ['/api/chat', 'POST'],
  ['/v1/models', 'GET'],
  ['/v1/chat/completions', 'POST'],
]);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(res, status, value) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

function inside(directory, file) {
  const path = relative(directory, file);
  return path !== '..' && !path.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`) && !isAbsolute(path);
}

function allowedHostname(hostname) {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || host === '::1') return true;
  if (isIP(host) !== 4) return false;
  const octets = host.split('.').map(Number);
  return octets[0] === 127 || octets[0] === 10 ||
    (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
    (octets[0] === 192 && octets[1] === 168);
}

function upstreamUrl(endpoint, path, method) {
  if (typeof endpoint !== 'string' || typeof path !== 'string' || ROUTES.get(path) !== method) {
    throw new RequestError(400, 'Choose a supported local model API and request method.');
  }
  let url;
  try { url = new URL(endpoint); } catch { throw new RequestError(400, 'The model endpoint must be a valid HTTP URL.'); }
  if (!['http:', 'https:'].includes(url.protocol) || !allowedHostname(url.hostname)) {
    throw new RequestError(400, 'The model endpoint must use HTTP or HTTPS on localhost or a private LAN IP address.');
  }
  if (url.username || url.password || url.search || url.hash || !['', '/', '/v1', '/v1/'].includes(url.pathname)) {
    throw new RequestError(400, 'Use only the model server address, optionally ending in /v1.');
  }
  // Resolve localhost ourselves, so a DNS or hosts override cannot redirect the proxy.
  if (url.hostname.toLowerCase() === 'localhost') url.hostname = '127.0.0.1';
  url.pathname = path;
  return url;
}

function checkOrigin(req, server) {
  const port = server.address()?.port;
  const hosts = new Set([`localhost:${port}`, `127.0.0.1:${port}`, `[::1]:${port}`]);
  const host = req.headers.host?.toLowerCase();
  if (!hosts.has(host)) throw new RequestError(403, 'Use the localhost address printed by the Hearth server.');
  if (!req.headers.origin || req.headers.origin !== `http://${host}`) {
    throw new RequestError(403, 'Local model requests must come from this Hearth browser page.');
  }
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
    throw new RequestError(415, 'Send local model requests as application/json.');
  }
}

function readJson(req) {
  return new Promise((resolveBody, reject) => {
    let size = 0;
    const chunks = [];
    let rejected = false;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        if (!rejected) reject(new RequestError(413, 'The photo is too large. Choose an image smaller than 16 MB.'));
        rejected = true;
        chunks.length = 0;
      } else if (!rejected) chunks.push(chunk);
    });
    req.on('end', () => {
      if (rejected) return;
      try {
        const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error();
        resolveBody(data);
      } catch { reject(new RequestError(400, 'The request body must be a JSON object.')); }
    });
    req.on('error', () => reject(new RequestError(400, 'The request was interrupted.')));
    req.on('aborted', () => reject(new RequestError(400, 'The request was interrupted.')));
  });
}

async function proxyModel(req, res, server) {
  checkOrigin(req, server);
  const { endpoint, path, method, payload, apiKey } = await readJson(req);
  const url = upstreamUrl(endpoint, path, method);
  if (apiKey !== undefined && (typeof apiKey !== 'string' || apiKey.length > 4096 || /[\r\n]/.test(apiKey))) {
    throw new RequestError(400, 'The API key is invalid.');
  }
  if (method === 'POST' && (!payload || typeof payload !== 'object' || Array.isArray(payload))) {
    throw new RequestError(400, 'A JSON payload is required for analysis.');
  }
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), MODEL_TIMEOUT_MS);
  const onClose = () => { if (!res.writableEnded) abort.abort(); };
  res.once('close', onClose);
  try {
    const upstream = await fetch(url, {
      method,
      headers: { Accept: 'application/json', ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}), ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) },
      ...(method === 'POST' ? { body: JSON.stringify(payload) } : {}),
      redirect: 'manual',
      signal: abort.signal,
    });
    if (upstream.status >= 300 && upstream.status < 400) {
      await upstream.body?.cancel();
      throw new RequestError(502, 'The model server redirected the request. Enter its direct local address.');
    }
    const chunks = [];
    let length = 0;
    for await (const chunk of upstream.body || []) {
      length += chunk.byteLength;
      if (length > MAX_RESPONSE_BYTES) {
        abort.abort();
        throw new RequestError(502, 'The model response is too large. Try a shorter question.');
      }
      chunks.push(chunk);
    }
    let data;
    try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch { throw new RequestError(502, 'The model server did not return JSON. Check its address and API type.'); }
    sendJson(res, upstream.status, data);
  } catch (error) {
    if (error instanceof RequestError) throw error;
    if (abort.signal.aborted) throw new RequestError(504, 'The local model took too long. Wait for it to finish loading, then try again.');
    throw new RequestError(502, 'Cannot reach the local model. Start Ollama or your local model server and check its address in Settings.');
  } finally {
    clearTimeout(timer);
    res.removeListener('close', onClose);
  }
}

/** Create a server without listening, so callers and tests can choose a port. */
export function createHearthServer({ distDirectory = resolve(HERE, 'dist') } = {}) {
  const root = resolve(distDirectory);
  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=()');
    try {
      const requestPath = req.url?.split('?')[0];
      if (requestPath === '/api/local') {
        if (req.method !== 'POST') {
          res.setHeader('Allow', 'POST');
          throw new RequestError(405, 'Use POST for local model requests.');
        }
        await proxyModel(req, res, server);
        return;
      }
      if (!['GET', 'HEAD'].includes(req.method)) {
        res.setHeader('Allow', 'GET, HEAD');
        throw new RequestError(405, 'This file accepts GET or HEAD requests.');
      }
      let decoded;
      try { decoded = decodeURIComponent(requestPath || '/'); }
      catch { throw new RequestError(400, 'The file path is invalid.'); }
      if (decoded.includes('\0') || decoded.includes('\\')) throw new RequestError(400, 'The file path is invalid.');
      const file = resolve(root, `.${decoded === '/' ? '/index.html' : decoded}`);
      if (!decoded.startsWith('/') || !inside(root, file)) throw new RequestError(403, 'This file is outside the website.');
      let canonical;
      try {
        canonical = await realpath(file);
        if (!inside(await realpath(root), canonical)) throw new RequestError(403, 'This file is outside the website.');
        if (!(await stat(canonical)).isFile()) throw new RequestError(404, 'File not found.');
      } catch (error) {
        if (error instanceof RequestError) throw error;
        throw new RequestError(404, 'File not found.');
      }
      const body = await readFile(canonical);
      res.writeHead(200, { 'Content-Type': TYPES[extname(canonical).toLowerCase()] || 'application/octet-stream', 'Content-Length': body.length, 'Cache-Control': 'no-cache' });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch (error) {
      sendJson(res, error instanceof RequestError ? error.status : 500, { error: error instanceof RequestError ? error.message : 'The local server could not complete this request.' });
    }
  });
  server.requestTimeout = MODEL_TIMEOUT_MS + 15_000;
  server.headersTimeout = 30_000;
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4173);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error('PORT must be a number from 1 to 65535.');
    process.exitCode = 1;
  } else {
    const server = createHearthServer();
    server.on('error', error => {
      console.error(error.code === 'EADDRINUSE' ? `Port ${port} is already in use. Set PORT to another port and start again.` : `Could not start Hearth: ${error.message}`);
      process.exitCode = 1;
    });
    server.listen(port, '127.0.0.1', () => console.log(`Hearth is ready at http://localhost:${port}`));
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit()));
  }
}
