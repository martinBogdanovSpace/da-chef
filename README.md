# da chef

A Bulgarian-first app for home cooks: a recipe book, a weekly meal planner and a shopping list priced at Lidl and Kaufland, shared by a household, with an AI cooking assistant. Live at [da-chef.com](https://da-chef.com).

The full feature list, with the code behind each feature, is in [FEATURES.md](FEATURES.md).

## Stack

- **Next.js 16** (App Router, server actions) with React 19 and Tailwind CSS 4
- **Postgres** via Prisma 6, hosted on Neon
- **Auth.js** (credentials, JWT sessions)
- **Groq and Gemini** for the AI features, each the other's fallback
- **Resend** for password reset emails, **Sentry** for error reporting
- Deployed on **Vercel** (Frankfurt); a daily **GitHub Actions** job imports store prices

## Running it locally

You need Node 22 or later and a Postgres database. Docker is the easiest way to get one:

```bash
docker run -d --name da-chef-postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=dachef -p 5433:5432 postgres:16
```

Then:

```bash
npm install                 # also generates the Prisma client
cp .env.example .env        # and fill it in; at least DATABASE_URL and AUTH_SECRET
npx prisma migrate deploy   # creates the tables
npm run dev                 # http://localhost:3000
```

Generate `AUTH_SECRET` with `npx auth secret` or any long random string. Without the AI keys the app works, but the chat, nutrition estimates, AI week plan and price matching are off. Without `RESEND_API_KEY` there are no password reset emails.

To load store prices locally, run `npx tsx scripts/import-prices.ts --days 3` and `npx tsx scripts/import-billa.ts`.

## Settings

Every setting is listed in [.env.example](.env.example). Only `DATABASE_URL` and `AUTH_SECRET` are required; a production server refuses to start without them, and logs which optional features are off.

| Variable | Purpose |
|---|---|
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | Postgres (Neon's pooled and direct URLs; migrations use the direct one) |
| `AUTH_SECRET` | Signs login sessions |
| `GROQ_API_KEY`, `GEMINI_API_KEY` | AI features; either one is enough |
| `LLM_MODEL`, `LLM_BASE_URL`, `GEMINI_MODEL` | Optional model or provider overrides |
| `RATE_LIMIT_CHAT_PER_MINUTE`, `RATE_LIMIT_AI_PER_MINUTE` | Per-user limits for the chat and other AI actions (off when unset) |
| `RESEND_API_KEY`, `EMAIL_FROM` | Password reset emails; `EMAIL_FROM` must be on a domain verified in Resend |
| `APP_URL` | The public address used in emails (defaults to Vercel's production URL) |
| `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_AUTH_TOKEN` | Error reporting, and readable stack traces from uploaded source maps |

Log-in and sign-up have fixed rate limits of their own and need no settings.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generates Next's route types, then runs `tsc` |
| `npm test` | Unit tests (Node's test runner via `tsx`) |

## Deploying

Pushing to `main` deploys to production on Vercel, and every other branch gets a preview. The Vercel build (`vercel-build`) applies database migrations before building. CI on GitHub runs lint, typecheck, tests and a build on every push and pull request, and fails if `schema.prisma` changes without a migration.

The daily price import (`.github/workflows/import-prices.yml`) needs the database URL as a repository secret: `DATABASE_URL_UNPOOLED` or `DATABASE_URL`.

## Project layout

```
src/app/(app)/      signed-in pages: recipes, planner, shopping list, profile
src/app/api/        auth, chat, sign-up, password reset, data export
src/components/     UI; Sheet, Plate and Logo are the shared building blocks
src/lib/            domain logic: ingredients, prices, planner, i18n, rate limits
prisma/             schema and migrations
scripts/            price imports
```

Text for both languages lives in `src/lib/i18n/dictionaries.ts`; the privacy policy and terms are in `src/lib/legal.ts`.

## License
[MIT](LICENSE): free to use, change and share; keep the copyright notice.
