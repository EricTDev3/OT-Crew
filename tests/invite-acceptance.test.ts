import { expect, test, describe } from "vitest";
import {
  decideInviteAcceptance,
  type InviteInput,
} from "../src/lib/invite-acceptance";

describe("decideInviteAcceptance", () => {
  // The Clerk user who is signing in right now.
  const callerId = "user_new";

  const validInput: InviteInput = {
    id: 1,
    clerkUserId: null,
    status: "INVITED",
  };

  test("Should link clerkUserId to invited user row", () => {
    const result = decideInviteAcceptance(validInput, true, callerId);

    expect(result).toEqual({ kind: "invited", id: 1 });
  });

  test("Goes to setup when there is no row for the email", () => {
    const result = decideInviteAcceptance(null, true, callerId);

    expect(result).toEqual({ kind: "no-invite", to: "/setup-company" });
  });

  test("Refuses when the email is not verified", () => {
    const result = decideInviteAcceptance(validInput, false, callerId);

    expect(result).toEqual({ kind: "refuse", to: "/no-access" });
  });

  test("Refuses when the row already has a different clerkUserId", () => {
    const result = decideInviteAcceptance(
      { ...validInput, clerkUserId: "user_other" },
      true,
      callerId,
    );

    expect(result).toEqual({ kind: "refuse", to: "/no-access" });
  });

  test("Refuses a REMOVED row", () => {
    const result = decideInviteAcceptance(
      { ...validInput, status: "REMOVED" },
      true,
      callerId,
    );

    expect(result).toEqual({ kind: "refuse", to: "/no-access" });
  });

  test("Refuses an ACTIVE row that has no clerkUserId", () => {
    const result = decideInviteAcceptance(
      { ...validInput, status: "ACTIVE" },
      true,
      callerId,
    );

    expect(result).toEqual({ kind: "refuse", to: "/no-access" });
  });

  // A repeat call: the same person was linked a moment ago, for example by an
  // overlapping render. That is not a refusal.
  describe("a row already linked to the person signing in", () => {
    const linkedToCaller: InviteInput = {
      ...validInput,
      status: "ACTIVE",
      clerkUserId: callerId,
    };

    test("Treats it as already accepted", () => {
      const result = decideInviteAcceptance(linkedToCaller, true, callerId);

      expect(result).toEqual({ kind: "already-accepted" });
    });

    test("Refuses it when the email is not verified", () => {
      const result = decideInviteAcceptance(linkedToCaller, false, callerId);

      expect(result).toEqual({ kind: "refuse", to: "/no-access" });
    });

    test("Refuses it when the row is linked to someone else", () => {
      const result = decideInviteAcceptance(
        { ...linkedToCaller, clerkUserId: "user_other" },
        true,
        callerId,
      );

      expect(result).toEqual({ kind: "refuse", to: "/no-access" });
    });

    test("Refuses it when the row is REMOVED, even with the same id", () => {
      const result = decideInviteAcceptance(
        { ...linkedToCaller, status: "REMOVED" },
        true,
        callerId,
      );

      expect(result).toEqual({ kind: "refuse", to: "/no-access" });
    });

    test("Refuses it when the row is still INVITED, even with the same id", () => {
      const result = decideInviteAcceptance(
        { ...linkedToCaller, status: "INVITED" },
        true,
        callerId,
      );

      expect(result).toEqual({ kind: "refuse", to: "/no-access" });
    });
  });
});
