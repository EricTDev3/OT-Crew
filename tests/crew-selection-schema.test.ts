import { expect, test, describe } from "vitest";
import { crewSelectionForm } from "../src/lib/schemas";

function validInput() {
  return { requestId: "7", userId: "21", hoursGranted: "6" };
}

describe("crewSelectionForm", () => {
  test("A valid input comes out as numbers", () => {
    const parsed = crewSelectionForm.safeParse(validInput());

    expect(parsed.success).toBe(true);
    expect(parsed.data).toEqual({ requestId: 7, userId: 21, hoursGranted: 6 });
  });

  test("hours granted of '1' and '8' are accepted", () => {
    const parsed1 = crewSelectionForm.safeParse({
      ...validInput(),
      hoursGranted: "1",
    });
    const parsed2 = crewSelectionForm.safeParse({
      ...validInput(),
      hoursGranted: "8",
    });

    expect(parsed1.success).toBe(true);
    expect(parsed2.success).toBe(true);
  });

  const hoursInput = ["0", "9", "-1", "1.5", "abc", ""] as const;

  for (const hour of hoursInput) {
    test(`hoursGranted "${hour}" is refused`, () => {
      const input = { ...validInput(), hoursGranted: hour };

      const parsed = crewSelectionForm.safeParse(input);

      expect(parsed.success).toBe(false);
    });
  }

  // requestId and userId follow the same rule: a whole number of 1 or more.
  const idFields = ["requestId", "userId"] as const;
  const badIds = ["0", "-1", "1.5", "abc", ""] as const;

  for (const field of idFields) {
    for (const bad of badIds) {
      test(`${field} "${bad}" is refused`, () => {
        const input = { ...validInput(), [field]: bad };

        const parsed = crewSelectionForm.safeParse(input);

        expect(parsed.success).toBe(false);
      });
    }

    test(`${field} "1" is accepted`, () => {
      const input = { ...validInput(), [field]: "1" };

      const parsed = crewSelectionForm.safeParse(input);

      expect(parsed.success).toBe(true);
    });
  }

  const fields = ["requestId", "userId", "hoursGranted"] as const;

  for (const field of fields) {
    test(`a missing ${field} is refused`, () => {
      const input = validInput();
      delete input[field];

      const parsed = crewSelectionForm.safeParse(input);

      expect(parsed.success).toBe(false);
    });
  }
});
