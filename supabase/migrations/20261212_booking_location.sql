-- Booking pages: where the meeting happens. A video link, a phone call (the
-- visitor gives their number), in person (an address), or agreed later by email.
-- Each booking keeps its own copy, so changing the setting later doesn't change
-- what people were already told.

alter table public.booking_pages
  add column if not exists location_type text not null default 'none',
  add column if not exists location_value text not null default '';

alter table public.booking_pages drop constraint if exists booking_pages_location_check;
alter table public.booking_pages add constraint booking_pages_location_check
  check (location_type in ('none', 'video', 'phone', 'in_person') and char_length(location_value) <= 500);

alter table public.bookings
  add column if not exists location_type text not null default 'none',
  add column if not exists location_value text not null default '',
  add column if not exists guest_phone text not null default '';

alter table public.bookings drop constraint if exists bookings_location_check;
alter table public.bookings add constraint bookings_location_check
  check (location_type in ('none', 'video', 'phone', 'in_person')
    and char_length(location_value) <= 500 and char_length(guest_phone) <= 32);
