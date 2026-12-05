-- Business cards: a website, shown on the card and saved in the contact file.
alter table public.business_cards
  add column if not exists website text;
