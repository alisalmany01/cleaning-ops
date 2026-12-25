import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** The host calls this to decide whether a deploy is healthy. */
export async function GET() {
  try {
    await db.settings.count();
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
