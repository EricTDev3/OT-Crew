import { requireUser } from "../../lib/require-user";
import { Suspense } from "react";
import { decideLanding } from "../../lib/landingPage";
import { redirect } from "next/navigation";

async function DashboardContent() {
  const user = await requireUser();
  const landingPage = decideLanding(user.role);

  if (landingPage.kind === "redirect") return redirect(landingPage.to);

  return <h1>Welcome {user.firstName}</h1>;
}

export default function DashboardPage() {
  return (
    <main>
      <Suspense fallback={<p>Loading...</p>}>
        <DashboardContent />
      </Suspense>
    </main>
  );
}
