-- 05_seed.sql — sample data. Run AFTER the 3 auth users exist.
-- profiles is matched by email, so spelling must be exact.
-- The 9 rows are specified in specs/04-data-model.md §5. Do not add rows:
-- Guide A's launch gate counts exactly 9.

-- ---------- companies ----------

insert into companies (id, slug, name) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'aichi-parts', 'Aichi Parts Co., Ltd.'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'toyohashi-metal', 'Toyohashi Metal Works')
 on conflict (slug) do nothing;

-- ---------- profiles (matched to auth.users by email) ----------

insert into profiles (id, company_id, role, display_name)
select u.id,
       case
         when u.email = 'bocchi@tsunagu.demo' then 'aaaaaaaa-0000-4000-8000-000000000001'::uuid
         when u.email = 'miku@tsunagu.demo'   then 'bbbbbbbb-0000-4000-8000-000000000001'::uuid
         when u.email = 'teto@tsunagu.demo'   then null
       end,
       case
         when u.email = 'teto@tsunagu.demo' then 'coop'
         else 'employer'
       end,
       case u.email
         when 'bocchi@tsunagu.demo' then 'bocchi (Aichi Parts)'
         when 'miku@tsunagu.demo'   then 'miku (Toyohashi Metal)'
         when 'teto@tsunagu.demo'   then 'teto (Cooperative)'
       end
from auth.users u
where u.email in ('bocchi@tsunagu.demo', 'miku@tsunagu.demo', 'teto@tsunagu.demo')
 on conflict (id) do update
  set company_id = excluded.company_id,
      role = excluded.role,
      display_name = excluded.display_name;

-- ---------- workers (the picker roster) ----------

insert into workers (id, company_id, display_name, language) values
  ('a0000001-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Ting Vit',      'vi'),
  ('a0000002-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'Nguyen Van A',  'en'),
  ('a0000003-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000001', 'Tran Thi B',    'en'),
  ('a0000004-0000-4000-8000-000000000004', 'aaaaaaaa-0000-4000-8000-000000000001', 'Pham Van C',    'en'),
  ('a0000005-0000-4000-8000-000000000005', 'aaaaaaaa-0000-4000-8000-000000000001', 'Le Thi D',      'en'),
  ('a0000006-0000-4000-8000-000000000006', 'aaaaaaaa-0000-4000-8000-000000000001', 'Hoang Van E',   'en'),
  ('a0000007-0000-4000-8000-000000000007', 'aaaaaaaa-0000-4000-8000-000000000001', 'Vo Thi F',      'en'),
  ('b0000001-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001', 'Ram Bahadur',   'ne')
 on conflict (id) do nothing;

-- ---------- the 9 cases ----------
-- Timing (specs/04 §5):
--   fix_due_at  = created_at + 7 days   → rows #1 (9d) and #2 (8d) are overdue
--   reply_due_at = created_at + 48 h
-- At-risk = NOT IN ('closed','escalated'):
--   2 overdue × ¥270k + 5 on-time × ¥90k = ¥990,000
-- Closed row #8 yields avg_days_to_fix = 4.7.

insert into cases (id, company_id, worker_id, category, description_original,
                   original_lang, description_ja, status, owner,
                   reply_due_at, fix_due_at, serious,
                   created_at, updated_at, closed_at)
values
-- #1: overdue, open
('a0000001-aaaa-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001',
 'a0000001-0000-4000-8000-000000000001', 'dorm',
 'The dorm kitchen is too small. Ten people share one kitchen.',
 'en', '寮のキッチンが狭すぎます。10人で1つのキッチンを共有しています。',
 'open', 'Tanaka',
 now() - interval '7 days', now() - interval '2 days', false,
 now() - interval '9 days', now() - interval '9 days', null),

-- #2: overdue, replied
('a0000002-aaaa-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001',
 'a0000002-0000-4000-8000-000000000002', 'pay',
 'This month overtime pay is less than the contract says.',
 'en', '今月の残業代が契約より少ないです。',
 'replied', 'Suzuki',
 now() - interval '6 days', now() - interval '1 day', false,
 now() - interval '8 days', now() - interval '7 days', null),

-- #3: on-time, open
('a0000003-aaaa-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000001',
 'a0000003-0000-4000-8000-000000000003', 'shift',
 'The night shift schedule was changed without notice.',
 'en', '夜勤のシフトが事前連絡なく変更されました。',
 'open', 'Tanaka',
 now() + interval '3 days', now() + interval '5 days', false,
 now() - interval '2 days', now() - interval '2 days', null),

-- #4: on-time, replied
('a0000004-aaaa-4000-8000-000000000004', 'aaaaaaaa-0000-4000-8000-000000000001',
 'a0000004-0000-4000-8000-000000000004', 'coworker',
 'A coworker speaks rudely to foreign workers.',
 'en', '同僚が外国人労働者に失礼な話し方をします。',
 'replied', 'Suzuki',
 now() + interval '4 days', now() + interval '6 days', false,
 now() - interval '1 day', now() - interval '1 day', null),

-- #5: on-time, open, fresh
('a0000005-aaaa-4000-8000-000000000005', 'aaaaaaaa-0000-4000-8000-000000000001',
 'a0000005-0000-4000-8000-000000000005', 'instruction',
 'Safety instructions are only in Japanese.',
 'en', '安全指示が日本語のみです。',
 'open', 'Tanaka',
 now() + interval '45 hours', now() + interval '6 days 21 hours', false,
 now() - interval '3 hours', now() - interval '3 hours', null),

-- #6: THE demo case — fixed, awaiting worker confirmation. Public by design.
('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-0000-4000-8000-000000000001',
 'a0000001-0000-4000-8000-000000000001', 'dorm',
 'Vòi nước trong phòng tắm bị rò rỉ.',
 'vi', '浴室の蛇口から水漏れしています。',
 'fixed_pending_confirmation', 'Tanaka',
 now() + interval '4 days', now() + interval '4 days', false,
 now() - interval '3 days', now() - interval '2 hours', null),

-- #7: awaiting confirmation, on-time
('a0000007-aaaa-4000-8000-000000000007', 'aaaaaaaa-0000-4000-8000-000000000001',
 'a0000006-0000-4000-8000-000000000006', 'pay',
 'My payslip shows fewer hours than I worked.',
 'en', '給与明細の労働時間が実際より少なく記載されています。',
 'fixed_pending_confirmation', 'Suzuki',
 now() + interval '5 days', now() + interval '2 days', false,
 now() - interval '5 days', now() - interval '6 hours', null),

-- #8: the ONE closed row — avg_days_to_fix = 4.7 (created 9d ago, closed 4.3d ago)
('a0000008-aaaa-4000-8000-000000000008', 'aaaaaaaa-0000-4000-8000-000000000001',
 'a0000007-0000-4000-8000-000000000007', 'instruction',
 'There is no manual in our language for the new machine.',
 'en', '新しい機械のベトナム語マニュアルがありません。',
 'closed', 'Tanaka',
 now() - interval '7 days', now() - interval '2 days', false,
 now() - interval '9 days', now() - interval '4 days 7 hours',
 now() - interval '4 days 7 hours'),

-- #9: Toyohashi — escalated, water leak, Nepali. miku's ONLY visible case.
-- Aged 9 days: it aged past fix_due_at (7d) and run_escalation() moved it to
-- 'escalated'. Escalated is a routing flag independent of lateness, but this
-- row's timing must remain consistent with the deadline rule.
('b0000001-bbbb-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001',
 'b0000001-0000-4000-8000-000000000001', 'dorm',
 'बाथरुमको धारा चुहिन्छ।',
 'ne', '浴室の蛇口から水漏れしています。',
 'escalated', 'Yamada',
 now() - interval '7 days', now() - interval '2 days', false,
 now() - interval '9 days', now() - interval '1 hour', null)
 on conflict (id) do nothing;

-- One employer reply on the demo case so the worker page shows a thread.
insert into messages (id, case_id, author, body_original, body_translated, lang, created_at)
values
('c0000001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'worker',
 'Vòi nước trong phòng tắm bị rò rỉ.',
 '浴室の蛇口から水漏れしています。', 'vi', now() - interval '3 days'),
('c0000002-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'employer',
 '修理が完了しました。確認してください。',
 'Đã sửa xong. Bạn kiểm tra giúp nhé.', 'ja', now() - interval '2 hours')
 on conflict (id) do nothing;