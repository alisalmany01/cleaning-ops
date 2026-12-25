"use server";
import { redirect } from "next/navigation";
import { checkPassword, createSession, destroySession, homeFor } from "@/lib/auth";
import { db } from "@/lib/db";
import { DEMO_ACCOUNTS, demoLoginsOn } from "@/lib/demo";
import { allowAttempt, clearAttempts } from "@/lib/throttle";

export async function login(_: unknown, fd: FormData) {
  const email = String(fd.get("email") ?? "").toLowerCase().trim();
  if (!allowAttempt(email)) return { error: "Too many tries. Wait 15 minutes and try again." };
  const u = await checkPassword(email, String(fd.get("password") ?? ""));
  if (!u) return { error: "Email or password is wrong." };
  clearAttempts(email);
  await createSession(u.id);
  redirect(homeFor(u.role));
}

export async function demoLogin(fd: FormData) {
  const email = String(fd.get("email"));
  if (!demoLoginsOn() || !DEMO_ACCOUNTS.some(([e]) => e === email)) throw new Error("Demo logins are disabled");
  const u = await db.user.findUnique({ where: { email } });
  if (!u) throw new Error("Demo user missing. Run npm run db:seed");
  await createSession(u.id);
  redirect(homeFor(u.role));
}

export async function logout() {
  await destroySession();
  redirect("/login");
}
