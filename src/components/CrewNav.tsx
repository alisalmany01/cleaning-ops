"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  ["/crew", "Today", "M3 12l9-8 9 8M5 10v10h14V10"],
  ["/crew/scan", "Gear", "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2M18 14h2v2M14 18h2v2h4"],
  ["/crew/stain", "Stain help", "M12 3c4 5 6 8 6 11a6 6 0 01-12 0c0-3 2-6 6-11z"],
  ["/crew/training", "Training", "M4 6l8-3 8 3-8 3-8-3zM6 8v6c3 2 9 2 12 0V8"],
  ["/crew/credits", "Credits", "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"],
] as const;

export function CrewNav() {
  const p = usePathname();
  return (
    <nav className="fixed bottom-0 inset-x-0 bg-white border-t border-line grid grid-cols-5 pb-[env(safe-area-inset-bottom)] z-20" aria-label="Crew">
      {ITEMS.map(([href, label, d]) => {
        const on = href === "/crew" ? p === "/crew" || p.startsWith("/crew/jobs") : p.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`flex flex-col items-center gap-0.5 py-2 text-xs font-medium min-h-14 justify-center ${on ? "text-brand" : "text-mute"}`}>
            <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={on ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
