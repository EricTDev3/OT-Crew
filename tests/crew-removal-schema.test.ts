import { describe, expect, test } from "vitest";
import { crewRemovalForm } from "../src/lib/schemas";

// Strings, because that is what a form sends. Each test changes one field.
const validInput = { requestId: "12", userId: "7" };

function accepts(changes: Record<string, unknown>) {
  return crewRemovalForm.safeParse({ ...validInput, ...changes }).success;
}

describe("crewRemovalForm", () => {
  test("a valid input comes out as numbers", () => {
    expect(crewRemovalForm.parse(validInput)).toEqual({
      requestId: 12,
      userId: 7,
    });
  });

  describe.each(["requestId", "userId"])("%s", (field) => {
    test("accepts 1", () => {
      expect(accepts({ [field]: "1" })).toBe(true);
    });

    test.each(["0", "-1", "1.5", "abc", ""])("refuses %j", (value) => {
      expect(accepts({ [field]: value })).toBe(false);
    });

    // formData.get returns null for a missing field.
    test.each([null, undefined])("refuses a missing value (%s)", (value) => {
      expect(accepts({ [field]: value })).toBe(false);
    });
  });
});
