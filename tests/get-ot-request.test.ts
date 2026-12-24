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
import { deleteDepartment } from "../src/lib/department";
import { getOtRequest } from "../src/lib/get-ot-request";

beforeEach(resetDb);
afterAll(() => testDb.$disconnect());

// Both companies have an "IT", so a check on the department name alone would
// not tell them apart.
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

type Company = Awaited<ReturnType<typeof createCompanyWithAdmin>>;

const startsAt = new Date("2027-01-15T14:00:00Z");

let company1: Company;
let company2: Company;
let request1: { id: number }; // company 1, IT
let request2: { id: number }; // company 2, IT

function deptId(company: Company, name: string) {
  const dept = company.departments.find((d) => d.name === name);
  if (!dept) throw new Error(`No department named ${name}`);
  return dept.id;
}

// Makes one request through createOtRequest, as the company's admin.
async function makeRequest(
  company: Company,
  overrides: Partial<OTRequestFormInput> = {},
) {
  const result = await createOtRequest(
    testDb,
    company.id,
    company.users[0].id,
    {
      departmentId: deptId(company, "IT"),
      startsAt,
      hours: 4,
      personnelNeeded: 2,
      description: "Rush order",
      ...overrides,
    },
  );
  if (result.kind !== "created") throw new Error("Test setup failed");
  return result.request;
}

beforeEach(async () => {
  company1 = await createCompanyWithAdmin(testDb, companyInput1);
  company2 = await createCompanyWithAdmin(testDb, companyInput2);
  request1 = await makeRequest(company1, { description: "Acme job" });
  request2 = await makeRequest(company2, { description: "JJ job" });
});

// Every test starts from this valid call and changes one thing.
function getAs(overrides: { companyId?: number; requestId?: number }) {
  return getOtRequest(
    testDb,
    overrides.companyId ?? company1.id,
    overrides.requestId ?? request1.id,
  );
}

describe("getOtRequest", () => {
  test("returns the company's own request", async () => {
    const result = await getAs({});

    expect(result).toEqual({
      id: request1.id,
      startsAt,
      hours: 4,
      personnelNeeded: 2,
      description: "Acme job",
      closedAt: null,
      department: { name: "IT", deletedAt: null },
    });
  });

  test("another company's request returns null", async () => {
    // Company 1's id with company 2's request id.
    expect(await getAs({ requestId: request2.id })).toBeNull();
  });

  test("another company's id with this request returns null", async () => {
    expect(await getAs({ companyId: company2.id })).toBeNull();
  });

  test("each company gets its own request", async () => {
    const mine = await getAs({});
    const theirs = await getAs({
      companyId: company2.id,
      requestId: request2.id,
    });

    expect(mine?.description).toBe("Acme job");
    expect(theirs?.description).toBe("JJ job");
  });

  test("a request id that does not exist returns null", async () => {
    expect(await getAs({ requestId: 999999 })).toBeNull();
  });

  test("a request in a soft-deleted department is still returned, marked deleted", async () => {
    await deleteDepartment(
      testDb,
      company1.id,
      deptId(company1, "IT"),
      new Date("2027-01-10T09:00:00Z"),
    );

    const result = await getAs({});

    expect(result).not.toBeNull();
    expect(result?.department.name).toBe("IT");
    expect(result?.department.deletedAt).toBeInstanceOf(Date);
  });

  test("a request closed by an admin is still returned", async () => {
    // Nothing writes closedAt before Step 5, so set it directly.
    const closedAt = new Date("2027-01-10T09:00:00Z");
    await testDb.otRequest.update({
      where: { id: request1.id },
      data: { closedAt },
    });

    const result = await getAs({});

    expect(result?.closedAt).toEqual(closedAt);
  });

  test("returns only the expected fields", async () => {
    const result = await getAs({});

    expect(Object.keys(result ?? {}).sort()).toEqual([
      "closedAt",
      "department",
      "description",
      "hours",
      "id",
      "personnelNeeded",
      "startsAt",
    ]);
    expect(Object.keys(result?.department ?? {}).sort()).toEqual([
      "deletedAt",
      "name",
    ]);
  });
});
