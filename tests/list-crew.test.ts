import { afterAll, beforeEach, describe, test, expect } from "vitest";
import { resetDb, testDb } from "./helpers/db";
import {
  createCompanyWithAdmin,
  type CreateCompanyWithAdminInput,
} from "../src/lib/company";
import { createInvite } from "../src/lib/invite";
import { createOtRequest } from "../src/lib/ot-request";
import { answerOtRequest } from "../src/lib/ot-response";
import { crewSelection } from "../src/lib/crew-selection";
import { listCrew } from "../src/lib/list-crew";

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

type Company = Awaited<ReturnType<typeof createCompanyWithAdmin>>;

let company1: Company;
let company2: Company;
// "Ana Adams" and "Aaron Baker" sort one way by last name and the other way by
// first name, so removing either sort changes the order.
let ana: { id: number }; // company 1, IT
let aaron: { id: number }; // company 1, IT
let cara: { id: number }; // company 2, IT
let itRequest: { id: number }; // company 1, IT, 4 hours
let otherCompanyRequest: { id: number }; // company 2, IT

function deptId(company: Company, name: string) {
  const dept = company.departments.find((d) => d.name === name);
  if (!dept) throw new Error(`No department named ${name}`);
  return dept.id;
}

async function makeEmployee(
  company: Company,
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
  // createInvite makes an INVITED row. listCrew allows only ACTIVE people, so
  // activate them as if they had accepted the invite.
  return testDb.user.update({
    where: { id: result.user.id },
    data: { status: "ACTIVE" },
  });
}

async function makeRequest(company: Company) {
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

// Answers Available, then puts the person on the crew. The admin is the
// company's first user.
async function selectPerson(
  company: Company,
  request: { id: number },
  person: { id: number },
  hoursGranted = 4,
) {
  const answered = await answerOtRequest(
    testDb,
    company.id,
    person.id,
    request.id,
    "AVAILABLE",
    now,
  );
  if (answered.kind !== "saved") throw new Error("Test setup failed");
  const selected = await crewSelection(
    testDb,
    company.id,
    company.users[0].id,
    request.id,
    person.id,
    hoursGranted,
    now,
  );
  if (selected.kind !== "saved") throw new Error("Test setup failed");
}

beforeEach(async () => {
  company1 = await createCompanyWithAdmin(testDb, companyInput1);
  company2 = await createCompanyWithAdmin(testDb, companyInput2);
  ana = await makeEmployee(company1, "ana@acme.com", "Ana", "Adams");
  aaron = await makeEmployee(company1, "aaron@acme.com", "Aaron", "Baker");
  cara = await makeEmployee(company2, "cara@jjcorp.org", "Cara", "Cole");
  itRequest = await makeRequest(company1);
  otherCompanyRequest = await makeRequest(company2);
});

// Every test starts from this valid call and changes one thing.
function listAs(overrides: { companyId?: number; requestId?: number }) {
  return listCrew(
    testDb,
    overrides.companyId ?? company1.id,
    overrides.requestId ?? itRequest.id,
  );
}

describe("listCrew", () => {
  test("lists a selected person with their name and hours granted", async () => {
    await selectPerson(company1, itRequest, ana, 3);

    const result = await listAs({});

    expect(result).toHaveLength(1);
    expect(result[0].user).toEqual({
      id: ana.id,
      firstName: "Ana",
      lastName: "Adams",
    });
    expect(result[0].hoursGranted).toBe(3);
  });

  test("each person keeps their own hours", async () => {
    await selectPerson(company1, itRequest, ana, 2);
    await selectPerson(company1, itRequest, aaron, 4);

    const result = await listAs({});

    expect(result.map((c) => [c.user.id, c.hoursGranted])).toEqual([
      [ana.id, 2],
      [aaron.id, 4],
    ]);
  });

  test("hides a volunteer who was not selected", async () => {
    await selectPerson(company1, itRequest, ana);
    // Aaron answered Available but nobody picked him.
    await answerOtRequest(
      testDb,
      company1.id,
      aaron.id,
      itRequest.id,
      "AVAILABLE",
      now,
    );

    const result = await listAs({});

    expect(result.map((c) => c.user.id)).toEqual([ana.id]);
  });

  test("hides a person who declined after being selected", async () => {
    await selectPerson(company1, itRequest, ana);
    await selectPerson(company1, itRequest, aaron);
    await answerOtRequest(
      testDb,
      company1.id,
      ana.id,
      itRequest.id,
      "DECLINE",
      now,
    );

    const result = await listAs({});

    expect(result.map((c) => c.user.id)).toEqual([aaron.id]);
  });

  test("hides a removed person who was selected", async () => {
    await selectPerson(company1, itRequest, ana);
    await selectPerson(company1, itRequest, aaron);
    await testDb.user.update({
      where: { id: ana.id },
      data: { status: "REMOVED" },
    });

    const result = await listAs({});

    expect(result.map((c) => c.user.id)).toEqual([aaron.id]);
  });

  test("does not list the crew of another request", async () => {
    const secondRequest = await makeRequest(company1);
    await selectPerson(company1, secondRequest, ana);

    expect(await listAs({})).toEqual([]);
    expect(await listAs({ requestId: secondRequest.id })).toHaveLength(1);
  });

  test("another company's request returns an empty list", async () => {
    await selectPerson(company2, otherCompanyRequest, cara);
    await selectPerson(company1, itRequest, ana);

    // Company 1's id with company 2's request id.
    expect(await listAs({ requestId: otherCompanyRequest.id })).toEqual([]);
    // Company 2's id with company 1's request id.
    expect(await listAs({ companyId: company2.id })).toEqual([]);
  });

  test("each company sees its own crew", async () => {
    await selectPerson(company1, itRequest, ana);
    await selectPerson(company2, otherCompanyRequest, cara);

    const mine = await listAs({});
    const theirs = await listAs({
      companyId: company2.id,
      requestId: otherCompanyRequest.id,
    });

    expect(mine.map((c) => c.user.id)).toEqual([ana.id]);
    expect(theirs.map((c) => c.user.id)).toEqual([cara.id]);
  });

  test("a request id that does not exist returns an empty list", async () => {
    expect(await listAs({ requestId: 999999 })).toEqual([]);
  });

  test("returns only the expected fields", async () => {
    await selectPerson(company1, itRequest, ana);

    const result = await listAs({});

    expect(Object.keys(result[0]).sort()).toEqual([
      "hoursGranted",
      "updatedAt",
      "user",
    ]);
    expect(Object.keys(result[0].user).sort()).toEqual([
      "firstName",
      "id",
      "lastName",
    ]);
    expect(result[0].updatedAt).toBeInstanceOf(Date);
  });

  test("orders by last name", async () => {
    // Aaron is picked first, so insertion order is the wrong order. By first
    // name Aaron comes first too, so only the last-name sort puts Ana first.
    await selectPerson(company1, itRequest, aaron);
    await selectPerson(company1, itRequest, ana);

    const result = await listAs({});

    expect(result.map((c) => c.user.lastName)).toEqual(["Adams", "Baker"]);
  });

  test("people with the same last name are ordered by first name", async () => {
    // Zoe is picked first, so insertion order is wrong.
    const zoe = await makeEmployee(company1, "zoe@acme.com", "Zoe", "Adams");
    await selectPerson(company1, itRequest, zoe);
    await selectPerson(company1, itRequest, ana);

    const result = await listAs({});

    expect(result.map((c) => c.user.firstName)).toEqual(["Ana", "Zoe"]);
  });
});
