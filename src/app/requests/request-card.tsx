"use client";

import { useActionState, useState } from "react";
import { answerRequest } from "./actions";
import type { DepartmentFormState } from "@/app/departments/actions";

// One request card from the Employee canvas (screen 3, "Open requests").
// The date and time arrive as ready-made text, formatted on the server in the
// company's time zone, so the card never guesses a zone in the browser.
export type RequestCardData = {
  id: number;
  department: string;
  dateLabel: string;
  startLabel: string;
  hours: number;
  description: string;
  // null means no answer yet (Waiting).
  answer: "AVAILABLE" | "DECLINE" | null;
};

const button =
  "min-h-11 rounded-lg border border-[#14213d] bg-white px-4 text-[15px] font-semibold text-[#14213d] disabled:cursor-not-allowed disabled:opacity-60";
const primary =
  "min-h-11 rounded-lg border border-[#0f766e] bg-[#0f766e] px-4 text-[15px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60";

export default function RequestCard({ request }: { request: RequestCardData }) {
  // An answered card shows its answer and a Change response button. This flag
  // is true while the person is changing it.
  const [changing, setChanging] = useState(false);

  // answerRequest returns null on success, and null is also the starting
  // state, so the wrapper leaves change mode when it sees null (the same
  // pattern as RenameForm). The page refreshes with the new answer.
  async function submit(
    prevState: DepartmentFormState,
    formData: FormData,
  ): Promise<DepartmentFormState> {
    const result = await answerRequest(prevState, formData);

    if (result === null) setChanging(false);

    return result;
  }

  const [state, formAction, pending] = useActionState(submit, null);

  const showButtons = request.answer === null || changing;

  return (
    <article className="rounded-xl border border-[#d9dde3] bg-white p-4">
      <span className="inline-block rounded-full bg-[#e3f2f0] px-2 py-0.5 text-xs font-semibold text-[#0b5f58]">
        {request.department}
      </span>
      <h2 className="mt-2 text-lg font-bold text-[#14213d]">
        {request.dateLabel}
      </h2>
      <p className="mt-0.5 text-sm text-slate-600">
        Starts {request.startLabel} · {request.hours}{" "}
        {request.hours === 1 ? "hour" : "hours"}
      </p>
      <p className="mt-2 text-[15px] leading-relaxed text-[#14213d]">
        {request.description}
      </p>

      {!showButtons && (
        <div className="mt-3">
          <p className="text-sm font-semibold text-[#0b5f58]">
            {request.answer === "AVAILABLE"
              ? "You're available. Waiting to hear back."
              : "You declined."}
          </p>
          <button
            type="button"
            onClick={() => setChanging(true)}
            className={`${button} mt-2.5 w-full`}
          >
            Change response
          </button>
        </div>
      )}

      {showButtons && (
        <form action={formAction} className="mt-3.5 flex flex-col gap-2">
          <input type="hidden" name="requestId" value={request.id} />
          {/* The button that was pressed sends its name and value, so the
              action reads which answer it was. */}
          <button
            type="submit"
            name="answer"
            value="AVAILABLE"
            disabled={pending}
            className={primary}
          >
            I&apos;m available
          </button>
          <button
            type="submit"
            name="answer"
            value="DECLINE"
            disabled={pending}
            className={button}
          >
            Decline
          </button>
          {changing && (
            <button
              type="button"
              onClick={() => setChanging(false)}
              disabled={pending}
              className="min-h-11 text-[15px] font-semibold text-slate-600"
            >
              Cancel
            </button>
          )}
          {state && (
            <p role="alert" className="text-sm text-red-700">
              {state.message}
            </p>
          )}
        </form>
      )}
    </article>
  );
}
