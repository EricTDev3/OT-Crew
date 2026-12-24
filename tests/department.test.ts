import { afterAll, beforeEach, describe, test, expect } from "vitest";
import { resetDb, testDb } from "./helpers/db";
import {
  createCompanyWithAdmin,
  type CreateCompanyWithAdminInput,
} from "../src/lib/company";
import {
  listDepartments,
  renameDepartment,
  createDepartment,
  deleteDepartment,
} from "../src/lib/department";
import { createOtRequest } from "../src/lib/ot-request";
import type { PrismaClient } from "../src/generated/prisma/client";

beforeEach(resetDb);
afterAll(() => testDb.$disconnect());

const input1: CreateCompanyWithAdminInput = {
  clerkUserId: "user_1",
  email: "JSmith@acme.com",
  firstName: "Jay",
  lastName: "Smith",
  companyName: "Acme Corp",
  timeZone: "America/New_York",
  departmentNames: ["Finishing", "Soldering", "IT"],
};

const input2: CreateCompanyWithAdminInput = {
  clerkUserId: "user_2",
  email: "DDavis@JJcorp.org",
  firstName: "David",
  lastName: "Joan",
  companyName: "JJ Corp",
  timeZone: "America/New_York",
  departmentNames: ["CS", "HR", "IT"],
};

let company1: Awaited<ReturnType<typeof createCompanyWithAdmin>>;
let company2: Awaited<ReturnType<typeof createCompanyWithAdmin>>;
let company3: Awaited<ReturnType<typeof createCompanyWithAdmin>>;

// Declared after the top-level resetDb hook, so it runs after the reset.
beforeEach(async () => {
  company1 = await createCompanyWithAdmin(testDb, input1);
  company2 = await createCompanyWithAdmin(testDb, input2);
  company3 = await createCompanyWithAdmin(testDb, {
    ...input1,
    companyName: "Empty Co.",
    clerkUserId: "user_3",
    email: "empty@example.com",
    departmentNames: [],
  });
});

describe("listDepartments", () => {
  test("Returns only the departments of the given company", async () => {
    const departments1 = await listDepartments(testDb, company1.id);
    const departments2 = await listDepartments(testDb, company2.id);

    expect(departments1.map((dept) => dept.name)).toEqual(
      [...input1.departmentNames].sort(),
    );

    expect(departments1.every((dept) => dept.companyId === company1.id)).toBe(
      true,
    );

    expect(departments2.map((dept) => dept.name)).toEqual(
      [...input2.departmentNames].sort(),
    );

    expect(departments2.every((dept) => dept.companyId === company2.id)).toBe(
      true,
    );
  });

  test("Return [] if there are no departments for a given companyId", async () => {
    const departments3 = await listDepartments(testDb, company3.id);

    expect(departments3).toEqual([]);
  });

  test("Only return departments that were not deleted", async () => {
    const deletedName = "Finishing";
    const deleted = company1.departments.find((d) => d.name === deletedName);
    if (!deleted) throw new Error(`seed has no department "${deletedName}"`);

    await testDb.department.update({
      where: { id: deleted.id },
      data: { deletedAt: new Date() },
    });

    const company1Depts = await listDepartments(testDb, company1.id);
    const company1DeptsNames = company1Depts.map((dept) => dept.name);

    // Everything except the deleted one, in the order listDepartments returns.
    expect(company1DeptsNames).toEqual(
      input1.departmentNames.filter((n) => n !== deletedName).sort(),
    );
  });
});

describe("renameDepartment", () => {
  test("Return 'renamed' when a department name is successfully updated", async () => {
    const deptToUpdate = company1.departments.find(
      (d) => d.name === "Finishing",
    );

    if (!deptToUpdate) throw new Error(`seed has no department "Finishing"`);

    const result = await renameDepartment(
      testDb,
      company1.id,
      deptToUpdate.id,
      "Finishing Production",
    );

    const savedDeptName = await testDb.department.findUnique({
      where: { id: deptToUpdate.id },
    });

    expect(result.kind).toEqual("renamed");
    expect(savedDeptName?.name).toBe("Finishing Production");
  });

  test("Another company cannot rename the department of another company", async () => {
    const deptToUpdate = company1.departments.find(
      (d) => d.name === "Finishing",
    );

    if (!deptToUpdate) throw new Error(`seed has no department "Finishing"`);

    const result = await renameDepartment(
      testDb,
      company2.id,
      deptToUpdate.id,
      "Finishing Production",
    );

    const savedDeptName = await testDb.department.findUnique({
      where: { id: deptToUpdate.id },
    });

    expect(result.kind).toEqual("not-found");
    expect(savedDeptName?.name).toBe("Finishing");
  });

  test("Should not be able to edit a department name when soft deleted.", async () => {
    const deptToUpdate = company1.departments.find(
      (d) => d.name === "Finishing",
    );

    if (!deptToUpdate) throw new Error(`seed has no department "Finishing"`);

    await testDb.department.update({
      where: { id: deptToUpdate.id },
      data: { deletedAt: new Date() },
    });

    const result = await renameDepartment(
      testDb,
      company1.id,
      deptToUpdate.id,
      "Finishing Production",
    );

    const savedDeptName = await testDb.department.findUnique({
      where: { id: deptToUpdate.id },
    });

    expect(result.kind).toEqual("not-found");
    expect(savedDeptName?.name).toBe("Finishing");
  });

  function findFinishing() {
    const dept = company1.departments.find((d) => d.name === "Finishing");
    if (!dept) throw new Error(`seed has no department "Finishing"`);
    return dept;
  }

  test("Rejects a name another department in the same company already has.", async () => {
    const finishing = findFinishing();

    const result = await renameDepartment(
      testDb,
      company1.id,
      finishing.id,
      "Soldering",
    );

    const saved = await testDb.department.findUnique({
      where: { id: finishing.id },
    });

    expect(result.kind).toEqual("duplicate-name");
    expect(saved?.name).toBe("Finishing");
  });

  test("Allows a name that only another company has.", async () => {
    const finishing = findFinishing();

    const result = await renameDepartment(
      testDb,
      company1.id,
      finishing.id,
      "HR",
    );

    const saved = await testDb.department.findUnique({
      where: { id: finishing.id },
    });

    expect(result.kind).toEqual("renamed");
    expect(saved?.name).toBe("HR");
  });

  test("Rejects a name that differs from another department only in case.", async () => {
    const finishing = findFinishing();

    const result = await renameDepartment(
      testDb,
      company1.id,
      finishing.id,
      "soldering",
    );

    const saved = await testDb.department.findUnique({
      where: { id: finishing.id },
    });

    expect(result.kind).toEqual("duplicate-name");
    expect(saved?.name).toBe("Finishing");
  });

  test("Allows renaming a department to its own exact name.", async () => {
    const finishing = findFinishing();

    const result = await renameDepartment(
      testDb,
      company1.id,
      finishing.id,
      "Finishing",
    );

    const saved = await testDb.department.findUnique({
      where: { id: finishing.id },
    });

    expect(result.kind).toEqual("renamed");
    expect(saved?.name).toBe("Finishing");
  });

  test("Allows changing only the capitalisation of its own name.", async () => {
    const finishing = findFinishing();

    const result = await renameDepartment(
      testDb,
      company1.id,
      finishing.id,
      "finishing",
    );

    const saved = await testDb.department.findUnique({
      where: { id: finishing.id },
    });

    expect(result.kind).toEqual("renamed");
    expect(saved?.name).toBe("finishing");
  });

  test("A soft-deleted department does not block the name.", async () => {
    const finishing = findFinishing();

    const soldering = company1.departments.find((d) => d.name === "Soldering");
    if (!soldering) throw new Error(`seed has no department "Soldering"`);

    await testDb.department.update({
      where: { id: soldering.id },
      data: { deletedAt: new Date() },
    });

    const result = await renameDepartment(
      testDb,
      company1.id,
      finishing.id,
      "Soldering",
    );

    const saved = await testDb.department.findUnique({
      where: { id: finishing.id },
    });

    expect(result.kind).toEqual("renamed");
    expect(saved?.name).toBe("Soldering");
  });
});

describe("createDepartments", () => {
  test("It creates a department under the right company", async () => {
    const newDept = await createDepartment(testDb, company1.id, "HR");

    if (newDept.kind !== "created") {
      throw new Error("expected created");
    }

    const savedDeptName = await testDb.department.findUnique({
      where: { id: newDept.department.id },
    });

    expect(newDept.kind).toEqual("created");
    expect(savedDeptName?.companyId).toBe(company1.id);
    expect(savedDeptName?.name).toEqual("HR");
  });

  test("It should not create a duplicate department in the same company", async () => {
    const newDept = await createDepartment(testDb, company1.id, "Finishing");

    const deptCount = await testDb.department.count({
      where: { companyId: company1.id },
    });

    expect(newDept.kind).toEqual("duplicate-name");
    expect(deptCount).toEqual(input1.departmentNames.length);
  });

  test("It should not create a duplicate department regardless of case", async () => {
    const name = "FINISHING";
    const deptLowerCase = name.toLowerCase();

    const newDept = await createDepartment(testDb, company1.id, deptLowerCase);

    const deptCount = await testDb.department.count({
      where: { companyId: company1.id },
    });

    expect(newDept.kind).toEqual("duplicate-name");
    expect(deptCount).toEqual(input1.departmentNames.length);
  });

  test("Allow creation of a department from another company", async () => {
    const newDept = await createDepartment(testDb, company1.id, "CS");

    if (newDept.kind !== "created") {
      throw new Error("expected created");
    }

    const savedDeptName = await testDb.department.findUnique({
      where: { id: newDept.department.id },
    });

    expect(newDept.kind).toEqual("created");
    expect(savedDeptName?.companyId).toEqual(company1.id);
    expect(savedDeptName?.name).toEqual("CS");
  });

  test("Soft deleted departments should not block the name.", async () => {
    const deptToUpdate = company1.departments.find(
      (d) => d.name === "Finishing",
    );

    if (!deptToUpdate) throw new Error(`seed has no department "Finishing"`);

    await testDb.department.update({
      where: { id: deptToUpdate.id },
      data: { deletedAt: new Date() },
    });

    const newDept = await createDepartment(testDb, company1.id, "Finishing");

    if (newDept.kind !== "created") {
      throw new Error("expected created");
    }

    const savedDeptName = await testDb.department.findUnique({
      where: { id: newDept.department.id },
    });

    expect(newDept.kind).toEqual("created");
    expect(savedDeptName?.companyId).toEqual(company1.id);
    expect(newDept.department.id).not.toBe(deptToUpdate.id);
    expect(savedDeptName?.deletedAt).toEqual(null);
    expect(savedDeptName?.name).toEqual("Finishing");
  });
});

describe("deleteDepartment", () => {
  // The requests start four hours after "now", unless a test says otherwise.
  const now = new Date("2027-01-15T10:00:00Z");
  const startsAt = new Date("2027-01-15T14:00:00Z");

  test("Deletes its own department.", async () => {
    const deptToUpdate = company1.departments.find(
      (d) => d.name === "Finishing",
    );

    if (!deptToUpdate) throw new Error(`seed has no department "Finishing"`);

    const result = await deleteDepartment(
      testDb,
      company1.id,
      deptToUpdate.id,
      now,
    );

    const updatedDept = await testDb.department.findUnique({
      where: { id: deptToUpdate.id },
    });

    expect(result.kind).toEqual("deleted");
    expect(updatedDept?.deletedAt).toBeInstanceOf(Date);
  });

  test("Deletes nothing when the wrong company's department id is referenced.", async () => {
    const deptToUpdate = company1.departments.find((d) => d.name === "IT");

    if (!deptToUpdate) throw new Error(`seed has no department "IT"`);

    const result = await deleteDepartment(
      testDb,
      company2.id,
      deptToUpdate.id,
      now,
    );
    const updatedDept = await testDb.department.findUnique({
      where: { id: deptToUpdate.id },
    });

    expect(result.kind).toEqual("not-found");
    expect(updatedDept?.deletedAt).toBe(null);
  });

  test("An already-deleted department returns not-found.", async () => {
    const deptToUpdate = company1.departments.find((d) => d.name === "IT");

    if (!deptToUpdate) throw new Error(`seed has no department "IT"`);

    // An earlier moment, so a second write of deletedAt would show.
    await deleteDepartment(
      testDb,
      company1.id,
      deptToUpdate.id,
      new Date("2027-01-14T10:00:00Z"),
    );

    const updatedDept = await testDb.department.findUnique({
      where: { id: deptToUpdate.id },
    });

    const result = await deleteDepartment(
      testDb,
      company1.id,
      deptToUpdate.id,
      now,
    );

    const reupdatedDept = await testDb.department.findUnique({
      where: { id: deptToUpdate.id },
    });

    expect(result.kind).toEqual("not-found");
    expect(updatedDept?.deletedAt).toBeInstanceOf(Date);
    expect(updatedDept?.deletedAt).toEqual(reupdatedDept?.deletedAt);
  });

  describe("the department's requests", () => {
    function deptId(company: typeof company1, name: string) {
      const dept = company.departments.find((d) => d.name === name);
      if (!dept) throw new Error(`seed has no department "${name}"`);
      return dept.id;
    }

    async function makeRequest(
      company: typeof company1,
      departmentName: string,
      start: Date = startsAt,
    ) {
      const result = await createOtRequest(
        testDb,
        company.id,
        company.users[0].id,
        {
          departmentId: deptId(company, departmentName),
          startsAt: start,
          hours: 4,
          personnelNeeded: 2,
          description: "Rush order",
        },
      );
      if (result.kind !== "created") throw new Error("Test setup failed");
      return result.request;
    }

    async function closedAtOf(requestId: number) {
      const row = await testDb.otRequest.findUniqueOrThrow({
        where: { id: requestId },
      });
      return row.closedAt;
    }

    function deleteIt(db: PrismaClient = testDb) {
      return deleteDepartment(db, company1.id, deptId(company1, "IT"), now);
    }

    // Requests and departments are both numbered from 1. These fillers move
    // the request ids past every department id, so a query that mixes up the
    // two ids cannot pass by luck.
    beforeEach(async () => {
      const departments = await testDb.department.count();
      for (let i = 0; i < departments; i++) {
        await makeRequest(company1, "Soldering");
      }
    });

    test("closes every open request in the department", async () => {
      const first = await makeRequest(company1, "IT");
      const second = await makeRequest(company1, "IT");

      const result = await deleteIt();

      expect(result.kind).toBe("deleted");
      expect(await closedAtOf(first.id)).toEqual(now);
      expect(await closedAtOf(second.id)).toEqual(now);
    });

    test("leaves requests in the company's other departments open", async () => {
      await makeRequest(company1, "IT");

      await deleteIt();

      const others = await testDb.otRequest.findMany({
        where: { departmentId: deptId(company1, "Soldering") },
      });
      expect(others.length).toBeGreaterThan(0);
      expect(others.every((r) => r.closedAt === null)).toBe(true);
    });

    test("leaves another company's requests open", async () => {
      const theirs = await makeRequest(company2, "IT");

      await deleteIt();

      expect(await closedAtOf(theirs.id)).toBeNull();
    });

    test("another company's department id closes nothing", async () => {
      const mine = await makeRequest(company1, "IT");

      const result = await deleteDepartment(
        testDb,
        company2.id,
        deptId(company1, "IT"),
        now,
      );

      expect(result.kind).toBe("not-found");
      expect(await closedAtOf(mine.id)).toBeNull();
    });

    test("a request an admin already closed keeps its closing time", async () => {
      const request = await makeRequest(company1, "IT");
      const earlier = new Date("2027-01-15T09:00:00Z");
      await testDb.otRequest.update({
        where: { id: request.id },
        data: { closedAt: earlier },
      });

      await deleteIt();

      expect(await closedAtOf(request.id)).toEqual(earlier);
    });

    test("a request that has started, or starts right now, is left alone", async () => {
      const started = await makeRequest(
        company1,
        "IT",
        new Date(now.getTime() - 60_000),
      );
      const startingNow = await makeRequest(company1, "IT", now);

      await deleteIt();

      expect(await closedAtOf(started.id)).toBeNull();
      expect(await closedAtOf(startingNow.id)).toBeNull();
    });

    test("a request one millisecond from its start is closed", async () => {
      const request = await makeRequest(
        company1,
        "IT",
        new Date(now.getTime() + 1),
      );

      await deleteIt();

      expect(await closedAtOf(request.id)).toEqual(now);
    });

    test("if closing the requests fails, the department is not deleted", async () => {
      await makeRequest(company1, "IT");
      // A stand-in client whose request update always fails.
      const failing = testDb.$extends({
        query: {
          otRequest: {
            async updateMany() {
              throw new Error("request update failed");
            },
          },
        },
      }) as unknown as PrismaClient;

      await expect(deleteIt(failing)).rejects.toThrow("request update failed");

      const dept = await testDb.department.findUniqueOrThrow({
        where: { id: deptId(company1, "IT") },
      });
      expect(dept.deletedAt).toBeNull();
    });
  });
});
