-- Accounts, step 5: salaries (docs/ACCOUNTS-PRD.md, section 8).
--
-- - Employees: name, job, joining day, monthly salary and which deductions
--   apply. Only a super admin adds an employee or changes their pay; accounts
--   staff read the list. No bank details are kept.
-- - Salaries: one per employee per month, from their set monthly salary,
--   plus overtime, less leave without pay and the deductions the accountant
--   gives (PF, ESI, professional tax, TDS, advance recovered, other). A salary
--   above the set monthly salary (because of overtime) waits for a super
--   admin who did not record it.
-- - Advances: money given to an employee ahead of salary, recovered from
--   later salaries. Above the approval limit, an advance waits like a bill
--   payment.
-- - Paid salaries and advances appear in the cash book as money out.
--
-- Salary details are personal data: only accounts staff and super admins see
-- them, and the change log hides names, jobs and amounts. Nothing is deleted:
-- a wrong salary or advance is cancelled with a reason.

-- Employees -------------------------------------------------------------------

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  name text not null check (char_length(btrim(name)) between 2 and 100),
  job_title text not null check (char_length(btrim(job_title)) between 2 and 60),
  joined_on date not null,
  monthly_salary integer not null check (monthly_salary between 1 and 10000000),
  pf boolean not null default false,
  esi boolean not null default false,
  professional_tax boolean not null default false,
  active boolean not null default true,
  created_by text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  created_at timestamptz not null default now()
);

alter table public.employees enable row level security;
create policy "Accounts staff can read employees" on public.employees
  for select to authenticated using ((select public.is_accounts_staff()));
create policy "Super admins can add employees" on public.employees
  for insert to authenticated
  with check ((select public.is_super_admin()) and created_by = lower(coalesce(auth.jwt() ->> 'email', '')));
create policy "Super admins can change employees" on public.employees
  for update to authenticated
  using ((select public.is_super_admin())) with check ((select public.is_super_admin()));

revoke all on public.employees from anon, authenticated;
grant select on public.employees to authenticated;
grant insert (facility_id, name, job_title, joined_on, monthly_salary, pf, esi, professional_tax)
  on public.employees to authenticated;
grant update (name, job_title, joined_on, monthly_salary, pf, esi, professional_tax, active)
  on public.employees to authenticated;

create trigger employees_log_change after insert or update on public.employees
  for each row execute function public.log_change('name', 'job_title', 'monthly_salary');

-- Advances --------------------------------------------------------------------

create table public.staff_advances (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  employee_id uuid not null references public.employees (id),
  given_on date not null,
  account_id uuid not null references public.money_accounts (id),
  amount integer not null check (amount between 1 and 10000000),
  method text not null check (method in ('cash', 'upi', 'bank', 'cheque')),
  note text not null check (char_length(btrim(note)) between 2 and 300),
  status text not null default 'paid' check (status in ('waiting_approval', 'paid', 'rejected', 'cancelled')),
  reason text check (reason is null or char_length(btrim(reason)) between 3 and 300),
  decided_by text,
  decided_at timestamptz,
  created_by text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  created_at timestamptz not null default now(),
  check ((status in ('rejected', 'cancelled')) = (reason is not null))
);

create index staff_advances_employee on public.staff_advances (employee_id);

-- Salaries --------------------------------------------------------------------

create table public.salaries (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  employee_id uuid not null references public.employees (id),
  month date not null check (extract(day from month) = 1),
  base integer not null default 0,
  overtime integer not null default 0 check (overtime between 0 and 10000000),
  leave_deduction integer not null default 0 check (leave_deduction >= 0),
  pf integer not null default 0 check (pf >= 0),
  esi integer not null default 0 check (esi >= 0),
  professional_tax integer not null default 0 check (professional_tax >= 0),
  tds integer not null default 0 check (tds >= 0),
  advance_recovery integer not null default 0 check (advance_recovery >= 0),
  other_deduction integer not null default 0 check (other_deduction >= 0),
  net integer generated always as (
    base + overtime - leave_deduction - pf - esi - professional_tax - tds - advance_recovery - other_deduction
  ) stored,
  note text check (note is null or char_length(btrim(note)) between 2 and 300),
  paid_on date not null,
  account_id uuid not null references public.money_accounts (id),
  method text not null check (method in ('cash', 'upi', 'bank', 'cheque')),
  reference text check (reference is null or char_length(btrim(reference)) between 1 and 60),
  status text not null default 'paid' check (status in ('waiting_approval', 'paid', 'rejected', 'cancelled')),
  reason text check (reason is null or char_length(btrim(reason)) between 3 and 300),
  decided_by text,
  decided_at timestamptz,
  created_by text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  created_at timestamptz not null default now(),
  check ((status in ('rejected', 'cancelled')) = (reason is not null)),
  check (base + overtime - leave_deduction - pf - esi - professional_tax - tds - advance_recovery - other_deduction >= 0)
);

-- One salary per employee per month (a rejected or cancelled one can be redone).
create unique index salaries_one_per_month on public.salaries (employee_id, month)
  where status in ('paid', 'waiting_approval');
create index salaries_facility_month on public.salaries (facility_id, month);

-- Advance given to an employee and not yet recovered from salaries.
create function public.advance_left(p_employee uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select (
    coalesce((select sum(a.amount) from public.staff_advances a
              where a.employee_id = p_employee and a.status = 'paid'), 0)
    - coalesce((select sum(s.advance_recovery) from public.salaries s
                where s.employee_id = p_employee and s.status in ('paid', 'waiting_approval')), 0)
  )::integer
$$;

revoke execute on function public.advance_left(uuid) from public, anon, authenticated;

-- The checks shared by salaries and advances when money goes out: an active
-- employee of the same home, a day not in the future, an account in use.
create function public.check_staff_payment(p_facility text, p_employee uuid, p_day date, p_account uuid)
returns public.employees
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  person public.employees;
begin
  select * into person from public.employees e where e.id = p_employee;
  if not found or person.facility_id <> p_facility or not person.active then
    raise exception 'That employee is not active' using errcode = '23514', hint = 'employee';
  end if;
  if p_day > (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'The day cannot be in the future' using errcode = '23514', hint = 'future';
  end if;
  if not exists (
    select 1 from public.money_accounts a
    where a.id = p_account and a.facility_id = p_facility and a.active and p_day >= a.opening_date
  ) then
    raise exception 'That account is not in use on that day' using errcode = '23514', hint = 'account';
  end if;
  return person;
end;
$$;

revoke execute on function public.check_staff_payment(text, uuid, date, uuid) from public, anon, authenticated;

-- After recording: waiting -> paid or rejected by a super admin who did not
-- record it; paid -> cancelled with a reason. Nothing else changes.
create function public.check_staff_payment_decision(old_status text, new_status text, recorded_by text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if old_status = 'waiting_approval' and new_status in ('paid', 'rejected') then
    if not public.is_super_admin() then
      raise exception 'Only a super admin can approve a payment' using errcode = '42501';
    end if;
    if recorded_by = lower(coalesce(auth.jwt() ->> 'email', '')) then
      raise exception 'Someone else must approve a payment you recorded' using errcode = '23514', hint = 'own_payment';
    end if;
  elsif not (old_status = 'paid' and new_status = 'cancelled') then
    raise exception 'This payment cannot be changed' using errcode = '23514', hint = 'payment_locked';
  end if;
end;
$$;

revoke execute on function public.check_staff_payment_decision(text, text, text) from public, anon, authenticated;

create function public.salary_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  person public.employees;
begin
  if tg_op = 'UPDATE' then
    perform public.check_staff_payment_decision(old.status, new.status, old.created_by);
    new.decided_by := lower(coalesce(auth.jwt() ->> 'email', ''));
    new.decided_at := now();
    return new;
  end if;

  -- Only one employee's salaries are checked at a time.
  perform 1 from public.employees e where e.id = new.employee_id for update;
  person := public.check_staff_payment(new.facility_id, new.employee_id, new.paid_on, new.account_id);
  if new.month > date_trunc('month', (now() at time zone 'Asia/Kolkata'))::date
     or new.month < date_trunc('month', person.joined_on)::date then
    raise exception 'That month is before they joined or still to come' using errcode = '23514', hint = 'month';
  end if;
  if exists (
    select 1 from public.salaries s
    where s.employee_id = new.employee_id and s.month = new.month and s.status in ('paid', 'waiting_approval')
  ) then
    raise exception 'That month''s salary is already recorded' using errcode = '23514', hint = 'salary_recorded';
  end if;
  new.base := person.monthly_salary;
  if new.leave_deduction > new.base then
    raise exception 'Leave deduction is more than the salary' using errcode = '23514', hint = 'too_much_leave';
  end if;
  if new.advance_recovery > public.advance_left(new.employee_id) then
    raise exception 'That is more than the advance still to recover' using errcode = '23514', hint = 'advance_too_much';
  end if;
  new.status := case when new.base + new.overtime - new.leave_deduction - new.pf - new.esi - new.professional_tax
                          - new.tds - new.advance_recovery - new.other_deduction > new.base
                     then 'waiting_approval' else 'paid' end;
  new.reason := null;
  new.decided_by := null;
  new.decided_at := null;
  return new;
end;
$$;

create trigger salary_rules
  before insert or update on public.salaries
  for each row execute function public.salary_rules();

create function public.advance_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  limit_amount integer;
begin
  if tg_op = 'UPDATE' then
    perform public.check_staff_payment_decision(old.status, new.status, old.created_by);
    if new.status = 'cancelled' then
      perform 1 from public.employees e where e.id = old.employee_id for update;
      if public.advance_left(old.employee_id) < old.amount then
        raise exception 'Part of this advance was already recovered from a salary'
          using errcode = '23514', hint = 'advance_recovered';
      end if;
    end if;
    new.decided_by := lower(coalesce(auth.jwt() ->> 'email', ''));
    new.decided_at := now();
    return new;
  end if;

  perform public.check_staff_payment(new.facility_id, new.employee_id, new.given_on, new.account_id);
  select s.approval_limit into limit_amount from public.accounts_settings s where s.facility_id = new.facility_id;
  new.status := case when new.amount > coalesce(limit_amount, 0) then 'waiting_approval' else 'paid' end;
  new.reason := null;
  new.decided_by := null;
  new.decided_at := null;
  return new;
end;
$$;

create trigger advance_rules
  before insert or update on public.staff_advances
  for each row execute function public.advance_rules();

alter table public.salaries enable row level security;
create policy "Accounts staff can read salaries" on public.salaries
  for select to authenticated using ((select public.is_accounts_staff()));
create policy "Accounts staff can record salaries" on public.salaries
  for insert to authenticated
  with check ((select public.is_accounts_staff()) and created_by = lower(coalesce(auth.jwt() ->> 'email', '')));
create policy "Accounts staff can decide on salaries" on public.salaries
  for update to authenticated
  using ((select public.is_accounts_staff())) with check ((select public.is_accounts_staff()));

revoke all on public.salaries from anon, authenticated;
grant select on public.salaries to authenticated;
grant insert (facility_id, employee_id, month, overtime, leave_deduction, pf, esi, professional_tax, tds,
              advance_recovery, other_deduction, note, paid_on, account_id, method, reference)
  on public.salaries to authenticated;
grant update (status, reason) on public.salaries to authenticated;

create trigger salaries_log_change after insert or update on public.salaries
  for each row execute function public.log_change('base', 'overtime', 'leave_deduction', 'pf', 'esi',
                                                  'professional_tax', 'tds', 'advance_recovery',
                                                  'other_deduction', 'net', 'note', 'reference', 'reason');

alter table public.staff_advances enable row level security;
create policy "Accounts staff can read advances" on public.staff_advances
  for select to authenticated using ((select public.is_accounts_staff()));
create policy "Accounts staff can record advances" on public.staff_advances
  for insert to authenticated
  with check ((select public.is_accounts_staff()) and created_by = lower(coalesce(auth.jwt() ->> 'email', '')));
create policy "Accounts staff can decide on advances" on public.staff_advances
  for update to authenticated
  using ((select public.is_accounts_staff())) with check ((select public.is_accounts_staff()));

revoke all on public.staff_advances from anon, authenticated;
grant select on public.staff_advances to authenticated;
grant insert (facility_id, employee_id, given_on, account_id, amount, method, note)
  on public.staff_advances to authenticated;
grant update (status, reason) on public.staff_advances to authenticated;

create trigger staff_advances_log_change after insert or update on public.staff_advances
  for each row execute function public.log_change('amount', 'note', 'reason');

-- The cash book now includes salaries and advances -----------------------------

create or replace function public.money_lines(p_facility text)
returns table (
  account_id uuid,
  line_date date,
  amount integer,
  source text,
  source_id uuid,
  description text,
  party text,
  category text,
  recorded_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with lines as (
    select e.account_id, e.entry_date as line_date,
           case e.kind when 'income' then e.amount else -e.amount end as amount,
           'entry'::text as source, e.id as source_id, e.description, e.party,
           c.name as category, e.created_at as recorded_at
    from public.money_entries e
    left join public.money_categories c on c.id = e.category_id
    where e.facility_id = p_facility and e.status = 'recorded'
    union all
    select e.to_account_id, e.entry_date, e.amount, 'entry', e.id, e.description, e.party, null, e.created_at
    from public.money_entries e
    where e.facility_id = p_facility and e.status = 'recorded' and e.kind = 'transfer'
    union all
    select case p.method when 'cash' then s.stay_cash_account else s.stay_bank_account end,
           p.paid_on, p.amount, 'stay_payment', p.id, p.receipt_number, p.payer_name, null, p.created_at
    from public.payments p
    join public.accounts_settings s on s.facility_id = p.facility_id
    where p.facility_id = p_facility and p.status = 'issued'
    union all
    select bp.account_id, bp.paid_on, -bp.amount, 'bill_payment', b.id, b.description, b.vendor, c.name,
           bp.created_at
    from public.bill_payments bp
    join public.bills b on b.id = bp.bill_id
    join public.money_categories c on c.id = b.category_id
    where bp.facility_id = p_facility and bp.status = 'paid'
    union all
    select sa.account_id, sa.paid_on, -sa.net, 'salary', sa.id, to_char(sa.month, 'YYYY-MM'), em.name, null,
           sa.created_at
    from public.salaries sa
    join public.employees em on em.id = sa.employee_id
    where sa.facility_id = p_facility and sa.status = 'paid' and sa.net > 0
    union all
    select ad.account_id, ad.given_on, -ad.amount, 'advance', ad.employee_id, ad.note, em.name, null, ad.created_at
    from public.staff_advances ad
    join public.employees em on em.id = ad.employee_id
    where ad.facility_id = p_facility and ad.status = 'paid'
  )
  select l.*
  from lines l
  join public.money_accounts a on a.id = l.account_id
  where l.line_date >= a.opening_date
$$;

revoke execute on function public.money_lines(text) from public, anon, authenticated;
