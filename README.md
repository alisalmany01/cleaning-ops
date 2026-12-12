# Post-construction cleaning ops

One web app with three sign-ins:

| Who | Lands on | What they do |
|---|---|---|
| Office | `/office` | Today dashboard, jobs, quote review, scheduling, override approvals, inventory and QR tags, crew credits, training, settings |
| Crew lead / crew | `/crew` (phone-first, installable) | Check in (10 m geofence or QR door sign), kit list, room-by-room photo QC, lead override, final walkthrough and sign-off, equipment scan out/in, stain help, training, credits |
| Client | `/portal` | Quote wizard with live pricing and photo upload, AI site scan, booking with 25% deposit, live tracker, messages, after photos, invoice with 13% HST, review |

## Run it locally

Needs Node 20+.

```bash
npm install
cp .env.example .env      # then set SESSION_SECRET to 32+ random characters
npm run setup             # creates the SQLite database and loads demo data
npm run dev               # http://localhost:3000
```

Demo sign-ins (password `demo1234`): `office@demo.test`, `maria@demo.test` (trusted lead), `joe@demo.test` (lead), `dev@demo.test` (crew), `client@demo.test` (builder client). The login page also has one-click demo buttons; set `DEMO_LOGINS=off` to hide them.

`npm run db:seed` resets all data to the demo set.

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

`e2e/flow.mjs` (kept outside the app) drives the whole loop in a real browser: client quote with photo → office firm price → deposit → schedule lead and crew → QR check-in → 20 section photo checks → lead override → office approval → walkthrough sign-off → invoice paid → review. No browser errors.

## Before going live (not done yet)

1. **Hosting and database**: switch `provider` to `postgresql` in the schema and point `DATABASE_URL` at a managed Postgres (Neon, Supabase, RDS). Host on Vercel, Render or Fly.
2. **Photo storage**: swap `src/lib/storage.ts` from local disk to S3 / R2 / Supabase Storage.
3. **Payments**: connect Stripe Checkout and its webhook.
4. **Accounts**: client self sign-up and password reset (needs an email provider); invite flow for staff.
5. **Notifications**: SMS or email for quote ready, crew assigned, override waiting, invoice.
6. **Geocoding** for new addresses.
7. Confirm pricing, credit points, bonus amounts and the company name.
