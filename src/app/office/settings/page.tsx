import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { parse } from "@/lib/json";
import { saveSettings } from "../actions";
import type { Tier } from "@/lib/growth";
import { aiLive, MODEL } from "@/lib/ai";

export const dynamic = "force-dynamic";

export default async function Settings() {
  await requireUser(["office"]);
  const s = await db.settings.findUniqueOrThrow({ where: { id: 1 } });
  const tiers = parse<Tier[]>(s.bonusTiers, []);
  return (
    <div className="grid gap-6 max-w-3xl">
      <h1 className="h1">Settings</h1>
      <form action={saveSettings} className="grid gap-6">
        <section className="card-w grid gap-4">
          <h2 className="h2">Company</h2>
          <label className="label">Company name<input name="companyName" defaultValue={s.companyName} className="input" /></label>
        </section>
        <section className="card-w grid gap-4">
          <h2 className="h2">Crew rules</h2>
          <label className="label">Check-in radius (metres)<input name="geofenceMeters" type="number" min={5} defaultValue={s.geofenceMeters} className="input w-32" /><span className="text-mute font-normal">Crew outside this distance must scan the site&rsquo;s QR door sign.</span></label>
          <fieldset className="grid gap-2 text-sm"><legend className="font-medium mb-1">Lead overrides of &ldquo;Cleaning still required&rdquo;</legend>
            <label className="flex gap-2 items-start"><input type="radio" name="overrideMode" value="office_approval" defaultChecked={s.overrideMode === "office_approval"} className="mt-1" /><span><b>Office approves every override</b> (first 2 to 3 months)</span></label>
            <label className="flex gap-2 items-start"><input type="radio" name="overrideMode" value="trusted_leads" defaultChecked={s.overrideMode === "trusted_leads"} className="mt-1" /><span><b>Trusted leads sign off alone</b>; the office spot-checks. Other leads still need approval.</span></label>
          </fieldset>
          <label className="label">Auto-approve after (minutes, if the office doesn&rsquo;t answer)<input name="overrideFallbackMin" type="number" min={5} defaultValue={s.overrideFallbackMin} className="input w-32" /></label>
        </section>
        <section className="card-w grid gap-4">
          <h2 className="h2">Monthly bonus tiers</h2>
          <div className="grid sm:grid-cols-3 gap-4">{tiers.map((t) => (
            <fieldset key={t.name} className="card grid gap-2"><legend className="font-bold">{t.name}</legend>
              <label className="label">Min credits<input name={`min_${t.name}`} type="number" defaultValue={t.min} className="input" /></label>
              <label className="label">Bonus ($)<input name={`tier_${t.name}`} type="number" step="1" defaultValue={t.amount ?? ""} placeholder="Not set" className="input" /></label>
            </fieldset>
          ))}</div>
        </section>
        <button className="btn-pri justify-self-start">Save settings</button>
      </form>
      <section className="card text-sm grid gap-1">
        <h2 className="h2">Connections</h2>
        <p><b>AI photo checks:</b> {aiLive() ? `Live (${MODEL})` : "Demo mode. Add ANTHROPIC_API_KEY to the server environment to check real photos."}</p>
        <p><b>Card payments:</b> {process.env.STRIPE_SECRET_KEY ? "Stripe connected" : "Test mode. Deposits and invoices are recorded without charging a card."}</p>
        <p><b>Tax:</b> HST {Math.round(s.hstRate * 100)}% · Deposit {Math.round(s.depositRate * 100)}%</p>
      </section>
    </div>
  );
}
