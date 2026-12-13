# 09 — Final Independent Review

> Third and final review. Read 01–06, specifications.md, then 07 and 08.
> Two prior rounds of fixes have been folded in. This review asks one question:
> **can a competent builder reconstruct the product from these specs alone?**

---

## 1. Rubric — what "good enough to build from" means

Distilled from ISO/IEC/IEEE 29148 and the classic IEEE 830 eight characteristics,
trimmed for a hackathon rebuild (not a procurement contract).

| # | Criterion | What it means here |
|---|-----------|--------------------|
| 1 | **Completeness** | Every behavior the demo exercises is described somewhere; no load-bearing feature is entirely absent. |
| 2 | **Internal consistency** | The spec files agree with each other and with specifications.md on numbers, states, and procedures. |
| 3 | **Unambiguity** | A builder reading a requirement knows what to build; two builders would build the same thing. |
| 4 | **Verifiability** | Each requirement has an observable pass/fail — a test, a count, a visible state. |
| 5 | **Feasibility** | What is specified can actually be built in the time and with the stack available. |
| 6 | **Correctness** | What is specified is technically right — SQL predicates, RLS policies, and math match intent. |
| 7 | **Prioritised / cuttable** | The spec says what to cut first when time runs short, so a partial build still demos. |
| 8 | **Proportionality** | Detail is commensurate with context. A hackathon spec that tries to answer every edge case becomes unmaintainable and delays building. "Good enough to build from" ≠ "exhaustive." |
| 9 | **Traceability** | A builder can follow a requirement to its source (acceptance test, guide, or SQL) and back. |

*Sources consulted:* GeeksforGeeks "Software Requirement Specification (SRS)" (the 8 characteristics: correct, unambiguous, complete, consistent, ranked, verifiable, modifiable, traceable); Perforce "What Are Software Requirements Specifications" (necessary/appropriate/unambiguous for individual requirements; complete/consistent/feasible/comprehensible for the set); Joel on Software "Painless Functional Specifications" pts. 1 & 4 (spec threshold: >1 week or >1 programmer; spec exists to settle decisions before code locks them in; revising text is cheaper than revising code); Agile Manifesto ("working software over comprehensive documentation" — documentation has value, but working software is ranked higher). Wikipedia/Requs pages on SRS and ISO 29148 returned 404 during this review; the synthesis above draws on standards knowledge cross-checked against the sources that did load.

---

## 2. Scorecard

| # | Criterion | Verdict | One-liner |
|---|-----------|---------|-----------|
| 1 | Completeness | **pass** | Core loop, 6 pages, translation contract, 9-row seed, RLS, escalation, reset, and pitch choreography are all specified. No missing load-bearing feature. |
| 2 | Internal consistency | **partial** | One stale cross-reference survives (see Holes §3, item 1). Otherwise ¥990k math, overdue, escalation, and reset are consistent across 02/03/04/06/specifications.md. |
| 3 | Unambiguity | **pass** | State machine, policy prose, and seed table leave little room for divergent builds. Remaining blur is explicitly flagged ("trade-off to know"). |
| 4 | Verifiability | **pass** | 8-point acceptance test, exact row counts (9 cases / 3 profiles), exact KPI expectations (5/2/¥990k/4.7), and a negative RLS test give every claim a check. |
| 5 | Feasibility | **pass** | 3–4 h build estimate, scope-cut order, polling-primary fallback, and pg_cron→dashboard-load fallback reflect real free-tier limits. |
| 6 | Correctness | **partial** | RLS `WITH CHECK`, at-risk and overdue predicates, and escalation idempotence are written out correctly. One definition miscounts closed rows (item 1). |
| 7 | Prioritised / cuttable | **pass** | Ordered cut list (pair not language → static QR → polling-only → "—" for avg) and a hard checkpoint exist in 06 Phase 1. |
| 8 | Proportionality | **pass** | Detail is high but stays on the demo path. Out-of-scope features are explicitly parked on slide 9; security beyond input-cap + key rotation is labelled roadmap. |
| 9 | Traceability | **pass** | Every KPI, policy, and seed row traces to a section; SQL file order and handoff table make the build order auditable. |

---

## 3. Remaining holes

### BLOCKER — fix before build (1 item)

**B1 — Stale closed-row count in 04 §4 contradicts the seed table.**

- **Where:** `04-data-model.md` §4, line `avg_days_to_fix` definition says *"seed's 3 closed rows must average exactly 4.7"* — but the canonical 9-row table in §5 has **one** closed row (#8, age 9 d, closed_at 4.3 d ago, took 4.7 d). Specifications.md, 02 §3, 06 Phase 4, and the acceptance checklist all assume one closed row.
- **Risk:** A builder who trusts the prose over the table will add two phantom closed rows to hit "3", breaking the 9-row launch gate in `06` Phase 2 (`cases = 9 rows`) and silently changing the denominator and ¥ math.
- **Fix (one line):** In `04` §4 change *"seed's 3 closed rows must average exactly 4.7"* → *"seed's 1 closed row (#8) yields 4.7 days; do not add more closed rows."*
- **Also verify** that `06` §Phase 4's "no case may be closed between final reset and pitch" guard is honoured — it is already correctly written in both Phase 4 and Phase 6; no new text needed.

### ACCEPTABLE — resolve during build (not blockers)

**A1 — Escalated→replied edge is intentionally open; spell it in one line if you touch RLS.**
`04` §2 state diagram allows employer reply/mark-fixed from `escalated`; §3 `WITH CHECK (status IN ('replied','fixed_pending_confirmation'))` correctly permits it. This is a design choice, not a bug. If a builder touches that policy, they should add a comment: `escalated → replied is allowed — coop is safety net, not a terminal state.` No spec change required before building.

**A2 — "One language" wording in 02 §2.2 vs "one pair vi↔ja" in 06 cut order.**
`06` Phase 1 already carries the precise cut language ("one language *pair* (vi↔ja), not 'one language'"). `02` §2.2's "one real language: Vietnamese" is shorthand for the picker, not the translation pair. A builder who reads both files will not mis-cut. Polishing `02` to say "one demo pair" would help but is not load-bearing — defer if short on time.

**A3 — Six-language claim on slide 6.**
`02` §3 and `05` slide 6 already say "v1 stores one translation per message for the demo pair; roadmap: 6" and "How it works — roadmap: 6 languages; today: Vietnamese↔Japanese." The remaining nit is whether the slide-number "6" should carry "(roadmap)" in the deck title itself. Slide copy can fix this during Phase 5.

**A4 — Offline/empty/loading micro-states.**
`02` §2.2 (offline submit disabled), §2.3 (spinner / "waiting" / "not found" identical 404 / "translation pending" / offline banner), §2.5 (empty "no open cases"), and §2.6 ("no escalations") now cover every state. Further polish (skeletons, toasts) is implementation taste.

---

## 4. Cross-file consistency — spot-checked

| Invariant | Files | Result |
|-----------|-------|--------|
| ¥990,000 = 2×270k + 5×90k (5 open incl. 2 overdue + 2 awaiting) | specifications.md non-negotiables ↔ 02 §3 ↔ 04 §4–5 ↔ 06 done-when | **consistent** |
| Overdue = `now() > fix_due_at AND status NOT IN ('closed','escalated')` | 02 §3 ↔ 04 §4 ↔ escalation predicate | **consistent** |
| Escalation is non-terminal; coop is safety net | 04 §2 diagram ↔ §3 USING/WITH CHECK ↔ 06 demo deltas | **consistent** (item A1) |
| `run_escalation()` idempotent WHERE clause written out | 04 §3 ↔ 03 §4 fallback | **consistent** |
| KPI math in SQL only; no `src/lib/risk.ts` | 04 §4 ↔ 03 §1 | **consistent** (02's footnote references SQL correctly) |
| Reset: truncate cases+messages CASCADE, keep companies/workers/profiles/auth; re-seed immediately | 04 §1+§5 ↔ 06 Phases 4 & 6 | **consistent** |
| Demo deltas +¥90k (new case → ¥1,080k), −¥90k ("Yes" or "No" on awaiting row) | 02 §4 test ↔ 04 §4 ↔ 05 demo table with narration line | **consistent** |
| miku = exactly 1 case (Toyohashi), teto = exactly 1 escalated | specifications.md ↔ 04 §5 row #9 ↔ 06 security gate | **consistent** |
| Seed row count: 9 rows (files say `#9`, reviews' cached `#11` is a pre-fix artefact) | 04 §5 ↔ 06 Phase 2 gate | **consistent** |

The only inconsistency not yet patched is **B1** above.

---

## 5. Verdict

**GO — with one one-line fix (B1).**

After two prior reviews and their folds, the spec set is **buildable as-is** except for the stale "3 closed rows" phrase in `04` §4, which should be corrected before anyone generates SQL — it is a five-second edit, not a third review round.

No further review cycle is warranted. The remaining items (A1–A4) are things a competent builder will resolve correctly during implementation, and the spec already points them in the right direction. The highest-value next step is not more spec polish but **a timed build to the 8-point acceptance test** — that is the only way to surface the class of problem specs cannot catch (typos in policy names, env-var wiring, Realtime lag on free tier).

*Single most important reason:* the specs now carry an auditable seed table, an explicit policy contract, and an 8-point phone test that together make the rebuild deterministic — the only remaining spec-vs-spec contradiction is a stale count phrase whose table, not its prose, is authoritative.
