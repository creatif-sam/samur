-- Library Feed: videos for the week.
--
-- 1. planned_videos: a YouTube video you plan for a day. Shared ones (the default) show in
--    your partner's Feed too; only the person who planned it can change or remove it.
-- 2. video_watches: one row per person per video they marked watched, so the Feed shows
--    whether each of you has watched it.
--
-- Run this once in the Supabase SQL editor. Safe to run more than once.

create table if not exists planned_videos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null,
  youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  title text not null default '' check (char_length(title) <= 300),
  channel text check (char_length(channel) <= 200),
  note text check (char_length(note) <= 500),
  shared boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists planned_videos_owner_day_idx on planned_videos (owner_id, day);

alter table planned_videos enable row level security;

drop policy if exists "See your videos and your partner's shared ones" on planned_videos;
create policy "See your videos and your partner's shared ones"
  on planned_videos for select to authenticated
  using (
    owner_id = auth.uid()
    or (shared and owner_id = (select partner_id from profiles where id = auth.uid()))
  );

drop policy if exists "Plan your own videos" on planned_videos;
create policy "Plan your own videos"
  on planned_videos for insert to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "Change your own videos" on planned_videos;
create policy "Change your own videos"
  on planned_videos for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "Remove your own videos" on planned_videos;
create policy "Remove your own videos"
  on planned_videos for delete to authenticated
  using (owner_id = auth.uid());

create table if not exists video_watches (
  video_id uuid not null references planned_videos(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  watched_at timestamptz not null default now(),
  primary key (video_id, user_id)
);

alter table video_watches enable row level security;

drop policy if exists "See your watches and your partner's" on video_watches;
create policy "See your watches and your partner's"
  on video_watches for select to authenticated
  using (user_id = auth.uid() or user_id = (select partner_id from profiles where id = auth.uid()));

-- Only for a video you can see (the subquery runs under planned_videos' own rules)
drop policy if exists "Mark videos you can see as watched" on video_watches;
create policy "Mark videos you can see as watched"
  on video_watches for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from planned_videos v where v.id = video_id));

drop policy if exists "Unmark your own watches" on video_watches;
create policy "Unmark your own watches"
  on video_watches for delete to authenticated
  using (user_id = auth.uid());
