-- is_staff() and is_super_admin() answered "unknown" (null) for someone who
-- is signed in but not on the staff list. Every table still refused them,
-- but a check written as "if not is_super_admin()" would let them past.
-- Now both always answer yes or no.

create or replace function public.is_staff()
returns boolean
language sql
stable
set search_path = ''
as $$ select coalesce(public.current_staff_role() is not null, false) $$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
set search_path = ''
as $$ select coalesce(public.current_staff_role() = 'super_admin', false) $$;
