// CHAZONLUACH™ — Divine Vision Process (DVP) board logic (TASK-0083, test only).
// Pure functions: no DOM, no network. The page (chazonluach.js) reads ZERA and renders with these.
// Placement: KUBERNĒSIS governance/command (King ruling 2026-12-29); RHEMA has read-only reference access.

// The five DVP stages, in order (Dominion1st's 2017 Divine Vision Process), plus two holding lanes.
export const DVP = [
  { key: 'revelation',     label: 'Revelation',     hint: 'The vision is received.' },
  { key: 'preparation',    label: 'Preparation',    hint: 'Made ready: thought through, shaped, sized.' },
  { key: 'communication',  label: 'Communication',  hint: 'Written and made plain; shared.' },
  { key: 'implementation', label: 'Implementation', hint: 'Put to work.' },
  { key: 'manifestation',  label: 'Manifestation',  hint: 'It has come to pass.' }
];
export const HOLDING = [
  { key: 'deferred', label: 'Deferred', hint: 'Kept for a later time.' },
  { key: 'retired',  label: 'Retired',  hint: 'Set aside; kept for the record.' }
];
export const ALL_STAGES = [...DVP, ...HOLDING];
const KEYS = ALL_STAGES.map(s => s.key);
export const stageLabel = k => (ALL_STAGES.find(s => s.key === k) || { label: k || '—' }).label;

// Seeds grouped by stage, every column present (empty columns included), each column sorted by seed number.
export function groupByStage(seeds) {
  const out = Object.fromEntries(KEYS.map(k => [k, []]));
  for (const s of seeds || []) (out[KEYS.includes(s.stage) ? s.stage : 'revelation']).push(s);
  for (const k of KEYS) out[k].sort((a, b) => String(a.seed_number).localeCompare(String(b.seed_number)));
  return out;
}

// The next DVP stage. Deferred and retired seeds resume at Revelation; Manifestation is the last stage.
export function nextStage(stage) {
  if (stage === 'deferred' || stage === 'retired') return 'revelation';
  const i = DVP.findIndex(s => s.key === stage);
  return i >= 0 && i < DVP.length - 1 ? DVP[i + 1].key : null;
}

// Only the King may promote. In DIMS the owner account carries app_metadata.dims_role = 'administrator'
// (the same rule the database function med_is_admin() uses). Everyone else sees the gate closed.
export const isKing = session => !!(session && session.user && session.user.app_metadata && session.user.app_metadata.dims_role === 'administrator');

// The King promotion gate. Returns { ok, reasons[], change } — a change is only described, never applied here.
export function checkPromotion({ session, seed, to, confirmText, note }) {
  const reasons = [];
  if (!session) reasons.push('Sign in first.');
  else if (!isKing(session)) reasons.push('Only the King (DIMS owner account) can promote a seed.');
  if (!seed) reasons.push('Choose a seed.');
  if (!KEYS.includes(to)) reasons.push('Choose a stage.');
  if (seed && to === seed.stage) reasons.push('The seed is already in that stage.');
  if (seed && String(confirmText || '').trim().toUpperCase() !== String(seed.seed_number).toUpperCase()) reasons.push(`Type ${seed ? seed.seed_number : 'the seed number'} to confirm.`);
  if (!String(note || '').trim()) reasons.push('Add a short reason for the record.');
  const ok = reasons.length === 0;
  return { ok, reasons, change: ok ? { seed_id: seed.id, seed_number: seed.seed_number, from_stage: seed.stage, to_stage: to, note: String(note).trim() } : null };
}

// History rows for one seed, newest first.
export const historyFor = (history, seedId) => (history || []).filter(h => h.seed_id === seedId).sort((a, b) => String(b.changed_at).localeCompare(String(a.changed_at)));
export const linksFor = (links, seedId) => (links || []).filter(l => l.seed_id === seedId);
