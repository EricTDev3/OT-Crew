import type { UserRole } from "../generated/prisma/client";

export type OtRequestChangeDecision =
  | { kind: "allowed" }
  | { kind: "forbidden" };

// Who may post an OT request. An allow-list: only ADMIN, so a role added to
// UserRole later is refused until someone decides otherwise.
export function decideOtRequestChange(role: UserRole): OtRequestChangeDecision {
  if (role === "ADMIN") return { kind: "allowed" };

  return { kind: "forbidden" };
}
