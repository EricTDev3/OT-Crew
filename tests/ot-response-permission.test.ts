import { expect, test, describe } from "vitest";
import { decideOtResponseChange } from "../src/lib/ot-response-permission";

describe("decideOtResponseChange", () => {
  test("Returns allowed if the role is employee", () => {
    expect(decideOtResponseChange("EMPLOYEE")).toEqual({ kind: "allowed" });
  });

  test("Returns forbidden if the role is admin", () => {
    expect(decideOtResponseChange("ADMIN")).toEqual({ kind: "forbidden" });
  });

  test("Returns forbidden if the role is lead", () => {
    expect(decideOtResponseChange("LEAD")).toEqual({ kind: "forbidden" });
  });
});
