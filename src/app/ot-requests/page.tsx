import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/require-user";
import { decideOtRequestChange } from "@/lib/ot-request-permission";
import { listOtRequests } from "@/lib/ot-request-list";
import { getCompanyTimeZone } from "@/lib/company";
import { prisma } from "@/lib/prisma";
import RequestList from "./request-list";

async function RequestsContent() {
  const user = await requireUser();

  // A courtesy check so an employee does not see the admin list. Employees
  // have their own page at /requests.
  if (decideOtRequestChange(user.role).kind === "forbidden") {
    redirect("/dashboard");
  }

  // Both come from user.companyId only, never from the URL or a form.
  const [requests, timeZone] = await Promise.all([
    listOtRequests(prisma, user.companyId),
    getCompanyTimeZone(prisma, user.companyId),
  ]);

  if (!timeZone) {
    // Should not happen after requireUser. No default zone: a wrong one
    // would show the wrong day on every row.
    console.error("OT requests: no time zone for company", user.companyId);
    return (
      <p className="text-red-700">
        Couldn&apos;t load the requests. Please try again later.
      </p>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          OT requests
        </h1>
        <Link
          href="/ot-requests/new"
          className="rounded-lg bg-teal-700 px-5 py-3 font-semibold text-white"
        >
          New request
        </Link>
      </div>

      <div className="mt-8">
        <RequestList requests={requests} timeZone={timeZone} now={new Date()} />
      </div>
    </>
  );
}

export default function OtRequestsPage() {
  return (
    <main className="flex-1 bg-gray-100 px-4 py-10">
      <div className="mx-auto w-full max-w-5xl">
        <Suspense fallback={<p>Loading...</p>}>
          <RequestsContent />
        </Suspense>
      </div>
    </main>
  );
}
