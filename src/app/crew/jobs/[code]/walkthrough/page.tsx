import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { parse } from "@/lib/json";
import { sectionDone, dateTime } from "@/lib/format";
import { Walkthrough } from "./Walkthrough";

export const dynamic = "force-dynamic";

export default async function WalkthroughPage({ params }: { params: Promise<{ code: string }> }) {
  const u = await requireUser(["lead"]);
  const { code } = await params;
  const j = await db.job.findUnique({ where: { code }, include: { walkthrough: true, equipment: true, roomsList: { include: { sections: { include: { override: true } } } } } });
  if (!j || j.leadId !== u.id || !j.walkthrough) notFound();
  const secs = j.roomsList.flatMap((r) => r.sections);
  const pendingOv = secs.filter((s) => s.status === "override_pending").length;
  const notDone = secs.filter((s) => !sectionDone(s.status) && s.status !== "override_pending").length;
  return (
    <div className="grid gap-4">
      <Link href="/crew" className="text-sm text-brand min-h-11 flex items-center">← Today</Link>
      <header><p className="text-xs font-bold text-mute uppercase">Lead only · {j.code}</p><h1 className="h1">Final walkthrough</h1></header>
      {j.walkthrough.signedAt ? (
        <div className="card-w text-sm"><p className="font-bold text-ok text-lg">Job signed off</p><p>Sent to the client {dateTime(j.walkthrough.signedAt)}.</p>{j.equipment.length > 0 && <Link href={`/crew/scan?job=${code}&mode=in`} className="btn-pri mt-3">Scan {j.equipment.length} pieces of gear back in</Link>}</div>
      ) : (
        <Walkthrough code={code} items={parse(j.walkthrough.checklist, [])} passed={secs.length - notDone - pendingOv} total={secs.length} pendingOv={pendingOv} notDone={notDone} />
      )}
    </div>
  );
}
