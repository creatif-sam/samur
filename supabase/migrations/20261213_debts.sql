-- Debts: what you owe (a loan, a card, money borrowed) and what others owe you.
-- Repayments are ordinary money entries with debt_id set, so the Log, Charts and
-- Budget see them, and editing or deleting one fixes the balance by itself. They
-- don't count as spending (or as income when money comes back), like savings.

create table if not exists public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  direction text not null check (direction in ('owe', 'owed')), -- owe: you owe it; owed: owed to you
  name text not null check (char_length(name) between 1 and 120),
  person text not null default '' check (char_length(person) <= 120),
  total numeric(14, 2) not null check (total > 0),
  due_date date,               -- when it (or the next payment) is due
  monthly_payment numeric(14, 2) check (monthly_payment is null or monthly_payment >= 0),
  note text not null default '' check (char_length(note) <= 1000),
  closed_at timestamptz,       -- paid off, or set aside
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists debts_user on public.debts (user_id);

alter table public.debts enable row level security;

drop policy if exists "Owners manage their debts" on public.debts;
create policy "Owners manage their debts"
  on public.debts for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Deleting a debt deletes its entries too (the app asks first), so old months
-- never quietly turn repayments back into spending
alter table public.money_entries
  add column if not exists debt_id uuid references public.debts (id) on delete cascade;

create index if not exists money_entries_debt on public.money_entries (debt_id) where debt_id is not null;
