// CHAZONLUACH™ guided DVP screen (TASK-0083, Screen Design Specification v1.0). TEST ONLY.
// Reads ZERA read-only (zera_seeds, zera_links, zera_stage_history) with the signed-in session.
// This file contains no database write of any kind: the promotion gate is locked and simulated.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { DVP, DISPOSITIONS, ALL, stageOf, stageLabel, isDisposition, groupBy, reconcile, flagsFor, search,
  historyFor, linksFor, historyNotes, isKing, transitions, blockersFor, evaluateGate, displayFor, fmtET, reactivationCondition,
  previousStage, evidenceFor, REACTIVATION_UNKNOWN } from './chazonluach-core.js?v=20261229e';

const sb = createClient('https://sdquzhsylqpbhrmqjqgk.supabase.co', 'sb_publishable_volaz6N52Pc4rdh8a4dfEw_MjJ73How');
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const day = d => d ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? d + 'T12:00:00' : d).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '—';
const pill = k => `<span class="cz-pill">${isDisposition(k) ? 'Disposition · ' : 'Stage ' + (stageOf(k) || {}).step + ' · '}${esc(stageLabel(k))}</span>`;

const state = { session: null, fixture: null, seeds: [], links: [], history: [], recon: null, mode: 'live', active: 'revelation', q: '', lastFocus: null };
const mobile = () => matchMedia('(max-width:767px)').matches;
const stageFn = () => state.mode === 'approved' ? (s => state.fixture.seeds[s.seed_number] || s.stage) : (s => s.stage);

async function load() {
  state.fixture = await fetch('./approved-fixture.json', { cache: 'no-store' }).then(r => r.json());
  try { ({ data: { session: state.session } } = await sb.auth.getSession()); } catch { state.session = null; }
  if (!state.session) return signedOut();
  const [s, l, h] = await Promise.all([
    sb.from('zera_seeds').select('*').order('seed_number'),
    sb.from('zera_links').select('*'),
    sb.from('zera_stage_history').select('*').order('changed_at', { ascending: false })
  ]);
  const err = s.error || l.error || h.error;
  if (err) { $('#czBody').innerHTML = `<div class="cz-note" role="alert">Could not read ZERA: ${esc(err.message)}</div>`; return; }
  Object.assign(state, { seeds: s.data || [], links: l.data || [], history: h.data || [] });
  state.recon = reconcile(state.seeds, state.fixture);
  render();
}

function signedOut() {
  const c = state.fixture.counts;
  $('#czTotal').innerHTML = `Approved total <b>${state.fixture.total}</b>`;
  renderSwitch(c);
  $('#czBody').innerHTML = `<div class="cz-note">ZERA seeds are private. Sign in to see them. The approved counts above come from the approved fixture.
    <p><button type="button" class="btn gold" id="czSignIn">Sign in</button></p></div>`;
  $('#czSignIn').onclick = async () => {
    await import('/dome-sign-in.js');
    const t = setInterval(async () => { const { data: d } = await sb.auth.getSession(); if (d && d.session) { clearInterval(t); load(); } }, 1500);
    setTimeout(() => clearInterval(t), 300000);
  };
}

function renderSwitch(counts) {
  const b = st => `<button type="button" class="btn${isDisposition(st.key) ? ' disp' : ''}" data-stage="${st.key}" aria-pressed="${st.key === state.active}">${st.step ? `<span class="num">${st.step}</span>` : ''}${esc(st.label)} <span class="num">${counts[st.key] ?? 0}</span></button>`;
  $('#czSwitch').innerHTML = DVP.map(b).join('') + '<span class="sep" aria-hidden="true"></span>' + DISPOSITIONS.map(b).join('');
  for (const el of document.querySelectorAll('#czSwitch .btn')) el.onclick = () => choose(el.dataset.stage);
}

function choose(key) {
  state.active = key; state.q = ''; $('#czQ').value = '';
  render();
  const el = document.getElementById('st-' + key);
  if (el && !mobile()) el.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  if (el) el.querySelector('h2').focus();
}

const card = s => {
  const f = flagsFor(state.recon.flags, s.seed_number).filter(x => !(state.mode === 'approved' && x.kind === 'scope'));
  const st = stageFn()(s), d = displayFor(s, state.fixture, state.mode);
  return `<li><button type="button" class="cz-card" data-seed="${esc(s.id)}">
    <span class="id">${esc(s.seed_number)}${d.narrowed ? ' · approved scope' : ''}</span><span class="t">${esc(d.title)}</span>
    <span class="m">${state.q ? pill(st) + ' · ' : ''}${esc(s.domain_module || '')}${s.legacy_ref ? ' · from ' + esc(s.legacy_ref) : ''}</span>
    ${f.length ? `<span class="flag">⚠ ${f.length === 1 ? (f[0].kind === 'scope' ? 'Scope differs from approved' : 'Live differs from approved') : f.length + ' flags'}</span>` : ''}</button></li>`;
};
const stageBox = (st, list) => `<section class="cz-stage${isDisposition(st.key) ? ' disp' : ''}" id="st-${st.key}" ${mobile() && st.key !== state.active ? 'hidden' : ''} aria-labelledby="h-${st.key}">
  <header><h2 id="h-${st.key}" tabindex="-1">${st.step ? `<span class="step">Step ${st.step} · ${esc(st.verb)}</span>` : '<span class="step">Disposition</span>'}<span>${esc(st.label)}</span><span class="count">${list.length}</span></h2>
  <p class="purpose">${esc(st.purpose)}</p><p class="guide">${esc(st.guidance)}</p></header>
  <ul class="list">${list.length ? list.map(card).join('') : '<li class="cz-empty">No seeds in this stage.</li>'}</ul></section>`;

function render() {
  const r = state.recon, f = state.fixture, fn = stageFn();
  const counts = state.mode === 'approved' ? r.approvedCounts : r.liveCounts;
  $('#czTotal').innerHTML = `Total <b>${state.seeds.length}</b> seeds · ${state.links.length} source links`;
  renderSwitch(counts);
  const eq = c => `${state.seeds.length} = ${ALL.map(s => `${s.label} ${c[s.key]}`).join(' + ')}`;
  const flagList = r.flags.map(x => `<li>${esc(x.text)}${x.requirements && x.requirements.length ? `<ul>${x.requirements.map(q => `<li><b>${esc(q.item)}:</b> ${esc(q.disposition)}</li>`).join('')}</ul>` : ''}</li>`).join('');
  const head = `
    <details class="cz-flags"${mobile() ? '' : ' open'}><summary>⚠ ${r.flags.length} governance flags: shown, not corrected</summary><ul>${flagList}</ul></details>
    <div class="cz-recon">
      <div><h2>Approved fixture</h2><p class="eq">${esc(`${f.total} = ${ALL.map(s => `${s.label} ${r.approvedCounts[s.key]}`).join(' + ')}`)}</p>${r.fixtureConsistent ? '✅ Adds up' : '⚠ Fixture does not add up'}</div>
      <div><h2>Live ZERA (read-only)</h2><p class="eq">${esc(eq(r.liveCounts))}</p>${state.seeds.length === f.total && state.links.length === f.source_links ? '✅ 15 seeds and 24 source links preserved' : '⚠ Seed or link total differs from the approved fixture'}</div>
      <div><h2>You are viewing</h2><p>${state.mode === 'approved' ? 'Approved stages. Seed content is still read live.' : 'Live stages, exactly as ZERA holds them.'}</p></div>
    </div>`;
  if (state.q) {
    const res = search(state.seeds.map(x => ({ ...x, alt_title: displayFor(x, f, 'approved').title })), state.links, state.q);
    $('#czBody').innerHTML = head + `<section class="cz-results" aria-live="polite"><h2>${res.length} result${res.length === 1 ? '' : 's'} for “${esc(state.q)}”</h2>
      <ul class="cz-stage list" style="list-style:none;padding:10px">${res.length ? res.map(card).join('') : '<li class="cz-empty">No seed matches.</li>'}</ul></section>`;
  } else {
    const g = groupBy(state.seeds, fn);
    $('#czBody').innerHTML = head + `<div class="cz-board dvp">${DVP.map(s => stageBox(s, g[s.key])).join('')}</div>
      <h2 class="cz-disp-title">Dispositions<small>Not stages. A seed set aside here returns to Revelation when its time comes.</small></h2>
      <div class="cz-board">${DISPOSITIONS.map(s => stageBox(s, g[s.key])).join('')}</div>`;
  }
  for (const b of document.querySelectorAll('.cz-card')) b.onclick = () => openDetail(b.dataset.seed, b);
}

function openDetail(id, from) {
  const s = state.seeds.find(x => x.id === id); if (!s) return;
  state.lastFocus = from || null;
  const links = linksFor(state.links, id), hist = historyFor(state.history, id);
  const d = displayFor(s, state.fixture, state.mode);
  const flags = flagsFor(state.recon.flags, s.seed_number).filter(x => !(d.narrowed && x.kind === 'scope')), approved = state.fixture.seeds[s.seed_number];
  const prev = previousStage(s, hist);
  const blockers = blockersFor(s, state.recon.flags), t = transitions(s.stage, prev), king = isKing(state.session);
  const ev = evidenceFor(s, prev);
  const ref = l => l.link_type === 'task' ? `<a href="../../tetelestai/?task=${encodeURIComponent(l.ref)}">${esc(l.ref)}</a>` : l.link_type === 'project' ? `<a href="../../tetelestai/?project=${encodeURIComponent(l.ref)}">${esc(l.ref)}</a>` : /^https:\/\//.test(l.ref) ? `<a href="${esc(l.ref)}" target="_blank" rel="noopener">${esc(l.ref)}</a>` : esc(l.ref);
  const radio = (a, label, desc) => `<label><input type="radio" name="czAct" value="${a}" ${desc ? '' : 'disabled'}><span><b>${label}</b> ${desc || '(not available here)'}</span></label>`;
  const here = esc(stageLabel(s.stage));
  $('#czPanel').innerHTML = `
    <header><div class="id">${esc(s.seed_number)} · ZERA SEED${d.narrowed ? ' · APPROVED SCOPE' : ''}</div><h2 id="czDetailTitle">${esc(d.title)}</h2>
      <div>Live: ${pill(s.stage)} ${approved && approved !== s.stage ? ` · Approved: ${pill(approved)}` : ''}</div>
      <button type="button" class="btn cz-close" id="czClose" aria-label="Close seed detail">✕</button></header>
    ${flags.length ? `<div class="cz-sec"><h3>Governance flags</h3>${flags.map(x => `<div class="cz-warn"><b>⚠</b> ${esc(x.text)}</div>`).join('')}</div>` : ''}
    ${d.narrowed ? `<div class="cz-sec"><div class="cz-warn"><b>Approved view:</b> ${esc(d.note)}</div></div>` : ''}
    <div class="cz-sec"><h3>${d.narrowed ? 'Approved scope' : 'Description'}</h3><div class="txt">${esc(d.description || '—')}</div></div>
    ${isDisposition(s.stage) ? `<div class="cz-sec"><h3>Reactivation</h3><dl class="cz-kv">${reactivationCondition(s).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}
      <dt>Came from</dt><dd>${prev ? esc(stageLabel(prev)) : 'Not in its history'}</dd></dl></div>` : ''}
    <div class="cz-sec"><h3>Record</h3><dl class="cz-kv">
      <dt>Type</dt><dd>${esc(s.idea_type || '—')}</dd><dt>Area</dt><dd>${esc(s.domain_module || '—')}</dd>
      <dt>Captured</dt><dd>${esc(day(s.captured_at))} by ${esc(s.captured_by || '—')}</dd><dt>Source</dt><dd>${esc(s.source || '—')}</dd>
      <dt>Original record</dt><dd>${s.legacy_ref ? esc(s.legacy_ref) + ' (kept; never deleted)' : '—'}</dd><dt>Why it matters</dt><dd>${esc(s.why_it_matters || 'Not recorded yet')}</dd>
      <dt>Decision</dt><dd>${esc(s.decision || '—')}</dd></dl></div>
    <div class="cz-sec"><h3>Source links (${links.length})</h3>${links.length ? `<ul class="cz-links">${links.map(l => `<li>${esc(l.link_type)}: ${ref(l)}${l.note ? ' — ' + esc(l.note) : ''}</li>`).join('')}</ul>` : '<p class="cz-empty">None.</p>'}</div>
    <div class="cz-sec"><h3>Stage history (${hist.length})</h3>${historyNotes(s, hist).map(n => `<div class="cz-warn"><b>Note:</b> ${esc(n)}</div>`).join('')}
      <ul class="cz-hist">${hist.map(h => `<li>${h.from_stage ? esc(stageLabel(h.from_stage)) + ' → ' : 'Recorded in '}<b>${esc(stageLabel(h.to_stage))}</b><div class="w">${esc(fmtET(h.changed_at))} · ${esc(h.changed_by || 'system')}${h.note ? ' · ' + esc(h.note) : ''}</div></li>`).join('')}</ul></div>
    ${s.notes ? `<div class="cz-sec"><h3>Notes</h3><div class="txt">${esc(s.notes)}</div></div>` : ''}
    <form class="cz-sec cz-gate" id="czGate" novalidate>
      <h3>👑 Governed promotion gate</h3>
      <div class="lock">🔒 Locked · test simulation · nothing is saved</div>
      <p>Only Dominion1st, or authority he expressly delegates, approves. 3N1 agreement alone is not authorization. One step at a time: no skipping, no dragging.</p>
      <fieldset><legend>Decision</legend>
        ${radio('approve', t.reactivation ? 'Reactivate' : 'Approve', t.approve ? '→ ' + esc(stageLabel(t.approve)) + (t.reactivation && !t.knownPrevious ? ' (previous stage not recorded)' : '') : '')}
        ${radio('hold', 'Hold', `(stays in ${here})`)}
        ${radio('return', 'Return for revision', `(back to the proposer; stays in ${here}. Moving backward is a separate audited approval.)`)}</fieldset>
      ${t.reactivation && !t.knownPrevious ? `<div class="cz-warn"><b>Note:</b> ${esc(REACTIVATION_UNKNOWN)}</div>` : ''}
      <fieldset><legend>Evidence to ${t.reactivation ? 'reactivate' : 'leave ' + here}</legend>${ev.length ? ev.map((e, i) => `<div class="ev"><label><input type="checkbox" name="czEv" value="${esc(e)}" id="ev${i}"><span>${esc(e)}</span></label>
        <label class="field" for="evr${i}"><span>Reference for this evidence (link, TASK/PROJ or document)</span></label><input type="text" id="evr${i}" data-ev="${i}" class="cz-evref"></div>`).join('') : '<p class="cz-empty">Manifestation is the last stage.</p>'}</fieldset>
      <fieldset><legend>Blockers (${blockers.length})</legend>${blockers.length ? `<ul>${blockers.map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : '<p>None found in the record.</p>'}</fieldset>
      <label class="field"><span>Reason (for the record)</span><textarea id="czReason" rows="2"></textarea></label>
      <label class="field"><span>Proposed by</span><input type="text" id="czProposer" placeholder="e.g. Nikao, ChatGPT, Claude"></label>
      <label><input type="checkbox" id="cz3n1"><span>3N1 agreement recorded (shown for the record; it does not authorize)</span></label>
      <p class="field"><span>Approver</span>${king ? 'Dominion1st (signed in)' : 'Dominion1st only · you are not signed in as Dominion1st'}</p>
      <div class="row"><button type="submit" class="btn gold">Simulate decision</button></div>
      <div id="czGateMsg" aria-live="polite"></div>
    </form>`;
  $('#czSheet').classList.add('open'); $('#czSheet').setAttribute('aria-hidden', 'false');
  $('#czClose').onclick = closeDetail; $('#czClose').focus();
  $('#czGate').onsubmit = e => { e.preventDefault(); simulate(s, blockers, prev); };
}

function simulate(s, blockers, prev) {
  const act = ($('input[name=czAct]:checked') || {}).value;
  const checks = [...document.querySelectorAll('input[name=czEv]:checked')].map(x => ({ item: x.value, ref: (document.getElementById('evr' + x.id.slice(2)) || {}).value || '' }));
  const r = evaluateGate({ session: state.session, seed: s, action: act, checks, prevStage: prev,
    reason: $('#czReason').value, proposer: $('#czProposer').value, blockers, agreement3n1: $('#cz3n1').checked });
  const out = $('#czGateMsg');
  out.innerHTML = r.ok
    ? `<div class="ok">✅ Simulation passed: ${esc(r.decision.action === 'approve' ? 'approve' : r.decision.action === 'hold' ? 'hold' : 'return for revision')} ${esc(r.decision.seed_number)} ${r.decision.to_stage === r.decision.from_stage ? '(stays in ' + esc(stageLabel(r.decision.from_stage)) + ')' : esc(stageLabel(r.decision.from_stage)) + ' → ' + esc(stageLabel(r.decision.to_stage))}.${r.decision.evidence.length ? ' Evidence: ' + r.decision.evidence.map(e => esc(e.ref)).join('; ') + '.' : ''} Proposed by ${esc(r.decision.proposer)}; approver ${esc(r.decision.approver)}.<br><b>Locked: nothing was saved.</b> The test gate never writes to ZERA.</div>`
    : `<div class="why" role="alert"><b>The gate stays closed:</b><ul>${r.reasons.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${r.agreement3n1 ? '<p>3N1 agreement is noted, but it is not authorization.</p>' : ''}<p>Nothing was saved.</p></div>`;
}

function closeDetail() {
  $('#czSheet').classList.remove('open'); $('#czSheet').setAttribute('aria-hidden', 'true');
  if (state.lastFocus && document.body.contains(state.lastFocus)) state.lastFocus.focus();
}

document.addEventListener('keydown', e => {
  if (!$('#czSheet').classList.contains('open')) return;
  if (e.key === 'Escape') return closeDetail();
  if (e.key === 'Tab') { // keep focus inside the open dialog
    const f = [...$('#czPanel').querySelectorAll('a,button,input,textarea,select')].filter(x => !x.disabled);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  }
});
$('#czSheet').addEventListener('click', e => { if (e.target.id === 'czSheet') closeDetail(); });
$('#czQ').addEventListener('input', e => { state.q = e.target.value; if (state.recon) render(); });
const setMode = m => { state.mode = m; $('#czModeLive').setAttribute('aria-pressed', m === 'live'); $('#czModeFix').setAttribute('aria-pressed', m === 'approved'); if (state.recon) render(); };
$('#czModeLive').onclick = () => setMode('live');
$('#czModeFix').onclick = () => setMode('approved');
matchMedia('(max-width:767px)').addEventListener('change', () => { if (state.recon) render(); });
sb.auth.onAuthStateChange((_e, s) => { const had = !!state.session; state.session = s; if (!!s !== had) load(); });
load();
