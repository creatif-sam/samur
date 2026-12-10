-- Booking pages: a public page where anyone can book a free time in your planner,
-- like Calendly. Free times come from your planner, inside the hours you choose.
--
-- Visitors never read these tables: the public page and the booking route run on
-- the server, which only ever returns free times, never your events. So the rules
-- below are for the owner only.

create table if not exists public.booking_pages (
  user_id uuid primary key references auth.users (id) on delete cascade,
  enabled boolean not null default false,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  title text not null default '',
  intro text not null default '',
  duration_minutes int not null default 30 check (duration_minutes between 10 and 240),
  from_minutes int not null default 540 check (from_minutes between 0 and 1439),
  to_minutes int not null default 1020 check (to_minutes between 1 and 1440),
  weekdays int[] not null default '{1,2,3,4,5}',
  buffer_minutes int not null default 0 check (buffer_minutes between 0 and 120),
  min_notice_hours int not null default 12 check (min_notice_hours between 0 and 336),
  days_ahead int not null default 30 check (days_ahead between 1 and 90),
  timezone text not null default 'UTC',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (to_minutes > from_minutes)
);

alter table public.booking_pages enable row level security;

drop policy if exists "Owners manage their booking page" on public.booking_pages;
create policy "Owners manage their booking page"
  on public.booking_pages for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users (id) on delete cascade,
  start_at timestamptz not null,
  end_at timestamptz not null,
  day text not null,          -- the host's own date, YYYY-MM-DD
  start_minutes int not null, -- in the host's time zone
  end_minutes int not null,
  guest_name text not null check (char_length(guest_name) between 1 and 120),
  guest_email text not null check (char_length(guest_email) between 3 and 254),
  note text not null default '' check (char_length(note) <= 1000),
  guest_timezone text not null default 'UTC', -- their emails show their own time
  guest_language text not null default 'en' check (guest_language in ('en', 'fr')),
  status text not null default 'confirmed' check (status in ('confirmed', 'cancelled')),
  cancelled_by text check (cancelled_by in ('host', 'guest')),
  task_id text,               -- the event added to the host's planner
  manage_token uuid not null default gen_random_uuid(), -- lets the guest cancel from their email
  created_at timestamptz not null default now(),
  check (end_at > start_at)
);

-- Two people can't book the same start time
create unique index if not exists bookings_host_start_confirmed
  on public.bookings (host_id, start_at) where status = 'confirmed';
create index if not exists bookings_host_day on public.bookings (host_id, day);

alter table public.bookings enable row level security;

drop policy if exists "Hosts see their bookings" on public.bookings;
create policy "Hosts see their bookings"
  on public.bookings for select
  to authenticated
  using (auth.uid() = host_id);

-- ── Notifications ──

-- "New bookings" gets its own switch in notification settings (on by default)
alter table public.notification_preferences
  add column if not exists bookings boolean not null default true;

-- The first notifications table limited `type` to a fixed list. Newer types such as
-- 'booking' are not on it, so drop that old check if it is still there.
alter table public.notifications drop constraint if exists notifications_type_check;
