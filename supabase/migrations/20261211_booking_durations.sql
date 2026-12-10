-- Booking pages: the visitor picks how long they need, from the lengths the host
-- offers (for example 30 minutes or 1 hour). duration_minutes stays as the length
-- shown first.

alter table public.booking_pages
  add column if not exists durations int[] not null default '{30,60}';

-- Every page offers at least the length it had before
update public.booking_pages
  set durations = (select array_agg(distinct d order by d) from unnest(durations || duration_minutes) as d)
  where not (duration_minutes = any (durations));

alter table public.booking_pages drop constraint if exists booking_pages_durations_check;
alter table public.booking_pages add constraint booking_pages_durations_check
  check (cardinality(durations) between 1 and 6 and 10 <= all (durations) and 240 >= all (durations));
