# 04 — Data Model & Seed Data

Back to the map: `../specifications.md`. Behavior: `02-product-spec.md`.
Translation columns: `03-technical-architecture.md` § 3.

The `sql/` files are lost with the zip. This file defines enough to regenerate
them. Exact column names below are **proposals** — the lost schema is unknown;
what's fixed is the behavior the guides verify (9 cases, 3 profiles, the KPI
numbers, the escalation job, the realtime publication). Keep the file
numbering and order exactly as Guide A specifies.

## 1. SQL file order (Guide A step 3–4; order matters)

| File | Purpose | Runs |
|---|---|---|
| `01_schema.sql` | tables + RLS policies | 1st |
| `02_worker_functions.sql` | RPCs letting **anonymous workers** report and confirm without login |
| `03_escalation.sql` | `run_escalation()` function + pg_cron schedule (if available) |
| `04_dashboard.sql` | `get_kpis()` RPC — the **only** place KPI math lives |
| `06_realtime.sql` | adds `cases` **and `messages`** to the `supabase_realtime`
  publication; sets `REPLICA IDENTITY FULL` on both |
| `05_seed.sql` | sample data — **only after** the 3 auth users exist |
| `99_reset_demo.sql` | truncate `messages`, `cases` (CASCADE, idempotent); **keep**
  `companies`, `workers`, `profiles`, `auth.users`; then re-run `05_seed.sql`
  immediately |

Pre-demo reset (Guide A): run `99_reset_demo.sql`, then `05_seed.sql`. Logins
survive. Do this 30 minutes before the presentation — tests change the data.

## 2. Tables (proposed)

**companies** — `id`, `slug` (unique; `aichi-parts`, `toyohashi-metal`), `name`.

**profiles** — one per auth user: `id` (→ `auth.users`), `company_id` (null for
the cooperative), `role` (`employer` | `coop`), `display_name`. Guide A checks
`profiles` shows **3 rows** after seeding.

**workers** — `id`, `company_id`, `display_name` (demo: **Ting Vit** at Aichi
Parts), `language` (e.g. `vi`), `anonymous_allowed`. Workers have **no auth
account**; they're referenced by the case's secret link. No ID documents, ever
(APPI).

**cases** — the core row:
- `id` (uuid; the demo's "waiting for worker answer" case is fixed as
  `11111111-1111-4111-8111-111111111111`)
- `company_id`, `worker_id` (nullable if anonymous), `category`
- `description_original`, `original_lang`
- `description_ja` (the translated text the dashboard shows; empty here is the
  Guide A "translation broken" symptom)
- `status`: `open` → `replied` → `fixed_pending_confirmation` → `closed`,
  plus `escalated`
- `owner` (text/profile), `reply_due_at` (created + 48 h), `fix_due_at`
  (created + 7 days)
- `serious` (bool — contributes ¥270k instead of ¥90k when at risk)
- `created_at`, `updated_at`, `closed_at` (set only when the worker confirms
  fixed — drives `avg_days_to_fix`)

### State machine (allowed transitions — anything else is a bug)

```
open ──employer reply──▶ replied ──employer "mark fixed"──▶ fixed_pending_confirmation
  │                        │                                    │
  │                        │                                    ├─worker "Yes"──▶ closed
  │                        │                                    └─worker "No"───▶ escalated
  └──cron/run_escalation()─┴── past fix_due_at ─────────────────┴──────────────▶ escalated
escalated ──coop/employer may still reply and mark fixed──▶ (worker may still confirm → closed)
```

Who may trigger what:
- **Employer** (authenticated UPDATE): `open→replied`, `replied→fixed_pending_confirmation`,
  and the same two from `escalated`. Nothing else.
- **Worker** (`security definer` RPC only): `fixed_pending_confirmation→closed`
  or `→escalated`.
- **System** (`run_escalation()`, cron or dashboard-load fallback): anything
  past `fix_due_at` → `escalated`.

**messages** — `id`, `case_id`, `author` (`worker` | `employer`), `body_original`,
`body_translated`, `lang`, `created_at`. Drives the reply thread on `/c/:caseId`
and the dashboard case detail.

## 3. RLS (the security boundary — Guide A step 8)

- Employers: SELECT/UPDATE only rows where `cases.company_id` = their
  `profiles.company_id`. bocchi → Aichi Parts; **miku → exactly 1 case and
  nothing of Aichi's** (hard launch blocker if violated).
  - The UPDATE policy is **explicitly decided** (not left to the builder):
    - `USING (company_id = my_company AND status <> 'closed')` — an employer
      can update any of their own non-closed cases, **including escalated ones**
      (decision: escalation is *not* terminal — the cooperative is a safety
      net, and the employer must still be able to fix the problem after it
      escalates; the case just stays visible to the coop until the worker
      closes it).
    - `WITH CHECK (status IN ('replied','fixed_pending_confirmation'))` — the
      only statuses an employer may *write*. This blocks `→closed` (only the
      worker RPC) and `→escalated` (only the worker RPC and
      `run_escalation()`). Without this clause an employer can
      `UPDATE cases SET status='closed'` and bypass worker confirmation
      entirely. Negative test in `02` §4 (#8).
- Cooperative (`role = 'coop'`): exactly one SELECT policy,
  `USING (auth_role() = 'coop' AND status = 'escalated')`, across companies.
  Employer policies must not grant `authenticated` anything broader, or coop
  isolation silently widens.
- Anonymous workers: **no direct table access**. Everything a worker does goes
  through `security definer` RPCs from `02_worker_functions.sql`:
  - `submit_report(company_slug, worker_id|null, lang, text)` → creates the case,
    returns its `id` (the secret link).
  - `get_case(case_id)` → returns that one case + messages, but only if the
    caller holds the UUID. Returns an **identical empty result** for "doesn't
    exist" and "not yours" — no existence oracle.
  - `set_translation(case_id, ja_text)` → stores `description_ja`,
    **write-once**: the UPDATE only matches while `description_ja IS NULL`,
    so after the legitimate first write the value is immutable from the anon
    side. (Hardened after code review found anon could rewrite any case's
    translation — including the public demo UUID — and deface the employer's
    dashboard mid-pitch.)
  - `confirm_case(case_id, fixed: boolean)` → `fixed=true` sets `closed` +
    `closed_at`; `false` sets `escalated` **synchronously** (the orange box —
    never wait for cron).
- The dashboard's "Mark as fixed" is a normal authenticated UPDATE setting
  `status = 'fixed_pending_confirmation'`; only the worker RPC may set `closed`.

`run_escalation()` must be idempotent and is exactly:

```sql
UPDATE cases SET status = 'escalated', updated_at = now()
WHERE status NOT IN ('closed','escalated') AND now() > fix_due_at;
```

Safe to call on every dashboard load and from cron — re-running is a no-op.
A case created seconds ago has `fix_due_at` 7 days out, so it is never
touched. Write the WHERE clause out in the file; don't leave it implied.

## 4. KPI math (`04_dashboard.sql`, exposed as a view or RPC)

**SQL is the single source of truth for KPI math** — the constants live in
`04_dashboard.sql` and nowhere else. The frontend calls `get_kpis()` and
renders; there is no `src/lib/risk.ts` (deleted before it existed — do not
recreate it).

Constants:
- replacement cost: **¥900,000**
- P(leave): **10%** on-time, **30%** overdue or serious
- ⇒ on-time case = ¥90,000; overdue/serious case = ¥270,000

Definitions:
- **At-risk case** = `status NOT IN ('closed','escalated')` (i.e. open + replied
  + awaiting worker confirmation). Escalated risk moves to the cooperative and
  is no longer the employer's number; closed is done.
- `yen_at_risk` = Σ over at-risk cases of (¥90k, or ¥270k if overdue or serious).
- `overdue` = `now() > fix_due_at AND status NOT IN ('closed','escalated')` —
  the same predicate `run_escalation()` uses.
- `avg_days_to_fix` = `AVG(closed_at - created_at)` over `status='closed'` rows
  — the seed's **one** closed row (#8) yields 4.7. Do **not** add more closed
  rows: Guide A's launch gate counts exactly 9 cases.
- `open_count` = `status IN ('open','replied')`.

Dashboard outputs: `open_count`, `overdue_count`, `yen_at_risk`,
`avg_days_to_fix`.

**Seed arithmetic (now exact, no tuning):** 5 open (2 overdue) + 2 awaiting
confirmation (both on-time) = 2×¥270k + 5×¥90k = **¥990,000**. After the live
test report: +1 on-time case → **¥1,080,000**. After "Yes, fixed" on the ¥90k
awaiting-confirmation demo case: **−¥90,000**. The KPI carries a visible
footnote ("10% on-time, 30% overdue/serious × ¥900k replacement cost — pilot
assumption") so the number is auditable on stage.

## 5. Seed data (`05_seed.sql`) — the exact 9 rows

`age` = how long ago `created_at` is set; deadlines derive from it
(`reply_due = created + 48 h`, `fix_due = created + 7 d`).

| # | id (short) | company | worker | status | timing | ¥ at risk |
|---|---|---|---|---|---|---|
| 1 | `a…01` | Aichi | Ting Vit | `open` — **overdue** | age 9 d | 270k |
| 2 | `a…02` | Aichi | Nguyen Van A | `replied` — **overdue** | age 8 d | 270k |
| 3 | `a…03` | Aichi | Tran Thi B | `open` | age 2 d | 90k |
| 4 | `a…04` | Aichi | Pham Van C | `replied` | age 1 d | 90k |
| 5 | `a…05` | Aichi | Le Thi D | `open` | age 3 h | 90k |
| 6 | `11111111-…` | Aichi | Ting Vit | `fixed_pending_confirmation` | age 3 d | 90k |
| 7 | `a…07` | Aichi | Hoang Van E | `fixed_pending_confirmation` | age 5 d | 90k |
| 8 | `a…08` | Aichi | Vo Thi F | `closed` | created 9 d ago, `closed_at` 4.3 d ago (took 4.7 d) | 0 |
| 9 | `b…01` | Toyohashi | (Nepali worker) | `escalated` (water leak) | age 4 d | — |

**Trade-off to know:** `avg_days_to_fix` has a one-row denominator (#8), which
is fragile if any test closes a case before the demo. The reset script restores
it exactly, so this is acceptable — but if it ever reads wrong on stage, say
"average across resolved cases" and move on. Do **not** add rows past 9:
Guide A's acceptance check counts exactly 9.

Checks this set satisfies:
- bocchi: `open_count` = 5 (#1–5), `overdue_count` = 2 (#1, #2),
  `yen_at_risk` = 270+270+90×5 = **¥990,000**, `avg_days_to_fix` = 4.7 (#8).
- `11111111-…` exists at Aichi in `fixed_pending_confirmation` (Phone 2's
  "Yes" target, −¥90k on confirm).
- **miku sees exactly #11** (Toyohashi's only row) and zero Aichi rows.
- **teto's `/coop` shows exactly #11** (the one escalated case).
- `profiles`: **3 rows** matching the auth users' emails exactly, or
  `05_seed.sql` silently produces an empty `profiles` (Guide A troubleshooting).
- Workers include **Ting Vit** (Vietnamese) at Aichi Parts.
- Re-running `05_seed.sql` is safe after `99_reset_demo.sql`.

## 6. Known unknowns (flag, don't guess)

- **Resolved:** the labels are now pre-filled in `02` §2.2 (`Ngôn ngữ / Tiếng
  Việt / Gửi báo cáo / Có, đã xong / Không, chưa xong`); a speaker verifies
  before the demo.
- `workers` is a small lookup (3–6 rows per company) for the picker; language
  for translation lives on the case (`original_lang`), not the worker.