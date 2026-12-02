import type { listStaff } from "@/lib/staff";

// The row type comes straight from listStaff, so the list and the query
// cannot drift apart.
type Person = Awaited<ReturnType<typeof listStaff>>[number];

const roleLabel = {
  ADMIN: "Admin",
  EMPLOYEE: "Employee",
  LEAD: "Lead",
} as const;

function StatusChip({ status }: { status: Person["status"] }) {
  // The query only returns ACTIVE and INVITED, so anything else is shown
  // plainly rather than guessed at.
  if (status === "ACTIVE") {
    return (
      <span className="inline-block rounded-full bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-800">
        Active
      </span>
    );
  }

  if (status === "INVITED") {
    return (
      <span className="inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
        Invite sent
      </span>
    );
  }

  return <span className="text-xs text-slate-600">{status}</span>;
}

export default function TeamList({ people }: { people: Person[] }) {
  const onlyAdmin = people.length === 1;

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-6">
      {/* Wide tables scroll inside this box on a phone. */}
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-gray-200 text-sm font-semibold text-slate-600">
              <th className="pb-3 pr-4">Name</th>
              <th className="pb-3 pr-4">Email</th>
              <th className="pb-3 pr-4">Role</th>
              <th className="pb-3 pr-4">Departments</th>
              <th className="pb-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {people.map((person) => (
              <tr key={person.id} className="border-b border-gray-100">
                <td className="py-3 pr-4 font-semibold text-slate-900">
                  {person.firstName} {person.lastName}
                </td>
                <td className="py-3 pr-4 text-slate-600">{person.email}</td>
                <td className="py-3 pr-4 text-slate-900">
                  {roleLabel[person.role]}
                </td>
                <td className="py-3 pr-4">
                  <div className="flex flex-wrap gap-1">
                    {person.memberships.map((membership) => (
                      <span
                        key={membership.department.name}
                        className="inline-block rounded-full bg-gray-200 px-2 py-0.5 text-xs font-semibold text-slate-700"
                      >
                        {membership.department.name}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="py-3">
                  <StatusChip status={person.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {onlyAdmin && (
        <p className="mt-4 text-slate-600">
          It&apos;s just you so far. Invite your first employee.
        </p>
      )}
    </section>
  );
}
