import {
  Prisma,
  type OtSelection,
  type PrismaClient,
} from "../generated/prisma/client";
import { isRequestClosed } from "./request-closed";

export type CrewSelectionResult =
  | { kind: "saved"; selection: OtSelection }
  // One case for a missing request, another company's request, and a deleted
  // department. The caller cannot tell which, and does not say.
  | { kind: "not-found" }
  | { kind: "closed" }
  // hoursGranted is more than the request's own hours.
  | { kind: "hours-too-high" }
  // The person answered Decline, or never answered (rule 20).
  | { kind: "not-available" }
  // The person is already on this crew. Changing their hours is a separate
  // function, not built yet.
  | { kind: "already-selected" };

// Puts one person on a request's crew. companyId and selectedById come from
// requireUser in the caller (the admin doing the selecting), never from the
// form. requestId, userId (the person being picked, not the admin), and
// hoursGranted come from the form, so the caller must validate them first
// (whole numbers, hoursGranted from 1 to 8). now is a parameter so a test
// picks the moment; callers pass new Date(). It does not check the caller's
// role: decideCrewSelectionChange does, in the action.
export async function crewSelection(
  db: PrismaClient,
  companyId: number,
  selectedById: number,
  requestId: number,
  userId: number,
  hoursGranted: number,
  now: Date,
): Promise<CrewSelectionResult> {
  const request = await db.otRequest.findFirst({
    where: {
      id: requestId,
      // The request is in the admin's company (from requireUser, never the
      // form).
      companyId,
      department: {
        // A deleted department's requests are closed (rule 10).
        deletedAt: null,
      },
    },
    select: { id: true, hours: true, startsAt: true, closedAt: true },
  });

  if (!request) return { kind: "not-found" };
  // Closed is decided by the one shared rule, after the fetch, so a closed
  // request can say so instead of looking like a missing one.
  if (isRequestClosed(request, now)) return { kind: "closed" };
  // Granted hours cannot exceed this request's hours. The table cannot check
  // this (it needs the fetched request); Zod only checks the 1 to 8 range.
  if (hoursGranted > request.hours) return { kind: "hours-too-high" };

  // The picked person's own answer to this request. The unique pair
  // (requestId, userId) means at most one row, and leaving userId out would
  // match anyone's answer. companyId is a second guard: the composite keys
  // already keep an answer inside its request's company.
  const response = await db.otResponse.findFirst({
    where: {
      requestId,
      userId,
      companyId,
    },
  });

  // Rule 20: only someone who answered Available can be selected. The table
  // cannot check this, so it is checked here. No row (never answered) and
  // DECLINE both return not-available.
  if (response?.answer !== "AVAILABLE") return { kind: "not-available" };

  try {
    // selectedById is the admin; userId is the person on the crew. The
    // composite keys check that the request, both users, and this row share
    // one company.
    const selection = await db.otSelection.create({
      data: {
        requestId,
        userId,
        hoursGranted,
        companyId,
        selectedById,
      },
    });
    return { kind: "saved", selection };
  } catch (error) {
    // The unique pair (requestId, userId) refuses a second row for the same
    // person on the same request. Any other error is a real failure, so it is
    // rethrown.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return { kind: "already-selected" };
    }
    throw error;
  }
}
