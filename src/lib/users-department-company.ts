import type { PrismaClient } from "../generated/prisma/client";

export async function usersDepartmentCompany(
  db: PrismaClient,
  companyId: number,
  userId: number,
) {
  const user = await db.user.findFirst({
    where: {
      companyId,
      id: userId,
    },
    select: {
      company: { select: { name: true } },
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

  return user;
}
