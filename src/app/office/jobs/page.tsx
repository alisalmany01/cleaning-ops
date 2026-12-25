import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { STATUSES, date, money, PHASES } from "@/lib/format";
import { StatusBadge, Empty } from "@/components/ui";
import { goJob } from "../actions";

export const dynamic = "force-dynamic";

export default async function Jobs({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  await requireUser(["office"]);
  const { status, q } = await searchParams;
  const jobs = await db.job.findMany({
    where: {
      ...(status ? { status } : {}),
      ...(q ? { OR: [{ code: { contains: q, mode: "insensitive" } }, { site: { address: { contains: q, mode: "insensitive" } } }, { site: { city: { contains: q, mode: "insensitive" } } }] } : {}),
    },
    include: { site: true, client: true, lead: true },
    orderBy: [{ scheduledStart: "desc" }],
  });
  const counts = await db.job.groupBy({ by: ["status"], _count: true });
  const c = (s: string) => counts.find((x) => x.status === s)?._count ?? 0;
  return (
    <div className="grid gap-5">
      <header className="flex flex-wrap justify-between items-end gap-3">
        <h1 className="h1">Jobs</h1>
        <form action={goJob} className="flex gap-2"><label className="sr-only" htmlFor="code">Job number</label><input id="code" name="code" className="input !min-h-10 w-36" placeholder="PC-1042" /><button className="btn">Open</button></form>
      </header>
      <nav className="flex flex-wrap gap-2" aria-label="Filter by status">
        <Link href="/office/jobs" className={`btn !min-h-9 ${!status ? "!bg-deep !text-white" : ""}`}>All</Link>
        {STATUSES.map(([k, , l]) => (
          <Link key={k} href={`/office/jobs?status=${k}`} className={`btn !min-h-9 ${status === k ? "!bg-deep !text-white" : ""}`}>{l} <span className="text-mute">{c(k)}</span></Link>
        ))}
      </nav>
      <form className="max-w-sm"><label className="sr-only" htmlFor="q">Search</label><input id="q" name="q" defaultValue={q} className="input" placeholder="Search address, city or job number" />{status && <input type="hidden" name="status" value={status} />}</form>
      <div className="card-w !p-0 overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Job</th><th>Client</th><th>Work</th><th>Date</th><th>Lead</th><th className="text-right">Price (pre-HST)</th><th>Status</th></tr></thead>
          <tbody>
            {jobs.map((j) => (
              <tr key={j.id} className="hover:bg-panel">
                <td><Link href={`/office/jobs/${j.code}`} className="font-semibold text-brand hover:underline">{j.code}</Link><div className="text-mute">{j.site.address}, {j.site.city}</div></td>
                <td>{j.client.company ?? j.client.name}</td>
                <td><span className="capitalize">{j.sector}</span> · {PHASES[j.phase]}<div className="text-mute">{j.sqft.toLocaleString("en-CA")} sq ft</div></td>
                <td>{date(j.scheduledStart ?? j.requestedDate)}</td>
                <td>{j.lead?.name ?? "—"}</td>
                <td className="text-right tabular-nums">{money(j.quoteTotal)}</td>
                <td><StatusBadge status={j.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {jobs.length === 0 && <Empty>No jobs match.</Empty>}
      </div>
    </div>
  );
}
