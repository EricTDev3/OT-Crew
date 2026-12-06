import { afterAll, beforeEach, describe, test, expect } from "vitest";
import { resetDb, testDb } from "./helpers/db";
import { createInvite } from "../src/lib/invite";
import {
  createCompanyWithAdmin,
  type CreateCompanyWithAdminInput,
} from "../src/lib/company";
import { usersDepartmentCompany } from "../src/lib/users-department-company";

beforeEach(resetDb);
afterAll(() => testDb.$disconnect());

const companyInput1: CreateCompanyWithAdminInput = {
  clerkUserId: "user_1",
  email: "JSmith@acme.com",
  firstName: "Jay",
  lastName: "Smith",
  companyName: "Acme Corp",
  timeZone: "America/New_York",
  departmentNames: ["Finishing", "Soldering", "IT"],
};

const companyInput2: CreateCompanyWithAdminInput = {
  clerkUserId: "user_2",
  email: "DDavis@JJcorp.org",
  firstName: "David",
  lastName: "Joan",
  companyName: "JJ Corp",
  timeZone: "America/New_York",
  departmentNames: ["Finishing", "Soldering", "IT"],
};

let company1: Awaited<ReturnType<typeof createCompanyWithAdmin>>;
let company2: Awaited<ReturnType<typeof createCompanyWithAdmin>>;

beforeEach(async () => {
  company1 = await createCompanyWithAdmin(testDb, companyInput1);
  company2 = await createCompanyWithAdmin(testDb, companyInput2);
});

function deptId(company: typeof company1, name: string) {
  const dept = company.departments.find((d) => d.name === name);
  if (!dept) throw new Error(`No department named ${name}`);
  return dept.id;
}

async function invitePerson(
  company: typeof company1,
  input: {
    firstName: string;
    lastName: string;
    email: string;
    departments: string[];
  },
) {
  const result = await createInvite(testDb, company.id, {
    firstName: input.firstName,
    lastName: input.lastName,
    email: input.email,
    role: "EMPLOYEE",
    departmentIds: input.departments.map((name) => deptId(company, name)),
  });
  if (result.kind !== "invited") throw new Error("Test setup invite failed");

  return result.user;
}

describe("usersDepartmentCompany", () => {
  test("Each user can only see their own company's name and departments", async () => {
    const pat = await invitePerson(company1, {
      firstName: "Pat",
      lastName: "Lee",
      email: "pat@acme.com",
      departments: ["IT"],
    });
    const sam = await invitePerson(company2, {
      firstName: "Sam",
      lastName: "Ray",
      email: "sam@jjcorp.org",
      departments: ["IT"],
    });

    const user1 = await usersDepartmentCompany(testDb, company1.id, pat.id);
    const user2 = await usersDepartmentCompany(testDb, company2.id, sam.id);

    expect(user1?.company.name).toEqual("Acme Corp");
    expect(user2?.company.name).toEqual("JJ Corp");
    expect(user1?.memberships.map((m) => m.department.name)).toEqual(["IT"]);
    expect(user2?.memberships.map((m) => m.department.name)).toEqual(["IT"]);
  });

  test("a user id with another company's id returns null", async () => {
    const pat = await invitePerson(company1, {
      firstName: "Pat",
      lastName: "Lee",
      email: "pat@acme.com",
      departments: ["IT"],
    });

    // Pat belongs to company 1, so company 2's id must match nothing.
    const result = await usersDepartmentCompany(testDb, company2.id, pat.id);

    expect(result).toBeNull();
  });

  test("a user with no memberships gets an empty list", async () => {
    // The admin made by createCompanyWithAdmin has no memberships here.
    const admin = await testDb.user.findFirstOrThrow({
      where: { companyId: company1.id, role: "ADMIN" },
    });

    const result = await usersDepartmentCompany(
      testDb,
      company1.id,
      admin.id,
    );

    expect(result).not.toBeNull();
    expect(result?.memberships).toEqual([]);
  });

  test("hides a soft-deleted department", async () => {
    const pat = await invitePerson(company1, {
      firstName: "Pat",
      lastName: "Lee",
      email: "pat@acme.com",
      departments: ["Finishing", "IT"],
    });
    await testDb.department.update({
      where: { id: deptId(company1, "IT") },
      data: { deletedAt: new Date() },
    });

    const result = await usersDepartmentCompany(testDb, company1.id, pat.id);

    expect(result?.memberships.map((m) => m.department.name)).toEqual([
      "Finishing",
    ]);
  });

  test("departments come back in alphabetical order", async () => {
    // Listed out of order on purpose.
    const pat = await invitePerson(company1, {
      firstName: "Pat",
      lastName: "Lee",
      email: "pat@acme.com",
      departments: ["Soldering", "IT", "Finishing"],
    });

    const result = await usersDepartmentCompany(testDb, company1.id, pat.id);

    expect(result?.memberships.map((m) => m.department.name)).toEqual([
      "Finishing",
      "IT",
      "Soldering",
    ]);
  });
});
