-- Remove the old Quiz feature's data. The Feed replaced the Quiz tab, and
-- neither the web app nor the mobile app reads or writes these tables any more.
--
-- Dropping a table deletes all of its rows, together with its policies,
-- indexes and triggers. Children are dropped first. There is no CASCADE: if
-- anything outside these four tables still depends on them (a view, a function
-- or a foreign key), the whole migration stops and nothing is removed.
--
-- To see what will be deleted, run this first:
--   select 'quizzes' as t, count(*) from public.quizzes
--   union all select 'quiz_questions', count(*) from public.quiz_questions
--   union all select 'quiz_attempts', count(*) from public.quiz_attempts
--   union all select 'quiz_answers', count(*) from public.quiz_answers;

begin;

drop table if exists public.quiz_answers;
drop table if exists public.quiz_attempts;
drop table if exists public.quiz_questions;
drop table if exists public.quizzes;

commit;
