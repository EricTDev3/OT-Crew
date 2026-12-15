import RequestCard from "./request-card";
import type { listMyRequests } from "../../lib/listMyRequests";

// The list of cards on /requests. A server component: it turns each start
// moment into text in the company's time zone (the server runs in UTC, so a
// late start would show as the next day otherwise), then hands plain data to
// the client cards. Its row type comes from listMyRequests's return type.
type Row = Awaited<ReturnType<typeof listMyRequests>>[number];

export default function RequestCards({
  requests,
  timeZone,
}: {
  requests: Row[];
  timeZone: string;
}) {
  const dateFormat = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const timeFormat = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  });

  return (
    <div className="flex flex-col gap-3">
      {requests.map((request) => (
        <RequestCard
          key={request.id}
          request={{
            id: request.id,
            department: request.department.name,
            dateLabel: dateFormat.format(request.startsAt),
            startLabel: timeFormat.format(request.startsAt),
            hours: request.hours,
            description: request.description,
            // responses holds only this person's answer, so at most one row.
            answer: request.responses[0]?.answer ?? null,
          }}
        />
      ))}
    </div>
  );
}
