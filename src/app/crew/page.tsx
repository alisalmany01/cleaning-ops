import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { torontoDay, time, date, PHASES, sectionDone } from "@/lib/format";
import { parse } from "@/lib/json";
import { Badge, Progress } from "@/components/ui";
import { CheckInCard } from "./CheckInCard";
import { KitList } from "./KitList";
import { logout } from "../login/actions";
import type { SiteScanT } from "@/lib/ai";

export const dynamic = "force-dynamic";

export default async function CrewToday() {
  const u = await requireUser(["lead", "crew"]);
  const { start, end } = torontoDay();
  const mine = { OR: [{ leadId: u.id }, { crew: { some: { userId: u.id } } }] };
  const [today, upcoming, settings] = await Promise.all([
    db.job.findMany({
      where: { ...mine, OR: [{ scheduledStart: { gte: start, lt: end } }, { status: { in: ["in_progress", "qc_review"] } }], AND: [mine, { status: { notIn: ["requested", "quoted", "paid", "reviewed", "invoiced"] } }] },
      include: { site: true, lead: true, crew: { include: { user: true } }, kit: true, roomsList: { include: { sections: true } }, checkIns: { where: { at: { gte: start }, accepted: true } } },
      orderBy: { scheduledStart: "asc" },
    }),
    db.job.findMany({ where: { ...mine, scheduledStart: { gte: end, lt: torontoDay(14).end } }, include: { site: true }, orderBy: { scheduledStart: "asc" } }),
    db.settings.findUniqueOrThrow({ where: { id: 1 } }),
  ]);
  const first = u.name.split(" ")[0];
  return (
    <div className="grid gap-4">
      <header className="flex justify-between items-start">
        <div><p className="text-sm text-mute">{date(new Date())}</p><h1 className="h1">Morning, {first}</h1></div>
        <form action={logout}><button className="text-sm text-mute underline min-h-11">Sign out</button></form>
      </header>
      {today.length === 0 && <div className="card-w text-sm">No job for you today. Upcoming jobs are below.</div>}
      {today.map((j) => {
        const isLead = j.leadId === u.id;
        const myIn = j.checkIns.find((c) => c.userId === u.id);
        const secs = j.roomsList.flatMap((r) => r.sections);
        const passed = secs.filter((s) => sectionDone(s.status)).length;
        const scan = parse<SiteScanT | null>(j.aiScan, null);
        const team = [j.lead, ...j.crew.map((c) => c.user)].filter((p) => p && p.id !== u.id);
        const safety = [
          j.condition === "heavy" ? "Heavy drywall dust: wear N95 masks when vacuuming." : "Wear N95 masks when dry-dusting or vacuuming.",
          "Grout cleaner on tile only, never on stone or quartz.",
          "No steam on hardwood or laminate.",
          "Wet floor signs out.",
          ...(scan?.cautions ?? []).filter((c) => !/steam|acid/i.test(c)),
        ];
        return (
          <article key={j.id} className="card-w grid gap-4">
            <div>
              <p className="text-xs font-bold tracking-wide text-mute uppercase">{j.code} · {isLead ? "Lead · " : ""}arrive {time(j.scheduledStart)}</p>
              <h2 className="text-xl font-extrabold mt-1">{j.site.address}{j.site.unit ? `, ${j.site.unit}` : ""}, {j.site.city}</h2>
              <p className="text-sm text-mute"><span className="capitalize">{j.sector}</span> {PHASES[j.phase].toLowerCase()} · {j.sqft.toLocaleString("en-CA")} sq ft{team.length ? ` · With ${team.map((t) => t!.name).join(", ")}` : ""}</p>
              <a className="text-sm text-brand underline" href={`https://maps.google.com/?q=${encodeURIComponent(`${j.site.address}, ${j.site.city}, ON`)}`} target="_blank" rel="noreferrer">Directions</a>
              {j.site.access && <p className="text-sm mt-1"><b>Access:</b> {j.site.access}</p>}
            </div>
            <CheckInCard code={j.code} radius={settings.geofenceMeters} checkedIn={myIn ? `Checked in ${time(myIn.at)} · ${myIn.method === "qr" ? "QR sign" : `${Math.round(myIn.distanceM ?? 0)} m`}` : null} />
            {j.scopeNotes && <p className="text-sm"><b>Scope:</b> {j.scopeNotes}</p>}
            <div className="grid gap-2">
              <div className="flex justify-between items-center"><span className="text-sm font-semibold">Sections passed</span><Progress value={passed} max={secs.length} /></div>
              <Link href={`/crew/jobs/${j.code}`} className="btn-pri">Start rooms and photo checks</Link>
              {isLead && <Link href={`/crew/jobs/${j.code}/walkthrough`} className="btn">Final walkthrough (lead)</Link>}
              <Link href={`/crew/scan?job=${j.code}`} className="btn">Scan equipment to this job</Link>
            </div>
            <details className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm" open>
              <summary className="font-semibold cursor-pointer">Safety today</summary>
              <ul className="list-disc pl-5 mt-1">{safety.map((s) => <li key={s}>{s}</li>)}</ul>
            </details>
            <details className="text-sm">
              <summary className="font-semibold cursor-pointer min-h-11 flex items-center">Kit for this job</summary>
              <KitList items={j.kit} />
            </details>
          </article>
        );
      })}
      {upcoming.length > 0 && (
        <section className="card-w">
          <h2 className="h2">Next two weeks</h2>
          <ul className="grid gap-2 mt-2 text-sm">{upcoming.map((j) => <li key={j.id} className="flex justify-between gap-2"><span>{date(j.scheduledStart)} · {j.site.city}</span><Badge tone="info">{time(j.scheduledStart)}</Badge></li>)}</ul>
        </section>
      )}
    </div>
  );
}
