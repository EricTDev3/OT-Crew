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
  request1 = await makeRequest(company1);
  request2 = await makeRequest(company1);
  otherCompanyRequest = await makeRequest(company2);
});

// Every test starts from this and changes one field.
function validResponse() {
  return {
    companyId: company1.id,
    requestId: request1.id,
    userId: ana.id,
    answer: "AVAILABLE" as const,
  };
}

describe("OtResponse", () => {
  test("creates a valid answer", async () => {
    const response = await testDb.otResponse.create({ data: validResponse() });

    const stored = await testDb.otResponse.findUnique({
      where: { id: response.id },
    });
    expect(stored).toMatchObject(validResponse());
    expect(stored?.createdAt).toBeInstanceOf(Date);
    expect(stored?.updatedAt).toBeInstanceOf(Date);
  });

  test("the same person answering the same request twice is refused", async () => {
    await testDb.otResponse.create({ data: validResponse() });

    await expect(
      testDb.otResponse.create({
        data: { ...validResponse(), answer: "DECLINE" },
      }),
    ).rejects.toThrow("Unique constraint");

    // Still the first answer, and only one row.
    const rows = await testDb.otResponse.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0].answer).toBe("AVAILABLE");
  });

  test("two people can answer the same request", async () => {
    await testDb.otResponse.create({ data: validResponse() });
    await testDb.otResponse.create({
      data: { ...validResponse(), userId: ben.id },
    });

    expect(
      await testDb.otResponse.count({ where: { requestId: request1.id } }),
    ).toBe(2);
  });

  test("one person can answer two requests", async () => {
    await testDb.otResponse.create({ data: validResponse() });
    await testDb.otResponse.create({
      data: { ...validResponse(), requestId: request2.id },
    });

    expect(await testDb.otResponse.count({ where: { userId: ana.id } })).toBe(
      2,
    );
  });

  test("changing an answer edits the same row", async () => {
    const first = await testDb.otResponse.create({ data: validResponse() });

    const changed = await testDb.otResponse.update({
      where: { requestId_userId: { requestId: request1.id, userId: ana.id } },
      data: { answer: "DECLINE" },
    });

    expect(changed.id).toBe(first.id);
    expect(changed.answer).toBe("DECLINE");
    expect(changed.createdAt).toEqual(first.createdAt);
    expect(changed.updatedAt.getTime()).toBeGreaterThanOrEqual(
      first.updatedAt.getTime(),
    );
    expect(await testDb.otResponse.count()).toBe(1);
  });

  test("a request from another company is refused", async () => {
    await expect(
      testDb.otResponse.create({
        data: { ...validResponse(), requestId: otherCompanyRequest.id },
      }),
    ).rejects.toThrow("Foreign key constraint");

    expect(await testDb.otResponse.count()).toBe(0);
  });

  test("a user from another company is refused", async () => {
    await expect(
      testDb.otResponse.create({
        data: { ...validResponse(), userId: cara.id },
      }),
    ).rejects.toThrow("Foreign key constraint");

    expect(await testDb.otResponse.count()).toBe(0);
  });

  test("deleting a company deletes its answers and leaves the other company's", async () => {
    await testDb.otResponse.create({ data: validResponse() });
    await testDb.otResponse.create({
      data: {
        companyId: company2.id,
        requestId: otherCompanyRequest.id,
        userId: cara.id,
        answer: "AVAILABLE",
      },
    });

    await testDb.company.delete({ where: { id: company1.id } });

    const left = await testDb.otResponse.findMany();
    expect(left).toHaveLength(1);
    expect(left[0].companyId).toBe(company2.id);
  });

  test("deleting a request that has answers is refused", async () => {
    await testDb.otResponse.create({ data: validResponse() });

    await expect(
      testDb.otRequest.delete({ where: { id: request1.id } }),
    ).rejects.toThrow("Foreign key constraint");

    expect(await testDb.otResponse.count()).toBe(1);
    expect(
      await testDb.otRequest.findUnique({ where: { id: request1.id } }),
    ).not.toBeNull();
  });

  test("deleting a user who has answers is refused", async () => {
    await testDb.otResponse.create({ data: validResponse() });

    await expect(testDb.user.delete({ where: { id: ana.id } })).rejects.toThrow(
      "Foreign key constraint",
    );

    expect(await testDb.otResponse.count()).toBe(1);
    expect(
      await testDb.user.findUnique({ where: { id: ana.id } }),
    ).not.toBeNull();
  });
});
