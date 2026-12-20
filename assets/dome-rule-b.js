// DOME counting rule — Rule B (Dominion1st ruling 2026-12-19 08:34 ET, TASK-0378).
// Read status and verification_status together. Stored values are never changed;
// this module only decides how a row is COUNTED in views.
//
//   cancelled                                          -> cancelled
//   deferred                                           -> parked   (not counted as open)
//   verification_status = verified_closed              -> closed
//   completed / complete / closed, never submitted     -> closed   (legacy, accepted as closed)
//   any other done-type status                         -> waiting  (on verification)
//   blocked / on_hold                                  -> open     (blocked subtotal)
//   everything else (open, in_progress, "in progress", active, planned, Planning, Pending, research) -> open

const DONE = ['completed', 'complete', 'closed', 'reported_complete', 'verified_closed'];
const LEGACY_DONE = ['completed', 'complete', 'closed'];

export function ruleB(row) {
  const s = String((row && row.status) || '').trim().toLowerCase();
  const v = String((row && row.verification_status) || '').trim().toLowerCase();
  if (s === 'cancelled') return 'cancelled';
  if (s === 'deferred') return 'parked';
  if (v === 'verified_closed') return 'closed';
  if (LEGACY_DONE.includes(s) && v === 'not_submitted') return 'closed';
  if (DONE.includes(s)) return 'waiting';
  return 'open';
}

export const isBlocked = row => ['blocked', 'on_hold'].includes(String((row && row.status) || '').trim().toLowerCase());

export function tally(rows, today) {
  const t = { open: 0, blocked: 0, waiting: 0, closed: 0, parked: 0, cancelled: 0, overdue: 0, total: 0 };
  for (const r of rows || []) {
    const c = ruleB(r);
    t[c] += 1; t.total += 1;
    if (c === 'open' && isBlocked(r)) t.blocked += 1;
    if (c === 'open' && today && r.target_date && r.target_date < today) t.overdue += 1;
  }
  return t;
}
