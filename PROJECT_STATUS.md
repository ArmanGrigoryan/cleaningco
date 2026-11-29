# PROJECT_STATUS – 028 Fresh Start (Cleaning Company Website)

**Status:** complete except the limitations below.

## Links
- Repo: https://github.com/ArmanGrigoryan/cleaningco (branch `main`)
- Live demo: https://cleaningco.vercel.app (Vercel Hobby + Neon free Postgres)
- Demo logins (fake, password `demo1234`): `owner@cleaningco.demo`, `planner@cleaningco.demo`; booking pages `/en/job/demo-job-requested`, `/en/job/demo-job-confirmed`

## Architecture
Crew / Job (snapshot of quote: hours, subtotal, discount, surcharge, total; private token) plus the shell (User, Message, ActivityLog). Pure rules in `src/lib/rules.ts` (quote, bookable days, service area, crew day capacity, 08:00 start across DST, cancellation fee, status moves); `src/lib/clean.ts` is the service layer (locks per day and per crew-day, status-guarded updates). Database: CHECK constraints on size, money, postcode and "confirmed job has a crew".

## Verified (actually run)
- `npx vitest run`: 24 passed (13 rules: sizing, 2 h minimum, speeds per service, extras, discounts and Saturday surcharge, VAT, input checks, bookable days, service area, crew hours, DST start, cancellation boundaries, moves; 11 integration: server-side price ignoring browser values, refusals, daily limit, full day, 4 simultaneous requests never above capacity, crew hour limit, 2 desks onto one crew → 1, inactive/busy crews, decline/finish/moves, free vs late cancellation).
- Playwright e2e locally: 5 passed (EN/NL/FR, SEO, JSON-LD, 404s, services; live quote incl. extras, repeat discount, Saturday surcharge, deep clean not repeatable, unserved postcode; booking whose saved price matches the shown total, spam refusal, planner confirms on a crew, customer sees crew and cancels free; decline and finishing before the day is refused; owner adds and switches off a crew, staff blocked, message inbox).
- Playwright e2e against the production URL: 5 passed.
- `npm run build`, `npx tsc --noEmit`, `npx eslint src prisma e2e` clean; `node scripts/check-i18n.mjs` ok (200 keys per language). axe-core: 0 violations on /en /nl /fr, services, book, contact, login, privacy and both booking pages.

## Known limitations
- No payments (pay after the clean), emails or reminders; one arrival window; repeat cleans are a discount, not an automatic series; no ratings.
- Lighthouse not run. Demo and production share one Neon database; `npx prisma db seed` resets it (dates relative to the day it runs).
