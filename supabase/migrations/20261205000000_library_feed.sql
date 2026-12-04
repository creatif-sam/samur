-- Library Feed: the books you and your partner read together, and the notes you take.
--
-- 1. A book marked "shared" can be seen (not changed) by your partner, with its reading
--    sessions and their notes, so the Feed shows both of you on the shelf.
-- 2. Likes on those notes; the most liked one of the week is the Highlight of the week.
--
-- Run this once in the Supabase SQL editor. Safe to run more than once.

drop policy if exists "Partners see shared readings" on readings;
create policy "Partners see shared readings"
  on readings for select to authenticated
  using (visibility = 'shared' and user_id = (select partner_id from profiles where id = auth.uid()));

drop policy if exists "Partners see notes of shared readings" on reading_logs;
create policy "Partners see notes of shared readings"
  on reading_logs for select to authenticated
  using (exists (
    select 1 from readings r
    where r.id = reading_logs.reading_id
      and r.visibility = 'shared'
      and r.user_id = (select partner_id from profiles where id = auth.uid())
  ));

-- One row per person per note they like (log_id: the reading session's id)
create table if not exists book_note_likes (
  log_id text not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (log_id, user_id)
);
create index if not exists book_note_likes_log_idx on book_note_likes (log_id);

alter table book_note_likes enable row level security;

drop policy if exists "See your likes and your partner's" on book_note_likes;
create policy "See your likes and your partner's"
  on book_note_likes for select to authenticated
  using (user_id = auth.uid() or user_id = (select partner_id from profiles where id = auth.uid()));

drop policy if exists "Add your own likes" on book_note_likes;
create policy "Add your own likes"
  on book_note_likes for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Remove your own likes" on book_note_likes;
create policy "Remove your own likes"
  on book_note_likes for delete to authenticated
  using (user_id = auth.uid());
