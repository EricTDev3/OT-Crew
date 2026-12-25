import { describe, expect, test } from "vitest";
import { decideRequestClosingChange } from "../src/lib/request-closing-permission";

describe("decideRequestClosingChange", () => {
  test("Returns allowed if the role is admin", () => {
    expect(decideRequestClosingChange("ADMIN")).toEqual({ kind: "allowed" });
  });

  test("Returns forbidden if the role is employee", () => {
    expect(decideRequestClosingChange("EMPLOYEE")).toEqual({
      kind: "forbidden",
    });
  });

  // Update this test when leads get their department check: a lead may close
  // or reopen requests only in the departments they lead, so allow LEAD
  // together with that check.
  test("Returns forbidden if the role is lead", () => {
    expect(decideRequestClosingChange("LEAD")).toEqual({ kind: "forbidden" });
  });
});
