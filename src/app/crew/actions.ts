"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { distanceM } from "@/lib/geo";
import { saveUpload, readFile } from "@/lib/storage";
import { checkSectionPhoto, stainHelp, type PhotoCheckT, type StainHelpT } from "@/lib/ai";
import { award, CREDIT_RULES } from "@/lib/credits";
import { parse, str } from "@/lib/json";
import { sectionDone, torontoDay } from "@/lib/format";
import { hstOf } from "@/lib/pricing";
import { refreshJobStatus } from "@/lib/overrides";

const crewUser = () => requireUser(["lead", "crew"]);

async function jobFor(code: string, userId: string) {
  const j = await db.job.findUniqueOrThrow({ where: { code }, include: { site: true, crew: true } });
  if (j.leadId !== userId && !j.crew.some((c) => c.userId === userId)) throw new Error("You're not on this job.");
  return j;
}

async function checkedInToday(jobId: string, userId: string) {
  const { start } = torontoDay();
  return Boolean(await db.checkIn.findFirst({ where: { jobId, userId, accepted: true, at: { gte: start } } }));
}

export type CheckInResult = { ok: boolean; message: string; distance?: number };

export async function checkIn(code: string, pos: { lat: number; lng: number; accuracy: number } | null, qr?: string): Promise<CheckInResult> {
  const u = await crewUser();
  const j = await jobFor(code, u.id);
  const s = await db.settings.findUniqueOrThrow({ where: { id: 1 } });
  const late = j.scheduledStart ? Date.now() > +j.scheduledStart + 10 * 60000 : false;
  let accepted = false, distance: number | undefined, method = "gps", message = "";
  if (qr) {
    method = "qr";
    const token = qr.replace(/^SITE:/, "").trim();
    accepted = token === j.site.qrToken;
    message = accepted ? "Checked in with the site's QR sign." : "That QR code is for a different site.";
  } else if (pos) {
    if (j.site.lat == null || j.site.lng == null) return { ok: false, message: "This site has no map location yet. Scan the QR sign at the door." };
    distance = distanceM(pos, { lat: j.site.lat, lng: j.site.lng });
    accepted = distance <= s.geofenceMeters;
    message = accepted ? `Checked in, ${Math.round(distance)} m from the site.` : `You're ${distance >= 1000 ? `${(distance / 1000).toFixed(1)} km` : `${Math.round(distance)} m`} from the site (must be within ${s.geofenceMeters} m). Weak GPS inside? Scan the QR sign at the door.`;
  } else return { ok: false, message: "No location. Allow location access or scan the QR sign." };

  const already = await checkedInToday(j.id, u.id);
  await db.checkIn.create({ data: { jobId: j.id, userId: u.id, method, lat: pos?.lat, lng: pos?.lng, accuracyM: pos?.accuracy, distanceM: distance, accepted, late: accepted && late } });
  if (accepted && !already) {
    await award(u.id, late ? CREDIT_RULES.lateCheckIn : CREDIT_RULES.onTimeCheckIn, late ? "Late check-in" : "On-time check-in", j.id);
    if (j.status === "scheduled") await db.job.update({ where: { id: j.id }, data: { status: "in_progress" } });
  }
  revalidatePath("/crew");
  return { ok: accepted, message: accepted && late ? `${message} Marked late.` : message, distance };
}

export async function toggleKit(id: string, packed: boolean) {
  const u = await crewUser();
  const k = await db.kitItem.findUniqueOrThrow({ where: { id }, include: { job: true } });
  await jobFor(k.job.code, u.id);
  await db.kitItem.update({ where: { id }, data: { packed } });
  revalidatePath("/crew");
}

export type PhotoResult = (PhotoCheckT & { ok: true; tries: number }) | { ok: false; error: string };

export async function submitSectionPhoto(fd: FormData): Promise<PhotoResult> {
  try {
    const u = await crewUser();
    const sectionId = String(fd.get("sectionId"));
    const file = fd.get("photo") as File | null;
    if (!file || !file.size) return { ok: false, error: "Take a photo first." };
    const sec = await db.section.findUniqueOrThrow({ where: { id: sectionId }, include: { room: { include: { job: true } } } });
    const j = await jobFor(sec.room.job.code, u.id);
    if (!(await checkedInToday(j.id, u.id))) return { ok: false, error: "Check in at the site before taking QC photos." };
    const saved = await saveUpload(file);
    const res = await checkSectionPhoto({ data: saved.buf, mediaType: saved.mediaType }, sec.room.name, sec.name, sec.tries);
    const passed = res.result === "pass";
    await db.photo.create({
      data: { jobId: j.id, roomId: sec.roomId, sectionId, stage: passed ? "after" : "progress", path: saved.path, takenById: u.id, qcResult: res.result === "retake" ? null : res.result, qcFindings: str(res.findings), qcSource: res.source, caption: `${sec.room.name}: ${sec.name}` },
    });
    if (res.result !== "retake") {
      await db.section.update({ where: { id: sectionId }, data: { status: passed ? "pass" : "reclean", tries: { increment: 1 } } });
      if (passed && sec.tries === 0) await award(u.id, CREDIT_RULES.firstPhotoPass, `${sec.room.name}: ${sec.name} passed on first photo`, j.id);
    }
    await refreshJobStatus(j.id);
    revalidatePath(`/crew/jobs/${j.code}`);
    return { ...res, ok: true, tries: sec.tries + (res.result === "retake" ? 0 : 1) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Something went wrong" };
  }
}

export async function leadOverride(sectionId: string, reason: string): Promise<{ ok: boolean; message: string }> {
  const u = await requireUser(["lead"]);
  if (reason.trim().length < 10) return { ok: false, message: "Explain why in a sentence (what the mark is, what you tried)." };
  const sec = await db.section.findUniqueOrThrow({ where: { id: sectionId }, include: { room: { include: { job: true } } } });
  const j = await jobFor(sec.room.job.code, u.id);
  if (j.leadId !== u.id) return { ok: false, message: "Only this job's lead can override." };
  if (!["reclean", "override_rejected"].includes(sec.status)) return { ok: false, message: "Nothing to override here." };
  const s = await db.settings.findUniqueOrThrow({ where: { id: 1 } });
  const trusted = s.overrideMode === "trusted_leads" && u.trusted;
  await db.override.deleteMany({ where: { sectionId } });
  await db.override.create({ data: { sectionId, leadId: u.id, reason: reason.trim(), status: trusted ? "trusted" : "pending", fallbackAt: new Date(Date.now() + s.overrideFallbackMin * 60000), decidedAt: trusted ? new Date() : null } });
  await db.section.update({ where: { id: sectionId }, data: { status: trusted ? "override_approved" : "override_pending" } });
  await refreshJobStatus(j.id);
  revalidatePath(`/crew/jobs/${j.code}`);
  return { ok: true, message: trusted ? "Marked done. The office will spot-check it." : `Sent to the office with your note. If nobody answers in ${s.overrideFallbackMin} minutes it's approved automatically.` };
}

export async function logDamage(fd: FormData) {
  const u = await crewUser();
  const code = String(fd.get("code"));
  const j = await jobFor(code, u.id);
  const note = String(fd.get("note") ?? "").trim();
  const file = fd.get("photo") as File | null;
  let photoId: string | undefined;
  if (file && file.size) {
    const saved = await saveUpload(file);
    photoId = (await db.photo.create({ data: { jobId: j.id, stage: "damage", path: saved.path, takenById: u.id, caption: `Pre-existing: ${note.slice(0, 60)}` } })).id;
  }
  if (note) await db.damageNote.create({ data: { jobId: j.id, note, photoId } });
  revalidatePath(`/crew/jobs/${code}`);
}

export async function toggleWalkthrough(code: string, idx: number, done: boolean) {
  const u = await requireUser(["lead"]);
  const j = await jobFor(code, u.id);
  const w = await db.walkthrough.findUniqueOrThrow({ where: { jobId: j.id } });
  if (w.signedAt) return;
  const list = parse<{ label: string; done: boolean }[]>(w.checklist, []);
  if (list[idx]) list[idx].done = done;
  await db.walkthrough.update({ where: { jobId: j.id }, data: { checklist: str(list) } });
  revalidatePath(`/crew/jobs/${code}/walkthrough`);
}

export async function signOff(code: string): Promise<{ ok: boolean; message: string }> {
  const u = await requireUser(["lead"]);
  const j = await jobFor(code, u.id);
  if (j.leadId !== u.id) return { ok: false, message: "Only this job's lead signs off." };
  const full = await db.job.findUniqueOrThrow({ where: { id: j.id }, include: { roomsList: { include: { sections: true } }, walkthrough: true, crew: true, payments: true } });
  const secs = full.roomsList.flatMap((r) => r.sections);
  if (!secs.every((s) => sectionDone(s.status))) return { ok: false, message: "Some sections haven't passed or are waiting on the office." };
  const list = parse<{ done: boolean }[]>(full.walkthrough?.checklist, []);
  if (!list.every((x) => x.done)) return { ok: false, message: "Tick every walkthrough item first." };
  const s = await db.settings.findUniqueOrThrow({ where: { id: 1 } });
  const sub = full.quoteTotal ?? 0;
  const hst = hstOf(sub, s.hstRate);
  const dep = full.payments.filter((p) => p.kind === "deposit").reduce((a, p) => a + p.amount, 0);
  await db.$transaction([
    db.walkthrough.update({ where: { jobId: j.id }, data: { signedById: u.id, signedAt: new Date() } }),
    db.job.update({ where: { id: j.id }, data: { signedOffAt: new Date(), status: "invoiced" } }),
    db.invoice.create({ data: { number: `INV-${j.code.slice(3)}`, jobId: j.id, lines: full.quoteLines ?? "[]", subtotal: sub, hst, total: sub + hst, credited: dep, balance: sub + hst - dep, dueAt: new Date(Date.now() + 14 * 864e5) } }),
  ]);
  for (const id of [full.leadId!, ...full.crew.map((c) => c.userId)]) await award(id, CREDIT_RULES.jobSignedOff, `${j.code} signed off`, j.id);
  const stillOut = await db.equipment.count({ where: { jobId: j.id } });
  revalidatePath("/crew");
  return { ok: true, message: `Signed off. After photos and the invoice went to the client.${stillOut ? ` ${stillOut} pieces of equipment still need scanning back.` : ""}` };
}

export async function scanEquipment(code: string | null, raw: string, direction: "out" | "in"): Promise<{ ok: boolean; message: string }> {
  const u = await crewUser();
  const tag = raw.replace(/^EQ:/i, "").trim().toUpperCase();
  const e = await db.equipment.findUnique({ where: { tag }, include: { job: true } });
  if (!e) return { ok: false, message: `No equipment with tag ${tag}.` };
  let job = null;
  if (direction === "out") {
    if (!code) return { ok: false, message: "Pick the job first." };
    job = await jobFor(code, u.id);
  }
  const warn = direction === "out" && e.jobId && e.jobId !== job?.id && e.job && !["complete", "invoiced", "paid", "reviewed"].includes(e.job.status) ? ` Heads up: it was booked to ${e.job.code}; moved to this job.` : "";
  await db.equipment.update({ where: { id: e.id }, data: { jobId: direction === "out" ? job!.id : null, location: direction === "out" ? "On job" : "Shop", lastScanAt: new Date() } });
  await db.equipmentScan.create({ data: { equipmentId: e.id, jobId: job?.id, userId: u.id, direction } });
  revalidatePath("/crew/scan");
  return { ok: true, message: `${e.tag} ${direction === "out" ? `loaded out to ${job!.code}` : "back in the shop"}.${warn}` };
}

export async function askStainHelp(fd: FormData): Promise<(StainHelpT & { ok: true }) | { ok: false; error: string }> {
  try {
    await crewUser();
    const file = fd.get("photo") as File | null;
    if (!file || !file.size) return { ok: false, error: "Take a close-up photo first." };
    const photo = await readFile(file);
    return { ...(await stainHelp({ data: photo.buf, mediaType: photo.mediaType }, String(fd.get("note") ?? ""))), ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Something went wrong" };
  }
}

export async function completeModule(moduleId: string) {
  const u = await crewUser();
  const m = await db.trainingModule.findUniqueOrThrow({ where: { id: moduleId } });
  const prev = await db.trainingProgress.findUnique({ where: { userId_moduleId: { userId: u.id, moduleId } } });
  const dueAt = m.refreshDays ? new Date(Date.now() + m.refreshDays * 864e5) : null;
  await db.trainingProgress.upsert({ where: { userId_moduleId: { userId: u.id, moduleId } }, create: { userId: u.id, moduleId, status: "done", completedAt: new Date(), dueAt }, update: { status: "done", completedAt: new Date(), dueAt } });
  if (!prev || prev.status !== "done") await award(u.id, CREDIT_RULES.trainingDone, `Training: ${m.title}`);
  revalidatePath("/crew/training");
}
