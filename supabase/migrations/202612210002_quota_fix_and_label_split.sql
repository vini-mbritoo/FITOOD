alter table public.ai_usage_daily
  add column if not exists label_scans_count integer not null default 0 check (label_scans_count >= 0);

drop function if exists public.consume_ai_quota(uuid, text, integer);

create or replace function public.consume_ai_quota(
  p_user_id uuid,
  p_kind text,
  p_limit integer
)
returns table (
  allowed boolean,
  used integer,
  limit_count integer,
  remaining integer,
  quota_date date
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_current integer := 0;
begin
  if p_kind not in ('meal_scan', 'label_scan', 'meal_plan') then
    raise exception 'Tipo de cota inválido: %', p_kind;
  end if;

  if p_limit <= 0 then
    return query select false, 0, 0, 0, v_today;
    return;
  end if;

  insert into public.ai_usage_daily (user_id, usage_date, scans_count, label_scans_count, plans_count)
  values (p_user_id, v_today, 0, 0, 0)
  on conflict (user_id, usage_date) do nothing;

  if p_kind = 'meal_scan' then
    update public.ai_usage_daily as u
    set scans_count = u.scans_count + 1,
        updated_at = now()
    where u.user_id = p_user_id
      and u.usage_date = v_today
      and u.scans_count < p_limit
    returning u.scans_count into v_current;

    if found then
      return query select true, v_current, p_limit, greatest(0, p_limit - v_current), v_today;
    else
      select u.scans_count into v_current
      from public.ai_usage_daily as u
      where u.user_id = p_user_id and u.usage_date = v_today;
      return query select false, coalesce(v_current, p_limit), p_limit, 0, v_today;
    end if;

  elsif p_kind = 'label_scan' then
    update public.ai_usage_daily as u
    set label_scans_count = u.label_scans_count + 1,
        updated_at = now()
    where u.user_id = p_user_id
      and u.usage_date = v_today
      and u.label_scans_count < p_limit
    returning u.label_scans_count into v_current;

    if found then
      return query select true, v_current, p_limit, greatest(0, p_limit - v_current), v_today;
    else
      select u.label_scans_count into v_current
      from public.ai_usage_daily as u
      where u.user_id = p_user_id and u.usage_date = v_today;
      return query select false, coalesce(v_current, p_limit), p_limit, 0, v_today;
    end if;

  else
    update public.ai_usage_daily as u
    set plans_count = u.plans_count + 1,
        updated_at = now()
    where u.user_id = p_user_id
      and u.usage_date = v_today
      and u.plans_count < p_limit
    returning u.plans_count into v_current;

    if found then
      return query select true, v_current, p_limit, greatest(0, p_limit - v_current), v_today;
    else
      select u.plans_count into v_current
      from public.ai_usage_daily as u
      where u.user_id = p_user_id and u.usage_date = v_today;
      return query select false, coalesce(v_current, p_limit), p_limit, 0, v_today;
    end if;
  end if;
end;
$$;

revoke all on function public.consume_ai_quota(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.consume_ai_quota(uuid, text, integer) to service_role;
