# Tests

## Commands

```bash
npm test              # run all tests once (vitest run)
npm run test:coverage # run with v8 coverage report
# or
npx vitest run
npx vitest run --coverage
```

## Structure

```
tests/
  setup.ts                     # jest-dom matchers
  helpers/mockSupabase.ts      # shared Supabase mock factory
  lib/
    translate.test.ts          # src/lib/translate.ts unit tests
    kpi.test.ts                # KPI/seed math (sql/04 + sql/05)
  components/
    CaseRow.test.tsx           # isOverdue + translation-pending badge
  pages/
    Report.test.tsx            # src/pages/Report.tsx component tests
    CasePage.test.tsx          # src/pages/CasePage.tsx component tests
  supabase/
    translate.test.ts          # Edge Function handler validation
```

## Notes

- All tests run with `jsdom` and no live Supabase — `fetch` and the Supabase client are mocked.
- Time-sensitive tests use `vi.useFakeTimers()` with a fixed system time.
- The Edge Function test (`tests/supabase/translate.test.ts`) replicates the handler from `supabase/functions/translate/index.ts` with a minimal `Deno` stub, since the original file cannot be imported in Node. The replicated logic is kept faithful; any intentional divergence is noted in the file header.
