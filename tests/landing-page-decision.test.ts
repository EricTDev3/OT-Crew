import { expect, test, describe } from "vitest";
import { decideLanding } from "../src/lib/landingPage";

describe("decideLanding", () => {
  test("An admin is redirected to /ot-requests", () => {
    const result = decideLanding("ADMIN");

    expect(result).toEqual({ kind: "redirect", to: "/ot-requests" });
  });

  test("An employee is redirected to /requests", () => {
    const result = decideLanding("EMPLOYEE");

    expect(result).toEqual({ kind: "redirect", to: "/requests" });
  });

  test("A lead is redirected to /ot-requests", () => {
    const result = decideLanding("LEAD");

    expect(result).toEqual({ kind: "redirect", to: "/ot-requests" });
  });
});
