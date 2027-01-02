// Faithman voice (Speechify) — generate ONCE, cache, reuse. Dominion1st approved 2026-12-23, TEST SITE ONLY.
//
// Cost rules built in:
// - Text is read server-side from the record (teaching / RHEMA briefing); callers never send text.
// - Cache key = sha256(kind|id|voice|model|text). Storage (Supabase, private bucket "tts-audio"):
//     <kind>/<id>/<key12>/part-NNN.mp3   one paid Speechify call each (<= 2,000 chars)
//     <kind>/<id>/<key12>/part-NNN.lock  claimed with no-overwrite upload before paying
//     <kind>/<id>/<key12>/audio.mp3      assembled file
//     <kind>/<id>/<key12>/ready.json     written LAST — only then is the item "ready"
//     <kind>/<id>/current.json           which key Listen/Download/Living Emblem serve
// - A part that already exists is never paid for again, so retries resume; a claimed part
//   lock blocks concurrent double-generation; nothing is marked ready until audio.mp3 exists.
// - Generation needs a signed-in DIMS administrator + explicit confirm + the exact key the
//   cost estimate was shown for. The API key and voice ID are Worker secrets only.

export const BUCKET = 'tts-audio';
export const KINDS = ['teaching', 'rhema'];
// RHEMA text lives in the daily briefing table, which A1 rule T-SC5 keeps the Worker away from
// while TASK-0378 is under verification. RHEMA stays switched off here until that rule is amended.
export const RHEMA_ENABLED = false;
export const MAX_CHARS = 1900;            // Speechify speech endpoint: 2,000 spoken chars/request
export const LOCK_STALE_MS = 10 * 60 * 1000;
const ID_RE = { teaching: /^[A-Za-z0-9_-]{1,64}$/, rhema: /^[0-9a-f-]{36}$/i };
const SPEECHIFY_URL = 'https://api.speechify.ai/v1/audio/speech';

// ---------- pure helpers ----------
export function validId(kind, id) { return KINDS.includes(kind) && ID_RE[kind].test(String(id || '')); }

export function plainFromMarkdown(md) {
  return String(md || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, m => m)
    .replace(/[*_`~]+/g, '')
    .replace(/^\s*-{3,}\s*$/gm, ' ')
    .replace(/\[(DOMINION APPLICATION|KINGDOM APPLICATION|DECLARATION|[A-Z][A-Z ]{2,40})\]/g, '$1.')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Titles are supplied by the record, not repeated from an opening Markdown heading.
function speechTitleKey(s) {
  return String(s || '').normalize('NFKC').toLocaleLowerCase('en')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
function removeOpeningTitle(body, title) {
  const key = speechTitleKey(title);
  if (!key) return body;
  let lines = String(body || '').split('\n');
  // Support the title on one line or wrapped over two or three lines.
  // Only remove exact normalized matches at the beginning, never body mentions.
  while (lines.length) {
    while (lines.length && !lines[0].trim()) lines.shift();
    let count = 0;
    for (let i = 1; i <= Math.min(5, lines.length); i++) {
      if (speechTitleKey(lines.slice(0, i).join(' ')) === key) { count = i; break; }
    }
    if (!count) break;
    lines.splice(0, count);
  }
  return lines.join('\n').trim();
}
function cleanSpokenDecorations(s) {
  return String(s || '').replace(/[\p{Extended_Pictographic}\uFE0E\uFE0F\u200D]/gu, '')
    .replace(/[ \t]+\n/g, '\n').trim();
}
// Translation labels remain in the written record; only narration omits them.
function omitSpokenKjvLabels(s) {
  return String(s || '').replace(/[ \t]*(?:\([ \t]*KJV[ \t]*\)|\[[ \t]*KJV[ \t]*\])/gi, '');
}
const SPEECH_BOOKS = '(?:[123]\\s+(?:Samuel|Kings|Chronicles|Corinthians|Thessalonians|Timothy|Peter|John)|Song of Solomon|Song of Songs|Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|Ezra|Nehemiah|Esther|Job|Psalms?|Proverbs|Ecclesiastes|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|Acts|Romans|Galatians|Ephesians|Philippians|Colossians|Titus|Philemon|Hebrews|James|Jude|Revelation)';
const SPEECH_REFERENCE = new RegExp('\\b(' + SPEECH_BOOKS + ')\\s+(\\d{1,3}):(\\d{1,3})(?:\\s*[-–—]\\s*(?:(\\d{1,3}):)?(\\d{1,3}))?(?:\\s*\\(KJV\\)|\\s+KJV\\b)?','gi');
function speechReference(_, book, chapter, verse, endChapter, endVerse){
  const spokenBook=book.replace(/^([123])\s+/,(_,n)=>({1:'First ',2:'Second ',3:'Third '}[n]));
  const v=Number(verse);
  if(endChapter) return spokenBook+' chapter '+chapter+', verse '+verse+' through chapter '+endChapter+', verse '+endVerse;
  if(endVerse){
    const join=Number(endVerse)===v+1?' and ':' through ';
    return spokenBook+' chapter '+chapter+', verses '+verse+join+endVerse;
  }
  return spokenBook+' chapter '+chapter+', verse '+verse;
}
function normalizeSpokenReferences(s) {
  return String(s || '').replace(/^[ \t]*[-–—][ \t]+/gm, '').replace(SPEECH_REFERENCE, speechReference).replace(/[ \t]*[–—][ \t]*/g, ', ');
}
export function textForTeaching(row) {
  const title = cleanSpokenDecorations(omitSpokenKjvLabels(row.title)).trim();
  const body = normalizeSpokenReferences(cleanSpokenDecorations(removeOpeningTitle(plainFromMarkdown(omitSpokenKjvLabels(row.content_md)), title)));
  return [title && (/[.!?]$/.test(title) ? title : title + '.'), body].filter(Boolean).join('\n\n').trim();
}
export function textForRhema(row) {
  return [row.rhema_scripture_ref, row.rhema_scripture_text, row.rhema_revelation].map(s => String(s || '').trim()).filter(Boolean).join('.\n\n');
}

// Split at paragraph, then sentence, then word boundaries; every chunk <= max.
export function chunkText(text, max = MAX_CHARS) {
  const out = []; let cur = '';
  const push = s => { s = s.trim(); if (s) out.push(s); };
  const pieces = String(text).split(/\n{2,}/).flatMap(p => p.length <= max ? [p] : (p.match(/[^.!?]+[.!?]+["”’)]*\s*|[^.!?]+$/g) || [p]));
  for (let p of pieces) {
    while (p.length > max) { const cut = p.lastIndexOf(' ', max); const at = cut > max * 0.5 ? cut : max; push(cur); cur = ''; push(p.slice(0, at)); p = p.slice(at); }
    if ((cur + '\n\n' + p).length > max) { push(cur); cur = p; } else cur = cur ? cur + '\n\n' + p : p;
  }
  push(cur);
  return out;
}

// TEST pilot: sentence-level prosody for the approved New Year blessing only.
// The spoken words and canonical Markdown are unchanged. Other cache keys stay unchanged.
const NEW_YEAR_PILOT = 'happy-new-year-family-2027';
// Owner rejected the dynamic pilot. Retain both cached recordings without another charge.
const NEW_YEAR_DYNAMIC_ENABLED = false;
const REJECTED_NEW_YEAR_KEY = '2519856b0356d75254f88330b66e3b029c3d09000b4cc58f0913a10d5e252cd4';
const ORIGINAL_NEW_YEAR_KEY = '64f77878f1e9e82bd921a7566b2b8c0314b11aa65bd3571e225e15c4866b7e54';
const PROSODY_PILOT = 'faithman-family-dynamic-v1';
function xmlEscape(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function pilotProsody(text) {
  const rules = [
    [/^FAMILY, HAPPY NEW YEAR!/i, 'rate="+3%" pitch="+5%" volume="+4dB"', 550],
    [/^May you experience/i, 'rate="-4%" pitch="+2%" volume="+2dB"', 450],
    [/^Time is precious\./i, 'rate="-12%" pitch="-3%" volume="+3dB"', 650],
    [/^Once it is spent/i, 'rate="-7%" volume="+2dB"', 400],
    [/^Stop wasting your time/i, 'rate="-4%" pitch="+3%" volume="+5dB"', 650],
    [/^If you have a vision/i, 'rate="-3%" pitch="+2%" volume="+3dB"', 350],
    [/^Don’t give up!/i, 'rate="+4%" pitch="+5%" volume="+5dB"', 550],
    [/^Remember what the Apostle Paul wrote:/i, 'rate="-10%" pitch="-2%" volume="+1dB"', 550],
    [/^Romans chapter /i, 'rate="-8%" volume="+1dB"', 700],
    [/^In 2027, dream big/i, 'rate="+2%" pitch="+4%" volume="+4dB"', 400],
    [/^Keep God first/i, 'rate="-5%" volume="+3dB"', 500],
    [/^Always remember what Jesus said:/i, 'rate="-10%" pitch="-2%" volume="+2dB"', 600],
    [/^“With men this is impossible/i, 'rate="-8%" pitch="+3%" volume="+5dB"', 700],
    [/^Matthew chapter /i, 'rate="-8%" volume="+1dB"', 700],
    [/^Happy New Year\./i, 'rate="-6%" pitch="+2%" volume="+2dB"', 500],
    [/^Love You!/i, 'rate="-7%" volume="+2dB"', 250]
  ];
  return '<speak>'+text.split(/\n{2,}/).map(p=>{
    const rule=rules.find(([re])=>re.test(p));
    // Separate the scripture introductions and quotation when plainFromMarkdown has joined them.
    let spoken=p;
    if(/^Remember what the Apostle Paul wrote:/.test(p)&&p.includes('\n')){
      const i=p.indexOf('\n');
      return '<prosody rate="-8%" volume="+2dB">'+xmlEscape(p.slice(0,i))+'</prosody><break time="500ms"/><prosody rate="-9%" pitch="-2%" volume="+2dB">'+xmlEscape(p.slice(i+1))+'</prosody><break time="550ms"/>';
    }
    if(/^Always remember what Jesus said:/.test(p)&&p.includes('\n')){
      const i=p.indexOf('\n');
      return '<prosody rate="-8%" volume="+2dB">'+xmlEscape(p.slice(0,i))+'</prosody><break time="500ms"/><prosody rate="-8%" pitch="+3%" volume="+5dB">'+xmlEscape(p.slice(i+1))+'</prosody><break time="700ms"/>';
    }
    if(/^Don’t give up!/.test(p)){
      const last=p.indexOf('Try,');
      if(last>=0)return '<prosody rate="-2%" pitch="+3%" volume="+4dB">'+xmlEscape(p.slice(0,last))+'</prosody><break time="220ms"/><prosody rate="+4%" pitch="+5%" volume="+5dB">'+xmlEscape(p.slice(last))+'</prosody><break time="550ms"/>';
    }
    return '<prosody '+(rule?rule[1]:'volume="+2dB"')+'>'+xmlEscape(spoken)+'</prosody><break time="'+(rule?rule[2]:180)+'ms"/>';
  }).join('\n')+'</speak>';
}
export function narrationPlan(kind, id, row) {
  const text = kind === 'teaching' ? textForTeaching(row) : textForRhema(row);
  const chunks = chunkText(text);
  if(kind !== 'teaching' || id !== NEW_YEAR_PILOT || !NEW_YEAR_DYNAMIC_ENABLED) return {text, chunks, keyText:text, profile:'standard'};
  const inputs=chunks.map(pilotProsody);
  return {text, chunks:inputs, keyText:PROSODY_PILOT+'\n'+JSON.stringify(inputs), profile:PROSODY_PILOT};
}

export async function sha256Hex(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}
export async function cacheKey({ kind, id, voice, model, text }) { return sha256Hex([kind, id, voice, model || '', text].join('|')); }

export function estimateUsd(chars, env = {}) {
  const per1k = Number(env.SPEECHIFY_EST_USD_PER_1K_CHARS || 0.035); // owner-adjustable estimate
  return Math.round(chars / 1000 * per1k * 100) / 100;
}

// MP3 joining: drop ID3v2/ID3v1 tags and any Xing/Info header frame so the parts play as one file.
function id3v2Len(b) { return (b.length > 10 && b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) ? 10 + ((b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | (b[9] & 127)) + ((b[5] & 0x10) ? 10 : 0) : 0; }
const BR = { 1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] };
const SR = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
export function frameLen(b, i) {
  if (b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) return 0;
  const ver = (b[i + 1] >> 3) & 3, layer = (b[i + 1] >> 1) & 3; if (ver === 1 || layer !== 1) return 0; // Layer III only
  const bri = (b[i + 2] >> 4) & 15, sri = (b[i + 2] >> 2) & 3, pad = (b[i + 2] >> 1) & 1;
  const br = (ver === 3 ? BR[1] : BR[2])[bri], sr = (SR[ver] || [])[sri]; if (!br || !sr) return 0;
  return Math.floor((ver === 3 ? 144000 : 72000) * br / sr) + pad;
}
export function cleanPart(bytes) {
  let b = bytes.subarray(id3v2Len(bytes));
  if (b.length >= 128 && b[b.length - 128] === 0x54 && b[b.length - 127] === 0x41 && b[b.length - 126] === 0x47) b = b.subarray(0, b.length - 128);
  let s = 0; while (s < b.length - 4 && !frameLen(b, s)) s++;
  const fl = frameLen(b, s);
  if (fl) { const head = new TextDecoder('latin1').decode(b.subarray(s, Math.min(s + fl, b.length))); if (head.includes('Xing') || head.includes('Info')) s += fl; }
  return b.subarray(s);
}
export function joinParts(parts) {
  const clean = parts.map(cleanPart); const out = new Uint8Array(clean.reduce((n, p) => n + p.length, 0));
  let o = 0; for (const p of clean) { out.set(p, o); o += p.length; } return out;
}
function b64ToBytes(s) { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
const pad3 = n => String(n).padStart(3, '0');

// ---------- storage (Supabase Storage, service role — server only) ----------
export function store(env, fetchImpl = fetch) {
  const base = `${env.SUPABASE_URL}/storage/v1/object`;
  const auth = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` };
  const enc = p => p.split('/').map(encodeURIComponent).join('/');
  return {
    async get(path, headers = {}) { const r = await fetchImpl(`${base}/${BUCKET}/${enc(path)}`, { method: 'GET', headers: { ...auth, ...headers } }); return r.ok || r.status === 206 ? r : null; },
    async json(path) { const r = await this.get(path); try { return r ? await r.json() : null; } catch (e) { return null; } },
    async bytes(path) { const r = await this.get(path); return r ? new Uint8Array(await r.arrayBuffer()) : null; },
    // overwrite=false is the no-double-generation lock: a second writer gets false.
    async put(path, body, type, overwrite = false) {
      const r = await fetchImpl(`${base}/${BUCKET}/${enc(path)}`, { method: overwrite ? 'PUT' : 'POST', headers: { ...auth, 'content-type': type, 'x-upsert': overwrite ? 'true' : 'false', 'cache-control': '31536000' }, body });
      if (r.ok) return true;
      const t = await r.text().catch(() => '');
      if (r.status === 409 || /Duplicate|already exists/i.test(t)) return false;
      throw new Error(`storage_put_${r.status}`);
    }
  };
}

// ---------- records (read-only) ----------
async function readRecord(env, kind, id, fetchImpl) {
  if (kind !== 'teaching') throw new Error('rhema_disabled');
  const table = 'teachings', select = 'id,title,content_md,audio_url';
  const q = new URLSearchParams({ select, id: `eq.${id}`, limit: '1' });
  const r = await fetchImpl(`${env.SUPABASE_URL}/rest/v1/${table}?${q}`, { method: 'GET', headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, accept: 'application/json' } });
  if (!r.ok) throw new Error('record_lookup_failed');
  const rows = await r.json(); return Array.isArray(rows) ? rows[0] || null : null;
}

function configured(env) { return { speechify: !!(env.SPEECHIFY_API_KEY && env.SPEECHIFY_VOICE_ID), storage: !!(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) }; }

// What the item is now: none / generating / ready / error. No Speechify call is ever made here.
export async function itemStatus(env, kind, id, { fetchImpl = fetch, now = Date.now() } = {}) {
  const cfg = configured(env);
  if (!cfg.storage) return { state: 'unavailable', reason: 'storage_not_configured', configured: cfg };
  const rec = await readRecord(env, kind, id, fetchImpl);
  if (!rec) return { state: 'not_found', configured: cfg };
  if (kind === 'teaching' && rec.audio_url) return { state: 'recorded', source: 'recorded', configured: cfg };
  const {text, chunks, keyText, profile} = narrationPlan(kind, id, rec);
  const voice = env.SPEECHIFY_VOICE_ID || '', model = env.SPEECHIFY_MODEL || '';
  const key = await cacheKey({ kind, id, voice, model, text:keyText });
  const st = store(env, fetchImpl);
  const cur = await acceptedVoiceCurrent(st, kind, id);
  const base = { kind, id, key, chars: text.length, parts: chunks.length, profile, estimated_usd: estimateUsd(text.length, env), configured: cfg };
  const ready = await st.json(`${kind}/${id}/${key.slice(0, 12)}/ready.json`);
  if (ready) return { ...base, state: 'ready', generated_at: ready.generated_at, bytes: ready.bytes, billable_characters: ready.billable_characters };
  if (cur && cur.key) return { ...base, state: 'ready', text_changed: true, generated_at: cur.generated_at, served_key: cur.key };
  const job = await st.json(`${kind}/${id}/${key.slice(0, 12)}/job.json`);
  if (job) {
    if (job.error) return { ...base, state: 'error', error: job.error, failed_at: job.failed_at };
    const age = now - Date.parse(job.started_at || 0);
    return age < LOCK_STALE_MS ? { ...base, state: 'generating', started_at: job.started_at } : { ...base, state: 'error', error: 'stalled', started_at: job.started_at };
  }
  return { ...base, state: 'none' };
}

async function isAdmin(request, env, fetchImpl) {
  const bearer = request.headers.get('authorization') || '';
  if (!/^Bearer\s+\S+$/i.test(bearer) || !env.SUPABASE_PUBLISHABLE_KEY) return false;
  const r = await fetchImpl(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, authorization: bearer } });
  if (!r.ok) return false;
  const u = await r.json().catch(() => null);
  return !!(u && u.app_metadata && u.app_metadata.dims_role === 'administrator');
}

async function speechifyPart(env, input, fetchImpl) {
  const body = { input, voice_id: env.SPEECHIFY_VOICE_ID, audio_format: 'mp3' };
  if (env.SPEECHIFY_MODEL) body.model = env.SPEECHIFY_MODEL;
  const r = await fetchImpl(SPEECHIFY_URL, { method: 'POST', headers: { authorization: `Bearer ${env.SPEECHIFY_API_KEY}`, 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`speechify_${r.status}`);
  const j = await r.json();
  if (!j || !j.audio_data) throw new Error('speechify_no_audio');
  return { bytes: b64ToBytes(j.audio_data), billable: Number(j.billable_characters_count || 0) };
}

// Paid action. Resumable and idempotent: existing parts are reused, claimed parts are skipped.
export async function generate(env, kind, id, { fetchImpl = fetch, now = () => new Date().toISOString() } = {}) {
  const cfg = configured(env);
  if (!cfg.speechify) return { status: 503, body: { error: 'speechify_not_configured', need: ['SPEECHIFY_API_KEY', 'SPEECHIFY_VOICE_ID'] } };
  const rec = await readRecord(env, kind, id, fetchImpl);
  if (!rec) return { status: 404, body: { error: 'not_found' } };
  if (kind === 'teaching' && rec.audio_url) return { status: 409, body: { error: 'has_recorded_audio' } };
  const {text, chunks, keyText, profile} = narrationPlan(kind, id, rec);
  if (!text) return { status: 422, body: { error: 'no_text' } };
  const key = await cacheKey({ kind, id, voice: env.SPEECHIFY_VOICE_ID, model: env.SPEECHIFY_MODEL || '', text:keyText });
  const dir = `${kind}/${id}/${key.slice(0, 12)}`, st = store(env, fetchImpl);
  if (await st.json(`${dir}/ready.json`)) return { status: 200, body: { state: 'ready', key, cached: true, new_calls: 0 } };
  const job = await st.json(`${dir}/job.json`);
  const startedAt = now();
  if (!job || job.error || (Date.now() - Date.parse(job.started_at || 0)) >= LOCK_STALE_MS) await st.put(`${dir}/job.json`, JSON.stringify({ started_at: startedAt, parts: chunks.length }), 'application/json', true);
  let calls = 0, billable = 0, claimed = null;
  try {
    for (let i = 0; i < chunks.length; i++) {
      const part = `${dir}/part-${pad3(i)}.mp3`;
      if (await st.get(part, { range: 'bytes=0-0' })) continue;              // already paid for
      const lock = `${dir}/part-${pad3(i)}.lock`;
      const won = await st.put(lock, JSON.stringify({ at: startedAt }), 'application/json', false);
      if (!won) {
        const l = await st.json(lock);
        if (l && Date.now() - Date.parse(l.at || 0) < LOCK_STALE_MS) return { status: 202, body: { state: 'generating', key, note: 'another request is generating this item' } };
        await st.put(lock, JSON.stringify({ at: startedAt }), 'application/json', true); // stale claim: take it over
      }
      claimed = lock;
      const { bytes, billable: b } = await speechifyPart(env, chunks[i], fetchImpl);
      calls++; billable += b;
      await st.put(part, bytes, 'audio/mpeg', false);
      claimed = null;
    }
    const parts = [];
    for (let i = 0; i < chunks.length; i++) { const b = await st.bytes(`${dir}/part-${pad3(i)}.mp3`); if (!b) throw new Error('part_missing_' + i); parts.push(b); }
    const audio = joinParts(parts);
    await st.put(`${dir}/audio.mp3`, audio, 'audio/mpeg', true);
    const ready = { key, kind, id, generated_at: now(), parts: chunks.length, profile, chars: text.length, bytes: audio.length, billable_characters: billable, new_calls: calls };
    await st.put(`${dir}/ready.json`, JSON.stringify(ready), 'application/json', true);   // only now "ready"
    await st.put(`${kind}/${id}/current.json`, JSON.stringify({ key, generated_at: ready.generated_at }), 'application/json', true);
    return { status: 200, body: { state: 'ready', ...ready } };
  } catch (e) {
    // Release the claim on the part that failed (it was not saved), so an owner retry can resume now.
    if (claimed) await st.put(claimed, JSON.stringify({ at: '1970-01-01T00:00:00Z', released: true }), 'application/json', true).catch(() => {});
    await st.put(`${dir}/job.json`, JSON.stringify({ started_at: startedAt, error: String(e.message || e).slice(0, 80), failed_at: now() }), 'application/json', true).catch(() => {});
    return { status: 502, body: { state: 'error', error: String(e.message || e).slice(0, 80), key, new_calls: calls } };
  }
}

// The one cached file, for Listen / Download / Living Emblem. Never calls Speechify.
async function acceptedVoiceCurrent(st, kind, id) {
  const cur = await st.json(`${kind}/${id}/current.json`);
  if (kind !== 'teaching' || id !== NEW_YEAR_PILOT || NEW_YEAR_DYNAMIC_ENABLED || cur?.key !== REJECTED_NEW_YEAR_KEY) return cur;
  const original = await st.json(`${kind}/${id}/${ORIGINAL_NEW_YEAR_KEY.slice(0,12)}/ready.json`);
  return original?.key === ORIGINAL_NEW_YEAR_KEY ? {key:ORIGINAL_NEW_YEAR_KEY, generated_at:original.generated_at} : null;
}

export async function cachedAudioResponse(env, kind, id, request, { fetchImpl = fetch } = {}) {
  if (!configured(env).storage) return null;
  const st = store(env, fetchImpl);
  const cur = await acceptedVoiceCurrent(st, kind, id);
  if (!cur || !cur.key) return null;
  const r = await st.get(`${kind}/${id}/${cur.key.slice(0, 12)}/audio.mp3`, request.headers.get('range') ? { range: request.headers.get('range') } : {});
  return r;
}

// ---------- HTTP ----------
const J = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
export async function handleTts(request, env, { fetchImpl = fetch } = {}) {
  const url = new URL(request.url);
  if (url.pathname === '/api/tts/status' && request.method === 'GET') {
    const kind = url.searchParams.get('kind'), id = url.searchParams.get('id');
    if (!validId(kind, id)) return J({ error: 'invalid_item' }, 400);
    if (kind === 'rhema' && !RHEMA_ENABLED) return J({ state: 'blocked', reason: 'A1 rule T-SC5: Worker may not read the RHEMA briefing table until Dominion1st amends it' });
    try { return J(await itemStatus(env, kind, id, { fetchImpl })); } catch (e) { return J({ error: 'status_failed' }, 502); }
  }
  if (url.pathname === '/api/tts/generate') {
    if (request.method !== 'POST') return J({ error: 'method_not_allowed' }, 405);
    const b = await request.json().catch(() => ({}));
    if (!validId(b.kind, b.id)) return J({ error: 'invalid_item' }, 400);
    if (b.kind === 'rhema' && !RHEMA_ENABLED) return J({ error: 'rhema_blocked_by_A1_T-SC5' }, 409);
    if (b.confirm !== true || !/^[0-9a-f]{64}$/.test(String(b.key || ''))) return J({ error: 'confirmation_required' }, 400);
    if (!(await isAdmin(request, env, fetchImpl))) return J({ error: 'administrator_required' }, 403);
    const s = await itemStatus(env, b.kind, b.id, { fetchImpl });
    if (s.state === 'ready' && !s.text_changed) return J({ state: 'ready', cached: true, new_calls: 0, key: s.key });
    if (s.key !== b.key) return J({ error: 'estimate_out_of_date', key: s.key, estimated_usd: s.estimated_usd }, 409);
    if (s.state === 'generating') return J({ state: 'generating', key: s.key }, 202);
    const out = await generate(env, b.kind, b.id, { fetchImpl });
    return J(out.body, out.status);
  }
  return null;
}
