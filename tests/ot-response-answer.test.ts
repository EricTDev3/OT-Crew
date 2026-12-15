import { afterAll, beforeEach, describe, test, expect } from "vitest";
import { resetDb, testDb } from "./helpers/db";
import {
  createCompanyWithAdmin,
  type CreateCompanyWithAdminInput,
} from "../src/lib/company";
import { createInvite } from "../src/lib/invite";
import { createOtRequest } from "../src/lib/ot-request";
import { answerOtRequest } from "../src/lib/ot-response";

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
let ana: { id: number }; // company 1, in IT
let ben: { id: number }; // company 1, in Finishing only
let cara: { id: number }; // company 2, in IT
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
      hours: 4,
      personnelNeeded: 2,
      description: "Rush order",
    },
  );
  if (result.kind !== "created") throw new Error("Test setup failed");
  return result.request;
}

beforeEach(async () => {
  company1 = await createCompanyWithAdmin(testDb, companyInput1);
  company2 = await createCompanyWithAdmin(testDb, companyInput2);
  ana = await makeEmployee(company1, "ana@acme.com", "IT");
  ben = await makeEmployee(company1, "ben@acme.com", "Finishing");
  cara = await makeEmployee(company2, "cara@jjcorp.org", "IT");
  itRequest = await makeRequest(company1, "IT");
  otherCompanyRequest = await makeRequest(company2, "IT");
});

// Every test starts from this valid call and changes one thing.
function answerAs(overrides: {
  companyId?: number;
  userId?: number;
  requestId?: number;
  answer?: "AVAILABLE" | "DECLINE";
  now?: Date;
}) {
  return answerOtRequest(
    testDb,
    overrides.companyId ?? company1.id,
    overrides.userId ?? ana.id,
    overrides.requestId ?? itRequest.id,
    overrides.answer ?? "AVAILABLE",
    overrides.now ?? now,
  );
}

describe("answerOtRequest", () => {
  test("saves a valid answer", async () => {
    const result = await answerAs({});

    expect(result.kind).toBe("saved");
    const rows = await testDb.otResponse.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      companyId: company1.id,
      requestId: itRequest.id,
      userId: ana.id,
      answer: "AVAILABLE",
    });
  });

  test("a second answer edits the same row", async () => {
    await answerAs({});
    const first = await testDb.otResponse.findFirstOrThrow();

    const result = await answerAs({ answer: "DECLINE" });

    expect(result.kind).toBe("saved");
    const rows = await testDb.otResponse.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(first.id);
    expect(rows[0].answer).toBe("DECLINE");
  });

  test("another company's request is not found", async () => {
    const result = await answerAs({ requestId: otherCompanyRequest.id });

    expect(result).toEqual({ kind: "not-found" });
    expect(await testDb.otResponse.count()).toBe(0);
  });

  test("a request id that does not exist is not found", async () => {
    const result = await answerAs({ requestId: 999999 });

    expect(result).toEqual({ kind: "not-found" });
    expect(await testDb.otResponse.count()).toBe(0);
  });

  test("a request in a department the person is not in is not found", async () => {
    // Ben is in Finishing only; the request is for IT.
    const result = await answerAs({ userId: ben.id });

    expect(result).toEqual({ kind: "not-found" });
    expect(await testDb.otResponse.count()).toBe(0);
  });

  test("a request in a soft-deleted department is not found", async () => {
    await testDb.department.update({
      where: { id: deptId(company1, "IT") },
      data: { deletedAt: new Date() },
    });

    const result = await answerAs({});

    expect(result).toEqual({ kind: "not-found" });
    expect(await testDb.otResponse.count()).toBe(0);
  });

  test("a request closed by an admin is closed", async () => {
    await testDb.otRequest.update({
      where: { id: itRequest.id },
      data: { closedAt: new Date("2027-01-15T09:00:00Z") },
    });

    const result = await answerAs({});

    expect(result).toEqual({ kind: "closed" });
    expect(await testDb.otResponse.count()).toBe(0);
  });

  test("a request that has started is closed", async () => {
    const result = await answerAs({ now: new Date(startsAt.getTime() + 1) });

    expect(result).toEqual({ kind: "closed" });
    expect(await testDb.otResponse.count()).toBe(0);
  });

  test("a request at exactly its start time is closed", async () => {
    const result = await answerAs({ now: startsAt });

    expect(result).toEqual({ kind: "closed" });
    expect(await testDb.otResponse.count()).toBe(0);
  });

  test("a request one millisecond before its start can be answered", async () => {
    const result = await answerAs({ now: new Date(startsAt.getTime() - 1) });

    expect(result.kind).toBe("saved");
  });

  test("a closed request keeps the earlier answer", async () => {
    await answerAs({});

    await testDb.otRequest.update({
      where: { id: itRequest.id },
      data: { closedAt: new Date("2027-01-15T09:00:00Z") },
    });
    const result = await answerAs({ answer: "DECLINE" });

    expect(result).toEqual({ kind: "closed" });
    const row = await testDb.otResponse.findFirstOrThrow();
    expect(row.answer).toBe("AVAILABLE");
  });

  test("another company's person is refused for this company's request", async () => {
    // Cara is in company 2. Her own company id does not match the request.
    const result = await answerAs({
      companyId: company2.id,
      userId: cara.id,
    });

    expect(result).toEqual({ kind: "not-found" });
    expect(await testDb.otResponse.count()).toBe(0);
  });
});

// Puts a person on a request's crew, as the company's admin would. The
// selection table is written directly because no selection function exists yet.
function selectOnCrew(userId: number, requestId: number) {
  return testDb.otSelection.create({
    data: {
      companyId: company1.id,
      requestId,
      userId,
      selectedById: company1.users[0].id,
      hoursGranted: 4,
    },
  });
}

describe("answerOtRequest and the crew", () => {
  test("a selected person who declines is removed from the crew", async () => {
    await answerAs({ answer: "AVAILABLE" });
    await selectOnCrew(ana.id, itRequest.id);

    const result = await answerAs({ answer: "DECLINE" });

    expect(result.kind).toBe("saved");
    expect(await testDb.otSelection.count()).toBe(0);
    // The Decline answer itself is kept.
    const row = await testDb.otResponse.findFirstOrThrow();
    expect(row.answer).toBe("DECLINE");
  });

  test("an unselected person can decline", async () => {
    const result = await answerAs({ answer: "DECLINE" });

    expect(result.kind).toBe("saved");
    expect(await testDb.otSelection.count()).toBe(0);
    const row = await testDb.otResponse.findFirstOrThrow();
    expect(row.answer).toBe("DECLINE");
  });

  test("a selected person who answers Available again keeps the selection", async () => {
    await answerAs({ answer: "AVAILABLE" });
    const selection = await selectOnCrew(ana.id, itRequest.id);

    const result = await answerAs({ answer: "AVAILABLE" });

    expect(result.kind).toBe("saved");
    const rows = await testDb.otSelection.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(selection.id);
  });

  test("answering Available after declining does not put the person back on the crew", async () => {
    await answerAs({ answer: "AVAILABLE" });
    await selectOnCrew(ana.id, itRequest.id);
    await answerAs({ answer: "DECLINE" });

    const result = await answerAs({ answer: "AVAILABLE" });

    expect(result.kind).toBe("saved");
    expect(await testDb.otSelection.count()).toBe(0);
    const row = await testDb.otResponse.findFirstOrThrow();
    expect(row.answer).toBe("AVAILABLE");
  });

  test("declining a closed request leaves the selection alone", async () => {
    await answerAs({ answer: "AVAILABLE" });
    await selectOnCrew(ana.id, itRequest.id);
    await testDb.otRequest.update({
      where: { id: itRequest.id },
      data: { closedAt: new Date("2027-01-15T09:00:00Z") },
    });

    const result = await answerAs({ answer: "DECLINE" });

    expect(result).toEqual({ kind: "closed" });
    expect(await testDb.otSelection.count()).toBe(1);
    const row = await testDb.otResponse.findFirstOrThrow();
    expect(row.answer).toBe("AVAILABLE");
  });

  test("declining removes only that person's selection", async () => {
    const dan = await makeEmployee(company1, "dan@acme.com", "IT");
    await answerAs({ answer: "AVAILABLE" });
    await answerAs({ userId: dan.id, answer: "AVAILABLE" });
    await selectOnCrew(ana.id, itRequest.id);
    await selectOnCrew(dan.id, itRequest.id);

    await answerAs({ answer: "DECLINE" });

    const rows = await testDb.otSelection.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0].userId).toBe(dan.id);
  });

  test("declining one request leaves the same person's selection on another request", async () => {
    const secondRequest = await makeRequest(company1, "IT");
    await answerAs({ answer: "AVAILABLE" });
    await answerAs({ requestId: secondRequest.id, answer: "AVAILABLE" });
    await selectOnCrew(ana.id, itRequest.id);
    await selectOnCrew(ana.id, secondRequest.id);

    await answerAs({ answer: "DECLINE" });

    const rows = await testDb.otSelection.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0].requestId).toBe(secondRequest.id);
  });
});
