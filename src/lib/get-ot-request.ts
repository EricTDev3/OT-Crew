import type { PrismaClient } from "../generated/prisma/client";

// One request for the admin's detail page, or null. A missing id and another
// company's request both return null, so the page cannot tell them apart.
// It does not filter on the department's deletedAt, so a request in a deleted
// department still opens and the page can label it and disable Select. It
// does not hide a closed request either: the page calls isRequestClosed.
export async function getOtRequest(
  db: PrismaClient,
  companyId: number,
  requestId: number,
) {
  const request = await db.otRequest.findFirst({
    where: { id: requestId, companyId },
    select: {
      id: true,
      startsAt: true,
      hours: true,
      personnelNeeded: true,
      description: true,
      closedAt: true,
      department: {
        select: {
          name: true,
          deletedAt: true,
        },
      },
    },
  });

  return request;
}
