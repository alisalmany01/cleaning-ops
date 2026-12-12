import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { staffStats, LEVELS, PROMOTION } from "@/lib/growth";
import { date } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function MyCredits() {
  const u = await requireUser(["lead", "crew"]);
  const me = (await staffStats()).find((s) => s.u.id === u.id)!;
  const recent = await db.creditEvent.findMany({ where: { userId: u.id }, orderBy: { at: "desc" }, take: 12 });
  const promo = PROMOTION.find((p) => p.from === (u.level ?? "crew"));
  const month = new Date().toLocaleDateString("en-CA", { month: "long" }).toUpperCase();
  return (
    <div className="grid gap-4">
      <header><p className="text-sm text-mute">{u.name} · {LEVELS[u.level ?? "crew"]}</p><h1 className="h1">My credits</h1></header>
      <section className="bg-deep text-white rounded-2xl p-5">
        <p className="text-xs font-bold text-blue-200">{month}{me.tier ? ` · ${me.tier.name} bonus unlocked` : ""}</p>
        <p className="text-5xl font-extrabold tabular-nums mt-1">{me.credits}</p>
        <p className="text-sm text-blue-100">{me.nextTier ? `${me.nextTier.min - me.credits} more for ${me.nextTier.name} this month` : "Top tier this month"}</p>
      </section>
      {promo && promo.credits > 0 && (
        <section className="card-w text-sm grid gap-1">
          <p className="text-xs font-bold text-mute uppercase">Promotion</p>
          <p className="font-semibold">{LEVELS[promo.to]}{me.ready ? ": ready for review" : ""}</p>
          <p>{me.credits90 >= promo.credits ? "✓" : "○"} {me.credits90} of {promo.credits} credits in {promo.days} days</p>
          <p>{(me.passRate ?? 0) >= promo.passRate ? "✓" : "○"} {me.passRate ?? 0}% first-photo pass (need {promo.passRate}%)</p>
          <p>{me.trainingDone ? "✓" : "○"} Required training done</p>
          {me.ready && <p className="text-mute">The office will book a quick chat with you.</p>}
        </section>
      )}
      <section className="card-w">
        <h2 className="h2">Recent</h2>
        <ul className="grid gap-1 mt-2 text-sm">{recent.map((e) => <li key={e.id} className="flex justify-between gap-2"><span>{e.reason} <span className="text-mute">· {date(e.at)}</span></span><b className={e.points < 0 ? "text-bad" : "text-ok"}>{e.points > 0 ? "+" : "−"}{Math.abs(e.points)}</b></li>)}</ul>
      </section>
    </div>
  );
}
