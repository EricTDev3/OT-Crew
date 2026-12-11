import { Suspense } from "react";
import { requireUser } from "../../lib/require-user";
import { redirect } from "next/navigation";
import { decideLanding } from "../../lib/landingPage";
import EmptyRequests from "./empty-requests";
import EmployeeTabBar from "./employee-tab-bar";
import { usersDepartmentCompany } from "../../lib/users-department-company";
import { prisma } from "../../lib/prisma";

async function RequestContent() {
  const signedInUser = await requireUser();
  const landingPage = decideLanding(signedInUser.role);

  // This page is the employee home. Anyone whose landing is somewhere else
  // (an admin or lead) is sent there, and an employee's own landing is this
  // page, so there is no loop.
  if (landingPage.to !== "/requests") redirect(landingPage.to);

  const details = await usersDepartmentCompany(
    prisma,
    signedInUser.companyId,
    signedInUser.id,
  );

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
        <EmptyRequests />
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
