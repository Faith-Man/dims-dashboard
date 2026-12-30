// TASK-0375: runs the real page script against a minimal fake DOM and a mocked Worker. No network, no charges.
// Covers: nobody selected by default, one-at-a-time requests in Independent mode, Stop leaves remaining agents unasked.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../src/page.html', import.meta.url), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = async (n = 20) => { for (let i = 0; i < n; i++) await tick(); };

function fakeEl() {
  const cls = new Set();
  const el = {
    textContent: '', value: '',
    get innerHTML() { return ''; }, set innerHTML(v) { el.children = []; el.firstChild = null; }, style: {}, children: [], firstChild: null, className: '', onclick: null,
    classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), toggle: (c, on) => (on === undefined ? (cls.has(c) ? cls.delete(c) : cls.add(c)) : on ? cls.add(c) : cls.delete(c)), contains: (c) => cls.has(c) },
    setAttribute() {}, addEventListener() {}, scrollIntoView() {},
    appendChild(c) { el.children.push(c); el.firstChild ||= c; return c; },
  };
  return el;
}

function loadPage() {
  const els = {};
  const calls = []; // { path, body, resolve }
  const answers = []; // pending /api/answer deferreds
  const store = { relaySess: JSON.stringify({ access_token: 'admin', refresh_token: 'r' }) };
  const respond = (d, status = 200) => ({ ok: status < 400, status, json: async () => d });
  const fetch = (path, init = {}) => {
    const body = init.body && typeof init.body === 'string' ? JSON.parse(init.body) : null;
    calls.push({ path, body });
    if (path === '/api/public-config') return Promise.resolve(respond({ supabaseUrl: 'https://x.supabase.co', publishableKey: 'pk', transcriptFolderId: null }));
    if (path === '/api/status') return Promise.resolve(respond({ ok: true, agents: [{ id: 'claude' }, { id: 'chatgpt' }], usage: null }));
    if (path === '/api/parse') return Promise.resolve(respond({ text: body.text, parsed: { question: body.text } }));
    if (path === '/api/round' || path === '/api/stop' || path === '/api/usage') return Promise.resolve(respond({ ok: true }));
    if (path === '/api/answer') {
      return new Promise((resolve, reject) => {
        const d = { body, resolve: () => resolve(respond({ agent: body.agent, text: `${body.agent} says hi. Over.`, usage: { input: 1, output: 1 } })) };
        init.signal?.addEventListener('abort', () => { const e = new Error('aborted'); e.name = 'AbortError'; reject(e); });
        answers.push(d);
      });
    }
    return Promise.resolve(respond({ error: 'unexpected ' + path }, 404));
  };
  const document = { getElementById: (id) => (els[id] ||= fakeEl()), createElement: () => fakeEl(), createTextNode: (t) => ({ textContent: t }) };
  const ctx = {
    document, fetch, console, setTimeout, Promise, JSON, Date, Math, Error, Object, Array, String, Number, Boolean, AbortController, Blob,
    crypto: { randomUUID: () => 'id-' + Math.random().toString(36).slice(2, 14) },
    sessionStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } },
    navigator: {}, prompt: () => null,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(script, ctx);
  const ask = async (text) => { els.ask.value = text; els.bSend.onclick(); await settle(); };
  const chip = (i) => els.order.children[i]; // order is claude, chatgpt
  return { els, calls, answers, ask, chip, paths: () => calls.map((c) => c.path) };
}

test('nobody is selected by default: a question with no agent chosen makes no request', async () => {
  const p = loadPage(); await settle();
  assert.ok(p.paths().includes('/api/status'));
  assert.ok(p.els.order.children.every((c) => c.className.includes('off')), 'both chips start off');
  await p.ask('What is next?');
  assert.ok(!p.paths().includes('/api/round')); assert.ok(!p.paths().includes('/api/answer'));
  assert.match(p.els.status.textContent, /Choose who answers/);
});

test('Independent mode asks one agent at a time, sharing no answers', async () => {
  const p = loadPage(); await settle();
  p.chip(0).onclick(); p.chip(1).onclick(); // he calls on both
  // drawOrder rebuilds the chips; re-read after each tap
  assert.ok(p.els.order.children.length >= 2);
  await p.ask('Q1');
  const round = p.calls.find((c) => c.path === '/api/round');
  assert.deepEqual(round.body.order, ['claude', 'chatgpt']); assert.equal(round.body.mode, 'independent');
  assert.equal(p.answers.length, 1, 'only the first agent is asked');
  assert.equal(p.answers[0].body.agent, 'claude');
  p.answers[0].resolve(); await settle();
  assert.equal(p.answers.length, 2, 'second agent asked only after the first finished');
  assert.equal(p.answers[1].body.agent, 'chatgpt'); assert.deepEqual(p.answers[1].body.prior, [], 'independent: no answers shared');
  assert.notEqual(p.answers[0].body.requestId, p.answers[1].body.requestId);
});

test('Stop leaves every remaining agent unasked and tells the Worker', async () => {
  const p = loadPage(); await settle();
  p.chip(0).onclick(); p.chip(1).onclick();
  await p.ask('Q2');
  assert.deepEqual(p.calls.find((c) => c.path === '/api/round').body.order, ['claude', 'chatgpt'], 'both called on');
  assert.equal(p.answers.length, 1);
  p.els.bStop.onclick(); await settle();
  p.answers[0].resolve(); await settle();
  assert.equal(p.answers.length, 1, 'ChatGPT was never asked');
  const stop = p.calls.find((c) => c.path === '/api/stop');
  assert.ok(stop, 'stop sent to the Worker'); assert.equal(stop.body.roundId, p.calls.find((c) => c.path === '/api/round').body.roundId);
});

test('only the agent he taps answers', async () => {
  const p = loadPage(); await settle();
  p.chip(1).onclick(); // ChatGPT only
  await p.ask('Q3');
  assert.deepEqual(p.calls.find((c) => c.path === '/api/round').body.order, ['chatgpt']);
  assert.equal(p.answers[0].body.agent, 'chatgpt');
  p.answers[0].resolve(); await settle();
  assert.equal(p.answers.length, 1);
});

// ---- voices: one per agent, normal pitch, remembered on this device ----
function loadVoicePage(names, saved, opts = {}) {
  const els = {}; const said = []; const local = saved ? { relayVoices: JSON.stringify(saved) } : {};
  const voices = names.map((n) => ({ name: n, lang: 'en-US', voiceURI: 'uri:' + n, localService: !(opts.online || []).includes(n) }));
  const ctx = {
    document: { getElementById: (id) => (els[id] ||= fakeEl()), createElement: () => fakeEl(), createTextNode: (t) => ({ textContent: t }) },
    fetch: () => Promise.resolve({ ok: true, status: 200, json: async () => ({}) }), console, setTimeout, AbortController, Blob,
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    localStorage: { getItem: (k) => local[k] ?? null, setItem: (k, v) => { if (opts.noStore) throw new Error('blocked'); local[k] = v; } },
    speechSynthesis: { getVoices: () => voices, speak: (u) => said.push(u), cancel() { local.cancels = (local.cancels || 0) + 1; } },
    SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } }, navigator: {}, prompt: () => null,
  };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(script, ctx);
  return { els, said, local, ctx };
}

test('default voices: two different ordinary voices, never a novelty one, at normal pitch', () => {
  const p = loadVoicePage(['Samantha', 'Albert', 'Bad News', 'Bubbles', 'Daniel', 'Zarvox']);
  p.els.tClaude.onclick(); p.els.tChatgpt.onclick();
  assert.deepEqual(p.said.map((u) => u.voice.name), ['Samantha', 'Daniel']);
  assert.ok(p.said.every((u) => u.pitch === 1 && u.rate === 1));
});

test('a chosen voice is saved on the device and used again; a missing one falls back', () => {
  const p = loadVoicePage(['Samantha', 'Daniel', 'Karen']);
  p.els.vChatgpt.onchange.call({ value: 'uri:Karen|en-US' });
  assert.deepEqual(JSON.parse(p.local.relayVoices), { chatgpt: 'uri:Karen|en-US' });
  const again = loadVoicePage(['Samantha', 'Daniel', 'Karen'], JSON.parse(p.local.relayVoices));
  again.els.tChatgpt.onclick(); assert.equal(again.said[0].voice.name, 'Karen');
  const gone = loadVoicePage(['Samantha', 'Daniel'], { chatgpt: 'uri:Karen|en-US' });
  gone.els.tChatgpt.onclick(); assert.equal(gone.said[0].voice.name, 'Daniel');
});

test('warnings are honest: missing saved voice, one shared voice, and none when all is well', () => {
  const ok = loadVoicePage(['Samantha', 'Daniel']); assert.equal(ok.els.voiceWarn.textContent, '');
  const gone = loadVoicePage(['Samantha', 'Daniel'], { chatgpt: 'uri:Karen|en-US' });
  assert.match(gone.els.voiceWarn.textContent, /chose for ChatGPT is not on this device now, so Daniel is used/);
  const one = loadVoicePage(['Samantha']); assert.match(one.els.voiceWarn.textContent, /using the same voice/);
});

test('Stop silences a voice sample even when no round is running', () => {
  const p = loadVoicePage(['Samantha', 'Daniel']);
  p.els.tClaude.onclick(); const before = p.local.cancels; p.els.bStop.onclick();
  assert.equal(p.local.cancels, before + 1); assert.equal(p.els.status.textContent, 'Stopped.');
});

test('only novelty voices: nothing is picked for him, the page says so, and a choice then works', () => {
  const p = loadVoicePage(['Albert', 'Zarvox']);
  p.els.tClaude.onclick(); assert.equal(p.said.length, 0); assert.equal(p.els.tClaude.disabled, true);
  assert.match(p.els.voiceWarn.textContent, /No ordinary voice was found for Claude/);
  p.els.vClaude.onchange.call({ value: 'uri:Albert|en-US' });
  p.els.tClaude.onclick(); assert.equal(p.said[0].voice.name, 'Albert');
});

test('a browser that refuses storage still honors the choice, and keeps saying so', () => {
  const p = loadVoicePage(['Samantha', 'Daniel', 'Karen'], null, { noStore: true });
  p.els.vChatgpt.onchange.call({ value: 'uri:Karen|en-US' });
  p.els.tChatgpt.onclick(); assert.equal(p.said[0].voice.name, 'Karen');
  assert.match(p.els.voiceWarn.textContent, /would not save your choice/);
  p.ctx.speechSynthesis.onvoiceschanged(); assert.match(p.els.voiceWarn.textContent, /would not save your choice/);
  p.els.tChatgpt.onclick(); assert.equal(p.said[1].voice.name, 'Karen');
});

test('online voices are never a default, are labeled, and cannot be previewed', () => {
  const p = loadVoicePage(['Google US English', 'Samantha', 'Daniel'], null, { online: ['Google US English'] });
  p.els.tClaude.onclick(); p.els.tChatgpt.onclick(); assert.deepEqual(p.said.map((u) => u.voice.name), ['Samantha', 'Daniel']);
  p.els.vClaude.onchange.call({ value: 'uri:Google US English|en-US' });
  assert.equal(p.els.tClaude.disabled, true); p.els.tClaude.onclick(); assert.equal(p.said.length, 2);
  assert.match(p.els.voiceWarn.textContent, /Claude is set to an online voice/);
  assert.ok(p.els.vClaude.children.some((o) => /Google.*online/.test(o.textContent)));
});

test('a voice that fails is reported; a cut-off one is not', () => {
  const p = loadVoicePage(['Samantha', 'Daniel']);
  p.els.tClaude.onclick(); p.said[0].onerror({ error: 'synthesis-failed' });
  assert.match(p.els.status.textContent, /voice for Claude did not play \(synthesis-failed\)/);
  p.els.status.textContent = ''; p.els.tClaude.onclick(); p.said[1].onerror({ error: 'interrupted' }); assert.equal(p.els.status.textContent, '');
});

test('rapid samples: a late event from the first does not disturb the second', () => {
  const p = loadVoicePage(['Samantha', 'Daniel']);
  p.els.tClaude.onclick(); p.els.tChatgpt.onclick(); p.said[0].onerror({ error: 'synthesis-failed' });
  assert.ok(!/did not play/.test(p.els.status?.textContent || ''));
  const before = p.local.cancels; p.els.bStop.onclick(); assert.equal(p.local.cancels, before + 1, 'the second sample is still the live one');
});
