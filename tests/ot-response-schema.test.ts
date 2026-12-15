import { expect, test, describe } from "vitest";
import { otResponseForm } from "../src/lib/schemas";

function validInput() {
  return { requestId: "7", answer: "AVAILABLE" };
}

describe("otResponseForm", () => {
  test("accepts a valid input, with the id coerced to a number", () => {
    const parsed = otResponseForm.safeParse(validInput());

    expect(parsed.success).toBe(true);
    expect(parsed.data).toEqual({ requestId: 7, answer: "AVAILABLE" });
  });

  test("accepts DECLINE", () => {
    const parsed = otResponseForm.safeParse({
      ...validInput(),
      answer: "DECLINE",
    });

    expect(parsed.success).toBe(true);
  });

  test.each(["", "maybe", "available", "WAITING"])(
    "refuses the answer %j",
    (answer) => {
      expect(
        otResponseForm.safeParse({ ...validInput(), answer }).success,
      ).toBe(false);
    },
  );

  test.each(["0", "-1", "1.5", "abc", ""])(
    "refuses the request id %j",
    (requestId) => {
      expect(
        otResponseForm.safeParse({ ...validInput(), requestId }).success,
      ).toBe(false);
    },
  );

  test("refuses a missing field", () => {
    expect(otResponseForm.safeParse({ answer: "AVAILABLE" }).success).toBe(
      false,
    );
    expect(otResponseForm.safeParse({ requestId: "7" }).success).toBe(false);
  });
});
