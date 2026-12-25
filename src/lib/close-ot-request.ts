import type { PrismaClient } from "../generated/prisma/client";
import { isRequestClosed } from "./request-closed";

export type CloseOtRequestResult =
  | { kind: "closed" }
  | { kind: "already-closed" }
  | { kind: "not-found" };

export async function closeOtRequest(
  db: PrismaClient,
  companyId: number,
  requestId: number,
  now: Date,
): Promise<CloseOtRequestResult> {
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
  if (isRequestClosed(request, now)) return { kind: "already-closed" };

  const update = await db.otRequest.updateMany({
    where: {
      companyId,
      id: requestId,
      department: {
        deletedAt: null,
      },
      closedAt: null,
    },
    data: {
      closedAt: now,
    },
  });

  if (update.count === 0) return { kind: "already-closed" };

  return { kind: "closed" };
}
