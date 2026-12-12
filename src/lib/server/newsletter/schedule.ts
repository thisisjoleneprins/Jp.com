/**
 * Scheduling in the owner's time zone (default Europe/Amsterdam). A local date + time is turned into one exact UTC
 * instant, or refused: in the past, too far ahead, a time that doesn't exist (clocks jump forward, last Sunday of March)
 * or a time that happens twice (clocks go back, last Sunday of October) unless the owner picks which one.
 */
export const DEFAULT_ZONE = 'Europe/Amsterdam';
export const MIN_LEAD_MINUTES = 10;
export const MAX_DAYS_AHEAD = 30;

const parts = (ms: number, zone: string) => {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};
/** Offset (minutes east of UTC) of a zone at an instant. */
export function offsetAt(ms: number, zone: string): number {
  const local = parts(ms, zone);
  return Math.round((Date.parse(`${local}:00Z`) - Math.floor(ms / 60000) * 60000) / 60000);
}
export const formatOffset = (min: number) => `UTC${min >= 0 ? '+' : '−'}${String(Math.floor(Math.abs(min) / 60)).padStart(2, '0')}:${String(Math.abs(min) % 60).padStart(2, '0')}`;
export const zoneAbbrev = (ms: number, zone: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: zone, timeZoneName: 'short' }).formatToParts(new Date(ms)).find((x) => x.type === 'timeZoneName')?.value ?? '';

export type ScheduleResult =
  | { ok: true; at: string; local: string; zone: string; label: string }
  | { ok: false; code: 'format' | 'zone' | 'missing' | 'past' | 'too-far' | 'ambiguous'; error: string; options?: { offset: number; label: string }[] }
  | { ok: false; code: 'nonexistent'; error: string };

/** Every instant whose wall-clock time in `zone` is `local` (0, 1 or 2 of them). */
export function candidates(local: string, zone: string): number[] {
  const asUtc = Date.parse(`${local}:00Z`);
  const offsets = new Set([offsetAt(asUtc - 36e5 * 26, zone), offsetAt(asUtc, zone), offsetAt(asUtc + 36e5 * 26, zone)]);
  return [...offsets].map((o) => asUtc - o * 60000).filter((ms) => parts(ms, zone) === local).sort((a, b) => a - b);
}

export function describe(ms: number, zone: string): string {
  const d = new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms));
  return `${d} (${zone.replace('_', ' ')}, ${zoneAbbrev(ms, zone)} ${formatOffset(offsetAt(ms, zone))})`;
}

export function resolveSchedule(date: string, time: string, zone = DEFAULT_ZONE, offsetChoice?: number, nowMs = Date.now()): ScheduleResult {
  if (!date || !time) return { ok: false, code: 'missing', error: 'Choose a date and a time.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return { ok: false, code: 'format', error: 'Use a date like 2027-03-28 and a time like 09:30.' };
  try { new Intl.DateTimeFormat('en-GB', { timeZone: zone }); } catch { return { ok: false, code: 'zone', error: 'Unknown time zone.' }; }
  const local = `${date}T${time}`;
  if (Number.isNaN(Date.parse(`${local}:00Z`)) || parts(Date.parse(`${local}:00Z`), 'UTC') !== local) return { ok: false, code: 'format', error: 'That date doesn’t exist.' };
  const list = candidates(local, zone);
  if (!list.length) return { ok: false, code: 'nonexistent', error: `${time} doesn’t exist on ${date} in ${zone.replace('_', ' ')}: the clocks go forward that night. Choose a time after the change (for example ${String(Number(time.slice(0, 2)) + 1).padStart(2, '0')}${time.slice(2)}).` };
  let ms = list[0];
  if (list.length > 1) {
    const options = list.map((x) => ({ offset: offsetAt(x, zone), label: `${time} ${zoneAbbrev(x, zone)} (${formatOffset(offsetAt(x, zone))}) — ${x === list[0] ? 'the first time, before the clocks go back' : 'the second time, after the clocks go back'}` }));
    const pick = list.find((x) => offsetAt(x, zone) === offsetChoice);
    if (offsetChoice === undefined || pick === undefined) return { ok: false, code: 'ambiguous', error: `${time} happens twice on ${date} in ${zone.replace('_', ' ')} (the clocks go back). Choose which one.`, options };
    ms = pick;
  }
  if (ms < nowMs + MIN_LEAD_MINUTES * 60000) return { ok: false, code: 'past', error: `Choose a time at least ${MIN_LEAD_MINUTES} minutes from now.` };
  if (ms > nowMs + MAX_DAYS_AHEAD * 864e5) return { ok: false, code: 'too-far', error: `Choose a time within the next ${MAX_DAYS_AHEAD} days.` };
  return { ok: true, at: new Date(ms).toISOString(), local, zone, label: describe(ms, zone) };
}
