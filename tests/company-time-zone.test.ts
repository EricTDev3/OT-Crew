import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { resetDb, testDb } from "./helpers/db";
import {
  createCompanyWithAdmin,
  getCompanyTimeZone,
  type CreateCompanyWithAdminInput,
} from "../src/lib/company";

beforeEach(resetDb);
afterAll(() => testDb.$disconnect());

// The two companies have different zones, so a function that ignored
// companyId or returned a fixed zone could not pass both tests.
const input1: CreateCompanyWithAdminInput = {
  clerkUserId: "user_1",
  email: "JSmith@acme.com",
  firstName: "Jay",
  lastName: "Smith",
  companyName: "Acme Corp",
  timeZone: "America/New_York",
  departmentNames: ["IT"],
};

const input2: CreateCompanyWithAdminInput = {
  clerkUserId: "user_2",
  email: "DDavis@JJcorp.org",
  firstName: "David",
  lastName: "Joan",
  companyName: "JJ Corp",
  timeZone: "America/Los_Angeles",
  departmentNames: ["IT"],
};

describe("getCompanyTimeZone", () => {
  test("Returns each company's own time zone", async () => {
    const company1 = await createCompanyWithAdmin(testDb, input1);
    const company2 = await createCompanyWithAdmin(testDb, input2);

    expect(await getCompanyTimeZone(testDb, company1.id)).toBe(
      "America/New_York",
    );
    expect(await getCompanyTimeZone(testDb, company2.id)).toBe(
      "America/Los_Angeles",
    );
  });

  test("Returns null when no company has that id", async () => {
    await createCompanyWithAdmin(testDb, input1);

    expect(await getCompanyTimeZone(testDb, 999999)).toBeNull();
  });
});
