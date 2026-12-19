import { afterAll, beforeEach, describe, test, expect } from "vitest";
import { resetDb, testDb } from "./helpers/db";
import {
  createCompanyWithAdmin,
  type CreateCompanyWithAdminInput,
} from "../src/lib/company";
import { createInvite } from "../src/lib/invite";
import { createOtRequest } from "../src/lib/ot-request";
import { answerOtRequest } from "../src/lib/ot-response";
import { listVolunteers } from "../src/lib/list-volunteers";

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

// The request starts at 14:00 UTC; "now" is four hours before it.
const startsAt = new Date("2027-01-15T14:00:00Z");
const now = new Date("2027-01-15T10:00:00Z");

let company1: Awaited<ReturnType<typeof createCompanyWithAdmin>>;
let company2: Awaited<ReturnType<typeof createCompanyWithAdmin>>;
let ana: { id: number }; // company 1, IT, last name "Adams"
let ben: { id: number }; // company 1, IT, "Aaron Baker": first name sorts before Ana, last name after Adams
let cara: { id: number }; // company 2, IT
let itRequest: { id: number }; // company 1, IT
let otherCompanyRequest: { id: number }; // company 2, IT

function deptId(company: typeof company1, name: string) {
  const dept = company.departments.find((d) => d.name === name);
  if (!dept) throw new Error(`No department named ${name}`);
  return dept.id;
}

async function makeEmployee(
  company: typeof company1,
  email: string,
  firstName: string,
  lastName: string,
) {
  const result = await createInvite(testDb, company.id, {
    firstName,
    lastName,
    email,
    role: "EMPLOYEE",
    departmentIds: [deptId(company, "IT")],
  });
  if (result.kind !== "invited") throw new Error("Test setup failed");
  // createInvite makes an INVITED row. listVolunteers allows only ACTIVE
  // people, so activate them as if they had accepted the invite.
  return testDb.user.update({
    where: { id: result.user.id },
    data: { status: "ACTIVE" },
  });
}

async function makeRequest(company: typeof company1) {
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
    },
  );
  if (result.kind !== "created") throw new Error("Test setup failed");
  return result.request;
}

async function answer(
  company: typeof company1,
  user: { id: number },
  request: { id: number },
  value: "AVAILABLE" | "DECLINE",
) {
  const result = await answerOtRequest(
    testDb,
    company.id,
    user.id,
    request.id,
    value,
    now,
  );
  if (result.kind !== "saved") throw new Error("Test setup failed");
}

beforeEach(async () => {
  company1 = await createCompanyWithAdmin(testDb, companyInput1);
  company2 = await createCompanyWithAdmin(testDb, companyInput2);
  ana = await makeEmployee(company1, "ana@acme.com", "Ana", "Adams");
  ben = await makeEmployee(company1, "ben@acme.com", "Aaron", "Baker");
  cara = await makeEmployee(company2, "cara@jjcorp.org", "Cara", "Cole");
  itRequest = await makeRequest(company1);
  otherCompanyRequest = await makeRequest(company2);
});

// Every test starts from this valid call and changes one thing.
function listAs(overrides: { companyId?: number; requestId?: number }) {
  return listVolunteers(
    testDb,
    overrides.companyId ?? company1.id,
    overrides.requestId ?? itRequest.id,
  );
}

describe("listVolunteers", () => {
  test("lists a person who answered Available", async () => {
    await answer(company1, ana, itRequest, "AVAILABLE");

    const result = await listAs({});

    expect(result).toHaveLength(1);
    expect(result[0].user).toEqual({
      id: ana.id,
      firstName: "Ana",
      lastName: "Adams",
    });
  });

  test("hides a person who declined", async () => {
    await answer(company1, ana, itRequest, "AVAILABLE");
    await answer(company1, ben, itRequest, "DECLINE");

    const result = await listAs({});

    expect(result.map((v) => v.user.id)).toEqual([ana.id]);
  });

  test("hides a person who has not answered", async () => {
    await answer(company1, ana, itRequest, "AVAILABLE");

    const result = await listAs({});

    expect(result.map((v) => v.user.id)).not.toContain(ben.id);
  });

  test("hides a person who changed from Available to Decline", async () => {
    await answer(company1, ana, itRequest, "AVAILABLE");
    await answer(company1, ana, itRequest, "DECLINE");

    expect(await listAs({})).toEqual([]);
  });

  test("hides a removed person who answered Available", async () => {
    await answer(company1, ana, itRequest, "AVAILABLE");
    await answer(company1, ben, itRequest, "AVAILABLE");
    await testDb.user.update({
      where: { id: ana.id },
      data: { status: "REMOVED" },
    });

    const result = await listAs({});

    expect(result.map((v) => v.user.id)).toEqual([ben.id]);
  });

  test("does not list volunteers from another request", async () => {
    const secondRequest = await makeRequest(company1);
    await answer(company1, ana, secondRequest, "AVAILABLE");

    expect(await listAs({})).toEqual([]);
    expect(await listAs({ requestId: secondRequest.id })).toHaveLength(1);
  });

  test("another company's request returns an empty list", async () => {
    await answer(company2, cara, otherCompanyRequest, "AVAILABLE");

    // Company 1's id with company 2's request id.
    expect(await listAs({ requestId: otherCompanyRequest.id })).toEqual([]);
    // Company 2's id with company 1's request id.
    await answer(company1, ana, itRequest, "AVAILABLE");
    expect(await listAs({ companyId: company2.id })).toEqual([]);
  });

  test("each company sees its own volunteers", async () => {
    await answer(company1, ana, itRequest, "AVAILABLE");
    await answer(company2, cara, otherCompanyRequest, "AVAILABLE");

    const mine = await listAs({});
    const theirs = await listAs({
      companyId: company2.id,
      requestId: otherCompanyRequest.id,
    });

    expect(mine.map((v) => v.user.id)).toEqual([ana.id]);
    expect(theirs.map((v) => v.user.id)).toEqual([cara.id]);
  });

  test("a request id that does not exist returns an empty list", async () => {
    expect(await listAs({ requestId: 999999 })).toEqual([]);
  });

  test("returns only the expected fields", async () => {
    await answer(company1, ana, itRequest, "AVAILABLE");

    const result = await listAs({});

    expect(Object.keys(result[0]).sort()).toEqual(["updatedAt", "user"]);
    expect(Object.keys(result[0].user).sort()).toEqual([
      "firstName",
      "id",
      "lastName",
    ]);
    expect(result[0].updatedAt).toBeInstanceOf(Date);
  });

  test("orders by last name", async () => {
    // Answered in the reverse of alphabetical order on purpose.
    await answer(company1, ben, itRequest, "AVAILABLE");
    await answer(company1, ana, itRequest, "AVAILABLE");

    const result = await listAs({});

    expect(result.map((v) => v.user.lastName)).toEqual(["Adams", "Baker"]);
  });

  test("people with the same last name are ordered by first name", async () => {
    // Created and answered with "Zoe" first, so insertion order is wrong.
    const zoe = await makeEmployee(company1, "zoe@acme.com", "Zoe", "Adams");
    await answer(company1, zoe, itRequest, "AVAILABLE");
    await answer(company1, ana, itRequest, "AVAILABLE");

    const result = await listAs({});

    expect(result.map((v) => v.user.firstName)).toEqual(["Ana", "Zoe"]);
  });
});
