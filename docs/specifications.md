# Tsunagu — Specifications (Index)

One-line product: a no-app web tool that lets foreign factory workers in Japan report
workplace problems in their own language, gives the employer a deadline to fix them,
and lets **only the worker** close the case — "not fixed" escalates to the cooperative.

**Status:** pre-build. The original `tsunagu-app.zip` is lost. These specs are the
source of truth and must be sufficient to recreate the whole project from scratch.

---

## How this is organized

`specifications.md` is a **map** — the only file that is always loaded into context.
Each part below is a separate file in `specs/`. **Load a spec file only when working
on that part.** When you open one, follow links inside it as needed; don't preload
the whole set.

| Spec | File | Load it when... |
|---|---|---|
| Goals & Constraints | `specs/01-goals-and-constraints.md` | Planning scope, cutting features, resolving "is this in or out?" |
| Product Spec | `specs/02-product-spec.md` | Building or testing any user-facing screen or flow |
| Technical Architecture | `specs/03-technical-architecture.md` | Writing code, choosing stack, deploying, wiring translation |
| Data Model & Seeds | `specs/04-data-model.md` | Writing SQL, seed data, RLS policies, KPI/yen-at-risk logic |
| Pitch & Demo | `specs/05-pitch-and-demo.md` | Working on slides, speaker script, Q&A, demo choreography |
| Build Plan | `specs/06-build-plan.md` | Deciding what to do next; sequencing tasks across people/agents |
| Critical Review | `specs/07-review.md` | First review; fixes folded into 02–06 |
| Second Review | `specs/08-review-2.md` | Independent re-review; its fixes folded in too |
| Final Review | `specs/09-final-review.md` | Research-grounded quality rubric; verdict GO |
| Code Review | `reviews/code-review.md` | Post-build code review (13 findings, all P0/P1 fixed) |
| Tests | `../tests/README.md` | Vitest suite; `npm test` / `test:coverage` |

## Source material (in this folder)

- `guides/Guide-A-Backend-setup.pdf` — backend runbook (Supabase, translation, security checks)
- `guides/Guide-B-Deploy-domain-phone-test.pdf` — deploy runbook (GitHub, Vercel, DNS, phone test)
- `guides/Guide-C-Pitch-and-demo.pdf` — pitch deck plan + 3-minute demo script
- `archive/tsunagu-scripts-qa.pdf` — **old** pitch scripts + 30-question Q&A. Reference for tone
  and question coverage only. Its story is superseded (see `specs/05-pitch-and-demo.md` § Sources).

## Non-negotiable facts (true everywhere)

- Three demo logins: `bocchi` (Aichi Parts, employer, on stage), `miku`
  (Toyohashi Metal, employer), `teto` (cooperative).
- Worker flow needs **no login and no app**: a mobile web link, opened by QR or LINE.
- Demo end-state: bocchi's dashboard shows **5 open cases, 2 overdue, ¥990,000 at risk,
  4.7 days average**; miku sees exactly **1 case**; the cooperative sees **1 escalated case**.
- Workers never pay. Buyers are cooperatives and registered support organisations.
- The dashboard's **¥990,000 at risk** = 5 open (2 overdue) + 2 awaiting worker
  confirmation: 2×¥270k + 5×¥90k. The KPI label says "open + awaiting
  confirmation" and the math is auditable on stage.
- Secrets (`service_role` key, MyMemory contact email) live only in
  Supabase/Vercel dashboards. Never in the repo, never in chat, never in
  these specs.

## Review status

Three reviews (`07`, `08`, `09`) have been folded into 02–06. The final one
(`09-final-review.md`) scored the set against a researched specification-quality
rubric: **8 of 9 criteria pass, verdict GO**. Headline state: the translate
endpoint has abuse limits, employer RLS can neither close nor escalate cases
(and escalation is explicitly non-terminal), polling is primary over Realtime,
KPI math lives only in SQL, `run_escalation()` is an idempotent RPC that works
without pg_cron, the build plan carries a 3–4 h estimate with a scope-cut
order, and **no case may be closed between the final data reset and the pitch**
(the 4.7-day KPI has a one-row denominator). **No further review rounds are
warranted — build.**

## Live

- App: https://tsunagu-jet.vercel.app
- Worker report link: https://tsunagu-jet.vercel.app/r/aichi-parts
- Repo: https://github.com/OsokaOiv/NextGenHackathon-Tsunagu
- Demo languages are **English and Vietnamese**, both translating to Japanese.
  The language picker switches the whole worker UI, not just the translation
  target.

## Build status

Phase 1 complete (commit `7ed8dc7`): the app, SQL, and edge function are
rebuilt. A post-build code review (`reviews/code-review.md`, 13 findings) has been
fixed — all 3 P0s (anon-writable translation, offline form unmount, dashboard
list/KPI mismatch) and the P1s. A Vitest suite (`tests/`) covers the KPI/seed
math, worker RPC flows, translation client, and edge-function validation:
**44 tests, all passing.** KPI math is verified against the exact seed:
5 open / 2 overdue / ¥990,000 / 4.7 days, with the +¥90k/−¥90k demo deltas.