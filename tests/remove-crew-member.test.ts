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
import { removeCrewMember } from "../src/lib/remove-crew-member";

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

// "now" is four hours before the start.
const startsAt = new Date("2027-01-15T14:00:00Z");
const now = new Date("2027-01-15T10:00:00Z");

let company1: Awaited<ReturnType<typeof createCompanyWithAdmin>>;
let company2: Awaited<ReturnType<typeof createCompanyWithAdmin>>;
let ana: { id: number }; // company 1, on both of company 1's crews
let ben: { id: number }; // company 1, on itRequest's crew
let eve: { id: number }; // company 1, Available on itRequest, not selected
let cara: { id: number }; // company 2, on company 2's crew
let itRequest: { id: number }; // company 1
let secondItRequest: { id: number }; // company 1
let otherCompanyRequest: { id: number }; // company 2

function deptId(company: typeof company1, name: string) {
  const dept = company.departments.find((d) => d.name === name);
  if (!dept) throw new Error(`No department named ${name}`);
  return dept.id;
}

async function makeEmployee(company: typeof company1, email: string) {
  const result = await createInvite(testDb, company.id, {
    firstName: "Test",
    lastName: "Employee",
    email,
    role: "EMPLOYEE",
    departmentIds: [deptId(company, "IT")],
  });
  if (result.kind !== "invited") throw new Error("Test setup failed");
  return result.user;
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

async function volunteer(
  company: typeof company1,
  userId: number,
  requestId: number,
) {
  const result = await answerOtRequest(
    testDb,
    company.id,
    userId,
    requestId,
    "AVAILABLE",
    now,
  );
  if (result.kind !== "saved") throw new Error("Test setup failed");
}

async function volunteerAndSelect(
  company: typeof company1,
  userId: number,
  requestId: number,
) {
  await volunteer(company, userId, requestId);
  const result = await crewSelection(
    testDb,
    company.id,
    company.users[0].id,
    requestId,
    userId,
    4,
    now,
  );
  if (result.kind !== "saved") throw new Error("Test setup failed");
}

function allSelections() {
  return testDb.otSelection.findMany({ orderBy: { id: "asc" } });
}

let before: Awaited<ReturnType<typeof allSelections>>;

beforeEach(async () => {
  company1 = await createCompanyWithAdmin(testDb, companyInput1);
  company2 = await createCompanyWithAdmin(testDb, companyInput2);
  ana = await makeEmployee(company1, "ana@acme.com");
  ben = await makeEmployee(company1, "ben@acme.com");
  eve = await makeEmployee(company1, "eve@acme.com");
  cara = await makeEmployee(company2, "cara@jjcorp.org");
  itRequest = await makeRequest(company1);
  secondItRequest = await makeRequest(company1);
  otherCompanyRequest = await makeRequest(company2);

  await volunteerAndSelect(company1, ana.id, itRequest.id);
  await volunteerAndSelect(company1, ben.id, itRequest.id);
  await volunteerAndSelect(company1, ana.id, secondItRequest.id);
  await volunteerAndSelect(company2, cara.id, otherCompanyRequest.id);
  await volunteer(company1, eve.id, itRequest.id);

  before = await allSelections();
});

// The valid case: company 1 removes Ana from itRequest. Each test changes one
// field.
function remove(
  changes: Partial<{
    companyId: number;
    requestId: number;
    userId: number;
    now: Date;
  }> = {},
) {
  const input = {
    companyId: company1.id,
    requestId: itRequest.id,
    userId: ana.id,
    now,
    ...changes,
  };
  return removeCrewMember(
    testDb,
    input.companyId,
    input.requestId,
    input.userId,
    input.now,
  );
}

// Every refusal must leave every crew exactly as it was, not only return the
// right kind: a check that ran after the delete would return the right kind too.
async function expectNothingRemoved() {
  expect(await allSelections()).toEqual(before);
}

describe("removeCrewMember", () => {
  describe("a valid removal", () => {
    test("removes only that person from only that request", async () => {
      const result = await remove();

      expect(result).toEqual({ kind: "removed" });
      // Ben stays on this crew, Ana stays on her other crew, and company 2's
      // crew is untouched.
      expect(await allSelections()).toEqual(
        before.filter(
          (s) => !(s.userId === ana.id && s.requestId === itRequest.id),
        ),
      );
      expect(await testDb.otSelection.count()).toBe(3);
    });

    test("leaves everyone's answers as they were", async () => {
      const answers = () =>
        testDb.otResponse.findMany({ orderBy: { id: "asc" } });
      const answersBefore = await answers();

      await remove();

      expect(await answers()).toEqual(answersBefore);
    });

    test("a removed person can be selected again", async () => {
      await remove();

      const result = await crewSelection(
        testDb,
        company1.id,
        company1.users[0].id,
        itRequest.id,
        ana.id,
        2,
        now,
      );

      expect(result.kind).toBe("saved");
    });
  });

  describe("not on the crew", () => {
    test("a volunteer who was never selected is not-selected", async () => {
      const result = await remove({ userId: eve.id });

      expect(result).toEqual({ kind: "not-selected" });
      await expectNothingRemoved();
    });

    test("removing the same person twice returns not-selected the second time", async () => {
      await remove();
      const afterFirst = await allSelections();

      const result = await remove();

      expect(result).toEqual({ kind: "not-selected" });
      expect(await allSelections()).toEqual(afterFirst);
    });

    test("a person on another company's crew is not-selected here", async () => {
      const result = await remove({ userId: cara.id });

      expect(result).toEqual({ kind: "not-selected" });
      await expectNothingRemoved();
    });
  });

  describe("request not found", () => {
    test("company 2 cannot remove someone from company 1's crew", async () => {
      const result = await remove({ companyId: company2.id });

      expect(result).toEqual({ kind: "not-found" });
      await expectNothingRemoved();
    });

    test("company 1 cannot remove someone from company 2's crew", async () => {
      const result = await remove({
        requestId: otherCompanyRequest.id,
        userId: cara.id,
      });

      expect(result).toEqual({ kind: "not-found" });
      await expectNothingRemoved();
    });

    test("a missing request id is not found", async () => {
      const result = await remove({ requestId: 999999 });

      expect(result).toEqual({ kind: "not-found" });
      await expectNothingRemoved();
    });

    test("a request in a soft-deleted department is not found", async () => {
      await testDb.department.update({
        where: { id: deptId(company1, "IT") },
        data: { deletedAt: new Date() },
      });

      const result = await remove();

      expect(result).toEqual({ kind: "not-found" });
      await expectNothingRemoved();
    });
  });

  describe("closed requests", () => {
    test("a request closed by an admin is closed", async () => {
      // closedAt is set directly: nothing writes it before Step 5.
      await testDb.otRequest.update({
        where: { id: itRequest.id },
        data: { closedAt: new Date("2027-01-15T09:00:00Z") },
      });

      const result = await remove();

      expect(result).toEqual({ kind: "closed" });
      await expectNothingRemoved();
    });

    test("a request that has started is closed", async () => {
      const result = await remove({
        now: new Date(startsAt.getTime() + 60_000),
      });

      expect(result).toEqual({ kind: "closed" });
      await expectNothingRemoved();
    });

    test("a request at exactly its start time is closed", async () => {
      const result = await remove({ now: startsAt });

      expect(result).toEqual({ kind: "closed" });
      await expectNothingRemoved();
    });

    test("one millisecond before the start, removal still works", async () => {
      const result = await remove({ now: new Date(startsAt.getTime() - 1) });

      expect(result).toEqual({ kind: "removed" });
      expect(await testDb.otSelection.count()).toBe(3);
    });
  });
});
