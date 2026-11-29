# Fresh Start – cleaning company in Ghent

A demo cleaning company where the customer sees the exact price before booking. The quote follows the size of the place, extras, a repeat discount and a Saturday surcharge; the day only fills up to what the crews can really clean; and the booking can be cancelled online with a fair fee rule.

All prices, crews and addresses are fictional. No emails are sent and no payments are taken.

## Features

**Public site (EN / NL / FR)**
- Services page: standard, deep, move-out and office cleaning with speed per hour, extras with fixed prices and times, repeat discounts and the Saturday surcharge.
- **Quote and booking form:** the price updates as you type (hours of work, price before discounts, repeat discount, Saturday surcharge, total with VAT and the VAT part). Postcodes outside the service area are flagged at once. The server recomputes the price when the request is sent and ignores anything the browser sends about it.
- Private booking page: status (requested → confirmed → done), crew, price, address and a cancel button. Contact form (honeypot, limits). The sitemap lists public pages only; booking pages, admin, login and thank-you pages are excluded.

**Staff area (`/{lang}/admin`, roles OWNER and STAFF = planner)**
- Dashboard: requests to answer, confirmed jobs, jobs today, jobs done, active crews.
- Jobs: confirm a request on a crew (the crew's hours that day are shown next to each crew), decline, mark done once the day has started, cancel without a fee.
- Messages inbox. Owner only: crews (add, switch off) and the activity log.

## Rules (tested)
- Price = base hours (area ÷ speed + 0.5 h per bathroom, at least 2 h, rounded up to the half hour) × €38, plus extras at fixed prices (their time is added to the visit). Repeat discount (weekly 15%, every two weeks 10%, monthly 5%) on the subtotal; Saturday +15% on the discounted amount; VAT 21% included. Only standard and office cleans can repeat.
- Service area: Ghent (9000–9052), De Pinte (9840), Sint-Martens-Latem (9830, 9820). Days: Monday to Saturday, 2 to 120 days ahead.
- Day capacity: a day holds at most 8 hours per active crew; simultaneous requests are counted one by one under a lock (4 requests of 20 h racing for a 24 h day → 1). A crew takes at most 8 hours of confirmed jobs per day (two desks confirming onto one crew at once → one fits); a confirmed or finished job always has a crew (database CHECK).
- Cancelling: free until 48 hours before the 08:00 start; later half the price is recorded as a fee; closed once the day has started. A cancelled job frees its hours. A crew with confirmed jobs ahead cannot be switched off.

## Stack
Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · PostgreSQL + Prisma 7 · Auth.js v5 · Zod · Vitest · Playwright. Shared shell (`src/lib/common.ts`, `svc.ts`, `admin-run.ts`, contact form, messages inbox) plus the cleaning domain in `src/lib/rules.ts` (pure) and `clean.ts` (service). Dictionaries are generated from `scripts/dictionary.py`.

## Run locally
```bash
npm install
cp .env.example .env        # fill in DATABASE_URL, DIRECT_URL, AUTH_SECRET
npx prisma migrate deploy
npx prisma db seed          # demo data; also resets it (dates relative to today)
npm run dev
```
Demo logins (fake, password `demo1234`): `owner@cleaningco.demo`, `planner@cleaningco.demo`. Demo booking pages: `/en/job/demo-job-requested`, `/en/job/demo-job-confirmed`.

## Tests
```bash
npx vitest run              # 13 rule unit tests + 11 integration tests (use the configured database)
npm run build && npx playwright test
BASE_URL=https://your-deployment.vercel.app npx playwright test
node scripts/check-i18n.mjs
```

## Deploy
Vercel (Hobby) + Neon (free Postgres). Set `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `AUTH_TRUST_HOST=true`, `NEXT_PUBLIC_SITE_URL`.

## Limitations
No payments (the customer pays after the clean), emails or reminders; one arrival window; recurring cleans are a discount on a single booking, not an automatic series; no ratings.
