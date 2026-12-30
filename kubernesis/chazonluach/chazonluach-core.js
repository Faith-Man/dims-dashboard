// CHAZONLUACH™ — guided Divine Vision Process (DVP) logic (TASK-0083, Screen Design Specification v1.0, test only).
// Pure functions: no DOM, no network, no writes. The page (chazonluach.js) reads ZERA read-only and renders with these.
// Placement: KUBERNĒSIS › ZERA › CHAZONLUACH (King ruling 2026-12-29). RHEMA has read-only reference access.

// The five progressive DVP stages, in order (Dominion1st's 2017 Divine Vision Process).
// `evidence` = what must be true before a seed may leave this stage for the next one (test checklist, draft).
export const DVP = [
  { key: 'revelation', step: 1, label: 'Revelation', verb: 'Capture',
    purpose: 'The vision is received and written down as it came.',
    guidance: 'Capture the idea in plain words, record where it came from, and say why it matters. Do not plan or build yet.',
    evidence: ['The idea is written in plain words', 'Its source record is linked', 'Why it matters is stated'] },
  { key: 'preparation', step: 2, label: 'Preparation', verb: 'Examine',
    purpose: 'The vision is examined, researched and given a strategy.',
    guidance: 'Research it, weigh cost and risk, and shape a strategy. Nothing is built in this stage.',
    evidence: ['Research or examination is recorded', 'A strategy or approach is written', 'Cost and risk (RAC) are noted'] },
  { key: 'communication', step: 3, label: 'Communication', verb: 'Present',
    purpose: 'The vision is made plain and presented for review.',
    guidance: 'Present it to Dominion1st for review, written plain enough that he who reads it may run with it.',
    evidence: ['Presented to Dominion1st for review', 'Dominion1st has authorized execution in writing', 'A TETELESTAI task or project is ready to receive the work'] },
  { key: 'implementation', step: 4, label: 'Implementation', verb: 'Execute',
    purpose: 'Authorized execution. The work is carried in TETELESTAI.',
    guidance: 'Only work Dominion1st authorized runs here, tracked in TETELESTAI with a RAC.',
    evidence: ['The TETELESTAI work is complete', 'The result is checked against the vision', 'Evidence of fulfillment is linked'] },
  { key: 'manifestation', step: 5, label: 'Manifestation', verb: 'Verify',
    purpose: 'Verified fulfillment. The vision has come to pass.',
    guidance: 'The final stage. The seed records what it manifested as. There is no stage after this.',
    evidence: [] }
];
// Dispositions are not steps 6 and 7. A seed is set aside here and, when its time comes, returns to Revelation.
export const DISPOSITIONS = [
  { key: 'deferred', label: 'Deferred', purpose: 'Kept for a later season. Not a stage.', guidance: 'A deferred seed waits. When its time comes, Dominion1st may return it to Revelation.',
    evidence: ['The reason its time has come is stated', 'Its source record is still valid'] },
  { key: 'retired', label: 'Retired', purpose: 'Set aside. Kept for the record. Not a stage.', guidance: 'A retired seed is kept, never deleted. Dominion1st may reactivate it to Revelation.',
    evidence: ['The reason to reactivate is stated', 'Its source record is still valid'] }
];
export const ALL = [...DVP, ...DISPOSITIONS];
export const KEYS = ALL.map(s => s.key);
export const stageOf = k => ALL.find(s => s.key === k) || null;
export const stageLabel = k => (stageOf(k) || { label: k || '—' }).label;
export const isDisposition = k => DISPOSITIONS.some(d => d.key === k);

export const emptyCounts = () => Object.fromEntries(KEYS.map(k => [k, 0]));
export function countBy(seeds, stageFn = s => s.stage) {
  const c = emptyCounts();
  for (const s of seeds || []) { const k = stageFn(s); if (k in c) c[k]++; }
  return c;
}

// Seeds grouped by stage (every stage present), each sorted by seed number.
export function groupBy(seeds, stageFn = s => s.stage) {
  const g = Object.fromEntries(KEYS.map(k => [k, []]));
  for (const s of seeds || []) { const k = stageFn(s); (g[k] || (g[k] = [])).push(s); }
  for (const k of Object.keys(g)) g[k].sort((a, b) => String(a.seed_number).localeCompare(String(b.seed_number)));
  return g;
}

// Compare live ZERA against the approved fixture. Flags every difference; changes nothing on either side.
export function reconcile(liveSeeds, fixture) {
  const live = liveSeeds || [], approved = fixture.seeds || {};
  const flags = [];
  const liveNums = new Set(live.map(s => s.seed_number));
  for (const s of live) {
    const want = approved[s.seed_number];
    if (!want) flags.push({ seed: s.seed_number, kind: 'not-in-fixture', text: `${s.seed_number} is in live ZERA but not in the approved fixture.` });
    else if (want !== s.stage) flags.push({ seed: s.seed_number, kind: 'stage', live: s.stage, approved: want, text: `${s.seed_number}: live stage is ${stageLabel(s.stage)}, approved stage is ${stageLabel(want)}. Not corrected; needs a governed decision.` });
  }
  for (const n of Object.keys(approved)) if (!liveNums.has(n)) flags.push({ seed: n, kind: 'missing', text: `${n} is in the approved fixture but missing from live ZERA.` });
  for (const [n, sc] of Object.entries(fixture.scope || {})) {
    if (isVerifiedResolution(sc.resolution)) continue;
    const ls = live.find(s => s.seed_number === n);
    const matches = !!(ls && sc.approved_title && ls.title === sc.approved_title);
    // The flag never disappears on live data alone: a fix that now matches still waits for verified evidence.
    const text = matches
      ? `${n}: the live record now matches the approved scope "${sc.approved}"${sc.resolution && sc.resolution.applied_at ? ' (fix applied ' + sc.resolution.applied_at + ')' : ''}. The flag stays until the fix is independently verified (verified_by and verified_at).`
      : `${n}: approved scope is "${sc.approved}". ${sc.live_issue}${sc.resolution ? ' ' + UNVERIFIED : ''}`;
    flags.push({ seed: n, kind: 'scope', approved: sc.approved, matches, text });
  }
  for (const r of fixture.record_flags || []) {
    if (isVerifiedResolution(r.resolution)) continue;
    flags.push({ seed: null, ref: r.ref, kind: 'record', requirements: r.requirements || [], text: `${r.ref}: ${r.issue}${r.resolution ? ' ' + UNVERIFIED : ''}` });
  }
  const liveCounts = countBy(live), approvedCounts = { ...emptyCounts(), ...(fixture.counts || {}) };
  const fixtureTotal = Object.values(approvedCounts).reduce((a, b) => a + b, 0);
  return { flags, liveCounts, approvedCounts, liveTotal: live.length, fixtureTotal, fixtureConsistent: fixtureTotal === fixture.total && Object.keys(approved).length === fixture.total };
}
// A fixture-defined flag may leave the screen only with verified reconciliation evidence.
const UNVERIFIED = '(A resolution was recorded without full verification evidence, so the flag stays.)';
export const isVerifiedResolution = r => !!(r && ['evidence', 'verified_by', 'verified_at'].every(k => String(r[k] || '').trim()));
export const flagsFor = (flags, seedNumber) => (flags || []).filter(f => f.seed === seedNumber);

// What a seed shows in each view. Approved view shows the narrowed approved scope; Live keeps the original record.
export function displayFor(seed, fixture, mode) {
  const sc = (fixture.scope || {})[seed.seed_number];
  if (mode === 'approved' && sc && sc.approved_title)
    return { title: sc.approved_title, description: sc.approved_description || seed.description, narrowed: true, note: 'Approved (narrowed) scope. The original, wider record is kept unchanged and shown in Live view with its flag.' };
  return { title: seed.title, description: seed.description, narrowed: false, note: null };
}

// Search by title, seed number or source reference (legacy ref, source text, linked refs). Results keep their stage.
export function search(seeds, links, q) {
  const t = String(q || '').trim().toLowerCase();
  if (!t) return [];
  return (seeds || []).filter(s => {
    const refs = (links || []).filter(l => l.seed_id === s.id).map(l => l.ref).join(' ');
    return [s.title, s.alt_title, s.seed_number, s.legacy_ref, s.source, refs].some(v => String(v || '').toLowerCase().includes(t));
  }).sort((a, b) => String(a.seed_number).localeCompare(String(b.seed_number)));
}

export const historyFor = (history, seedId) => (history || []).filter(h => h.seed_id === seedId).sort((a, b) => String(b.changed_at).localeCompare(String(a.changed_at)));
export const linksFor = (links, seedId) => (links || []).filter(l => l.seed_id === seedId);

// All history times show in Eastern Time, whatever the browser's time zone.
export function fmtET(iso) {
  if (!iso) return '—';
  const s = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
  return s + ' ET';
}
const dateET = iso => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));

// ZERA began on 2026-12-29. Anything before the first ZERA history entry lives in the seed's source record.
export function historyNotes(seed, hist) {
  const notes = [];
  if (!hist.length) { notes.push('No stage history recorded yet.'); return notes; }
  const first = hist[hist.length - 1];
  notes.push(`History is incomplete: it begins when ZERA recorded this seed on ${fmtET(first.changed_at)}. Earlier history lives in the source record${seed.legacy_ref ? ' (' + seed.legacy_ref + ')' : ''}.`);
  if (seed.captured_at && String(seed.captured_at) === dateET(first.changed_at)) notes.push('The capture date is the date the idea was copied into ZERA; the original date is in the source record.');
  return notes;
}

// Deferred/Retired detail: the review trigger and review date, or an honest "not recorded".
export function reactivationCondition(seed) {
  const out = [];
  if (seed.review_trigger) out.push(['Review trigger', seed.review_trigger]);
  if (seed.review_date) out.push(['Review date', seed.review_date]);
  return out.length ? out : [['Reactivation condition', 'Reactivation condition not recorded.']];
}

// The progressive stage a set-aside seed came from, if the history shows it. Never guessed.
export function previousStage(seed, hist) {
  if (!isDisposition(seed.stage)) return null;
  const h = (hist || []).find(x => x.to_stage === seed.stage && x.from_stage && !isDisposition(x.from_stage));
  return h ? h.from_stage : null;
}

// Only the King may approve. The DIMS owner account carries app_metadata.dims_role = 'administrator'
// (the rule the database function med_is_admin() uses). Delegation is not configured in the test build.
export const isKing = session => !!(session && session.user && session.user.app_metadata && session.user.app_metadata.dims_role === 'administrator');

// The only moves the gate offers. Approve = one step forward (no skipping, no drag). Hold = stay, with a reason.
// Return = sent back to the proposer for revision: the seed STAYS in its current stage. Moving a seed backward
// is a reversal, which is a separate audited approval and is not offered here.
// Reactivating a set-aside seed goes to the stage it came from when the history shows it; otherwise to Revelation.
export function transitions(stage, prevStage = null) {
  if (isDisposition(stage)) return { approve: prevStage || 'revelation', hold: stage, return: stage, reactivation: true, knownPrevious: !!prevStage };
  const i = DVP.findIndex(s => s.key === stage);
  if (i < 0) return { approve: null, hold: null, return: null };
  return { approve: i < DVP.length - 1 ? DVP[i + 1].key : null, hold: stage, return: stage };
}
export const REACTIVATION_UNKNOWN = 'The stage this seed came from is not in its history; reactivation would go to Revelation. Dominion1st confirms the target.';

// Evidence needed to Approve from this stage. Each item needs a tick AND a reference (link, record or document).
export function evidenceFor(seed, prevStage = null) {
  const base = (stageOf(seed.stage) || {}).evidence || [];
  if (isDisposition(seed.stage) && !prevStage) return [...base, 'Reactivation stage confirmed (the previous stage is not recorded)'];
  return base;
}

// Data-derived blockers for one seed: a flagged seed cannot move until its flag is resolved.
export function blockersFor(seed, flags) {
  const b = flagsFor(flags, seed.seed_number).map(f => f.text);
  if (!String(seed.why_it_matters || '').trim() && seed.stage === 'revelation') b.push('"Why it matters" is not recorded on the seed yet.');
  return b;
}

// Evaluate a gate decision. Returns { ok, reasons[], decision } — never applies anything.
// action: 'approve' | 'hold' | 'return'. checks: evidence items ticked. agreement3n1: shown, but it is not authorization.
export function evaluateGate({ session, seed, action, checks = [], reason = '', proposer = '', blockers = [], agreement3n1 = false, prevStage = null }) {
  const reasons = [];
  const t = seed ? transitions(seed.stage, prevStage) : {};
  const to = t[action];
  if (!seed) reasons.push('Choose a seed.');
  if (!['approve', 'hold', 'return'].includes(action)) reasons.push('Choose Approve, Hold or Return.');
  else if (seed && !to) reasons.push('There is no stage after Manifestation.');
  if (!session) reasons.push('Sign in first.');
  else if (!isKing(session)) reasons.push('Only Dominion1st (or authority he expressly delegates) can decide. 3N1 agreement alone is not authorization.');
  if (!String(reason).trim()) reasons.push('Give a reason for the record.');
  if (!String(proposer).trim()) reasons.push('Name who proposed this move.');
  if (action === 'approve' && seed) {
    const need = evidenceFor(seed, prevStage);
    const got = new Map(checks.map(c => typeof c === 'string' ? [c, ''] : [c.item, String(c.ref || '').trim()]));
    const missing = need.filter(e => !got.has(e));
    const noRef = need.filter(e => got.has(e) && !got.get(e));
    if (missing.length) reasons.push(`Evidence not confirmed: ${missing.join('; ')}.`);
    if (noRef.length) reasons.push(`Evidence needs a reference (link, record or document): ${noRef.join('; ')}.`);
    if (blockers.length) reasons.push(`Blockers must be cleared first (${blockers.length}).`);
  }
  const ok = reasons.length === 0;
  return { ok, reasons, agreementCounted: false, agreement3n1: !!agreement3n1,
    decision: ok ? { seed_number: seed.seed_number, action, from_stage: seed.stage, to_stage: to, reason: String(reason).trim(), proposer: String(proposer).trim(), approver: 'Dominion1st',
      evidence: action === 'approve' ? checks.map(c => typeof c === 'string' ? { item: c, ref: '' } : c) : [] } : null };
}
