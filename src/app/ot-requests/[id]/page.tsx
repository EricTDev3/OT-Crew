import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/require-user";
import { decideCrewSelectionChange } from "@/lib/crew-selection-permission";
import { getOtRequest } from "@/lib/get-ot-request";
import { listVolunteers } from "@/lib/list-volunteers";
import { listCrew } from "@/lib/list-crew";
import { getCompanyTimeZone } from "@/lib/company";
import { isRequestClosed } from "@/lib/request-closed";
import { prisma } from "@/lib/prisma";
import VolunteerRow from "./volunteer-row";

// Same look as the design's .btn. Nothing is wired behind Edit, Close, or
// Reopen yet (Step 5), so each is disabled and says why in its title.
const buttonClass =
  "min-h-11 rounded-lg border border-slate-900 bg-white px-5 text-[15px] font-semibold text-slate-900 disabled:cursor-not-allowed disabled:opacity-50";
const primaryButtonClass =
  "min-h-11 rounded-lg border border-teal-700 bg-teal-700 px-5 text-[15px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50";
const step5Hint = "Coming in Step 5";

// Digits only, no leading zero, and short enough to fit the Int column. Anything
// else (abc, 1.5, -1, 1e3, 0) is treated like a missing request.
function parseRequestId(raw: string): number | null {
  if (!/^[1-9]\d{0,9}$/.test(raw)) return null;
  const id = Number(raw);
  return id <= 2_147_483_647 ? id : null;
}

async function RequestDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  // params is a Promise and is runtime data, so it is read inside Suspense.
  const { id: rawId } = await params;
  const user = await requireUser();

  // A courtesy check so an employee does not see the admin screen. The real
  // protection is the same rule inside the selectCrewMember action.
  if (decideCrewSelectionChange(user.role).kind === "forbidden") {
    redirect("/dashboard");
  }

  const requestId = parseRequestId(rawId);
  if (requestId === null) notFound();

  // All four come from user.companyId only, never from the URL or a form.
  // The URL supplies only which request.
  const [request, volunteers, crew, timeZone] = await Promise.all([
    getOtRequest(prisma, user.companyId, requestId),
    listVolunteers(prisma, user.companyId, requestId),
    listCrew(prisma, user.companyId, requestId),
    getCompanyTimeZone(prisma, user.companyId),
  ]);

  // A missing id and another company's request both land here.
  if (!request) notFound();

  if (!timeZone) {
    // Should not happen after requireUser. No default zone: a wrong one
    // would show the wrong day and time.
    console.error(
      "OT request detail: no time zone for company",
      user.companyId,
    );
    return (
      <p className="text-red-700">
        Couldn&apos;t load the request. Please try again later.
      </p>
    );
  }

  const now = new Date();
  const closed = isRequestClosed(request, now);
  // Past its start time a request can never be reopened (rule 25). Ignoring
  // closedAt asks only "has it started?".
  const started = isRequestClosed(
    { startsAt: request.startsAt, closedAt: null },
    now,
  );
  const departmentDeleted = request.department.deletedAt !== null;
  const locked = closed || departmentDeleted;

  // The server runs in UTC, so the zone must be passed in.
  const dateText = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone,
  }).format(request.startsAt);
  const timeText = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(request.startsAt);

  // userId -> hours granted, so each volunteer row knows if it is selected.
  const hoursByUser = new Map(crew.map((c) => [c.user.id, c.hoursGranted]));
  const title = `${request.department.name} · ${dateText}`;

  return (
    <>
      <p className="text-sm text-slate-600">
        <Link href="/ot-requests" className="underline">
          OT requests
        </Link>{" "}
        / {title}
      </p>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[26px] font-bold text-slate-900">
            {title}
            {departmentDeleted && (
              <span className="ml-2 text-base font-normal text-slate-600">
                (deleted)
              </span>
            )}
          </h1>
          {closed ? (
            <span className="rounded-full bg-gray-200 px-2 py-0.5 text-xs font-semibold text-slate-700">
              Closed
            </span>
          ) : (
            <span className="rounded-full bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-800">
              Open
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled
            title={step5Hint}
            className={buttonClass}
          >
            Edit request
          </button>
          {closed ? (
            <button
              type="button"
              disabled
              title={step5Hint}
              className={primaryButtonClass}
            >
              Reopen request
            </button>
          ) : (
            <button
              type="button"
              disabled
              title={step5Hint}
              className={buttonClass}
            >
              Close request
            </button>
          )}
        </div>
      </div>

      <p className="mt-1 text-sm text-slate-600">
        Starts {timeText} · {request.hours} hours · {request.personnelNeeded}{" "}
        personnel needed ·{" "}
        {started
          ? "Responses are locked. It has started, so it can't be reopened."
          : closed
            ? "Responses are locked. Reopening notifies the department, and it's available until the OT starts."
            : "Closing locks responses. You can reopen it until the OT starts."}
      </p>

      {closed && (
        <p className="mt-4 rounded-lg bg-gray-200 px-4 py-3 text-sm font-semibold text-slate-700">
          {started
            ? "This request has started, so its details and crew are locked."
            : "This request is closed, so its details are locked. Reopen it to change the crew or the request."}
        </p>
      )}
      {departmentDeleted && (
        <p className="mt-4 rounded-lg bg-amber-100 px-4 py-3 text-sm font-semibold text-amber-900">
          This request&apos;s department was deleted, so the crew is locked.
        </p>
      )}

      <div className="mt-5 flex flex-col gap-5">
        <section className="rounded-xl border border-gray-200 bg-white p-5">
          <h2 className="text-base font-bold text-slate-900">Assignment</h2>
          <p className="mt-2 whitespace-pre-wrap text-[15px] leading-6 text-slate-900">
            {request.description}
          </p>
        </section>

        <section className="rounded-xl border border-gray-200 bg-white p-5">
          <h2 className="text-base font-bold text-slate-900">
            Volunteers · {crew.length} selected of {request.personnelNeeded}{" "}
            needed
          </h2>

          {volunteers.length === 0 ? (
            <p className="mt-3 text-slate-600">
              No one has volunteered yet. Employees answer from their requests
              page.
            </p>
          ) : (
            <ul className="mt-3">
              {volunteers.map((v) => (
                <VolunteerRow
                  key={v.user.id}
                  requestId={request.id}
                  userId={v.user.id}
                  name={`${v.user.firstName} ${v.user.lastName}`}
                  maxHours={request.hours}
                  grantedHours={hoursByUser.get(v.user.id) ?? null}
                  locked={locked}
                />
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

export default function OtRequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <main className="flex-1 bg-gray-100 px-4 py-10">
      <div className="mx-auto w-full max-w-5xl">
        <Suspense fallback={<p>Loading...</p>}>
          <RequestDetailContent params={params} />
        </Suspense>
      </div>
    </main>
  );
}
