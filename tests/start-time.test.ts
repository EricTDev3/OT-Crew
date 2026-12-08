import { startsAtFromWallClock } from "../src/lib/start-time";
import { describe, expect, test } from "vitest";

const CHICAGO = "America/Chicago";

describe("startsAtFromWallClock", () => {
  test("A winter time uses the standard offset (Chicago is UTC-6).", () => {
    const result = startsAtFromWallClock("2026-12-12", "17:00", CHICAGO);
    expect(result).toEqual({
      kind: "ok",
      startsAt: new Date("2026-12-12T23:00:00.000Z"),
    });
  });

  test("A summer time uses the daylight offset (Chicago is UTC-5).", () => {
    const result = startsAtFromWallClock("2026-07-15", "17:00", CHICAGO);
    expect(result).toEqual({
      kind: "ok",
      startsAt: new Date("2026-07-15T22:00:00.000Z"),
    });
  });

  test("The same wall time in another zone is a different moment.", () => {
    const result = startsAtFromWallClock("2026-12-12", "17:00", "America/Denver");
    expect(result).toEqual({
      kind: "ok",
      startsAt: new Date("2026-12-13T00:00:00.000Z"),
    });
  });

  test("On the day clocks spring forward, an afternoon time is daylight time (UTC-5).", () => {
    // Chicago jumps from 02:00 to 03:00 on 2026-03-08.
    const result = startsAtFromWallClock("2026-03-08", "15:00", CHICAGO);
    expect(result).toEqual({
      kind: "ok",
      startsAt: new Date("2026-03-08T20:00:00.000Z"),
    });
  });

  test("On the day clocks spring forward, a morning time after the jump is daylight time (UTC-5).", () => {
    // 06:00 read as UTC is still before the change (07:59 CST ends at 08:00Z),
    // so the first guess uses the wrong offset and the second look fixes it.
    const result = startsAtFromWallClock("2026-03-08", "06:00", CHICAGO);
    expect(result).toEqual({
      kind: "ok",
      startsAt: new Date("2026-03-08T11:00:00.000Z"),
    });
  });

  test("The day before the spring jump is still standard time (UTC-6).", () => {
    const result = startsAtFromWallClock("2026-03-07", "17:00", CHICAGO);
    expect(result).toEqual({
      kind: "ok",
      startsAt: new Date("2026-03-07T23:00:00.000Z"),
    });
  });

  test("On the day clocks fall back, an afternoon time is standard time (UTC-6).", () => {
    // Chicago falls back from 02:00 to 01:00 on 2026-11-01.
    const result = startsAtFromWallClock("2026-11-01", "15:00", CHICAGO);
    expect(result).toEqual({
      kind: "ok",
      startsAt: new Date("2026-11-01T21:00:00.000Z"),
    });
  });

  test("A zone with no daylight saving keeps one offset all year (Phoenix is UTC-7).", () => {
    const summer = startsAtFromWallClock("2026-07-15", "17:00", "America/Phoenix");
    const winter = startsAtFromWallClock("2026-12-12", "17:00", "America/Phoenix");
    expect(summer).toEqual({
      kind: "ok",
      startsAt: new Date("2026-07-16T00:00:00.000Z"),
    });
    expect(winter).toEqual({
      kind: "ok",
      startsAt: new Date("2026-12-13T00:00:00.000Z"),
    });
  });

  test("A date that does not exist is invalid.", () => {
    expect(startsAtFromWallClock("2026-02-30", "10:00", CHICAGO)).toEqual({
      kind: "invalid",
    });
  });

  test("A leap day is valid in a leap year and invalid otherwise.", () => {
    expect(startsAtFromWallClock("2028-02-29", "10:00", CHICAGO).kind).toBe("ok");
    expect(startsAtFromWallClock("2026-02-29", "10:00", CHICAGO).kind).toBe(
      "invalid",
    );
  });

  test("A time that does not exist is invalid.", () => {
    expect(startsAtFromWallClock("2026-12-12", "25:00", CHICAGO)).toEqual({
      kind: "invalid",
    });
    expect(startsAtFromWallClock("2026-12-12", "10:60", CHICAGO)).toEqual({
      kind: "invalid",
    });
  });

  test("Text in the wrong shape is invalid.", () => {
    expect(startsAtFromWallClock("12/12/2026", "10:00", CHICAGO).kind).toBe(
      "invalid",
    );
    expect(startsAtFromWallClock("2026-12-12", "10am", CHICAGO).kind).toBe(
      "invalid",
    );
    expect(startsAtFromWallClock("", "", CHICAGO).kind).toBe("invalid");
  });

  test("An unknown time zone is invalid.", () => {
    expect(startsAtFromWallClock("2026-12-12", "10:00", "Mars/Olympus")).toEqual(
      { kind: "invalid" },
    );
  });
});
