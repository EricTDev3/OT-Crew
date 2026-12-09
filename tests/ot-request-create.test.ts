import { afterAll, beforeEach, describe, test, expect } from "vitest";
import { resetDb, testDb } from "./helpers/db";
import {
  createCompanyWithAdmin,
  type CreateCompanyWithAdminInput,
} from "../src/lib/company";
import {
  createOtRequest,
  type OTRequestFormInput,
} from "../src/lib/ot-request";

beforeEach(resetDb);
afterAll(() => testDb.$disconnect());

// Both companies have an "IT", so a check on the name alone would not help.
const companyInput1: CreateCompanyWithAdminInput = {
  clerkUserId: "user_1",
  email: "JSmith@acme.com",
  firstName: "Jay",
  lastName: "Smith",
  companyName: "Acme Corp",
  timeZone: "America/New_York",
  departmentNames: ["Finishing", "IT"],
};

const companyInput2: CreateCompanyWithAdminInput = {
  clerkUserId: "user_2",
  email: "DDavis@JJcorp.org",
  firstName: "David",
  lastName: "Joan",
  companyName: "JJ Corp",
  timeZone: "America/New_York",
  departmentNames: ["Finishing", "IT"],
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

// A valid input for company 1. Each test changes one thing.
function validInput(): OTRequestFormInput {
  return {
    departmentId: deptId(company1, "IT"),
    startsAt: new Date("2027-01-15T14:00:00Z"),
    hours: 4,
    personnelNeeded: 2,
    description: "Rush order",
  };
}

async function callCreate(input: OTRequestFormInput) {
  return createOtRequest(testDb, company1.id, company1.users[0].id, input);
}

describe("createOtRequest", () => {
  test("creates a request for the caller's company and user", async () => {
    const input = validInput();
    const result = await callCreate(input);

    expect(result.kind).toBe("created");

    // Read the row back instead of trusting the returned value.
    const rows = await testDb.otRequest.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      companyId: company1.id,
      createdById: company1.users[0].id,
      departmentId: input.departmentId,
      startsAt: input.startsAt,
      hours: 4,
      personnelNeeded: 2,
      description: "Rush order",
      version: 1,
      closedAt: null,
    });
  });

  test("refuses another company's department and creates nothing", async () => {
    const result = await callCreate({
      ...validInput(),
      departmentId: deptId(company2, "IT"),
    });

    expect(result).toEqual({ kind: "invalid-department" });
    expect(await testDb.otRequest.count()).toBe(0);
  });

  test("refuses a soft-deleted department and creates nothing", async () => {
    const departmentId = deptId(company1, "IT");
    await testDb.department.update({
      where: { id: departmentId },
      data: { deletedAt: new Date() },
    });

    const result = await callCreate({ ...validInput(), departmentId });

    expect(result).toEqual({ kind: "invalid-department" });
    expect(await testDb.otRequest.count()).toBe(0);
  });

  test("refuses a department id that does not exist and creates nothing", async () => {
    const result = await callCreate({
      ...validInput(),
      departmentId: 999999,
    });

    expect(result).toEqual({ kind: "invalid-department" });
    expect(await testDb.otRequest.count()).toBe(0);
  });
});
