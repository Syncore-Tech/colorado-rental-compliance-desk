/**
 * Date-only arithmetic on YYYY-MM-DD strings.
 *
 * Everything is computed in UTC, so results never depend on the machine's time
 * zone or on daylight saving. ISO date strings also sort and compare correctly
 * with < and >, which the rest of the app relies on.
 */

export type IsoDate = string;

const MS_PER_DAY = 86_400_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function toUtcMs(date: IsoDate): number {
  const match = ISO_DATE.exec(date);
  if (!match) throw new RangeError(`Expected a YYYY-MM-DD date, got "${date}"`);
  const ms = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  // Date.UTC rolls 2027-02-30 over to March; reject that instead.
  if (fromUtcMs(ms) !== date) throw new RangeError(`"${date}" is not a real calendar date`);
  return ms;
}

function fromUtcMs(ms: number): IsoDate {
  return new Date(ms).toISOString().slice(0, 10);
}

export function isValidDate(value: unknown): value is IsoDate {
  if (typeof value !== 'string') return false;
  try {
    toUtcMs(value);
    return true;
  } catch {
    return false;
  }
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return fromUtcMs(toUtcMs(date) + days * MS_PER_DAY);
}

/** Same month and day N years later. Feb 29 becomes Feb 28 in a non-leap year. */
export function addYears(date: IsoDate, years: number): IsoDate {
  toUtcMs(date);
  const year = String(Number(date.slice(0, 4)) + years).padStart(4, '0');
  const candidate = `${year}${date.slice(4)}`;
  return isValidDate(candidate) ? candidate : `${year}-02-28`;
}

/** Whole days from `from` to `to`; negative when `to` is earlier. */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return (toUtcMs(to) - toUtcMs(from)) / MS_PER_DAY;
}

/** The calendar date on the user's own clock (not the UTC date). */
export function localToday(now: Date = new Date()): IsoDate {
  const year = String(now.getFullYear()).padStart(4, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const DISPLAY = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

export function formatDate(date: IsoDate): string {
  return DISPLAY.format(toUtcMs(date));
}
