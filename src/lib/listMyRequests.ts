import type { PrismaClient } from "../generated/prisma/client";

// companyId and userId come from requireUser in the caller, never from the URL
// or a form. Returns the requests for the departments the person belongs to,
// soonest start first, each with the person's own answer (an empty list means
// Waiting). Closed requests are hidden. It never returns anyone else's answer
// or a count (rule 13). now is a parameter so a test picks the moment; callers
// pass new Date().
export async function listMyRequests(
  db: PrismaClient,
  companyId: number,
  userId: number,
  now: Date,
) {
  const requests = await db.otRequest.findMany({
    where: {
      companyId,
      // Not closed (isRequestClosed, in SQL): no manual close, and the start
      // is after now. At exactly the start time it is closed, so gt not gte.
      // A test checks this against isRequestClosed so the two cannot drift.
      closedAt: null,
      startsAt: { gt: now },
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
      hours: true,
      description: true,
      department: { select: { name: true } },
      // Only this person's answer. Without the where, every colleague's
      // answer would come back with each request.
      responses: { where: { userId }, select: { answer: true } },
    },
  });

  return requests;
}
