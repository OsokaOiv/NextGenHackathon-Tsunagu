# 01 — Goals & Constraints

Back to the map: `../specifications.md`.

## Goal

Deliver the **complete Tsunagu loop** live on the internet, plus a pitch deck, such
that a judge can scan a QR code, file a report as a worker in their own language,
watch it arrive in Japanese on an employer dashboard with a deadline and a yen
value, and see the case close — or escalate — based only on the worker's answer.

Success is the "Done when" lists in the three guides, reproduced here as the
acceptance checklist in `06-build-plan.md`.

## The one hard constraint that changed

The original `tsunagu-app.zip` (source code, `sql/` files, `supabase/functions/translate/`)
is **lost**. Everything it contained must be **recreated from these specs**. The
guides were written assuming the zip exists; wherever a guide says "open the file
from the zip," it now means "generate it from the spec." This affects:

- the Vite app (`03-technical-architecture.md` defines structure and behavior)
- the SQL files `01`–`06` and `99_reset_demo.sql` (`04-data-model.md` defines schema)
- the `translate` edge function (`03-technical-architecture.md` defines its contract)

## Other constraints

- **Time:** the guides budget one hour per role, three roles in parallel (A: backend,
  B: deploy, C: pitch). Recreating the app from scratch adds build time that the
  guides don't budget. See `06-build-plan.md` for a realistic sequence.
- **No-code runbooks still hold:** the A and B steps happen in web dashboards
  (Supabase, Google Cloud, GitHub, Vercel, registrar). Code is written locally by
  Claude and pushed to GitHub by a human.
- **Free tiers only:** Supabase free, Vercel Hobby, MyMemory translation free
  (no API key; 5,000 chars/day anonymous, **50,000 chars/day** with the `de`
  contact-email parameter). A domain must exist or be bought (any cheap
  `.com`/`.app`/`.work`).
- **Secrets:** the MyMemory contact email (`MYMEMORY_EMAIL`) lives only in
  Supabase Edge Function secrets; the Supabase `service_role` key is never
  used or shared; only the Project URL and publishable key go to the frontend
  (as `VITE_` env vars).
- **Stack is fixed by the guides:** Supabase (Postgres + Auth + Realtime + Edge
  Functions), Vite frontend, Vercel hosting. Do not substitute.
- **Content rules from Guide C:** one message per slide, mostly white, one main
  color + one accent; every number on a slide needs a government source line;
  unsourceable numbers are dropped (this kills the old "34% leave in year one").

## Scope: in / out

**In (must exist for the demo):** the full report → translate → reply → confirm →
escalate loop; employer dashboard with live KPIs and yen-at-risk; cooperative page;
QR poster; three seeded demo logins; the 10-slide deck; the 3-minute script.

**Out (roadmap slide only, unless the team decides otherwise):** 30-day promise
check, safety/injury category, line/shift/dorm field, payslip explainer, new-hire
matching, ESD tracking. These appear on slide 9 as "next" — they are **not** to be
built into the app for the demo.

## Roles

The guides assume three people. With Claude writing the code, roles A and B shrink
to "dashboard operator + tester." One person can hold multiple roles; the handoffs
(keys, URLs, logins) still apply and are listed in `06-build-plan.md`.