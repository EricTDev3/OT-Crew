import type { UserRole } from "../generated/prisma/client";

export type CrewSelectionChangeDecision =
  | { kind: "allowed" }
  | { kind: "forbidden" };

// Who may select a request's crew. An allow-list: only ADMIN, so a role added
// to UserRole later is refused until someone decides otherwise. LEAD is refused
// for now: a lead may select only for their own departments, and a role alone
// cannot say that, so widen this together with the department check.
export function decideCrewSelectionChange(
  role: UserRole,
): CrewSelectionChangeDecision {
  if (role === "ADMIN") return { kind: "allowed" };

  return { kind: "forbidden" };
}
