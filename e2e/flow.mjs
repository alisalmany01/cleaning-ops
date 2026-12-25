import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
// Drives the whole job loop against a running server with freshly seeded data.
// Needs psql, DATABASE_URL, and TZ=America/Toronto to match the server.
const B = process.env.BASE_URL ?? "http://localhost:3000";
const PASSWORD = process.env.SEED_PASSWORD ?? "demo1234";
const out = new URL("./shots", import.meta.url).pathname;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--no-sandbox"] });
const sql = (q) => execFileSync("psql", [process.env.DATABASE_URL, "-At", "-c", q]).toString().trim();
const errors = [];
async function ctx(mobile = false) {
  const c = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } });
  const p = await c.newPage();
  p.on("pageerror", (e) => errors.push(`${p.url()}: ${e.message}`));
  p.on("console", (m) => { if (m.type() === "error" && !m.text().includes("caret-color")) /* added by screenshots */ errors.push(`${p.url()}: console ${m.text()}`); });
  return p;
}
async function login(p, email) {
  await p.goto(`${B}/login`);
  await p.fill('input[name="email"]', email);
  await p.fill('input[name="password"]', PASSWORD);
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  await p.waitForURL((u) => !u.pathname.startsWith("/login"));
}
const shot = (p, n, full = true) => p.screenshot({ path: `${out}/${n}.png`, fullPage: full });

// make a test photo
const tmp = await ctx();
await tmp.setContent('<div style="width:800px;height:600px;background:linear-gradient(#ddd,#999)"></div>');
await tmp.screenshot({ path: "/tmp/photo.jpg", type: "jpeg", clip: { x: 0, y: 0, width: 800, height: 600 } });

// 1. client requests a quote
const cl = await ctx();
await login(cl, "client@demo.test");
await shot(cl, "10-client-jobs");
await cl.goto(`${B}/portal/quote`);
await cl.fill('input[name="address"]', "45 Test Lane");
await cl.selectOption('select[name="city"]', "Vaughan");
await shot(cl, "11-client-quote-step1");
await cl.getByRole("button", { name: "Next" }).click();
await cl.fill('input[name="floors"]', "1");
for (const [lbl, n] of [["Fewer Bedrooms", 2], ["Fewer Full bathrooms", 1], ["Fewer Powder rooms", 1], ["Fewer Living or open areas", 1], ["Fewer Laundry, mudroom, storage", 1]]) for (let i = 0; i < n; i++) await cl.getByRole("button", { name: lbl }).click();
await shot(cl, "12-client-quote-rooms");
await cl.getByRole("button", { name: "Next" }).click();
await cl.setInputFiles('input[name="photos"]', "/tmp/photo.jpg");
await cl.getByRole("button", { name: "Next" }).click();
await cl.getByRole("button", { name: "Next" }).click();
await cl.getByRole("button", { name: "Send request" }).click();
await cl.waitForURL(/\/portal\/jobs\/PC-/);
const code = new URL(cl.url()).pathname.split("/").pop();
console.log("new job", code);
await shot(cl, "13-client-request-sent");

// 2. office sends quote
const of = await ctx();
await login(of, "office@demo.test");
await shot(of, "01-office-today");
await of.goto(`${B}/office/jobs/${code}`);
await shot(of, "02-office-quote-review");
await of.getByRole("button", { name: "Send firm quote to client" }).click();
await of.waitForLoadState("networkidle");

// 3. client books
await cl.goto(`${B}/portal/jobs/${code}`);
await shot(cl, "14-client-quote");
await cl.getByRole("button", { name: /Book and pay/ }).click();
await cl.waitForLoadState("networkidle");

// 4. office schedules for now
await of.goto(`${B}/office/jobs/${code}`);
const now = new Date(Date.now() - 5 * 60000); // started 5 min ago
const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
await of.fill('input[name="start"]', local);
await of.selectOption('select[name="leadId"]', { label: "Maria L. (trusted)" });
await of.locator('label', { hasText: "Dev S." }).locator("input").check();
await of.getByRole("button", { name: "Save" }).first().click();
await of.waitForLoadState("networkidle");
console.log("status after schedule", sql(`select status from "Job" where code='${code}'`));
const token = sql(`select "qrToken" from "Site" s join "Job" j on j."siteId"=s.id where j.code='${code}'`);

// 5. crew checks in
const dev = await ctx(true);
await login(dev, "dev@demo.test");
await shot(dev, "20-crew-today-dev");
const card = dev.locator("article", { hasText: code });
await card.getByRole("button", { name: /Scan the site/ }).click();
await card.locator("#qr-typed").fill(`SITE:${token}`);
await card.getByRole("button", { name: "Enter" }).click();
await dev.waitForTimeout(1500);
await shot(dev, "21-crew-checked-in");
const ma = await ctx(true);
await login(ma, "maria@demo.test");
const mcard = ma.locator("article", { hasText: code });
await mcard.getByRole("button", { name: /Scan the site/ }).click();
await mcard.locator("#qr-typed").fill(token);
await mcard.getByRole("button", { name: "Enter" }).click();
await ma.waitForTimeout(1500);
console.log("checkins", sql(`select count(*) from "CheckIn" c join "Job" j on j.id=c."jobId" where j.code='${code}' and accepted`), "status", sql(`select status from "Job" where code='${code}'`));

// 6. dev photographs every section
await dev.goto(`${B}/crew/jobs/${code}`);
await shot(dev, "22-crew-rooms");
const rooms = sql(`select r.id from "Room" r join "Job" j on j.id=r."jobId" where j.code='${code}' order by r."order"`).split("\n");
let firstFail = null;
for (const rid of rooms) {
  const secs = sql(`select id from "Section" where "roomId"='${rid}' order by "order"`).split("\n");
  for (const sid of secs) {
    await dev.goto(`${B}/crew/jobs/${code}/rooms/${rid}?s=${sid}`);
    await dev.locator('input[type="file"]').setInputFiles("/tmp/photo.jpg");
    await dev.locator("text=/^(Pass|Cleaning still required)$/").first().waitFor({ timeout: 20000 });
    if (await dev.locator("text=Cleaning still required").first().isVisible()) {
      if (!firstFail) { firstFail = { rid, sid }; await shot(dev, "23-crew-photo-fail"); continue; } // leave for lead override
      await dev.locator('input[type="file"]').setInputFiles("/tmp/photo.jpg");
      await dev.locator("p", { hasText: /^Pass$/ }).waitFor({ timeout: 20000 });
    }
  }
}
await shot(dev, "24-crew-photo-pass");
console.log("sections", sql(`select s.status, count(*) from "Section" s join "Room" r on r.id=s."roomId" join "Job" j on j.id=r."jobId" where j.code='${code}' group by s.status`));

// 7. lead override on the failed section (Maria is trusted but mode is office_approval -> pending)
await ma.goto(`${B}/crew/jobs/${code}/rooms/${firstFail.rid}?s=${firstFail.sid}`);
await ma.getByRole("button", { name: "Lead override" }).click();
await ma.fill("textarea", "Hard-water etching in the glass from the trades, not dirt. Tried twice.");
await ma.getByRole("button", { name: "Send override" }).click();
await ma.locator("text=/Sent to the office/").waitFor();
await shot(ma, "25-lead-override-sent");

await of.goto(`${B}/office/approvals`);
await shot(of, "03-office-approvals");
await of.locator("article", { hasText: code }).getByRole("button", { name: /Approve/ }).click();
await of.waitForLoadState("networkidle");
console.log("job status", sql(`select status from "Job" where code='${code}'`));

// 8. walkthrough & sign-off
await ma.goto(`${B}/crew/jobs/${code}/walkthrough`);
for (const cb of await ma.locator('input[type="checkbox"]').all()) { await cb.check(); await ma.waitForTimeout(300); }
await ma.waitForTimeout(800);
await ma.reload();
await shot(ma, "26-lead-walkthrough");
await ma.getByRole("button", { name: "Sign off and send to client" }).click();
await ma.locator("text=/signed off/i").first().waitFor();
await shot(ma, "27-lead-signed-off");

// 9. client pays + reviews
await cl.goto(`${B}/portal/jobs/${code}`);
await shot(cl, "15-client-after-photos-invoice");
await cl.getByRole("button", { name: /^Pay / }).click();
await cl.waitForLoadState("networkidle");
await cl.getByRole("button", { name: "Send review" }).click();
await cl.getByRole("button", { name: "Send review" }).waitFor({ state: "detached" });
console.log("final status", sql(`select status from "Job" where code='${code}'`), "invoice", sql(`select i.status, i.total, i.balance from "Invoice" i join "Job" j on j.id=i."jobId" where j.code='${code}'`));

// remaining screenshots
await of.goto(`${B}/office/jobs/${code}`); await shot(of, "04-office-job-detail");
await of.goto(`${B}/office/jobs/PC-1039`); await shot(of, "05-office-job-inprogress");
for (const [u, n] of [["/office", "06-office-today-after"], ["/office/inventory", "07-office-inventory"], ["/office/crew", "08-office-crew"], ["/office/training", "09-office-training"], ["/office/settings", "09b-office-settings"], ["/office/jobs", "09c-office-jobs"], ["/office/inventory/tags", "09d-qr-tags"]]) { await of.goto(B + u); await shot(of, n); }
for (const [u, n] of [["/crew/scan", "28-crew-scan"], ["/crew/stain", "29-crew-stain"], ["/crew/training", "30-crew-training"], ["/crew/credits", "31-crew-credits"]]) { await dev.goto(B + u); await shot(dev, n); }
await dev.goto(`${B}/crew/stain`); await dev.locator('input[type="file"]').setInputFiles("/tmp/photo.jpg"); await dev.locator("text=Surface:").waitFor(); await shot(dev, "29b-crew-stain-result");
await ma.goto(`${B}/crew`); await shot(ma, "32-lead-today");
console.log("ERRORS", errors.length ? errors.join("\n") : "none");
await browser.close();
