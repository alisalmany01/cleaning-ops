const TZ = "America/Toronto";

export const money = (cents: number | null | undefined) =>
  cents == null
    ? "—"
    : (cents / 100).toLocaleString("en-CA", { style: "currency", currency: "CAD" });

export const dollars = (cents: number) =>
  (cents / 100).toLocaleString("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 });

export const date = (d: Date | null | undefined) =>
  d ? d.toLocaleDateString("en-CA", { timeZone: TZ, weekday: "short", month: "short", day: "numeric" }) : "Not set";

export const time = (d: Date | null | undefined) =>
  d ? d.toLocaleTimeString("en-CA", { timeZone: TZ, hour: "numeric", minute: "2-digit" }) : "";

export const dateTime = (d: Date | null | undefined) => (d ? `${date(d)}, ${time(d)}` : "");

export const PHASES: Record<string, string> = {
  rough: "Rough clean",
  final: "Final clean",
  touchup: "Touch-up clean",
  full: "Full package",
};

export const STATUSES: [string, string, string][] = [
  // key, client label, office label
  ["requested", "Request sent", "New request"],
  ["quoted", "Quote ready", "Quoted"],
  ["booked", "Booked, deposit paid", "Booked"],
  ["scheduled", "Crew assigned", "Scheduled"],
  ["in_progress", "Cleaning in progress", "In progress"],
  ["qc_review", "Quality check", "QC review"],
  ["complete", "Complete", "Complete"],
  ["invoiced", "Invoice sent", "Invoiced"],
  ["paid", "Paid", "Paid"],
  ["reviewed", "Review left", "Reviewed"],
];
export const statusIndex = (s: string) => STATUSES.findIndex((x) => x[0] === s);
export const statusLabel = (s: string, who: "client" | "office" = "office") =>
  STATUSES.find((x) => x[0] === s)?.[who === "client" ? 1 : 2] ?? s;

export const SECTION_LABEL: Record<string, string> = {
  todo: "Not started",
  reclean: "Cleaning still required",
  pass: "Pass",
  override_pending: "Lead override, waiting on office",
  override_approved: "Override approved",
  override_rejected: "Override rejected, re-clean",
};
export const sectionDone = (s: string) => s === "pass" || s === "override_approved";

/** Start and end of "today" (or offset days) in Toronto time, as UTC Dates. */
export function torontoDay(offsetDays = 0, base = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23", timeZoneName: "shortOffset" }).formatToParts(base);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  const off = get("timeZoneName").replace("GMT", "") || "+0";
  const sign = off.startsWith("-") ? -1 : 1;
  const [h, m = "0"] = off.replace(/[+-]/, "").split(":");
  const offsetMin = sign * (Number(h) * 60 + Number(m));
  const midnightUtc = Date.UTC(Number(get("year")), Number(get("month")) - 1, Number(get("day")) + offsetDays) - offsetMin * 60000;
  return { start: new Date(midnightUtc), end: new Date(midnightUtc + 864e5) };
}
