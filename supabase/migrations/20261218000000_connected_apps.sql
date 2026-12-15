-- Connected apps (Claude, ChatGPT) may only use the planner.
--
-- When you connect an app, Supabase gives it a sign-in with the same reach as your own. The only
-- difference is the app's id inside it ("client_id"). These rules look for that id:
--   * planner days: the app reads and changes your own, never your partner's, and deletes none
--   * roles and weekly rocks: the app reads your own, and changes none
--   * everything else (journal, prayers, money, notes, files ...): closed to the app
-- Nothing changes for people using Mastery itself: their sign-in has no client_id.
--
-- Run this once in the Supabase SQL editor, BEFORE turning on the OAuth Server. Safe to run more
-- than once; run it again after adding a table. It changes no data. If anything fails, nothing is
-- applied.
--
-- To switch off part 3 in a hurry:
--   alter role authenticator reset pgrst.db_pre_request;
--   notify pgrst, 'reload config';

begin;

set local lock_timeout = '5s';

-- 1. Every table

do $$
declare
  person constant text := $q$coalesce((select auth.jwt()) ->> 'client_id', '') = ''$q$;
  t record;
  owner_column text;
begin
  for t in
    select c.relname as name
    from pg_class c
    where c.relnamespace = 'public'::regnamespace
      and c.relkind in ('r', 'p')
      and pg_has_role(current_user, c.relowner, 'usage')
    order by 1
  loop
    execute format('drop policy if exists "Connected apps: no access" on public.%I', t.name);
    execute format('drop policy if exists "Connected apps: read own" on public.%I', t.name);
    execute format('drop policy if exists "Connected apps: add own" on public.%I', t.name);
    execute format('drop policy if exists "Connected apps: change own" on public.%I', t.name);
    execute format('drop policy if exists "Connected apps: no delete" on public.%I', t.name);

    owner_column := case t.name
      when 'planner_days' then 'user_id'
      when 'roles' then 'owner_id'
      when 'weekly_rocks' then 'owner_id'
    end;

    -- "Restrictive" rules only ever take access away; the existing rules still decide the rest
    if owner_column is null then
      execute format(
        'create policy "Connected apps: no access" on public.%I as restrictive for all to authenticated using (%s) with check (%s)',
        t.name, person, person);
      continue;
    end if;

    execute format(
      'create policy "Connected apps: read own" on public.%I as restrictive for select to authenticated using (%s or %I = (select auth.uid()))',
      t.name, person, owner_column);
    execute format(
      'create policy "Connected apps: no delete" on public.%I as restrictive for delete to authenticated using (%s)',
      t.name, person);

    if t.name = 'planner_days' then
      execute format(
        'create policy "Connected apps: add own" on public.%I as restrictive for insert to authenticated with check (%s or %I = (select auth.uid()))',
        t.name, person, owner_column);
      execute format(
        'create policy "Connected apps: change own" on public.%I as restrictive for update to authenticated using (%s or %I = (select auth.uid())) with check (%s or %I = (select auth.uid()))',
        t.name, person, owner_column, person, owner_column);
    else
      execute format(
        'create policy "Connected apps: add own" on public.%I as restrictive for insert to authenticated with check (%s)',
        t.name, person);
      execute format(
        'create policy "Connected apps: change own" on public.%I as restrictive for update to authenticated using (%s) with check (%s)',
        t.name, person, person);
    end if;
  end loop;
end $$;

-- 2. Uploaded files

drop policy if exists "Connected apps: no files" on storage.objects;
create policy "Connected apps: no files"
  on storage.objects as restrictive for all to authenticated
  using (coalesce((select auth.jwt()) ->> 'client_id', '') = '')
  with check (coalesce((select auth.jwt()) ->> 'client_id', '') = '');

-- 3. Database functions, views and tables added later, which part 1 can't reach: the API checks
--    each request first, and turns connected apps away from all but the three tables above

create or replace function public.check_connected_app()
returns void
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if coalesce(auth.jwt() ->> 'client_id', '') = '' then
    return;
  end if;
  if regexp_replace(coalesce(current_setting('request.path', true), ''), '^/?(rest/v1/)?', '')
     in ('planner_days', 'roles', 'weekly_rocks') then
    return;
  end if;
  raise sqlstate 'PT403' using message = 'Connected apps can only use the planner.';
end $$;

grant execute on function public.check_connected_app() to anon, authenticated, service_role;

do $$
declare
  current_check text;
begin
  select split_part(setting, '=', 2) into current_check
  from pg_db_role_setting s
  join pg_roles r on r.oid = s.setrole
  cross join unnest(s.setconfig) as setting
  where r.rolname = 'authenticator' and setting like 'pgrst.db_pre_request=%';

  if coalesce(current_check, '') not in ('', 'public.check_connected_app') then
    raise exception 'The API already runs a check called %. Stopped so it is not replaced.', current_check;
  end if;
end $$;

alter role authenticator set pgrst.db_pre_request = 'public.check_connected_app';
notify pgrst, 'reload config';

commit;

-- What you should see: "limited" counts every table, and "without_row_security" is empty.
-- A table listed there ignores part 1, so tell Claude its name.
select
  count(*) filter (where exists (
    select 1 from pg_policy p where p.polrelid = c.oid and p.polname like 'Connected apps:%'
  )) || ' of ' || count(*) as limited,
  coalesce(string_agg(c.relname, ', ' order by c.relname) filter (where not c.relrowsecurity), '') as without_row_security
from pg_class c
where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p');
