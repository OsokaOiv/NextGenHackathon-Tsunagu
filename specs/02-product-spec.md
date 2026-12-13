# 02 — Product Spec

Back to the map: `../specifications.md`. Data shapes live in `04-data-model.md`;
stack and translation contract in `03-technical-architecture.md`.

This is the behavioral source of truth for every screen. If a guide describes a
screen, the guide and this file must agree; if they ever diverge, this file wins
(it was written after the zip was lost).

---

## 1. The core loop (the only thing that must work perfectly)

```
Worker scans QR ──▶ report form (no login, own language, anonymous OK)
      │
      ▼
Case created ──▶ translated to Japanese ──▶ employer dashboard (live toast)
      │                                        │
      │                              owner + 48h reply / 7-day fix deadline
      │                                        │
      │                              employer replies (Japanese)
      │                                        │
      ▼                                        ▼
Worker's secret case link ◀── sees reply in own language
      │
      ├── taps "Yes, fixed"  ──▶ case closes; dashboard ¥-at-risk drops
      └── taps "No, not fixed" ──▶ case escalates to cooperative (orange box)
```

**Only the worker can close a case.** The employer marks "fixed," but the case
stays open until the worker confirms. A "No" escalates. This is the product.

---

## 2. Screens

### 2.1 Landing page — `/`

- Headline: **"Every problem heard. Fixed in 7 days."**
- Two buttons: one to the worker report flow, one to `/login` (employer).
- This is the page that must render after Vercel deploy with env vars set.
  Before env vars are set it may show "not connected to Supabase yet" — that
  state is expected mid-setup, not a bug.

### 2.2 Worker report form — `/r/:companySlug` (demo: `/r/aichi-parts`)

- **No login, no app.** Mobile-first web page.
- Language picker. v1 ships **one real language: Vietnamese (Tiếng Việt)**;
  the other five claimed on slide 6 are roadmap until the loop is green.
  UI strings (proposed — the PDFs are mojibake; a speaker must verify before
  the demo): language label `Ngôn ngữ`, Vietnamese `Tiếng Việt`, submit
  `Gửi báo cáo`, yes `Có, đã xong`, no `Không, chưa xong`.
- Worker picker: the worker selects their name/identity from a small roster of
  that company's workers (demo: **Ting Vit**). Anonymous reporting is allowed.
  Multiple cases per worker are allowed; the case's `original_lang`, not the
  worker row, drives translation.
- Free-text description of the problem, written in the worker's language.
- Submit is **disabled while offline** (`navigator.onLine`), with a "you're
  offline" note — venue Wi-Fi is not a demo dependency we can control.
- On submit: create a `cases` row, call the `translate` edge function, then
  redirect to the worker's case page and prompt them to **bookmark it** — that
  secret link is their only way back (no account).

### 2.3 Worker case page — `/c/:caseId`

- Reached only via the secret case link (UUID). Real cases use random UUIDs and
  the link is the only copy. **The demo's fixed UUID
  `11111111-1111-4111-8111-111111111111` is public by design** — it sits on a
  slide and on a phone on stage; treat everything about that one case as
  readable/confirmable by anyone. Never seed a real worker's data into it.
- Shows the case and the employer's reply **in the worker's language** (the
  employer writes Japanese; the worker reads their language).
- When the employer has marked the case fixed: shows green **"Yes, it is fixed"**
  and red **"No, not fixed"** buttons.
- "Yes" → case closes.
- "No" → orange **"sent to the cooperative"** box appears **immediately**
  (optimistic UI on RPC success — do not wait for the 10 s poll); case
  escalates **synchronously** (worker RPC, not the cron tick).
- States: while loading, a spinner; before any employer reply, "waiting for
  the employer"; if the UUID resolves to nothing, a plain "case not found"
  (identical for "doesn't exist" and "not yours" — no existence oracle); if
  translation is pending, the original text with a "translation pending"
  note; offline, a "you're offline" banner.

### 2.4 Login — `/login`

- Supabase email/password auth for employers and the cooperative.
- Three demo accounts: `bocchi`, `miku`, `teto` (emails/password set at
  Supabase user-creation time; "Auto Confirm" enabled).
- After login, employers land on `/dashboard`; `teto` lands on `/coop`.

### 2.5 Employer dashboard — `/dashboard` (bocchi on stage)

- KPI header, updating live (Supabase Realtime; also refresh every ~10–15 s and
  pull-to-refresh on phones):
  - open case count (demo: **5**)
  - overdue count, shown as red rows (demo: **2**)
  - **¥ at risk** (demo: **¥990,000**; rises to **¥1,080,000** after the live
    test report — i.e. +¥90,000 per new case)
  - average days to fix (demo: **4.7 days**)
- Case list, one row per case: worker, issue, status, deadline, ¥ value.
  Overdue rows render red.
- Live toast when a new report arrives; the new row shows the **Japanese
  translated text**.
- **Translation-failure state:** if a row has `description_original` but
  `description_ja` is still null ~10 s after arrival, show a visible
  "translation pending — check Edge Function logs" badge (and a retry that
  re-calls the function), never a silent Vietnamese row. Empty case list gets
  a plain "no open cases" state.
- Case detail: shows **both the Japanese translation and the original text**,
  the owner, and the 48-hour reply deadline; reply box (employer types Japanese,
  clicks Send); **"Mark as fixed"** button.

### 2.6 Cooperative page — `/coop` (teto)

- Shows escalated cases only (demo end-state: **1 escalated case**). Empty
  state: "no escalations".
- An escalation appears here immediately when a worker taps "No, not fixed"
  (or when deadlines pass — see § 3). The page **polls every 10 s** — it must
  not depend on Realtime or the 5-minute cron tick to show a fresh escalation
  during the demo.

### 2.7 QR poster

- From the dashboard: **QR → QR poster** — a printable poster whose QR encodes
  `https://YOUR-DOMAIN/r/aichi-parts`.
- Scanning with a phone camera opens the report form. Slide 5 of the deck uses
  the same target URL.

---

## 3. Rules

**Deadlines & escalation**
- Every case gets: an owner, a **48-hour reply** deadline, and a **7-day fix**
  deadline.
- A scheduled job (pg_cron, every 5 minutes) moves late cases to the
  cooperative. Escalated cases turn red and remain visible.

**Yen at risk** (from the old Q&A; still the model the dashboard numbers imply)
- Per worker with an at-risk case: **10%** chance of leaving if on time, **30%**
  if overdue or serious, × replacement cost (**¥900,000** default).
- On-time case = ¥90,000; overdue/serious case = ¥270,000.
- **At-risk = every case not `closed` and not `escalated`** — i.e. `open` +
  `awaiting worker confirmation` (`fixed_pending_confirmation`). The KPI label
  must say this out loud: **"¥ at risk (open + awaiting confirmation)"**, with a
  footnote: "10% on-time, 30% overdue/serious × ¥900k replacement cost (pilot
  assumption)."
- Seed check (revised): 5 open (2 overdue) + 2 awaiting confirmation (both
  on-time) = 2×270k + 5×90k = **¥990,000**. The 9-row seed table in
  `04-data-model.md` §5 makes this exact and auditable — no hidden tuning.
- The 10%/30%/¥900k are **assumptions**; the pilot calibrates them. They live
  in exactly one place: SQL (`04-data-model.md` §4). The frontend renders the
  KPI the RPC returns; it never recomputes.

**Overdue** = `now() > fix_due_at AND status NOT IN ('closed','escalated')`.
One definition drives both the red rows and the cron escalation. `reply_due_at`
(48 h) is displayed on the case but is not the escalation trigger.

**Translation scope:** v1 stores one translation per message for the demo pair
**vi ↔ ja**. The "6 worker languages" on slide 6 is a roadmap claim, not a
built feature.

**Privacy (APPI)**
- Minimum data: name or anonymous ID, language, the issue. **No ID documents
  stored.** No individual "flight risk" score. Anonymous reporting available.
- Row-Level Security: each company sees only its own cases (miku must see
  exactly 1 case and zero Aichi Parts cases — this is a hard security check).

**Translation**
- Worker text → Japanese for the employer; employer reply → worker's language.
- Six worker languages are claimed on slide 6; the demo only exercises
  **Vietnamese ↔ Japanese**. Google Cloud Translation, called from the
  `translate` edge function (`03-technical-architecture.md`).
- Workers are not logged in, so the edge function runs with JWT verification
  **off**. The Google key is a Supabase secret, never in the frontend.

---

## 4. The 7-point acceptance test (from Guide B)

1. Phone 1: open `/r/aichi-parts` → pick Ting Vit → pick Vietnamese → write a
   sentence → send. Lands on "my report" page; bookmark it.
2. Laptop (bocchi): within 15 s a toast appears, ¥-at-risk goes ¥990,000 →
   ¥1,080,000, and the new row shows Japanese.
3. Laptop: open the case, send a Japanese reply → Phone 1 shows it in
   Vietnamese within 10 s.
4. Laptop: **Mark as fixed** → Phone 1 shows green Yes / red No.
5. Phone 1: tap **No, not fixed** → orange cooperative box; in a private
   window as `teto`, the case is on `/coop`.
6. Phone 2: open `/c/11111111-1111-4111-8111-111111111111` → tap Yes →
   laptop dashboard drops by ¥90,000 and average days changes.
7. Laptop: QR poster → scan with Phone 2 camera → report form opens.
8. **Negative security test:** while authenticated as `bocchi`, attempt
   `UPDATE cases SET status = 'closed'` via the SQL editor / API — RLS must
   **reject** it. Only the worker RPC may set `closed`.

All must pass on at least one real phone before the project is "done."