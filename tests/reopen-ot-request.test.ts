import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { resetDb, testDb } from "./helpers/db";
import type { PrismaClient } from "../src/generated/prisma/client";
import {
  createCompanyWithAdmin,
  type CreateCompanyWithAdminInput,
} from "../src/lib/company";
import { createInvite } from "../src/lib/invite";
import { createOtRequest } from "../src/lib/ot-request";
import { answerOtRequest } from "../src/lib/ot-response";
import { crewSelection } from "../src/lib/crew-selection";
import { closeOtRequest } from "../src/lib/close-ot-request";
import { reopenOtRequest } from "../src/lib/reopen-ot-request";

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

// Requests are closed at closedTime, and "now" is an hour later, three hours
// before the start.
const startsAt = new Date("2027-01-15T14:00:00Z");
const closedTime = new Date("2027-01-15T10:00:00Z");
const now = new Date("2027-01-15T11:00:00Z");

let company1: Awaited<ReturnType<typeof createCompanyWithAdmin>>;
let company2: Awaited<ReturnType<typeof createCompanyWithAdmin>>;
let itRequest: { id: number }; // company 1, closed, the one most tests reopen
let secondItRequest: { id: number }; // company 1, closed, same department
let openRequest: { id: number }; // company 1, never closed
let otherCompanyRequest: { id: number }; // company 2, closed

function deptId(company: typeof company1, name: string) {
  const dept = company.departments.find((d) => d.name === name);
  if (!dept) throw new Error(`No department named ${name}`);
  return dept.id;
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

async function makeClosedRequest(company: typeof company1) {
  const request = await makeRequest(company);
  const result = await closeOtRequest(
    testDb,
    company.id,
    request.id,
    closedTime,
  );
  if (result.kind !== "closed") throw new Error("Test setup failed");
  return request;
}

function allRequests() {
  return testDb.otRequest.findMany({ orderBy: { id: "asc" } });
}

async function closedAtOf(requestId: number) {
  const request = await testDb.otRequest.findUniqueOrThrow({
    where: { id: requestId },
  });
  return request.closedAt;
}

// Every request as it was before the call, so a refusal can prove that
// nothing at all was written.
let before: Awaited<ReturnType<typeof allRequests>>;

beforeEach(async () => {
  company1 = await createCompanyWithAdmin(testDb, companyInput1);
  company2 = await createCompanyWithAdmin(testDb, companyInput2);
  itRequest = await makeClosedRequest(company1);
  secondItRequest = await makeClosedRequest(company1);
  openRequest = await makeRequest(company1);
  otherCompanyRequest = await makeClosedRequest(company2);
  before = await allRequests();
});

describe("reopenOtRequest: reopening", () => {
  test("Reopens a closed request by clearing closedAt", async () => {
    expect(await closedAtOf(itRequest.id)).toEqual(closedTime);

    const result = await reopenOtRequest(
      testDb,
      company1.id,
      itRequest.id,
      now,
    );

    expect(result).toEqual({ kind: "reopened" });
    expect(await closedAtOf(itRequest.id)).toBeNull();
  });

  test("Leaves every other request unchanged", async () => {
    await reopenOtRequest(testDb, company1.id, itRequest.id, now);

    const others = (rows: typeof before) =>
      rows.filter((r) => r.id !== itRequest.id);
    expect(others(before).map((r) => r.id)).toEqual([
      secondItRequest.id,
      openRequest.id,
      otherCompanyRequest.id,
    ]);
    expect(others(await allRequests())).toEqual(others(before));
  });

  test("Keeps the answers and the crew", async () => {
    const invite = await createInvite(testDb, company1.id, {
      firstName: "Ana",
      lastName: "Adams",
      email: "ana@acme.com",
      role: "EMPLOYEE",
      departmentIds: [deptId(company1, "IT")],
    });
    if (invite.kind !== "invited") throw new Error("Test setup failed");
    // Answering and selecting need an open request, so close it afterwards.
    const answer = await answerOtRequest(
      testDb,
      company1.id,
      invite.user.id,
      openRequest.id,
      "AVAILABLE",
      closedTime,
    );
    if (answer.kind !== "saved") throw new Error("Test setup failed");
    const selection = await crewSelection(
      testDb,
      company1.id,
      company1.users[0].id,
      openRequest.id,
      invite.user.id,
      4,
      closedTime,
    );
    if (selection.kind !== "saved") throw new Error("Test setup failed");
    await closeOtRequest(testDb, company1.id, openRequest.id, closedTime);

    const result = await reopenOtRequest(
      testDb,
      company1.id,
      openRequest.id,
      now,
    );

    expect(result).toEqual({ kind: "reopened" });
    expect(await testDb.otResponse.findMany()).toEqual([answer.response]);
    expect(await testDb.otSelection.findMany()).toEqual([selection.selection]);
  });

  test("Reopens one millisecond before the start time", async () => {
    const justBefore = new Date(startsAt.getTime() - 1);

    const result = await reopenOtRequest(
      testDb,
      company1.id,
      itRequest.id,
      justBefore,
    );

    expect(result).toEqual({ kind: "reopened" });
    expect(await closedAtOf(itRequest.id)).toBeNull();
  });
});

describe("reopenOtRequest: started", () => {
  test.each([
    ["exactly at the start time", startsAt],
    ["after the start time", new Date(startsAt.getTime() + 60_000)],
  ])("Refuses a closed request %s", async (_name, moment) => {
    const result = await reopenOtRequest(
      testDb,
      company1.id,
      itRequest.id,
      moment,
    );

    expect(result).toEqual({ kind: "started" });
    expect(await allRequests()).toEqual(before);
  });

  // It closed by itself, so closedAt is null. "already-open" would be wrong:
  // the started check has to run before the closedAt check.
  test("A request that was never closed but has started is started, not already open", async () => {
    const result = await reopenOtRequest(
      testDb,
      company1.id,
      openRequest.id,
      startsAt,
    );

    expect(result).toEqual({ kind: "started" });
    expect(await allRequests()).toEqual(before);
  });
});

describe("reopenOtRequest: already open", () => {
  test("A request that was never closed is already open", async () => {
    const result = await reopenOtRequest(
      testDb,
      company1.id,
      openRequest.id,
      now,
    );

    expect(result).toEqual({ kind: "already-open" });
    expect(await allRequests()).toEqual(before);
  });

  test("A second reopen returns already-open and writes nothing", async () => {
    await reopenOtRequest(testDb, company1.id, itRequest.id, now);
    const afterFirst = await allRequests();

    const result = await reopenOtRequest(
      testDb,
      company1.id,
      itRequest.id,
      now,
    );

    expect(result).toEqual({ kind: "already-open" });
    expect(await allRequests()).toEqual(afterFirst);
  });

  // Two admins click Reopen together. The stand-in client lets admin A finish
  // between admin B's lookup and B's write, so B's lookup saw a closed request
  // and only closedAt: { not: null } in the write tells B it was too late.
  test("When two admins reopen at once, only the first one reopens it", async () => {
    let adminA: Awaited<ReturnType<typeof reopenOtRequest>> | undefined;
    const adminBDb = testDb.$extends({
      query: {
        otRequest: {
          async updateMany({ args, query }) {
            adminA = await reopenOtRequest(
              testDb,
              company1.id,
              itRequest.id,
              now,
            );
            return query(args);
          },
        },
      },
    }) as unknown as PrismaClient;

    const adminB = await reopenOtRequest(
      adminBDb,
      company1.id,
      itRequest.id,
      now,
    );

    expect(adminA).toEqual({ kind: "reopened" });
    expect(adminB).toEqual({ kind: "already-open" });
    expect(await closedAtOf(itRequest.id)).toBeNull();
  });
});

describe("reopenOtRequest: not found", () => {
  test("Company 1 cannot reopen company 2's request", async () => {
    const result = await reopenOtRequest(
      testDb,
      company1.id,
      otherCompanyRequest.id,
      now,
    );

    expect(result).toEqual({ kind: "not-found" });
    expect(await allRequests()).toEqual(before);
  });

  test("Company 2 cannot reopen company 1's request", async () => {
    const result = await reopenOtRequest(
      testDb,
      company2.id,
      itRequest.id,
      now,
    );

    expect(result).toEqual({ kind: "not-found" });
    expect(await allRequests()).toEqual(before);
  });

  test("A missing id reopens nothing", async () => {
    const result = await reopenOtRequest(testDb, company1.id, 999_999, now);

    expect(result).toEqual({ kind: "not-found" });
    expect(await allRequests()).toEqual(before);
  });

  // Rule 10: a deleted department's requests stay closed.
  test("A request in a deleted department is not found", async () => {
    await testDb.department.update({
      where: { id: deptId(company1, "IT") },
      data: { deletedAt: now },
    });

    const result = await reopenOtRequest(
      testDb,
      company1.id,
      itRequest.id,
      now,
    );

    expect(result).toEqual({ kind: "not-found" });
    expect(await allRequests()).toEqual(before);
  });
});
