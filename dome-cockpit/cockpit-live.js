// TASK-0378 Gate 1 (RAQIA test build) — live tiles for the DOME cockpit.
// Reads only. Every number comes from the live records at page load; nothing is cached or sampled.
// Counting rule: Rule B (Dominion1st 2026-12-19) from /assets/dome-rule-b.js.
// GRĒGOREŌ goes Stale after 30 hours without a new brief (Dominion1st ruling 2026-12-19).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { tally } from '/assets/dome-rule-b.js?v=20261220';

const sb = createClient('https://sdquzhsylqpbhrmqjqgk.supabase.co', 'sb_publishable_volaz6N52Pc4rdh8a4dfEw_MjJ73How');
const STALE_HOURS = 30;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clean = s => { const t = document.createElement('textarea'); t.innerHTML = String(s ?? ''); return t.value.replace(/\u00a0/g, ' '); };
const et = d => new Date(d).toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short' }) + ' ET';
const todayET = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const body = id => document.querySelector(`#${id} .tbody`);
const setState = (id, cls) => { const el = document.getElementById(id); el.classList.remove('live-ok', 'stale', 'err'); if (cls) el.classList.add(cls); };

async function tetelestai() {
  const id = 'tTet';
  try {
    const { data: s } = await sb.auth.getSession();
    if (!s || !s.session) {
      setState(id, null);
      body(id).innerHTML = 'Sign in to see live counts. No numbers are shown until the live records load. <button type="button" class="lbtn" id="liveSignIn">Sign in</button>';
      document.getElementById('liveSignIn').onclick = async () => { await import('/dome-sign-in.js'); const t = setInterval(async () => { const { data } = await sb.auth.getSession(); if (data && data.session) { clearInterval(t); tetelestai(); } }, 1500); };
      return;
    }
    const [p, t] = await Promise.all([
      sb.from('projects').select('status,verification_status,target_date').limit(1000),
      sb.from('tasks').select('status,verification_status,target_date').limit(5000)
    ]);
    if (p.error || t.error) throw new Error((p.error || t.error).message);
    const today = todayET(), P = tally(p.data, today), T = tally(t.data, today);
    setState(id, 'live-ok');
    body(id).innerHTML = `<div class="big"><b>${T.open}</b> open tasks · <b>${P.open}</b> open projects</div>
      <div class="small">Tasks: ${T.overdue} overdue · ${T.blocked} blocked or on hold · ${T.waiting} waiting on verification · ${T.closed} closed · ${T.parked} parked · ${T.cancelled} cancelled · ${T.total} in all</div>
      <div class="small">Projects: ${P.waiting} waiting · ${P.closed} closed · ${P.parked} parked · ${P.total} in all</div>
      <div class="asof">Counted by Rule B · Data as of ${esc(et(Date.now()))}</div>
      <a class="lnk" href="/tetelestai/">Open TETELESTAI™ →</a>`;
  } catch (e) {
    setState(id, 'err');
    body(id).innerHTML = '<b>Could not load — live data unavailable.</b>';
  }
}

async function gregoreo() {
  const id = 'tGre';
  try {
    const { data, error } = await sb.from('peace_safety_briefs')
      .select('brief_date,created_at,observed_at,source_count,generation_status,watchpoints')
      .order('brief_date', { ascending: false }).order('created_at', { ascending: false }).limit(1);
    if (error) throw new Error(error.message);
    const b = (data || [])[0];
    if (!b) { setState(id, null); body(id).innerHTML = '<b>No GRĒGOREŌ brief recorded.</b>'; return; }
    const seen = b.observed_at || b.created_at;
    const ageH = (Date.now() - new Date(seen).getTime()) / 36e5;
    const stale = ageH > STALE_HOURS;
    const watch = (Array.isArray(b.watchpoints) ? b.watchpoints : []).slice().sort((x, y) => (x.rank || 99) - (y.rank || 99)).slice(0, 3);
    const badge = b.generation_status !== 'published' ? '<span class="badge">Scoring: fallback</span>' : '';
    setState(id, stale ? 'stale' : 'live-ok');
    body(id).innerHTML = `${stale ? `<div class="stalebar">Stale — last brief ${esc(b.brief_date)}, not updated in over ${STALE_HOURS} hours.</div>` : ''}
      <div class="big">Brief of <b>${esc(new Date(b.brief_date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }))}</b> · ${esc(b.source_count ?? '—')} sources ${badge}</div>
      ${watch.length ? `<ol class="watch">${watch.map(w => `<li><span class="pri">${esc(w.priority || '')}</span> ${esc(clean(w.title))}</li>`).join('')}</ol>` : '<div class="small">No watch concerns listed in this brief.</div>'}
      <div class="asof">Data as of ${esc(et(seen))}</div>
      <a class="lnk" href="/gregoreo/">Open GRĒGOREŌ™ →</a>`;
  } catch (e) {
    setState(id, 'err');
    body(id).innerHTML = '<b>Could not load — live data unavailable.</b>';
  }
}

tetelestai();
gregoreo();
