import Link from "next/link";

// The bottom tab bar from the Employee canvas: Open, Responses, Alerts,
// Account. Only Open has a page so far, so it is the only real link and it is
// marked as the current page. The other three are shown but switched off, so
// nobody taps through to a 404. When a page exists, give its tab an href and
// make it a Link like Open.
//
// It is fixed to the bottom of the screen, so the page needs bottom padding
// (pb-24 or so) or the last card slides underneath it.

const tabBase =
  "flex min-h-12 flex-1 items-center justify-center rounded-lg text-[13px] font-semibold";

const comingSoon = ["Responses", "Alerts", "Account"];

export default function EmployeeTabBar() {
  return (
    <nav
      aria-label="Employee"
      className="fixed inset-x-0 bottom-0 flex gap-1 border-t border-[#d9dde3] bg-white px-2 pb-3 pt-2"
    >
      <Link
        href="/requests"
        aria-current="page"
        className={`${tabBase} bg-[#e3f2f0] text-[#0b5f58]`}
      >
        Open
      </Link>
      {comingSoon.map((label) => (
        <span
          key={label}
          aria-disabled="true"
          className={`${tabBase} cursor-not-allowed text-slate-400`}
        >
          {label}
        </span>
      ))}
    </nav>
  );
}
