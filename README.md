# Tsunagu

Every problem heard. Fixed in 7 days.

No-app web tool for foreign factory workers in Japan: report a workplace problem
in your own language (anonymously if you want), the employer gets it in Japanese
with a 48-hour reply / 7-day fix deadline, **only the worker can close the case**,
and "not fixed" escalates to the cooperative.

This repository was **rebuilt from specifications** after the original source was
lost. The specs live in `specifications.md` (index) and `specs/` — they are the
source of truth. Three independent reviews (`specs/07`, `08`, `09`) are folded in.

## Stack

Vite + React + TypeScript · Supabase (Postgres, Auth, Realtime, Edge Functions) ·
Vercel. No substitutions.

## Layout

```
src/                     the Vite app
  lib/supabase.ts        client from VITE_ env vars; "not connected" fallback
  lib/translate.ts       calls the translate edge function; never blocks on it
  lib/strings.ts         worker UI strings (vi) — VERIFY WITH A SPEAKER
  pages/                 Landing, Report, CasePage, Login, Dashboard, Coop, QrPoster
sql/                     01 → 02 → 03 → 04 → 06, then 05 (after auth users)
supabase/functions/
  translate/index.ts     Google Cloud Translation proxy (JWT verification OFF)
specs/                   the specifications (start at ../specifications.md)
```

## Run locally

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # production build
```

Without `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` the app renders a
"not connected" state — that's expected, not a bug.

## Deploy

Follow `Guide-B-Deploy-domain-phone-test.pdf` (GitHub → Vercel → env vars →
redeploy → domain). `vercel.json` at the repo root is **required** — it is the
SPA fallback; without it `/dashboard` 404s on refresh and Vercel may say
"Invalid configuration".

## Backend

Follow `Guide-A-Backend-setup.pdf`. Short version:

1. Supabase project (Tokyo). Run in the SQL editor, in order:
   `01_schema` → `02_worker_functions` → `03_escalation` → `04_dashboard` →
   `06_realtime`. Do **not** run `05_seed` yet.
2. Authentication → Users: create `bocchi@tsunagu.demo`, `miku@tsunagu.demo`,
   `teto@tsunagu.demo` (same throwaway password, Auto Confirm).
3. Run `05_seed.sql`. Check `cases` = 9 rows, `profiles` = 3 rows.
4. Edge Functions → Secrets: `GOOGLE_TRANSLATE_API_KEY`. Deploy the
   `translate` function from `supabase/functions/translate/index.ts` (paste into
   the dashboard editor). Turn OFF "Enforce JWT Verification".
5. Auth → URL Configuration: Site URL + redirect URLs for the live site.

## Demo logins

| login | role | sees |
|---|---|---|
| bocchi@tsunagu.demo | employer, Aichi Parts (on stage) | 5 open / 2 overdue / ¥990,000 / 4.7 days |
| miku@tsunagu.demo | employer, Toyohashi Metal | exactly 1 case, zero Aichi rows |
| teto@tsunagu.demo | cooperative | exactly 1 escalated case |

## Reset before the demo

`99_reset_demo.sql` → `05_seed.sql`. Run it **after the acceptance test suite**
(closing a case drifts the 4.7-day KPI — one-row denominator) and again
**30 minutes before the pitch**. After the final reset, nothing that closes a
case may run.

## Never

- Never commit the `service_role` key or the Google API key. The translate
  function reads `Deno.env.get('GOOGLE_TRANSLATE_API_KEY')`; grep diffs for
  `AIza`. Rotate the Google key after the event.
- Never debug live. "Let me show you the recording."