/* Demo data. `npm run db:seed` wipes and recreates everything.
   `--if-empty` (used on deploy) only fills a database that has no users yet. */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { roomsFor, kitFor, WALKTHROUGH } from "../src/lib/templates";
import { quote, type QuoteInput, hstOf } from "../src/lib/pricing";
import { torontoDay } from "../src/lib/format";

const db = new PrismaClient();
const now = new Date();
// times are Toronto wall-clock, whatever the server's timezone
const at = (dayOffset: number, h: number, m = 0) => new Date(+torontoDay(dayOffset).start + (h * 60 + m) * 60000);
const minsAgo = (m: number) => new Date(now.getTime() - m * 60000);

const IF_EMPTY = process.argv.includes("--if-empty");
const PASSWORD = process.env.SEED_PASSWORD || "demo1234";

async function wipe() {
  // wipe (order matters for FKs)
  for (const t of [
    "creditEvent", "trainingProgress", "trainingModule", "review", "payment", "invoice", "message", "walkthrough",
    "kitItem", "supply", "equipmentScan", "equipment", "damageNote", "checkIn", "override", "photo", "section", "room",
    "jobCrew", "job", "site", "user", "settings",
  ] as const) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (db as any)[t].deleteMany();
  }
}

async function main() {
  if (IF_EMPTY && (await db.user.count()) > 0) return console.log("Database already has data; seed skipped.");
  if (process.env.NODE_ENV === "production" || process.env.HOSTED || process.env.SQL_HOST) {
    if (!IF_EMPTY) throw new Error("Refusing to wipe a production database.");
    if (PASSWORD.length < 12 || PASSWORD === "demo1234") throw new Error("Set SEED_PASSWORD (12+ characters) before the first deploy.");
  }
  await wipe();
  try {
    await seed();
  } catch (e) {
    await wipe(); // leave nothing half-filled, so the next run starts clean
    throw e;
  }
}

async function seed() {
  await db.settings.create({ data: { id: 1 } });

  const pw = await bcrypt.hash(PASSWORD, 10);
  const mk = (email: string, name: string, role: string, extra: Record<string, unknown> = {}) =>
    db.user.create({ data: { email, name, role, passwordHash: pw, ...extra } });

  const office = await mk("office@demo.test", "Ali (office)", "office");
  const maria = await mk("maria@demo.test", "Maria L.", "lead", { level: "trusted_lead", trusted: true, phone: "416-555-0101" });
  const joe = await mk("joe@demo.test", "Joe P.", "lead", { level: "lead", phone: "416-555-0102" });
  const ahmed = await mk("ahmed@demo.test", "Ahmed K.", "lead", { level: "lead" });
  const nadia = await mk("nadia@demo.test", "Nadia R.", "lead", { level: "lead" });
  const dev = await mk("dev@demo.test", "Dev S.", "crew", { level: "crew" });
  const sam = await mk("sam@demo.test", "Sam R.", "crew", { level: "crew" });
  const tess = await mk("tess@demo.test", "Tess M.", "crew", { level: "crew" });
  const lina = await mk("lina@demo.test", "Lina S.", "crew", { level: "crew" });
  const ravi = await mk("ravi@demo.test", "Ravi T.", "crew", { level: "senior" });
  const builder = await mk("client@demo.test", "Dan R.", "client", { company: "Birchview Homes", phone: "416-555-0142" });
  const owner = await mk("owner@demo.test", "Priya N.", "client", { phone: "905-555-0199" });

  // supplies
  const supplies = [
    ["Mr. Clean Professional All-Surface Cleaner", "Mr. Clean", "General wipe-down", "gal", 6, 4, null],
    ["Mr. Clean Professional Glass & Multi-Surface", "Mr. Clean", "Glass, mirrors, stainless", "bottle", 3, 4, null],
    ["Zep All-Purpose Cleaner & Degreaser", "Zep", "Kitchens, greasy residue", "3.78 L", 4, 2, null],
    ["Zep Hardwood & Laminate Floor Cleaner", "Zep", "Wood and laminate floors", "3.7 L", 1, 2, "Damp mop only. Never steam wood."],
    ["Zep Grout Cleaner", "Zep", "Tile grout only", "bottle", 5, 3, "Tile grout only. Never on stone or quartz."],
    ["Stone-safe neutral cleaner", null, "Quartz, granite, marble", "bottle", 2, 2, "Brand to be chosen"],
    ["Microfiber cloths", null, "Everything", "each", 40, 80, null],
    ["Plastic scrapers", null, "Drywall mud, stickers", "each", 30, 15, null],
    ["N95 masks", null, "Dust protection", "each", 22, 20, null],
    ["Contractor garbage bags", null, "Debris", "box", 6, 3, null],
  ] as const;
  for (const [name, brand, usedFor, unit, onHand, reorderAt, safety] of supplies)
    await db.supply.create({ data: { name, brand, usedFor, unit, onHand, reorderAt, safety } });

  const sites = {
    lakeshore: await db.site.create({ data: { address: "88 Lakeshore Rd E", city: "Mississauga", lat: 43.5511, lng: -79.5836, access: "Lockbox on side door", parking: "Driveway" } }),
    yonge: await db.site.create({ data: { address: "2300 Yonge St", unit: "Unit 1104", city: "Toronto", lat: 43.7069, lng: -79.3985, access: "Concierge, elevator booked 8-12", parking: "Visitor P2" } }),
    maple: await db.site.create({ data: { address: "14 Maple Grove Ave", city: "Vaughan", lat: 43.8361, lng: -79.4985, access: "Builder on site", parking: "Street" } }),
    hwy7: await db.site.create({ data: { address: "5100 Hwy 7", unit: "Retail unit 3", city: "Markham", lat: 43.8668, lng: -79.2861, access: "GC lets us in", parking: "Lot" } }),
    birch: await db.site.create({ data: { address: "27 Birchview Crescent", city: "Richmond Hill", lat: 43.8828, lng: -79.4403, access: "Lockbox, code after booking", parking: "Driveway" } }),
    oak: await db.site.create({ data: { address: "310 Lakeshore Rd W", city: "Oakville", lat: 43.4389, lng: -79.6876, access: "Owner on site", parking: "Driveway" } }),
    office: await db.site.create({ data: { address: "4100 Yonge St", unit: "Suite 410", city: "Toronto", lat: 43.7465, lng: -79.4065, access: "Security desk", parking: "Underground" } }),
  };

  let seq = 1036;
  async function job(o: {
    client: string; site: { id: string; city: string }; q: Omit<QuoteInput, "city">; status: string; propertyType: string;
    start: Date; lead?: string; crew?: string[]; notes?: string; arrival?: string;
  }) {
    const qt = quote({ ...o.q, city: o.site.city, now: new Date(o.start.getTime() - 9 * 864e5) });
    const j = await db.job.create({
      data: {
        code: `PC-${++seq}`, clientId: o.client, siteId: o.site.id, sector: o.q.sector, propertyType: o.propertyType,
        phase: o.q.phase, condition: o.q.condition, sqft: o.q.sqft, floors: o.q.sector === "residential" ? 2 : 1,
        rooms: JSON.stringify(o.q.rooms), windows: o.q.windows, extras: JSON.stringify(o.q.extras), elevator: o.q.elevator,
        afterHours: o.q.afterHours, scopeNotes: o.notes, status: o.status, requestedDate: o.start, scheduledStart: o.start,
        arrivalWindow: o.arrival ?? "8:00 to 10:00 AM",
        quoteLow: qt.low, quoteHigh: qt.high, quoteTotal: qt.mid, quoteLines: JSON.stringify(qt.lines), crewSize: qt.crew, estHours: qt.hours,
        leadId: o.lead, crew: o.crew ? { create: o.crew.map((userId) => ({ userId })) } : undefined,
      },
    });
    let i = 0;
    for (const r of roomsFor(o.q.rooms, o.q.sector, j.floors))
      await db.room.create({ data: { jobId: j.id, name: r.name, kind: r.kind, order: i++, sections: { create: r.sections.map((name, k) => ({ name, order: k })) } } });
    for (const k of kitFor(o.q.sqft, o.q.rooms, o.q.condition)) {
      const s = await db.supply.findFirst({ where: { name: k.name } });
      await db.kitItem.create({ data: { jobId: j.id, supplyId: s?.id, name: k.name, qty: k.qty, packed: ["in_progress", "qc_review", "complete", "invoiced", "paid", "reviewed"].includes(o.status) } });
    }
    await db.walkthrough.create({ data: { jobId: j.id, checklist: JSON.stringify(WALKTHROUGH.map((label) => ({ label, done: false }))) } });
    if (o.status !== "requested" && o.status !== "quoted")
      await db.payment.create({ data: { jobId: j.id, kind: "deposit", amount: Math.round(qt.mid * 1.13 * 0.25), provider: "test", ref: "seed", at: at(-10, 12) } });
    return j;
  }
  const R = (bed: number, bath: number, powder: number, kitchen: number, living: number, common: number) => ({ bed, bath, powder, kitchen, living, common });
  const base = { windows: 20, extras: ["stickers", "vents"], elevator: false, afterHours: false };

  // Past jobs
  const j1037 = await job({ client: builder.id, site: sites.office, status: "invoiced", propertyType: "Office fit-out", start: at(-6, 18), lead: joe.id, crew: [ravi.id, tess.id],
    q: { ...base, sector: "commercial", phase: "full", condition: "standard", sqft: 3800, rooms: R(4, 2, 0, 1, 2, 1), date: at(-6, 18), afterHours: true } });
  const j1038 = await job({ client: owner.id, site: sites.oak, status: "reviewed", propertyType: "Renovated house", start: at(-12, 8), lead: maria.id, crew: [dev.id, sam.id],
    q: { ...base, sector: "residential", phase: "final", condition: "standard", sqft: 2600, rooms: R(4, 2, 1, 1, 2, 1), date: at(-12, 8) } });

  // Today
  const j1042 = await job({ client: builder.id, site: sites.lakeshore, status: "in_progress", propertyType: "New build house", start: at(0, 8), lead: maria.id, crew: [dev.id, sam.id],
    notes: "Final clean, move-in ready. Client asked for extra care on the quartz island and hardwood stairs.",
    q: { ...base, sector: "residential", phase: "final", condition: "heavy", sqft: 3200, rooms: R(4, 3, 1, 1, 2, 0), windows: 28, date: at(0, 8) } });
  const j1043 = await job({ client: builder.id, site: sites.yonge, status: "in_progress", propertyType: "Condo unit", start: at(0, 8), lead: ahmed.id, crew: [lina.id],
    q: { ...base, sector: "commercial", phase: "rough", condition: "standard", sqft: 1400, rooms: R(2, 1, 1, 1, 1, 0), elevator: true, date: at(0, 8) } });
  const j1044 = await job({ client: owner.id, site: sites.maple, status: "qc_review", propertyType: "New build house", start: at(0, 7, 30), lead: joe.id, crew: [ravi.id, tess.id],
    q: { ...base, sector: "residential", phase: "full", condition: "standard", sqft: 2800, rooms: R(3, 2, 1, 1, 1, 1), date: at(0, 7) } });
  await job({ client: builder.id, site: sites.hwy7, status: "scheduled", propertyType: "Retail unit", start: at(0, 13), lead: nadia.id, crew: [], arrival: "1:00 PM",
    q: { ...base, sector: "commercial", phase: "touchup", condition: "light", sqft: 1800, rooms: R(0, 1, 0, 1, 1, 1), date: at(0, 13) } });
  // Upcoming / pipeline
  await job({ client: builder.id, site: sites.birch, status: "requested", propertyType: "New build house", start: at(9, 8),
    notes: "New custom home, trades finished Friday. Heavy drywall dust on every level, paint on some windows, stickers on all fixtures. Hardwood upstairs, tile in baths and kitchen. Walkthrough with buyers on the 23rd.",
    q: { ...base, sector: "residential", phase: "final", condition: "heavy", sqft: 2400, rooms: R(4, 3, 1, 1, 2, 2), windows: 22, date: at(9, 8) } });
  await job({ client: owner.id, site: sites.oak, status: "booked", propertyType: "Basement renovation", start: at(4, 9), arrival: "9:00 to 11:00 AM",
    q: { ...base, sector: "residential", phase: "final", condition: "standard", sqft: 900, rooms: R(1, 1, 0, 1, 1, 1), date: at(4, 9) } });

  const intake = await db.job.findFirst({ where: { status: "requested" } });
  if (intake) {
    await db.photo.createMany({ data: [
      { jobId: intake.id, stage: "client_intake", path: "/demo/site.svg", takenById: builder.id, caption: "Main floor" },
      { jobId: intake.id, stage: "client_intake", path: "/demo/kitchen.svg", takenById: builder.id, caption: "Kitchen" },
    ] });
    await db.job.update({ where: { id: intake.id }, data: { aiScan: JSON.stringify({ source: "demo", condition: "heavy", observations: ["Heavy drywall dust on floors and ledges", "Paint overspray on two window frames", "Stickers on fixtures and glass"], suggestedExtras: ["overspray", "stickers", "vents"], surfaces: ["Hardwood", "Porcelain tile", "Quartz counters"], cautions: ["Hardwood: no steam", "Quartz: no acid-based cleaners"] }) } });
  }

  // ---- Job progress for today's jobs ----
  async function progress(jobId: string, plan: (room: { name: string; kind: string }, idx: number) => string[] | "all" | "none", taker: string, finished = now) {
    const before = (m: number) => new Date(+finished - m * 60000);
    const rooms = await db.room.findMany({ where: { jobId }, include: { sections: { orderBy: { order: "asc" } } }, orderBy: { order: "asc" } });
    for (const [i, r] of rooms.entries()) {
      const p = plan(r, i);
      for (const s of r.sections) {
        const st = p === "all" ? "pass" : p === "none" ? "todo" : p[s.order] ?? "todo";
        if (st === "todo") continue;
        const failedFirst = st === "pass" && Math.random() < 0.22;
        await db.section.update({ where: { id: s.id }, data: { status: st, tries: st === "pass" ? (failedFirst ? 2 : 1) : 2 } });
        if (failedFirst) await db.photo.create({ data: { jobId, roomId: r.id, sectionId: s.id, stage: "progress", path: "/demo/stain.svg", takenById: taker, takenAt: before(160 + Math.random() * 60), qcResult: "reclean_required", qcSource: "demo", caption: `${r.name}: ${s.name}`, qcFindings: JSON.stringify([{ issue: "Drywall dust on ledge", where: "top edge", fix: "Damp microfiber, then dry." }]) } });
        await db.photo.create({ data: { jobId, roomId: r.id, sectionId: s.id, stage: st === "pass" ? "after" : "progress", path: `/demo/${["kitchen", "bath", "bed", "living"].includes(r.kind) ? r.kind : r.kind === "powder" ? "bath" : "living"}.svg`, takenById: taker, takenAt: before(30 + Math.random() * 120), qcResult: st === "pass" ? "pass" : "reclean_required", qcSource: "demo", caption: `${r.name}: ${s.name}`,
          qcFindings: st === "pass" ? "[]" : JSON.stringify([{ issue: "Water spots on shower glass", where: "lower half", fix: "Mr. Clean Professional Glass & Multi-Surface, squeegee, buff dry." }]) } });
      }
    }
    return rooms;
  }
  const rooms42 = await progress(j1042.id, (r) => (r.kind === "kitchen" ? "all" : r.name === "Bathroom 1" ? ["reclean", "pass", "pass", "pass", "pass", "pass"] : r.kind === "bath" || r.kind === "powder" ? "all" : r.name === "Bedroom 4" || r.kind === "stairs" ? "none" : r.kind === "living" ? ["pass", "pass"] : "all"), dev.id);
  // pending override on main bath shower glass
  const bath1 = rooms42.find((r) => r.name === "Bathroom 1")!;
  const shower = bath1.sections[0];
  await db.section.update({ where: { id: shower.id }, data: { status: "override_pending" } });
  await db.override.create({ data: { sectionId: shower.id, leadId: maria.id, reason: "Marks are hard-water etching in the glass from the trades, not dirt. Tried twice with glass cleaner. Logged as pre-existing.", fallbackAt: new Date(now.getTime() + 14 * 60000), createdAt: minsAgo(6), status: "pending" } });
  await db.damageNote.create({ data: { jobId: j1042.id, note: "Chip on kitchen island quartz edge; scratch on ensuite mirror. Photographed on arrival before work started.", at: at(0, 8, 4) } });

  await progress(j1043.id, (r, i) => (i < 2 ? "all" : "none"), lina.id);
  await progress(j1044.id, () => "all", ravi.id);
  await db.walkthrough.update({ where: { jobId: j1044.id }, data: { checklist: JSON.stringify(WALKTHROUGH.map((label, i) => ({ label, done: i < 3 }))) } });
  await progress(j1037.id, () => "all", ravi.id, new Date(+j1037.scheduledStart! + 7 * 36e5));
  await progress(j1038.id, () => "all", dev.id, new Date(+j1038.scheduledStart! + 7 * 36e5));
  for (const j of [j1037, j1038]) await db.walkthrough.update({ where: { jobId: j.id }, data: { checklist: JSON.stringify(WALKTHROUGH.map((label) => ({ label, done: true }))), signedById: j.leadId, signedAt: new Date(j.scheduledStart!.getTime() + 7 * 36e5) } });
  for (const j of [j1037, j1038]) await db.job.update({ where: { id: j.id }, data: { signedOffAt: new Date(j.scheduledStart!.getTime() + 7 * 36e5) } });

  // Check-ins
  const ci = (jobId: string, userId: string, mins: number, d: number, ok = true, method = "gps", late = false) =>
    db.checkIn.create({ data: { jobId, userId, at: minsAgo(mins), method, accepted: ok, distanceM: d, late, accuracyM: 8 } });
  await ci(j1042.id, maria.id, 190, 6); await ci(j1042.id, dev.id, 186, 4); await ci(j1042.id, sam.id, 170, 3, true, "qr", true);
  await ci(j1043.id, ahmed.id, 180, 7); await ci(j1043.id, lina.id, 120, 2100, false);
  await ci(j1044.id, joe.id, 215, 5); await ci(j1044.id, ravi.id, 212, 8); await ci(j1044.id, tess.id, 205, 9);

  // Equipment
  const eq = [
    ["VAC-01", "HEPA vacuum with dust extractor", "vacuum", j1042.id, "Good · filter due in 12 h"],
    ["VAC-02", "HEPA vacuum with dust extractor", "vacuum", j1043.id, "Good"],
    ["VAC-03", "HEPA vacuum with dust extractor", "vacuum", j1042.id, "Good"],
    ["STM-01", "Commercial steam cleaner (tile, grout, fixtures)", "steam", j1044.id, "Good · descale monthly"],
    ["STM-02", "Steam mop", "steam", null, "Good"],
    ["SCB-01", "Cordless power scrubber with brush heads", "scrubber", j1042.id, "Good"],
    ["SCR-01", "Power floor scraper", "scraper", null, "Blade change needed"],
    ["LAD-01", "6 ft step ladder", "ladder", j1042.id, "Good"],
    ["LAD-02", "8 ft step ladder", "ladder", "LOST", "Unknown"],
    ["LAD-03", "Extension ladder, 24 ft", "ladder", null, "Inspected Dec 1"],
    ["BIN-02", "Wheeled garbage container, 95 gal", "bin", j1042.id, "Good"],
    ["BIN-04", "Wheeled garbage container, 95 gal", "bin", j1043.id, "Good"],
    ["DST-01", "Reusable extendable duster set", "duster", null, "Good"],
  ] as const;
  for (const [tag, name, kind, jobId, condition] of eq) {
    const lost = jobId === "LOST";
    const e = await db.equipment.create({ data: { tag, name, kind, condition, jobId: lost ? j1038.id : jobId, location: lost ? "Last seen PC-1038" : jobId ? "On job" : "Shop", lastScanAt: lost ? at(-12, 16) : jobId ? minsAgo(200) : at(-1, 17) } });
    if (jobId && !lost) await db.equipmentScan.create({ data: { equipmentId: e.id, jobId, userId: maria.id, direction: "out", at: minsAgo(200) } });
  }

  // Training
  const mods = [
    ["room-order", "Post-construction clean: room order", "Top to bottom, back to front, dry before wet.", 12, null, null],
    ["qc-photo", "Taking a good QC photo", "Stand back about 1.5 m, whole section in frame, lights on, no flash on glass.", 6, null, null],
    ["whmis", "WHMIS and chemical safety", "Read labels and SDS, never mix chemicals, gloves and eye protection.", 30, 365, null],
    ["surfaces", "Surfaces: stone, wood, glass, stainless", "What each surface tolerates. No steam on hardwood. No acid on stone or quartz.", 20, null,
      JSON.stringify({ q: "Dried drywall mud on a quartz counter. What do you reach for?", options: ["Grout cleaner and a green scour pad", "Warm water to soften, plastic scraper, stone cleaner", "Metal razor blade, dry"], answer: 1 })],
    ["ladder", "Ladder and fall safety", "Three points of contact, inspect before use, never top step.", 15, 365, null],
    ["grout-haze", "Spotting and removing grout haze", "Use raking light to spot haze; grout cleaner on tile only, white pad, rinse, buff.", 3, null, null],
    ["lead-walkthrough", "Crew lead: final walkthrough and sign-off", "How to run the six-point walkthrough and when to override.", 18, null, null],
  ] as const;
  const modIds: Record<string, string> = {};
  for (const [slug, title, summary, minutes, refreshDays, quiz] of mods) {
    const m = await db.trainingModule.create({ data: { slug, title, summary, body: summary, minutes, refreshDays, quiz, required: slug !== "grout-haze", forLevel: slug === "lead-walkthrough" ? "lead" : "crew" } });
    modIds[slug] = m.id;
  }
  const crewAll = [maria, joe, ahmed, nadia, dev, sam, tess, lina, ravi];
  for (const u of crewAll) {
    const done = u === tess ? ["room-order", "qc-photo"] : u === sam ? ["room-order", "qc-photo", "surfaces"] : ["room-order", "qc-photo", "whmis", "surfaces", "ladder"];
    for (const slug of done) await db.trainingProgress.create({ data: { userId: u.id, moduleId: modIds[slug], status: "done", completedAt: at(-40, 10), dueAt: slug === "whmis" ? (u === sam || u === lina ? at(-2, 0) : at(300, 0)) : null } });
  }

  // Credits this month
  const cr: [typeof maria, number, number][] = [[maria, 312, 0], [joe, 254, 2], [dev, 238, 0], [ahmed, 201, 1], [ravi, 190, 0], [sam, 146, 0], [tess, 88, 0], [lina, 70, 0], [nadia, 120, 0]];
  for (const [u, total, rej] of cr) {
    let left = total + rej * 3;
    let d = 1;
    while (left > 0) {
      const p = Math.min(left, 10);
      await db.creditEvent.create({ data: { userId: u.id, points: p, reason: p === 10 ? "Job signed off, no callback" : "Rooms passed on first photo", at: new Date(now.getFullYear(), now.getMonth(), Math.min(d, now.getDate()), 17) } });
      left -= p; d = (d % now.getDate()) + 1;
    }
    for (let k = 0; k < rej; k++) await db.creditEvent.create({ data: { userId: u.id, points: -3, reason: "Override rejected by office", at: at(-3, 15) } });
  }
  await db.creditEvent.create({ data: { userId: dev.id, points: -2, reason: "Ladder LAD-02 not scanned back", at: at(-3, 9) } });

  // Messages, invoices, reviews
  await db.message.createMany({ data: [
    { jobId: j1042.id, authorId: builder.id, body: "Please take extra care on the quartz island, it was just installed.", createdAt: at(-3, 14) },
    { jobId: j1042.id, authorId: office.id, body: "Noted. Maria's crew will use stone-safe products only on the island.", createdAt: at(-3, 15) },
    { jobId: j1043.id, authorId: builder.id, body: "Concierge needs the elevator booked under unit 1104.", createdAt: at(-2, 14) },
    { jobId: j1043.id, authorId: office.id, body: "Elevator booked 8:00 to 12:00. Ahmed will check in with concierge on arrival.", createdAt: at(-2, 15) },
  ] });
  for (const j of [j1037, j1038]) {
    const sub = j.quoteTotal!;
    const hst = hstOf(sub);
    const dep = Math.round((sub + hst) * 0.25);
    const paid = j === j1038;
    await db.invoice.create({ data: { number: `INV-${j.code.slice(3)}`, jobId: j.id, lines: j.quoteLines!, subtotal: sub, hst, total: sub + hst, credited: dep, balance: sub + hst - dep, status: paid ? "paid" : "sent", issuedAt: new Date(j.scheduledStart!.getTime() + 864e5), dueAt: new Date(j.scheduledStart!.getTime() + 15 * 864e5), paidAt: paid ? at(-9, 11) : null } });
    if (paid) await db.payment.create({ data: { jobId: j.id, kind: "balance", amount: sub + hst - dep, provider: "test", ref: "seed", at: at(-9, 11) } });
  }
  await db.review.create({ data: { jobId: j1038.id, rating: 5, body: "Spotless before our move-in. Crew was careful with the new floors." } });
  console.log("Seeded. Logins: office@demo.test, maria@demo.test (lead), dev@demo.test (crew), client@demo.test (client)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
