/** The contest runs on one global clock: the day turns at 00:00 KST (15:00 UTC). */
export const DAY_MS = 86_400_000;
export const SLOT_MS = 15 * 60_000;
export const SLOTS = 96;
const KST_MS = 9 * 3_600_000;

export const contestDate = (now: number): string => new Date(now + KST_MS).toISOString().slice(0, 10);

export const slotOf = (now: number): number => Math.floor(((now + KST_MS) % DAY_MS) / SLOT_MS);

export const slotStart = (date: string, slot: number): number =>
  Date.parse(`${date}T00:00:00Z`) - KST_MS + slot * SLOT_MS;

export const addDays = (date: string, n: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

/** Monday of the week containing the date. */
export const weekStart = (date: string): string =>
  addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));

export function isDate(v: string | null): v is string {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = Date.parse(`${v}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
}

const hhmm = (ms: number) => new Date(ms).toISOString().slice(11, 16);

/** Clock time of an instant in both zones the contest runs on. */
export const timeLabel = (at: number): string => `${hhmm(at + KST_MS)} KST (${hhmm(at)} UTC)`;

export const slotLabel = (date: string, slot: number): string => timeLabel(slotStart(date, slot));
