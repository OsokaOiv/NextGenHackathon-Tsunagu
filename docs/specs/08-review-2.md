# 08 — Second Independent Review (post 07 fixes)

> Read after forming your own view. This review attacks the specs as written NOW (01–06 + Guide A/B/C), not the pre-fix drafts. Where 07 over- or under-fixed, it says so.

---

## 1. FEASIBILITY — realistic, with caveats

The plan **is executable within a hackathon window** — barely — and is materially better than pre-07. The headline risk is not the dashboard but the tail that nobody wants to own.

### 1.1 Scope-cut order — the fixes created a contradiction

`06` Phase 1 scope-cut 1 says "one worker language (Vietnamese)", but **the demo path contradicts it**: step 1 files a report in Vietnamese (requires vi→ja translation), while test 3 requires an employer reply translated back to Vietnamese for Phone 1 to show it. That round-trip — `translate(target=ja)` plus `translate(target=vi)` — exercises two distinct code paths (report-flow vs reply-flow) with different payload shapes and deadlines. Cutting to "one language" without distinguishing directions turns the demo into a single-direction product that cannot pass the acceptance tests as written. Recommended phrasing: "v1 supports exactly one worker language **pair** (`vi ↔ ja`)", not "one language."

### 1.2 "3–4 h build + fix" estimate — optimistic by 30–50%, but not wrong for a competent team

The estimate is a **calibrated hedge** added by 07. Three integrations have independent failure modes (RLS policy typo → silent empty dashboard; missing `REPLICA IDENTITY FULL` → toast never fires; edge function JWT toggle wrong → every report stays Vietnamese). Budgeting 3–4 h of wall-clock build+fix cycles is *directionally right*, but the plan still hides that the three humans (A:backend, B:deploy, C:pitch) all bottleneck before Phase 2 handoff. The handoff graph is A→B (Supabase URL + keys) →B→A (Vercel URL for Auth redirect) →A/B→C (live URL + QR). One late handoff serializes everything. The scope-cut order should be executable **without waiting for A** (e.g., use a stub `description_ja` until translation is green) — currently it isn't.

### 1.3 9-row seed with one-row `avg_days_to_fix` denominator — fragile but acceptable under a hard constraint

04 §4 defines `avg_days_to_fix = AVG(closed_at - created_at) WHERE status='closed'` with exactly **one closed row (#8)** yielding 4.7 days. That is a single-point-of-failure metric: any live test that closes a case before the demo changes the average to a different number, and the spec's fallback ("say 'average across resolved cases' and move on") is **a presentation crutch, not a technical fix**. The saving grace is a real constraint: Guide A §A4 acceptance check **counts exactly 9 rows**, so adding a second closed row would fail the launch gate. Given that hard constraint, the fragile denominator is the least-bad choice — but the spec should add a test-time guard: `99_reset_demo.sql` must be re-run **after** acceptance testing and **30 min before the pitch** (currently in 06 Phase 6), with no ad-hoc closes in between. As written, Phase 4's acceptance tests close a case via "No → escalated" (which doesn't affect the average) **and** via "Yes → closed" (which does), so running all 8 acceptance tests literally breaks the KPI that the next section verifies.

---

## 2. ARCHITECTURE — fresh critique of 03 + 04 as they stand NOW

### 2.1 Employer RLS `WITH CHECK (status IN ('replied','fixed_pending_confirmation'))` — **correct, but narrower than the stated state machine suggests**

Trace of every transition in `04` §2 state diagram against the policy:

```
open → replied            ✔ allowed  (target IN list)
replied → fixed_pending   ✔ allowed  (target IN list)
escalated → replied       ✘ REJECTED (source≠fix, but also: status='replied' is in list — so if the UPDATE policy has no USING guard on source status, this would be ALLOWED as a fresh UPDATE; the spec's single WITH CHECK does not distinguish source)
fixed_pending → closed    ✘ correctly rejected (not in list)
fixed_pending → escalated ✘ correctly rejected (not in list)
open → escalated          ✘ rejected — only run_escalation() / worker RPC may set it
```

The critical finding: the written policy `WITH CHECK (status IN ('replied','fixed_pending_confirmation'))` **does not prevent `escalated → replied`** — it permits it, because `replied` is in the allow-list. Whether that is a bug depends on intent: 04 §2 diagram's dotted line says "escalated — coop/employer may still reply and mark fixed" (i.e., an escalated case can still be replied to). If that is intentional, the policy is **correct**. If the intent is "escalated is terminal," the policy is **wrong** and needs a source-status guard. The spec should make the intent explicit — a reviewer cannot tell whether this is a feature or an oversight. (First review 07 introduced this policy; the ambiguity is new with the fix.)

Employer cannot escalate or close indirectly via this policy — good. Employer also cannot set `closed` — good.

### 2.2 Worker RPC callable by anyone holding the UUID — **acceptable for hackathon, with a documented boundary**

Yes, anyone with the UUID can call `confirm_case(case_id, true/false)`. For random v4 UUIDs (122 bits entropy) this is cryptographically fine. But the **demo UUID `111...111` is public by design** (on a slide, in chat logs, on a phone on stage) — the spec correctly flags this as "public by design" (04 §3). The remaining risk is **enumeration**: probing random UUIDs via timing/error differences. The spec's mitigation (identical 404 for "not found" vs "not yours") is the right hackathon-grade answer; anything stronger (rate-limit, CAPTCHA) is out of scope. Verdict: no change needed, but the demo script should warn the speaker that the fixed case is "anyone who has the link can confirm it — this one is public."

### 2.3 `get_kpis()` at-risk definition — **creates a mid-demo ¥ drop that the script DOES account for, but unhappily**

Definition: `at-risk = status NOT IN ('closed','escalated')` = `open + replied + awaiting confirmation`. So escalated cases are **excluded** from ¥-at-risk.

Demo flow deltas under this definition:

- Seed: 5 open (2 overdue: 270k each) + 2 awaiting (90k each) = **¥990k** ✔
- Live report (Phone 2): +1 on-time open → **¥1,080,000** ✔ (matches spec's `02.5.08` +90k)
- Phone 1 taps **Yes, fixed** on `111...111` (awaiting → closed): awaiting set shrinks, **−¥90k** → ¥990k ✔
- Phone 2 scenario "No, not fixed" (awaiting → escalated): awaiting → escalated, also **−¥90k** from ¥-at-risk, and +1 escalated case appears on `/coop`.

The script's 2:15 line says "If the fix isn't real, the cooperative sees it at once" — it narrates the `/coop` appearance but **does not mention the ¥ number dropping on the projector**. The audience sees the employer dashboard lose ¥90k the instant the worker rejects the fix. On a "¥ at risk" KPI, a rejected fix should feel worse, not cheaper. Two honest options: (a) keep the definition and have the speaker **name the drop** ("that ¥90k is no longer at risk for the employer — it moved to the cooperative's page"); (b) keep escalated cases in the KPI with a different label ("¥ at risk incl. escalated"). The specs chose (a) implicitly but **the script's line doesn't say it** — add one sentence.

### 2.4 Seed table arithmetic, overdue flags, miku/teto visibility, ±90k deltas — **all verified**

- Math: 2 overdue × ¥270k = 540k; 5 non-overdue × ¥90k = 450k; total **¥990k** ✔ (`specifications.md` non-negotiable).
- Overdue rule (04 §4): `overdue = now() > fix_due_at AND status NOT IN ('closed','escalated')`. With `fix_due = created + 7d`, rows aged 9d and 8d satisfy `now() > created+7d` → 2 overdue ✔. Row aged 5d does not.
- The spec's "2 overdue" is **derivable from ages, not stipulated** — a reviewer can confirm it without trusting a flag column.
- miku sees exactly 1 case (row #9 Toyohashi/escalated, filtered by `company_id` RLS) ✔.
- teto sees exactly 1 escalated case (row #9, filtered by `status='escalated'` + `role='coop'`) ✔.
- Demo +90k/−90k deltas hold under "awaiting confirmation counted as at-risk" (chosen definition) ✔. If awaiting were excluded, seed would be ¥630k, not ¥990k — so the inclusion is load-bearing and correct.

### 2.5 Polling every 10 s on dashboard AND coop page — **load is trivial, consistency concern is real**

Load: 2 clients × 1 RPC/10 s = 0.2 QPS against Supabase free tier → negligible. Consistency: polling introduces a **10-second window where worker and dashboard disagree** (e.g., worker tapped No → employer dashboard still shows fixed_pending for up to 10 s). The spec's "Realtime is best-effort enhancement" is the right framing; the only fix-worthy addition is a **per-row optimistic update** on the worker page (show the orange box immediately on RPC success, don't wait for the employer's poll). Without it, the worker stares at a spinner for 10 s after tapping.

### 2.6 `run_escalation()` on dashboard load — **safe for the demo, but the "what stops premature escalation" question reveals an unowned invariant**

What prevents a freshly submitted case from being escalated on the next dashboard load? Answer: the predicate `now() > fix_due_at` where `fix_due = created + 7d`. A case created seconds ago has `fix_due` 7 days in the future, so it is never touched. Good. The real concern is **double-write during the demo**: if the dashboard load calls `run_escalation()` while Phone 1 is mid-confirm ("Yes"), two writers can race on the same status column. Severity: **low** — both write the same terminal state, and the row's `updated_at` orders them; the KPI recomputation is idempotent. Still, the spec should note that `run_escalation()` must be `WHERE status NOT IN ('closed','escalated') AND now() > fix_due_at` (idempotent filter) — currently implied but not stated as a WHERE clause.

### 2.7 Translate abuse mitigations — **honest answer: the in-memory throttle is almost meaningless; the input cap is the real control**

Supabase Edge Functions run as **Deno isolates, possibly multi-instance and frequently cold-started**. An in-memory per-IP counter resets on every cold start and is not shared across instances. Under load it provides no guarantee. The spec labels it "best-effort" (03 §3) — accurate, but undersells how weak it is. Honest hackathon answer: the **input cap (`text.length ≤ 2000`) + target/source allowlist (`ja/vi/en/ne/id/tl`) is the meaningful throttle** (bounds cost per request to ~2k chars). The per-IP throttle is ceremony; keep it only if it is one line (a Map with a 60 s TTL). Do not spend review time on it. The post-event key rotation (`06` Phase 6) is the actual security control.

---

## 3. POINTS OF CONCERN — re-prioritized for implementation

### P0 — will hurt during build or on stage

- **P0-1 `avg_days_to_fix` denominator is 1, and the acceptance tests break it.** Running the full 8-point test suite before the pitch changes the average. Mitigation: `99_reset_demo.sql` → `05_seed.sql` must run **after** acceptance testing and **again 30 min before going on stage** (currently only the second reset is in 06 Phase 6). Add an explicit "do not close a case between the final reset and the pitch" rule. (Partial miss by 07 — 07 introduced the seed table but not the test→metric interaction.)
- **P0-2 Scope-cut "one language" is not executable without redefining the acceptance tests.** Keep v1 as **one pair `vi ↔ ja`**, not "one language." If scope must be cut further, mark test 3 ("reply translates to Vietnamese") as the cut line.
- **P0-3 Escalated→replied transition is ambiguous.** Clarify whether an escalated case may still be replied to. If yes, keep the current `WITH CHECK` allow-list; if no, add a `USING (status != 'escalated')` guard. Either way, write the decision down — a builder will not guess correctly. (Introduced by 07's RLS fix; 07 missed this.)
- **P0-4 (if genuinely resolved, brief) 07's former P0s — RLS close bypass, silent translation failure, dual risk constants, polling-primary, pg_cron fallback, QR domain fallback, in-memory throttle framing — are adequately addressed.** The residual risks above are smaller than the originals.

### P1 — will cause a visible stumble if not addressed

- **P0-adjacent: ¥-at-risk drop on "No" needs one speaker line.** Script 2:15 should say what happens to the number.
- **Worker page needs optimistic escalation UI** (orange box on RPC success), not poll-wait.
- **`run_escalation()` WHERE clause should be written out** as `WHERE status NOT IN ('closed','escalated') AND now() > fix_due_at` to make idempotence visible to the builder.

### P2 — polish, do last

- **Six-language claim (slide 6 "6 worker languages")** is currently contradicted by the `vi ↔ ja` v1 scope. Either label slide 6 "6 languages (roadmap; today: Vietnamese ↔ Japanese)" or remove the number. (07 flagged this; still not resolved in the slide plan text.)
- **Offline / empty states** (07's P2-1/P2-2) — acknowledged but not yet one-liners in 02 §2.3–2.6.

---

## 4. SPEC GAPS — what a builder still has to guess (07's G1–G10 disposition)

| # | 07 gap | Status |
|---|---|---|
| G1 Seed row spec is prose, not a table | **Resolved** — 04 §5 now has a 9-row table with id/company/worker/status/timing/¥. |
| G2 Lifecycle states not transition-guarded | **Mostly resolved** — 04 §2 state diagram exists with allowed transitions and who may trigger each. Remaining ambiguity: the escalated→reply edge (see §2.1). |
| G3 "Average days to fix" definition | **Resolved** — `AVG(closed_at - created_at) WHERE status='closed'` is defined, and the seed's one closed row yields 4.7. |
| G4 No error/empty/loading states | **Partially resolved** — translation-pending badge + "case not found" identical 404 + empty coop state are now specified. Offline/loading spinners are still not one-liners. |
| G5 No rate-limit / abuse story for open function | **Resolved** — input cap (2000 chars), target allowlist, best-effort throttle, post-event key rotation are in 03 §3 + 06 Phase 6. |
| G6 Realtime contract underspecified | **Resolved** — 04 §6 lists `cases` + `messages` in publication, `REPLICA IDENTITY FULL`, and 03 §2 marks polling as primary. |
| G7 Worker identity model vague | **Resolved** — `workers` is a small picker roster; `cases.original_lang` drives translation; multiple cases per worker allowed (04 §2). |
| G8 Reset semantics | **Resolved** — `99_reset_demo.sql` truncate list (cases + messages CASCADE, keep companies/workers/profiles/auth) + idempotency + immediate re-seed are in 04 §1 + 06 Phase 6. |
| G9 Exact UI labels for Vietnamese | **Resolved** — proposed strings (`Ngôn ngữ / Tiếng Việt / Gửi báo cáo / Có, đã xong / Không, chưa xong`) are pre-filled in 02 §2.2 with "verify with speaker" flag. |
| G10 What "overdue" means | **Resolved** — one definition drives both red rows and cron: `now() > fix_due_at AND status NOT IN ('closed','escalated')` (02 §3 + 04 §4). `reply_due_at` is display-only. |

**No new top-10 gaps emerged.** The only recurring micro-gap is the **escalated→reply edge** — promote it to a one-line decision in 04 §2/§3.

---

## Verdict

**Ready to build — yes**, with three one-line fixes before anyone opens Supabase.

The single most important thing to fix first is **the `avg_days_to_fix` test→demo interaction (P0-1)**: add to `06` Phases 4 and 6 that the full acceptance test suite must be followed by an immediate `99_reset_demo.sql` → `05_seed.sql`, and that no case may be closed between the final reset and the pitch — otherwise the 4.7-day KPI (and its government-source footnote) will read wrong on stage and no code change can save it. Second, replace "one language" with "one pair `vi ↔ ja`" everywhere scope-cuts are mentioned.
