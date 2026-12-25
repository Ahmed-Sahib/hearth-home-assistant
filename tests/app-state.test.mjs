import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Blob, File } from 'node:buffer';
import vm from 'node:vm';
import { test } from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';

const FIXTURE_SETTINGS = {
  provider: 'ollama', endpoint: 'http://localhost:11434',
  model: 'test-vision:3b', apiKey: '', useProxy: true,
};
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};

// A deliberately small DOM adapter. The application source and its event handlers
// run unchanged; only browser APIs and model transport are replaced with fixtures.
function createHarness({ connection, analysis, playbackError } = {}) {
  const elements = new Map();
  const windowListeners = new Map();
  const blobCallbacks = [];
  let stoppedTracks = 0;
  let objectUrlsCreated = 0;
  let id = 0;
  class Element {
    constructor() {
      this.listeners = new Map();
      this.classes = new Set();
      this.attributes = new Map();
      this.classList = {
        toggle: (name, force) => {
          const enabled = force ?? !this.classes.has(name);
          enabled ? this.classes.add(name) : this.classes.delete(name);
          return enabled;
        },
        add: name => this.classes.add(name),
        remove: name => this.classes.delete(name),
        contains: name => this.classes.has(name),
      };
      this.open = false;
      this.value = '';
      this.textContent = '';
      this.innerHTML = '';
      this.checked = false;
      this.hidden = false;
      this.disabled = false;
      this.dataset = {};
      this.children = [];
      this.files = [];
    }
    addEventListener(name, callback) {
      if (!this.listeners.has(name)) this.listeners.set(name, []);
      this.listeners.get(name).push(callback);
    }
    setAttribute(name, value) { this.attributes.set(name, value); }
    removeAttribute(name) { this.attributes.delete(name); delete this[name]; }
    replaceChildren(...children) { this.children = children; }
    append(...children) { this.children.push(...children); }
    focus() {}
    reportValidity() { return true; }
    showModal() { this.open = true; }
    close() {
      if (!this.open) return;
      this.open = false;
      for (const listener of this.listeners.get('close') ?? []) listener({ target: this });
    }
    getContext() { return { fillRect() {}, drawImage() {} }; }
    toDataURL() { return 'data:image/jpeg;base64,aGVsbG8='; }
    toBlob(callback) { blobCallbacks.push(callback); }
    async play() { if (playbackError) throw playbackError; }
  }
  const element = key => {
    if (!elements.has(key)) elements.set(key, new Element());
    return elements.get(key);
  };
  const localStorage = new Map();
  const location = { hostname: 'localhost', hash: '#laundry' };
  const context = vm.createContext({
    document: {
      getElementById: element,
      querySelector: element,
      querySelectorAll: () => [],
      createElement: () => new Element(),
      addEventListener() {},
    },
    location,
    window: {
      addEventListener(name, listener) {
        if (!windowListeners.has(name)) windowListeners.set(name, []);
        windowListeners.get(name).push(listener);
      },
      scrollTo() {},
    },
    navigator: {
      mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop() { stoppedTracks++; } }] }) },
      clipboard: { writeText: async () => {} },
    },
    localStorage: {
      getItem: key => localStorage.get(key) ?? null,
      setItem: (key, value) => localStorage.set(key, value),
    },
    Image: class { naturalWidth = 640; naturalHeight = 480; async decode() {} },
    URL: {
      createObjectURL() { objectUrlsCreated++; return 'blob:fixture'; },
      revokeObjectURL() {},
    },
    File, Blob, AbortController, Date, Intl,
    crypto: { randomUUID: () => `suggestion-${++id}` },
    matchMedia: () => ({ matches: true, addEventListener() {} }),
    setTimeout: () => ++id,
    clearTimeout() {},
    loadSettings: () => ({ ...FIXTURE_SETTINGS }),
    saveSettings: value => ({ ...value, endpoint: value.endpoint.trim().replace(/\/+$/, '') }),
    testConnection: connection ?? (async candidate => ({ connected: true, model: candidate.model, models: [candidate.model] })),
    analyzePhoto: analysis ?? (async () => ({ text: 'A practical suggestion.', model: FIXTURE_SETTINGS.model })),
  });
  const source = readFileSync(new URL('../dist/app.js', import.meta.url), 'utf8');
  const script = source.replace(/^import\s+\{[^}]+\}\s+from\s+['"]\.\/model\.js['"];?\s*/, '');
  assert.notEqual(script, source, 'Expected app.js to import its model adapter.');
  vm.runInContext(script, context, { filename: 'app.js' });
  return {
    element,
    async fire(key, name, extra = {}) {
      const target = element(key);
      const event = { target, preventDefault() {}, ...extra };
      return Promise.all((target.listeners.get(name) ?? []).map(listener => listener(event)));
    },
    navigate(route) {
      location.hash = `#${route}`;
      for (const listener of windowListeners.get('hashchange') ?? []) listener();
    },
    async addPhoto() {
      element('photo-input').files = [new File(['fixture'], 'care-label.jpg', { type: 'image/jpeg' })];
      await this.fire('photo-input', 'change');
      assert.equal(element('photo-preview').hidden, false, 'Fixture photo should be ready.');
    },
    finishCapture() {
      assert.ok(blobCallbacks.length, 'A camera encoding callback should be pending.');
      blobCallbacks.shift()(new Blob(['fixture'], { type: 'image/jpeg' }));
    },
    get stoppedTracks() { return stoppedTracks; },
    get objectUrlsCreated() { return objectUrlsCreated; },
  };
}

test('a failed connection retest cannot become connected again by saving', async () => {
  let fail = false;
  const h = createHarness({ connection: async candidate => {
    if (fail) throw new Error('The local server stopped.');
    return { model: candidate.model };
  } });
  await h.fire('settings-nav', 'click');
  await h.fire('test-connection', 'click');
  assert.equal(h.element('sidebar-dot').classList.contains('connected'), true);
  fail = true;
  await h.fire('test-connection', 'click');
  assert.equal(h.element('sidebar-dot').classList.contains('connected'), false);
  await h.fire('settings-form', 'submit');
  assert.equal(h.element('sidebar-dot').classList.contains('connected'), false);
});

test('saving a tested endpoint with a trailing slash retains its verified state', async () => {
  const h = createHarness();
  await h.fire('settings-nav', 'click');
  h.element('endpoint').value = `${FIXTURE_SETTINGS.endpoint}/`;
  await h.fire('test-connection', 'click');
  await h.fire('settings-form', 'submit');
  assert.equal(h.element('sidebar-dot').classList.contains('connected'), true);
});

test('editing settings aborts a pending test and ignores its eventual success', async () => {
  const pending = deferred();
  let testedSignal;
  const h = createHarness({ connection: (candidate, { signal }) => {
    testedSignal = signal;
    return pending.promise;
  } });
  await h.fire('settings-nav', 'click');
  const testing = h.fire('test-connection', 'click');
  assert.equal(h.element('test-connection').disabled, true);
  h.element('model').value = 'another-vision:4b';
  await h.fire('settings-form', 'input');
  assert.equal(testedSignal.aborted, true);
  assert.equal(h.element('connection-result').hidden, true);
  assert.equal(h.element('test-connection').disabled, false);
  pending.resolve({ model: FIXTURE_SETTINGS.model });
  await testing;
  assert.equal(h.element('connection-result').hidden, true);
  await h.fire('settings-form', 'submit');
  assert.equal(h.element('sidebar-dot').classList.contains('connected'), false);
});

test('a failed analysis clears an earlier verified connection', async () => {
  const h = createHarness({ analysis: async () => { throw new Error('The model server disconnected.'); } });
  await h.fire('settings-nav', 'click');
  await h.fire('test-connection', 'click');
  await h.fire('settings-form', 'submit');
  await h.addPhoto();
  await h.fire('analyze-button', 'click');
  assert.equal(h.element('result-error').hidden, false);
  assert.equal(h.element('sidebar-dot').classList.contains('connected'), false);
  await h.fire('settings-nav', 'click');
  await h.fire('settings-form', 'submit');
  assert.equal(h.element('sidebar-dot').classList.contains('connected'), false);
});

test('a cancelled analysis cannot overwrite a newer completed suggestion', async () => {
  const first = deferred();
  const second = deferred();
  const calls = [];
  const h = createHarness({ analysis: input => {
    calls.push(input);
    return calls.length === 1 ? first.promise : second.promise;
  } });
  await h.addPhoto();
  const older = h.fire('analyze-button', 'click');
  await h.fire('cancel-analysis', 'click');
  assert.equal(calls[0].signal.aborted, true);
  assert.equal(h.element('analyze-button').disabled, false);
  const newer = h.fire('analyze-button', 'click');
  second.resolve({ text: 'The current suggestion.', model: FIXTURE_SETTINGS.model });
  await newer;
  first.resolve({ text: 'The stale suggestion.', model: FIXTURE_SETTINGS.model });
  await older;
  assert.equal(h.element('suggestion-text').textContent, 'The current suggestion.');
  assert.equal(h.element('result-content').hidden, false);
  assert.equal(h.element('result-error').hidden, true);
});

test('a camera capture finishing after navigation does not attach to the next assistant', async () => {
  const h = createHarness();
  Object.assign(h.element('camera-video'), { videoWidth: 640, videoHeight: 480 });
  await h.fire('take-photo', 'click');
  await h.fire('capture-photo', 'click');
  assert.equal(h.stoppedTracks, 1);
  h.navigate('fridge');
  h.finishCapture();
  await nextTurn();
  assert.equal(h.element('breadcrumb-label').textContent, 'Fridge assistant');
  assert.equal(h.objectUrlsCreated, 0, 'The stale camera blob must not enter photo processing.');
  assert.equal(h.element('photo-preview').hidden, true);
  assert.equal(h.element('analyze-button').disabled, true);
});

test('a camera capture still attaches when the assistant has not changed', async () => {
  const h = createHarness();
  Object.assign(h.element('camera-video'), { videoWidth: 640, videoHeight: 480 });
  await h.fire('take-photo', 'click');
  await h.fire('capture-photo', 'click');
  h.finishCapture();
  await nextTurn();
  assert.equal(h.element('photo-preview').hidden, false);
  assert.equal(h.element('analyze-button').disabled, false);
});

test('camera playback failure stops the acquired camera tracks', async () => {
  const h = createHarness({ playbackError: new Error('Playback unavailable') });
  await h.fire('take-photo', 'click');
  assert.equal(h.stoppedTracks, 1);
  assert.equal(h.element('capture-photo').disabled, true);
  assert.equal(h.element('camera-error').hidden, false);
});
