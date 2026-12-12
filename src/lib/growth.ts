import { db } from "./db";
import { parse } from "./json";

export type Tier = { name: string; min: number; amount: number | null };
export const LEVELS: Record<string, string> = { crew: "Crew member", senior: "Senior crew", lead: "Crew lead", trusted_lead: "Trusted lead" };

/** Promotion path. Thresholds are placeholders from the prototype, to be confirmed. */
export const PROMOTION = [
  { from: "crew", to: "senior", credits: 500, days: 90, passRate: 85, text: "500 credits over 90 days, 85% first-photo pass, required training done" },
  { from: "senior", to: "lead", credits: 900, days: 180, passRate: 88, text: "900 credits over 6 months, 88% first-photo pass, lead training, 3 shadowed walkthroughs" },
  { from: "lead", to: "trusted_lead", credits: 0, days: 90, passRate: 0, text: "3 months with no rejected overrides and no client callbacks" },
];

export async function staffStats(now = new Date()) {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const settings = await db.settings.findUniqueOrThrow({ where: { id: 1 } });
  const tiers = parse<Tier[]>(settings.bonusTiers, []).sort((a, b) => b.min - a.min);
  const staff = await db.user.findMany({ where: { role: { in: ["lead", "crew"] }, active: true }, orderBy: { name: "asc" } });
  const required = await db.trainingModule.findMany({ where: { required: true } });
  return Promise.all(
    staff.map(async (u) => {
      const [month, d90, photos, rejected, jobs, prog] = await Promise.all([
        db.creditEvent.aggregate({ where: { userId: u.id, at: { gte: monthStart } }, _sum: { points: true } }),
        db.creditEvent.aggregate({ where: { userId: u.id, at: { gte: new Date(+now - 90 * 864e5) } }, _sum: { points: true } }),
        db.photo.findMany({ where: { takenById: u.id, sectionId: { not: null }, qcResult: { not: null }, takenAt: { gte: new Date(+now - 90 * 864e5) } }, orderBy: { takenAt: "asc" }, select: { sectionId: true, qcResult: true } }),
        db.override.count({ where: { leadId: u.id, status: "rejected", decidedAt: { gte: monthStart } } }),
        db.job.count({ where: { signedOffAt: { gte: monthStart }, OR: [{ leadId: u.id }, { crew: { some: { userId: u.id } } }] } }),
        db.trainingProgress.findMany({ where: { userId: u.id } }),
      ]);
      const first = new Map<string, string>();
      for (const p of photos) if (!first.has(p.sectionId!)) first.set(p.sectionId!, p.qcResult!);
      const passRate = first.size ? Math.round(([...first.values()].filter((r) => r === "pass").length / first.size) * 100) : null;
      const credits = month._sum.points ?? 0;
      const tier = tiers.find((t) => credits >= t.min) ?? null;
      const nextTier = [...tiers].reverse().find((t) => credits < t.min) ?? null;
      const trainingDone = required.filter((m) => m.forLevel === "crew").every((m) => prog.some((p) => p.moduleId === m.id && p.status === "done" && (!p.dueAt || p.dueAt > now)));
      const overdue = prog.filter((p) => p.dueAt && p.dueAt < now).length;
      const promo = PROMOTION.find((p) => p.from === (u.level ?? "crew"));
      let next = promo ? `Working toward ${LEVELS[promo.to]}` : "Top level";
      let ready = false;
      if (promo && promo.credits) {
        ready = (d90._sum.points ?? 0) >= promo.credits && (passRate ?? 0) >= promo.passRate && trainingDone;
        if (ready) next = `Ready: ${LEVELS[promo.to]}`;
      } else if (promo && u.level === "lead") {
        next = u.trusted ? "Trusted" : "On office approval";
      }
      if (overdue) next = "Training refresher overdue";
      return { u, credits, credits90: d90._sum.points ?? 0, passRate, rejected, jobs, tier, nextTier, next, ready, overdue, trainingDone };
    }),
  );
}
