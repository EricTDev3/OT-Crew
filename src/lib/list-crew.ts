import type { PrismaClient } from "../generated/prisma/client";

export async function listCrew(
  db: PrismaClient,
  companyId: number,
  requestId: number,
) {
  const selectedCrew = await db.otSelection.findMany({
    orderBy: [
      { user: { lastName: "asc" } },
      { user: { firstName: "asc" } },
      { id: "asc" },
    ],
    where: {
      companyId,
      requestId,
      user: {
        status: "ACTIVE",
      },
    },
    select: {
      updatedAt: true,
      hoursGranted: true,
      user: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
        },
      },
    },
  });

  return selectedCrew;
}
