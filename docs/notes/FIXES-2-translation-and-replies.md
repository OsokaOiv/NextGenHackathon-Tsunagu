# Fix 2 — translation + worker replies (13 Dec, 16:30)

## What was wrong
1. Translation: the `translate` edge function needed a Google key or a
   `MYMEMORY_EMAIL` secret, and threw an error without them.
   Now the app calls the free MyMemory API directly from the browser. No key,
   no Supabase function, no secrets. If MyMemory fails, it tries the edge
   function, and if that also fails the original text is shown.
2. Worker replies didn't show on the employer side:
   - The employer's case thread loaded only once, when the case was opened. It now
     refreshes every 5 seconds.
   - A comment sent with "Yes, fixed" was dropped. The case closed first, and a closed
     case rejects messages. The comment is now saved first.
   - Workers could only write after "mark fixed". They can now send a message
     on any case that isn't closed (new "Send message" box).

## Steps (10 minutes)
1. Supabase → SQL Editor → paste all of `sql/12_worker_comments.sql` → Run.
   Expect "add_worker_message installed".
2. GitHub → replace these files (Add file → Upload files, same folders):
   - src/lib/translate.ts
   - src/pages/CasePage.tsx
   - src/pages/Dashboard.tsx
   - src/lib/strings.ts
   - sql/12_worker_comments.sql, sql/02_worker_functions.sql, sql/00_clean_slate.sql
3. Vercel redeploys on its own (about 1 minute). Hard-refresh the site.
4. Test: worker page → write a message → Send. The employer dashboard → open that
   case → the message appears within 5 s with the Japanese translation.

Note: 6 old unit tests in tests/lib/translate.test.ts still expect the
edge-function-only behaviour. They don't affect the Vercel build.
