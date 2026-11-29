import { Suspense } from "react";
import InviteForm from "./invite-form";
import TeamList from "./team-list";
import { requireUser } from "../../lib/require-user";
import { decideInviteChange } from "../../lib/invite-permission";
import { listStaff } from "../../lib/staff";
import { listDepartments } from "../../lib/department";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";

async function TeamContent() {
  // TODO (Titan): the protection and the data.
  // 1. Get the signed-in user (requireUser).
  // 2. Ask decideInviteChange(user.role) and redirect a non-admin to
  //    /dashboard. This is a courtesy check; sendInvite is the real one.
  // 3. Load `staff` with listStaff and `departments` with listDepartments,
  //    both from user.companyId only. They don't depend on each other, so
  //    Promise.all can run them together.

  const signedInUser = await requireUser();
  const decideInvite = decideInviteChange(signedInUser.role);

  if (decideInvite.kind === "forbidden") redirect("/dashboard");

  const [staff, departments] = await Promise.all([
    listStaff(prisma, signedInUser.companyId),
    listDepartments(prisma, signedInUser.companyId),
  ]);

  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight text-slate-900">Team</h1>
      <p className="mt-2 text-base text-slate-600">
        Everyone in your company. Invited people appear here until they accept.
      </p>

      <div className="mt-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <TeamList people={staff} />
        <InviteForm departments={departments} />
      </div>
    </>
  );
}

export default function TeamPage() {
  return (
    <main className="flex-1 bg-gray-100 px-4 py-10">
      <div className="mx-auto w-full max-w-5xl">
        <Suspense fallback={<p>Loading...</p>}>
          <TeamContent />
        </Suspense>
      </div>
    </main>
  );
}
