"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/require-user";
import { decideOtResponseChange } from "@/lib/ot-response-permission";
import { otResponseForm } from "@/lib/schemas";
import { answerOtRequest } from "@/lib/ot-response";
import { prisma } from "@/lib/prisma";
import type { DepartmentFormState } from "@/app/departments/actions";

// The employee's Available or Decline button. A Server Action is a public
// endpoint, so everything is checked here, whatever the page showed.
export async function answerRequest(
  _prevState: DepartmentFormState,
  formData: FormData,
): Promise<DepartmentFormState> {
  const user = await requireUser();

  const decision = decideOtResponseChange(user.role);

  if (decision.kind === "forbidden") return { message: "forbidden" };

  // Only what the form sends. The person and the company come from user.
  const parsed = otResponseForm.safeParse({
    requestId: formData.get("requestId"),
    answer: formData.get("answer"),
  });

  if (!parsed.success) {
    return { message: "Couldn't save your answer. Please try again." };
  }

  const result = await answerOtRequest(
    prisma,
    user.companyId,
    user.id,
    parsed.data.requestId,
    parsed.data.answer,
    new Date(),
  );

  // Covers a missing request, another company's, a deleted department, and a
  // department the person is not in. One message, so it does not say which.
  if (result.kind === "not-found") {
    return { message: "That request isn't available." };
  }

  if (result.kind === "closed") {
    return { message: "This request is closed." };
  }

  revalidatePath("/requests");

  return null;
}
