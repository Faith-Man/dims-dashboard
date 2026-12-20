// RAQIA test branch: no writes to the shared DIMS database (ruling E2, A1 v1.2).
// Production promotion must change this deliberately, under its own approval.
export const SHARED_WRITES_ENABLED = false;
export function guardedWrite(fn) {
  if (!SHARED_WRITES_ENABLED) return Promise.resolve({ skipped: true });
  return fn();
}
