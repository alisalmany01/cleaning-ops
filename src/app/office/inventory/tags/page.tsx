import QRCode from "qrcode";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { PrintButton } from "@/components/PrintButton";

export const dynamic = "force-dynamic";

/** Printable sheet: one QR per equipment tag, plus a door sign per upcoming site. */
export default async function Tags() {
  await requireUser(["office"]);
  const [eq, jobs] = await Promise.all([
    db.equipment.findMany({ orderBy: { tag: "asc" } }),
    db.job.findMany({ where: { status: { in: ["booked", "scheduled", "in_progress"] } }, include: { site: true } }),
  ]);
  const tags = await Promise.all(eq.map(async (e) => ({ ...e, qr: await QRCode.toDataURL(`EQ:${e.tag}`, { margin: 1, width: 240 }) })));
  const signs = await Promise.all(jobs.map(async (j) => ({ ...j, qr: await QRCode.toDataURL(`SITE:${j.site.qrToken}`, { margin: 1, width: 320 }) })));
  return (
    <div className="grid gap-8">
      <div className="flex justify-between items-center print:hidden"><h1 className="h1">QR tags and door signs</h1><PrintButton /></div>
      <section>
        <h2 className="h2 mb-3">Equipment tags</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {tags.map((t) => (
            <div key={t.id} className="border border-line rounded-xl p-3 text-center break-inside-avoid">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={t.qr} alt={`QR code for ${t.tag}`} className="mx-auto w-32" />
              <div className="font-mono font-bold text-lg">{t.tag}</div><div className="text-xs">{t.name}</div>
            </div>
          ))}
        </div>
      </section>
      <section>
        <h2 className="h2 mb-3">Site door signs (GPS backup for check-in)</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          {signs.map((s) => (
            <div key={s.id} className="border-2 border-ink rounded-xl p-5 text-center break-inside-avoid">
              <div className="font-bold">Crew check-in</div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.qr} alt={`Check-in QR for ${s.site.address}`} className="mx-auto w-44 my-2" />
              <div>{s.site.address}, {s.site.city}</div><div className="text-xs text-mute">{s.code}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
