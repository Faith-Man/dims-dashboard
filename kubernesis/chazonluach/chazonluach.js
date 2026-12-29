// CHAZONLUACH™ test screen (TASK-0083). Reads the live ZERA tables (zera_seeds, zera_links,
// zera_stage_history) with the signed-in session; RLS allows authenticated reads only.
// The King promotion gate checks the request and describes the change. On RAQIA (test) it saves
// nothing (ruling E2, guardedWrite). Saving needs an approved King-only database function first.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SHARED_WRITES_ENABLED, guardedWrite } from '/assets/dome-write-guard.js?v=20261220a';
import { DVP, HOLDING, ALL_STAGES, stageLabel, groupByStage, nextStage, isKing, checkPromotion, historyFor, linksFor } from './chazonluach-core.js?v=20261229a';

const sb = createClient('https://sdquzhsylqpbhrmqjqgk.supabase.co', 'sb_publishable_volaz6N52Pc4rdh8a4dfEw_MjJ73How');
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const when = d => d ? new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';
const dateOnly = d => d ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? d + 'T12:00:00' : d).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '—';
const COLORS = { revelation: '#6a35c7', preparation: '#0c6fb8', communication: '#0d8a6b', implementation: '#c06a0a', manifestation: '#a97800', deferred: '#4b5876', retired: '#5a5a5a' };
const pill = k => `<span class="cz-pill" style="background:${COLORS[k] || '#4b5876'}">${esc(stageLabel(k))}</span>`;

let session = null, data = { seeds: [], links: [], history: [] };

const refLink = l => {
  if (l.link_type === 'task') return `<a href="../../tetelestai/?task=${encodeURIComponent(l.ref)}">${esc(l.ref)}</a>`;
  if (l.link_type === 'project') return `<a href="../../tetelestai/?project=${encodeURIComponent(l.ref)}">${esc(l.ref)}</a>`;
  if (/^https:\/\//.test(l.ref)) return `<a href="${esc(l.ref)}" target="_blank" rel="noopener">${esc(l.ref)}</a>`;
  return esc(l.ref);
};

async function load() {
  $('#czStatus').textContent = 'Loading…';
  try { ({ data: { session } } = await sb.auth.getSession()); } catch { session = null; }
  if (!session) return signedOut();
  const [s, l, h] = await Promise.all([
    sb.from('zera_seeds').select('*').order('seed_number'),
    sb.from('zera_links').select('*'),
    sb.from('zera_stage_history').select('*').order('changed_at', { ascending: false })
  ]);
  const err = s.error || l.error || h.error;
  if (err) { $('#czMain').innerHTML = `<div class="cz-note">Could not read ZERA: ${esc(err.message)}</div>`; $('#czStatus').textContent = 'Read failed'; return; }
  data = { seeds: s.data || [], links: l.data || [], history: h.data || [] };
  render();
  $('#czStatus').textContent = `● Connected to ZERA · ${data.seeds.length} seeds · ${data.links.length} links · ${data.history.length} history entries · read ${when(new Date())}${isKing(session) ? ' · King' : ''}`;
}

function signedOut() {
  $('#czStatus').textContent = 'Signed out';
  $('#czMain').innerHTML = `<div class="cz-note">ZERA seeds are private. Sign in to see the board. <button type="button" class="cz-btn primary" id="czSignIn">Sign in</button></div>`;
  $('#czSignIn').onclick = async () => {
    await import('/dome-sign-in.js');
    const t = setInterval(async () => { const { data: d } = await sb.auth.getSession(); if (d && d.session) { clearInterval(t); load(); } }, 1500);
    setTimeout(() => clearInterval(t), 300000);
  };
}

const card = s => `<button type="button" class="cz-card" data-seed="${esc(s.id)}" style="border-left-color:${COLORS[s.stage] || '#d6b75d'}">
  <div class="n">${esc(s.seed_number)}</div><div class="t">${esc(s.title)}</div>
  <div class="m">${esc(s.domain_module || '')}${s.legacy_ref ? ' · from ' + esc(s.legacy_ref) : ''}</div></button>`;
const column = (st, list) => `<section class="cz-col s-${st.key}" aria-label="${esc(st.label)}">
  <header><h2><span>${esc(st.label)}</span><span>${list.length}</span></h2><p>${esc(st.hint)}</p></header>
  <div class="list">${list.length ? list.map(card).join('') : '<div class="cz-empty">No seeds here yet.</div>'}</div></section>`;

function render() {
  const g = groupByStage(data.seeds);
  $('#czMain').innerHTML = `
    <div class="cz-counts">${ALL_STAGES.map(s => `<span class="cz-chip">${esc(s.label)}: ${g[s.key].length}</span>`).join('')}</div>
    <div class="cz-board" role="list" aria-label="Divine Vision Process stages">${DVP.map(s => column(s, g[s.key])).join('')}</div>
    <div class="cz-holding"><h3>Holding</h3><div class="cz-board">${HOLDING.map(s => column(s, g[s.key])).join('')}</div></div>`;
  for (const b of document.querySelectorAll('.cz-card')) b.onclick = () => openDetail(b.dataset.seed);
}

function openDetail(id) {
  const s = data.seeds.find(x => x.id === id); if (!s) return;
  const links = linksFor(data.links, id), hist = historyFor(data.history, id);
  const king = isKing(session), next = nextStage(s.stage);
  const opts = ALL_STAGES.filter(x => x.key !== s.stage).map(x => `<option value="${x.key}"${x.key === next ? ' selected' : ''}>${esc(x.label)}</option>`).join('');
  $('#czPanel').innerHTML = `
    <header><div class="n">${esc(s.seed_number)} · ZERA SEED</div><h2 id="czDetailTitle">${esc(s.title)}</h2><div style="margin-top:8px">${pill(s.stage)}</div>
      <button type="button" class="close" id="czClose" aria-label="Close">×</button></header>
    <div class="cz-sec"><h3>Description</h3><div class="txt">${esc(s.description || '—')}</div></div>
    ${s.why_it_matters ? `<div class="cz-sec"><h3>Why it matters</h3><div class="txt">${esc(s.why_it_matters)}</div></div>` : ''}
    <div class="cz-sec"><h3>Record</h3><dl class="cz-kv">
      <dt>Type</dt><dd>${esc(s.idea_type || '—')}</dd><dt>Area</dt><dd>${esc(s.domain_module || '—')}</dd>
      <dt>Captured</dt><dd>${esc(dateOnly(s.captured_at))} by ${esc(s.captured_by || '—')}</dd><dt>Source</dt><dd>${esc(s.source || '—')}</dd>
      <dt>Came from</dt><dd>${s.legacy_ref ? esc(s.legacy_ref) : '—'}</dd><dt>Decision</dt><dd>${esc(s.decision || '—')}</dd>
      ${s.review_date ? `<dt>Review date</dt><dd>${esc(dateOnly(s.review_date))}</dd>` : ''}${s.manifested_as ? `<dt>Manifested as</dt><dd>${esc(s.manifested_as)}</dd>` : ''}
    </dl></div>
    <div class="cz-sec"><h3>Linked records (${links.length})</h3>${links.length ? `<ul>${links.map(l => `<li>${esc(l.link_type)}: ${refLink(l)}${l.note ? ' — ' + esc(l.note) : ''}</li>`).join('')}</ul>` : '<div class="cz-empty">None.</div>'}</div>
    <div class="cz-sec"><h3>Stage history (${hist.length})</h3>${hist.length ? `<ul class="cz-hist">${hist.map(h => `<li>${h.from_stage ? pill(h.from_stage) + ' → ' : 'Planted in '}${pill(h.to_stage)}<div class="w">${esc(when(h.changed_at))} · ${esc(h.changed_by || 'system')}${h.note ? ' · ' + esc(h.note) : ''}</div></li>`).join('')}</ul>` : '<div class="cz-empty">No history yet.</div>'}</div>
    ${s.notes ? `<div class="cz-sec"><h3>Notes</h3><div class="txt">${esc(s.notes)}</div></div>` : ''}
    <div class="cz-sec cz-gate"><h3>👑 King promotion gate</h3>
      ${king ? `<label for="czTo">Move to stage</label><select id="czTo">${opts}</select>
        <label for="czNote">Reason (kept in the history)</label><textarea id="czNote" rows="2"></textarea>
        <label for="czConfirm">Type ${esc(s.seed_number)} to confirm</label><input id="czConfirm" autocomplete="off">
        <div style="margin-top:10px"><button type="button" class="cz-btn gold" id="czPromote">Promote</button></div><div id="czGateMsg" aria-live="polite"></div>`
      : `<div class="locked">🔒 Only the King can move a seed between stages. You can read everything here.</div>`}
    </div>`;
  $('#czDrawer').classList.add('open'); $('#czDrawer').setAttribute('aria-hidden', 'false');
  $('#czClose').onclick = closeDetail; $('#czClose').focus();
  if (king) $('#czPromote').onclick = () => promote(s);
}
function closeDetail() { $('#czDrawer').classList.remove('open'); $('#czDrawer').setAttribute('aria-hidden', 'true'); }

async function promote(s) {
  const r = checkPromotion({ session, seed: s, to: $('#czTo').value, confirmText: $('#czConfirm').value, note: $('#czNote').value });
  const out = $('#czGateMsg');
  if (!r.ok) { out.innerHTML = `<div class="why">${r.reasons.map(esc).join('<br>')}</div>`; return; }
  // Production needs a King-only database function (zera_promote) created under its own approval.
  const res = await guardedWrite(() => sb.rpc('zera_promote', { p_seed_id: r.change.seed_id, p_to_stage: r.change.to_stage, p_note: r.change.note }));
  if (res && res.skipped) {
    out.innerHTML = `<div class="ok">✅ Gate passed: the King is signed in, the seed number was confirmed and a reason was given.<br><b>${esc(r.change.seed_number)}</b>: ${esc(stageLabel(r.change.from_stage))} → <b>${esc(stageLabel(r.change.to_stage))}</b><br>Test site: <b>nothing was saved</b>. Saving is off here (ruling E2), and production saving waits for the King's approval.</div>`;
    return;
  }
  if (res && res.error) { out.innerHTML = `<div class="why">${esc(res.error.message)}</div>`; return; }
  out.innerHTML = '<div class="ok">Saved.</div>'; await load();
}

document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDetail(); });
$('#czDrawer').addEventListener('click', e => { if (e.target.id === 'czDrawer') closeDetail(); });
$('#czReload').onclick = load;
sb.auth.onAuthStateChange((_e, s) => { const was = !!session; session = s; if (!!s !== was) load(); });
if (!SHARED_WRITES_ENABLED) document.title += ' (test)';
load();
