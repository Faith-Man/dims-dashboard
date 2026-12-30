// TASK-0011 (3N1 msgs 44/45, 2026-12-30): the 6:00 AM delivery status comes from evidence — the latest saved
// scheduled run in ddbb_test_runs — never from an old recorded note. Pure: no DOM, no network, no writes.
// Eastern Time throughout, so it stays correct across daylight-saving changes.
export const TZ = 'America/New_York';
export const DUE_BY = { hour: 6, minute: 30 }; // the 6:00 AM run takes about 75 s; a run still missing at 6:30 is late

export function nyNow(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), minute: Number(p.minute) };
}
const prevDate = iso => { const t = new Date(iso + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() - 1); return t.toISOString().slice(0, 10); };
export const timeET = iso => new Date(iso).toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit', second: '2-digit' }) + ' ET';

// last: the newest row with trigger = 'scheduled-6am' ({ run_id, run_date, generated_at }), null if none, undefined if unreadable.
// Returns { state, kind, text }: kind is the status-row tone used on the page (ok | prog | bad | unv).
export function deliveryStatus(last, now = new Date()) {
  const n = nyNow(now);
  if (last === undefined) return { state: 'unknown', kind: 'unv', text: 'Unverified — the delivery record could not be read this time' };
  const late = n.hour > DUE_BY.hour || (n.hour === DUE_BY.hour && n.minute >= DUE_BY.minute);
  if (last && last.run_date === n.date) return { state: 'delivered', kind: 'ok', text: `Delivered today at ${timeET(last.generated_at)} · run ${last.run_id} (test site)` };
  if (!late && last && last.run_date === prevDate(n.date)) return { state: 'pending', kind: 'prog', text: `Today's 6:00 AM run is not due yet · last delivered ${last.run_date} at ${timeET(last.generated_at)}` };
  return { state: 'missed', kind: 'bad', text: last ? `No run saved for today by 6:30 AM ET · last delivered ${last.run_date} at ${timeET(last.generated_at)} (run ${last.run_id})` : 'No scheduled run has ever been saved' };
}
