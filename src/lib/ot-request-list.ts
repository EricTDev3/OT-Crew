import type { PrismaClient } from "../generated/prisma/client";

export async function listOtRequests(db: PrismaClient, companyId: number) {
  const requests = await db.otRequest.findMany({
    where: { companyId },
    orderBy: [{ startsAt: "desc" }, { id: "desc" }],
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

  return requests;
}
