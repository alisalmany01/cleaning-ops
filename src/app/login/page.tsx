export const dynamic = "force-dynamic";

import { LoginForm } from "./LoginForm";
import { demoLogin } from "./actions";
import { db } from "@/lib/db";

const DEMOS = [
  ["office@demo.test", "Office", "Dashboard, jobs, approvals, inventory, crew"],
  ["maria@demo.test", "Crew lead", "Maria: check-in, room photos, overrides, sign-off"],
  ["dev@demo.test", "Crew member", "Dev: today's job, photo checks, gear, training"],
  ["client@demo.test", "Client", "Builder: quotes, bookings, tracker, invoices"],
] as const;

export default async function LoginPage() {
  const s = await db.settings.findUnique({ where: { id: 1 } });
  const demos = process.env.DEMO_LOGINS !== "off";
  return (
    <main className="min-h-dvh grid md:grid-cols-2">
      <section className="bg-deep text-white p-8 md:p-14 flex flex-col justify-between gap-8">
        <div className="font-extrabold text-xl">{s?.companyName ?? "[Company name]"}</div>
        <div>
          <h1 className="text-4xl md:text-5xl font-extrabold leading-tight">Post-construction cleaning, run properly.</h1>
          <p className="text-blue-100 mt-4 max-w-md">Quotes, scheduling, crew check-in, room-by-room photo QC, equipment tracking and invoicing in one place. Residential and commercial across the GTA.</p>
        </div>
        <p className="text-sm text-blue-200">Office · Crew · Client portal</p>
      </section>
      <section className="p-8 md:p-14 grid content-center gap-8 max-w-lg w-full mx-auto">
        <div>
          <h2 className="h1">Sign in</h2>
          <p className="text-mute mt-1">Staff and clients use the same sign-in. You land on your own dashboard.</p>
        </div>
        <LoginForm />
        {demos && (
          <div className="grid gap-2">
            <h3 className="text-sm font-semibold text-mute">Try a demo account</h3>
            {DEMOS.map(([email, role, desc]) => (
              <form key={email} action={demoLogin}>
                <input type="hidden" name="email" value={email} />
                <button className="w-full text-left card-w !p-3 hover:border-brand flex justify-between items-center gap-3">
                  <span><b className="block">{role}</b><span className="text-sm text-mute">{desc}</span></span>
                  <span aria-hidden className="text-brand font-bold">→</span>
                </button>
              </form>
            ))}
            <p className="text-xs text-mute">Demo password for every account: demo1234</p>
          </div>
        )}
      </section>
    </main>
  );
}
