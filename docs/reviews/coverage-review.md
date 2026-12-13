# Coverage Review — Tsunagu (Day 2)

**Date:** 2026-12-13 · **Suite:** 70 tests, 6 files, all passing  
**Coverage (v8, confirmed via `npm run test:coverage`):** 38.68% stmts / 78.99% branch / 46.15% funcs / 38.68% lines  
**Method:** re-ran `npm run test:coverage`; inspected uncovered line ranges and actual logic density, not file totals; cross-checked SQL and specs.

---

## 1. Numbers in context

38.68% looks low, but the denominator is dominated by whole untested pages (Dashboard 268 lines, Coop 96, Login 78, etc. — together ~40% of all lines). The numerator covers every path the project declares "critical": KPI/seed math, translate validation (client + edge function), the worker report/confirm loop (CasePage + Report), and CaseRow's overdue/translation-badge logic. Branch coverage is 78.99% because the tested files have high branch density and are genuinely exercised; function coverage is 46.15% because entire page components are un-entered, not because tested components lack branches.

RLS/security lives in SQL and is *inherently* uncoverable by Vitest — it is verified by the live-site security gate in the build plan (miku sees 1 row, teto sees 1 escalated). Judging the Vitest suite against RLS is a category error.

**Bottom line:** the percentage is a misleading headline. The question is whether the *right* code is tested.

---

## 2. File-by-file triage of 0%-covered files

| File | Lines | Verdict | Reason |
|------|------:|---------|--------|
| `main.tsx` | 39 | **Acceptable** | Route table + `isConfigured` guard. Fails loudly or not at all; covered by the manual deploy check ("open `/dashboard` directly — 404 means `vercel.json` missing"). |
| `KpiHeader.tsx` | 33 | **Acceptable** | Pure presentational render of `Kpis` + `yen()` formatter and a static footnote. No branching. The meaningful logic (which KPI values are shown) is tested in `kpi.test.ts`; the formatter is trivial and visible on every dashboard load. |
| `NotConnected.tsx` | 17 | **Acceptable** | Static copy. |
| `Topbar.tsx` | 21 | **Acceptable** | Two links + `signOut → location.href='/'`. One-liner auth call; low density. |
| `supabase.ts` | 20 | **Acceptable** | Env-var gating + `createClient` factory. Requires env injection to test non-trivially; breakage surfaces as "NotConnected" or a build-time error, not a silent data bug. |
| `Landing.tsx` | 22 | **Acceptable** | Two `<Link>`s. |
| `QrPoster.tsx` | 35 | **Acceptable** | `QRCode.toCanvas` + `window.print`. QR generation is a third-party library call; print is manual-only. |
| `Coop.tsx` | 96 | **Acceptable (with note)** | `status='escalated'` query + list render. Logic mirrors Dashboard's load/poll/channel pattern. No open-list filter, no toast, no markFixed. If Dashboard were tested, Coop would be redundant. See note below. |
| `Login.tsx` | 78 | **Acceptable for hackathon** | Contains real logic: `route()` role-based redirect and form submit/error handling. But it is auth-gated, exercised on every manual login during the 8-point acceptance test, and a failure is immediately visible (you can't log in). For a demo-day app this is an acceptable manual-test dependency. Flagged as the first candidate if post-hackathon hardening is desired. |
| `Dashboard.tsx` | 268 | **Real gap — see §3** | On-stage screen; contains non-trivial logic that can break silently. |
| `supabase/functions/translate/index.ts` | 100 | **Acceptable (covered by proxy)** | Imported as a Deno file it scores 0% by v8, but 15 tests in `tests/supabase/translate.test.ts` exercise the same handler line-for-line (validation, allowlist, rate-limit, Google passthrough). The replication approach is documented and the file header notes divergence is tracked. |

Note on `Coop.tsx:46`: `.maybeSingle()` vs Dashboard's `.single()` is a deliberate contract difference (coop profile may be null for non-existent auth users). Worth a one-line comment, not a test.

---

## 3. Dashboard.tsx (268 lines, 0%) — deep dive

`Dashboard.tsx` is the on-stage hero screen and the only 0%-covered file with logic-dense, demo-breakable behavior. Extractable/testable units:

### Units inside the file

1. **`open` filter** — `cases.filter(c => c.status !== 'closed')` (line 90). The most demo-visible bug: if this filter were wrong the "Open cases" count, the empty-state banner, and the list rendered on stage would all be wrong — and the error would look like "no data" rather than a crash, so the presenter might not notice why. *Logic-dense, silent failure.*

2. **Toast dedup via `prevIds` ref** — lines 39–46. Tracks which case IDs have been seen; only toasts on *new* IDs after the first load. Bugs here (e.g., re-initializing the set, comparing wrong keys) cause either spam toasts or missing toasts on stage. Subtle, timing-sensitive.

3. **`markFixed`** — lines 178–185. Guard `canMarkFixed = status === 'replied' || status === 'escalated'` (line 195–196) controls the disabled state of "Mark as fixed"; the handler writes `fixed_pending_confirmation`. A wrong guard silently disables a button the presenter needs.

4. **`retryTranslation`** — lines 187–193. Calls `translateText(description_original, 'ja', original_lang)` then `set_translation` RPC. Failure is visible as "translation pending" persisting, but a wrong argument order would be silent.

5. **KPI rendering** — `<KpiHeader kpis={kpis} />` (line 95). The KPI math itself is tested in `kpi.test.ts`; the rendering is a pass-through of the `Kpis` object. Covered by proxy.

6. **Polling + Realtime subscription** — `setInterval(load, 10_000)` + `supabase.channel(...).on('postgres_changes', ...)`. Best-effort enhancement; polling is the guarantee (per spec). Timing-sensitive and env-dependent; low unit-test value.

7. **`sendReply`** — lines 156–176. Translate-then-insert-then-promote-to-`replied`. Multi-step async with Supabase + translate; a failure here is visible (thread doesn't update).

### What is worth extracting/testing vs. leaving to manual test

| Unit | Recommendation |
|------|---------------|
| **Open-list filter (1)** | **Worth extracting.** A 3-line pure function `getOpenCases(cases)` is trivial to test and the failure mode is silent and stage-visible. Highest ROI. |
| **markFixed guard + handler (3)** | **Worth testing** (component test). A render test that asserts the button is enabled only for `replied`/`escalated` and that clicking calls the correct RPC would catch the only non-obvious bug in the file. Second-highest ROI. |
| **sendReply (7)** | Worth a happy-path + one error-path test if time allows, but lower priority — the manual demo exercises it every rehearsal. |
| Toast dedup (2), retryTranslation (4), polling/realtime (6) | **Fine to leave to manual test.** Toast dedup is timing/ref-dependent and low-severity; retryTranslation is a one-off admin action ("check Edge Function logs" → click Retry); polling/realtime is infrastructure glue. All are exercised during the two live rehearsals. |
| KPI rendering (5) | Already covered by proxy. |

---

## 4. Verdict and high-value additions

**Verdict: sufficient to ship for the hackathon.** The suite covers every critical path the project names: KPI math (with demo deltas), translate validation (client + edge function), the worker confirm/escalate loop, Report's submit/anonymous/offline handling, and CaseRow's overdue/badge logic. RLS is verified by the live-site security gate, not by Vitest. The remaining 0%-covered files are overwhelmingly presentational or auth-gated and are exercised by the 8-point acceptance test and two live rehearsals. The 38.68% headline is not a quality signal here — it reflects honest scoping, not missing diligence.

If time remains before the demo, at most three additions are worth making (in priority order — do not chase a percentage):

1. **Dashboard: `getOpenCases` + `markFixed` guard test** — Extract the open-list filter to a pure helper and add a component test for the `canMarkFixed` guard/disabled state and the `mark_fixed` RPC on click. *Retires:* silent "empty dashboard" or disabled "Mark as fixed" on stage — the two most likely stage-visible Dashboard failures.

2. **Login: `route()` role-redirect test** — Mock `auth.getSession` + `profiles.role` and assert `teto` (coop) → `/coop` and employer → `/dashboard`. *Retires:* a refactor that breaks the cooperative's login path, which the manual test does catch but only if someone logs in as teto — easy to skip under time pressure.

3. **`NotConnected` / `main.tsx` smoke render** — One render test asserting the "Not connected to Supabase" copy when `isConfigured=false` and that the route table mounts without throwing. *Retires:* the embarrassment case where a post-deploy env-var misconfig shows a blank page instead of the helpful "not connected" card.

All three together are ~30 lines of test code and run in < 1 s.

---

## 5. Test quality (not quantity)

**KPI tests are faithful to the SQL.** `kpi.test.ts` ports the 9 seed rows from `sql/05_seed.sql` with exact `fixDueOffsetDays` values, re-derives `openCount=5 / overdueCount=2 / yenAtRisk=¥990,000 / avgDaysToFix=4.7`, and checks the demo deltas (live report +¥90k, Yes/No −¥90k, serious +¥180k). The formulas (`atRisk = !closed && !escalated`, `yen = overdue||serious ? 270k : 90k`) are replicated comment-for-comment with SQL line references. Cross-checked against `sql/04_dashboard.sql`: the suite matches the SQL's `status NOT IN ('closed','escalated')` / `now() > fix_due_at` / `serious` predicates. The only caveat is inherent — it re-implements the SQL in JS rather than running the SQL, so a typo that diverges from the SQL in the *same* way on both sides would not be caught. Given the build plan's live-site gate checks the real DB values, this is acceptable for a hackathon.

**Component tests assert behavior, not implementation.** `CasePage.test.tsx` checks that Yes/No buttons appear only for `fixed_pending_confirmation`, that "No" calls `confirm_case({p_fixed:false})` and shows the orange escalation banner while "Yes" does not, and that `case not found` renders for unknown UUIDs. `Report.test.tsx` checks form disabled/enabled states, anonymous vs. worker-identity payloads, navigation to `/c/<id>`, offline banner, and error handling. `CaseRow.test.tsx` checks `isOverdue` for every status branch and the translation-pending badge's time-gate (`>10s` vs. `≤10s` vs. missing `description_ja`). None of these tests assert CSS classes, internal state, or call counts as their primary assertion — they assert what the user sees or what RPC is invoked.

**One quality note:** `Report.test.tsx`'s offline test (line 231–237) asserts `queryByRole('button', {name:/Gửi báo cáo/i})` is *not* in the document when offline, which is fragile — it conflates "banner shown while online=true with form still mounted" with "offline state." The comment says "form should not be shown" but the actual contract (line 90–91: "Keep the form mounted while offline — disable submit instead") means the form *is* mounted. The test passes today because the offline branch in the current `Report.tsx` returns early, but it would give a false positive if the component honor-ed the comment and disabled the button instead. Worth rewording the assertion to `expect(button).toBeDisabled()` when that contract is implemented.

**No concerns** with `translate.test.ts` or `supabase/translate.test.ts` — both exercise validation boundaries, happy paths, error passthrough, and rate-limiting with faithful replication and clear documentation of the Deno-stub approach.
