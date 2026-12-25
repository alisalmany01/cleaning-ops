import "server-only";

/** Sign-in throttle: 10 tries per email per 15 minutes. In memory, which is enough for one server. */
const WINDOW = 15 * 60000;
const MAX = 10;
const tries = new Map<string, { n: number; until: number }>();

export function allowAttempt(key: string) {
  const now = Date.now();
  if (tries.size > 5000) for (const [k, v] of tries) if (v.until < now) tries.delete(k);
  const t = tries.get(key);
  if (!t || t.until < now) {
    tries.set(key, { n: 1, until: now + WINDOW });
    return true;
  }
  return ++t.n <= MAX;
}

export const clearAttempts = (key: string) => void tries.delete(key);
