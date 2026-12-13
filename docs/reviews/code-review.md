# Tsunagu — Code Review (read-only, pre-demo)

> Against `../specs/02` `03` `04` and `../specifications.md`. Ranked by on-stage impact.

## P0 — breaks demo or security

**1. `sql/02_worker_functions.sql:113` — `set_translation` is anon-writable on any case**
Security-definer, granted to `anon`, only checks `status<>'closed'` and length. Any visitor who learns/guesses a UUID (incl. the public `11111111…` demo case) can overwrite `description_ja` with arbitrary text that then renders on the employer dashboard as the "Japanese translation". No company/ownership check. *Failure:* heckler/two phones overwrite the on-stage translation mid-pitch. *Fix:* add `WHERE company_id = (select company_id from cases where id=p_case_id)` guard or restrict to `description_ja IS NULL`, and ideally require a short-lived HMAC/token instead of raw `anon`.

**2. `src/pages/Report.tsx:90` — offline replaces the whole page vs. spec "submit disabled"**
Spec 02 §2.2 requires the form stays visible with submit disabled + offline note (venue Wi-Fi is flaky). Current `if (!online) return <banner>` unmounts picker/textarea/state, so toggling online re-mounts with lost input and no way to demo "reconnect then submit". *Failure:* blip on venue Wi-Fi wipes the worker's draft on stage. *Fix:* keep form rendered, `disabled={submitting||!online||…}` on the button and render banner inline.

**3. `src/pages/Dashboard.tsx:90` — open list includes `escalated` and `fixed_pending_confirmation`**
`open = status!=='closed'` shows escalated rows on the employer dashboard (spec open_count is `open|replied` only; escalated belongs to `/coop`, at-risk excludes it per 04 §4). So after the worker taps "No" the employer KPI drops but the row stays, and the list count (7+) no longer matches the KPI header (5). *Failure:* auditor on stage asks why ¥-at-risk and row count disagree. *Fix:* `filter(c=>c.status==='open'||c.status==='replied')` for the list; show `fixed_pending_confirmation` in a separate "awaiting worker" section if desired.

## P1 — real bug, likely to bite

**4. `src/pages/Report.tsx:77` — fire-and-forget `translateText` swallows errors with no UI**
`translateText(...).then(ja=>{ if(ja) rpc… })` never surfaces failure; success case immediately `navigate(/c/:id)` so the worker never sees `bookmarkHint` (spec 02 §2.2) and the dashboard's "translation pending" badge+retry is the only clue. If Edge Function key is unset the demo silently shows Vietnamese on the Japanese dashboard. *Failure:* acceptance #2 fails (new row shows Vietnamese). *Fix:* await translation with timeout, still create case, but keep worker on a confirmation screen showing bookmark hint.

**5. `src/pages/Dashboard.tsx:46` + `Report.tsx:77` — no anon rate-limit on `set_translation`/`submit_report`**
`submit_report` caps 2000 chars and allowlists langs, but `set_translation` is called from the browser with the anon key; spamming it is free (edge throttle is per-isolate best-effort per specs/03 §3). *Failure:* DoS cost spike via leaked function URL. *Fix:* move translation to a server-side trigger/RPC that calls Google, not the browser.

**6. `src/pages/CasePage.tsx:12` — initial `view='notfound'` flashes wrong state on slow RPC**
`useState<…| 'notfound'>('notfound')` means first render is "not found" if `loading` guard is ever removed/reordered; also `setView(data as WorkerCaseView)` casts without validating `case`/`messages` shape. *Failure:* transient "Không tìm thấy" on 3G before data arrives (regression risk). *Fix:* init `null`, `setView(data ? data as … : 'notfound')` and guard `if(view==='notfound')`.

**7. `src/pages/Dashboard.tsx:21` + `Coop.tsx:18` — polling + Realtime double-load races toast + stale `selected`**
`load` fires from `setInterval` and from `postgres_changes` simultaneously; `Promise.all([get_kpis, cases, workers])` can interleave, `prevIds` toast dedup races, and `setSelected(sel=> list.find…)` can clear an open detail if the case just moved to `escalated`. *Failure:* duplicate toast or detail panel disappearing mid-reply. *Fix:* debounce `load` (300ms) and guard toast with `useRef` monotonic `lastSeenAt`.

**8. `src/lib/strings.ts:85` — `LANGUAGE_OPTIONS` includes `'my'` but edge allowlist does not**
Frontend shows မြန်မာ (disabled) but `ALLOWED` in `supabase/functions/translate/index.ts:12` and `src/lib/translate.ts:10` is `ja|vi|en|ne|id|tl`. If enabled later, edge returns 400. *Fix:* add `'my'` to both allowlists or remove from options.

## P2 — quality / maintainability

**9. `src/pages/CasePage.tsx:29` — `confirm_case` ignores RPC `false`/error**
`const {data:ok}=rpc('confirm_case')` then `if(ok&&!fixed) setOptimistic` — if `ok===false` (wrong status) no banner, no error, still `load()` which may show stale state. *Fix:* show `t.caseNotFound`-style error when `!ok`.

**10. `src/pages/Coop.tsx:40` — `profiles` fetch assumes RLS returns exactly one row**
`.single()` without `.eq('id', uid)` relies on `profiles_self` policy; if seed created duplicate profiles the query throws and coop stays on "Loading…". *Fix:* `.eq('id', session.user.id).maybeSingle()` and handle error.

**11. `sql/02_worker_functions.sql:65` — unknown `worker_id` silently becomes anonymous**
`p_worker_id` mismatch does `p_worker_id:=null` instead of error; worker thinks they filed as themselves, dashboard shows "anonymous". *Failure:* demo roster attribution silently wrong. *Fix:* `raise exception 'unknown worker'` or surface warning to UI.

**12. `supabase/functions/translate/index.ts:31` — CORS `*` with anon endpoint**
Wildcard is intentional per spec (JWT OFF), but leaves function URL scrapable. Acceptable for demo if key is rotated post-event as spec mandates; add comment linking rotation checklist. *Fix:* schedule rotation, or pin `Access-Control-Allow-Origin` to deployed domain.

**13. `vercel.json` — SPA rewrite is correct; ensure env var name matches `VITE_SUPABASE_PUBLISHABLE_KEY`**
Spec allows `anon public` legacy name; mismatch causes silent `NotConnected` screen. Already handled — keep both names in docs.

---

## Overall assessment

The rebuild is faithful to the specs: state machine, RLS `WITH CHECK` blocking employer `closed/escalated`, KPI math in SQL, translation-pending badge+retry, and polling-primary freshness are all correctly implemented. The demo-critical gap is the anon-writable `set_translation` plus the Report offline unmount and Dashboard list-vs-KPI mismatch — all three are visible on stage and worth fixing before the pitch. With those addressed and the Google key rotation after the event, the app is presentable.
