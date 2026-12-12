import Link from "next/link";
import { statusLabel } from "@/lib/format";

type Tone = "ok" | "warn" | "bad" | "info" | "mute" | "hv";
const TONES: Record<Tone, string> = {
  ok: "bg-green-100 text-ok",
  warn: "bg-amber-100 text-warn",
  bad: "bg-red-100 text-bad",
  info: "bg-blue-100 text-deep",
  mute: "bg-panel text-mute",
  hv: "bg-orange-100 text-[#8a3300]",
};
export function Badge({ tone = "mute", children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${TONES[tone]}`}>{children}</span>;
}

const STATUS_TONE: Record<string, Tone> = {
  requested: "hv", quoted: "info", booked: "info", scheduled: "info", in_progress: "warn", qc_review: "warn",
  complete: "ok", invoiced: "info", paid: "ok", reviewed: "ok",
};
export function StatusBadge({ status, who = "office" }: { status: string; who?: "office" | "client" }) {
  return <Badge tone={STATUS_TONE[status] ?? "mute"}>{statusLabel(status, who)}</Badge>;
}

const SECTION_TONE: Record<string, [Tone, string]> = {
  todo: ["mute", "Not started"],
  pass: ["ok", "✓ Pass"],
  reclean: ["bad", "Cleaning still required"],
  override_pending: ["warn", "Override: waiting on office"],
  override_approved: ["ok", "✓ Override approved"],
  override_rejected: ["bad", "Override rejected"],
};
export function SectionBadge({ status }: { status: string }) {
  const [t, l] = SECTION_TONE[status] ?? ["mute", status];
  return <Badge tone={t}>{l}</Badge>;
}

/** KPI tile: one number, a label, optional context line. */
export function Stat({ label, value, sub, tone, href }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: Tone; href?: string }) {
  const inner = (
    <div className="card h-full">
      <div className="text-sm text-mute font-medium">{label}</div>
      <div className={`text-3xl font-extrabold mt-1 tabular-nums ${tone === "bad" ? "text-bad" : tone === "warn" ? "text-warn" : ""}`}>{value}</div>
      {sub && <div className="text-sm text-mute mt-1">{sub}</div>}
    </div>
  );
  return href ? <Link href={href} className="block hover:ring-2 hover:ring-brand/30 rounded-2xl">{inner}</Link> : inner;
}

export function Progress({ value, max, label }: { value: number; max: number; label?: string }) {
  const pct = max ? Math.round((value / max) * 100) : 0;
  return (
    <div className="flex items-center gap-2 min-w-28" title={`${value} of ${max}`}>
      <div className="h-2 flex-1 rounded bg-line overflow-hidden" role="progressbar" aria-valuenow={value} aria-valuemax={max} aria-label={label}>
        <div className="h-full bg-brand rounded" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs tabular-nums text-mute whitespace-nowrap">{value}/{max}</span>
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="text-sm text-mute py-6 text-center">{children}</div>;
}

export function DemoNote({ children }: { children: React.ReactNode }) {
  return <div className="text-xs rounded-lg bg-orange-50 border border-orange-200 text-[#7a2e00] px-3 py-2">{children}</div>;
}
