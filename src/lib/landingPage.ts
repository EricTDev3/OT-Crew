import type { UserRole } from "../generated/prisma/client";

type LandingPageDecision =
  | { kind: "redirect"; to: "/ot-requests" }
  | { kind: "redirect"; to: "/requests" };

export function decideLanding(role: UserRole): LandingPageDecision {
  if (role === "ADMIN" || role === "LEAD")
    return { kind: "redirect", to: "/ot-requests" };
  if (role === "EMPLOYEE") return { kind: "redirect", to: "/requests" };

  // If a role is added to UserRole, this line stops compiling until
  // someone decides where that role lands.
  const unhandled: never = role;
  throw new Error(`No landing decided for role: ${unhandled}`);
}
