// Turns what an admin types (a date, a time, and the company's time zone) into
// one exact moment. The result is stored as OtRequest.startsAt.
//
// Decided: overtime does not start in the middle of the night, so the two
// times a year when the clock skips or repeats an hour (around 2 AM) are not
// handled. A time typed inside that hour gets an answer, but it may be an hour off.
export type StartTimeResult =
  | { kind: "ok"; startsAt: Date }
  | { kind: "invalid" }; // not a real date, time, or zone

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_PATTERN = /^(\d{2}):(\d{2})$/;

// How far the zone is ahead of UTC at a given moment, in milliseconds.
// Chicago in winter is -6 hours, in summer -5 hours.
function offsetAt(timeZone: string, instant: number): number {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

  const parts: Record<string, number> = {};
  for (const part of formatter.formatToParts(new Date(instant))) {
    if (part.type !== "literal") parts[part.type] = Number(part.value);
  }

  // The zone's wall clock, read as if it were UTC, minus the real moment.
  const wallAsUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
  );

  return wallAsUtc - instant;
}

// Both strings come from the form, so they are checked here as well as in Zod.
// date is "YYYY-MM-DD", time is "HH:MM" (24 hour), timeZone is an IANA name.
export function startsAtFromWallClock(
  date: string,
  time: string,
  timeZone: string,
): StartTimeResult {
  const dateMatch = DATE_PATTERN.exec(date);
  const timeMatch = TIME_PATTERN.exec(time);
  if (!dateMatch || !timeMatch) return { kind: "invalid" };

  const [year, month, day] = dateMatch.slice(1).map(Number);
  const [hour, minute] = timeMatch.slice(1).map(Number);

  // The wall clock the admin typed, read as if it were UTC.
  const wall = Date.UTC(year, month - 1, day, hour, minute);

  // Date.UTC rolls over (Feb 30 becomes Mar 2), so read it back and compare.
  const check = new Date(wall);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day ||
    check.getUTCHours() !== hour ||
    check.getUTCMinutes() !== minute
  ) {
    return { kind: "invalid" };
  }

  try {
    // First guess: use the offset at the moment the wall clock reads as UTC.
    const guess = wall - offsetAt(timeZone, wall);

    // The guess can land on the other side of a clock change (the offset there
    // differs), so ask again at the guess and use that offset.
    const startsAt = wall - offsetAt(timeZone, guess);

    return { kind: "ok", startsAt: new Date(startsAt) };
  } catch (error) {
    // Intl throws a RangeError for a time zone name it does not know.
    if (error instanceof RangeError) return { kind: "invalid" };
    throw error;
  }
}
