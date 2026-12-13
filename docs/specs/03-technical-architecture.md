# 03 — Technical Architecture

Back to the map: `../specifications.md`. Screens/behavior: `02-product-spec.md`.
Schema: `04-data-model.md`. Deploy runbook: `../guides/Guide-B-Deploy-domain-phone-test.pdf`.

Stack is fixed by the guides: **Vite frontend + Supabase (Postgres, Auth, Realtime,
Edge Functions) + Vercel**. No substitutions. The original code is lost; this file
is the blueprint to regenerate it.

## 1. Repository layout

```
/
├─ index.html
├─ package.json          # vite + supabase-js (+ react, see § 2)
├─ vite.config.ts
├─ vercel.json           # SPA rewrites — REQUIRED or /dashboard 404s on refresh
├─ .gitignore            # node_modules, dist, .env*
├─ src/
│  ├─ main.tsx           # router
│  ├─ lib/supabase.ts    # client from VITE_ env vars
│  ├─ pages/             # Landing, Report, Case, Login, Dashboard, Coop
│  └─ components/        # KpiHeader, CaseRow, CaseDetail, QR poster, Toast, ...
│                        # KPI math is NOT in the frontend: call get_kpis() RPC
├─ sql/                  # 01..06, 99 — see 04-data-model.md
└─ supabase/functions/translate/index.ts
```

**vercel.json** must rewrite all routes to `/index.html` (SPA fallback). Guide B's
troubleshooting ties a missing `vercel.json` to "Invalid configuration" and a
missing `package.json` to build failure — both must be at the repo **root**, not
inside a subfolder.

## 2. Frontend

- Vite. Use **React + TypeScript** unless the team prefers otherwise — nothing in
  the guides depends on the framework; the Vercel preset is simply "Vite."
  (Assumption, flag it: the lost app's framework is unknown.)
- Routes: `/`, `/r/:companySlug`, `/c/:caseId`, `/login`, `/dashboard`, `/coop`.
- Supabase client from two env vars:
  - `VITE_SUPABASE_URL` = Project URL (`https://<ref>.supabase.co`)
  - `VITE_SUPABASE_PUBLISHABLE_KEY` = publishable key (`sb_publishable_…`, older
    projects: "anon public")
- If env vars are absent, the app renders a "not connected to Supabase yet"
  state instead of crashing (this is expected between Guide B steps 3 and 4).
- **Polling is the primary freshness guarantee; Realtime is best-effort.**
  Dashboard and `/coop` poll every 10 s unconditionally; phones also refresh
  on pull-down. On top of that, subscribe to `postgres_changes` on `cases` and
  `messages` (publication + `REPLICA IDENTITY FULL` set up by
  `06_realtime.sql`). Free-tier Realtime may lag or not fire at all — nothing
  in the demo may depend on it. Target: toast within 15 s of a report, with or
  without Realtime.

## 3. `translate` edge function

- Path: `supabase/functions/translate/index.ts`, deployed via the Supabase
  dashboard editor, **name exactly `translate`**, **JWT verification OFF**
  (workers are anonymous).
- Provider: **MyMemory** (free, no API key). Secrets in Supabase Edge
  Function secrets:
  - `MYMEMORY_EMAIL` — contact email sent as the `de` parameter. Per
    MyMemory's usage limits this raises the free quota from 5,000 to
    **50,000 chars/day**. Required.
  - `GOOGLE_TRANSLATE_API_KEY` — optional fallback provider; not used.
- MyMemory constraints:
  - `q` is capped at **500 bytes per request**. The function chunks longer
    texts on sentence boundaries (450-byte target) and re-joins them.
  - `langpair` requires an explicit source; the function defaults to `en`
    when the caller omits `source`.
  - 50,000 chars/day is the hard ceiling for a personal project — MyMemory
    does not whitelist hackathon/personal projects. Keep the input cap.
- Contract:
  - Request: `POST { text: string, target: "ja" | "vi" | ..., source?: string }`
  - Response: `{ translatedText: string, provider: "mymemory" }`
  - **Abuse limits (mandatory, this endpoint is unauthenticated):** the
    **meaningful controls are the input cap and the allowlist** — reject
    `text.length > 2000` with 400, reject any `target`/`source` not in
    (`ja`, `vi`, `en`, `ne`, `id`, `tl`). Together they bound cost per request
    to ~2k chars. A per-IP throttle in an edge function is **ceremony**: Deno
    isolates cold-start and don't share memory, so the counter resets and
    isn't global — add it only if it's a one-line Map with a 60 s TTL, and
    spend zero debug time on it. The function URL is visible in the browser's
    network tab — assume it is public.
  - There is no API key to rotate for MyMemory; the contact email is the only
    secret-ish value, and it is sent to MyMemory as the `de` parameter.
- Call sites:
  1. Report submitted → translate worker text → store in `cases.description_ja`.
  2. Employer sends reply → translate Japanese reply → store translated body so
     the worker's case page shows it in their language.
- If translation fails (provider error, quota, timeout), the case is still
  created with `description_ja = null`; the dashboard shows the "translation
  pending" state with a retry (`02` §2.5). Never block the report on
  translation.
- If `translated_text` is empty: check function name, JWT toggle, then Logs
  (Guide A troubleshooting table).

## 4. Scheduled escalation

`03_escalation.sql` defines an idempotent **`run_escalation()`** function that
moves cases past `fix_due_at` (see `02` §3 for the one definition of overdue)
to `escalated`, and — if `pg_cron` is available — schedules it **every 5
minutes**. `pg_cron` is not guaranteed on free-tier projects: if the extension
can't be enabled or the job doesn't run, the app **calls `run_escalation()`
on dashboard load** as a fallback. The demo's on-stage escalation is the
worker's "No, not fixed" RPC, which sets `escalated` synchronously — it never
waits for a cron tick.

## 5. Environments & handoffs

| Value | From → To | Where it ends up |
|---|---|---|
| Supabase Project URL + publishable key | A → B | Vercel env vars (`VITE_…`) |
| Demo emails + password | A → B, C | humans only; not in repo |
| `vercel.app` URL | B → A | Supabase Auth → URL Configuration |
| Custom domain | B → A | Supabase Auth Site URL + redirect URLs |
| Live URL + `/r/aichi-parts` link | B → C | deck slide 5 QR — encodes
  **whichever URL passed the 7-point test** (`vercel.app` if DNS isn't green
  yet); if DNS greens during rehearsal, regenerate the QR and re-verify it
  scans |
| MyMemory contact email (`MYMEMORY_EMAIL`) | team decision → A | Supabase
  Edge Function secret (enables 50k chars/day) |

- Supabase Auth → URL Configuration: Site URL = the custom domain (or the
  `vercel.app` address until DNS is green); Redirect URLs include
  `https://YOUR-DOMAIN/**` and `https://YOUR-PROJECT.vercel.app/**`.
- Vercel: import the GitHub repo (framework preset **Vite**, build settings
  untouched), deploy, add env vars, **redeploy**. Custom domain: A record for
  `@` to the IP Vercel shows, CNAME for `www`; delete old parking records;
  on Cloudflare set records to **DNS only** (grey cloud). Green check may lag —
  don't block on it.

## 6. Security invariants (Guide A step 8)

- `miku` (Toyohashi Metal) sees exactly **1 case** and zero Aichi Parts rows.
  Anything else is a launch-blocking bug — tell the team immediately.
- `teto` sees the cooperative page with escalated case(s).
- RLS is the enforcement mechanism, not the UI. Test by logging in as each
  demo user, not by inspecting queries as an admin.
- The `service_role` / secret key is never used, never shared, never stored.