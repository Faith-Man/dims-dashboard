// GEGRAPTAI™ DDBB — scheduled delivery, TEST SITE ONLY (TASK-0011; King's decision 2026-12-28 1:42 PM ET:
// server timed job, proven today with a manual/test trigger, then daily at 6:00 AM ET).
//
// Why not a Worker Cron Trigger: Cloudflare runs Cron Triggers on the production deployment only, never on a
// preview version, and this test site is a preview version. The timer therefore lives in the DIMS database:
// Supabase pg_cron calls POST /api/gegraptai/ddbb-scheduled at 10:00 and 11:00 UTC; this handler proceeds only
// when it is 6 AM in New York (so daylight-saving time is handled), or when force=true (manual test trigger).
//
// What it does (server side, same code paths the Generate button uses in the browser):
//   1. gathers the live module data snapshot (teachings, GRĒGOREŌ watch, TETELESTAI projects/tasks under Rule B);
//   2. LOGOS from the King James Version via the existing /api/gegraptai/logos handler;
//   3. RHEMA with KJV-verified supporting passage via /api/gegraptai/rhema;
//   4. Recommendation / Directives / Confession via /api/gegraptai/compose;
//   5. saves the run (data snapshot) to public.ddbb_test_runs — a test-only table. It never touches the
//      published-briefing table or the shared runs table the production page reads (A1/TASK-0378 T-SC5).
// The GEGRAPTAI page writes the document from this saved snapshot, so it reads the same on every device and re-read.
import { ruleB } from '../assets/dome-rule-b.js';
import { INTERNAL } from './internal-call.js';
import { runDigest } from '../assets/ddbb-integrity.js'; // saved-render integrity (TASK-0011)

const TZ = 'America/New_York';
export const RUN_ATTEMPTS = 2; // bounded: one build plus one retry
export const isRunHour = ny => ny.hour === 6; // the timer fires at 10:00 and 11:00 UTC; only the one that is 6 AM in New York runs (EST and EDT)
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

export function nyParts(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), id: `DDBB-${p.year}${p.month}${p.day}-${p.hour}${p.minute}${p.second}`,
    stamp: d.toLocaleString('en-US', { timeZone: TZ, dateStyle: 'medium', timeStyle: 'short' }),
    time: d.toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit', second: '2-digit' }) };
}

function rest(env) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const base = `${env.SUPABASE_URL}/rest/v1/`;
  const h = { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' };
  return {
    async get(path) { const r = await fetch(base + path, { headers: h }); if (!r.ok) throw new Error(`read ${path.split('?')[0]} ${r.status}`); return r.json(); },
    async insert(table, row) { const r = await fetch(base + table, { method: 'POST', headers: { ...h, prefer: 'return=representation' }, body: JSON.stringify(row) }); if (!r.ok) { const e = new Error(`insert ${table} ${r.status}: ${(await r.text()).slice(0, 200)}`); e.status = r.status; throw e; } return (await r.json())[0]; }
  };
}

const RAC = x => { const n = Number(x && x.system_rac); return n >= 1 && n <= 5 ? n : null; };
const isHigh = x => { const n = RAC(x); return n !== null && n <= 2; };
const isOpenRow = r => ruleB(r) === 'open';

// Mirrors liveContext() in gegraptai/report-center.js (same columns, order, limits and Rule B filters).
async function gatherContext(db, ny) {
  const ctx = { signedIn: true, stamp: ny.stamp, hour: ny.hour, server: true };
  const [teach, peace, draft, counts, projects, tasks] = await Promise.all([
    db.get('teachings?select=title,series,published_date,summary&status=eq.published&order=published_date.desc.nullslast,title.asc&limit=2'),
    db.get(`peace_safety_briefs?select=*&brief_date=lte.${ny.date}&order=brief_date.desc&limit=1`),
    db.get('teachings?select=title,summary,created_at&status=eq.draft&order=created_at.desc&limit=1'),
    db.get('teachings?select=status,library_added_at&limit=2000'),
    db.get('projects?select=id,project_number,title,stream,status,verification_status,action_owner,system_rac,dea_rank_in_rac,readiness,next_action,percent_complete,target_date&order=system_rac.asc.nullslast,dea_rank_in_rac.asc.nullslast,project_number.asc&limit=120'),
    db.get('tasks?select=task_number,project_id,title,status,action_owner,system_rac,dea_rank_in_rac,readiness,verification_status,target_date,completed_date,next_action,percent_complete&order=system_rac.asc.nullslast,dea_rank_in_rac.asc.nullslast,task_number.asc&limit=500')
  ]);
  ctx.teachings = teach || []; ctx.peace = (peace || [])[0] || null; ctx.draft = (draft || [])[0] || null;
  const c = { draft: 0, approved: 0, activeProgress: 0, activePublishing: 0, published: 0, archived: 0, institutionalized: 0 };
  for (const t of counts || []) { const st = String(t.status || '').toLowerCase(); if (st === 'active') t.library_added_at ? c.activePublishing++ : c.activeProgress++; else if (st in c) c[st]++; }
  ctx.tcount = c;
  ctx.projects = (projects || []).filter(isOpenRow).map(p => ({ ...p, number: p.project_number, _kind: 'project' }));
  ctx.tasks = (tasks || []).filter(isOpenRow).map(x => ({ ...x, number: x.task_number, _kind: 'task' }));
  ctx.awaiting = (tasks || []).filter(x => ruleB(x) === 'waiting').map(x => ({ ...x, number: x.task_number }));
  ctx.overdue = ctx.tasks.filter(x => x.target_date && x.target_date < ny.date);
  ctx.high = [...ctx.projects, ...ctx.tasks].filter(isHigh);
  return ctx;
}

// Calls an existing GEGRAPTAI handler inside this same Worker (no network hop, same code as the browser path).
async function callApi(inner, env, origin, path, body) {
  const res = await inner.fetch(new Request(origin + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), env, { internal: INTERNAL });
  let j = null; try { j = await res.json(); } catch { /* not JSON */ }
  return { ok: res.ok, status: res.status, j };
}

const strip = s => String(s ?? '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

export async function buildScheduledRun(inner, env, origin, ny) {
  const db = rest(env);
  const ctx = await gatherContext(db, ny);
  const b = { _live: true, briefing_date: ny.date, sections: {} };
  const t0 = Date.now();
  // 2. LOGOS (King James Version)
  const context = [ctx.projects.slice(0, 3).map(p => p.title).join('; '), ctx.peace && ctx.peace.watchpoints && ctx.peace.watchpoints[0] && strip(ctx.peace.watchpoints[0].title)].filter(Boolean).join(' | ');
  const lg = await callApi(inner, env, origin, '/api/gegraptai/logos', { context });
  if (lg.ok && lg.j && lg.j.text) {
    b.logos_scripture_ref = lg.j.ref; b.logos_scripture_text = lg.j.text; b.logos_revelation = lg.j.revelation;
    b._logos = { selected_by: lg.j.selected_by, source: lg.j.source, revelation_by: lg.j.revelation_by };
  }
  // 3. RHEMA, supporting passage verified against the KJV (fails closed: none shown if unverified)
  // One retry: an unattended 6 AM run has no one to press Generate again.
  for (let attempt = 0; b.logos_scripture_text && !b._rhemaWord && attempt < 2; attempt++) {
    const rh = await callApi(inner, env, origin, '/api/gegraptai/rhema', { purpose: 'daily', logos_ref: b.logos_scripture_ref, logos_text: b.logos_scripture_text, context: [ctx.projects.slice(0, 3).map(p => p.title).join('; ')].filter(Boolean).join(' | ') });
    if (rh.ok && rh.j && rh.j.supporting_text && rh.j.exposition) b._rhemaWord = rh.j;
    b._rhemaAttempts = attempt + 1;
  }
  // 4. Recommendation / Directives / Confession (mirrors composeLive)
  const lines = [
    'Top priorities: ' + ctx.projects.slice(0, 4).map(x => `${strip(x.title)} (RAC ${x.system_rac || '?'})${x.next_action ? ' — next: ' + strip(x.next_action).slice(0, 140) : ''}`).join('; '),
    `Awaiting verification: ${ctx.awaiting.length}${ctx.awaiting.length ? ' — ' + ctx.awaiting.slice(0, 3).map(x => strip(x.title)).join('; ') : ''}`,
    `Overdue tasks: ${ctx.overdue.length}. Open projects: ${ctx.projects.length}. Open tasks: ${ctx.tasks.length}.`
  ];
  if (ctx.teachings[0]) lines.push(`Latest teaching: ${strip(ctx.teachings[0].title)}`);
  if (b._rhemaWord && b._rhemaWord.title) lines.push(`RHEMA title: ${b._rhemaWord.title}`);
  const w = ctx.peace, world = [w && strip(w.global_overview), w && (w.watchpoints || []).slice(0, 3).map(x => strip(x.title)).join('; ')].filter(Boolean).join('\n');
  b._composeTried = true;
  const c0 = Date.now();
  const cp = await callApi(inner, env, origin, '/api/gegraptai/compose', { logos_ref: b.logos_scripture_ref, logos_text: b.logos_scripture_text, context: lines.join('\n'), world });
  b._composeInfo = `${cp.j && cp.j.model ? `answered by ${String(cp.j.model).split(' + ').map(m => m.split('/').pop()).filter((m, i, a) => a.indexOf(m) === i).join(' + ')} · ` : ''}${(Math.round((Date.now() - c0) / 100) / 10).toLocaleString('en-US')} s`;
  if (cp.ok && cp.j && (cp.j.directives || cp.j.confession || cp.j.bridge)) { b._composed = cp.j; if (cp.j.partial) b._composeReason = cp.j.partial; }
  else { b._composed = null; b._composeReason = (cp.j && (cp.j.reason || cp.j.error)) || `HTTP ${cp.status}`; }
  b._runId = ny.id; b._runAt = ny.time;
  return { b, ctx, seconds: Math.round((Date.now() - t0) / 100) / 10 };
}

// A signed-in DIMS user (Supabase session) may run the NON-SAVING test trigger. Checked with Supabase Auth on every call.
async function signedInUser(request, env) {
  const auth = request.headers.get('authorization') || '';
  if (!/^Bearer\s+\S+/.test(auth)) return null;
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, authorization: auth } });
  if (!r.ok) return null;
  const u = await r.json().catch(() => null);
  return u && u.id ? { id: u.id, email: u.email || null } : null;
}

// The saved row for exactly this New York date and trigger (and run id, for a manual run), or null. Throws if unreadable.
async function savedRun(db, date, trigger, runId = null) {
  const rows = await db.get(`ddbb_test_runs?select=run_id,run_date,trigger&run_date=eq.${date}&trigger=eq.${trigger}${runId ? `&run_id=eq.${runId}` : ''}&limit=1`);
  const r = rows && rows[0];
  return r && r.run_date === date && r.trigger === trigger && (!runId || r.run_id === runId) ? r : null;
}

async function authorized(request, env) {
  const token = request.headers.get('x-ddbb-token') || '';
  if (!token || !env.SUPABASE_SERVICE_ROLE_KEY) return false;
  const rows = await rest(env).get('ddbb_scheduler_config?select=token&id=eq.1');
  const want = rows && rows[0] && rows[0].token;
  if (!want || want.length !== token.length) return false;
  let diff = 0; for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ token.charCodeAt(i);
  return diff === 0;
}

export async function handleScheduledDDBB(request, env, inner) {
  if (request.method !== 'POST') return json({ error: 'POST only' }, 405);
  let tokenOk = false;
  try { tokenOk = await authorized(request, env); } catch { tokenOk = false; } // config table not created yet → token path unavailable
  const user = tokenOk ? null : await signedInUser(request, env);
  if (!tokenOk && !user) return json({ error: 'not authorized' }, 401);
  let body = {}; try { body = await request.json(); } catch { /* empty body */ }
  const ny = nyParts();
  const origin = new URL(request.url).origin;
  if (!tokenOk) {
    // NON-SAVING test trigger (Dominion1st 2026-12-28 1:49 PM: continue the non-destructive test trigger; no database change).
    const { b, ctx, seconds } = await buildScheduledRun(inner, env, origin, ny);
    const sub = `Server test run · ${ny.id} · built ${ny.time} ET by the DIMS server from live module records · NOT SAVED (manual check; the daily 6:00 AM timer saves its own run on the test site)`;
    console.log(JSON.stringify({ event: 'ddbb_server_test_run', run_id: ny.id, by: user.email, seconds, logos: !!b.logos_scripture_text, rhema: !!b._rhemaWord, composed: !!b._composed }));
    return json({ ok: true, saved: false, run: { server: true, trigger: 'manual-test', id: ny.id, date: ny.date, sub, b, ctx, at: new Date().toISOString() }, seconds, logos: b.logos_scripture_ref || null, rhema_verified: !!b._rhemaWord, composed: !!b._composed, compose_reason: b._composeReason || null, open_projects: ctx.projects.length, open_tasks: ctx.tasks.length });
  }
  const force = body.force === true, trigger = force ? 'manual-test' : 'scheduled-6am';
  if (!force && !isRunHour(ny)) return json({ skipped: true, reason: `it is ${ny.hour}:00 in New York, not 6 AM`, date: ny.date });
  const db = rest(env);
  // Bounded whole-run retry (3N1 msgs 45 and 82): at most RUN_ATTEMPTS tries, and the "already saved?" read is inside
  // the retry, so one failed read does not lose the day. A 409 alone is not proof that today is done: the exact saved
  // row must be read back, otherwise the attempt counts as failed.
  let last = null;
  for (let attempt = 1; attempt <= RUN_ATTEMPTS; attempt++) {
    const at = attempt === 1 ? ny : { ...nyParts(), date: ny.date, hour: ny.hour }; // a retry gets its own run id, same day
    try {
      if (!force) {
        const done = await savedRun(db, ny.date, trigger);
        if (done) return json({ skipped: true, reason: 'today’s 6 AM run already exists', run_id: done.run_id, date: ny.date, attempt });
      }
      const { b, ctx, seconds } = await buildScheduledRun(inner, env, origin, at);
      const sub = `Scheduled delivery · Run ${at.id} · built ${at.time} ET by the DIMS server from live module records (${trigger === 'manual-test' ? 'manual test trigger' : 'daily 6:00 AM timer'}) · test site · reads the same every time`;
      const row = await db.insert('ddbb_test_runs', { run_id: at.id, run_date: ny.date, trigger, sub, meta: { b, ctx, version: 'ddbb-scheduled-v2', seconds, attempt, digest: await runDigest(b, ctx) } });
      console.log(JSON.stringify({ event: 'ddbb_scheduled_run', run_id: at.id, trigger, seconds, attempt, logos: !!b.logos_scripture_text, rhema: !!b._rhemaWord, composed: !!b._composed }));
      return json({ ok: true, run_id: row.run_id, run_date: row.run_date, trigger, seconds, attempt, logos: b.logos_scripture_ref || null, rhema_verified: !!b._rhemaWord, composed: !!b._composed, compose_reason: b._composeReason || null, open_projects: ctx.projects.length, open_tasks: ctx.tasks.length, awaiting: ctx.awaiting.length, overdue: ctx.overdue.length });
    } catch (e) {
      last = e;
      if (e && e.status === 409) {
        let saved = null, readError = null;
        try { saved = await savedRun(db, ny.date, trigger, force ? at.id : null); } catch (r) { readError = r; }
        if (saved) { console.log(JSON.stringify({ event: 'ddbb_scheduled_duplicate', run_id: saved.run_id, date: ny.date, trigger, attempt, confirmed: true })); return json({ skipped: true, reason: 'a run for today was saved by another call (duplicate refused and the saved row confirmed)', run_id: saved.run_id, date: ny.date }); }
        last = new Error(readError ? `save refused (409) and the saved row could not be read: ${readError.message}` : `save refused (409) but no ${trigger} row exists for ${ny.date}`);
        console.log(JSON.stringify({ event: 'ddbb_scheduled_conflict_unconfirmed', run_id: at.id, date: ny.date, trigger, attempt }));
      }
      console.log(JSON.stringify({ event: 'ddbb_scheduled_attempt_failed', run_id: at.id, trigger, attempt, error: String(last && last.message || last).slice(0, 300) }));
    }
  }
  console.log(JSON.stringify({ event: 'ddbb_scheduled_failed', run_id: ny.id, date: ny.date, trigger, attempts: RUN_ATTEMPTS, error: String(last && last.message || last).slice(0, 300) }));
  return json({ ok: false, error: 'the run failed after ' + RUN_ATTEMPTS + ' attempts', date: ny.date, detail: String(last && last.message || last).slice(0, 300) }, 500);
}
