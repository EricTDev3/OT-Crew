import { afterAll, beforeEach, describe, test, expect } from "vitest";
import { resetDb, testDb } from "./helpers/db";
import {
  createCompanyWithAdmin,
  type CreateCompanyWithAdminInput,
} from "../src/lib/company";
import { listStaff } from "../src/lib/staff";
import { createInvite } from "../src/lib/invite";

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

describe("listStaff", () => {
  test("each company sees only its own people", async () => {
    // Both companies have a department called "IT", so a name-only filter would leak.
    await invitePerson(company1, {
      firstName: "Pat",
      lastName: "Lee",
      email: "pat@acme.com",
      departments: ["IT"],
    });
    await invitePerson(company2, {
      firstName: "Sam",
      lastName: "Ray",
      email: "sam@jjcorp.org",
      departments: ["IT"],
    });

    const staff1 = await listStaff(testDb, company1.id);
    const staff2 = await listStaff(testDb, company2.id);

    expect(staff1.map((p) => p.email).sort()).toEqual([
      "jsmith@acme.com",
      "pat@acme.com",
    ]);
    expect(staff2.map((p) => p.email).sort()).toEqual([
      "ddavis@jjcorp.org",
      "sam@jjcorp.org",
    ]);
  });

  test("a company with only its admin returns just the admin, with no departments", async () => {
    const staff = await listStaff(testDb, company1.id);

    expect(staff).toHaveLength(1);
    expect(staff[0].email).toBe("jsmith@acme.com");
    expect(staff[0].status).toBe("ACTIVE");
    expect(staff[0].memberships).toEqual([]);
  });

  test("shows an invited person with their status and department names", async () => {
    await invitePerson(company1, {
      firstName: "Pat",
      lastName: "Lee",
      email: "pat@acme.com",
      departments: ["Finishing", "IT"],
    });

    const staff = await listStaff(testDb, company1.id);
    const pat = staff.find((p) => p.email === "pat@acme.com");

    expect(pat?.status).toBe("INVITED");
    expect(pat?.memberships.map((m) => m.department.name)).toEqual([
      "Finishing",
      "IT",
    ]);
  });

  test("hides a removed person", async () => {
    const pat = await invitePerson(company1, {
      firstName: "Pat",
      lastName: "Lee",
      email: "pat@acme.com",
      departments: ["IT"],
    });
    await testDb.user.update({
      where: { id: pat.id },
      data: { status: "REMOVED", removedAt: new Date() },
    });

    const staff = await listStaff(testDb, company1.id);

    expect(staff.map((p) => p.email)).toEqual(["jsmith@acme.com"]);
  });

  test("hides a soft-deleted department but still lists the person", async () => {
    await invitePerson(company1, {
      firstName: "Pat",
      lastName: "Lee",
      email: "pat@acme.com",
      departments: ["Finishing", "IT"],
    });
    await testDb.department.update({
      where: { id: deptId(company1, "IT") },
      data: { deletedAt: new Date() },
    });

    const staff = await listStaff(testDb, company1.id);
    const pat = staff.find((p) => p.email === "pat@acme.com");

    expect(pat).toBeDefined();
    expect(pat?.memberships.map((m) => m.department.name)).toEqual([
      "Finishing",
    ]);
  });

  test("returns only the fields the page needs", async () => {
    const staff = await listStaff(testDb, company1.id);

    expect(Object.keys(staff[0]).sort()).toEqual([
      "email",
      "firstName",
      "id",
      "lastName",
      "memberships",
      "role",
      "status",
    ]);
  });

  test("orders by last name, then by id for the same last name", async () => {
    // Created in this order: Zed (Adams), Amy (Young), Bob (Adams).
    await invitePerson(company1, {
      firstName: "Zed",
      lastName: "Adams",
      email: "zed@acme.com",
      departments: ["IT"],
    });
    await invitePerson(company1, {
      firstName: "Amy",
      lastName: "Young",
      email: "amy@acme.com",
      departments: ["IT"],
    });
    await invitePerson(company1, {
      firstName: "Bob",
      lastName: "Adams",
      email: "bob@acme.com",
      departments: ["IT"],
    });

    const staff = await listStaff(testDb, company1.id);

    // Adams (Zed, then Bob by id), Smith (the admin), Young.
    expect(staff.map((p) => p.firstName)).toEqual([
      "Zed",
      "Bob",
      "Jay",
      "Amy",
    ]);
  });

  test("lists a person's departments alphabetically", async () => {
    // Given in the order IT, Soldering, Finishing.
    await invitePerson(company1, {
      firstName: "Pat",
      lastName: "Lee",
      email: "pat@acme.com",
      departments: ["IT", "Soldering", "Finishing"],
    });

    const staff = await listStaff(testDb, company1.id);
    const pat = staff.find((p) => p.email === "pat@acme.com");

    expect(pat?.memberships.map((m) => m.department.name)).toEqual([
      "Finishing",
      "IT",
      "Soldering",
    ]);
  });
});
