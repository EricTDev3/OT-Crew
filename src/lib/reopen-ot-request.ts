import type { PrismaClient } from "../generated/prisma/client";
import { isRequestClosed } from "./request-closed";

export type ReopenOtRequestResult =
  | { kind: "not-found" }
  | { kind: "started" }
  | { kind: "already-open" }
  | { kind: "reopened" };

export async function reopenOtRequest(
  db: PrismaClient,
  companyId: number,
  requestId: number,
  now: Date,
): Promise<ReopenOtRequestResult> {
  const request = await db.otRequest.findFirst({
    where: {
      companyId,
      id: requestId,
      department: {
        deletedAt: null,
      },
    },
    select: {
      startsAt: true,
      closedAt: true,
    },
  });

  if (!request) return { kind: "not-found" };
  if (isRequestClosed({ startsAt: request.startsAt, closedAt: null }, now))
    return { kind: "started" };
  if (request.closedAt === null) return { kind: "already-open" };

  const update = await db.otRequest.updateMany({
    where: {
      companyId,
      id: requestId,
      department: {
        deletedAt: null,
      },
      closedAt: { not: null },
    },
    data: {
      closedAt: null,
    },
  });

  if (update.count === 0) return { kind: "already-open" };

  return { kind: "reopened" };
}
