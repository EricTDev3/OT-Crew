import type { UserRole } from "../generated/prisma/client";

export type OtResponseChangeDecision =
  | { kind: "allowed" }
  | { kind: "forbidden" };

// Who may answer an OT request (Available or Decline). An allow-list: only
// EMPLOYEE, so a role added to UserRole later is refused until someone decides
// otherwise. ADMIN is refused because admins post and select; LEAD is refused
// because leads cannot volunteer for overtime (build guide).
export function decideOtResponseChange(
  role: UserRole,
): OtResponseChangeDecision {
  if (role === "EMPLOYEE") return { kind: "allowed" };

  return { kind: "forbidden" };
}
