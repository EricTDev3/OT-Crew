import { expect, test, describe } from "vitest";
import { decideOtRequestChange } from "../src/lib/ot-request-permission";

describe("decideOtRequestChange", () => {
  test("Returns allowed if the role is admin", () => {
    expect(decideOtRequestChange("ADMIN")).toEqual({ kind: "allowed" });
  });

  test("Returns forbidden if the role is employee", () => {
    expect(decideOtRequestChange("EMPLOYEE")).toEqual({ kind: "forbidden" });
  });

  test("Returns forbidden if the role is lead", () => {
    expect(decideOtRequestChange("LEAD")).toEqual({ kind: "forbidden" });
  });
});
