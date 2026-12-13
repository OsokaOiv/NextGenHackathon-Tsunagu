# Tsunagu

**Every problem heard. Fixed in 7 days.**

Tsunagu is a no-app web tool for foreign factory workers in Japan. A worker scans
a QR code and reports a workplace problem in English or Vietnamese —
anonymously if they want. The employer sees it in Japanese with an owner, a
48-hour reply deadline and a 7-day fix deadline. **Only the worker can close a
case**: "yes, fixed" closes it; "no, not fixed" escalates it to the
cooperative. Workers never pay.

- **Live:** https://tsunagu-jet.vercel.app
- **Worker report link:** https://tsunagu-jet.vercel.app/r/aichi-parts
- **Repo:** https://github.com/OsokaOiv/NextGenHackathon-Tsunagu

## What it does

| Screen | URL | Who |
|---|---|---|
| Landing | `/` | anyone |
| Report a problem | `/r/:companySlug` | worker — no login, no app |
| My case (secret link) | `/c/:caseId` | worker — bookmark it, no account |
| Login | `/login` | employer / cooperative |
| Dashboard | `/dashboard` | employer — live KPI, cases, replies |
| Cooperative | `/coop` | cooperative — escalated cases |
| QR poster | `/qr` | printable poster for the factory wall |

The loop: report (English or Vietnamese) → Japanese translation → employer
replies / marks fixed → worker confirms. A rejected fix escalates to the
cooperative. The language picker switches the whole worker UI, not just the
translation target.

## Stack

Vite + React + TypeScript · Supabase (Postgres, Auth, Realtime, Edge Functions) ·
Vercel. `vercel.json` at the repo root is required (SPA fallback).

## Live setup

| Service | Value |
|---|---|
| Vercel | project `tsunagu`, Production env vars set |
| Supabase | project `yguqnvnttznkfupzasbt` (Tokyo) |
| Demo logins | `bocchi@`, `miku@`, `teto@tsunagu.demo` (shared throwaway password) |

### Run locally

```sh
npm install
cp .env.example .env.local   # fill in the two VITE_ values
npm run dev                  # http://localhost:5173
npm test                     # 70 tests
npm run build                # production build
npm run secret-scan          # check for leaked keys
```

Without `.env.local` the app renders a "not connected" state — expected.

### Deploy

```sh
npm run secret-scan && npm test
git add -A && git commit -m "…" && git push origin main
vercel --prod --yes          # NOT automatic: git connect is not configured
```

Env vars live in Vercel (Production). To update from `.env.local`:
`npm run setup:vercel`, then redeploy. `.npmrc` pins `legacy-peer-deps=true`
(jest-dom@8 peer conflict with vitest@1.x); do not remove it.

## Database

SQL lives in `sql/`, numbered in run order. Three reset modes:

**Normal pre-demo reset (keeps logins) — one paste:**
```
99_reset_demo.sql
```

It truncates cases/messages and immediately re-seeds the 9 cases + 2 messages.
Expected counts: `auth_users=3, profiles=3, cases=9, messages=2`.

**Clean slate (schema + data) — one paste:**
```
00_clean_slate.sql
```

**Empty demo — working app, zero cases (nothing you cannot close):**
```
11_empty_demo.sql
```

`11_empty_demo.sql` keeps the logins, companies, and worker picker, but empties
`cases` and `messages`. Use it when you want to create every case yourself.
Expected counts: `auth_users=3, profiles=3, cases=0, messages=0`.

All three are generated from the source files:

```sh
npm run build:reset   # regenerate 99_reset_demo.sql
npm run build:clean   # regenerate 00_clean_slate.sql
npm run build:empty   # regenerate 11_empty_demo.sql
```

`00_clean_slate.sql` drops all tables/functions/policies, rebuilds schema, RPCs,
RLS, grants, realtime, repairs profiles, and seeds the 9 demo cases (if the 3
auth users exist). Auth users survive both scripts. If a login was
deleted/recreated, run `10_recreate_user.sql` afterwards.

**After any reset that touches cases:** don't close a case before the pitch —
the 4.7-day KPI has a one-row denominator.

### Demo logins

| login | role | sees |
|---|---|---|
| `bocchi@tsunagu.demo` | employer, Aichi Parts (on stage) | 5 open / 2 overdue / ¥990,000 / 4.7 days |
| `miku@tsunagu.demo` | employer, Toyohashi Metal | exactly 1 case, zero Aichi rows |
| `teto@tsunagu.demo` | cooperative | exactly 1 escalated case |

### SQL file map

| File | Purpose |
|---|---|
| `00_clean_slate.sql` | drop + rebuild + seed everything (generated) |
| `01_schema.sql` | tables, RLS, grants |
| `02_worker_functions.sql` | anonymous worker RPCs |
| `03_escalation.sql` | `run_escalation()` + optional pg_cron |
| `04_dashboard.sql` | `get_kpis()` — single source of KPI math |
| `05_seed.sql` | 9 demo cases + 3 profiles |
| `06_realtime.sql` | Realtime publication |
| `07_repair_profiles.sql` | diagnose/repair missing profiles |
| `08_diag_whoami.sql` | whoami() session diagnostic |
| `09_grants.sql` | table grants (fixes 42501) |
| `10_recreate_user.sql` | re-link profiles after recreating an auth user |
| `99_reset_demo.sql` | truncate + re-seed for a normal demo reset |
| `11_empty_demo.sql` | working app, zero cases (nothing you cannot close) |
| `12_worker_comments.sql` | worker comment RPC (apply to existing DBs) |

## Never

- Never commit the `service_role` key. Translation uses MyMemory (no API
  key); the contact email lives in the Supabase `MYMEMORY_EMAIL` secret.
  `npm run secret-scan` checks diffs.
- Never debug live. "Let me show you the recording."'

## Slide Deck
- https://www.canva.com/design/DAHdlY-rXOU/0e2bbA032uX9dlFsDaQLyw/edit