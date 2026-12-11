import { requireUser } from "../../lib/require-user";
import { Suspense } from "react";
import { decideLanding } from "../../lib/landingPage";
import { redirect } from "next/navigation";

async function DashboardContent() {
  const user = await requireUser();
  const landingPage = decideLanding(user.role);

  // /dashboard is only a router now: every role has a home to go to.
  return redirect(landingPage.to);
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
