# Tsunagu

> **Every problem heard. Fixed in 7 days.**

Tsunagu is a no-app web tool that helps foreign factory workers in Japan report
workplace problems in their own language, gives employers a deadline to fix
them, and leaves the worker in control of closing the case.

A worker scans a QR code and submits a report in English or Vietnamese —
anonymously if they prefer. The employer sees it in Japanese with an owner and
clear reply/fix deadlines. **Only the worker can close a case.** "Yes, fixed"
closes it; "No, not fixed" escalates it to the cooperative. Workers never pay.

Built for the **[NextGen Hackacase](https://tokyostudentnetwork.github.io/tsn-x-dtvs-hackathon/)**[Luma](https://luma.com/rtydnu54?tk=aCQs6R).

**[Live app](https://tsunagu-jet.vercel.app)** ·
**[Worker report link](https://tsunagu-jet.vercel.app/r/aichi-parts)** ·
**[Demo video](#demo-video)** ·
**[Documentation](docs/README.md)**
**[Pitch Deck](https://www.canva.com/design/DAHdlY-rXOU/0e2bbA032uX9dlFsDaQLyw/edit)**

---

## Demo video

![Tsunagu demo: worker report, Japanese translation, employer reply, and fix confirmation](docs/media/DemoVideoPreview.gif)

[Watch the full demo](docs/media/DemoVideoTsunagu.mp4)

---

## The core loop

```
Worker scans QR ──▶ reports a problem (no login, own language, anonymous OK)
      │
      ▼
Case created ──▶ translated to Japanese ──▶ employer dashboard
      │                                        │
      │                              owner + 48h reply / 7-day fix deadline
      │                                        │
      │                              employer replies (Japanese)
      ▼                                        ▼
Worker's secret case link ◀── sees the reply in their own language
      │
      ├── "Yes, fixed"      ──▶ case closes; money-at-risk drops
      └── "No, not fixed"   ──▶ case escalates to the cooperative
```

The important invariant: an employer can mark a case fixed, but **cannot close
or escalate it**. That right belongs to the worker alone.

## Screens

| Screen | URL | Who |
|---|---|---|
| Landing | `/` | anyone |
| Report a problem | `/r/:companySlug` | worker — no login, no app |
| My case (secret link) | `/c/:caseId` | worker — bookmarkable, no account |
| Login | `/login` | employer / cooperative |
| Dashboard | `/dashboard` | employer — live KPIs, cases, replies |
| Cooperative | `/coop` | cooperative — escalated cases |
| QR poster | `/qr` | printable poster for the factory wall |

The language picker switches the whole worker UI, not just the translation
target. The demo ships with **English and Vietnamese**, both translating to
Japanese.

## What makes it interesting

- **Anonymous by design.** Workers never create an account. A secret case link
  is their identity; Postgres RLS and guarded RPCs enforce what each role can
  read and write.
- **Worker-owned closure.** The database, not the UI, guarantees that only the
  worker can confirm a fix or escalate. Employers cannot close cases even with
  direct SQL.
- **One source of truth for KPIs.** Money-at-risk and average time-to-fix are
  computed in SQL (`get_kpis()`), so the dashboard, the demo narrative, and the
  tests all use the same math.
- **Translation that never blocks the report.** The browser calls MyMemory
  first, falls back to a Supabase edge function, and finally shows the original
  text with a "translation pending" retry state. A failed translation never
  loses the worker's report.
- **Built for unreliable venue Wi-Fi.** The report form stays mounted offline
  with submit disabled, and dashboards poll every 10 seconds with Realtime as a
  best-effort bonus.
- **Security-minded from the start.** `service_role` never enters the repo; a
  secret-scan script checks diffs, and RLS is the real security boundary.

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | React 18 + TypeScript + Vite |
| Backend | Supabase — Postgres, Auth, Realtime, Edge Functions |
| Translation | MyMemory in the browser, edge function as fallback |
| Hosting | Vercel (SPA fallback via `vercel.json`) |
| Testing | Vitest + Testing Library + jsdom |

## Getting started

```sh
git clone https://github.com/OsokaOiv/NextGenHackathon-Tsunagu.git
cd NextGenHackathon-Tsunagu

npm install
cp .env.example .env.local     # PowerShell: Copy-Item .env.example .env.local
# fill in VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY

npm run dev                    # http://localhost:5173
```

Without `.env.local` the app renders a "not connected" state — that is
expected, not a crash.

| Command | What it does |
|---|---|
| `npm run dev` | Start the Vite dev server |
| `npm test` | Run the Vitest suite |
| `npm run test:coverage` | Run tests with V8 coverage |
| `npm run build` | Type-check and build for production |
| `npm run secret-scan` | Check the diff for leaked keys |
| `npm run build:reset` | Regenerate the normal demo reset SQL |

For a zero-to-live setup (new Supabase project, demo users, translation
secret, Vercel deploy), follow **[docs/SETUP.md](docs/SETUP.md)**.

## Demo accounts

| Login | Role | What they see |
|---|---|---|
| `bocchi@tsunagu.demo` | employer, Aichi Parts (on stage) | 5 open / 2 overdue / ¥990,000 at risk / 4.7 days |
| `miku@tsunagu.demo` | employer, Toyohashi Metal | exactly 1 case; zero Aichi rows |
| `teto@tsunagu.demo` | cooperative | exactly 1 escalated case |

The demo accounts share a throwaway password that is **not committed to the
repo**; it is shared with demo operators separately.

## Project structure

```
.
├─ src/                    React app (pages, components, translation client)
├─ sql/                    Schema, RPCs, RLS, seeds, resets (run in order)
├─ supabase/functions/     `translate` edge function
├─ tests/                  Vitest suite
├─ scripts/                Reset builders, secret scan, Vercel setup
├─ docs/                   Setup, specifications, guides, reviews, video
├─ vercel.json             SPA rewrite — required or /dashboard 404s
└─ README.md
```

## Testing

```sh
npm test
```

The suite covers KPI/seed math, the worker report and confirmation flows,
CaseRow behaviour, and translation validation. There are 74 tests across 6
files: 68 pass, and 6 legacy assertions in `tests/lib/translate.test.ts` still
target the old edge-function-only translation path. That gap is documented in
[docs/notes/FIXES-2-translation-and-replies.md](docs/notes/FIXES-2-translation-and-replies.md)
and does not affect the app build or the live demo.

## Documentation

| Document | What it covers |
|---|---|
| [Documentation index](docs/README.md) | Map of every doc in the repo |
| [Setup guide](docs/SETUP.md) | Zero-to-live demo setup |
| [Specifications](docs/specifications.md) | Product, architecture, data model, build plan |
| [Backend guide](docs/guides/Guide-A-Backend-setup.pdf) | Supabase and translation runbook |
| [Deploy guide](docs/guides/Guide-B-Deploy-domain-phone-test.pdf) | GitHub, Vercel, DNS, phone test |
| [Pitch & demo guide](docs/guides/Guide-C-Pitch-and-demo.pdf) | Deck plan and 3-minute demo script |
| [Code review](docs/reviews/code-review.md) | Pre-demo review and fixes |
| [Coverage review](docs/reviews/coverage-review.md) | What the tests do and do not cover |

## Deployment

The app is deployed on Vercel. `vercel.json` must stay at the repository root
(it rewrites all routes to `index.html` for the SPA).

```sh
npm run secret-scan && npm test
npm run build
vercel --prod --yes
```

Environment variables (`VITE_SUPABASE_URL`,
`VITE_SUPABASE_PUBLISHABLE_KEY`) live in the Vercel project settings. The
full deployment runbook is in
[docs/guides/Guide-B-Deploy-domain-phone-test.pdf](docs/guides/Guide-B-Deploy-domain-phone-test.pdf).

## Security notes

- **RLS is the security boundary**, not the UI. Employers can neither close nor
  escalate cases; worker-facing RPCs are narrowly scoped.
- **Never commit `service_role`.** Translation uses MyMemory and needs no API
  key; the optional contact email lives in a Supabase secret.
- `npm run secret-scan` checks the current diff for leaked credentials.
- If a Supabase login is deleted and recreated, run
  `sql/10_recreate_user.sql` to re-link its profile.
