create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  peso_kg numeric(5,2) not null default 70 check (peso_kg between 30 and 300),
  altura_cm integer not null default 170 check (altura_cm between 120 and 230),
  idade integer not null default 30 check (idade between 14 and 110),
  sexo text not null default 'feminino' check (sexo in ('feminino', 'masculino')),
  atividade text not null default 'moderado'
    check (atividade in ('sedentario', 'leve', 'moderado', 'intenso', 'muito_intenso')),
  objetivo text not null default 'manter'
    check (objetivo in ('emagrecer', 'manter', 'ganhar_massa')),
  goals_modo text not null default 'automatico' check (goals_modo in ('automatico', 'manual')),
  goals_kcal integer not null default 2000 check (goals_kcal between 800 and 10000),
  goals_carboidratos_g integer not null default 225 check (goals_carboidratos_g between 20 and 1500),
  goals_proteinas_g integer not null default 140 check (goals_proteinas_g between 20 and 600),
  goals_gorduras_g integer not null default 60 check (goals_gorduras_g between 15 and 400),
  goals_fibras_g integer not null default 28 check (goals_fibras_g between 5 and 150),
  goals_agua_ml integer not null default 2450 check (goals_agua_ml between 500 and 8000),
  theme text not null default 'claro' check (theme in ('claro', 'escuro', 'sistema')),
  onboarding_completed boolean not null default false,
  onboarding_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own" on public.profiles
  for delete using (auth.uid() = id);

create table if not exists public.meals (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (char_length(id) between 1 and 80),
  meal_date date not null,
  meal_time text not null check (meal_time ~ '^\d{2}:\d{2}$'),
  tipo text not null check (tipo in ('cafe_da_manha', 'almoco', 'jantar', 'lanche')),
  itens jsonb not null default '[]'::jsonb,
  totais jsonb not null default '{}'::jsonb,
  thumbnail_data_url text check (thumbnail_data_url is null or char_length(thumbnail_data_url) <= 500000),
  ai_mode text not null default 'manual' check (ai_mode in ('mock', 'proxy', 'byok', 'manual', 'cloud')),
  observacao text check (observacao is null or char_length(observacao) <= 400),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_meals_user_date on public.meals (user_id, meal_date desc);

alter table public.meals enable row level security;

drop policy if exists "meals_select_own" on public.meals;
create policy "meals_select_own" on public.meals
  for select using (auth.uid() = user_id);

drop policy if exists "meals_insert_own" on public.meals;
create policy "meals_insert_own" on public.meals
  for insert with check (auth.uid() = user_id);

drop policy if exists "meals_update_own" on public.meals;
create policy "meals_update_own" on public.meals
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "meals_delete_own" on public.meals;
create policy "meals_delete_own" on public.meals
  for delete using (auth.uid() = user_id);

create table if not exists public.hydration_logs (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (char_length(id) between 1 and 80),
  log_date date not null,
  log_time text not null check (log_time ~ '^\d{2}:\d{2}$'),
  ml integer not null check (ml between 10 and 5000),
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_hydration_logs_user_date on public.hydration_logs (user_id, log_date desc);

alter table public.hydration_logs enable row level security;

drop policy if exists "hydration_select_own" on public.hydration_logs;
create policy "hydration_select_own" on public.hydration_logs
  for select using (auth.uid() = user_id);

drop policy if exists "hydration_insert_own" on public.hydration_logs;
create policy "hydration_insert_own" on public.hydration_logs
  for insert with check (auth.uid() = user_id);

drop policy if exists "hydration_delete_own" on public.hydration_logs;
create policy "hydration_delete_own" on public.hydration_logs
  for delete using (auth.uid() = user_id);

create table if not exists public.meal_plans (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (char_length(id) between 1 and 80),
  generated_at timestamptz not null default now(),
  ai_mode text not null default 'cloud',
  objetivo text not null check (objetivo in ('emagrecer', 'manter', 'ganhar_massa')),
  include_snack boolean not null default true,
  preferences text not null default '' check (char_length(preferences) <= 200),
  observacao text check (observacao is null or char_length(observacao) <= 400),
  secoes jsonb not null default '[]'::jsonb,
  totais_planejados jsonb not null default '{}'::jsonb,
  primary key (user_id, id)
);

create index if not exists idx_meal_plans_user_generated on public.meal_plans (user_id, generated_at desc);

alter table public.meal_plans enable row level security;

drop policy if exists "meal_plans_select_own" on public.meal_plans;
create policy "meal_plans_select_own" on public.meal_plans
  for select using (auth.uid() = user_id);

drop policy if exists "meal_plans_insert_own" on public.meal_plans;
create policy "meal_plans_insert_own" on public.meal_plans
  for insert with check (auth.uid() = user_id);

drop policy if exists "meal_plans_delete_own" on public.meal_plans;
create policy "meal_plans_delete_own" on public.meal_plans
  for delete using (auth.uid() = user_id);

create table if not exists public.user_subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan_tier text not null default 'free'
    check (plan_tier in ('free', 'pro_quarterly', 'pro_annual', 'pro_monthly', 'pro_lifetime')),
  status text not null default 'active'
    check (status in ('active', 'trialing', 'grace_period', 'cancelled', 'expired', 'billing_issue')),
  provider text not null default 'google_play',
  product_id text,
  entitlement_id text,
  original_transaction_id text,
  current_period_end timestamptz,
  will_renew boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.user_subscriptions enable row level security;

drop policy if exists "subscriptions_select_own" on public.user_subscriptions;
create policy "subscriptions_select_own" on public.user_subscriptions
  for select using (auth.uid() = user_id);

create table if not exists public.ai_usage_daily (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_date date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  scans_count integer not null default 0 check (scans_count >= 0),
  label_scans_count integer not null default 0 check (label_scans_count >= 0),
  plans_count integer not null default 0 check (plans_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, usage_date)
);

alter table public.ai_usage_daily enable row level security;

drop policy if exists "ai_usage_select_own" on public.ai_usage_daily;
create policy "ai_usage_select_own" on public.ai_usage_daily
  for select using (auth.uid() = user_id);

create table if not exists public.billing_webhook_events (
  event_id text primary key,
  provider text not null default 'revenuecat',
  event_type text not null,
  app_user_id text,
  processed_at timestamptz not null default now(),
  payload jsonb
);

alter table public.billing_webhook_events enable row level security;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id)
  values (new.id)
  on conflict (id) do nothing;

  insert into public.user_subscriptions (user_id, plan_tier, status)
  values (new.id, 'free', 'active')
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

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

grant usage on schema public to authenticated, service_role;

revoke all on table
  public.profiles,
  public.meals,
  public.hydration_logs,
  public.meal_plans,
  public.user_subscriptions,
  public.ai_usage_daily,
  public.billing_webhook_events
from anon;

grant select, insert, update, delete on table
  public.profiles,
  public.meals,
  public.hydration_logs,
  public.meal_plans,
  public.user_subscriptions,
  public.ai_usage_daily,
  public.billing_webhook_events
to service_role;

grant select, insert, update, delete on table public.profiles, public.meals to authenticated;
grant select, insert, delete on table public.hydration_logs, public.meal_plans to authenticated;
grant select on table public.user_subscriptions, public.ai_usage_daily to authenticated;
revoke all on table public.billing_webhook_events from authenticated;
