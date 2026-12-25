// Starts the site: `npm start` in production, `npm run dev` for development.
// On a host it first prepares the database, so a new copy needs no manual setup.
//
// Google AI Studio provides its PostgreSQL as SQL_HOST, SQL_DB_NAME, SQL_USER and
// SQL_PASSWORD, plus SQL_ADMIN_USER and SQL_ADMIN_PASSWORD for creating tables.
// Everywhere else, set DATABASE_URL. With neither, `npm run dev` uses sample data in
// memory that resets on every start, and `npm start` refuses to run.
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";

const mode = process.argv[2] === "dev" ? "dev" : "start";
const env = process.env;
for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f); // never overrides the host's own values

function sqlUrl(user, password) {
  const q = new URLSearchParams({ connection_limit: "5", connect_timeout: "30" });
  const socket = env.SQL_HOST.startsWith("/");
  if (socket) q.set("host", env.SQL_HOST);
  const host = socket ? "localhost" : env.SQL_HOST;
  return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password ?? "")}@${host}/${encodeURIComponent(env.SQL_DB_NAME)}?${q}`;
}

function run(cmd, args, extra = {}) {
  return spawnSync(cmd, args, { stdio: "inherit", env: { ...env, ...extra } }).status === 0;
}

let adminUrl = env.DATABASE_URL;
if (!env.DATABASE_URL && env.SQL_HOST) {
  env.DATABASE_URL = sqlUrl(env.SQL_USER, env.SQL_PASSWORD);
  adminUrl = env.SQL_ADMIN_USER ? sqlUrl(env.SQL_ADMIN_USER, env.SQL_ADMIN_PASSWORD) : env.DATABASE_URL;
  env.PHOTO_STORE ||= "database"; // this host has no permanent disk
  env.HOSTED = "1"; // the preview shares the live database, so it gets the live rules too
}
env.TZ ||= "America/Toronto";

let sampleDb;
if (!env.DATABASE_URL && mode === "dev") {
  const port = "55432";
  sampleDb = spawn(process.execPath, ["scripts/sample-db.mjs", port], { stdio: ["ignore", "pipe", "inherit"] });
  const [first] = await Promise.race([once(sampleDb.stdout, "data"), once(sampleDb, "exit")]);
  if (!String(first).includes("ready")) process.exit(1);
  env.DATABASE_URL = adminUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres?connection_limit=1&pgbouncer=true`;
  env.PHOTO_STORE = "database";
  env.SAMPLE_DATA = "1";
}

if (env.HOSTED || env.SAMPLE_DATA || mode === "start") {
  if (!env.DATABASE_URL) {
    console.error("No database. Add a PostgreSQL (Cloud SQL) database to this app, or set DATABASE_URL.");
    process.exit(1);
  }
  // A sleeping database can take a moment to wake up.
  let ready = false;
  for (let i = 0; i < 5 && !ready; i++) {
    if (i) await new Promise((r) => setTimeout(r, 3000));
    ready = run("npx", ["prisma", "migrate", "deploy"], { DATABASE_URL: adminUrl });
  }
  if (!ready) process.exit(1);

  if (adminUrl !== env.DATABASE_URL) {
    const admin = new PrismaClient({ datasourceUrl: adminUrl });
    const role = `"${env.SQL_USER.replaceAll('"', '""')}"`;
    await admin.$executeRawUnsafe(`GRANT USAGE ON SCHEMA public TO ${role}`);
    await admin.$executeRawUnsafe(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${role}`);
    await admin.$disconnect();
  }
  if (!run("npx", ["tsx", "prisma/seed.ts", "--if-empty"])) process.exit(1);

  if (!env.SESSION_SECRET) {
    const db = new PrismaClient();
    await db.appSecret.createMany({ data: [{ key: "session", value: crypto.randomBytes(32).toString("hex") }], skipDuplicates: true });
    env.SESSION_SECRET = (await db.appSecret.findUniqueOrThrow({ where: { key: "session" } })).value;
    await db.$disconnect();
  }
}

const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", mode, ...(mode === "dev" ? ["--turbopack"] : []), "-H", "0.0.0.0"], { stdio: "inherit", env });
for (const s of ["SIGTERM", "SIGINT"]) process.on(s, () => child.kill(s));
process.on("exit", () => sampleDb?.kill());
child.on("exit", (code) => process.exit(code ?? 0));
