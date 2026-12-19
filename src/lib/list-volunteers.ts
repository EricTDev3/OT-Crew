import { type PrismaClient } from "../generated/prisma/client";

export async function listVolunteers(
  db: PrismaClient,
  companyId: number,
  requestId: number,
) {
  const volunteers = await db.otResponse.findMany({
    orderBy: [
      { user: { lastName: "asc" } },
      { user: { firstName: "asc" } },
      { id: "asc" },
    ],
    where: {
      companyId,
      requestId,
      answer: "AVAILABLE",
      user: {
        status: "ACTIVE",
      },
    },
    select: {
      updatedAt: true,
      user: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
        },
      },
    },
  });
  return volunteers;
}
