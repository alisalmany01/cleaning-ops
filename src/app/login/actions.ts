"use server";
import { redirect } from "next/navigation";
import { checkPassword, createSession, destroySession, homeFor } from "@/lib/auth";
import { db } from "@/lib/db";

export async function login(_: unknown, fd: FormData) {
  const u = await checkPassword(String(fd.get("email") ?? ""), String(fd.get("password") ?? ""));
  if (!u) return { error: "Email or password is wrong." };
  await createSession(u.id);
  redirect(homeFor(u.role));
}

export async function demoLogin(fd: FormData) {
  if (process.env.DEMO_LOGINS === "off") throw new Error("Demo logins are disabled");
  const u = await db.user.findUnique({ where: { email: String(fd.get("email")) } });
  if (!u) throw new Error("Demo user missing. Run npm run db:seed");
  await createSession(u.id);
  redirect(homeFor(u.role));
}

export async function logout() {
  await destroySession();
  redirect("/login");
}
