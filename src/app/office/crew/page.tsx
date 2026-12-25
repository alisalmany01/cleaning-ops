import { staffStats, LEVELS, PROMOTION } from "@/lib/growth";
import { CREDIT_RULES } from "@/lib/credits";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { parse } from "@/lib/json";
import { Badge } from "@/components/ui";
import { updateStaff, addStaff } from "../actions";
import type { Tier } from "@/lib/growth";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function Crew() {
  await requireUser(["office"]);
  const stats = (await staffStats()).sort((a, b) => b.credits - a.credits);
  const s = await db.settings.findUniqueOrThrow({ where: { id: 1 } });
  const tiers = parse<Tier[]>(s.bonusTiers, []);
  const month = new Date().toLocaleDateString("en-CA", { month: "long" });
  return (
    <div className="grid gap-6">
      <header><h1 className="h1">Crew credits and growth</h1><p className="text-mute">{month} so far. Credits come from the app&rsquo;s own records: photo checks, sign-offs, client reviews, check-ins and gear scans.</p></header>
      <section className="card-w !p-0 overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Crew member</th><th className="text-right">Credits</th><th className="text-right">Jobs signed off</th><th className="text-right">First-photo pass (90 d)</th><th className="text-right">Overrides rejected</th><th>Bonus tier</th><th>Next step</th><th>Level</th></tr></thead>
          <tbody>{stats.map((r) => (
            <tr key={r.u.id}>
              <td className="font-semibold">{r.u.name}<div className="text-mute font-normal">{LEVELS[r.u.level ?? "crew"]}</div></td>
              <td className="text-right tabular-nums font-bold">{r.credits}</td>
              <td className="text-right tabular-nums">{r.jobs}</td>
              <td className="text-right tabular-nums">{r.passRate == null ? "—" : `${r.passRate}%`}</td>
              <td className="text-right tabular-nums">{r.u.role === "lead" ? r.rejected : "n/a"}</td>
              <td>{r.tier ? <Badge tone="info">{r.tier.name}</Badge> : <span className="text-mute">Not yet</span>}</td>
              <td>{r.ready ? <Badge tone="ok">{r.next}</Badge> : r.overdue ? <Badge tone="bad">{r.next}</Badge> : r.next}</td>
              <td>
                <form action={updateStaff} className="flex gap-1"><input type="hidden" name="id" value={r.u.id} />
                  <select name="level" defaultValue={r.u.level ?? "crew"} className="input !min-h-9 !py-1 text-sm" aria-label={`Level for ${r.u.name}`}>{Object.entries(LEVELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                  <button className="btn !min-h-9 !px-2">Save</button>
                </form>
              </td>
            </tr>
          ))}</tbody>
        </table>
      </section>
      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <section className="card-w text-sm">
          <h2 className="h2">How credits work</h2>
          <p className="text-xs text-mute mb-2">Point values are placeholders until you confirm them.</p>
          <h3 className="font-semibold mt-2">Earn</h3>
          <ul className="grid gap-1"><li>+{CREDIT_RULES.jobSignedOff} job signed off (each crew member)</li><li>+{CREDIT_RULES.firstPhotoPass} section passed on the first photo</li><li>+{CREDIT_RULES.fiveStarReview} five-star client review</li><li>+{CREDIT_RULES.trainingDone} training module finished</li><li>+{CREDIT_RULES.onTimeCheckIn} on-time check-in</li></ul>
          <h3 className="font-semibold mt-3">Lose</h3>
          <ul className="grid gap-1"><li>{CREDIT_RULES.callback} client callback or rework visit</li><li>{CREDIT_RULES.overrideRejected} override rejected by the office</li><li>{CREDIT_RULES.gearNotReturned} gear not scanned back</li><li>{CREDIT_RULES.lateCheckIn} late check-in</li></ul>
        </section>
        <section className="card-w text-sm">
          <h2 className="h2">Monthly bonus tiers</h2>
          <ul className="grid gap-2 mt-2">{tiers.map((t) => <li key={t.name} className="flex justify-between"><span><b>{t.name}</b> · {t.min}+ credits</span><span>{t.amount == null ? <Badge tone="hv">$ amount not set</Badge> : `$${t.amount}`}</span></li>)}</ul>
          <p className="text-mute mt-3">A safety incident or a no-show that month skips the bonus, whatever the credits. <Link href="/office/settings" className="text-brand">Set amounts →</Link></p>
        </section>
        <section className="card-w text-sm">
          <h2 className="h2">Promotion path</h2>
          <ul className="grid gap-2 mt-2">{PROMOTION.map((p) => <li key={p.from}><b>{LEVELS[p.from]} → {LEVELS[p.to]}</b><br />{p.text}</li>)}</ul>
        </section>
      </div>
      <section className="card-w">
        <h2 className="h2">Add a crew member</h2>
        <form action={addStaff} className="grid sm:grid-cols-5 gap-3 mt-3 items-end">
          <label className="label">Name<input name="name" className="input" required /></label>
          <label className="label">Email<input name="email" type="email" className="input" required /></label>
          <label className="label">Phone<input name="phone" className="input" /></label>
          <label className="label">Temporary password<input name="password" minLength={8} className="input" required /></label>
          <label className="label">Level<select name="level" className="input"><option value="crew">Crew member</option><option value="senior">Senior crew</option><option value="lead">Crew lead</option></select></label>
          <button className="btn-pri sm:col-span-5 justify-self-start">Add</button>
        </form>
      </section>
    </div>
  );
}
