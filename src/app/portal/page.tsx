import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { date, money, PHASES, STATUSES, statusIndex } from "@/lib/format";
import { StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function Portal() {
  const u = await requireUser(["client"]);
  const jobs = await db.job.findMany({ where: { clientId: u.id }, include: { site: true, invoices: true }, orderBy: { scheduledStart: "desc" } });
  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap justify-between items-end gap-3">
        <div><h1 className="h1">Your jobs</h1><p className="text-mute">Track every clean from request to review.</p></div>
        <Link href="/portal/quote" className="btn-hv">Request a new quote</Link>
      </header>
      <ul className="grid gap-3">
        {jobs.map((j) => {
          const i = statusIndex(j.status);
          const due = j.invoices.find((v) => v.status !== "paid");
          return (
            <li key={j.id}>
              <Link href={`/portal/jobs/${j.code}`} className="card grid sm:grid-cols-[1fr_auto] gap-3 hover:ring-2 hover:ring-brand/30">
                <div>
                  <p className="text-sm text-mute">{j.code} · {PHASES[j.phase]} · {date(j.scheduledStart ?? j.requestedDate)}</p>
                  <h2 className="font-bold text-lg">{j.site.address}{j.site.unit ? `, ${j.site.unit}` : ""}, {j.site.city}</h2>
                  <div className="flex gap-1 mt-3" aria-label={`Step ${i + 1} of ${STATUSES.length}`}>{STATUSES.map((s, k) => <i key={s[0]} className={`h-1.5 flex-1 rounded ${k <= i ? "bg-brand" : "bg-line"}`} />)}</div>
                </div>
                <div className="grid justify-items-start sm:justify-items-end content-center gap-1">
                  <StatusBadge status={j.status} who="client" />
                  {due && <span className="text-sm font-semibold">Balance due {money(due.balance)}</span>}
                </div>
              </Link>
            </li>
          );
        })}
        {jobs.length === 0 && <li className="card text-center">No jobs yet. <Link href="/portal/quote" className="text-brand font-semibold">Get your first quote</Link>.</li>}
      </ul>
    </div>
  );
}
