"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  ["/office", "Today"],
  ["/office/jobs", "Jobs"],
  ["/office/approvals", "Approvals"],
  ["/office/inventory", "Inventory"],
  ["/office/crew", "Crew"],
  ["/office/training", "Training"],
  ["/office/settings", "Settings"],
] as const;

export function OfficeNav({ approvals }: { approvals: number }) {
  const p = usePathname();
  return (
    <nav className="flex md:flex-col gap-1 overflow-x-auto min-w-0 flex-1 md:flex-none" aria-label="Office">
      {ITEMS.map(([href, label]) => {
        const on = href === "/office" ? p === href : p.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={on ? "page" : undefined}
            className={`px-3 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap flex justify-between items-center gap-2 ${on ? "bg-white/15 text-white" : "text-blue-100 hover:bg-white/10"}`}>
            {label}
            {href === "/office/approvals" && approvals > 0 && <span className="bg-hv text-[#1a0d00] text-xs font-bold rounded-full px-2">{approvals}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
