import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { SectionBadge } from "@/components/ui";
import { parse } from "@/lib/json";
import { SectionCheck } from "./SectionCheck";
import { aiLive } from "@/lib/ai";

export const dynamic = "force-dynamic";

export default async function RoomPage({ params, searchParams }: { params: Promise<{ code: string; roomId: string }>; searchParams: Promise<{ s?: string }> }) {
  const u = await requireUser(["lead", "crew"]);
  const { code, roomId } = await params;
  const { s } = await searchParams;
  const room = await db.room.findUnique({ where: { id: roomId }, include: { job: { include: { crew: true } }, sections: { orderBy: { order: "asc" }, include: { override: true, photos: { orderBy: { takenAt: "desc" }, take: 1 } } } } });
  if (!room || room.job.code !== code) notFound();
  const j = room.job;
  if (j.leadId !== u.id && !j.crew.some((c) => c.userId === u.id)) notFound();
  const current = room.sections.find((x) => x.id === s) ?? room.sections.find((x) => !["pass", "override_approved", "override_pending"].includes(x.status)) ?? room.sections[0];
  const idx = room.sections.indexOf(current);
  const next = room.sections.slice(idx + 1).find((x) => !["pass", "override_approved"].includes(x.status));
  const last = current.photos[0];
  return (
    <div className="grid gap-4">
      <Link href={`/crew/jobs/${code}`} className="text-sm text-brand min-h-11 flex items-center">← {code} rooms</Link>
      <h1 className="h1">{room.name}</h1>
      <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="Sections">
        {room.sections.map((x) => (
          <Link key={x.id} href={`?s=${x.id}`} aria-current={x.id === current.id ? "step" : undefined} className={`shrink-0 rounded-full px-3 py-2 text-sm border min-h-11 flex items-center gap-1 ${x.id === current.id ? "bg-brand text-white border-brand" : "bg-white border-line"}`}>
            {["pass", "override_approved"].includes(x.status) && "✓ "}{x.name}
          </Link>
        ))}
      </nav>
      <div className="flex items-center gap-2"><SectionBadge status={current.status} />{current.tries > 0 && <span className="text-xs text-mute">{current.tries} photo check{current.tries > 1 ? "s" : ""}</span>}</div>
      <SectionCheck
        key={current.id}
        sectionId={current.id}
        sectionName={current.name}
        status={current.status}
        isLead={j.leadId === u.id}
        demo={!aiLive()}
        lastFindings={last?.qcResult === "reclean_required" ? parse(last.qcFindings, []) : []}
        overrideNote={current.override?.officeNote ?? null}
        nextHref={next ? `?s=${next.id}` : `/crew/jobs/${code}`}
        nextLabel={next ? `Next section: ${next.name}` : "Back to rooms"}
      />
    </div>
  );
}
