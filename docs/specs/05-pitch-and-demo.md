# 05 — Pitch & Demo

Back to the map: `../specifications.md`. Full slide plan and demo script:
`../guides/Guide-C-Pitch-and-demo.pdf`. Old scripts + Q&A: `../archive/tsunagu-scripts-qa.pdf`.

## Which story wins

The Day-2 deck follows **Guide C**, full stop. The old `tsunagu-scripts-qa.pdf`
is reference material only:

| Use the old PDF for | Never use the old PDF for |
|---|---|
| Speaker rhythm, handover style ("[B's name]?") | Slide content — the story changed |
| Q&A coverage and the "15-second answer" rule | The buyer: old says factories pay; **new: cooperatives pay** |
| Objection handling structure | Unsourced numbers ("34% leave in year one" is explicitly banned) |
| The "we don't know yet" honesty pattern | Matching/ESD-tracking roadmap — now it's promise-check/safety/dorm |

Numbers that survive into Day 2 must be re-sourced from Guide C's government
figures (MHLW Sept 2025: 73.2% of 11,355 inspected trainee workplaces broke
labour law; machine safety 25.0%, unpaid overtime premiums 15.6%; MHLW 2024
survey: 14.9% didn't know where to ask; 20.6% underpaid → 62.7% less overtime
than promised, 32.5% unaware of tax/insurance; JILPT 2025: 58.4% vs 23.4%
stay-intent). Anything else gets dropped, not invented.

## Deck (10 slides, one message each)

1. **Tsunagu — every problem heard, fixed in 7 days.** "For foreign factory
   workers and the cooperatives that support them." Team names.
2. **Problems at trainee workplaces are common, and workers don't know where to
   go.** The MHLW 2025/2024 figures above, source line in small text.
3. **We start with blue-collar factory workers.** Trainees + SSW; the underpayment
   figures; each worker has a cooperative/support org legally responsible.
4. **One loop: report, fix, the worker confirms.** QR → report in own language
   (anonymous OK) → Japanese case, owner, 48 h reply / 7-day fix → employer
   fixes → only the worker closes it. "Not fixed" → cooperative.
5. **Live demo.** Big QR to `https://YOUR-DOMAIN/r/aichi-parts` + the URL as
   text. "Scan it: you are a worker now."
6. **How it works.** 5 boxes: phone web page (no app, no login, secret case
   link) → employer dashboard → Supabase with row-level security → Google
   Translate (roadmap: 6 worker languages; **today: English + Vietnamese → Japanese**)
   → auto-escalation every 5 min. "No ID documents stored (APPI)."
7. **Cooperatives pay; workers never pay.** Buyer: cooperatives (kumiai) +
   registered support organisations. ¥2,500/worker/month bundled into member
   fees. Employer gets dashboard + ¥-at-risk; cooperative gets escalations and
   an inspection record.
8. **We fix what's in the job; partners handle the rest.** Housing: real estate
   firms that rent to foreigners (GTN possible). Legal: sharoushi + lawyers.
   Link free public lines (9-language labour hotline). Tsunagu is the case
   record, not legal advice.
9. **Next.** 30-day promise check; safety/injury category (24 h reply);
   line/shift/dorm field; later, payslip explainer. **Label these "next" — they
   are not built.**
10. **Every problem heard. Fixed in 7 days.** Ask: 90-day pilot, one
    cooperative + 5 factories. Live URL + QR again.

Style: keep the current simple deck — mostly white, one main colour, one
accent, one message per slide. Every number carries a source line.

## Demo (3 minutes, choreography from Guide C)

Setup 10 min before: laptop on projector as `bocchi` at `/dashboard`; Phone 1
at `/c/11111111-1111-4111-8111-111111111111`; Phone 2 ready to scan the slide-5
QR; private window as `teto` at `/coop`; data reset 30 min before (dashboard
reads ¥990,000).

| Time | Screen | Line |
|---|---|---|
| 0:00 | Dashboard: ¥990,000 at risk, 2 red rows | "Five open problems, two already late…" |
| 0:30 | Phone 2 scans QR → Ting Vit → English → send | "Linh works nights. No app, no account, anonymous." |
| 1:00 | Toast, new row, ¥1,080,000 | "The employer sees it in Japanese, 48-hour deadline." |
| 1:15 | Open case, show Japanese + original, reply | "The employer writes Japanese. Linh reads English." |
| 1:45 | Phone 1 taps Yes → dashboard −¥90,000 | "Only the worker can close a case." |
| 2:15 | Mark fixed → Phone 2 taps No → switch to coop window | "If the fix isn't real, the cooperative sees it at once."
  **Note the ¥ drop out loud:** the rejected case leaves the employer's
  "at risk" number (−¥90k — escalated cases move to the cooperative's books).
  Say: "that ¥90,000 just moved from the employer's risk to the
  cooperative's desk." If you don't narrate it, the audience reads a falling
  "cost of ignoring problems" number as good news. |
| 2:45 | Back to slide 10 | "…and the cost of ignoring it in yen." |

**If anything fails on stage: "Let me show you the recording." Never debug
live.** Rehearse twice aiming for 2:45; record the backup video (laptop screen
+ phone camera) after the data reset; store it on two laptops.

## Q&A stance

- Answer in 15 seconds, then stop. Case/government numbers are facts; our own
  numbers are "we assume." If unknown: "We don't know yet. The pilot is
  designed to find out." Never invent.
- Adapt the old PDF's 30 answers to the **new** story before use: buyer =
  cooperatives (old Q16/19/21/22 answers assume the factory pays), price ¥2,500
  stays, yen-at-risk math (old Q11) still holds — and now matches the seed
  exactly, so say it plainly: "5 open cases, 2 overdue, plus 2 awaiting the
  worker's confirmation" — privacy answers (Q8, Q15) still hold, competitor
  answer (HAKOBUNE, Q16–17) still holds. The ESD/April-2027 "why now" (old Q4)
  still holds and pairs well with slide 2–3.
- Two new one-liners to have ready:
  - **"What if a worker loses the link?"** — "Demo is bookmark-only by design;
    the pilot adds SMS/LINE recovery."
  - **"How is ¥ at risk computed?"** — point at the KPI footnote: "10% on-time,
    30% overdue or serious, × ¥900k replacement cost. Those percentages are
    pilot assumptions."
  - **"Is it really six languages?"** — "The demo runs English and Vietnamese into Japanese;
    the other four are next on the roadmap."
- Fallback line if a screen is slow: **"while that loads, here's what Linh
  sees…"** — keep talking, never debug live (already the rule).