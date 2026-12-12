import { db } from "./db";

/** Point values are placeholders to be confirmed by the owners. */
export const CREDIT_RULES = {
  jobSignedOff: 10,
  firstPhotoPass: 2,
  fiveStarReview: 5,
  trainingDone: 5,
  onTimeCheckIn: 1,
  callback: -10,
  overrideRejected: -3,
  gearNotReturned: -2,
  lateCheckIn: -1,
} as const;

export async function award(userId: string, points: number, reason: string, jobId?: string) {
  await db.creditEvent.create({ data: { userId, points, reason, jobId } });
}

export async function monthCredits(userId: string, now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const r = await db.creditEvent.aggregate({ where: { userId, at: { gte: start } }, _sum: { points: true } });
  return r._sum.points ?? 0;
}
