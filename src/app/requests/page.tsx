import { Suspense } from "react";
import { requireUser } from "../../lib/require-user";
import { redirect } from "next/navigation";
import { decideLanding } from "../../lib/landingPage";
import EmptyRequests from "./empty-requests";
import EmployeeTabBar from "./employee-tab-bar";

async function RequestContent() {
  const signedInUser = await requireUser();
  const landingPage = decideLanding(signedInUser.role);

  if (landingPage.kind === "stay") redirect("/dashboard");

  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight text-slate-900">
        Overtime
      </h1>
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
