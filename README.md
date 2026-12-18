# Layer Log

A personal web app for logging what I wore on ski days, attaching what the
weather actually did on the mountain, and — once there's enough data —
predicting how many layers I'll need from the forecast.

- **Log**: date, resort, piste / touring; weather loads automatically; clothing per slot; comfort rating.
- **History**: timeline or calendar, filter by activity, resort and comfort.
- **Insights**: warmth score vs feels-like temperature and wind, piste and touring separately.
- **Predict**: forecast for the next 7 days → recommended kit, the 3 most similar past days, confidence and reasoning.
- **Export**: CSV or JSON of everything, any time (Settings → Your data, or `/api/export?format=csv|json`).

Design notes (data model, Redis keys, prediction logic): [`docs/DESIGN.md`](docs/DESIGN.md).

## Stack

Next.js 16 (App Router) · TypeScript · Tailwind v4 · Upstash Redis · Open-Meteo (no API key) · Recharts · Vitest.

## Environment variables

| Variable | Required | What it is |
| --- | --- | --- |
| `SESSION_SECRET` | yes in production | Random string used to sign session cookies (e.g. `openssl rand -base64 32`). Changing it signs everyone out. |
| `INVITE_CODE` | to allow sign-up | Code people must enter on the sign-up page. Leave unset to close sign-up (existing users can still sign in; you can still add users with the script). Change it any time. |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | yes in production | Upstash Redis REST credentials. Added automatically when you connect Upstash through the Vercel Marketplace. `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` also work. |
| `APP_TIMEZONE` | no | Timezone that decides what "today" is. Default `Europe/Zurich`. |
| `LAYERLOG_FILE_STORE` | no | Path of a JSON file to use instead of Redis. Without Redis credentials, local dev uses `.data/dev-db.json` automatically. |

## Local development

```bash
npm install
```

```bash
cp .env.example .env.local   # set INVITE_CODE; add Upstash vars to use Redis locally
```

```bash
npm run dev
```

Open <http://localhost:3000/signup>, create an account with your invite code, and
you're in. Without Upstash credentials the app stores data in `.data/dev-db.json`.

## Accounts

Everyone has their own entries, warmth-score settings and predictions; the resort
list is shared. People sign up at `/signup` with the `INVITE_CODE`.

```bash
npm run users -- list                          # who has an account
```

```bash
npm run users -- add friend@example.com --name Sam   # create one, prints a temporary password
```

```bash
npm run users -- reset-password friend@example.com   # forgot password: prints a temporary one, signs out all their devices
```

Users change their password in **Settings → Account**. Sign-in is limited to 8 failed
attempts per email per 15 minutes. To run these against production, first pull the
Vercel env vars (see below).

### Demo data

Want to see the charts and predictions before you have real data?

```bash
npm run seed -- --demo --user you@example.com              # adds 10 fake entries (flagged as demo)
```

```bash
npm run seed -- --demo --user you@example.com --count 30   # more, to see Phase 2 learning kick in
```

```bash
npm run seed -- --purge --user you@example.com             # removes that user's demo entries, keeps real ones
```

Demo entries use synthetic weather (no network) and show a "demo" tag in the UI.
The seed script writes wherever `.env.local` points — so with Upstash credentials
in `.env.local` it seeds your real database.

### Tests

```bash
npm test
```

Unit tests cover the prediction model, weather summarising and the Open-Meteo
client (mocked), warmth scores, validation, migrations, sessions and password hashing,
per-user data separation (against the file store) and CSV export.

## Deploying to Vercel

1. Push this repo to GitHub and **import it in Vercel** (framework preset: Next.js).
2. In the Vercel project, go to **Storage → Marketplace → Upstash → Redis**, create a
   database and connect it to the project. This adds `KV_REST_API_URL` and
   `KV_REST_API_TOKEN` to all environments.
3. In **Settings → Environment Variables** add `SESSION_SECRET` and `INVITE_CODE`.
4. Deploy, open `/signup` and create your account. The two Klosters resorts are created automatically.
5. On your phone, open the site and use *Add to Home Screen* — it runs full-screen.

To seed demo data into the deployed database, pull the env vars locally and run the seed:

```bash
npx vercel env pull .env.local
```

```bash
npm run seed -- --demo --user you@example.com
```

## Weather

- Days more than 6 days ago use Open-Meteo's **historical archive** (ERA5); newer days
  and the forecast use the **forecast API** (which also serves recent past days).
  If the archive has no data yet for a date, the forecast API is used instead.
- Every request passes the resort's `elevation`, so Open-Meteo downscales temperature
  to the mountain instead of using the model grid cell's height.
- Hourly values are summarised over the entry's ski window (default 09:00–16:00,
  adjustable per entry). Both the raw hourly JSON and the summary are stored.
- If the fetch fails you can still save the entry; it shows *Retry weather* until it works.

## Data and schema migrations

Every stored document has a `schemaVersion`. To change the shape of a document:

1. bump `CURRENT_SCHEMA_VERSION` in `src/lib/types.ts`;
2. add a migration step in `src/lib/migrations.ts` and a test;
3. deploy, then run **Settings → Migrate data** (or `npm run migrate` locally).

Old documents are also upgraded on the fly when read, so nothing breaks in between.

## Warmth score and prediction

Each clothing item scores *slot points × warmth multiplier* (light / medium / heavy);
both are editable in Settings, and saving re-scores every entry.

- **Phase 1** (fewer than 15 entries for that activity, configurable): a rule of thumb from
  feels-like temperature, wind, sun and precipitation, clearly labelled, with progress toward the threshold.
- **Phase 2**: nearest-neighbour over your own days' weather blended with a small ridge
  regression. "Just right" days are the target; too-cold / too-warm days are shifted by
  *points per comfort step* in the direction that would have fixed them.

The model lives in `src/lib/model/` as pure functions with unit tests.
