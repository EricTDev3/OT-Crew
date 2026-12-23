import Link from "next/link";
import type { listOtRequests } from "@/lib/ot-request-list";
import { isRequestClosed } from "@/lib/request-closed";

// The row type comes straight from listOtRequests, so the table and the
// query cannot drift apart.
type Request = Awaited<ReturnType<typeof listOtRequests>>[number];

type Props = {
  requests: Request[];
  // The company's IANA zone. startsAt is one moment (UTC in the database),
  // so the day shown depends on the zone it is read in.
  timeZone: string;
  // One clock value for every row, so the whole table agrees on "closed".
  now: Date;
};

function StatusChip({ closed }: { closed: boolean }) {
  if (closed) {
    return (
      <span className="inline-block rounded-full bg-gray-200 px-2 py-0.5 text-xs font-semibold text-slate-700">
        Closed
      </span>
    );
  }

  return (
    <span className="inline-block rounded-full bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-800">
      Open
    </span>
  );
}

export default function RequestList({ requests, timeZone, now }: Props) {
  // The server runs in UTC, so the zone must be passed in. Without it a 10 PM
  // start in New York would show as the next day.
  const dateFormat = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone,
  });

  if (requests.length === 0) {
    return (
      <section className="rounded-2xl border border-gray-200 bg-white p-6">
        <p className="text-slate-600">
          No OT requests yet. Post your first one with New request.
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-6">
      {/* Wide tables scroll inside this box on a phone. */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[48rem] table-fixed text-left">
          <thead>
            <tr className="border-b border-gray-200 text-sm font-semibold text-slate-600">
              <th className="w-[14%] pb-3 pr-4">Date</th>
              <th className="w-[16%] pb-3 pr-4">Department</th>
              <th className="w-[26%] pb-3 pr-4">Request</th>
              <th className="w-[14%] pb-3 pr-4">Selected</th>
              <th className="w-[10%] pb-3 pr-4">Hours</th>
              <th className="w-[12%] pb-3 pr-4">Status</th>
              <th className="w-[8%] pb-3">
                <span className="sr-only">View</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {requests.map((request) => (
              <tr key={request.id} className="border-b border-gray-100">
                <td className="py-3 pr-4 text-slate-900">
                  {dateFormat.format(request.startsAt)}
                </td>
                <td className="py-3 pr-4 text-slate-900">
                  {request.department.name}
                  {request.department.deletedAt && (
                    <span className="ml-1 text-sm text-slate-600">
                      (deleted)
                    </span>
                  )}
                </td>
                <td className="py-3 pr-4 font-semibold text-slate-900">
                  {/* The description stands in for a title. The table is
                      table-fixed with a width on each header, so the columns
                      keep set proportions (as in the design) and no gap
                      opens up. truncate adds the "..." only when the text
                      overflows its column, and the full text is in title.
                      The table's min-w makes a phone scroll sideways in its
                      box instead of squeezing the columns. */}
                  <div className="truncate" title={request.description}>
                    {request.description}
                  </div>
                </td>
                <td className="py-3 pr-4 text-slate-900">
                  {request.personnelNeeded} needed
                </td>
                <td className="py-3 pr-4 text-slate-900">
                  {request.hours} hrs
                </td>
                <td className="py-3 pr-4">
                  <StatusChip closed={isRequestClosed(request, now)} />
                </td>
                <td className="py-3">
                  <Link
                    href={`/ot-requests/${request.id}`}
                    className="font-semibold text-teal-800 underline"
                  >
                    View
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
