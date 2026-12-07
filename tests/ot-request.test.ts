import { afterAll, beforeEach, describe, test, expect } from "vitest";
import { resetDb, testDb } from "./helpers/db";
import {
  createCompanyWithAdmin,
  type CreateCompanyWithAdminInput,
} from "../src/lib/company";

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

function validRequest() {
  return {
    companyId: company1.id,
    departmentId: deptId(company1, "IT"),
    createdById: company1.users[0].id,
    startsAt: new Date("2027-01-15T14:00:00Z"),
    hours: 4,
    personnelNeeded: 2,
    description: "Rush order",
  };
}

describe("OtRequest", () => {
  test("creates a valid request", async () => {
    const request = await testDb.otRequest.create({ data: validRequest() });

    expect(request.version).toBe(1);
    expect(request.closedAt).toBe(null);
  });

  test("a department from another company is refused", async () => {
    await expect(
      testDb.otRequest.create({
        data: { ...validRequest(), departmentId: deptId(company2, "IT") },
      }),
    ).rejects.toThrow("Foreign key constraint");

    expect(await testDb.otRequest.count()).toEqual(0);
  });

  test("a creator from another company is refused", async () => {
    await expect(
      testDb.otRequest.create({
        data: { ...validRequest(), createdById: company2.users[0].id },
      }),
    ).rejects.toThrow("Foreign key constraint");

    expect(await testDb.otRequest.count()).toEqual(0);
  });

  test("deleting a company deletes its requests", async () => {
    await testDb.otRequest.create({ data: validRequest() });

    await testDb.company.delete({
      where: { id: company1.id },
    });

    expect(await testDb.otRequest.count()).toEqual(0);
    // Only company 1 is gone; company 2 is untouched.
    expect(await testDb.company.count()).toEqual(1);
  });

  test("deleting a department that has requests is refused", async () => {
    await testDb.otRequest.create({ data: validRequest() });

    await expect(
      testDb.department.delete({ where: { id: deptId(company1, "IT") } }),
    ).rejects.toThrow("Foreign key constraint");

    expect(await testDb.otRequest.count()).toEqual(1);
    // The department itself is still there.
    expect(
      await testDb.department.findUnique({
        where: { id: deptId(company1, "IT") },
      }),
    ).not.toBeNull();
  });
});
