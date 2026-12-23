import type { PrismaClient } from "../generated/prisma/client";

// companyId and userId come from requireUser in the caller, never from the URL
// or a form. Returns the requests for the departments the person belongs to,
// soonest start first, each with the person's own answer (an empty list means
// Waiting). Open requests are listed for everyone in the department. A closed
// one is listed only for someone who answered Available, so they can learn
// whether they were selected, and only if it starts later than 7 days ago. It
// never returns anyone else's answer or a count (rule 13). now is a parameter
// so a test picks the moment; callers pass new Date().
export async function listMyRequests(
  db: PrismaClient,
  companyId: number,
  userId: number,
  now: Date,
) {
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000; // days * hours * minutes * seconds * milliseconds
  const cutoff = new Date(now.getTime() - sevenDaysMs);

  const requests = await db.otRequest.findMany({
    where: {
      companyId,
      // Applies to both branches below: nothing that started 7 days ago or
      // longer.
      startsAt: { gt: cutoff },
      // At least one must match. First: still open (isRequestClosed, in SQL:
      // no manual close, and the start is after now; at exactly the start time
      // it is closed, so gt not gte). Second: this person answered Available,
      // open or closed. A test checks the open rule against isRequestClosed so
      // the two cannot drift.
      OR: [
        { startsAt: { gt: now }, closedAt: null },
        { responses: { some: { userId, answer: "AVAILABLE" } } },
      ],
      department: {
        // A deleted department's requests are closed (rule 10).
        deletedAt: null,
        // The person belongs to the department (rule 12). The membership is
        // matched on userId only: DepartmentMember's composite key already
        // keeps a membership inside the department's company.
        members: { some: { userId } },
      },
    },
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      startsAt: true,
      closedAt: true,
      hours: true,
      description: true,
      department: { select: { name: true } },
      // Only this person's answer. Without the where, every colleague's
      // answer would come back with each request.
      responses: { where: { userId }, select: { answer: true } },
      // Only this person's selection, for the same reason. An empty list
      // means not selected.
      selections: { where: { userId }, select: { hoursGranted: true } },
    },
  });

  return requests;
}
