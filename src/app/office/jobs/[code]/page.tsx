import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { parse } from "@/lib/json";
import { money, date, dateTime, time, PHASES, sectionDone } from "@/lib/format";
import { StatusBadge, SectionBadge, Badge, Progress, DemoNote } from "@/components/ui";
import { PhotoGrid } from "@/components/PhotoGrid";
import { MessageThread } from "@/components/MessageThread";
import { sendQuote, scheduleJob, decideOverride, approveOverride, rejectOverride, markInvoicePaid } from "../../actions";
import { PRICING } from "@/lib/pricing";
import type { SiteScanT } from "@/lib/ai";
import { requireUser } from "@/lib/auth";
import { photoUrl } from "@/lib/storage";

export const dynamic = "force-dynamic";

const toLocalInput = (d: Date | null) => {
  if (!d) return "";
  const t = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return t.toISOString().slice(0, 16);
};

export default async function JobDetail({ params }: { params: Promise<{ code: string }> }) {
  const me = await requireUser(["office"]);
  const { code } = await params;
  const j = await db.job.findUnique({
    where: { code },
    include: {
      site: true, client: true, lead: true, crew: { include: { user: true } },
      roomsList: { orderBy: { order: "asc" }, include: { sections: { orderBy: { order: "asc" }, include: { override: { include: { lead: true } }, photos: { orderBy: { takenAt: "desc" }, take: 1 } } }, _count: { select: { photos: true } } } },
      photos: { orderBy: { takenAt: "desc" }, include: { takenBy: true } },
      checkIns: { include: { user: true }, orderBy: { at: "asc" } },
      kit: true, equipment: true, walkthrough: { include: { signedBy: true } },
      messages: { include: { author: true }, orderBy: { createdAt: "asc" } },
      invoices: true, payments: { orderBy: { at: "asc" } }, review: true, damage: true,
    },
  });
  if (!j) notFound();
  const staff = await db.user.findMany({ where: { role: { in: ["lead", "crew"] }, active: true }, orderBy: [{ role: "asc" }, { name: "asc" }] });
  const rooms = parse<Record<string, number>>(j.rooms, {});
  const extras = parse<string[]>(j.extras, []);
  const lines = parse<[string, number][]>(j.quoteLines, []);
  const scan = parse<SiteScanT | null>(j.aiScan, null);
  const sections = j.roomsList.flatMap((r) => r.sections);
  const done = sections.filter((s) => sectionDone(s.status)).length;
  const intake = j.photos.filter((p) => p.stage === "client_intake");
  const after = j.photos.filter((p) => p.stage === "after");
  const before = j.photos.filter((p) => p.stage === "before" || p.stage === "damage");
  const wt = parse<{ label: string; done: boolean }[]>(j.walkthrough?.checklist, []);
  const deposit = j.payments.filter((p) => p.kind === "deposit").reduce((a, p) => a + p.amount, 0);
  const path = `/office/jobs/${code}`;

  return (
    <div className="grid gap-6">
      <Link href="/office/jobs" className="text-sm text-brand">← Jobs</Link>
      <header className="flex flex-wrap justify-between gap-4 items-start">
        <div>
          <p className="text-sm text-mute">{j.code} · <span className="capitalize">{j.sector}</span> · {PHASES[j.phase]} · {j.propertyType}</p>
          <h1 className="h1">{j.site.address}{j.site.unit ? `, ${j.site.unit}` : ""}, {j.site.city}</h1>
          <p className="text-mute text-sm mt-1">
            {j.sqft.toLocaleString("en-CA")} sq ft · {j.floors} floor{j.floors > 1 ? "s" : ""} · {rooms.bed} bed · {rooms.bath + rooms.powder * 0.5} bath · {rooms.kitchen} kitchen · <span className="capitalize">{j.condition}</span> condition
            {j.lead && <> · Crew: {j.lead.name} (lead){j.crew.length ? `, ${j.crew.map((c) => c.user.name).join(", ")}` : ""}</>}
          </p>
          <p className="text-sm mt-1">Client: <b>{j.client.company ?? j.client.name}</b> {j.client.company && `(${j.client.name})`} {j.client.phone && `· ${j.client.phone}`}</p>
        </div>
        <div className="grid gap-2 justify-items-end"><StatusBadge status={j.status} />{sections.length > 0 && <Progress value={done} max={sections.length} label="Sections passed" />}</div>
      </header>

      {j.scopeNotes && <p className="card text-sm"><b>Scope notes:</b> {j.scopeNotes}</p>}

      {/* Quote review */}
      {(j.status === "requested" || j.status === "quoted") && (
        <section className="card-w grid gap-4">
          <h2 className="h2">{j.status === "requested" ? "Review and send quote" : "Quote sent, waiting on the client"}</h2>
          <div className="grid md:grid-cols-2 gap-6">
            <div className="grid gap-3">
              <h3 className="font-semibold text-sm">Client photos and AI site scan</h3>
              <PhotoGrid photos={intake} empty="No photos uploaded." />
              {scan && (
                <div className="card text-sm grid gap-2">
                  {scan.source === "demo" && <DemoNote>Demo AI result. Add an Anthropic API key to scan real photos.</DemoNote>}
                  <p><b>Condition:</b> <span className="capitalize">{scan.condition}</span></p>
                  <ul className="list-disc pl-5">{scan.observations.map((o) => <li key={o}>{o}</li>)}</ul>
                  <p><b>Surfaces:</b> {scan.surfaces.join(", ")}</p>
                  <p><b>Cautions:</b> {scan.cautions.join("; ")}</p>
                  <p><b>Suggested add-ons:</b> {scan.suggestedExtras.map((e) => PRICING.extras.find((x) => x.id === e)?.name).join(", ")}</p>
                </div>
              )}
            </div>
            <div className="grid gap-3 content-start">
              <h3 className="font-semibold text-sm">Calculated price (placeholder rates)</h3>
              <table className="tbl"><tbody>
                {lines.map(([l, v], i) => <tr key={i}><td>{l}</td><td className="text-right tabular-nums">{money(v)}</td></tr>)}
                <tr><td className="font-bold">Subtotal</td><td className="text-right font-bold tabular-nums">{money(j.quoteTotal)}</td></tr>
              </tbody></table>
              <p className="text-xs text-mute">Client saw a range of {money(j.quoteLow)} to {money(j.quoteHigh)}. Extras requested: {extras.join(", ") || "none"}. Crew {j.crewSize}, about {j.estHours} h on site.</p>
              {j.status === "requested" && (
                <form action={sendQuote} className="grid gap-3">
                  <input type="hidden" name="code" value={j.code} />
                  <label className="label">Final price before HST ($)<input name="total" type="number" step="0.01" min="1" defaultValue={((j.quoteTotal ?? 0) / 100).toFixed(2)} className="input" required /></label>
                  <label className="label">Note to client (optional)<textarea name="note" className="input" placeholder="e.g. Price includes paint residue on the 3 upstairs windows." /></label>
                  <button className="btn-pri">Send firm quote to client</button>
                </form>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Scheduling */}
      {!["complete", "invoiced", "paid", "reviewed"].includes(j.status) && (
        <section className="card-w">
          <h2 className="h2">Schedule and crew</h2>
          <p className="text-sm text-mute">Client asked for {date(j.requestedDate)}, {j.arrivalWindow}. Suggested crew size: {j.crewSize}.{j.status === "requested" || j.status === "quoted" ? " The job moves to Scheduled once the client books and pays the deposit." : ""}</p>
          <form action={scheduleJob} className="grid md:grid-cols-[220px_220px_1fr_auto] gap-4 mt-3 items-end">
            <input type="hidden" name="code" value={j.code} />
            <label className="label">Start<input type="datetime-local" name="start" className="input" defaultValue={toLocalInput(j.scheduledStart)} required /></label>
            <label className="label">Crew lead<select name="leadId" className="input" defaultValue={j.leadId ?? ""}><option value="">Choose…</option>{staff.filter((s) => s.role === "lead").map((s) => <option key={s.id} value={s.id}>{s.name}{s.trusted ? " (trusted)" : ""}</option>)}</select></label>
            <fieldset className="text-sm"><legend className="font-medium mb-1">Crew</legend>
              <div className="flex flex-wrap gap-x-4 gap-y-1">{staff.map((s) => <label key={s.id} className="flex items-center gap-1.5"><input type="checkbox" name="crew" value={s.id} defaultChecked={j.crew.some((c) => c.userId === s.id)} className="size-4" />{s.name}</label>)}</div>
            </fieldset>
            <button className="btn-pri">Save</button>
          </form>
        </section>
      )}

      {/* Scope & QC */}
      {sections.length > 0 && !["requested", "quoted"].includes(j.status) && (
        <section className="card-w !p-0 overflow-hidden">
          <div className="px-5 pt-4"><h2 className="h2">Scope by room</h2><p className="text-sm text-mute">AI photo check per section; the crew lead confirms.</p></div>
          <div className="overflow-x-auto">
            <table className="tbl mt-2">
              <thead><tr><th>Room</th><th>Sections</th><th>Photos</th></tr></thead>
              <tbody>
                {j.roomsList.map((r) => (
                  <tr key={r.id}>
                    <td className="font-semibold whitespace-nowrap">{r.name}<div className="font-normal"><Progress value={r.sections.filter((s) => sectionDone(s.status)).length} max={r.sections.length} /></div></td>
                    <td><ul className="flex flex-wrap gap-x-4 gap-y-1">{r.sections.map((s) => <li key={s.id} className="flex items-center gap-1.5">{s.name} <SectionBadge status={s.status} />{s.tries > 1 && <span className="text-xs text-mute">{s.tries} tries</span>}</li>)}</ul></td>
                    <td className="tabular-nums">{r._count.photos}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Overrides for this job */}
      {sections.some((s) => s.override) && (
        <section className="card-w grid gap-3">
          <h2 className="h2">Lead overrides</h2>
          {sections.filter((s) => s.override).map((s) => {
            const o = s.override!;
            const room = j.roomsList.find((r) => r.id === s.roomId)!;
            return (
              <div key={o.id} className="card grid md:grid-cols-[200px_1fr] gap-4">
                {s.photos[0] && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photoUrl(s.photos[0].path)} alt={`${room.name} ${s.name}`} className="rounded-lg w-full aspect-[4/3] object-cover" />
                )}
                <div className="grid gap-2 text-sm">
                  <p><b>{room.name}: {s.name}</b> · {o.lead.name} · {time(o.createdAt)}</p>
                  <p>&ldquo;{o.reason}&rdquo;</p>
                  {o.status === "pending" ? (
                    <form action={decideOverride} className="flex flex-wrap gap-2 items-end">
                      <input type="hidden" name="id" value={o.id} />
                      <input name="note" className="input !min-h-10 flex-1 min-w-48" placeholder="Note to lead (optional)" aria-label="Note to lead" />
                      <button formAction={approveOverride} className="btn-ok">Approve</button>
                      <button formAction={rejectOverride} className="btn-bad">Re-clean</button>
                      <span className="text-xs text-mute w-full">Auto-approves at {time(o.fallbackAt)} if nobody answers.</span>
                    </form>
                  ) : <p><Badge tone={o.status === "rejected" ? "bad" : "ok"}>{o.status.replace("_", "-")}</Badge> {o.officeNote}</p>}
                </div>
              </div>
            );
          })}
        </section>
      )}

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        {!["requested", "quoted"].includes(j.status) && (
          <section className="card-w grid gap-3">
            <h2 className="h2">Before and after</h2>
            <p className="text-sm text-mute">Before: client booking photos and the crew&rsquo;s arrival walkthrough. After: passed photos the client sees.</p>
            {j.damage.map((d) => <p key={d.id} className="text-sm bg-amber-50 rounded-lg p-3"><b>Pre-existing damage logged {time(d.at)}:</b> {d.note}</p>)}
            <h3 className="text-sm font-semibold">Before</h3>
            <PhotoGrid photos={[...intake, ...before].slice(0, 8)} />
            <h3 className="text-sm font-semibold">After ({after.length})</h3>
            <PhotoGrid photos={after.slice(0, 8)} empty="No passed photos yet." />
          </section>
        )}
        <div className="grid gap-6">
          {j.checkIns.length > 0 && (
            <section className="card-w">
              <h2 className="h2">Check-ins</h2>
              <ul className="grid gap-1.5 mt-2 text-sm">{j.checkIns.map((c) => <li key={c.id} className="flex justify-between gap-2"><span>{c.user.name}</span><span>{time(c.at)} · {c.method === "qr" ? "QR sign" : c.distanceM != null ? `${Math.round(c.distanceM)} m` : ""} {c.accepted ? (c.late ? <Badge tone="warn">late</Badge> : <Badge tone="ok">on site</Badge>) : <Badge tone="bad">outside geofence</Badge>}</span></li>)}</ul>
            </section>
          )}
          {!["requested", "quoted"].includes(j.status) && (
            <section className="card-w grid gap-2">
              <h2 className="h2">Kit and equipment</h2>
              <ul className="text-sm grid gap-1">{j.kit.map((k) => <li key={k.id} className="flex justify-between"><span>{k.packed ? "✓" : "○"} {k.name}</span><span className="text-mute">{k.qty}</span></li>)}</ul>
              <p className="text-sm"><b>Equipment scanned to this job:</b> {j.equipment.map((e) => e.tag).join(", ") || "none yet"}</p>
            </section>
          )}
          {j.walkthrough && !["requested", "quoted", "booked"].includes(j.status) && (
            <section className="card-w">
              <h2 className="h2">Lead&rsquo;s final walkthrough</h2>
              {j.walkthrough.signedAt ? <p className="text-sm mt-1"><Badge tone="ok">Signed off</Badge> by {j.walkthrough.signedBy?.name}, {dateTime(j.walkthrough.signedAt)}</p> : <p className="text-sm text-mute">{wt.filter((w) => w.done).length} of {wt.length} checked</p>}
              <ul className="text-sm grid gap-1 mt-2">{wt.map((w) => <li key={w.label}>{w.done ? "✓" : "○"} {w.label}</li>)}</ul>
            </section>
          )}
          <section className="card-w grid gap-2">
            <h2 className="h2">Money</h2>
            <p className="text-sm">Quote {money(j.quoteTotal)} + HST · Deposit paid {money(deposit)}</p>
            {j.invoices.map((inv) => (
              <div key={inv.id} className="card text-sm grid gap-1">
                <div className="flex justify-between"><b>{inv.number}</b><Badge tone={inv.status === "paid" ? "ok" : "info"}>{inv.status === "paid" ? `Paid ${date(inv.paidAt)}` : `Due ${date(inv.dueAt)}`}</Badge></div>
                <div>Subtotal {money(inv.subtotal)} · HST {money(inv.hst)} · Total {money(inv.total)} · Deposit −{money(inv.credited)} · <b>Balance {money(inv.balance)}</b></div>
                {inv.status !== "paid" && <form action={markInvoicePaid} className="flex gap-2 mt-1"><input type="hidden" name="id" value={inv.id} /><input name="ref" className="input !min-h-9" placeholder="e-Transfer ref" aria-label="Payment reference" /><button className="btn">Mark paid</button></form>}
              </div>
            ))}
            {j.review && <p className="text-sm"><b>Client review:</b> {"★".repeat(j.review.rating)} {j.review.body}</p>}
          </section>
        </div>
      </div>

      <section className="card-w">
        <h2 className="h2 mb-3">Messages</h2>
        <MessageThread code={j.code} messages={j.messages} path={path} staff meId={me.id} />
      </section>
    </div>
  );
}
