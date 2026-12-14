-- Staff sign-in, roles and the change log (phase 2, step 1).
--
-- Staff sign in with Google through Supabase Auth. Only email addresses on
-- the staff list may sign in: the "before user created" hook refuses
-- everyone else before an account exists, and every policy below checks the
-- list again, so removing someone takes effect at once.
--
-- Roles: "super_admin" manages staff and reads the change log; "staff" does
-- the daily work. Staff are never deleted, only made inactive, so the change
-- log always says who did what.

create type public.staff_role as enum ('super_admin', 'staff');

create table public.staff (
  id uuid primary key default gen_random_uuid(),
  email text not null unique
    check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  name text not null check (char_length(name) between 2 and 100),
  role public.staff_role not null default 'staff',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- The signed-in person's role, or null if they are not active staff.
-- Security definer so policies can consult the list without recursion.
create function public.current_staff_role()
returns public.staff_role
language sql
stable
security definer
set search_path = ''
as $$
  select s.role
  from public.staff s
  where s.active
    and s.email = lower(coalesce(auth.jwt() ->> 'email', ''))
$$;

create function public.is_staff()
returns boolean
language sql
stable
set search_path = ''
as $$ select public.current_staff_role() is not null $$;

create function public.is_super_admin()
returns boolean
language sql
stable
set search_path = ''
as $$ select public.current_staff_role() = 'super_admin' $$;

revoke execute on function public.current_staff_role() from public, anon;
revoke execute on function public.is_staff() from public, anon;
revoke execute on function public.is_super_admin() from public, anon;
grant execute on function public.current_staff_role() to authenticated;
grant execute on function public.is_staff() to authenticated;
grant execute on function public.is_super_admin() to authenticated;

-- There must always be at least one active super admin, so nobody can lock
-- the NGO out of its own staff list.
create function public.keep_one_super_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.staff where active and role = 'super_admin'
  ) then
    raise exception 'At least one active super admin is required'
      using errcode = 'P0001', hint = 'last_super_admin';
  end if;
  return null;
end;
$$;

create constraint trigger staff_keep_one_super_admin
  after update or delete on public.staff
  deferrable initially deferred
  for each row execute function public.keep_one_super_admin();

alter table public.staff enable row level security;

create policy "Staff can see the staff list"
  on public.staff for select to authenticated
  using ((select public.is_staff()));

create policy "Super admins can add staff"
  on public.staff for insert to authenticated
  with check ((select public.is_super_admin()));

create policy "Super admins can change staff"
  on public.staff for update to authenticated
  using ((select public.is_super_admin()))
  with check ((select public.is_super_admin()));

revoke all on public.staff from anon, authenticated;
grant select, insert, update (name, role, active) on public.staff to authenticated;

-- The change log: who changed what, and when. Rows are written only by the
-- trigger below; nobody can edit or delete them.
create table public.change_log (
  id bigint generated always as identity primary key,
  changed_at timestamptz not null default now(),
  changed_by text not null,
  action text not null check (action in ('added', 'changed', 'removed')),
  table_name text not null,
  record_id text not null,
  -- For "changed": {"column": {"from": ..., "to": ...}}. Columns named in
  -- the trigger's arguments hold personal data, so only their names are
  -- kept: {"column": {"hidden": true}}.
  details jsonb not null default '{}'
);

create index change_log_changed_at_idx on public.change_log (changed_at desc);

alter table public.change_log enable row level security;

create policy "Super admins can read the change log"
  on public.change_log for select to authenticated
  using ((select public.is_super_admin()));

revoke all on public.change_log from anon, authenticated;
grant select on public.change_log to authenticated;

-- Attach to any table whose changes must be logged. Arguments: column names
-- whose values are personal data and must not be copied into the log.
create function public.log_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  hidden text[] := coalesce(tg_argv, '{}');
  old_row jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
  new_row jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;
  details jsonb := '{}'::jsonb;
  col text;
begin
  if tg_op = 'UPDATE' then
    for col in select jsonb_object_keys(new_row) loop
      if old_row -> col is distinct from new_row -> col then
        details := details || jsonb_build_object(
          col,
          case when col = any (hidden)
            then jsonb_build_object('hidden', true)
            else jsonb_build_object('from', old_row -> col, 'to', new_row -> col)
          end
        );
      end if;
    end loop;
    if details = '{}'::jsonb then
      return new;
    end if;
  elsif tg_op = 'INSERT' then
    select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into details
    from jsonb_each(new_row)
    where not (key = any (hidden)) and key not in ('id', 'created_at');
  end if;

  insert into public.change_log (changed_by, action, table_name, record_id, details)
  values (
    coalesce(nullif(auth.jwt() ->> 'email', ''), 'system'),
    case tg_op when 'INSERT' then 'added' when 'UPDATE' then 'changed' else 'removed' end,
    tg_table_name,
    coalesce(new_row ->> 'id', old_row ->> 'id'),
    details
  );
  return coalesce(new, old);
end;
$$;

revoke execute on function public.log_change() from public, anon, authenticated;

create trigger staff_log_change
  after insert or update or delete on public.staff
  for each row execute function public.log_change();

-- Supabase Auth calls this before creating any account. Only active staff
-- may have one. Switched on in the project's Auth hook settings.
create function public.hook_before_user_created(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.staff s
    where s.active
      and s.email = lower(coalesce(event -> 'user' ->> 'email', ''))
  ) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object(
    'error', jsonb_build_object(
      'http_code', 403,
      'message', 'This account is not on the Snehabandh staff list.'
    )
  );
end;
$$;

revoke execute on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
