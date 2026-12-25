import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { analyzePhoto, loadSettings, saveSettings, testConnection } from '../dist/model.js';

const originalFetch = globalThis.fetch;
const originalLocation = globalThis.location;
const originalStorage = globalThis.localStorage;
const settings = { provider: 'ollama', endpoint: 'http://localhost:11434', model: 'gemma3:4b', useProxy: false, apiKey: '' };
const photo = 'data:image/jpeg;base64,aGVsbG8=';
const response = data => new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });

afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis.location = originalLocation;
  globalThis.localStorage = originalStorage;
  saveSettings(settings);
});

test('settings never persist an API key, including a key left by older storage', () => {
  let stored = JSON.stringify({ apiKey: 'old-key', model: 'gemma3:4b' });
  globalThis.localStorage = { getItem: () => stored, setItem: (key, value) => { stored = value; } };
  assert.equal(loadSettings().apiKey, '');
  saveSettings({ ...settings, apiKey: 'secret-key' });
  assert.ok(!stored.includes('secret-key'));
  assert.ok(!stored.includes('apiKey'));
  assert.equal(loadSettings().apiKey, 'secret-key');
});

test('Ollama connection test requires the chosen model to be installed', async () => {
  globalThis.fetch = async () => response({ models: [{ name: 'other-model:latest' }] });
  await assert.rejects(testConnection(settings), /ollama pull gemma3:4b/);
});

test('Ollama latest tag aliases compare correctly', async () => {
  globalThis.fetch = async () => response({ models: [{ name: 'llava:latest' }] });
  const result = await testConnection({ ...settings, model: 'llava' });
  assert.equal(result.connected, true);
});

test('Ollama photo request sends base64 image and selected assistant context', async () => {
  globalThis.fetch = async (url, options) => {
    assert.equal(url, 'http://localhost:11434/api/chat');
    const body = JSON.parse(options.body);
    assert.deepEqual(body.messages[1].images, ['aGVsbG8=']);
    assert.equal(body.stream, false);
    assert.match(body.messages[0].content, /garment care labels/);
    assert.equal(body.messages[1].content, 'Can I wash this?');
    return response({ model: 'gemma3:4b', message: { content: 'Use a gentle cycle.' } });
  };
  assert.deepEqual(await analyzePhoto({ imageDataUrl: photo, assistant: 'laundry', question: 'Can I wash this?', settings }), { text: 'Use a gentle cycle.', model: 'gemma3:4b' });
});

test('LM Studio accepts endpoint with /v1 and sends image_url content', async () => {
  globalThis.fetch = async (url, options) => {
    assert.equal(url, 'http://localhost:1234/v1/chat/completions');
    assert.equal(options.headers.Authorization, 'Bearer session-key');
    assert.equal(JSON.parse(options.body).messages[1].content[1].image_url.url, photo);
    return response({ choices: [{ message: { content: 'Try a tray bake.' } }] });
  };
  const result = await analyzePhoto({ imageDataUrl: photo, assistant: 'oven', settings: { ...settings, provider: 'openai', endpoint: 'http://localhost:1234/v1', apiKey: 'session-key' } });
  assert.equal(result.text, 'Try a tray bake.');
});

test('local preview uses the same-origin bridge contract', async () => {
  globalThis.location = { hostname: 'localhost' };
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/local');
    assert.deepEqual(JSON.parse(options.body), { endpoint: settings.endpoint, path: '/api/tags', method: 'GET', apiKey: '' });
    return response({ models: [{ name: 'gemma3:4b' }] });
  };
  await testConnection({ ...settings, useProxy: true });
});

test('hosted page never assumes the local bridge exists', async () => {
  globalThis.location = { hostname: 'hearth.example' };
  globalThis.fetch = async url => {
    assert.equal(url, 'http://localhost:11434/api/tags');
    return response({ models: [{ name: 'gemma3:4b' }] });
  };
  await testConnection({ ...settings, useProxy: true });
});

test('cloud endpoints and malformed image data are rejected before network', async () => {
  globalThis.fetch = () => { throw new Error('Network should not be used.'); };
  await assert.rejects(testConnection({ ...settings, endpoint: 'https://public.example' }), /Cloud model endpoints are not supported/);
  await assert.rejects(analyzePhoto({ imageDataUrl: 'data:image/jpeg;base64,<script>', assistant: 'fridge', settings }), /Add a JPEG/);
});

test('upstream HTTP errors become actionable setup errors', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ error: 'model not found' }), { status: 404 });
  await assert.rejects(analyzePhoto({ imageDataUrl: photo, assistant: 'fridge', settings }), /ollama pull gemma3:4b/);
});

test('cancelled requests preserve AbortError for the UI', async () => {
  const controller = new AbortController();
  controller.abort();
  globalThis.fetch = async (url, options) => { options.signal.throwIfAborted(); };
  await assert.rejects(testConnection(settings, { signal: controller.signal }), error => error.name === 'AbortError');
});
