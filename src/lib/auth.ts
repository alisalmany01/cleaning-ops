import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { db } from "./db";

const COOKIE = "co_session";
const MAX_AGE = 60 * 60 * 24 * 14;

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set (32+ chars)");
  return s;
}
function sign(payload: string) {
  return crypto.createHmac("sha256", secret()).update(payload).digest("base64url");
}

export async function createSession(userId: string) {
  const exp = Date.now() + MAX_AGE * 1000;
  const payload = `${userId}.${exp}`;
  (await cookies()).set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    // The sample-data preview runs inside another site's frame, where browsers drop ordinary cookies.
    ...(process.env.SAMPLE_DATA
      ? { sameSite: "none", secure: true, partitioned: true }
      : { sameSite: "lax", secure: process.env.NODE_ENV === "production" }),
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

export async function currentUser() {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [id, exp, sig] = raw.split(".");
  if (!id || !exp || !sig) return null;
  const expected = sign(`${id}.${exp}`);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  if (Number(exp) < Date.now()) return null;
  const user = await db.user.findUnique({ where: { id } });
  return user?.active ? user : null;
}

export type Role = "office" | "lead" | "crew" | "client";
export const homeFor = (role: string) => (role === "office" ? "/office" : role === "client" ? "/portal" : "/crew");

export async function requireUser(roles?: Role[]) {
  const u = await currentUser();
  if (!u) redirect("/login");
  if (roles && !roles.includes(u.role as Role)) redirect(homeFor(u.role));
  return u;
}

export async function checkPassword(email: string, password: string) {
  const u = await db.user.findUnique({ where: { email: email.toLowerCase().trim() } });
  if (!u || !u.active) return null;
  return (await bcrypt.compare(password, u.passwordHash)) ? u : null;
}

export const hashPassword = (p: string) => bcrypt.hash(p, 10);
