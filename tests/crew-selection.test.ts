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

// The request starts at 14:00 UTC and lasts 4 hours; "now" is four hours
// before the start.
const startsAt = new Date("2027-01-15T14:00:00Z");
const now = new Date("2027-01-15T10:00:00Z");
const requestHours = 4;

let company1: Awaited<ReturnType<typeof createCompanyWithAdmin>>;
let company2: Awaited<ReturnType<typeof createCompanyWithAdmin>>;
let admin1: { id: number }; // company 1's admin, the one selecting
let admin2: { id: number }; // company 2's admin
let ana: { id: number }; // company 1, in IT, answers Available
let dan: { id: number }; // company 1, in IT, answers Decline
let eve: { id: number }; // company 1, in IT, never answers
let cara: { id: number }; // company 2, in IT, answers Available
let itRequest: { id: number }; // company 1, IT
let secondItRequest: { id: number }; // company 1, IT, a different request
let otherCompanyRequest: { id: number }; // company 2, IT

function deptId(company: typeof company1, name: string) {
  const dept = company.departments.find((d) => d.name === name);
  if (!dept) throw new Error(`No department named ${name}`);
  return dept.id;
}

async function makeEmployee(
  company: typeof company1,
  email: string,
  departmentName: string,
) {
  const result = await createInvite(testDb, company.id, {
    firstName: "Test",
    lastName: "Employee",
    email,
    role: "EMPLOYEE",
    departmentIds: [deptId(company, departmentName)],
  });
  if (result.kind !== "invited") throw new Error("Test setup failed");
  return result.user;
}

async function makeRequest(company: typeof company1, departmentName: string) {
  const result = await createOtRequest(
    testDb,
    company.id,
    company.users[0].id,
    {
      departmentId: deptId(company, departmentName),
      startsAt,
      hours: requestHours,
      personnelNeeded: 2,
      description: "Rush order",
    },
  );
  if (result.kind !== "created") throw new Error("Test setup failed");
  return result.request;
}

async function answer(
  company: typeof company1,
  userId: number,
  requestId: number,
  value: "AVAILABLE" | "DECLINE",
) {
  const result = await answerOtRequest(
    testDb,
    company.id,
    userId,
    requestId,
    value,
    now,
  );
  if (result.kind !== "saved") throw new Error("Test setup failed");
}

beforeEach(async () => {
  company1 = await createCompanyWithAdmin(testDb, companyInput1);
  company2 = await createCompanyWithAdmin(testDb, companyInput2);
  admin1 = company1.users[0];
  admin2 = company2.users[0];
  ana = await makeEmployee(company1, "ana@acme.com", "IT");
  dan = await makeEmployee(company1, "dan@acme.com", "IT");
  eve = await makeEmployee(company1, "eve@acme.com", "IT");
  cara = await makeEmployee(company2, "cara@jjcorp.org", "IT");
  itRequest = await makeRequest(company1, "IT");
  secondItRequest = await makeRequest(company1, "IT");
  otherCompanyRequest = await makeRequest(company2, "IT");

  await answer(company1, ana.id, itRequest.id, "AVAILABLE");
  await answer(company1, dan.id, itRequest.id, "DECLINE");
  await answer(company2, cara.id, otherCompanyRequest.id, "AVAILABLE");
});

// Every test starts from this valid call (admin 1 picks Ana on the IT request
// for the full 4 hours) and changes one thing.
function selectAs(overrides: {
  companyId?: number;
  selectedById?: number;
  requestId?: number;
  userId?: number;
  hoursGranted?: number;
  now?: Date;
}) {
  return crewSelection(
    testDb,
    overrides.companyId ?? company1.id,
    overrides.selectedById ?? admin1.id,
    overrides.requestId ?? itRequest.id,
    overrides.userId ?? ana.id,
    overrides.hoursGranted ?? requestHours,
    overrides.now ?? now,
  );
}

async function expectNoSelections() {
  expect(await testDb.otSelection.count()).toBe(0);
}

describe("crewSelection", () => {
  test("saves a valid selection", async () => {
    const result = await selectAs({});

    expect(result.kind).toBe("saved");
    const rows = await testDb.otSelection.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      companyId: company1.id,
      requestId: itRequest.id,
      userId: ana.id,
      selectedById: admin1.id,
      hoursGranted: requestHours,
    });
  });

  test("hours below the request's hours are saved", async () => {
    const result = await selectAs({ hoursGranted: 1 });

    expect(result.kind).toBe("saved");
    const row = await testDb.otSelection.findFirstOrThrow();
    expect(row.hoursGranted).toBe(1);
  });

  describe("hours", () => {
    test("one hour more than the request's hours is refused", async () => {
      const result = await selectAs({ hoursGranted: requestHours + 1 });

      expect(result.kind).toBe("hours-too-high");
      await expectNoSelections();
    });
  });

  describe("who can be selected (rule 20)", () => {
    test("a person who answered Decline is refused, even though a colleague answered Available", async () => {
      const result = await selectAs({ userId: dan.id });

      expect(result.kind).toBe("not-available");
      await expectNoSelections();
    });

    test("a person who never answered is refused", async () => {
      const result = await selectAs({ userId: eve.id });

      expect(result.kind).toBe("not-available");
      await expectNoSelections();
    });

    test("an Available answer to a different request does not count", async () => {
      // Ana is Available on itRequest only; she has no answer on this one.
      const result = await selectAs({ requestId: secondItRequest.id });

      expect(result.kind).toBe("not-available");
      await expectNoSelections();
    });

    test("a person who changed from Available to Decline is refused", async () => {
      await answer(company1, ana.id, itRequest.id, "DECLINE");

      const result = await selectAs({});

      expect(result.kind).toBe("not-available");
      await expectNoSelections();
    });

    test("a person who declined after being selected must be selected again", async () => {
      await selectAs({});
      await answer(company1, ana.id, itRequest.id, "DECLINE");
      // answerOtRequest deleted the selection.
      await expectNoSelections();

      // Answering Available again does not put her back on the crew.
      await answer(company1, ana.id, itRequest.id, "AVAILABLE");
      await expectNoSelections();

      const result = await selectAs({});
      expect(result.kind).toBe("saved");
      expect(await testDb.otSelection.count()).toBe(1);
    });
  });

  describe("company scoping", () => {
    test("another company's request is not found", async () => {
      // Admin 1 asks for company 2's request, picking company 2's Available
      // person. Only the company filter on the request stops it.
      const result = await selectAs({
        requestId: otherCompanyRequest.id,
        userId: cara.id,
      });

      expect(result.kind).toBe("not-found");
      await expectNoSelections();
    });

    test("another company's id cannot reach this company's request", async () => {
      // Company 2's admin with company 2's id, asking for company 1's request.
      const result = await selectAs({
        companyId: company2.id,
        selectedById: admin2.id,
      });

      expect(result.kind).toBe("not-found");
      await expectNoSelections();
    });

    test("a person from another company is refused on this company's request", async () => {
      // Cara is Available, but on company 2's request. Company 1's request has
      // no answer from her, and the lookup is filtered by company.
      const result = await selectAs({ userId: cara.id });

      expect(result.kind).toBe("not-available");
      await expectNoSelections();
    });

    test("a selector from another company is refused by the database and the error is rethrown", async () => {
      await expect(selectAs({ selectedById: admin2.id })).rejects.toThrow(
        /Foreign key constraint/,
      );
      await expectNoSelections();
    });

    test("a missing request id is not found", async () => {
      const result = await selectAs({ requestId: 999999 });

      expect(result.kind).toBe("not-found");
      await expectNoSelections();
    });

    test("a request in a soft-deleted department is not found", async () => {
      await testDb.department.update({
        where: { id: deptId(company1, "IT") },
        data: { deletedAt: new Date() },
      });

      const result = await selectAs({});

      expect(result.kind).toBe("not-found");
      await expectNoSelections();
    });
  });

  describe("closed requests", () => {
    test("a request closed by an admin is closed", async () => {
      // closedAt is set directly: nothing writes it before Step 5.
      await testDb.otRequest.update({
        where: { id: itRequest.id },
        data: { closedAt: new Date("2027-01-15T09:00:00Z") },
      });

      const result = await selectAs({});

      expect(result.kind).toBe("closed");
      await expectNoSelections();
    });

    test("a request that has started is closed", async () => {
      const result = await selectAs({
        now: new Date(startsAt.getTime() + 60_000),
      });

      expect(result.kind).toBe("closed");
      await expectNoSelections();
    });

    test("a request at exactly its start time is closed", async () => {
      const result = await selectAs({ now: startsAt });

      expect(result.kind).toBe("closed");
      await expectNoSelections();
    });

    test("a request one millisecond before its start is still open", async () => {
      const result = await selectAs({
        now: new Date(startsAt.getTime() - 1),
      });

      expect(result.kind).toBe("saved");
      expect(await testDb.otSelection.count()).toBe(1);
    });
  });

  describe("selecting the same person twice", () => {
    test("a second selection returns already-selected and keeps the first row", async () => {
      await selectAs({ hoursGranted: 3 });
      const first = await testDb.otSelection.findFirstOrThrow();

      const result = await selectAs({ hoursGranted: 2 });

      expect(result.kind).toBe("already-selected");
      const rows = await testDb.otSelection.findMany();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toEqual(first);
    });

    test("the same person can be on two different crews", async () => {
      await answer(company1, ana.id, secondItRequest.id, "AVAILABLE");

      const first = await selectAs({});
      const second = await selectAs({ requestId: secondItRequest.id });

      expect(first.kind).toBe("saved");
      expect(second.kind).toBe("saved");
      expect(await testDb.otSelection.count()).toBe(2);
    });
  });
});
