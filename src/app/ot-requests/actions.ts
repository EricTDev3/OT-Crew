"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/require-user";
import { decideOtRequestChange } from "@/lib/ot-request-permission";
import {
  crewRemovalForm,
  crewSelectionForm,
  otRequestForm,
} from "@/lib/schemas";
import { getCompanyTimeZone } from "@/lib/company";
import { startsAtFromWallClock } from "@/lib/start-time";
import { isRequestClosed } from "@/lib/request-closed";
import { createOtRequest } from "@/lib/ot-request";
import { crewSelection } from "@/lib/crew-selection";
import { decideCrewSelectionChange } from "@/lib/crew-selection-permission";
import { prisma } from "@/lib/prisma";
import type { DepartmentFormState } from "@/app/departments/actions";
import { removeCrewMember } from "@/lib/remove-crew-member";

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

export async function selectCrewMember(
  _prevState: DepartmentFormState,
  formData: FormData,
): Promise<DepartmentFormState> {
  const user = await requireUser();

  if (decideCrewSelectionChange(user.role).kind === "forbidden")
    return { message: "forbidden" };

  const parsed = crewSelectionForm.safeParse({
    requestId: formData.get("requestId"),
    hoursGranted: formData.get("hoursGranted"),
    userId: formData.get("userId"),
  });

  if (!parsed.success) return { message: "Invalid input" };

  const selection = await crewSelection(
    prisma,
    user.companyId,
    user.id,
    parsed.data.requestId,
    parsed.data.userId,
    parsed.data.hoursGranted,
    new Date(),
  );

  // not-found covers a missing request, another company's, and a deleted
  // department, so the message does not say which.
  if (selection.kind === "not-found") {
    return { message: "That request could not be found." };
  }
  if (selection.kind === "closed") {
    return { message: "This request is closed." };
  }
  if (selection.kind === "hours-too-high") {
    return { message: "Hours granted can't be more than the request's hours." };
  }
  if (selection.kind === "not-available") {
    return { message: "That person has not answered Available." };
  }
  if (selection.kind === "already-selected") {
    return { message: "That person is already on the crew." };
  }

  // Only "saved" is left. Redraw the detail page so the row shows Selected.
  revalidatePath(`/ot-requests/${parsed.data.requestId}`);

  return null;
}

export async function removeFromCrew(
  _prevState: DepartmentFormState,
  formData: FormData,
): Promise<DepartmentFormState> {
  const user = await requireUser();

  // Removing is part of managing the crew, so it follows the same rule.
  if (decideCrewSelectionChange(user.role).kind === "forbidden")
    return { message: "forbidden" };

  // userId is the person being removed, not the admin.
  const parsed = crewRemovalForm.safeParse({
    requestId: formData.get("requestId"),
    userId: formData.get("userId"),
  });

  if (!parsed.success) return { message: "Invalid input" };

  const removal = await removeCrewMember(
    prisma,
    user.companyId,
    parsed.data.requestId,
    parsed.data.userId,
    new Date(),
  );

  // not-found covers a missing request, another company's, and a deleted
  // department, so the message does not say which.
  if (removal.kind === "not-found") {
    return { message: "That request could not be found." };
  }
  if (removal.kind === "closed") {
    return { message: "This request is closed." };
  }
  if (removal.kind === "not-selected") {
    return { message: "That person isn't on the crew." };
  }

  // Only "removed" is left. Redraw the detail page so the row shows Select.
  revalidatePath(`/ot-requests/${parsed.data.requestId}`);

  return null;
}
