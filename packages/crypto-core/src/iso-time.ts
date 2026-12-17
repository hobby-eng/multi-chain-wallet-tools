// A provider's date in its ISO 8601 form, read whole. Date.parse and new Date also read free text
// around a date and a date without its offset as local time, and engines differ on a day or an
// hour that does not exist; any of these would then stand in a report or an export as the date
// (AUD-037-FUN002, review R4-SEC-07).

/** A date and time with its offset, Z or ±hh:mm, and an optional fraction of a second. */
const ISO_TIMESTAMP =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(?:Z|[+-](\d{2}):(\d{2}))$/u;

/** The days of `month` (1 to 12) of `year`. */
function daysOf(year: number, month: number): number {
  return new Date(Date.UTC(2000 + (year % 400), month, 0)).getUTCDate();
}

/** `value` as a Date when it is such a date and every part of it exists; null otherwise. */
export function isoTime(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const match = ISO_TIMESTAMP.exec(value);
  if (match === null) return null;
  const [year, month, day, hour, minute, second] = match.slice(1, 7).map(Number) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const offsetHours = match[7] === undefined ? 0 : Number(match[7]);
  const offsetMinutes = match[8] === undefined ? 0 : Number(match[8]);
  if (month < 1 || month > 12 || day < 1 || day > daysOf(year, month)) return null;
  if (hour > 23 || minute > 59 || second > 59 || offsetHours > 23 || offsetMinutes > 59)
    return null;
  const time = new Date(value);
  return Number.isNaN(time.getTime()) ? null : time;
}
