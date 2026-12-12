"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";

/** Messages on a job thread. Clients only see/post non-internal messages on their own jobs. */
export async function postMessage(fd: FormData) {
  const u = await requireUser();
  const code = String(fd.get("code"));
  const body = String(fd.get("body") ?? "").trim();
  if (!body) return;
  const job = await db.job.findUniqueOrThrow({ where: { code }, include: { crew: true } });
  const allowed = u.role === "office" || job.clientId === u.id || job.leadId === u.id || job.crew.some((c) => c.userId === u.id);
  if (!allowed) throw new Error("Not your job");
  const internal = u.role !== "client" && fd.get("internal") === "on";
  await db.message.create({ data: { jobId: job.id, authorId: u.id, body: body.slice(0, 4000), internal } });
  revalidatePath(String(fd.get("path") ?? "/"));
}
