import {
  type OtAnswer,
  type OtResponse,
  type PrismaClient,
} from "../generated/prisma/client";
import { isRequestClosed } from "./request-closed";

export type AnswerOtRequestResult =
  | { kind: "saved"; response: OtResponse }
  // One case for a missing request, another company's request, a deleted
  // department, and a department the person is not in. The caller cannot tell
  // which, and does not say.
  | { kind: "not-found" }
  | { kind: "closed" };

// companyId and userId come from requireUser in the caller, never from the
// form. requestId and answer come from the form, so the caller must validate
// them first (a whole number of 1 or more, and an OtAnswer). now is a
// parameter so a test picks the moment; callers pass new Date().
export async function answerOtRequest(
  db: PrismaClient,
  companyId: number,
  userId: number,
  requestId: number,
  answer: OtAnswer,
  now: Date,
): Promise<AnswerOtRequestResult> {
  const request = await db.otRequest.findFirst({
    where: {
      id: requestId,
      // The request is in the person's company (from requireUser, never the
      // request's own row or the form).
      companyId,
      department: {
        // A deleted department's requests are closed (rule 10).
        deletedAt: null,
        // The person belongs to the department (rule 12). The membership is
        // matched on userId only: DepartmentMember's composite key already
        // keeps a membership inside the department's company.
        members: { some: { userId } },
      },
    },
    select: { id: true, startsAt: true, closedAt: true },
  });

  if (!request) return { kind: "not-found" };

  // Closed is decided by the one shared rule, after the fetch, so a closed
  // request can say so instead of looking like a missing one.
  if (isRequestClosed(request, now)) return { kind: "closed" };

  const response = await db.$transaction(async (tx) => {
    // One row per person per request (@@unique([requestId, userId])): the first
    // answer creates it, a change edits it. companyId is the caller's, so the
    // composite keys still check that the request and the user share it.

    const otResponseUpdate = await tx.otResponse.upsert({
      where: { requestId_userId: { requestId: request.id, userId } },
      create: { companyId, requestId: request.id, userId, answer },
      update: { answer },
    });

    if (answer === "DECLINE") {
      await tx.otSelection.deleteMany({
        where: { companyId, userId, requestId: request.id },
      });
    }

    return otResponseUpdate;
  });

  return { kind: "saved", response };
}
