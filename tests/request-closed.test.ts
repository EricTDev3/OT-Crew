import { isRequestClosed } from "../src/lib/request-closed";
import { describe, expect, test } from "vitest";

const now = new Date("2026-12-12T12:00:00.000Z");

// A request that is open: starts in the future and was never closed.
function openRequest() {
  return {
    startsAt: new Date("2026-12-12T18:00:00.000Z"),
    closedAt: null as Date | null,
  };
}

describe("isRequestClosed", () => {
  test("A request that starts in the future and was never closed is open.", () => {
    expect(isRequestClosed(openRequest(), now)).toBe(false);
  });

  test("A request whose start time has passed is closed.", () => {
    const request = {
      ...openRequest(),
      startsAt: new Date("2026-12-12T11:59:00.000Z"),
    };
    expect(isRequestClosed(request, now)).toBe(true);
  });

  test("A request is closed at exactly its start time.", () => {
    const request = { ...openRequest(), startsAt: new Date(now) };
    expect(isRequestClosed(request, now)).toBe(true);
  });

  test("A request is still open one millisecond before its start time.", () => {
    const request = {
      ...openRequest(),
      startsAt: new Date(now.getTime() + 1),
    };
    expect(isRequestClosed(request, now)).toBe(false);
  });

  test("A request an admin closed is closed even though it starts in the future.", () => {
    const request = {
      ...openRequest(),
      closedAt: new Date("2026-12-12T10:00:00.000Z"),
    };
    expect(isRequestClosed(request, now)).toBe(true);
  });

  test("A request that was closed and has also started is closed.", () => {
    const request = {
      startsAt: new Date("2026-12-12T11:00:00.000Z"),
      closedAt: new Date("2026-12-12T10:00:00.000Z"),
    };
    expect(isRequestClosed(request, now)).toBe(true);
  });
});
