"use client";

import { useActionState } from "react";
import { selectCrewMember } from "../actions";

type Props = {
  requestId: number;
  userId: number;
  name: string;
  // The request's hours: the most that can be granted (crewSelection checks
  // it again on the server).
  maxHours: number;
  // null means not selected yet.
  grantedHours: number | null;
  // Closed request or deleted department. A courtesy only: crewSelection
  // refuses both.
  locked: boolean;
};

export default function VolunteerRow({
  requestId,
  userId,
  name,
  maxHours,
  grantedHours,
  locked,
}: Props) {
  // state is { message } after a refusal, and null at the start and after a
  // success. On success the action revalidates the page, so this row is drawn
  // again with grantedHours set and the form disappears.
  const [state, formAction, pending] = useActionState(selectCrewMember, null);

  return (
    <li className="flex flex-wrap items-center gap-3 border-t border-gray-200 py-3 first:border-t-0">
      <span className="min-w-40 flex-[1.4] text-[15px] font-semibold text-slate-900">
        {name}
      </span>
      <span className="min-w-24 flex-1 text-[15px] font-semibold text-teal-800">
        Available
      </span>

      <div className="min-w-60 flex-[1.6]">
        {grantedHours !== null ? (
          <span className="rounded-full bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-800">
            Selected · {grantedHours} {grantedHours === 1 ? "hr" : "hrs"}
          </span>
        ) : (
          <form action={formAction} className="flex items-center gap-2">
            {/* These two say WHICH request and WHICH person. The company and
                the admin doing the selecting come from the signed-in user on
                the server, never from this form. */}
            <input type="hidden" name="requestId" value={requestId} />
            <input type="hidden" name="userId" value={userId} />
            <label htmlFor={`hours-${userId}`} className="sr-only">
              Hours to grant {name}
            </label>
            <input
              id={`hours-${userId}`}
              name="hoursGranted"
              type="number"
              inputMode="numeric"
              min={1}
              max={maxHours}
              step={1}
              defaultValue={maxHours}
              required
              disabled={locked || pending}
              className="min-h-11 w-20 rounded-lg border border-slate-400 bg-white px-3 text-[15px] text-slate-900 disabled:opacity-50"
            />
            <span className="text-sm text-slate-600">hrs</span>
            <button
              type="submit"
              disabled={locked || pending}
              className="min-h-11 rounded-lg border border-teal-700 bg-teal-700 px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? "Selecting..." : "Select"}
            </button>
          </form>
        )}
        <p aria-live="polite" className="mt-1 text-sm text-red-700">
          {state?.message}
        </p>
      </div>
    </li>
  );
}
