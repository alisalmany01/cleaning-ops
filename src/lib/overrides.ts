import { db } from "./db";
import { sectionDone } from "./format";

/** Move a job between in_progress and qc_review as sections pass or reopen. */
export async function refreshJobStatus(jobId: string) {
  const j = await db.job.findUniqueOrThrow({ where: { id: jobId }, include: { roomsList: { include: { sections: true } } } });
  const secs = j.roomsList.flatMap((r) => r.sections);
  if (j.status === "in_progress" && secs.length && secs.every((s) => sectionDone(s.status))) await db.job.update({ where: { id: jobId }, data: { status: "qc_review" } });
  if (j.status === "qc_review" && secs.some((s) => !sectionDone(s.status))) await db.job.update({ where: { id: jobId }, data: { status: "in_progress" } });
}

/**
 * Lead overrides of a "Cleaning still required" result.
 * Office approves from the photo. If nobody answers within the fallback window
 * (default 20 min) the override auto-approves so the crew is never stuck on site.
 * Called lazily whenever override state is read.
 */
export async function resolveExpiredOverrides() {
  const expired = await db.override.findMany({ where: { status: "pending", fallbackAt: { lte: new Date() } } });
  for (const o of expired) {
    await db.$transaction([
      db.override.update({ where: { id: o.id }, data: { status: "auto_approved", decidedAt: new Date(), officeNote: "No office answer in time; auto-approved. Spot-check later." } }),
      db.section.update({ where: { id: o.sectionId }, data: { status: "override_approved" } }),
    ]);
    const sec = await db.section.findUnique({ where: { id: o.sectionId }, include: { room: true } });
    if (sec) await refreshJobStatus(sec.room.jobId);
  }
  return expired.length;
}
