# Layer Log — design

Small multi-user app (invite-only accounts): log what I wore on ski days, attach what the weather
actually did on the mountain, and predict layers from the forecast.

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind v4, deployed on Vercel.
- Upstash Redis (Vercel Marketplace) for storage, via `@upstash/redis`.
  A file-backed store (`.data/dev-db.json`) is used automatically when no Redis
  env vars are set, so local dev and tests need no Redis.
- Open-Meteo for weather (archive API for past days, forecast API for recent
  and upcoming days), always called with the resort's `elevation`.
- zod for input validation, Recharts for charts, Vitest for unit tests.
- Auth: email + password accounts (scrypt hashes), sign-up gated by `INVITE_CODE`.
  Session cookie `v2.<userId>.<epoch>.<expires>.<hmac>` signed with `SESSION_SECRET`;
  the proxy checks the signature, the server also checks the user exists and the
  epoch matches (bumped on password change/reset, which signs out other devices).
  Every server action and route handler resolves the current user and only touches
  that user's keys. Password resets are done by an admin script (no email service).

## Data model

All documents are JSON with a `schemaVersion`. Current version: **2** (v2 added accounts).

### Redis keys

| Key                     | Type        | Contents                                               |
| ----------------------- | ----------- | ------------------------------------------------------ |
| `user:{id}`             | string/JSON | one `User` (email, name, password hash, session epoch) |
| `user-email:{email}`    | string      | user id (claimed with SET NX so emails are unique)     |
| `users:all`             | set         | user ids                                               |
| `entry:{id}`            | string/JSON | one `LogEntry`, with its owner's `userId`              |
| `entries:by-date:{userId}` | sorted set | member = entry id, score = date as `YYYYMMDD` number |
| `resort:{id}`           | string/JSON | one `Resort` (shared by all users)                     |
| `resorts:all`           | set         | resort ids                                             |
| `settings:{userId}`     | string/JSON | `Settings` (warmth points, thresholds, default window) |
| `ratelimit:login:{email}` | counter   | failed sign-ins, expires after 15 minutes              |

Pre-accounts (v1) data used `entries:by-date` and `settings`; `npm run users -- claim <email>`
assigns it to a user.

Filtering, aggregation and model training happen in application code over the
full entry list (a ski season is tens of entries, not thousands).

### Resort

```ts
{ schemaVersion: 2, id, name, latitude, longitude, elevationM, notes?, createdAt, updatedAt }
```

Seeded on first run with Klosters Parsenn and Klosters Madrisa (coordinates
verified against Open-Meteo's elevation model; editable in the UI).

### LogEntry

```ts
{
  schemaVersion: 2,
  userId,                  // owner
  id,                      // random, URL-safe
  date: "YYYY-MM-DD",
  activity: "piste" | "touring",
  resortId,
  resort: { name, latitude, longitude, elevationM },   // snapshot at log time
  window: { startHour: 9, endHour: 16 },               // ski window, per entry
  weather: {
    status: "ok" | "pending" | "error",
    source?: "archive" | "forecast",
    fetchedAt?, error?,
    request?: { latitude, longitude, elevation, date, timezone },
    hourly?: { time[], temperature_2m[], apparent_temperature[], wind_speed_10m[],
               wind_gusts_10m[], precipitation[], snowfall[], cloud_cover[],
               sunshine_duration[], relative_humidity_2m[] },   // raw, whole day
    summary?: { hours, tempMin/Avg/Max, apparentMin/Avg/Max, windAvg, windMax,
                gustMax, precipSum, snowfallSum, cloudAvg, sunshineHours, humidityAvg }
  },
  clothing: {              // each slot is a list (e.g. two mid layers)
    base, mid, insulation, shell, legsBase, legsShell, gloves, head, extras:
      { item: string, warmth: "light" | "medium" | "heavy" }[]
  },
  eyewear: "goggles" | "glasses" | "both" | "none",
  comfort: "much_too_cold" | "slightly_cold" | "just_right" | "slightly_warm" | "much_too_warm",
  phaseNotes: { start?, midday?, descent?, liftQueues?, uphill? },
  wouldChange?: string,
  touring?: { maxElevationM?, ascentMinutes?, changedLayers?: boolean },
  warmthScore: number,     // derived, recomputed when settings change
  isDemo?: boolean,        // set by the seed script so demo data can be purged
  createdAt, updatedAt
}
```

### Settings

```ts
{
  schemaVersion: 2,
  slotPoints: { base: 2, mid: 2, insulation: 3, shell: 1, legsBase: 1, legsShell: 2,
                gloves: 1, head: 1, extras: 0.5 },
  warmthMultiplier: { light: 0.6, medium: 1, heavy: 1.5 },
  comfortStepPoints: 2,      // how many warmth points one comfort step is worth
  defaultWindow: { startHour: 9, endHour: 16 },
  learnThreshold: 15         // entries per activity before Phase 2
}
```

**Warmth score** = Σ over every item in every slot of
`slotPoints[slot] × warmthMultiplier[item.warmth]`.

Presets: every slot's item field autocompletes from items previously used in
that slot; picking one also fills in its last-used warmth.

### Migrations

`src/lib/migrations.ts` holds an ordered chain `vN → vN+1` per document type.
Documents are migrated lazily on read, and a "Migrate all" action (and
`npm run migrate`) rewrites every stored document to the current version.

## Pages

| Route               | Purpose                                                              |
| ------------------- | -------------------------------------------------------------------- |
| `/login`, `/signup` | Email + password sign-in; sign-up with invite code                   |
| `/log`              | New entry: date (today), resort, piste/touring toggle; weather auto-loads; clothing slots; comfort; notes |
| `/entries/[id]`     | Entry detail with weather summary card and hourly table; retry weather |
| `/entries/[id]/edit`| Edit an entry (same form as `/log`)                                  |
| `/history`          | Timeline grouped by month + calendar strip; filters: activity, resort, comfort |
| `/insights`         | Scatter charts: warmth score vs apparent temperature and vs wind, separate for piste and touring, coloured by comfort; entry counts |
| `/predict`          | Resort, date (next 7 days), activity → forecast summary, recommended kit, 3 most similar days, confidence, explanation |
| `/resorts`          | Add / edit resorts                                                   |
| `/settings`         | Account (change password, sign out); warmth points, thresholds, default window; export; migrate |
| `/api/export`       | `?format=json|csv` download of all data                              |

Bottom tab bar on mobile (Log · History · Insights · Predict · More).

## Prediction (`src/lib/model/`)

Pure functions, no I/O, unit tested.

- **Features**: apparent temperature avg, wind max, gust max, sunshine hours,
  precipitation sum, cloud cover avg (z-score normalised over that activity's entries).
- **Corrected score** for each past entry: `warmthScore − comfortDelta × comfortStepPoints`
  (too cold → needed more warmth; too warm → needed less). "Just right" days get full
  weight, others reduced weight but still pull the estimate the right way.
- **Phase 1** (< `learnThreshold` entries for the activity): rule-based target from
  apparent temperature and wind (wind-chill style bands, touring shifted cooler-dressed),
  labelled "not enough data yet" with a progress bar.
- **Phase 2**: weighted k-nearest-neighbours on the features, blended with a small
  ridge regression of corrected score on apparent temp + wind.
- **Kit**: start from the most similar "just right" day's kit and suggest adding or
  removing layers to close the gap to the target score.
- **Always**: 3 most similar past days (what I wore + how it felt), a confidence
  level (data volume, neighbour distance, agreement), and a plain-language explanation.

## Failure handling

- Weather fetch failure never blocks saving: entry is stored with
  `weather.status = "error"` / `"pending"` and a Retry button.
- Redis errors surface as a friendly error card; forms keep their input.
