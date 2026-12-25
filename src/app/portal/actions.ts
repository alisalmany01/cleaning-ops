"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { quote, CITIES, PRICING, type RoomKey, type Phase, type Condition } from "@/lib/pricing";
import { roomsFor, kitFor, WALKTHROUGH } from "@/lib/templates";
import { saveUpload } from "@/lib/storage";
import { siteScan } from "@/lib/ai";
import { award, CREDIT_RULES } from "@/lib/credits";
import { str } from "@/lib/json";

/** Rough geocode for the check-in geofence. Replace with a real geocoder (Google, Mapbox) before launch. */
async function geocode(address: string, city: string): Promise<{ lat: number; lng: number } | null> {
  if (!process.env.GEOCODER_URL) return null;
  try {
    const r = await fetch(`${process.env.GEOCODER_URL}?q=${encodeURIComponent(`${address}, ${city}, Ontario`)}&format=json&limit=1`, { headers: { "user-agent": "cleaning-ops" } });
    const [hit] = await r.json();
    return hit ? { lat: Number(hit.lat), lng: Number(hit.lon) } : null;
  } catch {
    return null;
  }
}

export async function requestQuote(fd: FormData) {
  const u = await requireUser(["client"]);
  const n = (k: string, d = 0) => Math.max(0, Math.round(Number(fd.get(k) ?? d) || 0));
  const sector = fd.get("sector") === "commercial" ? "commercial" : "residential";
  const phase = (Object.keys(PRICING.phase).includes(String(fd.get("phase"))) ? fd.get("phase") : "final") as Phase;
  const condition = (Object.keys(PRICING.condition).includes(String(fd.get("condition"))) ? fd.get("condition") : "standard") as Condition;
  const city = CITIES.includes(String(fd.get("city"))) ? String(fd.get("city")) : "Toronto";
  const rooms = Object.fromEntries((["bed", "bath", "powder", "kitchen", "living", "common"] as RoomKey[]).map((k) => [k, Math.min(n(`room_${k}`), 40)])) as Record<RoomKey, number>;
  const extras = fd.getAll("extras").map(String).filter((x) => PRICING.extras.some((e) => e.id === x));
  const date = new Date(`${fd.get("date")}T12:00:00-05:00`);
  const address = String(fd.get("address") ?? "").trim();
  if (!address) throw new Error("Address is required");
  const sqft = Math.min(Math.max(n("sqft", 1000), 100), 200000);
  const floors = Math.min(Math.max(n("floors", 1), 1), 60);
  const input = { sector, phase, condition, sqft, rooms, windows: n("windows"), extras, elevator: fd.get("elevator") === "on", afterHours: fd.get("afterHours") === "on", city, date } as const;
  const q = quote(input);
  const geo = await geocode(address, city);

  const count = await db.job.count();
  const last = await db.job.findFirst({ orderBy: { code: "desc" }, select: { code: true } });
  const nextNum = Math.max(1000 + count, Number(last?.code.slice(3) ?? 1000)) + 1;

  const site = await db.site.create({ data: { address, unit: String(fd.get("unit") ?? "") || null, city, access: String(fd.get("access") ?? "") || null, parking: String(fd.get("parking") ?? "") || null, lat: geo?.lat, lng: geo?.lng } });
  const job = await db.job.create({
    data: {
      code: `PC-${nextNum}`, clientId: u.id, siteId: site.id, sector, propertyType: String(fd.get("propertyType") ?? "New build"), phase, condition, sqft, floors,
      rooms: str(rooms), windows: input.windows, extras: str(extras), elevator: input.elevator, afterHours: input.afterHours,
      scopeNotes: String(fd.get("scope") ?? "") || null, requestedDate: date, scheduledStart: date, arrivalWindow: String(fd.get("arrival") ?? "8:00 to 10:00 AM"),
      quoteLow: q.low, quoteHigh: q.high, quoteTotal: q.mid, quoteLines: str(q.lines), crewSize: q.crew, estHours: q.hours,
    },
  });
  let i = 0;
  for (const r of roomsFor(rooms, sector, floors)) await db.room.create({ data: { jobId: job.id, name: r.name, kind: r.kind, order: i++, sections: { create: r.sections.map((name, k) => ({ name, order: k })) } } });
  for (const k of kitFor(sqft, rooms, condition)) {
    const s = await db.supply.findFirst({ where: { name: k.name } });
    await db.kitItem.create({ data: { jobId: job.id, supplyId: s?.id, name: k.name, qty: k.qty } });
  }
  await db.walkthrough.create({ data: { jobId: job.id, checklist: str(WALKTHROUGH.map((label) => ({ label, done: false }))) } });

  const imgs: { data: Buffer; mediaType: string }[] = [];
  for (const f of fd.getAll("photos") as File[]) {
    if (!f || !f.size) continue;
    let saved;
    try {
      saved = await saveUpload(f);
    } catch (e) {
      // keep the request, and say what is missing where client and office both see it
      await db.message.create({ data: { jobId: job.id, authorId: u.id, body: `${f.name.slice(0, 60)} was not uploaded: ${e instanceof Error ? e.message : "unknown error"}` } });
      continue;
    }
    await db.photo.create({ data: { jobId: job.id, stage: "client_intake", path: saved.path, takenById: u.id, caption: f.name.slice(0, 60) } });
    if (saved.mediaType.startsWith("image/") && saved.mediaType !== "image/heic") imgs.push({ data: saved.buf, mediaType: saved.mediaType });
  }
  try {
    const scan = await siteScan(imgs);
    await db.job.update({ where: { id: job.id }, data: { aiScan: str(scan) } });
  } catch {
    /* scan is advisory; office reviews photos anyway */
  }
  redirect(`/portal/jobs/${job.code}?new=1`);
}

async function myJob(code: string) {
  const u = await requireUser(["client"]);
  const j = await db.job.findUniqueOrThrow({ where: { code }, include: { crew: true } });
  if (j.clientId !== u.id) throw new Error("Not your job");
  return { u, j };
}

/**
 * Payments run in test mode unless STRIPE_SECRET_KEY is set. Wiring Stripe Checkout
 * is a small change here once an account exists: create a Checkout Session and
 * record the Payment from the webhook instead of immediately.
 */
export async function payDeposit(fd: FormData) {
  const code = String(fd.get("code"));
  const { j } = await myJob(code);
  if (j.status !== "quoted") return;
  const s = await db.settings.findUniqueOrThrow({ where: { id: 1 } });
  const amount = Math.round((j.quoteTotal ?? 0) * (1 + s.hstRate) * s.depositRate);
  await db.payment.create({ data: { jobId: j.id, kind: "deposit", amount, provider: "test", ref: `test_${Date.now()}` } });
  await db.job.update({ where: { id: j.id }, data: { status: j.leadId ? "scheduled" : "booked" } });
  revalidatePath(`/portal/jobs/${code}`);
}

export async function payInvoice(fd: FormData) {
  const code = String(fd.get("code"));
  const { j } = await myJob(code);
  const inv = await db.invoice.findFirstOrThrow({ where: { jobId: j.id, status: { not: "paid" } } });
  await db.invoice.update({ where: { id: inv.id }, data: { status: "paid", paidAt: new Date() } });
  await db.payment.create({ data: { jobId: j.id, kind: "balance", amount: inv.balance, provider: "test", ref: `test_${Date.now()}` } });
  await db.job.update({ where: { id: j.id }, data: { status: "paid" } });
  revalidatePath(`/portal/jobs/${code}`);
}

export async function leaveReview(fd: FormData) {
  const code = String(fd.get("code"));
  const { j } = await myJob(code);
  const rating = Math.min(5, Math.max(1, Number(fd.get("rating")) || 5));
  if (await db.review.findUnique({ where: { jobId: j.id } })) return;
  await db.review.create({ data: { jobId: j.id, rating, body: String(fd.get("body") ?? "").slice(0, 2000) || null } });
  await db.job.update({ where: { id: j.id }, data: { status: "reviewed" } });
  if (rating === 5) for (const id of [j.leadId, ...j.crew.map((c) => c.userId)].filter(Boolean) as string[]) await award(id, CREDIT_RULES.fiveStarReview, `5-star review, ${j.code}`, j.id);
  revalidatePath(`/portal/jobs/${code}`);
}
