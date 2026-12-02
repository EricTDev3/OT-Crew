// The "No open requests" card from the Employee canvas (screen 10).
// A plain server component: it has no data yet. When requests exist (Step 4),
// the page shows a list of request cards instead, and this card only appears
// when that list is empty.
export default function EmptyRequests() {
  return (
    <div className="rounded-xl border border-[#d9dde3] bg-white px-5 py-10 text-center">
      <h2 className="text-lg font-bold text-[#14213d]">No open requests</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-slate-600">
        When a lead or admin posts overtime for your departments, it will show
        up here.
      </p>
    </div>
  );
}
