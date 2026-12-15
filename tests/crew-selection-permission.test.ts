import { expect, test, describe } from "vitest";
import { decideCrewSelectionChange } from "../src/lib/crew-selection-permission";

describe("decideCrewSelectionChange", () => {
  test("Returns allowed if the role is admin", () => {
    expect(decideCrewSelectionChange("ADMIN")).toEqual({ kind: "allowed" });
  });

  test("Returns forbidden if the role is employee", () => {
    expect(decideCrewSelectionChange("EMPLOYEE")).toEqual({
      kind: "forbidden",
    });
  });

  // Update this test when leads get their department check: a lead may select
  // only for their own departments, so allow LEAD together with that check.
  test("Returns forbidden if the role is lead", () => {
    expect(decideCrewSelectionChange("LEAD")).toEqual({ kind: "forbidden" });
  });
});
