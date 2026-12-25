import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { parse } from "@/lib/json";
import { money, date, dateTime, PHASES, STATUSES, statusIndex, sectionDone } from "@/lib/format";
import { StatusBadge, Progress, Badge } from "@/components/ui";
import { PhotoGrid } from "@/components/PhotoGrid";
import { MessageThread } from "@/components/MessageThread";
import { payDeposit, payInvoice, leaveReview } from "../../actions";

export const dynamic = "force-dynamic";

export default async function ClientJob({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ new?: string }> }) {
  const u = await requireUser(["client"]);
  const { code } = await params;
  const isNew = (await searchParams).new;
  const j = await db.job.findUnique({
    where: { code },
    include: {
      site: true, lead: true, crew: { include: { user: true } }, roomsList: { include: { sections: true } }, invoices: true, payments: true, review: true, damage: true,
      photos: { orderBy: { takenAt: "desc" } }, messages: { where: { internal: false }, include: { author: true }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!j || j.clientId !== u.id) notFound();
  const s = await db.settings.findUniqueOrThrow({ where: { id: 1 } });
  const idx = statusIndex(j.status);
  const lines = parse<[string, number][]>(j.quoteLines, []);
  const secs = j.roomsList.flatMap((r) => r.sections);
  const hst = Math.round((j.quoteTotal ?? 0) * s.hstRate);
  const deposit = Math.round(((j.quoteTotal ?? 0) + hst) * s.depositRate);
  const paidDeposit = j.payments.filter((p) => p.kind === "deposit").reduce((a, p) => a + p.amount, 0);
  const signed = Boolean(j.signedOffAt);
  const after = j.photos.filter((p) => p.stage === "after");
  const intake = j.photos.filter((p) => p.stage === "client_intake");
  const inv = j.invoices[0];
  const path = `/portal/jobs/${code}`;
  const crewNames = [j.lead?.name.split(" ")[0], ...j.crew.map((c) => c.user.name.split(" ")[0])].filter(Boolean);

  return (
    <div className="grid gap-6">
      <Link href="/portal" className="text-sm text-brand">← Your jobs</Link>
      {isNew && <p className="rounded-xl bg-green-50 border border-green-200 p-4 text-sm"><b>Request sent.</b> The office will review your photos and send a firm price, usually the same day. You&rsquo;ll book by paying the deposit here.</p>}
      <header className="flex flex-wrap justify-between gap-3 items-start">
        <div><p className="text-sm text-mute">{j.code} · <span className="capitalize">{j.sector}</span> · {PHASES[j.phase]}</p><h1 className="h1">{j.site.address}{j.site.unit ? `, ${j.site.unit}` : ""}, {j.site.city}</h1></div>
        <StatusBadge status={j.status} who="client" />
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
          {/* Quote / booking */}
          {j.status === "requested" && (
            <section className="card grid gap-2">
              <h2 className="h2">Estimated {money(j.quoteLow)} to {money(j.quoteHigh)} + HST</h2>
              <p className="text-sm text-mute">The office is reviewing your photos to confirm a firm price.</p>
            </section>
          )}
          {j.status === "quoted" && (
            <section className="card-w grid gap-3 border-brand">
              <h2 className="h2">Your quote: {money(j.quoteTotal)} + HST</h2>
              <table className="tbl"><tbody>
                {lines.map(([l, v], i) => <tr key={i}><td>{l}</td><td className="text-right tabular-nums">{money(v)}</td></tr>)}
                <tr><td>HST (13%)</td><td className="text-right tabular-nums">{money(hst)}</td></tr>
                <tr><td className="font-bold">Total</td><td className="text-right font-bold tabular-nums">{money((j.quoteTotal ?? 0) + hst)}</td></tr>
              </tbody></table>
              <p className="text-sm">{date(j.scheduledStart)}, arriving {j.arrivalWindow}. Book by paying a {Math.round(s.depositRate * 100)}% deposit; the balance is invoiced after the final walkthrough.</p>
              <form action={payDeposit}><input type="hidden" name="code" value={j.code} /><button className="btn-hv w-full sm:w-auto">Book and pay {money(deposit)} deposit</button></form>
              {!process.env.STRIPE_SECRET_KEY && <p className="text-xs text-mute">Test mode: no card is charged.</p>}
            </section>
          )}

          {/* Live progress */}
          {["scheduled", "in_progress", "qc_review"].includes(j.status) && (
            <section className="card grid gap-2">
              <h2 className="h2">{j.status === "scheduled" ? "Crew assigned" : j.status === "qc_review" ? "Final quality check" : "Cleaning in progress"}</h2>
              <p className="text-sm">{date(j.scheduledStart)}, {j.arrivalWindow}. Crew: {crewNames.join(", ") || "being assigned"}{j.lead ? ` (lead: ${j.lead.name.split(" ")[0]})` : ""}.</p>
              {secs.length > 0 && j.status !== "scheduled" && <div className="flex items-center gap-3 text-sm"><span>Areas passed our photo quality check</span><Progress value={secs.filter((x) => sectionDone(x.status)).length} max={secs.length} /></div>}
            </section>
          )}

          {j.damage.length > 0 && (
            <section className="card text-sm"><h2 className="font-semibold">Logged on arrival, before work started</h2><ul className="list-disc pl-5 mt-1">{j.damage.map((d) => <li key={d.id}>{dateTime(d.at)}: {d.note}</li>)}</ul></section>
          )}

          {signed && (
            <section className="card-w grid gap-3">
              <h2 className="h2">After photos</h2>
              <p className="text-sm text-mute">Every area passed our photo quality check and the crew lead&rsquo;s walkthrough on {dateTime(j.signedOffAt)}</p>
              <PhotoGrid photos={after} />
            </section>
          )}

          {inv && (
            <section className="card-w grid gap-2">
              <div className="flex justify-between items-center"><h2 className="h2">Invoice {inv.number}</h2><Badge tone={inv.status === "paid" ? "ok" : "info"}>{inv.status === "paid" ? `Paid ${date(inv.paidAt)}` : `Due ${date(inv.dueAt)}`}</Badge></div>
              <table className="tbl"><tbody>
                {parse<[string, number][]>(inv.lines, []).map(([l, v], i) => <tr key={i}><td>{l}</td><td className="text-right tabular-nums">{money(v)}</td></tr>)}
                <tr><td>Subtotal</td><td className="text-right tabular-nums">{money(inv.subtotal)}</td></tr>
                <tr><td>HST (13%)</td><td className="text-right tabular-nums">{money(inv.hst)}</td></tr>
                <tr><td>Deposit paid</td><td className="text-right tabular-nums">−{money(inv.credited)}</td></tr>
                <tr><td className="font-bold">Balance</td><td className="text-right font-bold tabular-nums">{money(inv.balance)}</td></tr>
              </tbody></table>
              {inv.status !== "paid" && <form action={payInvoice}><input type="hidden" name="code" value={j.code} /><button className="btn-pri">Pay {money(inv.balance)}</button><span className="text-xs text-mute ml-2">Or pay by e-Transfer; the office marks it paid.</span></form>}
            </section>
          )}

          {(j.status === "paid" || j.status === "invoiced") && !j.review && (
            <section className="card-w grid gap-3">
              <h2 className="h2">How did we do?</h2>
              <form action={leaveReview} className="grid gap-3">
                <input type="hidden" name="code" value={j.code} />
                <fieldset className="flex flex-wrap gap-x-4 gap-y-2" aria-label="Rating">{[5, 4, 3, 2, 1].map((r) => <label key={r} className="flex items-center gap-1 text-sm"><input type="radio" name="rating" value={r} defaultChecked={r === 5} className="size-4" />{"★".repeat(r)}</label>)}</fieldset>
                <label className="label">Comments<textarea name="body" className="input" /></label>
                <button className="btn-pri justify-self-start">Send review</button>
              </form>
            </section>
          )}
          {j.review && <section className="card text-sm"><b>Your review:</b> {"★".repeat(j.review.rating)} {j.review.body}</section>}

          <section className="card-w"><h2 className="h2 mb-3">Messages with the office</h2><MessageThread code={j.code} messages={j.messages} path={path} staff={false} /></section>
        </div>

        <aside className="grid gap-4">
          <section className="card">
            <h2 className="font-semibold mb-3">Progress</h2>
            <ol className="grid gap-0">
              {STATUSES.map(([k, label], i) => (
                <li key={k} className="grid grid-cols-[22px_1fr] gap-2 text-sm pb-2 relative">
                  <span aria-hidden className={`size-4 rounded-full border-[3px] mt-0.5 ${i < idx ? "bg-brand border-brand" : i === idx ? "bg-hv border-hv" : "bg-white border-line"}`} />
                  <span className={i <= idx ? "font-semibold" : "text-mute"}>{label}{i === idx && <span className="sr-only"> (current)</span>}</span>
                </li>
              ))}
            </ol>
          </section>
          <section className="card text-sm grid gap-1">
            <h2 className="font-semibold">Details</h2>
            <p>{j.sqft.toLocaleString("en-CA")} sq ft · {j.floors} floor{j.floors > 1 ? "s" : ""} · <span className="capitalize">{j.condition}</span></p>
            <p>Date: {date(j.scheduledStart)}, {j.arrivalWindow}</p>
            {j.site.access && <p>Access: {j.site.access}</p>}
            {paidDeposit > 0 && <p>Deposit paid: {money(paidDeposit)}</p>}
          </section>
          {intake.length > 0 && <section className="card"><h2 className="font-semibold mb-2 text-sm">Your photos</h2><PhotoGrid photos={intake} /></section>}
        </aside>
      </div>
    </div>
  );
}
