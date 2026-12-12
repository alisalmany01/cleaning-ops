import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { logout } from "../login/actions";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser(["client"]);
  const s = await db.settings.findUnique({ where: { id: 1 } });
  return (
    <div className="min-h-dvh">
      <header className="bg-deep text-white">
        <div className="max-w-6xl mx-auto px-4 flex flex-wrap items-center gap-4 min-h-16">
          <Link href="/portal" className="font-extrabold text-lg mr-auto">{s?.companyName}</Link>
          <nav className="flex gap-1 text-sm" aria-label="Client">
            <Link href="/portal" className="px-3 py-2 rounded-lg hover:bg-white/10">My jobs</Link>
            <Link href="/portal/quote" className="px-3 py-2 rounded-lg bg-hv text-[#1a0d00] font-semibold">Get a quote</Link>
          </nav>
          <span className="text-sm text-blue-100 hidden sm:inline">{u.company ?? u.name}</span>
          <form action={logout}><button className="text-sm underline text-blue-200 min-h-11">Sign out</button></form>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 py-6 md:py-8">{children}</main>
    </div>
  );
}
