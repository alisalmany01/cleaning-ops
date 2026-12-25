import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Badge } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function Training() {
  await requireUser(["office"]);
  const [mods, staff] = await Promise.all([
    db.trainingModule.findMany({ orderBy: { title: "asc" } }),
    db.user.findMany({ where: { role: { in: ["lead", "crew"] }, active: true }, include: { training: true }, orderBy: { name: "asc" } }),
  ]);
  const now = new Date();
  return (
    <div className="grid gap-6">
      <header><h1 className="h1">Training</h1><p className="text-mute">Required modules per person. Photo-check failures suggest extra modules to crew automatically.</p></header>
      <section className="card-w !p-0 overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Crew member</th>{mods.map((m) => <th key={m.id} className="!whitespace-normal min-w-28">{m.title}{!m.required && <span className="block text-xs font-normal">optional</span>}{m.forLevel === "lead" && <span className="block text-xs font-normal">leads</span>}</th>)}</tr></thead>
          <tbody>{staff.map((u) => (
            <tr key={u.id}><td className="font-semibold whitespace-nowrap">{u.name}</td>
              {mods.map((m) => {
                const p = u.training.find((t) => t.moduleId === m.id);
                if (!p) return <td key={m.id}>{m.forLevel === "lead" && u.role !== "lead" ? <span className="text-mute">—</span> : <Badge tone="mute">Not started</Badge>}</td>;
                if (p.dueAt && p.dueAt < now) return <td key={m.id}><Badge tone="bad">Refresh overdue</Badge></td>;
                return <td key={m.id}><Badge tone="ok">✓ Done</Badge></td>;
              })}
            </tr>
          ))}</tbody>
        </table>
      </section>
      <section className="grid md:grid-cols-2 gap-4">
        {mods.map((m) => <article key={m.id} className="card"><h2 className="font-bold">{m.title}</h2><p className="text-sm text-mute">{m.minutes} min{m.refreshDays ? ` · refresh every ${m.refreshDays} days` : ""}</p><p className="text-sm mt-2">{m.summary}</p></article>)}
      </section>
    </div>
  );
}
