import type { OtAnswer } from "../generated/prisma/client";

export type RequestStatus =
  | { kind: "selected"; hoursGranted: number }
  | { kind: "not-selected" }
  | { kind: "closed" }
  | { kind: "waiting" }
  | { kind: "declined" }
  | { kind: "unanswered" };

// What an employee's card says about their own request. Whether they can still
// act is a separate question: a closed card has no buttons, whatever this says.
export function decideRequestStatus(
  answer: OtAnswer | null,
  hoursGranted: number | null,
  closed: boolean,
): RequestStatus {
  // The order matters: the first match wins.
  if (hoursGranted !== null) return { kind: "selected", hoursGranted };

  if (closed) {
    // Only "Available" was in the running. listMyRequests hides the other
    // closed requests, so "closed" is a fallback that should not be seen.
    return answer === "AVAILABLE"
      ? { kind: "not-selected" }
      : { kind: "closed" };
  }

  if (answer === "AVAILABLE") return { kind: "waiting" };
  if (answer === "DECLINE") return { kind: "declined" };
  return { kind: "unanswered" };
}
