import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/require-user";
import { decideOtRequestChange } from "@/lib/ot-request-permission";
import { listDepartments } from "@/lib/department";
import { prisma } from "@/lib/prisma";
import NewRequestForm from "./new-request-form";

async function NewRequestContent() {
  const user = await requireUser();

  // A courtesy check so an employee does not see the form. The real
  // protection is the same rule inside the createRequest action.
  if (decideOtRequestChange(user.role).kind === "forbidden") {
    redirect("/dashboard");
  }

  // The company comes from the user, never from the URL or a form.
  const departments = await listDepartments(prisma, user.companyId);

  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight text-slate-900">
        New OT request
      </h1>
      <p className="mt-2 text-base text-slate-600">
        Everyone in the department will see it on their requests page.
      </p>

      <NewRequestForm departments={departments} />
    </>
  );
}

export default function NewRequestPage() {
  return (
    <main className="flex-1 bg-gray-100 px-4 py-10">
      <div className="mx-auto w-full max-w-5xl">
        <Suspense fallback={<p>Loading...</p>}>
          <NewRequestContent />
        </Suspense>
      </div>
    </main>
  );
}
