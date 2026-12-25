import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { resolveExpiredOverrides } from "@/lib/overrides";
import { OfficeNav } from "@/components/OfficeNav";
import { logout } from "../login/actions";
import { aiLive } from "@/lib/ai";

export default async function OfficeLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser(["office"]);
  await resolveExpiredOverrides();
  const [s, pending, requests] = await Promise.all([
    db.settings.findUnique({ where: { id: 1 } }),
    db.override.count({ where: { status: "pending" } }),
    db.job.count({ where: { status: "requested" } }),
  ]);
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[220px_1fr]">
      <aside className="bg-deep text-white p-4 md:min-h-dvh md:sticky md:top-0 md:self-start flex items-center md:items-stretch md:flex-col gap-4 md:gap-6">
        <div className="font-extrabold text-lg leading-tight hidden md:block">{s?.companyName}<span className="block text-xs font-medium text-blue-200">Operations</span></div>
        <OfficeNav approvals={pending + requests} />
        <form action={logout} className="md:hidden shrink-0"><button className="text-sm underline text-blue-200 min-h-11 whitespace-nowrap">Sign out</button></form>
        <div className="mt-auto hidden md:grid gap-2 text-sm text-blue-100">
          <span>{u.name}</span>
          {!aiLive() && <span className="text-xs text-orange-200">AI in demo mode</span>}
          <form action={logout}><button className="underline text-blue-200">Sign out</button></form>
        </div>
      </aside>
      <main className="p-4 md:p-8 min-w-0 max-w-7xl">{children}</main>
    </div>
  );
}
