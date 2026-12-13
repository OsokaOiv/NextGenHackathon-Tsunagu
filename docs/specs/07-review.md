# 07 — Critical Review (rebuild without the zip)

> Read this before building. The specs are good for a hackathon, but several
> choices will bite on stage if taken literally. Each finding names the file and
> section to change.

---

## 1. Feasibility — can this be built and demoed in the time budget?

**Short answer:** no, on the guides' clock. The guides budget ~1 h per role with
the zip present. Rebuilding from scratch adds a hidden half-day that the plan
hand-waves as "Claude, ~1 session" in `06-build-plan.md` Phase 1.

**What will blow up (concrete):**

- **Rebuilding the full app + RLS + Realtime + i18n + translate edge function from
  scratch** in one Claude session is optimistic by 2–3×. Each of those is a
  separate integration with its own failure mode (RLS policy typo → silent empty
  dashboard; Realtime publication missing `REPLICA IDENTITY FULL` → toast never
  fires; edge function name/JWT toggle wrong → every report stays in Vietnamese).
  Budget **3–4 h of wall-clock build + fix cycles**, not one session. `06` Phase 1
  should say this explicitly and add a checkpoint: "if the dashboard, one report
  submit, and one translation round-trip don't work end-to-end, stop and cut scope
  before proceeding to deploy."
- **The 3-person / 3-hour parallel plan assumes the Supabase project still exists
  and is unpaused.** Guide A now claims "steps 1–4 are done" — if the free-tier
  project was paused (>7 d idle) or deleted, Phase 0 becomes a 30-min detour that
  blocks everyone. `06` Phase 0 Q1 ("does the project exist?") must be answered
  *before* anyone starts Phase 1, and the plan needs a branch: "if no project,
  add 30 min to Phase 2 and run SQL 01/02/03/04/06 now."
- **i18n + 6 languages + QR poster + two dashboards + coop view + KPI math + seed
  tuning** is too many surfaces to polish. The demo only exercises `vi ↔ ja`; the
  other four languages are a slide claim. Treat them as such — don't build a
  language picker with six real locales before the core loop works.

**What to cut or simplify (in order):**

1. Ship **one worker language (Vietnamese)** end-to-end first; add the other five
   as static labels behind a feature flag. (`02` §2.2, `03` §3 — note "demo language
   is `vi`; other locales are slide-only until the loop is green.")
2. Defer the QR poster component to a static image generated once from the live
   URL — don't build a poster editor. (`02` §2.7 → "v1 is a printable page with
   one `<QRCode>` component; no customization.")
3. If short on time, drop Realtime toast polish and rely on the 10 s poll; the
   guides' "15 s toast" is a nice-to-have, not a gate. (`03` §2 — mark polling as
   primary, Realtime as enhancement.)

---

## 2. Architecture — what the design gets wrong or leaves risky

### 2.1 Anonymous worker via UUID secret (`04` §3, `02` §2.3)

- **UUID as bearer token is weak.** v4 UUIDs have 122 bits of entropy — fine
  *if* they never leak — but `04` also mandates a **fixed demo UUID
  `11111111-1111-4111-8111-111111111111` that will be on a QR slide, in chat
  logs, and on a phone left on stage.** Treat that UUID as public by demo time.
  Anyone with it can read/confirm that case via the RPCs. That's acceptable for
  a demo case, but the spec should say so: "the demo case is public by design;
  real cases use random UUIDs and the link is the only copy."
- **Enumeration:** without rate limiting, an attacker can probe `/c/:caseId` with
  random UUIDs; even a low hit rate leaks existence via timing/error differences.
  For a hackathon this is P2, but the edge function and the RPCs should at least
  return identical 404 shapes for missing vs. unauthorized. Add to `04` §3:
  "RPCs return `null`/404 for any UUID they cannot resolve; never distinguish
  'not found' from 'not yours'."
- **Bookmark loss = account loss.** The spec is honest about this ("their only way
  back"), but the guides don't stress that clearing phone storage loses the case
  forever and that the worker has no recovery path. That's fine for a demo; for
  the pitch, have a one-liner ready: "pilot adds SMS/LINE recovery; demo is
  bookmark-only by design." Put that in `05` Q&A stance.

### 2.2 RLS for the cooperative (`04` §3, `03` §6)

- **Spec says "coop sees only `escalated` cases across companies."** That's
  correct as intent, but the proposed schema in `04` §2 has no `escalated`
  table — it's a status on `cases`. A policy like
  `role='coop' AND status='escalated'` is fine, but if any later migration adds
  a `SELECT` policy that grants `authenticated` broader access, the coop isolation
  can silently widen. Pin it: `04` §3 should include the exact policy text to be
  generated, e.g. `CREATE POLICY coop_escalated ON cases FOR SELECT USING
  (auth_role()='coop' AND status='escalated')`, and note that the employer
  policies must explicitly exclude `escalated` visibility unless the employer owns
  the case.
- **"Only worker can close" is enforceable, but the spec's mechanism is easy to
  get wrong.** `04` §3 says the dashboard's "Mark as fixed" is an authenticated
  `UPDATE` to `fixed_pending_confirmation` and only the worker RPC may set
  `closed`. If the RLS `UPDATE` policy for employers is `USING (company_id =
  my_company)` without a `WITH CHECK` on `status`, an employer can `UPDATE cases
  SET status='closed'` directly and bypass the loop. `04` §3 must require
  `WITH CHECK (status IN ('replied','fixed_pending_confirmation'))` for employer
  updates and a separate policy that *only* the `security definer` RPC may set
  `closed`/`escalated`. Add a negative test to `02` §4: "as bocchi, attempt to
  set a case to `closed` via SQL — must fail."

### 2.3 Translate edge function with JWT off (`03` §3, `02` §3)

- **This is the biggest cost/abuse hole.** `POST {text, target}` with a Google
  Cloud Translation key behind it and `JWT verification OFF` means anyone who
  discovers the function URL (it's in the browser bundle's network tab) can burn
  the team's quota. Free tier is 500k chars/month, but a single abusive loop can
  hit it during the demo. The spec names the risk but offers no mitigation.
- **Minimum viable mitigations that fit a hackathon (pick two):**
  - Input cap: reject `text.length > 2000` and `target` not in an allowlist
    (`ja`,`vi`,`en`,`ne`,`id`,`tl` — whatever the six claimed languages are).
    Document this in `03` §3 contract as a 400 error.
  - Per-IP / per-minute throttle in the function (in-memory counter is enough
    for a demo; note it's best-effort). Mention it in `03` §3.
  - Rotate the Google key immediately after the event; add a post-demo checklist
    to `06` Phase 6.
  - Long-term (don't build now): move the call behind an authenticated RPC or add
    Supabase Edge Function rate limits / WAF — list as "next" in `05` slide 9.

### 2.4 Realtime + polling fallback (`03` §2, `04` §6)

- **"15 s toast" is not guaranteed by Supabase Realtime on free tier.** Two
  gotchas the specs don't mention:
  - The publication must include `cases` *and* `messages` if the worker page is
    to see replies live; `04` §1 lists only `06_realtime.sql` for `cases`.
  - Tables need `REPLICA IDENTITY FULL` (or at least a PK) for `UPDATE`/`DELETE`
    payloads; without it, the dashboard won't see status transitions.
  Add both to `04` §6 and to `03` §2's fallback note: "poll every 10 s is the
  primary freshness guarantee; Realtime is best-effort and may lag on free tier."

### 2.5 Yen-at-risk: the ¥990k inconsistency (`02` §3, `04` §4, `03` §2)

- **The arithmetic doesn't close.** `02` §3 states `10%` on-time / `30%` overdue
  × `¥900k` ⇒ `¥90k` / `¥270k` per case. `04` §4 notes that `5 open / 2 overdue`
  under that formula is `2×270k + 3×90k = ¥810k`, not the required `¥990k`.
  The spec resolves this as "tune the seed, not the formula" — i.e. smuggle an
  extra `¥180k` via a `serious` flag or an extra at-risk worker that isn't
  counted as an open case. That is defensible, but it makes the demo number
  **unexplainable on stage**: a judge asking "how is ¥990k computed?" will get
  an answer that doesn't match the slide.
- **Recommendation:** keep the formula, but **change what the dashboard counts.**
  Two honest options; pick one and write it into `02` §3 and `04` §4:
  - (a) Dashboard sums *all* at-risk value including `fixed_pending_confirmation`
    (not just `open`), and the seed has 7 at-risk cases of which 5 are `open`.
    Header: "¥ at risk (open + awaiting confirmation)" — one extra label.
  - (b) Add a visible `serious` case that contributes `¥270k` instead of `¥90k`;
    label it "serious" in the UI so the math is auditable.
  - Either way, add a tooltip/footnote on the KPI: "10% on-time, 30% overdue/
    serious × ¥900k replacement cost (pilot assumption)."

### 2.6 Two sources of truth for risk constants (`04` §4, `03` §1)

- `04_dashboard.sql` and `src/lib/risk.ts` both hold `10% / 30% / ¥900k`. Drift
  is certain. The spec notes "keep in sync" — that's not a mechanism. Make SQL
  the source of truth: expose a `risk_constants` view or a `get_kpis()` RPC that
  returns computed KPIs, and have the frontend call it rather than recomputing.
  `src/lib/risk.ts` should then contain only display formatting, or be deleted.
  File to change: `04` §4 (define the view/RPC) and `03` §1 (remove `risk.ts`
  as a constant store).

### 2.7 One stored translation per message (`03` §3, `02` §3)

- Storing a single `description_ja` / `body_translated` is fine for the
  `vi ↔ ja` demo, but it contradicts the "6 languages" claim if taken literally
  (you'd need 6 translations per message). The spec is right to note "demo only
  exercises `vi ↔ ja`" — make that explicit in `02` §3 and `05` slide 6:
  "v1 stores one translation per message for the demo pair; multi-language fan-out
  is next (slide 9)."

### 2.8 pg_cron every 5 min on free tier (`04` §3, `03` §4)

- `pg_cron` is **not available on all Supabase free-tier projects** (extension
  must be enabled, and scheduling can be disabled). The spec mentions the
  extension toggle but not that the job may simply not run. More importantly,
  a 5-minute escalation loop interacts badly with a 3-minute demo: if a case is
  created overdue, it won't escalate until the next tick — possibly after the
  speaker has left the slide. Fix: `04` §3 should expose a manual
  `run_escalation()` RPC that the seed and the demo can call, and `03` §4 should
  note "if `pg_cron` is unavailable, the app calls `run_escalation()` on
  dashboard load as a fallback."

---

## 3. Points of concern / risks for implementation (prioritized)

**P0 — demo-killers (fix before any polish):**

- **P0-1 Rebuild time not budgeted.** `06` Phase 1 as written will miss the
  deploy window. Add a hard checkpoint and scope-cut list (see §1).
- **P0-2 Translation failure = silent empty field.** If the edge function name,
  JWT toggle, or secret is wrong, `description_ja` stays empty and the dashboard
  shows Vietnamese — the troubleshooting table in Guide A buries this. Add a
  visible error state: dashboard row shows "translation pending — check Edge
  Function logs" when `description_original` is set but `description_ja` is null
  after 10 s. (`02` §2.5, `03` §3, `04` §2 — new empty/error state.)
- **P0-3 RLS misconfiguration leaks cross-company data.** This is Guide A's "hard
  launch blocker" — the spec should add a pre-demo gate: log in as `miku` and
  `teto` on the *live* site (not just localhost) and screenshot the counts.
  Promote `06` Phase 4's security check to Phase 3 gate. (`04` §3, `06` Phase 3.)
- **P0-4 Employer can close a case via UPDATE.** See §2.2 — missing `WITH CHECK`
  bypasses "only worker can close." Must be fixed in `04` §3 before any data
  is seeded.

**P1 — serious (will hurt credibility or cause on-stage failure):**

- **P1-1 Open translate endpoint burns quota.** See §2.3 — add input cap +
  allowlist + note to rotate key. (`03` §3.)
- **P1-2 Realtime not firing on free tier.** See §2.4 — add `REPLICA IDENTITY`
  note and make polling primary. (`03` §2, `04` §6.)
- **P1-3 Yen-at-risk number is unexplainable.** See §2.5 — pick (a) or (b) and
  label the KPI honestly. (`02` §3, `04` §4, `05` slide 4.)
- **P1-4 Dual risk constants drift.** See §2.6 — SQL is source of truth. (`04` §4.)
- **P1-5 QR points at a domain whose DNS isn't green.** Guide B says "don't wait
  for the green check" — correct — but the deck's QR must encode the *live* URL
  (`vercel.app` fallback if DNS is pending). `05` slide 5 and `06` Phase 5
  should say: "QR = whichever URL passed the 7-point test; update the slide if
  DNS greens during rehearsal."
- **P1-6 "No, not fixed" escalation timing.** The script (`05` demo table 2:15)
  expects a second escalation *within 3 minutes* via worker tap. That's instant
  (RPC), not pg_cron — but the orange box and the coop view must update without
  a page reload. If the coop page relies on pg_cron or Realtime alone, `teto`
  may see nothing on stage. Require: worker `confirm_case(fixed=false)` sets
  `escalated` synchronously and the coop page polls every 10 s. (`04` §3, `03` §2.)
- **P1-7 Secret handling.** Guides correctly say "never in the repo," but the
  generated `supabase/functions/translate/index.ts` will be in GitHub history if
  someone commits a hardcoded key during debugging. Add to `03` §3 and `.gitignore`:
  "the function reads `Deno.env.get('GOOGLE_TRANSLATE_API_KEY')`; no key literal
  may appear in the file — CI should grep for `AIza`."
- **P1-8 Data reset correctness.** `99_reset_demo.sql` must truncate `cases` and
  `messages` but *not* `profiles`/`auth.users`/`companies`/`workers`, and must be
  idempotent after a partial test run. `04` §1 and `06` Phase 6 should define the
  exact truncate list and note "re-run `05_seed.sql` immediately after."

**P2 — nice-to-fix (polish, do last):**

- **P2-1 Offline phone behavior.** No spec for airplane mode / flaky venue Wi-Fi.
  Minimal fix: report form disables Submit while offline and shows "you're
  offline" (navigator.onLine). (`02` §2.2.)
- **P2-2 Empty states.** What does an employer with zero cases see? What does the
  worker's case page show before the employer replies? Add one-line empty states
  to `02` §2.3–2.6.
- **P2-3 Google Translate failure mid-demo.** No error path: if Google returns 429
  or 403, the case is created but `description_ja` is empty. Decide: show original
  + "translation pending (tap to retry)" with a retry button that re-calls the
  function. (`03` §3, `02` §2.5.)
- **P2-4 pg_cron unavailable fallback.** See §2.8. (`04` §3, `03` §4.)
- **P2-5 Six-languages claim.** See §2.7 — label as "next" or keep to one stored
  translation. (`02` §3.)
- **P2-6 Mojibake labels.** `02` §2.2 lists garbled Vietnamese from the PDFs and
  punts verification to Phase 0 Q5. Pre-fill sensible strings now and mark them
  "to be verified by a speaker": e.g. `Ngôn ngữ / Tiếng Việt`, `Gửi báo cáo`,
  `Có, đã xong` / `Không, chưa xong`. (`02` §2.2, `06` Phase 0.)
- **P2-7 Demo timing is tight.** The 3-minute script (`05` demo table) has 6
  handoffs and two phone taps; one slow translation or missed toast blows the
  window. Rehearse to 2:45 and have the backup video cued on slide 5 per `05`
  "if anything fails." Add a fallback line to the script: "while that loads,
  here's what Linh sees…"
- **P2-8 `vercel.json` SPA fallback.** The spec correctly calls this out (`03`
  §1), but the guides' troubleshooting still lists "refreshing `/dashboard` 404s"
  as a common symptom — keep the check in `06` Phase 3 ("open `/dashboard`
  directly after deploy; if 404, `vercel.json` is missing").

---

## 4. Spec gaps — top 10 things an implementer would have to guess

| # | Gap | Suggested resolution (file/section to add it) |
|---|---|---|
| G1 | **Seed row spec is prose, not a table.** "5 open / 2 overdue / ¥990k / 4.7 days" plus "1 Toyohashi case + 1 escalated + 1 fixed-pending demo case" totals 9, but the prose doesn't enumerate statuses, deadlines, or which rows carry the ¥990k. | `04` §5: add a 9-row seed table (id, company, worker, status, age, serious, contributes ¥) that sums to the required header. Choose §2.5 option (a) or (b) first. |
| G2 | **Case lifecycle states are named but not transition-guarded.** When can `open → replied` vs. `open → escalated` happen? Can `escalated` be replied to? | `04` §2: add a state diagram with allowed transitions and who may trigger each (employer UPDATE vs. worker RPC vs. cron). |
| G3 | **"Average days to fix" definition.** Mean of closed cases? Open+closed? Demo says 4.7 days — seed must imply a specific denominator. | `04` §4: define `avg_days_to_fix = AVG(closed_at - created_at) WHERE status='closed'` (or whatever the seed assumes) and note the seed's closed cases that yield 4.7. |
| G4 | **No error/empty/loading states.** What the UI shows when translation is pending, when a case is not found, when the coop has zero escalations, when offline. | `02` §2.3–2.6: add one paragraph each for `loading`, `empty`, `error`, `offline`. |
| G5 | **No rate-limit / abuse story for the open function.** See §2.3. | `03` §3: add input cap, target allowlist, and a post-event rotation note. |
| G6 | **Realtime contract is underspecified.** Which tables/channels, which events, what payload shape, what replica identity. | `04` §6: list `cases` + `messages` in the publication, require PK, state that poll is primary. `03` §2: note the channel name and fallback interval. |
| G7 | **Worker identity model is vague.** Is `workers` a fixed roster per company? Can a worker file multiple cases? Is language on the worker or on the case? | `04` §2: clarify — `workers` is a small lookup (3–6 rows per company) for the picker; `cases.original_lang` is the source of truth for translation; multiple cases per worker allowed. |
| G8 | **Reset semantics.** What `99_reset_demo.sql` truncates, what it keeps, and whether it cascades to messages. | `04` §1 + `06` Phase 6: enumerate the truncate list; require `CASCADE` on `messages`; note idempotency. |
| G9 | **Exact UI labels for Vietnamese.** PDFs are mojibake; implementer will ship wrong strings. | `02` §2.2: pre-fill proposed strings and mark "verify with speaker" (see P2-6). |
| G10 | **What "overdue" means.** `fix_due_at` (7 d) or `reply_due_at` (48 h) or both? Dashboard says "2 overdue" — which deadline? | `02` §3 + `04` §4: define `overdue = now() > fix_due_at AND status NOT IN ('closed','escalated')` (or reply-based, but pick one and use it for both escalation and the red row). |

---

## Bottom line

The specs are unusually thorough for a lost-zip rebuild and would let a careful
team reconstruct the product. The three biggest risks are **(1) rebuild time
not budgeted** (`06` Phase 1), **(2) the translate endpoint's abuse surface**
(`03` §3), and **(3) the yen-at-risk number being unexplainable on stage**
(`04` §4 / `02` §3). Fix those, nail RLS + the 7-point phone test, and the rest
is polish. The team wants to find problems now — these are the ones that would
have found them on stage.
