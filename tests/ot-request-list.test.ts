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
import { listOtRequests } from "../src/lib/ot-request-list";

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

let company1: Company;
let company2: Company;

beforeEach(async () => {
  company1 = await createCompanyWithAdmin(testDb, companyInput1);
  company2 = await createCompanyWithAdmin(testDb, companyInput2);
});

function deptId(company: Company, name: string) {
  const dept = company.departments.find((d) => d.name === name);
  if (!dept) throw new Error(`No department named ${name}`);
  return dept.id;
}

// Makes one request through createOtRequest, as the company's admin. Each
// test changes only what it needs through overrides.
async function makeRequest(
  company: Company,
  overrides: Partial<OTRequestFormInput> = {},
) {
  const result = await createOtRequest(testDb, company.id, company.users[0].id, {
    departmentId: deptId(company, "IT"),
    startsAt: new Date("2027-01-15T14:00:00Z"),
    hours: 4,
    personnelNeeded: 2,
    description: "Rush order",
    ...overrides,
  });
  if (result.kind !== "created") throw new Error("Test setup failed");
  return result.request;
}

describe("listOtRequests", () => {
  test("each company sees only its own requests", async () => {
    await makeRequest(company1, { description: "Acme job" });
    await makeRequest(company2, { description: "JJ job" });

    const list1 = await listOtRequests(testDb, company1.id);
    const list2 = await listOtRequests(testDb, company2.id);

    expect(list1.map((r) => r.description)).toEqual(["Acme job"]);
    expect(list2.map((r) => r.description)).toEqual(["JJ job"]);
  });

  test("a company with no requests gets an empty list", async () => {
    await makeRequest(company1);

    expect(await listOtRequests(testDb, company2.id)).toEqual([]);
  });

  test("a request in a soft-deleted department is still listed, marked deleted", async () => {
    const departmentId = deptId(company1, "IT");
    await makeRequest(company1, { departmentId });
    await deleteDepartment(
      testDb,
      company1.id,
      departmentId,
      new Date("2027-01-10T12:00:00Z"),
    );

    const list = await listOtRequests(testDb, company1.id);

    expect(list).toHaveLength(1);
    expect(list[0].department.name).toBe("IT");
    expect(list[0].department.deletedAt).toBeInstanceOf(Date);
  });

  test("a closed request is still listed", async () => {
    const request = await makeRequest(company1);
    const closedAt = new Date("2027-01-10T12:00:00Z");
    // Nothing in the app writes closedAt yet, so the test sets it directly.
    await testDb.otRequest.update({
      where: { id: request.id },
      data: { closedAt },
    });

    const list = await listOtRequests(testDb, company1.id);

    expect(list).toHaveLength(1);
    expect(list[0].closedAt).toEqual(closedAt);
  });

  test("orders by start time, latest first", async () => {
    // Created in a scrambled order on purpose: Postgres returns insertion
    // order when nothing sorts the rows.
    await makeRequest(company1, {
      description: "middle",
      startsAt: new Date("2027-01-15T14:00:00Z"),
    });
    await makeRequest(company1, {
      description: "latest",
      startsAt: new Date("2027-01-20T14:00:00Z"),
    });
    await makeRequest(company1, {
      description: "earliest",
      startsAt: new Date("2027-01-10T14:00:00Z"),
    });

    const list = await listOtRequests(testDb, company1.id);

    expect(list.map((r) => r.description)).toEqual([
      "latest",
      "middle",
      "earliest",
    ]);
  });

  test("requests with the same start time come back newest id first", async () => {
    const startsAt = new Date("2027-01-15T14:00:00Z");
    // Insertion order is first, second. A tie-breaker on id descending
    // reverses it, so only the tie-breaker can produce this order.
    await makeRequest(company1, { description: "first", startsAt });
    await makeRequest(company1, { description: "second", startsAt });

    const list = await listOtRequests(testDb, company1.id);

    expect(list.map((r) => r.description)).toEqual(["second", "first"]);
  });

  test("returns only the fields the list screen needs", async () => {
    await makeRequest(company1);

    const [row] = await listOtRequests(testDb, company1.id);

    expect(Object.keys(row).sort()).toEqual([
      "closedAt",
      "department",
      "description",
      "hours",
      "id",
      "personnelNeeded",
      "startsAt",
    ]);
    expect(Object.keys(row.department).sort()).toEqual(["deletedAt", "name"]);
  });
});
