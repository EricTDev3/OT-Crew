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
// Two employees in company 1 and one in company 2.
let ana: { id: number };
let ben: { id: number };
let cara: { id: number };
// A second admin in company 1, who does the selecting (so deleting the selector is not blocked by the request they posted).
let dee: { id: number };
// Two requests in company 1 and one in company 2.
let request1: { id: number };
let request2: { id: number };
let otherCompanyRequest: { id: number };

function deptId(company: typeof company1, name: string) {
  const dept = company.departments.find((d) => d.name === name);
  if (!dept) throw new Error(`No department named ${name}`);
  return dept.id;
}

function makeEmployee(companyId: number, email: string) {
  return testDb.user.create({
    data: {
      companyId,
      firstName: "Test",
      lastName: "Employee",
      email,
      role: "EMPLOYEE",
      status: "ACTIVE",
    },
  });
}

function makeRequest(company: typeof company1) {
  return testDb.otRequest.create({
    data: {
      companyId: company.id,
      departmentId: deptId(company, "IT"),
      createdById: company.users[0].id,
      startsAt: new Date("2027-01-15T14:00:00Z"),
      hours: 4,
      personnelNeeded: 2,
      description: "Rush order",
    },
  });
}

beforeEach(async () => {
  company1 = await createCompanyWithAdmin(testDb, companyInput1);
  company2 = await createCompanyWithAdmin(testDb, companyInput2);
  ana = await makeEmployee(company1.id, "ana@acme.com");
  ben = await makeEmployee(company1.id, "ben@acme.com");
  cara = await makeEmployee(company2.id, "cara@jjcorp.org");
  dee = await testDb.user.create({
    data: {
      companyId: company1.id,
      firstName: "Dee",
      lastName: "Admin",
      email: "dee@acme.com",
      role: "ADMIN",
      status: "ACTIVE",
    },
  });
  request1 = await makeRequest(company1);
  request2 = await makeRequest(company1);
  otherCompanyRequest = await makeRequest(company2);
});

// Every test starts from this and changes one field.
function validSelection() {
  return {
    companyId: company1.id,
    requestId: request1.id,
    userId: ana.id,
    selectedById: dee.id,
    hoursGranted: 4,
  };
}

describe("OtSelection", () => {
  test("creates a valid selection", async () => {
    const selection = await testDb.otSelection.create({
      data: validSelection(),
    });

    const stored = await testDb.otSelection.findUnique({
      where: { id: selection.id },
    });
    expect(stored).toMatchObject(validSelection());
    expect(stored?.createdAt).toBeInstanceOf(Date);
    expect(stored?.updatedAt).toBeInstanceOf(Date);
  });

  test("selecting the same person for the same request twice is refused", async () => {
    await testDb.otSelection.create({ data: validSelection() });

    await expect(
      testDb.otSelection.create({
        data: { ...validSelection(), hoursGranted: 2 },
      }),
    ).rejects.toThrow("Unique constraint");

    // Still the first selection, and only one row.
    const rows = await testDb.otSelection.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0].hoursGranted).toBe(4);
  });

  test("two people can be on the same crew", async () => {
    await testDb.otSelection.create({ data: validSelection() });
    await testDb.otSelection.create({
      data: { ...validSelection(), userId: ben.id },
    });

    expect(
      await testDb.otSelection.count({ where: { requestId: request1.id } }),
    ).toBe(2);
  });

  test("one person can be on two crews", async () => {
    await testDb.otSelection.create({ data: validSelection() });
    await testDb.otSelection.create({
      data: { ...validSelection(), requestId: request2.id },
    });

    expect(await testDb.otSelection.count({ where: { userId: ana.id } })).toBe(
      2,
    );
  });

  test("a request from another company is refused", async () => {
    await expect(
      testDb.otSelection.create({
        data: { ...validSelection(), requestId: otherCompanyRequest.id },
      }),
    ).rejects.toThrow("Foreign key constraint");

    expect(await testDb.otSelection.count()).toBe(0);
  });

  test("a selected person from another company is refused", async () => {
    await expect(
      testDb.otSelection.create({
        data: { ...validSelection(), userId: cara.id },
      }),
    ).rejects.toThrow("Foreign key constraint");

    expect(await testDb.otSelection.count()).toBe(0);
  });

  test("a selector from another company is refused", async () => {
    await expect(
      testDb.otSelection.create({
        data: { ...validSelection(), selectedById: company2.users[0].id },
      }),
    ).rejects.toThrow("Foreign key constraint");

    expect(await testDb.otSelection.count()).toBe(0);
  });

  test("deleting a company deletes its selections and leaves the other company's", async () => {
    await testDb.otSelection.create({ data: validSelection() });
    await testDb.otSelection.create({
      data: {
        companyId: company2.id,
        requestId: otherCompanyRequest.id,
        userId: cara.id,
        selectedById: company2.users[0].id,
        hoursGranted: 4,
      },
    });

    await testDb.company.delete({ where: { id: company1.id } });

    const left = await testDb.otSelection.findMany();
    expect(left).toHaveLength(1);
    expect(left[0].companyId).toBe(company2.id);
  });

  test("deleting a request that has a crew is refused", async () => {
    await testDb.otSelection.create({ data: validSelection() });

    await expect(
      testDb.otRequest.delete({ where: { id: request1.id } }),
    ).rejects.toThrow("Foreign key constraint");

    expect(await testDb.otSelection.count()).toBe(1);
    expect(
      await testDb.otRequest.findUnique({ where: { id: request1.id } }),
    ).not.toBeNull();
  });

  test("deleting a selected person is refused", async () => {
    await testDb.otSelection.create({ data: validSelection() });

    await expect(testDb.user.delete({ where: { id: ana.id } })).rejects.toThrow(
      "Foreign key constraint",
    );

    expect(await testDb.otSelection.count()).toBe(1);
    expect(
      await testDb.user.findUnique({ where: { id: ana.id } }),
    ).not.toBeNull();
  });

  test("deleting the person who selected is refused", async () => {
    await testDb.otSelection.create({ data: validSelection() });

    await expect(testDb.user.delete({ where: { id: dee.id } })).rejects.toThrow(
      "Foreign key constraint",
    );

    expect(await testDb.otSelection.count()).toBe(1);
  });

  test("removing someone from the crew deletes only their row", async () => {
    await testDb.otSelection.create({ data: validSelection() });
    await testDb.otSelection.create({
      data: { ...validSelection(), userId: ben.id },
    });

    await testDb.otSelection.delete({
      where: { requestId_userId: { requestId: request1.id, userId: ana.id } },
    });

    const left = await testDb.otSelection.findMany();
    expect(left).toHaveLength(1);
    expect(left[0].userId).toBe(ben.id);
  });
});
