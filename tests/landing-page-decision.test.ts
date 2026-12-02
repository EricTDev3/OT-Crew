import { expect, test, describe } from "vitest";
import { decideLanding } from "../src/lib/landingPage";

describe("decideLanding", () => {
  test("An admin stays on the dashboard", () => {
    const result = decideLanding("ADMIN");

    expect(result).toEqual({ kind: "stay" });
  });

  test("An employee is redirected to /requests", () => {
    const result = decideLanding("EMPLOYEE");

    expect(result).toEqual({ kind: "redirect", to: "/requests" });
  });

  test("A lead stays on the dashboard", () => {
    const result = decideLanding("LEAD");

    expect(result).toEqual({ kind: "stay" });
  });
});
