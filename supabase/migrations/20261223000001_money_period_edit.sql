-- Money batch 1b: edit a salary (a period's start) from History.
-- The start date is not a client column (the batch 1 grants keep it insert-only): it
-- changes only here, where it must stay after the previous period's start and before
-- the next one's, checked with the user's periods locked so two edits can't cross.

create function public.money_update_period(
  p_period_id uuid,
  p_start_date date,
  p_salary_cents integer,
  p_savings_cents integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_old_start date;
  v_previous date;
  v_next date;
begin
  if v_user_id is null or not public.is_allowed() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if p_start_date is null then
    raise exception 'start date required' using errcode = 'invalid_parameter_value';
  end if;

  -- Every period of the user, so a concurrent edit or new period waits.
  perform 1 from public.money_periods where user_id = v_user_id for update;

  select start_date into v_old_start from public.money_periods
  where id = p_period_id and user_id = v_user_id;
  if not found then
    raise exception 'period not found' using errcode = 'no_data_found';
  end if;

  select max(start_date) into v_previous from public.money_periods
  where user_id = v_user_id and start_date < v_old_start;
  select min(start_date) into v_next from public.money_periods
  where user_id = v_user_id and start_date > v_old_start;
  if (v_previous is not null and p_start_date <= v_previous)
     or (v_next is not null and p_start_date >= v_next) then
    raise exception 'start date outside its neighbours' using errcode = 'check_violation';
  end if;

  -- The table's checks still apply (salary 1..1e8, 0 <= savings <= salary).
  update public.money_periods
  set start_date = p_start_date,
      salary_cents = p_salary_cents,
      savings_cents = p_savings_cents
  where id = p_period_id and user_id = v_user_id;
end;
$$;

revoke execute on function public.money_update_period(uuid, date, integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.money_update_period(uuid, date, integer, integer)
  to authenticated;

-- Migrations roll forward only. To undo while building:
--   drop function public.money_update_period(uuid, date, integer, integer);
