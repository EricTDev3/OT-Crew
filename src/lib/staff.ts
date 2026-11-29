import type { PrismaClient } from "../generated/prisma/client";

export async function listStaff(db: PrismaClient, companyId: number) {
  const staff = await db.user.findMany({
    orderBy: [{ lastName: "asc" }, { id: "asc" }],
    where: {
      companyId,
      status: { in: ["ACTIVE", "INVITED"] },
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      role: true,
      status: true,
      memberships: {
        orderBy: { department: { name: "asc" } },
        where: { department: { deletedAt: null } },
        select: {
          department: {
            select: { name: true },
          },
        },
      },
    },
  });

  return staff;
}
