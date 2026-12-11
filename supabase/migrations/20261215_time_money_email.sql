-- The Sunday "time and money" email: where last week's time and money went, with
-- straight talk on what to fix. On for everyone; switched off in Profile →
-- Notifications like the weekly summary.

alter table public.notification_preferences
  add column if not exists time_money_email boolean not null default true;
