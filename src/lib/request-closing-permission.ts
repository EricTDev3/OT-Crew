import type { UserRole } from "../generated/prisma/client";

export type RequestClosingChangeDecision =
  | { kind: "allowed" }
  | { kind: "forbidden" };

export function decideRequestClosingChange(
  role: UserRole,
): RequestClosingChangeDecision {
  if (role === "ADMIN") return { kind: "allowed" };

  return { kind: "forbidden" };
}
