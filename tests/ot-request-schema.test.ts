import { otRequestForm } from "../src/lib/schemas";
import { describe, expect, test } from "vitest";

// The form sends strings, so the valid input is strings too.
function validInput() {
  return {
    departmentId: "3",
    date: "2026-12-20",
    time: "18:00",
    hours: "4",
    personnelNeeded: "5",
    description: "Rush order on the finishing line",
  };
}

describe("otRequestForm", () => {
  test("A valid request is accepted and the numbers are turned into numbers.", () => {
    const result = otRequestForm.safeParse(validInput());

    expect(result.success).toBe(true);
    expect(result.data).toEqual({
      departmentId: 3,
      date: "2026-12-20",
      time: "18:00",
      hours: 4,
      personnelNeeded: 5,
      description: "Rush order on the finishing line",
    });
  });

  test("The description is trimmed.", () => {
    const result = otRequestForm.safeParse({
      ...validInput(),
      description: "  Rush order  ",
    });

    expect(result.data?.description).toBe("Rush order");
  });

  test("An empty or blank description is rejected.", () => {
    expect(
      otRequestForm.safeParse({ ...validInput(), description: "" }).success,
    ).toBe(false);
    expect(
      otRequestForm.safeParse({ ...validInput(), description: "   " }).success,
    ).toBe(false);
  });

  test("A description over 1000 characters is rejected.", () => {
    const result = otRequestForm.safeParse({
      ...validInput(),
      description: "a".repeat(1001),
    });

    expect(result.success).toBe(false);
  });

  test("Hours of 1 and 8 are accepted.", () => {
    expect(otRequestForm.safeParse({ ...validInput(), hours: "1" }).success).toBe(
      true,
    );
    expect(otRequestForm.safeParse({ ...validInput(), hours: "8" }).success).toBe(
      true,
    );
  });

  test("Hours of 0, 9, a decimal, and text are rejected.", () => {
    for (const hours of ["0", "9", "2.5", "-1", "", "abc"]) {
      expect(otRequestForm.safeParse({ ...validInput(), hours }).success).toBe(
        false,
      );
    }
  });

  test("Personnel needed of 1 and a large number are accepted.", () => {
    expect(
      otRequestForm.safeParse({ ...validInput(), personnelNeeded: "1" }).success,
    ).toBe(true);
    expect(
      otRequestForm.safeParse({ ...validInput(), personnelNeeded: "100000" })
        .success,
    ).toBe(true);
  });

  test("Personnel needed of 0, over the ceiling, a decimal, and text are rejected.", () => {
    for (const personnelNeeded of ["0", "100001", "2.5", "-3", "", "abc"]) {
      expect(
        otRequestForm.safeParse({ ...validInput(), personnelNeeded }).success,
      ).toBe(false);
    }
  });

  test("A missing or invalid department id is rejected.", () => {
    for (const departmentId of ["0", "-1", "1.5", "", "abc"]) {
      expect(
        otRequestForm.safeParse({ ...validInput(), departmentId }).success,
      ).toBe(false);
    }
  });

  test("A date or time in the wrong shape is rejected.", () => {
    for (const date of ["12/20/2026", "2026-12-2", "", "tomorrow"]) {
      expect(otRequestForm.safeParse({ ...validInput(), date }).success).toBe(
        false,
      );
    }
    for (const time of ["6pm", "6:00", "18:00:00", ""]) {
      expect(otRequestForm.safeParse({ ...validInput(), time }).success).toBe(
        false,
      );
    }
  });

  test("A missing field is rejected.", () => {
    const input: Partial<ReturnType<typeof validInput>> = validInput();
    delete input.description;

    expect(otRequestForm.safeParse(input).success).toBe(false);
  });
});
