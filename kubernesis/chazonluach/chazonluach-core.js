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
  for (const [n, sc] of Object.entries(fixture.scope || {})) flags.push({ seed: n, kind: 'scope', approved: sc.approved, text: `${n}: approved scope is "${sc.approved}". ${sc.live_issue}` });
  for (const r of fixture.record_flags || []) flags.push({ seed: null, ref: r.ref, kind: 'record', text: `${r.ref}: ${r.issue}` });
  const liveCounts = countBy(live), approvedCounts = { ...emptyCounts(), ...(fixture.counts || {}) };
  const fixtureTotal = Object.values(approvedCounts).reduce((a, b) => a + b, 0);
  return { flags, liveCounts, approvedCounts, liveTotal: live.length, fixtureTotal, fixtureConsistent: fixtureTotal === fixture.total && Object.keys(approved).length === fixture.total };
}
export const flagsFor = (flags, seedNumber) => (flags || []).filter(f => f.seed === seedNumber);

// Search by title, seed number or source reference (legacy ref, source text, linked refs). Results keep their stage.
export function search(seeds, links, q) {
  const t = String(q || '').trim().toLowerCase();
  if (!t) return [];
  return (seeds || []).filter(s => {
    const refs = (links || []).filter(l => l.seed_id === s.id).map(l => l.ref).join(' ');
    return [s.title, s.seed_number, s.legacy_ref, s.source, refs].some(v => String(v || '').toLowerCase().includes(t));
  }).sort((a, b) => String(a.seed_number).localeCompare(String(b.seed_number)));
}

export const historyFor = (history, seedId) => (history || []).filter(h => h.seed_id === seedId).sort((a, b) => String(b.changed_at).localeCompare(String(a.changed_at)));
export const linksFor = (links, seedId) => (links || []).filter(l => l.seed_id === seedId);

// ZERA began on 2026-12-29. Anything before the first ZERA history entry lives in the seed's source record.
export function historyNotes(seed, hist) {
  const notes = [];
  if (!hist.length) { notes.push('No stage history recorded yet.'); return notes; }
  const first = hist[hist.length - 1];
  notes.push(`History is incomplete: it begins when ZERA recorded this seed on ${String(first.changed_at).slice(0, 10)}. Earlier history lives in the source record${seed.legacy_ref ? ' (' + seed.legacy_ref + ')' : ''}.`);
  if (seed.captured_at && String(seed.captured_at) === String(first.changed_at).slice(0, 10)) notes.push('The capture date is the date the idea was copied into ZERA; the original date is in the source record.');
  return notes;
}

// Only the King may approve. The DIMS owner account carries app_metadata.dims_role = 'administrator'
// (the rule the database function med_is_admin() uses). Delegation is not configured in the test build.
export const isKing = session => !!(session && session.user && session.user.app_metadata && session.user.app_metadata.dims_role === 'administrator');

// The only moves the gate offers: one step forward (Approve), stay with a reason (Hold), one step back (Return).
// No skipping, no drag. Dispositions can only return to Revelation.
export function transitions(stage) {
  if (isDisposition(stage)) return { approve: 'revelation', hold: stage, return: null };
  const i = DVP.findIndex(s => s.key === stage);
  if (i < 0) return { approve: null, hold: null, return: null };
  return { approve: i < DVP.length - 1 ? DVP[i + 1].key : null, hold: stage, return: i > 0 ? DVP[i - 1].key : null };
}

// Data-derived blockers for one seed: a flagged seed cannot move until its flag is resolved.
export function blockersFor(seed, flags) {
  const b = flagsFor(flags, seed.seed_number).map(f => f.text);
  if (!String(seed.why_it_matters || '').trim() && seed.stage === 'revelation') b.push('"Why it matters" is not recorded on the seed yet.');
  return b;
}

// Evaluate a gate decision. Returns { ok, reasons[], decision } — never applies anything.
// action: 'approve' | 'hold' | 'return'. checks: evidence items ticked. agreement3n1: shown, but it is not authorization.
export function evaluateGate({ session, seed, action, checks = [], reason = '', proposer = '', blockers = [], agreement3n1 = false }) {
  const reasons = [];
  const t = seed ? transitions(seed.stage) : {};
  const to = t[action];
  if (!seed) reasons.push('Choose a seed.');
  if (!['approve', 'hold', 'return'].includes(action)) reasons.push('Choose Approve, Hold or Return.');
  else if (seed && !to) reasons.push(action === 'approve' ? 'There is no stage after Manifestation.' : 'There is no stage before Revelation.');
  if (!session) reasons.push('Sign in first.');
  else if (!isKing(session)) reasons.push('Only Dominion1st (or authority he expressly delegates) can decide. 3N1 agreement alone is not authorization.');
  if (!String(reason).trim()) reasons.push('Give a reason for the record.');
  if (!String(proposer).trim()) reasons.push('Name who proposed this move.');
  if (action === 'approve' && seed) {
    const need = (stageOf(seed.stage) || {}).evidence || [];
    const missing = need.filter(e => !checks.includes(e));
    if (missing.length) reasons.push(`Evidence not confirmed: ${missing.join('; ')}.`);
    if (blockers.length) reasons.push(`Blockers must be cleared first (${blockers.length}).`);
  }
  const ok = reasons.length === 0;
  return { ok, reasons, agreementCounted: false, agreement3n1: !!agreement3n1,
    decision: ok ? { seed_number: seed.seed_number, action, from_stage: seed.stage, to_stage: to, reason: String(reason).trim(), proposer: String(proposer).trim(), approver: 'Dominion1st' } : null };
}
