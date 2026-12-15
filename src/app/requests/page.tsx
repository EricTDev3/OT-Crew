import { Suspense } from "react";
import { requireUser } from "../../lib/require-user";
import { redirect } from "next/navigation";
import { decideLanding } from "../../lib/landingPage";
import EmptyRequests from "./empty-requests";
import EmployeeTabBar from "./employee-tab-bar";
import RequestCards from "./request-cards";
import { usersDepartmentCompany } from "../../lib/users-department-company";
import { listMyRequests } from "../../lib/listMyRequests";
import { getCompanyTimeZone } from "../../lib/company";
import { prisma } from "../../lib/prisma";

async function RequestContent() {
  const signedInUser = await requireUser();
  const landingPage = decideLanding(signedInUser.role);

  // This page is the employee home. Anyone whose landing is somewhere else
  // (an admin or lead) is sent there, and an employee's own landing is this
  // page, so there is no loop.
  if (landingPage.to !== "/requests") redirect(landingPage.to);

  // All three read only from the signed-in user, never the URL or a form.
  const [details, requests, timeZone] = await Promise.all([
    usersDepartmentCompany(prisma, signedInUser.companyId, signedInUser.id),
    listMyRequests(
      prisma,
      signedInUser.companyId,
      signedInUser.id,
      new Date(),
    ),
    getCompanyTimeZone(prisma, signedInUser.companyId),
  ]);

  // Should not happen after requireUser. Never fall back to a default zone: a
  // wrong one would shift every start time by hours.
  if (timeZone === null) {
    console.error("No time zone for company", signedInUser.companyId);

    return (
      <p className="text-sm text-red-700">
        Something went wrong. Please try again later.
      </p>
    );
  }

  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight text-slate-900">
        Overtime
      </h1>
      {details && (
        <p className="mt-1 text-sm text-slate-700">
          {[
            details.company.name,
            details.memberships.map((m) => m.department.name).join(", "),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
      <div className="mt-6">
        {requests.length === 0 ? (
          <EmptyRequests />
        ) : (
          <RequestCards requests={requests} timeZone={timeZone} />
        )}
      </div>
    </>
  );
}

export default function RequestPage() {
  return (
    <main className="flex-1 bg-gray-100 px-4 pb-24 pt-8">
      <div className="mx-auto w-full max-w-md">
        <Suspense fallback={<p>Loading...</p>}>
          <RequestContent />
        </Suspense>
      </div>
      <EmployeeTabBar />
    </main>
  );
}
