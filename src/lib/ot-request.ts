import { type OtRequest, type PrismaClient } from "../generated/prisma/client";

export type CreateOTRequestResult =
  | { kind: "created"; request: OtRequest }
  | { kind: "invalid-department" };

// startsAt is already one moment: the action builds it with
// startsAtFromWallClock and checks it is in the future before calling.
export type OTRequestFormInput = {
  departmentId: number;
  startsAt: Date;
  hours: number;
  personnelNeeded: number;
  description: string;
};

export async function createOtRequest(
  db: PrismaClient,
  companyId: number,
  createdById: number,
  input: OTRequestFormInput,
): Promise<CreateOTRequestResult> {
  const department = await db.department.findFirst({
    where: {
      companyId,
      id: input.departmentId,
      deletedAt: null,
    },
  });

  if (!department) return { kind: "invalid-department" };

  const request = await db.otRequest.create({
    data: {
      companyId,
      createdById,
      departmentId: input.departmentId,
      startsAt: input.startsAt,
      hours: input.hours,
      personnelNeeded: input.personnelNeeded,
      description: input.description,
    },
  });

  return { kind: "created", request };
}
