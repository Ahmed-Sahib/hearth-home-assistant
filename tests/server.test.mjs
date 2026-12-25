import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHearthServer } from '../server.mjs';

let server, mock, url, upstream, directory, lastRequest;

async function listen(instance) {
  await new Promise(resolve => instance.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${instance.address().port}`;
}

before(async () => {
  directory = await mkdtemp(join(tmpdir(), 'hearth-server-'));
  await writeFile(join(directory, 'index.html'), '<!doctype html><title>Hearth</title>');
  await writeFile(join(directory, 'app.js'), 'export const ready = true;');
  server = createHearthServer({ distDirectory: directory });
  url = await listen(server);
  mock = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    lastRequest = { path: req.url, method: req.method, authorization: req.headers.authorization, payload: Buffer.concat(chunks).toString() };
    if (req.headers.authorization === 'Bearer redirect-test') {
      res.writeHead(302, { Location: 'https://example.com' });
      res.end();
      return;
    }
    if (req.headers.authorization === 'Bearer error-test') {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'model not found' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(req.url === '/api/tags' ? { models: [{ name: 'gemma3:4b' }] } : { message: { content: 'Wash at 30 C.' } }));
  });
  upstream = await listen(mock);
});

after(async () => {
  await Promise.all([new Promise(resolve => server.close(resolve)), new Promise(resolve => mock.close(resolve))]);
  await rm(directory, { recursive: true, force: true });
});

function request(body, options = {}) {
  return fetch(`${url}/api/local`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: url, ...options.headers }, body: JSON.stringify(body), ...options });
}

test('serves static files with the right content types and HEAD behavior', async () => {
  const page = await fetch(url);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.match(await page.text(), /Hearth/);
  const script = await fetch(`${url}/app.js`, { method: 'HEAD' });
  assert.match(script.headers.get('content-type'), /javascript/);
  assert.equal(await script.text(), '');
  assert.equal((await fetch(`${url}/missing.txt`)).status, 404);
});

test('rejects encoded traversal outside the static directory', async () => {
  const response = await fetch(`${url}/..%2fserver.mjs`);
  assert.equal(response.status, 403);
});

test('forwards model listings with no Authorization unless supplied', async () => {
  const response = await request({ endpoint: upstream, path: '/api/tags', method: 'GET' });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { models: [{ name: 'gemma3:4b' }] });
  assert.deepEqual(lastRequest, { path: '/api/tags', method: 'GET', authorization: undefined, payload: '' });
});

test('forwards image payload and optional API key to the configured model', async () => {
  const payload = { model: 'gemma3:4b', stream: false, messages: [{ role: 'user', content: 'Laundry help', images: ['abc123'] }] };
  const response = await request({ endpoint: upstream, path: '/api/chat', method: 'POST', payload, apiKey: 'session-key' });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).message.content, 'Wash at 30 C.');
  assert.equal(lastRequest.authorization, 'Bearer session-key');
  assert.deepEqual(JSON.parse(lastRequest.payload), payload);
});

test('normalizes an OpenAI-compatible endpoint ending /v1', async () => {
  const response = await request({ endpoint: `${upstream}/v1/`, path: '/v1/models', method: 'GET' });
  assert.equal(response.status, 200);
  assert.equal(lastRequest.path, '/v1/models');
});

test('preserves model error status and JSON', async () => {
  const response = await request({ endpoint: upstream, path: '/api/tags', method: 'GET', apiKey: 'error-test' });
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: 'model not found' });
});

test('rejects public endpoints, URL credentials, and unsupported API routes', async () => {
  for (const body of [
    { endpoint: 'https://example.com', path: '/api/tags', method: 'GET' },
    { endpoint: 'http://169.254.169.254', path: '/api/tags', method: 'GET' },
    { endpoint: 'http://user:password@127.0.0.1:11434', path: '/api/tags', method: 'GET' },
    { endpoint: upstream, path: '/api/delete', method: 'POST', payload: {} },
    { endpoint: upstream, path: '/api/tags', method: 'POST', payload: {} },
  ]) assert.equal((await request(body)).status, 400);
});

test('does not follow model redirects to public servers', async () => {
  const response = await request({ endpoint: upstream, path: '/api/tags', method: 'GET', apiKey: 'redirect-test' });
  assert.equal(response.status, 502);
  assert.match((await response.json()).error, /redirected/);
});

test('requires a matching same-origin browser request and JSON', async () => {
  const body = JSON.stringify({ endpoint: upstream, path: '/api/tags', method: 'GET' });
  for (const headers of [
    { 'Content-Type': 'application/json' },
    { 'Content-Type': 'application/json', Origin: 'https://other.example' },
    { 'Content-Type': 'application/json', Origin: 'null' },
  ]) assert.equal((await fetch(`${url}/api/local`, { method: 'POST', headers, body })).status, 403);
  assert.equal((await fetch(`${url}/api/local`, { method: 'POST', headers: { Origin: url, 'Content-Type': 'text/plain' }, body })).status, 415);
});

test('rejects malformed JSON and returns actionable connectivity errors', async () => {
  const invalid = await fetch(`${url}/api/local`, { method: 'POST', headers: { Origin: url, 'Content-Type': 'application/json' }, body: '{invalid' });
  assert.equal(invalid.status, 400);
  const unused = http.createServer();
  const unreachable = await listen(unused);
  await new Promise(resolve => unused.close(resolve));
  const response = await request({ endpoint: unreachable, path: '/api/tags', method: 'GET' });
  assert.equal(response.status, 502);
  assert.match((await response.json()).error, /Cannot reach/);
});

test('rejects requests exceeding the JSON body limit', async () => {
  const response = await request({ endpoint: upstream, path: '/api/chat', method: 'POST', payload: { image: 'a'.repeat(16 * 1024 * 1024) } });
  assert.equal(response.status, 413);
});
