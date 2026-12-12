import { readUpload } from "@/lib/storage";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", mp4: "video/mp4", mov: "video/quicktime" };

export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const u = await currentUser();
  if (!u) return new Response("Unauthorized", { status: 401 });
  const { name } = await params;
  if (u.role === "client") {
    const owns = await db.photo.findFirst({ where: { path: name, job: { clientId: u.id } }, select: { id: true } });
    if (!owns) return new Response("Not found", { status: 404 });
  }
  try {
    const buf = await readUpload(name);
    return new Response(new Uint8Array(buf), { headers: { "content-type": TYPES[name.split(".").pop()!] ?? "application/octet-stream", "cache-control": "private, max-age=86400" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
