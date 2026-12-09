"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/require-user";
import { decideOtRequestChange } from "@/lib/ot-request-permission";
import { otRequestForm } from "@/lib/schemas";
import { getCompanyTimeZone } from "@/lib/company";
import { startsAtFromWallClock } from "@/lib/start-time";
import { isRequestClosed } from "@/lib/request-closed";
import { createOtRequest } from "@/lib/ot-request";
import { prisma } from "@/lib/prisma";
import type { DepartmentFormState } from "@/app/departments/actions";

export default async function createRequest(
  _prevState: DepartmentFormState,
  formData: FormData,
): Promise<DepartmentFormState> {
  const user = await requireUser();
  const OtChangeDecision = decideOtRequestChange(user.role);

  if (OtChangeDecision.kind === "forbidden") return { message: "forbidden" };

  // Only what the form sends. The company and the creator come from user.
  const parsed = otRequestForm.safeParse({
    departmentId: formData.get("departmentId"),
    date: formData.get("date"),
    time: formData.get("time"),
    hours: formData.get("hours"),
    personnelNeeded: formData.get("personnelNeeded"),
    description: formData.get("description"),
  });

  if (!parsed.success) {
    return { message: "Please check the form. Some values are not valid." };
  }

  const timeZone = await getCompanyTimeZone(prisma, user.companyId);

  if (!timeZone) {
    // Should not happen after requireUser. No default zone: a wrong one
    // would shift every start time by hours.
    console.error("createRequest: no time zone for company", user.companyId);
    return { message: "Couldn't post the request. Please try again later." };
  }

  const start = startsAtFromWallClock(
    parsed.data.date,
    parsed.data.time,
    timeZone,
  );

  if (start.kind === "invalid") {
    return { message: "That date or time isn't valid." };
  }

  // Reuse the one definition of "closed": a request that would start now or
  // in the past would be closed the moment it is posted.
  if (
    isRequestClosed({ startsAt: start.startsAt, closedAt: null }, new Date())
  ) {
    return { message: "The start time must be in the future." };
  }

  const result = await createOtRequest(prisma, user.companyId, user.id, {
    departmentId: parsed.data.departmentId,
    startsAt: start.startsAt,
    hours: parsed.data.hours,
    personnelNeeded: parsed.data.personnelNeeded,
    description: parsed.data.description,
  });

  // Covers a missing id, another company's department, and a deleted one.
  if (result.kind === "invalid-department") {
    return { message: "Choose a department from the list." };
  }

  revalidatePath("/ot-requests");

  return null;
}
