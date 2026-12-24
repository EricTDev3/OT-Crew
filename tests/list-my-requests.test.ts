import { afterAll, beforeEach, describe, test, expect } from "vitest";
import { resetDb, testDb } from "./helpers/db";
import {
  createCompanyWithAdmin,
  type CreateCompanyWithAdminInput,
} from "../src/lib/company";
import { createInvite } from "../src/lib/invite";
import { createOtRequest } from "../src/lib/ot-request";
import { answerOtRequest } from "../src/lib/ot-response";
import { isRequestClosed } from "../src/lib/request-closed";
import { crewSelection } from "../src/lib/crew-selection";
import { listMyRequests } from "../src/lib/listMyRequests";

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

const startsAt = new Date("2027-01-15T14:00:00Z");
// Four hours before the first start, so every answer is allowed.
const now = new Date("2027-01-15T10:00:00Z");

let company1: Awaited<ReturnType<typeof createCompanyWithAdmin>>;
let company2: Awaited<ReturnType<typeof createCompanyWithAdmin>>;
let ana: { id: number }; // company 1, in IT
let ben: { id: number }; // company 1, in IT (a colleague)
let dan: { id: number }; // company 1, in Finishing only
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

async function makeRequest(
  company: typeof company1,
  departmentName: string,
  at: Date = startsAt,
) {
  const result = await createOtRequest(
    testDb,
    company.id,
    company.users[0].id,
    {
      departmentId: deptId(company, departmentName),
      startsAt: at,
      hours: 4,
      personnelNeeded: 2,
      description: "Rush order",
    },
  );
  if (result.kind !== "created") throw new Error("Test setup failed");
  return result.request;
}

async function answer(
  userId: number,
  requestId: number,
  value: "AVAILABLE" | "DECLINE",
) {
  const result = await answerOtRequest(
    testDb,
    company1.id,
    userId,
    requestId,
    value,
    now,
  );
  if (result.kind !== "saved") throw new Error("Test setup failed");
}

// The company's admin puts the person on the crew of the IT request.
async function select(userId: number, hours: number) {
  const result = await crewSelection(
    testDb,
    company1.id,
    company1.users[0].id,
    itRequest.id,
    userId,
    hours,
    now,
  );
  if (result.kind !== "saved") throw new Error("Test setup failed");
}

beforeEach(async () => {
  company1 = await createCompanyWithAdmin(testDb, companyInput1);
  company2 = await createCompanyWithAdmin(testDb, companyInput2);
  ana = await makeEmployee(company1, "ana@acme.com", "IT");
  ben = await makeEmployee(company1, "ben@acme.com", "IT");
  dan = await makeEmployee(company1, "dan@acme.com", "Finishing");
  cara = await makeEmployee(company2, "cara@jjcorp.org", "IT");
  itRequest = await makeRequest(company1, "IT");
  otherCompanyRequest = await makeRequest(company2, "IT");
});

const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
// One hour after the first request starts, so it is closed.
const afterStart = new Date("2027-01-15T15:00:00Z");

// Every test starts from this valid call (Ana, company 1) and changes one thing.
function listAs(overrides: {
  companyId?: number;
  userId?: number;
  now?: Date;
}) {
  return listMyRequests(
    testDb,
    overrides.companyId ?? company1.id,
    overrides.userId ?? ana.id,
    overrides.now ?? now,
  );
}

describe("listMyRequests", () => {
  test("lists a request in the person's department", async () => {
    const result = await listAs({});

    expect(result.map((r) => r.id)).toEqual([itRequest.id]);
    expect(result[0].department.name).toBe("IT");
  });

  test("each company sees only its own requests", async () => {
    const one = await listAs({});
    const two = await listAs({ companyId: company2.id, userId: cara.id });

    expect(one.map((r) => r.id)).toEqual([itRequest.id]);
    expect(two.map((r) => r.id)).toEqual([otherCompanyRequest.id]);
  });

  test("a person gets nothing when the company id is not theirs", async () => {
    const result = await listAs({ companyId: company2.id });

    expect(result).toEqual([]);
  });

  test("a request in a department the person is not in is hidden", async () => {
    await makeRequest(company1, "Finishing");

    const result = await listAs({});

    expect(result.map((r) => r.id)).toEqual([itRequest.id]);
  });

  test("a person in no department gets an empty list", async () => {
    const noDepartment = await createInvite(testDb, company1.id, {
      firstName: "Nobody",
      lastName: "Here",
      email: "nobody@acme.com",
      role: "EMPLOYEE",
      departmentIds: [deptId(company1, "Finishing")],
    });
    if (noDepartment.kind !== "invited") throw new Error("Test setup failed");
    await testDb.departmentMember.deleteMany({
      where: { userId: noDepartment.user.id },
    });

    const result = await listAs({ userId: noDepartment.user.id });

    expect(result).toEqual([]);
  });

  test("a soft-deleted department's request is hidden", async () => {
    // deletedAt is set directly: deleteDepartment also closes the request,
    // which would hide it even without the department check.
    await testDb.department.update({
      where: { id: deptId(company1, "IT") },
      data: { deletedAt: now },
    });

    const result = await listAs({});

    expect(result).toEqual([]);
  });

  test("a request closed by an admin is hidden when unanswered", async () => {
    await testDb.otRequest.update({
      where: { id: itRequest.id },
      data: { closedAt: new Date("2027-01-15T09:00:00Z") },
    });

    const result = await listAs({});

    expect(result).toEqual([]);
  });

  test("a request that has started is hidden when unanswered", async () => {
    const result = await listAs({ now: new Date("2027-01-15T15:00:00Z") });

    expect(result).toEqual([]);
  });

  test("a request is hidden at exactly its start time when unanswered", async () => {
    const result = await listAs({ now: startsAt });

    expect(result).toEqual([]);
  });

  test("a request is listed one millisecond before its start", async () => {
    const result = await listAs({ now: new Date(startsAt.getTime() - 1) });

    expect(result.map((r) => r.id)).toEqual([itRequest.id]);
  });

  test("hides exactly the requests isRequestClosed calls closed", async () => {
    const closedByAdmin = await makeRequest(
      company1,
      "IT",
      new Date("2027-02-01T14:00:00Z"),
    );
    await testDb.otRequest.update({
      where: { id: closedByAdmin.id },
      data: { closedAt: new Date("2027-01-15T09:00:00Z") },
    });
    // Starts exactly now, started an hour ago, and has one millisecond left.
    await makeRequest(company1, "IT", new Date("2027-01-15T10:00:00Z"));
    await makeRequest(company1, "IT", new Date("2027-01-15T09:00:00Z"));
    await makeRequest(company1, "IT", new Date("2027-01-15T10:00:00.001Z"));

    const all = await testDb.otRequest.findMany({
      where: { companyId: company1.id },
    });
    const expected = all
      .filter((r) => !isRequestClosed(r, now))
      .map((r) => r.id)
      .sort();

    const result = await listAs({});

    expect(result.map((r) => r.id).sort()).toEqual(expected);
  });

  test("returns the person's own answer", async () => {
    await answer(ana.id, itRequest.id, "AVAILABLE");

    const result = await listAs({});

    expect(result[0].responses).toEqual([{ answer: "AVAILABLE" }]);
  });

  test("an unanswered request has no answer (Waiting)", async () => {
    const result = await listAs({});

    expect(result[0].responses).toEqual([]);
  });

  test("a colleague's answer never appears", async () => {
    await answer(ben.id, itRequest.id, "DECLINE");

    const result = await listAs({});

    expect(result[0].responses).toEqual([]);
  });

  test("with both answering, each person sees only their own", async () => {
    await answer(ana.id, itRequest.id, "AVAILABLE");
    await answer(ben.id, itRequest.id, "DECLINE");

    const forAna = await listAs({});
    const forBen = await listAs({ userId: ben.id });

    expect(forAna[0].responses).toEqual([{ answer: "AVAILABLE" }]);
    expect(forBen[0].responses).toEqual([{ answer: "DECLINE" }]);
  });

  test("a person in two departments sees both departments' requests", async () => {
    await testDb.departmentMember.create({
      data: {
        userId: dan.id,
        departmentId: deptId(company1, "IT"),
        companyId: company1.id,
      },
    });
    const finishing = await makeRequest(company1, "Finishing");

    const result = await listAs({ userId: dan.id });

    expect(result.map((r) => r.id).sort()).toEqual(
      [itRequest.id, finishing.id].sort(),
    );
  });

  test("orders by start time, soonest first", async () => {
    // Created out of order, because Postgres returns insertion order.
    const late = await makeRequest(
      company1,
      "IT",
      new Date("2027-03-01T14:00:00Z"),
    );
    const early = await makeRequest(
      company1,
      "IT",
      new Date("2027-01-15T12:00:00Z"),
    );

    const result = await listAs({});

    expect(result.map((r) => r.id)).toEqual([early.id, itRequest.id, late.id]);
  });

  test("a started request stays listed for someone who answered Available", async () => {
    await answer(ana.id, itRequest.id, "AVAILABLE");

    const result = await listAs({ now: afterStart });

    expect(result.map((r) => r.id)).toEqual([itRequest.id]);
  });

  test("an admin-closed request stays listed for someone who answered Available", async () => {
    await answer(ana.id, itRequest.id, "AVAILABLE");
    await testDb.otRequest.update({
      where: { id: itRequest.id },
      data: { closedAt: now },
    });

    const result = await listAs({});

    expect(result.map((r) => r.id)).toEqual([itRequest.id]);
  });

  test("a closed request is hidden from someone who declined", async () => {
    await answer(ana.id, itRequest.id, "DECLINE");

    const result = await listAs({ now: afterStart });

    expect(result).toEqual([]);
  });

  test("a colleague's Available answer does not keep a closed request listed", async () => {
    await answer(ben.id, itRequest.id, "AVAILABLE");

    const result = await listAs({ now: afterStart });

    expect(result).toEqual([]);
  });

  test("a closed request is listed until just before 7 days after its start", async () => {
    await answer(ana.id, itRequest.id, "AVAILABLE");

    const result = await listAs({
      now: new Date(startsAt.getTime() + sevenDaysMs - 1),
    });

    expect(result.map((r) => r.id)).toEqual([itRequest.id]);
  });

  test("a closed request is hidden exactly 7 days after its start", async () => {
    await answer(ana.id, itRequest.id, "AVAILABLE");

    const result = await listAs({
      now: new Date(startsAt.getTime() + sevenDaysMs),
    });

    expect(result).toEqual([]);
  });

  test("returns the person's own selection", async () => {
    await answer(ana.id, itRequest.id, "AVAILABLE");
    await select(ana.id, 3);

    const result = await listAs({});

    expect(result[0].selections).toEqual([{ hoursGranted: 3 }]);
  });

  test("a colleague's selection never appears", async () => {
    await answer(ana.id, itRequest.id, "AVAILABLE");
    await answer(ben.id, itRequest.id, "AVAILABLE");
    await select(ben.id, 3);

    const result = await listAs({});

    expect(result[0].selections).toEqual([]);
  });

  test("returns only the expected fields", async () => {
    await answer(ana.id, itRequest.id, "AVAILABLE");

    const result = await listAs({});

    expect(Object.keys(result[0]).sort()).toEqual(
      [
        "closedAt",
        "department",
        "description",
        "hours",
        "id",
        "responses",
        "selections",
        "startsAt",
      ].sort(),
    );
    expect(result[0].department).toEqual({ name: "IT" });
  });
});
