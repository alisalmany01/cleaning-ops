# Post-construction cleaning ops

One web app with three sign-ins:

| Who | Lands on | What they do |
|---|---|---|
| Office | `/office` | Today dashboard, jobs, quote review, scheduling, override approvals, inventory and QR tags, crew credits, training, settings |
| Crew lead / crew | `/crew` (phone-first, installable) | Check in (10 m geofence or QR door sign), kit list, room-by-room photo QC, lead override, final walkthrough and sign-off, equipment scan out/in, stain help, training, credits |
| Client | `/portal` | Quote wizard with live pricing and photo upload, AI site scan, booking with 25% deposit, live tracker, messages, after photos, invoice with 13% HST, review |

## Run it locally

Quickest look, with Node 20+ and nothing else: `npm install && npm run dev`. With no database set, it uses sample data in memory that resets on every start. The same thing happens in an AI Studio preview that has no database.

For a database that keeps its data:

Needs Node 20+ and PostgreSQL. If you have Docker, this starts a database:

```bash
docker run -d --name cleanops-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=cleanops -p 5432:5432 postgres:16
```

```bash
npm install
cp .env.example .env      # then uncomment the first three settings and fill in SESSION_SECRET (32+ random characters)
npm run setup             # creates the tables and loads demo data
npm run dev               # http://localhost:3000
```

Demo sign-ins (password `demo1234` locally, or `SEED_PASSWORD` if set): `office@demo.test`, `maria@demo.test` (trusted lead), `joe@demo.test` (lead), `dev@demo.test` (crew), `client@demo.test` (builder client). One-click demo buttons show locally (`DEMO_LOGINS=off` hides them) and never show in production unless `DEMO_LOGINS=on`.

`npm run db:seed` resets all data to the demo set. It refuses to run in production.

## Put the private test version online (Google AI Studio)

AI Studio's free Starter Tier gives a web address and a 1 GB PostgreSQL database, with no permanent disk.

1. In AI Studio's Build mode, import this repository and add a **Cloud SQL (PostgreSQL)** database. Do not let the assistant rewrite the app for Firestore or another framework.
2. Add one secret, `SEED_PASSWORD`, with 12 or more characters. It signs in to every test account.
3. Publish. On its first start the app creates its tables, demo data and session key. Later starts keep existing data.

`npm start` and `npm run dev` read the `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`, `SQL_ADMIN_USER` and `SQL_ADMIN_PASSWORD` values AI Studio provides. The preview uses the same database as the published app. Open the preview in its own tab, because browsers block sign-in cookies inside the preview pane.

Photos are shrunk in the browser and kept in the database (`PHOTO_STORE=database`), and videos are turned off. At roughly 0.3 to 0.5 MB a photo, 1 GB is enough for testing but not for daily jobs.

## Put the private test version online (Ionos server)

Needs an Ubuntu VPS, cloud or dedicated server with root access and about 2 GB of memory. Regular Ionos web hosting can't run it.

1. In Ionos, add a DNS **A record** for a subdomain such as `app.example.ca` pointing to the server's IP address, and allow ports 80 and 443 in the server's firewall policy.
2. Put this repository on the server and run, from its folder:

   ```bash
   sudo ./deploy/install.sh app.example.ca
   ```

It installs Docker, creates the passwords in `.env`, starts the app, database and HTTPS, loads the demo data, and prints the test accounts' password. It stops without changing anything if another website already uses the server's web ports.

- **Update**: `git pull && sudo docker compose up -d --build`. Existing data is kept.
- **Backups**: `deploy/backup.sh` runs nightly into `backups/` on the same server. Keep a second copy elsewhere.
- **Turn on AI**: add `ANTHROPIC_API_KEY=...` to `.env`, then run the update command.

The site asks search engines not to list it.

## Optional connections (everything works without them)

| Env var | Effect when set | Without it |
|---|---|---|
| `ANTHROPIC_API_KEY` | Room photo QC, stain help and the client site scan use Claude (`claude-opus-5-5`, structured JSON output, server-side refusal fallback on) | Clearly labelled demo results. Wet-area sections (tile, glass, sink…) fail the first photo and pass the retake so the flow can be tried |
| `STRIPE_SECRET_KEY` | Reserved for Stripe Checkout (wire-up point: `payDeposit` / `payInvoice` in `src/app/portal/actions.ts`) | Test mode: payments are recorded, no card charged |
| `GEOCODER_URL` | New client addresses get lat/lng so GPS check-in works | New sites have no coordinates; crews check in with the QR door sign |

## Where things live

- `prisma/schema.prisma`: data model (jobs, rooms, sections, photos, overrides, check-ins, equipment, supplies, kit, walkthrough, invoices, payments, reviews, training, credits, settings)
- `src/lib/pricing.ts`: quote engine. **All rates are placeholders** until the owners confirm them
- `src/lib/templates.ts`: sections per room type, walkthrough checklist, kit estimate
- `src/lib/ai.ts`: Claude prompts and house rules (Mr. Clean Professional / Zep, no steam on hardwood, grout cleaner on tile only, stone-safe method)
- `src/lib/credits.ts`, `src/lib/growth.ts`: credit points, bonus tiers, promotion path (placeholders)
- `src/lib/overrides.ts`: office approval with the 20-minute auto-approve fallback
- `src/app/office`, `src/app/crew`, `src/app/portal`: the three apps

## Business rules built in

- Job statuses: requested → quoted → booked → scheduled → in_progress → qc_review → complete → invoiced → paid → reviewed
- Check-in counts within the geofence (Settings, default 10 m); otherwise scan the site's QR door sign (printable from Inventory → Print QR tags). Late = more than 10 min after start
- Crew must be checked in to submit QC photos
- AI result per section: Pass, Cleaning still required (with fixes), or Retake
- Lead override needs office approval; auto-approves after the fallback (Settings, default 20 min). Switch Settings to "trusted leads sign off alone" after the first 2 to 3 months
- Lead sign-off needs every section passed or approved and all six walkthrough items ticked; it creates the invoice (subtotal + 13% HST − deposit) and awards credits
- Credits: +10 job signed off, +2 first-photo pass, +5 five-star review, +5 training, +1 on-time; −3 override rejected, −1 late, −2 gear not returned, −10 callback

## Tested

`e2e/flow.mjs` drives the whole loop in a real browser: client quote with photo → office firm price → deposit → schedule lead and crew → QR check-in → 20 section photo checks → lead override → office approval → walkthrough sign-off → invoice paid → review. It needs Playwright, `psql`, a running server and freshly seeded data:

```bash
TZ=America/Toronto DATABASE_URL=... BASE_URL=http://localhost:3000 node e2e/flow.mjs
```

## Before real clients use it (not done yet)

1. **Start clean**: a new database without the demo people and jobs, and a real office account.
2. **Bigger scale**: move photos to object storage (`src/lib/storage.ts`) before running more than one server.
3. **Payments**: connect Stripe Checkout and its webhook.
4. **Accounts**: client self sign-up and password reset (needs an email provider); invite flow for staff.
5. **Notifications**: SMS or email for quote ready, crew assigned, override waiting, invoice.
6. **Geocoding** for new addresses.
7. Confirm pricing, credit points, bonus amounts and the company name.
