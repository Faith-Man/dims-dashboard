// TASK-0375 safeguards: unit tests for the spending ledger (no network, no API calls).
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyOp, costUsd, emptyState, estimateTokens, periodKeys, readSafeguards, MAX_OUTPUT_TOKENS } from '../src/ledger.js';

export const ENV = {
  RELAY_ENABLED: 'on', RELAY_TIME_ZONE: 'America/New_York',
  DAILY_RESPONSE_LIMIT: '150', PER_MINUTE_LIMIT: '6', MAX_INPUT_TOKENS: '6000', DAILY_TRANSCRIBE_LIMIT: '200',
  ANTHROPIC_PRICE_IN_PER_MTOK: '2', ANTHROPIC_PRICE_OUT_PER_MTOK: '10', OPENAI_PRICE_IN_PER_MTOK: '2', OPENAI_PRICE_OUT_PER_MTOK: '10',
  ANTHROPIC_DAILY_USD: '0.50', ANTHROPIC_MONTHLY_USD: '5', OPENAI_DAILY_USD: '0.50', OPENAI_MONTHLY_USD: '5',
};
const { cfg } = readSafeguards(ENV);
const T0 = Date.parse('2026-12-17T15:00:00Z');
let seq = 0;
const id = (p = 'req') => `${p}-${String(++seq).padStart(8, '0')}`;

function freshRound(s, order = ['claude', 'chatgpt'], now = T0) {
  const roundId = id('round');
  assert.equal(applyOp(s, { op: 'round', roundId, order, mode: 'independent' }, cfg, now).ok, true);
  return roundId;
}
const reserve = (s, roundId, agent, now = T0, extra = {}) => applyOp(s, { op: 'reserve', requestId: id(), roundId, agent, estInput: 1500, ...extra }, cfg, now);

test('every safeguard is mandatory: one missing value fails closed', () => {
  assert.equal(readSafeguards(ENV).ok, true);
  for (const k of Object.keys(ENV).filter((x) => x !== 'RELAY_ENABLED')) {
    const env = { ...ENV }; delete env[k];
    const r = readSafeguards(env);
    assert.equal(r.ok, false, k); assert.ok(r.errors.includes(k), k);
  }
  assert.equal(readSafeguards({ ...ENV, RELAY_ENABLED: undefined }).cfg.enabled, false);
  assert.equal(readSafeguards({ ...ENV, RELAY_ENABLED: 'yes' }).cfg.enabled, false);
});

test('authorized ceilings cannot be raised by configuration', () => {
  assert.equal(readSafeguards({ ...ENV, DAILY_RESPONSE_LIMIT: '151' }).ok, false);
  assert.equal(readSafeguards({ ...ENV, PER_MINUTE_LIMIT: '7' }).ok, false);
  assert.equal(readSafeguards({ ...ENV, PER_MINUTE_LIMIT: '2.5' }).ok, false);
  assert.equal(MAX_OUTPUT_TOKENS, 600);
});

test('days and months follow Eastern time', () => {
  assert.deepEqual(periodKeys(Date.parse('2027-01-01T03:00:00Z'), 'America/New_York'), { day: '2026-12-31', month: '2026-12' });
});

test('cost and token estimate are conservative', () => {
  assert.equal(costUsd({ priceIn: 2, priceOut: 10 }, 1_000_000, 0), 2);
  assert.equal(costUsd({ priceIn: 2, priceOut: 10 }, 0, 1_000_000), 10);
  assert.ok(estimateTokens('x'.repeat(4000)) >= 1000);
});

test('six answers a minute, the seventh is refused, and it reopens after a minute', () => {
  const s = emptyState();
  for (let i = 0; i < 3; i++) { const r = freshRound(s); assert.ok(reserve(s, r, 'claude').ok); assert.ok(reserve(s, r, 'chatgpt').ok); }
  const r = freshRound(s);
  const x = reserve(s, r, 'claude');
  assert.equal(x.ok, false); assert.equal(x.code, 'minute_limit'); assert.equal(x.retry, false);
  assert.ok(reserve(s, r, 'claude', T0 + 61_000).ok);
});

test('150 combined answers a day, the 151st is refused', () => {
  const s = emptyState();
  for (let i = 0; i < 150; i++) {
    const now = T0 + i * 11_000; // stays under 6 a minute, same Eastern day
    const agent = i % 2 ? 'chatgpt' : 'claude';
    const r = freshRound(s, [agent], now);
    const out = reserve(s, r, agent, now, { estInput: 50 });
    assert.ok(out.ok, `answer ${i + 1}: ${out.code}`);
    applyOp(s, { op: 'settle', requestId: `req-${String(seq).padStart(8, '0')}`, outcome: 'ok', usage: { input: 50, output: 10 } }, cfg, now);
  }
  const now = T0 + 150 * 11_000;
  const x = reserve(s, freshRound(s, ['claude'], now), 'claude', now);
  assert.equal(x.code, 'daily_limit');
});

test('duplicate request ids are refused before any paid call', () => {
  const s = emptyState(); const r = freshRound(s);
  const requestId = id();
  assert.ok(applyOp(s, { op: 'reserve', requestId, roundId: r, agent: 'claude', estInput: 100 }, cfg, T0).ok);
  assert.equal(applyOp(s, { op: 'reserve', requestId, roundId: r, agent: 'claude', estInput: 100, wrap: true }, cfg, T0).code, 'duplicate_request');
});

test('only an agent he called on may answer, once, plus one Wrap close', () => {
  const s = emptyState(); const r = freshRound(s, ['chatgpt']);
  assert.equal(reserve(s, r, 'claude').code, 'not_called');
  assert.ok(reserve(s, r, 'chatgpt').ok);
  assert.equal(reserve(s, r, 'chatgpt').code, 'already_answered');
  assert.ok(reserve(s, r, 'chatgpt', T0, { wrap: true }).ok);
  assert.equal(reserve(s, r, 'chatgpt', T0, { wrap: true }).code, 'already_answered');
  assert.equal(reserve(s, 'round-unknown1', 'chatgpt').code, 'round_unknown');
});

test('Stop blocks every further turn of the round, even one stopped before it registered', () => {
  const s = emptyState(); const r = freshRound(s);
  assert.ok(reserve(s, r, 'claude').ok);
  applyOp(s, { op: 'stop', roundId: r }, cfg, T0);
  assert.equal(reserve(s, r, 'chatgpt').code, 'round_stopped');
  const early = id('round');
  applyOp(s, { op: 'stop', roundId: early }, cfg, T0);
  assert.equal(applyOp(s, { op: 'round', roundId: early, order: ['claude'] }, cfg, T0).ok, false);
});

test('a call that settles after Stop is reported as stopped', () => {
  const s = emptyState(); const r = freshRound(s);
  const requestId = id();
  applyOp(s, { op: 'reserve', requestId, roundId: r, agent: 'claude', estInput: 100 }, cfg, T0);
  applyOp(s, { op: 'stop', roundId: r }, cfg, T0);
  assert.equal(applyOp(s, { op: 'settle', requestId, outcome: 'ok', usage: { input: 100, output: 50 } }, cfg, T0).roundStopped, true);
});

test('emergency shutdown blocks answers, new rounds and voice until resumed', () => {
  const s = emptyState(); const r = freshRound(s);
  applyOp(s, { op: 'shutdown' }, cfg, T0);
  assert.equal(reserve(s, r, 'claude').code, 'shutdown');
  assert.equal(applyOp(s, { op: 'round', roundId: id('round'), order: ['claude'] }, cfg, T0).code, 'shutdown');
  assert.equal(applyOp(s, { op: 'transcribe' }, cfg, T0).code, 'shutdown');
  assert.equal(applyOp(s, { op: 'usage' }, cfg, T0).shutdown, true);
  applyOp(s, { op: 'resume' }, cfg, T0);
  assert.equal(reserve(s, r, 'claude').code, 'round_stopped', 'rounds open at shutdown stay stopped');
  assert.ok(reserve(s, freshRound(s), 'claude').ok);
});

test('input-token limit is enforced before any paid call', () => {
  const s = emptyState(); const r = freshRound(s);
  assert.equal(reserve(s, r, 'claude', T0, { estInput: 6001 }).code, 'input_too_long');
  assert.ok(reserve(s, r, 'claude', T0, { estInput: 6000 }).ok);
});

test('daily budget per provider counts the worst case, then the real cost', () => {
  const s = emptyState();
  const tight = readSafeguards({ ...ENV, ANTHROPIC_DAILY_USD: '0.04' }).cfg;
  const r = id('round');
  applyOp(s, { op: 'round', roundId: r, order: ['claude'] }, tight, T0);
  const requestId = id();
  // Reserve full 6000-input ceiling + 600 output = $0.018, not the estimate.
  assert.ok(applyOp(s, { op: 'reserve', requestId, roundId: r, agent: 'claude', estInput: 1000 }, tight, T0).ok);
  assert.equal(applyOp(s, { op: 'usage' }, tight, T0).providers.claude.today.usd, 0.018);
  applyOp(s, { op: 'settle', requestId, outcome: 'ok', usage: { input: 1000, output: 100 } }, tight, T0);
  const u = applyOp(s, { op: 'usage' }, tight, T0).providers.claude;
  assert.equal(u.today.usd, 0.003); assert.equal(u.today.input, 1000); assert.equal(u.today.output, 100); assert.equal(u.month.usd, 0.003);
  // spent 0.003; each new worst case is 0.018, so the budget allows two more and refuses the third
  for (let i = 0; i < 2; i++) { const rr = id('round'); applyOp(s, { op: 'round', roundId: rr, order: ['claude'] }, tight, T0 + 61_000 * (i + 1)); assert.ok(applyOp(s, { op: 'reserve', requestId: id(), roundId: rr, agent: 'claude', estInput: 1000 }, tight, T0 + 61_000 * (i + 1)).ok); }
  const rr = id('round'); applyOp(s, { op: 'round', roundId: rr, order: ['claude'] }, tight, T0 + 200_000);
  assert.equal(applyOp(s, { op: 'reserve', requestId: id(), roundId: rr, agent: 'claude', estInput: 1000 }, tight, T0 + 200_000).code, 'budget_daily');
  // OpenAI has its own budget, untouched
  const ro = id('round'); applyOp(s, { op: 'round', roundId: ro, order: ['chatgpt'] }, tight, T0 + 200_000);
  assert.ok(applyOp(s, { op: 'reserve', requestId: id(), roundId: ro, agent: 'chatgpt', estInput: 1000 }, tight, T0 + 200_000).ok);
});

test('monthly budget per provider', () => {
  const s = emptyState();
  const tight = readSafeguards({ ...ENV, OPENAI_MONTHLY_USD: '0.005' }).cfg;
  const r = id('round'); applyOp(s, { op: 'round', roundId: r, order: ['chatgpt'] }, tight, T0);
  assert.equal(applyOp(s, { op: 'reserve', requestId: id(), roundId: r, agent: 'chatgpt', estInput: 1000 }, tight, T0).code, 'budget_monthly');
});

test('cancelled calls keep the worst case; refused calls cost nothing', () => {
  const s = emptyState(); const r = freshRound(s);
  const a = id(); applyOp(s, { op: 'reserve', requestId: a, roundId: r, agent: 'claude', estInput: 1000 }, cfg, T0);
  assert.equal(applyOp(s, { op: 'settle', requestId: a, outcome: 'aborted' }, cfg, T0).costUsd, 0.018);
  const b = id(); applyOp(s, { op: 'reserve', requestId: b, roundId: r, agent: 'chatgpt', estInput: 1000 }, cfg, T0);
  assert.equal(applyOp(s, { op: 'settle', requestId: b, outcome: 'provider_error' }, cfg, T0).costUsd, 0);
  assert.equal(applyOp(s, { op: 'settle', requestId: b, outcome: 'ok' }, cfg, T0).code, 'not_reserved', 'settles only once');
});

test('a provider spending-cap error blocks that provider until next month, with no further calls', () => {
  const s = emptyState(); const r = freshRound(s);
  const a = id(); applyOp(s, { op: 'reserve', requestId: a, roundId: r, agent: 'claude', estInput: 100 }, cfg, T0);
  applyOp(s, { op: 'settle', requestId: a, outcome: 'provider_error', providerCap: true }, cfg, T0);
  assert.equal(reserve(s, freshRound(s), 'claude', T0 + 61_000).code, 'provider_spend_cap');
  assert.ok(reserve(s, freshRound(s), 'chatgpt', T0 + 61_000).ok, 'the other provider is unaffected');
  const nextMonth = Date.parse('2027-01-02T15:00:00Z');
  assert.ok(reserve(s, freshRound(s, ['claude'], nextMonth), 'claude', nextMonth).ok);
});

test('daily voice-clip limit', () => {
  const s = emptyState();
  const small = readSafeguards({ ...ENV, DAILY_TRANSCRIBE_LIMIT: '2' }).cfg;
  assert.ok(applyOp(s, { op: 'transcribe' }, small, T0).ok);
  assert.ok(applyOp(s, { op: 'transcribe' }, small, T0).ok);
  assert.equal(applyOp(s, { op: 'transcribe' }, small, T0).code, 'transcribe_limit');
});

test('old records are pruned so the ledger stays small', () => {
  const s = emptyState(); const r = freshRound(s);
  reserve(s, r, 'claude');
  const later = T0 + 5 * 86_400_000;
  applyOp(s, { op: 'usage' }, cfg, later);
  assert.equal(Object.keys(s.rounds).length, 0); assert.equal(Object.keys(s.requests).length, 0);
  assert.ok(Object.keys(s.months).length <= 13 && Object.keys(s.days).length <= 3);
});

test('the shipped wrangler.jsonc passes every safeguard check with the authorized values', async () => {
  const fs = await import('node:fs');
  const text = fs.readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ [^\n"]*$/gm, '');
  const vars = JSON.parse(text).vars;
  const s = readSafeguards(vars);
  assert.equal(s.ok, true, s.errors.join(','));
  assert.equal(s.cfg.enabled, true);
  assert.equal(s.cfg.dailyResponses, 150); assert.equal(s.cfg.perMinute, 6);
  for (const a of ['claude', 'chatgpt']) { assert.equal(s.cfg.providers[a].dailyUsd, 0.5); assert.equal(s.cfg.providers[a].monthlyUsd, 5); }
  assert.equal(vars.OPENAI_MODEL, 'gpt-6.2-sol');
});

test('a $0.50 day allows many typical answers but stops before the budget is passed', () => {
  const s = emptyState(); let ok = 0, refused = null;
  for (let i = 0; i < 150 && !refused; i++) {
    const now = T0 + i * 11_000;
    const r = id('round'); applyOp(s, { op: 'round', roundId: r, order: ['claude'] }, cfg, now);
    const requestId = id();
    const out = applyOp(s, { op: 'reserve', requestId, roundId: r, agent: 'claude', estInput: 1500 }, cfg, now);
    if (!out.ok) { refused = out.code; break; }
    ok++;
    applyOp(s, { op: 'settle', requestId, outcome: 'ok', usage: { input: 1500, output: 250 } }, cfg, now); // ~0.55 cents
  }
  assert.equal(refused, 'budget_daily');
  assert.ok(ok >= 85 && ok <= 92, `typical answers allowed: ${ok}`);
  assert.ok(applyOp(s, { op: 'usage' }, cfg, T0 + 150 * 11_000).providers.claude.today.usd <= 0.5);
});

test('authorized dollar ceilings cannot be raised by configuration', () => {
  for (const key of ['ANTHROPIC','OPENAI']) {
    assert.equal(readSafeguards({ ...ENV, [key+'_DAILY_USD']: '0.51' }).ok, false);
    assert.equal(readSafeguards({ ...ENV, [key+'_MONTHLY_USD']: '5.01' }).ok, false);
  }
});
test('UTF-8 input gate counts multibyte characters and framing', () => {
  assert.ok(estimateTokens('🐱'.repeat(1500)) > cfg.maxInputTokens);
  assert.ok(estimateTokens('a'.repeat(3000)) >= 3256);
});
test('missing, invalid or uncertain usage retains full reservation with separate accounting', () => {
  for (const [outcome, usage] of [['ok', undefined], ['ok', {input:0,output:0}], ['ok', {input:-1,output:4}], ['ok', {input:1.5,output:2}], ['uncertain', undefined]]) {
    const s=emptyState(), roundId=freshRound(s), requestId=id();
    assert.ok(applyOp(s,{op:'reserve',roundId,requestId,agent:'claude',estInput:1},cfg,T0).ok);
    const x=applyOp(s,{op:'settle',requestId,outcome,usage},cfg,T0);
    assert.equal(x.uncertain,true);
    const u=applyOp(s,{op:'usage'},cfg,T0).providers.claude;
    assert.equal(u.today.usd,0.018); assert.equal(u.month.uncertainUsd,0.018); assert.equal(u.month.uncertainCalls,1);
  }
});
test('unexpected provider usage records actual cost and latches provider until accounting review', () => {
  const s=emptyState(), roundId=freshRound(s), requestId=id();
  assert.ok(applyOp(s,{op:'reserve',roundId,requestId,agent:'claude',estInput:50},cfg,T0).ok);
  const x=applyOp(s,{op:'settle',requestId,outcome:'ok',usage:{input:7000,output:600}},cfg,T0);
  assert.equal(x.costUsd,0.02); assert.equal(x.accountingFault,true);
  assert.equal(reserve(s,freshRound(s),'claude',T0).code,'accounting_fault');
  assert.ok(reserve(s,freshRound(s),'chatgpt',T0).ok);
  const nextMonth=Date.parse('2027-01-02T15:00:00Z');
  assert.equal(reserve(s,freshRound(s,['claude'],nextMonth),'claude',nextMonth).code,'accounting_fault');
});
test('registered mode cannot be overwritten by a later reservation', () => {
  const s=emptyState(), roundId=freshRound(s);
  assert.equal(reserve(s,roundId,'claude',T0,{mode:'discussion'}).code,'mode_mismatch');
  assert.ok(reserve(s,roundId,'claude',T0,{mode:'independent'}).ok);
});
