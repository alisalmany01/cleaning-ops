"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { award, CREDIT_RULES } from "@/lib/credits";
import { parse, str } from "@/lib/json";
import { refreshJobStatus } from "@/lib/overrides";

const office = () => requireUser(["office"]);

export async function sendQuote(fd: FormData) {
  await office();
  const code = String(fd.get("code"));
  const total = Math.round(Number(fd.get("total")) * 100);
  const note = String(fd.get("note") ?? "").trim();
  const j = await db.job.findUniqueOrThrow({ where: { code } });
  if (!(total > 0)) throw new Error("Enter a price");
  const lines = parse<[string, number][]>(j.quoteLines, []);
  const calc = lines.reduce((a, l) => a + l[1], 0);
  if (total !== j.quoteTotal) lines.push(["Adjustment after photo review", total - (j.quoteTotal ?? calc)]);
  await db.job.update({ where: { code }, data: { status: "quoted", quoteTotal: total, quoteLow: total, quoteHigh: total, quoteLines: str(lines) } });
  const u = await office();
  if (note) await db.message.create({ data: { jobId: j.id, authorId: u.id, body: note } });
  revalidatePath(`/office/jobs/${code}`);
}

export async function scheduleJob(fd: FormData) {
  await office();
  const code = String(fd.get("code"));
  const start = new Date(String(fd.get("start")));
  const leadId = String(fd.get("leadId")) || null;
  const crew = fd.getAll("crew").map(String).filter((id) => id && id !== leadId);
  if (isNaN(+start)) throw new Error("Pick a start time");
  const j = await db.job.findUniqueOrThrow({ where: { code } });
  await db.$transaction([
    db.jobCrew.deleteMany({ where: { jobId: j.id } }),
    db.job.update({
      where: { code },
      data: { scheduledStart: start, leadId, status: ["booked", "scheduled"].includes(j.status) && leadId ? "scheduled" : j.status, crew: { create: crew.map((userId) => ({ userId })) } },
    }),
  ]);
  revalidatePath(`/office/jobs/${code}`);
}

export async function decideOverride(fd: FormData) {
  const u = await office();
  const id = String(fd.get("id"));
  const approve = fd.get("decision") === "approve";
  const note = String(fd.get("note") ?? "").trim() || null;
  const o = await db.override.findUniqueOrThrow({ where: { id }, include: { section: { include: { room: true } } } });
  if (o.status !== "pending") return;
  await db.$transaction([
    db.override.update({ where: { id }, data: { status: approve ? "approved" : "rejected", decidedById: u.id, decidedAt: new Date(), officeNote: note } }),
    db.section.update({ where: { id: o.sectionId }, data: { status: approve ? "override_approved" : "override_rejected" } }),
  ]);
  await refreshJobStatus(o.section.room.jobId);
  if (!approve) await award(o.leadId, CREDIT_RULES.overrideRejected, `Override rejected: ${o.section.room.name}, ${o.section.name}`, o.section.room.jobId);
  revalidatePath("/office/approvals");
  revalidatePath("/office");
}

export async function markInvoicePaid(fd: FormData) {
  await office();
  const id = String(fd.get("id"));
  const inv = await db.invoice.update({ where: { id }, data: { status: "paid", paidAt: new Date() }, include: { job: true } });
  await db.payment.create({ data: { jobId: inv.jobId, kind: "balance", amount: inv.balance, provider: "manual", ref: String(fd.get("ref") ?? "e-transfer") } });
  if (inv.job.status === "invoiced") await db.job.update({ where: { id: inv.jobId }, data: { status: "paid" } });
  revalidatePath(`/office/jobs/${inv.job.code}`);
}

export async function saveSettings(fd: FormData) {
  await office();
  const tiers = parse<{ name: string; min: number; amount: number | null }[]>((await db.settings.findUniqueOrThrow({ where: { id: 1 } })).bonusTiers, []);
  for (const t of tiers) {
    const v = String(fd.get(`tier_${t.name}`) ?? "").trim();
    t.amount = v === "" ? null : Number(v);
    const m = Number(fd.get(`min_${t.name}`));
    if (m > 0) t.min = m;
  }
  await db.settings.update({
    where: { id: 1 },
    data: {
      companyName: String(fd.get("companyName") || "[Company name]"),
      geofenceMeters: Math.max(5, Number(fd.get("geofenceMeters")) || 10),
      overrideFallbackMin: Math.max(5, Number(fd.get("overrideFallbackMin")) || 20),
      overrideMode: fd.get("overrideMode") === "trusted_leads" ? "trusted_leads" : "office_approval",
      bonusTiers: str(tiers),
    },
  });
  revalidatePath("/office", "layout");
}

export async function updateStaff(fd: FormData) {
  await office();
  const id = String(fd.get("id"));
  const level = String(fd.get("level"));
  await db.user.update({
    where: { id },
    data: { level, trusted: level === "trusted_lead", role: ["lead", "trusted_lead"].includes(level) ? "lead" : "crew" },
  });
  revalidatePath("/office/crew");
}

export async function addStaff(fd: FormData) {
  await office();
  const { hashPassword } = await import("@/lib/auth");
  const email = String(fd.get("email")).toLowerCase().trim();
  const level = String(fd.get("level") || "crew");
  await db.user.create({
    data: { email, name: String(fd.get("name")), phone: String(fd.get("phone") || "") || null, role: level === "lead" ? "lead" : "crew", level, passwordHash: await hashPassword(String(fd.get("password"))) },
  });
  revalidatePath("/office/crew");
}

export async function addEquipment(fd: FormData) {
  await office();
  await db.equipment.create({ data: { tag: String(fd.get("tag")).toUpperCase().trim(), name: String(fd.get("name")), kind: String(fd.get("kind") || "other") } });
  revalidatePath("/office/inventory");
}

export async function adjustSupply(fd: FormData) {
  await office();
  await db.supply.update({ where: { id: String(fd.get("id")) }, data: { onHand: Math.max(0, Number(fd.get("onHand"))) } });
  revalidatePath("/office/inventory");
}

export async function markEquipmentReturned(fd: FormData) {
  const u = await office();
  const id = String(fd.get("id"));
  await db.equipment.update({ where: { id }, data: { jobId: null, location: "Shop", lastScanAt: new Date() } });
  await db.equipmentScan.create({ data: { equipmentId: id, userId: u.id, direction: "in" } });
  revalidatePath("/office/inventory");
}

export async function goJob(fd: FormData) {
  redirect(`/office/jobs/${String(fd.get("code")).toUpperCase().trim()}`);
}

export async function approveOverride(fd: FormData) {
  fd.set("decision", "approve");
  return decideOverride(fd);
}
export async function rejectOverride(fd: FormData) {
  fd.set("decision", "reject");
  return decideOverride(fd);
}
