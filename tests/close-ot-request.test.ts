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
const later = new Date("2027-01-15T11:00:00Z");

let company1: Awaited<ReturnType<typeof createCompanyWithAdmin>>;
let company2: Awaited<ReturnType<typeof createCompanyWithAdmin>>;
let itRequest: { id: number }; // company 1, the one most tests close
let secondItRequest: { id: number }; // company 1, same department
let otherCompanyRequest: { id: number }; // company 2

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
  itRequest = await makeRequest(company1);
  secondItRequest = await makeRequest(company1);
  otherCompanyRequest = await makeRequest(company2);
  before = await allRequests();
});

describe("closeOtRequest: closing", () => {
  test("Closes an open request and stores now as closedAt", async () => {
    const result = await closeOtRequest(testDb, company1.id, itRequest.id, now);

    expect(result).toEqual({ kind: "closed" });
    expect(await closedAtOf(itRequest.id)).toEqual(now);
  });

  test("Leaves every other request unchanged", async () => {
    await closeOtRequest(testDb, company1.id, itRequest.id, now);

    const others = (rows: typeof before) =>
      rows.filter((r) => r.id !== itRequest.id);
    expect(others(before).map((r) => r.id)).toEqual([
      secondItRequest.id,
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
    const answer = await answerOtRequest(
      testDb,
      company1.id,
      invite.user.id,
      itRequest.id,
      "AVAILABLE",
      now,
    );
    if (answer.kind !== "saved") throw new Error("Test setup failed");
    const selection = await crewSelection(
      testDb,
      company1.id,
      company1.users[0].id,
      itRequest.id,
      invite.user.id,
      4,
      now,
    );
    if (selection.kind !== "saved") throw new Error("Test setup failed");

    const result = await closeOtRequest(testDb, company1.id, itRequest.id, now);

    expect(result).toEqual({ kind: "closed" });
    expect(await testDb.otResponse.findMany()).toEqual([answer.response]);
    expect(await testDb.otSelection.findMany()).toEqual([selection.selection]);
  });

  test("Closes one millisecond before the start time", async () => {
    const justBefore = new Date(startsAt.getTime() - 1);

    const result = await closeOtRequest(
      testDb,
      company1.id,
      itRequest.id,
      justBefore,
    );

    expect(result).toEqual({ kind: "closed" });
    expect(await closedAtOf(itRequest.id)).toEqual(justBefore);
  });
});

describe("closeOtRequest: already closed", () => {
  test("A second close keeps the first closedAt", async () => {
    await closeOtRequest(testDb, company1.id, itRequest.id, now);

    const result = await closeOtRequest(
      testDb,
      company1.id,
      itRequest.id,
      later,
    );

    expect(result).toEqual({ kind: "already-closed" });
    expect(await closedAtOf(itRequest.id)).toEqual(now);
  });

  test.each([
    ["exactly at the start time", startsAt],
    ["after the start time", new Date(startsAt.getTime() + 60_000)],
  ])("Returns already-closed %s and writes nothing", async (_name, moment) => {
    const result = await closeOtRequest(
      testDb,
      company1.id,
      itRequest.id,
      moment,
    );

    expect(result).toEqual({ kind: "already-closed" });
    expect(await allRequests()).toEqual(before);
  });

  // Two admins click Close together. The stand-in client lets admin A finish
  // between admin B's lookup and B's write, so B's lookup saw an open request
  // and only closedAt: null in the write can protect A's time.
  test("When two admins close at once, the first closedAt is kept", async () => {
    let adminA: Awaited<ReturnType<typeof closeOtRequest>> | undefined;
    const adminBDb = testDb.$extends({
      query: {
        otRequest: {
          async updateMany({ args, query }) {
            adminA = await closeOtRequest(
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

    const adminB = await closeOtRequest(
      adminBDb,
      company1.id,
      itRequest.id,
      later,
    );

    expect(adminA).toEqual({ kind: "closed" });
    expect(adminB).toEqual({ kind: "already-closed" });
    expect(await closedAtOf(itRequest.id)).toEqual(now);
  });
});

describe("closeOtRequest: not found", () => {
  test("Company 1 cannot close company 2's request", async () => {
    const result = await closeOtRequest(
      testDb,
      company1.id,
      otherCompanyRequest.id,
      now,
    );

    expect(result).toEqual({ kind: "not-found" });
    expect(await allRequests()).toEqual(before);
  });

  test("Company 2 cannot close company 1's request", async () => {
    const result = await closeOtRequest(testDb, company2.id, itRequest.id, now);

    expect(result).toEqual({ kind: "not-found" });
    expect(await allRequests()).toEqual(before);
  });

  test("A missing id closes nothing", async () => {
    const result = await closeOtRequest(testDb, company1.id, 999_999, now);

    expect(result).toEqual({ kind: "not-found" });
    expect(await allRequests()).toEqual(before);
  });

  // deletedAt is set directly: deleteDepartment would also close the request,
  // and then this would not show which check refused it.
  test("A request in a deleted department is not found", async () => {
    await testDb.department.update({
      where: { id: deptId(company1, "IT") },
      data: { deletedAt: now },
    });

    const result = await closeOtRequest(testDb, company1.id, itRequest.id, now);

    expect(result).toEqual({ kind: "not-found" });
    expect(await allRequests()).toEqual(before);
  });
});
