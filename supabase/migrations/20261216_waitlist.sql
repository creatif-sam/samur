-- The app waitlist: people who leave their name and email on /waitlist so we can
-- tell them the day the Android and iPhone apps launch. Emails are stored
-- lowercase by the API, so a plain unique constraint stops anyone being on the
-- list twice.
-- Only the server (service role) reads or writes it: RLS on, no policies.

create table if not exists public.waitlist (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  email text not null unique check (char_length(email) between 3 and 254),
  language text not null default 'en' check (language in ('en', 'fr')),
  created_at timestamptz not null default now()
);

alter table public.waitlist enable row level security;
