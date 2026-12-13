# SETUP — zero to live demo

For a team starting with **no accounts**. Everything is free except the
optional custom domain. Full detail: `guides/Guide-A-Backend-setup.pdf`,
`guides/Guide-B-Deploy-domain-phone-test.pdf`, and `specs/06-build-plan.md`.
This file is the short path.

## Costs

| Service | Cost | Note |
|---|---|---|
| GitHub | Free | private repos included |
| Vercel | Free (Hobby) | enough |
| Supabase | Free tier | pauses after ~1 week idle → click Restore, no data loss |
| MyMemory translation | Free | **no API key**; 5,000 chars/day anonymous, **50,000 chars/day with the `de` email parameter** |
| Custom domain | ~¥1,000–1,500/yr | **optional** — `vercel.app` works for the demo |

## Order (critical path first)

### 1. GitHub (2 min)
- github.com/signup. Everything else logs in through GitHub.

### 2. Supabase project (5 min) — person A
- supabase.com → sign in with GitHub → **New project**
- Name `tsunagu`, region **Northeast Asia (Tokyo)**, set + save a DB password
- Invite at least one teammate to the org (don't let it live in one account)

### 3. Translation provider (MyMemory — no key needed) — person A
- Nothing to sign up for. MyMemory is free:
  - Anonymous: 5,000 chars/day.
  - With a valid contact email in the `de` parameter: **50,000 chars/day**.
- Decide which email to use (a team address is fine). You'll paste it into a
  Supabase secret in step 8. It is sent to MyMemory as the contact address.

### 4. Run the SQL (10 min) — person A
Supabase → **SQL Editor** → New query. Paste each file, Run, expect
"Success. No rows returned", clear, next. **Order matters:**

```
01_schema.sql
02_worker_functions.sql
03_escalation.sql      (pg_cron error? Database → Extensions → enable pg_cron
                        → re-run. Still broken? Skip — the app calls
                        run_escalation() on dashboard load as a fallback.)
04_dashboard.sql
06_realtime.sql
```

Do **not** run `05_seed.sql` yet.

### 5. Demo users (5 min) — person A
**Authentication → Users → Add user → Create new user** ×3, each with the
same throwaway password, **Auto Confirm User** ticked, emails EXACTLY:

- `bocchi@tsunagu.demo` (employer, Aichi Parts — used on stage)
- `miku@tsunagu.demo` (employer, Toyohashi Metal)
- `teto@tsunagu.demo` (cooperative)

Then SQL Editor → run `05_seed.sql` → verify **cases = 9**, **profiles = 3**
(empty profiles = email typo).

### 6. Handoff (person A → B, in team chat)
**Project Settings → API**: Project URL + **publishable** key
(`sb_publishable_…`). **Never** the `service_role` key.

### 7. GitHub repo + Vercel deploy (15 min) — person B
- github.com → **New repository** → `tsunagu` → **Private**
- Empty repo page → "uploading an existing file" → drag the **contents** of
  this folder (not the folder itself; skip `node_modules`/`dist`). Confirm
  `package.json` and `vercel.json` sit at the root. Commit.
- vercel.com → sign up **with GitHub** → **Add New → Project** → import
  `tsunagu` (missing? Adjust GitHub App Permissions)
- Framework preset: **Vite**, leave settings → **Deploy** (~1 min)
- Copy the `https://tsunagu-….vercel.app` URL → send to A
- **Settings → Environment Variables**:
  - `VITE_SUPABASE_URL` = Project URL
  - `VITE_SUPABASE_PUBLISHABLE_KEY` = publishable key
- **Deployments → ⋯ → Redeploy** → open the URL → expect
  "Every problem heard. Fixed in 7 days." (If it says "not connected",
  the env vars are missing/misspelled — fix and redeploy.)

### 8. Translation function (10 min) — person A
- Supabase → **Edge Functions → Secrets** → add:
  - `MYMEMORY_EMAIL` = the email you want MyMemory to use for the 50k/day tier
  - (optional) `GOOGLE_TRANSLATE_API_KEY` only if you want the Google fallback
- **Deploy a new function → Via Editor** → name exactly `translate`
- Delete the sample, paste all of `supabase/functions/translate/index.ts`,
  **Deploy function**
- Function → Details/Settings → **turn OFF "Enforce JWT Verification"** → Save

### 9. Point Supabase Auth at the site (2 min) — person A
**Authentication → URL Configuration**:
- Site URL: the custom domain if live, else the `vercel.app` URL
- Redirect URLs: `https://YOUR-DOMAIN/**` and
  `https://YOUR-PROJECT.vercel.app/**` → Save

### 10. Acceptance test (20 min) — two phones + laptop
Run all 8 points in `specs/02-product-spec.md` §4. Hard gates:
- English or Vietnamese report → Japanese on bocchi's dashboard ≤ 15 s,
  ¥990,000 → ¥1,080,000
- Japanese reply → English/Vietnamese on the phone ≤ 10 s
- **miku on the LIVE site sees exactly 1 case, zero Aichi rows**
- Negative test: as bocchi, `UPDATE cases SET status='closed'` in the SQL
  editor → RLS must reject

**Immediately after the suite: `99_reset_demo.sql`.** (It truncates and
re-seeds in one paste.) From then until the pitch, nothing that closes a
case may run.

## Optional: custom domain (after the demo works)
Vercel → Settings → Domains → add domain → registrar DNS:
- A record `@` → the IP Vercel shows; CNAME `www` → Vercel's target
- Delete old parking records; Cloudflare: **DNS only** (grey cloud)
- Green check may lag — don't block on it; the `vercel.app` URL is fine
  for the slides and the QR.

## Not yet set up? You need

- [ ] GitHub account
- [ ] Supabase project (Tokyo) — at least one teammate invited
- [ ] An email address for the MyMemory `de` parameter (50k chars/day)
- [ ] Two phones for the acceptance test (ideally one iPhone, one Android)
- [ ] (Optional) a domain + registrar login