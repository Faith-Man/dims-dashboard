// TASK-0375 — Agent Voice Relay spending ledger (TEST ONLY). Pure logic, no I/O, so it can be unit-tested.
// The RelayBudget Durable Object (worker.js) runs every operation here inside one synchronous
// read-modify-write, so two requests can never both slip under a limit at the same moment.
//
// What it enforces, in this order, before any paid call is made:
//   emergency shutdown · duplicate request · round registered and not stopped · agent was called on ·
//   one answer per agent per round (+ one Wrap close) · provider spending cap already hit this month ·
//   input-token limit · per-minute limit · daily response limit · per-provider daily and monthly USD budgets.

export const MAX_OUTPUT_TOKENS = 600; // fixed in code; configuration cannot raise it
export const HARD_CEILINGS = { dailyResponses: 150, perMinute: 6, dailyUsd: 0.50, monthlyUsd: 5 }; // Dominion1st's authorized maxima
export const PROVIDER_NAME = { claude: 'Anthropic', chatgpt: 'OpenAI' };
const PREFIX = { claude: 'ANTHROPIC', chatgpt: 'OPENAI' };
const ID_RE = /^[A-Za-z0-9-]{8,64}$/;
const MINUTE = 60_000;
const KEEP_MS = 48 * 3600_000;

// Every safeguard must be configured, or the Worker refuses all paid calls (fail closed).
export function readSafeguards(env = {}) {
  const errors = [];
  const num = (k, { min = 0, max = Infinity, int = false } = {}) => {
    const raw = env[k];
    const v = Number(raw);
    if (raw === undefined || raw === null || raw === '' || !Number.isFinite(v) || v < min || v > max || (int && !Number.isInteger(v))) { errors.push(k); return null; }
    return v;
  };
  const cfg = {
    enabled: env.RELAY_ENABLED === 'on',
    timeZone: env.RELAY_TIME_ZONE || '',
    dailyResponses: num('DAILY_RESPONSE_LIMIT', { min: 1, max: HARD_CEILINGS.dailyResponses, int: true }),
    perMinute: num('PER_MINUTE_LIMIT', { min: 1, max: HARD_CEILINGS.perMinute, int: true }),
    maxInputTokens: num('MAX_INPUT_TOKENS', { min: 500, max: 8000, int: true }),
    dailyTranscribes: num('DAILY_TRANSCRIBE_LIMIT', { min: 1, max: 300, int: true }),
    providers: {},
  };
  for (const a of Object.keys(PREFIX)) {
    const p = PREFIX[a];
    cfg.providers[a] = {
      priceIn: num(`${p}_PRICE_IN_PER_MTOK`, { min: 0.01, max: 1000 }),
      priceOut: num(`${p}_PRICE_OUT_PER_MTOK`, { min: 0.01, max: 1000 }),
      dailyUsd: num(`${p}_DAILY_USD`, { min: 0, max: HARD_CEILINGS.dailyUsd }),
      monthlyUsd: num(`${p}_MONTHLY_USD`, { min: 0, max: HARD_CEILINGS.monthlyUsd }),
    };
  }
  if (!validTimeZone(cfg.timeZone)) errors.push('RELAY_TIME_ZONE');
  return { ok: errors.length === 0, errors, cfg };
}

function validTimeZone(tz) {
  if (!tz) return false;
  try { new Intl.DateTimeFormat('en-CA', { timeZone: tz }); return true; } catch { return false; }
}

export function periodKeys(now, timeZone) {
  const tz = validTimeZone(timeZone) ? timeZone : 'UTC';
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(now)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, month: `${p.year}-${p.month}` };
}

// Conservative input gate: UTF-8 bytes plus framing allowance, not an exact provider tokenizer.
// The reservation uses the entire configured input ceiling, not this estimate.
export function estimateTokens(...texts) {
  return texts.reduce((n, t) => n + new TextEncoder().encode(String(t || '')).length, 0) + 256;
}

export function validUsage(u) {
  return Boolean(u && Number.isSafeInteger(u.input) && u.input > 0 &&
    Number.isSafeInteger(u.output) && u.output >= 0);
}

export function costUsd(price, inputTokens, outputTokens) {
  return ((inputTokens || 0) * price.priceIn + (outputTokens || 0) * price.priceOut) / 1e6;
}

export function emptyState() {
  return { v: 1, shutdown: null, days: {}, months: {}, minute: [], rounds: {}, requests: {}, providerCap: {}, providerFault: {} };
}
const blankUse = () => ({ calls: 0, input: 0, output: 0, usd: 0, uncertainUsd: 0, uncertainCalls: 0 });
const dayRec = (s, k) => (s.days[k] ||= { responses: 0, transcribes: 0, use: { claude: blankUse(), chatgpt: blankUse() } });
const monthRec = (s, k) => (s.months[k] ||= { use: { claude: blankUse(), chatgpt: blankUse() } });
const r6 = (x) => Math.round(x * 1e6) / 1e6;
const refuse = (status, code, message) => ({ ok: false, status, code, message, retry: false });

function prune(s, now) {
  s.minute = s.minute.filter((t) => t > now - MINUTE);
  for (const k of Object.keys(s.days).sort().slice(0, -3)) delete s.days[k];
  for (const k of Object.keys(s.months).sort().slice(0, -13)) delete s.months[k];
  for (const [k, r] of Object.entries(s.rounds)) if (r.at < now - KEEP_MS) delete s.rounds[k];
  for (const [k, r] of Object.entries(s.requests)) if (r.at < now - KEEP_MS) delete s.requests[k];
}

export function usageReport(s, cfg, now) {
  const k = periodKeys(now, cfg.timeZone);
  const d = s.days[k.day] || { responses: 0, transcribes: 0, use: { claude: blankUse(), chatgpt: blankUse() } };
  const m = s.months[k.month] || { use: { claude: blankUse(), chatgpt: blankUse() } };
  const providers = {};
  for (const a of Object.keys(PREFIX)) {
    const p = cfg.providers[a];
    providers[a] = {
      name: PROVIDER_NAME[a],
      today: { ...d.use[a], usd: r6(d.use[a].usd), budgetUsd: p.dailyUsd },
      month: { ...m.use[a], usd: r6(m.use[a].usd), budgetUsd: p.monthlyUsd },
      providerCapReached: s.providerCap[a] === k.month,
      accountingFault: s.providerFault?.[a] || null,
    };
  }
  return {
    ok: true, enabled: cfg.enabled, shutdown: Boolean(s.shutdown), shutdownAt: s.shutdown?.at || null,
    timeZone: cfg.timeZone, day: k.day, month: k.month,
    responses: { today: d.responses, limit: cfg.dailyResponses, lastMinute: s.minute.filter((t) => t > now - MINUTE).length, perMinute: cfg.perMinute },
    transcribes: { today: d.transcribes, limit: cfg.dailyTranscribes },
    providers,
  };
}

// Mutates state. Returns { ok: true, ... } or a refusal { ok: false, status, code, message, retry: false }.
export function applyOp(s, op, cfg, now) {
  prune(s, now);
  const k = periodKeys(now, cfg.timeZone);
  switch (op?.op) {
    case 'usage': return usageReport(s, cfg, now);

    case 'shutdown':
      s.shutdown = { at: now };
      for (const r of Object.values(s.rounds)) r.stopped = true;
      return { ok: true, shutdown: true };

    case 'resume':
      s.shutdown = null;
      return { ok: true, shutdown: false };

    case 'round': {
      if (!ID_RE.test(String(op.roundId || ''))) return refuse(400, 'bad_round', 'Round id missing.');
      const existing = s.rounds[op.roundId];
      if (existing) return refuse(409, existing.stopped ? 'round_stopped' : 'duplicate_round', 'This round already exists.');
      if (s.shutdown) return refuse(503, 'shutdown', 'Emergency shutdown is on. No agent will answer until you resume the relay.');
      s.rounds[op.roundId] = { at: now, order: op.order, mode: op.mode, stopped: false, answered: {} };
      return { ok: true };
    }

    case 'stop': {
      if (!ID_RE.test(String(op.roundId || ''))) return refuse(400, 'bad_round', 'Round id missing.');
      // A stop for a round not yet registered still blocks it from ever starting.
      const r = (s.rounds[op.roundId] ||= { at: now, order: [], mode: null, stopped: false, answered: {} });
      r.stopped = true; r.stoppedAt = now;
      return { ok: true, stopped: true };
    }

    case 'transcribe': {
      if (s.shutdown) return refuse(503, 'shutdown', 'Emergency shutdown is on.');
      const d = dayRec(s, k.day);
      if (d.transcribes >= cfg.dailyTranscribes) return refuse(429, 'transcribe_limit', `Daily voice limit reached (${cfg.dailyTranscribes}). Please type instead.`);
      d.transcribes += 1;
      return { ok: true };
    }

    case 'reserve': {
      const { requestId, roundId, agent } = op;
      const wrap = Boolean(op.wrap);
      const est = Number(op.estInput);
      if (s.shutdown) return refuse(503, 'shutdown', 'Emergency shutdown is on. No agent will answer until you resume the relay.');
      if (!ID_RE.test(String(requestId || '')) || !ID_RE.test(String(roundId || ''))) return refuse(400, 'bad_request_id', 'Request or round id missing.');
      if (!PROVIDER_NAME[agent]) return refuse(400, 'bad_agent', 'Unknown agent.');
      if (s.requests[requestId]) return refuse(409, 'duplicate_request', 'This request was already sent once; it will not be sent again.');
      const round = s.rounds[roundId];
      if (!round) return refuse(409, 'round_unknown', 'This round was not started.');
      if (round.stopped) return refuse(409, 'round_stopped', 'This round was stopped. No more agent turns.');
      if (op.mode !== undefined && op.mode !== round.mode) return refuse(409, 'mode_mismatch', 'The requested mode does not match the registered round.');
      if (s.providerFault?.[agent]) return refuse(503, 'accounting_fault', `${PROVIDER_NAME[agent]} is paused for an accounting review. No further calls are allowed.`);
      if (!round.order.includes(agent)) return refuse(403, 'not_called', `${PROVIDER_NAME[agent] === 'OpenAI' ? 'ChatGPT' : 'Claude'} was not called on for this round.`);
      const n = round.answered[agent] || 0;
      if (n >= 2 || (n === 1 && !wrap)) return refuse(409, 'already_answered', 'That agent has already answered this round.');
      if (s.providerCap[agent] === k.month) return refuse(429, 'provider_spend_cap', `${PROVIDER_NAME[agent]} spending cap was reached earlier this month. No more calls until next month.`);
      if (!Number.isSafeInteger(est) || est < 1 || est > cfg.maxInputTokens) return refuse(413, 'input_too_long', `This turn is too long to send (about ${est} tokens; the limit is ${cfg.maxInputTokens}). Ask a shorter question or use Independent mode.`);
      if (s.minute.length >= cfg.perMinute) return refuse(429, 'minute_limit', `Limit of ${cfg.perMinute} answers a minute reached. Wait a moment and ask again.`);
      const d = dayRec(s, k.day);
      if (d.responses >= cfg.dailyResponses) return refuse(429, 'daily_limit', `Daily limit of ${cfg.dailyResponses} agent answers reached. The relay opens again tomorrow.`);
      const price = cfg.providers[agent];
      const worst = costUsd(price, cfg.maxInputTokens, MAX_OUTPUT_TOKENS);
      const m = monthRec(s, k.month);
      if (d.use[agent].usd + worst > price.dailyUsd) return refuse(429, 'budget_daily', `${PROVIDER_NAME[agent]} daily budget ($${price.dailyUsd.toFixed(2)}) reached.`);
      if (m.use[agent].usd + worst > price.monthlyUsd) return refuse(429, 'budget_monthly', `${PROVIDER_NAME[agent]} monthly budget ($${price.monthlyUsd.toFixed(2)}) reached.`);
      // Commit: the worst case is counted now and corrected to the real cost when the call settles.
      s.requests[requestId] = { at: now, agent, roundId, worst, inputCeiling: cfg.maxInputTokens, price: { ...price }, day: k.day, month: k.month, settled: false };
      round.answered[agent] = n + 1;
      s.minute.push(now);
      d.responses += 1;
      d.use[agent].calls += 1; d.use[agent].usd += worst;
      m.use[agent].calls += 1; m.use[agent].usd += worst;
      return { ok: true, worstUsd: r6(worst) };
    }

    case 'settle': {
      const r = s.requests[op.requestId];
      if (!r || r.settled) return refuse(409, 'not_reserved', 'Nothing to settle.');
      const price = r.price || cfg.providers[r.agent];
      const verified = op.outcome === 'ok' && validUsage(op.usage);
      const refused = op.outcome === 'provider_error';
      const uncertain = !verified && !refused;
      const actual = verified ? costUsd(price, op.usage.input, op.usage.output) : refused ? 0 : r.worst;
      const delta = actual - r.worst;
      // Never hide an actual overrun. Pause this provider across day/month boundaries
      // until a separately governed ledger review resolves the accounting fault.
      const exceeded = verified && (op.usage.input > (r.inputCeiling || cfg.maxInputTokens) ||
        op.usage.output > MAX_OUTPUT_TOKENS || actual > r.worst + 1e-10);
      if (exceeded) {
        (s.providerFault ||= {})[r.agent] = { at: now, code: 'reservation_exceeded', requestId: op.requestId };
      }
      for (const rec of [s.days[r.day], s.months[r.month]]) {
        if (!rec) continue;
        const u = rec.use[r.agent];
        u.usd = Math.max(0, u.usd + delta);
        if (verified) { u.input += op.usage.input; u.output += op.usage.output; }
        if (uncertain) {
          u.uncertainUsd = (u.uncertainUsd || 0) + r.worst;
          u.uncertainCalls = (u.uncertainCalls || 0) + 1;
        }
      }
      r.settled = true; r.actual = verified ? actual : refused ? 0 : null; r.uncertain = uncertain;
      if (op.providerCap) s.providerCap[r.agent] = r.month;
      return { ok: true, costUsd: r6(actual), uncertain, accountingFault: exceeded, roundStopped: Boolean(s.rounds[r.roundId]?.stopped) };
    }

    default: return refuse(400, 'bad_op', 'Unknown ledger operation.');
  }
}
