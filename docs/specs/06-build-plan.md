# 06 — Build Plan

Back to the map: `../specifications.md`. This is the ordered work list that turns
the specs into a finished project. Tasks are sized so a person or an agent can
pick one up cold by reading only the linked spec.

## Phase 0 — Resolve open questions (30 min, whole team)

Answer these before building; each blocks or de-risks something:

1. **What actually survived?** Guide A says Supabase steps 1–4 are done. Log in
   and verify: does the project exist, do tables `cases`/`profiles` exist with
   9/3 rows, do the three auth users exist? If yes, skip Phase 2 steps marked ✔
   and reuse them. If the project is paused (free tier pauses after a week
   idle), click Restore. **This blocks everyone — answer it before any Phase 1
   work starts.** If the project is gone entirely, add 30 min to Phase 2 and
   run SQL 01/02/03/04/06 immediately.
2. **Domain:** does one exist, and who holds the registrar login?
3. **Deck:** where is the current "Tsunagu Pitch" deck (Guide C says duplicate
   it)? The folder only has PDFs.
4. **Names:** the two speakers' real names (old script uses placeholders A/B).
5. **Labels:** the demo supports English and Vietnamese → Japanese; the
   language picker switches the whole worker UI.
6. **Framework:** React+TS (assumed in `03`) or does anyone have a strong
   preference? No guide depends on it.

## Phase 1 — Generate the codebase (Claude, ~1 session)

Read `03` + `04`, then write:

- [ ] Vite app skeleton, router, Supabase client, "not connected" fallback
- [ ] All six pages per `02-product-spec.md`
- [ ] `src/lib/risk.ts` constants; dashboard KPI + realtime subscription
- [ ] QR poster component
- [ ] `sql/01..06` + `99_reset_demo.sql` per `04-data-model.md`
- [ ] `supabase/functions/translate/index.ts` per `03` § 3
- [ ] `vercel.json`, `.gitignore`, README with the runbook links

Done when: `npm run build` passes locally and the app renders the landing page
with the "not connected" state.

**Budget honestly: 3–4 hours of wall-clock build + fix cycles, not one
session.** Integrations fail one at a time (RLS typo → empty dashboard;
Realtime → no toast; edge function toggle → no translation). **Hard
checkpoint:** the moment one report can be submitted and seen translated on
the dashboard end-to-end, stop adding features and move to Phase 2/3.

**Scope-cut order if the checkpoint slips:**
1. **One language *pair* (`en ↔ ja`)**, not "one language" — the demo needs
   both directions (report en→ja in test 2, reply ja→en in test 3). The other
   five languages are slide-6 roadmap. If you must cut further, the cut line
   is test 3 (reply translation): a reply that stays Japanese still demos the
   loop, a report that stays English does not.
2. QR poster = a static image generated from the live URL, not a poster editor.
3. Polling-only dashboard (10 s); Realtime is enhancement, never a gate.
4. Keep `avg_days_to_fix` as "—" rather than fighting the one-row average.

## Phase 2 — Backend live (person A at the dashboard, Claude on call)

Follow Guide A exactly, substituting generated files for "the zip":

- [ ] (✔ skip if verified in Phase 0) Supabase project, Tokyo; run SQL in order
- [ ] (✔) 3 auth users, Auto Confirm, throwaway password; run `05_seed.sql`;
      verify `cases` = 9 rows, `profiles` = 3 rows
- [ ] Decide the team email for the MyMemory `de` parameter (50k/day)
- [ ] Supabase: secret `MYMEMORY_EMAIL` (the email); deploy `translate` via
      editor; **JWT verification off**. No Google key needed.
- [ ] Hand off URL + publishable key + logins to B; logins to C

## Phase 3 — Deploy (person B, Claude on call)

Follow Guide B:

- [ ] Private GitHub repo `tsunagu`; upload **contents** (not a wrapping folder);
      confirm `vercel.json`, `package.json` at root
- [ ] Vercel import (preset Vite) → deploy → send `vercel.app` URL to A
- [ ] Add both `VITE_…` env vars → redeploy → landing page renders
- [ ] Custom domain + DNS records; delete parking records; Cloudflare grey
      cloud; send domain to A (don't wait for the green check)
- [ ] Open `/dashboard` directly by URL after deploy — 404 means `vercel.json`
      is missing or in a subfolder
- [ ] A: set Supabase Auth Site URL + redirect URLs (Guide A step 7)
- [ ] A: translation test — B files a report at `/r/aichi-parts`; check
      `cases.description_ja` is Japanese; empty → Edge Function logs
- [ ] **Security gate on the LIVE site (not localhost):** log in as `miku` →
      exactly 1 case, zero Aichi rows; `teto` → exactly 1 escalated case. A
      failure here blocks everything downstream.

## Phase 4 — Test & secure (persons A + B, two phones)

- [ ] All 8 points of the acceptance test in `02-product-spec.md` § 4 (the 7
      phone checks + the negative "employer cannot close" test)
- [ ] **Immediately after the test suite: A runs `99_reset_demo.sql` →
      `05_seed.sql`.** The "Yes, fixed" test closes a case, and with a one-row
      `avg_days_to_fix` denominator that breaks the 4.7 KPI. From this reset
      until the pitch, **no case may be closed** — not in testing, not in
      rehearsal, not "just checking one thing."
- [ ] Bug list to team chat (even if empty)
- [ ] Send C: live URL, `/r/aichi-parts` link for the QR slide. **The QR
      encodes whichever URL passed the test** — `vercel.app` if DNS isn't
      green; if DNS greens during rehearsal, regenerate the QR and re-scan it.

## Phase 5 — Deck & script (person C, Claude drafts)

Per `05-pitch-and-demo.md`:

- [ ] Duplicate deck → "Tsunagu Day 2"; rebuild slides 1–10; source line under
      every number; remove all old StayBridge/matching/34% content
- [ ] Slide 5 QR = live `/r/aichi-parts`; verify it scans on C's own phone
- [ ] 2–3 backup screenshots of the live screens
- [ ] Rewrite the 3-minute script with real names; adapt the old Q&A answers to
      the cooperative-pays story
- [ ] Read-throughs until < 3:00; post deck in team chat

## Phase 6 — Rehearse & ship (whole team)

- [ ] A resets data (`99_reset_demo.sql` → `05_seed.sql`) 30 min before —
      truncates `messages` + `cases` only; logins/profiles/workers survive.
      This is the **last** reset; nothing that closes a case may run after it.
- [ ] Two full live rehearsals, target 2:45; fix words, not the app. Rehearse
      the fallback line: "while that loads, here's what Linh sees…"
- [ ] Record the 2-minute backup video (screen + phone camera); copy to two
  laptops
- [ ] Final reset before going on stage
- [ ] After the event: nothing to rotate for MyMemory (no API key). If a
      Google fallback key was added, rotate it; the endpoint was public all day

## Final "done when" (from the guides)

- [ ] Live site + custom domain; landing page renders; all 7 phone checks +
      negative RLS test pass
- [ ] Translation live: an English report appears in Japanese on the
      dashboard; failure shows the "translation pending" state, not silence
- [ ] bocchi: 5 open / 2 overdue / ¥990,000 at risk (open + awaiting
      confirmation) / 4.7 days; miku: 1 case; coop: 1 escalated
- [ ] 10 slides, one message each, every number sourced, buyer = cooperatives,
      new features labelled "next"
- [ ] Slide-5 QR opens the live report form; script < 3:00; deck in team chat
- [ ] Two clean rehearsals + backup video on two laptops

## If time is short

Cut in this order: custom domain (use `vercel.app` — Guide B already allows
this) → slide polish → Phase 0 unknowns. **Never cut:** the translation step
(Guide A: "without it, nothing is translated"), the security check, or the
backup video.