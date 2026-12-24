import type { PrismaClient } from "../generated/prisma/client";
import { isRequestClosed } from "./request-closed";

export type CrewRemovalResult =
  | { kind: "removed" }
  | { kind: "not-found" }
  | { kind: "closed" }
  | { kind: "not-selected" };

export async function removeCrewMember(
  db: PrismaClient,
  companyId: number,
  requestId: number,
  userId: number,
  now: Date,
): Promise<CrewRemovalResult> {
  const request = await db.otRequest.findFirst({
    where: {
      id: requestId,
      companyId,
      department: {
        // A deleted department's requests are closed (rule 10).
        deletedAt: null,
      },
    },
    select: {
      startsAt: true,
      closedAt: true,
    },
  });

  if (!request) return { kind: "not-found" };
  if (isRequestClosed(request, now)) return { kind: "closed" };

  const deleted = await db.otSelection.deleteMany({
    where: { userId, companyId, requestId },
  });

  if (deleted.count === 0) return { kind: "not-selected" };
  return { kind: "removed" };
}
