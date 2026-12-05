-- Business cards: one card per person, readable by anyone who has its link.
--
-- The profile editor saves the card with an upsert on user_id, so user_id must
-- be unique. The public page /card/<user id> is opened by people who are not
-- signed in (whoever scans the QR code), so anyone may read a card; only its
-- owner may create, change or remove it. A person who removes their card stops
-- sharing it: the link then shows "card not found".

-- Keep one row per person before adding the unique constraint
delete from public.business_cards a
  using public.business_cards b
  where a.user_id = b.user_id
    and a.ctid < b.ctid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.business_cards'::regclass
      and contype in ('u', 'p')
      and pg_get_constraintdef(oid) = 'UNIQUE (user_id)'
  ) then
    alter table public.business_cards
      add constraint business_cards_user_id_key unique (user_id);
  end if;
end $$;

alter table public.business_cards enable row level security;

drop policy if exists "Business cards are public" on public.business_cards;
create policy "Business cards are public"
  on public.business_cards for select
  to anon, authenticated
  using (true);

drop policy if exists "Owners create their card" on public.business_cards;
create policy "Owners create their card"
  on public.business_cards for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Owners update their card" on public.business_cards;
create policy "Owners update their card"
  on public.business_cards for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Owners remove their card" on public.business_cards;
create policy "Owners remove their card"
  on public.business_cards for delete
  to authenticated
  using (auth.uid() = user_id);

grant select on public.business_cards to anon;
grant select, insert, update, delete on public.business_cards to authenticated;
