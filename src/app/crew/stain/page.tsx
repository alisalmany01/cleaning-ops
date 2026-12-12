import { StainHelper } from "./StainHelper";
import { aiLive } from "@/lib/ai";
import { db } from "@/lib/db";

export default async function Stain() {
  const supplies = await db.supply.findMany({ where: { safety: { not: null } } });
  return (
    <div className="grid gap-4">
      <header><h1 className="h1">Stain help</h1><p className="text-sm text-mute">Snap the spot up close. We identify the surface and the mess, then tell you what&rsquo;s safe to use.</p></header>
      <StainHelper demo={!aiLive()} />
      <section className="card-w text-sm">
        <h2 className="font-semibold">House rules</h2>
        <ul className="list-disc pl-5 mt-1 grid gap-1">
          <li>No steam on hardwood or laminate. Steam is for tile, grout and fixtures.</li>
          <li>Quartz and stone: warm water, plastic scraper, stone-safe cleaner. No acid, no green pads, no metal blades.</li>
          {supplies.map((s) => <li key={s.id}><b>{s.name}:</b> {s.safety}</li>)}
          <li>Always test in a hidden spot first.</li>
        </ul>
      </section>
    </div>
  );
}
