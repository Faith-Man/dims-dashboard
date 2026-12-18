// TASK-0375 — Agent Voice Relay (TEST ONLY). Pure logic, no I/O, so it can be unit-tested.
// Design: DIMS-v3 "Agent Voice Relay — Design Draft v0.2" (ChatGPT amendments 1–3 adopted).

export const AGENTS = {
  claude: { id: 'claude', name: 'Claude', aliases: ['claude', 'cloud', 'clod'] },
  chatgpt: { id: 'chatgpt', name: 'ChatGPT', aliases: ['chatgpt', 'chat gpt', 'gpt', 'chat'] },
};
// Display order of the agents only. Nobody answers by default: Dominion1st chooses who speaks each time. Nikao joins later.
export const DEFAULT_ORDER = ['claude', 'chatgpt'];
export const CONTROLS = ['stop', 'hold', 'resume', 'next', 'wrap', 'over'];
export const MODES = ['independent', 'discussion'];

const CONTROL_WORDS = {
  stop: ['stop', 'stop stop', 'quiet', 'silence', 'cancel'],
  hold: ['hold', 'hold on', 'pause', 'wait'],
  resume: ['resume', 'continue', 'go on', 'go ahead'],
  next: ['next', 'next one', 'skip'],
  wrap: ['wrap', 'wrap up', 'wrap it up', 'close it out'],
  over: ['over', 'over and out', 'end round', 'thats all', 'that is all', 'done'],
};

export function norm(s) {
  return String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[’']/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function agentIn(word) {
  for (const a of Object.values(AGENTS)) if (a.aliases.includes(word)) return a.id;
  return null;
}

// Parse ONLY Dominion1st's own push-to-talk transcript. Agent text must never be passed here.
// Returns { control?, order?, only?, mode?, question }.
export function parseUtterance(text) {
  let t = norm(text);
  const out = { question: '' };
  if (!t) return out;
  // A whole utterance that is just a control word.
  for (const [ctl, words] of Object.entries(CONTROL_WORDS)) if (words.includes(t)) return { ...out, control: ctl };
  // Mode switch at the start: "discussion mode, ..." / "independent ..."
  let m = t.match(/^(independent|independently|discussion|discuss)( mode)?\b\s*/);
  if (m) { out.mode = m[1].startsWith('indep') ? 'independent' : 'discussion'; t = t.slice(m[0].length); }
  // "only claude" / "just chatgpt" / "claude only"
  m = t.match(/^(?:only|just) (chat gpt|chatgpt|gpt|claude)\b\s*/) || t.match(/^(chat gpt|chatgpt|claude) only\b\s*/);
  if (m) { out.only = agentIn(m[1]); t = t.slice(m[0].length); }
  // "chatgpt first" / "claude then chatgpt"
  m = t.match(/^(chat gpt|chatgpt|gpt|claude) first\b\s*/);
  if (m) { const first = agentIn(m[1]); out.order = [first, ...DEFAULT_ORDER.filter((x) => x !== first)]; t = t.slice(m[0].length); }
  m = t.match(/^(chat gpt|chatgpt|claude) then (chat gpt|chatgpt|claude)\b\s*/);
  if (m) { const a = agentIn(m[1]); const b = agentIn(m[2]); if (a && b && a !== b) out.order = [a, b]; t = t.slice(m[0].length); }
  out.question = String(text || '').trim() && t ? cutPrefix(String(text).trim(), t) : '';
  return out;
}

// Keep the original wording (case, punctuation) of the question part after any command prefix.
function cutPrefix(original, normalizedRest) {
  const words = normalizedRest.split(' ').length;
  const origWords = original.split(/\s+/);
  return origWords.slice(Math.max(0, origWords.length - words)).join(' ').replace(/^[,.:;\-\s]+/, '');
}

export function resolveOrder({ order, only } = {}, available = DEFAULT_ORDER) {
  if (only && available.includes(only)) return [only];
  const picked = (Array.isArray(order) ? order : []).filter((a, i, arr) => available.includes(a) && arr.indexOf(a) === i);
  return picked; // nothing picked => nobody answers
}

export const BRIEF = `You are taking part in the Dominion1st Agent Voice Relay (TEST ONLY, TASK-0375).
Dominion1st (H. Michael Daniels) is the Founder and Executive Authority of Dominion1st Ministries and of DIMS/DOME, his ministry management system. He makes every final decision.
Your answer will be read aloud to him, so: speak plainly, no markdown, no lists of more than a few items, no URLs, and keep it under about 150 words unless he asks for more.
You are one of several AI agents answering in turn. Answer for yourself only; do not speak for the other agents.
You speak only because Dominion1st called on you for this turn. Speak only for this turn.
End every answer with the single word "Over." as its last word, so he knows you have finished.
You cannot take actions from this relay. You can only advise. Never claim something was done.
Use only the DIMS records given below as facts about his system; if they don't answer it, say what is unverified.
In ministry wording, Adam's sin is called "man's rebellion", never "the fall".`;

export function buildPrompt({ agent, question, mode, prior = [], records = [], wrap = false }) {
  const me = AGENTS[agent]?.name || agent;
  const parts = [BRIEF, `You are ${me}.`];
  if (records.length) {
    parts.push('DIMS records found for this question (read-only search):\n' + records.slice(0, 8).map((r) =>
      `- ${r.ref} — ${r.title} (${r.source}; status ${r.status || 'unknown'})${r.snippet ? ': ' + String(r.snippet).slice(0, 220) : ''}`).join('\n'));
  } else parts.push('No DIMS records were found for this question.');
  let user = String(question || '').slice(0, 4000);
  if (mode === 'discussion' && prior.length) {
    user += '\n\nEarlier answers this round (respond to them where useful, briefly):\n' +
      prior.slice(0, 3).map((p) => `${AGENTS[p.agent]?.name || p.agent}: ${String(p.text).slice(0, 3000)}`).join('\n\n');
  }
  if (wrap) user += '\n\nDominion1st has asked you to wrap up: give a one-paragraph close.';
  return { system: parts.join('\n\n'), user };
}

export function transcriptMarkdown({ startedAt, rounds }) {
  const lines = [`Agent Voice Relay transcript — TEST (TASK-0375)`, `Session started: ${startedAt}`, ''];
  rounds.forEach((r, i) => {
    lines.push(`Round ${i + 1} · ${r.at} · mode: ${r.mode} · order: ${r.order.map((a) => AGENTS[a]?.name || a).join(', ')}`);
    lines.push(`Dominion1st: ${r.question}`);
    for (const a of r.answers) lines.push(`${AGENTS[a.agent]?.name || a.agent}${a.status && a.status !== 'done' ? ` (${a.status})` : ''}: ${a.text || ''}`);
    if (r.controls?.length) lines.push(`Controls used: ${r.controls.join(', ')}`);
    lines.push('');
  });
  return lines.join('\n');
}

// Speaking protocol: every agent turn ends with "Over." (added if the model forgot).
// An agent's own "Over." is never parsed as a control; only Dominion1st's input is.
export function ensureOver(text) {
  const t = String(text || '').trim().replace(/(^|[.!?]["')\]]*\s+)over(\s+and\s+out)?[.!]*$/i, '$1').trim();
  return (t ? t + ' ' : '') + 'Over.';
}
