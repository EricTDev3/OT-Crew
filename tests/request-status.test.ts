import { describe, test, expect } from "vitest";
import { decideRequestStatus } from "../src/lib/request-status";

describe("decideRequestStatus", () => {
  test("open and unanswered", () => {
    expect(decideRequestStatus(null, null, false)).toEqual({
      kind: "unanswered",
    });
  });

  test("open and declined", () => {
    expect(decideRequestStatus("DECLINE", null, false)).toEqual({
      kind: "declined",
    });
  });

  test("open, Available, not picked yet is waiting", () => {
    expect(decideRequestStatus("AVAILABLE", null, false)).toEqual({
      kind: "waiting",
    });
  });

  test("selected while open, with the hours granted", () => {
    expect(decideRequestStatus("AVAILABLE", 3, false)).toEqual({
      kind: "selected",
      hoursGranted: 3,
    });
  });

  test("stays selected after closing", () => {
    expect(decideRequestStatus("AVAILABLE", 3, true)).toEqual({
      kind: "selected",
      hoursGranted: 3,
    });
  });

  test("closed, Available, not picked is not selected", () => {
    expect(decideRequestStatus("AVAILABLE", null, true)).toEqual({
      kind: "not-selected",
    });
  });

  test("closed and never in the running is just closed", () => {
    expect(decideRequestStatus(null, null, true)).toEqual({ kind: "closed" });
    expect(decideRequestStatus("DECLINE", null, true)).toEqual({
      kind: "closed",
    });
  });
});
