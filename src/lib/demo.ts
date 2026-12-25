export const DEMO_ACCOUNTS = [
  ["office@demo.test", "Office", "Dashboard, jobs, approvals, inventory, crew"],
  ["maria@demo.test", "Crew lead", "Maria: check-in, room photos, overrides, sign-off"],
  ["dev@demo.test", "Crew member", "Dev: today's job, photo checks, gear, training"],
  ["client@demo.test", "Client", "Builder: quotes, bookings, tracker, invoices"],
] as const;

/** One-click demo sign-in needs no password, so a hosted server only shows it when asked to. */
export const demoLoginsOn = () =>
  process.env.NODE_ENV === "production" || process.env.HOSTED ? process.env.DEMO_LOGINS === "on" : process.env.DEMO_LOGINS !== "off";
