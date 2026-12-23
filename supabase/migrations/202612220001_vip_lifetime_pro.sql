alter table public.user_subscriptions
  drop constraint if exists user_subscriptions_plan_tier_check;

alter table public.user_subscriptions
  add constraint user_subscriptions_plan_tier_check
  check (plan_tier in ('free', 'pro_quarterly', 'pro_annual', 'pro_monthly', 'pro_lifetime'));

create table if not exists public.vip_emails (
  email text primary key,
  label text,
  created_at timestamptz not null default now()
);

alter table public.vip_emails enable row level security;

create or replace function public.normalize_vip_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.email := lower(trim(new.email));
  if new.email = '' then
    raise exception 'O e-mail VIP não pode ficar vazio.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_normalize_vip_email on public.vip_emails;
create trigger trg_normalize_vip_email
  before insert or update on public.vip_emails
  for each row execute function public.normalize_vip_email();

create or replace function public.apply_vip_on_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
begin
  select id into v_user_id
  from auth.users
  where lower(email) = new.email
  limit 1;

  if v_user_id is not null then
    insert into public.user_subscriptions (
      user_id,
      plan_tier,
      status,
      provider,
      current_period_end,
      will_renew,
      updated_at
    )
    values (
      v_user_id,
      'pro_lifetime',
      'active',
      'vip_lifetime',
      null,
      false,
      now()
    )
    on conflict (user_id) do update
    set plan_tier = 'pro_lifetime',
        status = 'active',
        provider = 'vip_lifetime',
        current_period_end = null,
        will_renew = false,
        updated_at = now();
  end if;

  return new;
end;
$$;

drop trigger if exists trg_apply_vip_on_insert on public.vip_emails;
create trigger trg_apply_vip_on_insert
  after insert on public.vip_emails
  for each row execute function public.apply_vip_on_insert();

create or replace function public.revoke_vip_on_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.user_subscriptions us
  set plan_tier = 'free',
      status = 'active',
      provider = 'google_play',
      current_period_end = null,
      will_renew = false,
      updated_at = now()
  from auth.users u
  where u.id = us.user_id
    and lower(u.email) = old.email
    and us.provider = 'vip_lifetime';

  return old;
end;
$$;

drop trigger if exists trg_revoke_vip_on_delete on public.vip_emails;
create trigger trg_revoke_vip_on_delete
  after delete on public.vip_emails
  for each row execute function public.revoke_vip_on_delete();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_vip boolean := false;
begin
  insert into public.profiles (id)
  values (new.id)
  on conflict (id) do nothing;

  select exists (
    select 1 from public.vip_emails v
    where v.email = lower(trim(coalesce(new.email, '')))
  ) into v_is_vip;

  if v_is_vip then
    insert into public.user_subscriptions (
      user_id,
      plan_tier,
      status,
      provider,
      current_period_end,
      will_renew
    )
    values (
      new.id,
      'pro_lifetime',
      'active',
      'vip_lifetime',
      null,
      false
    )
    on conflict (user_id) do nothing;
  else
    insert into public.user_subscriptions (user_id, plan_tier, status)
    values (new.id, 'free', 'active')
    on conflict (user_id) do nothing;
  end if;

  return new;
end;
$$;

insert into public.vip_emails (email, label)
values ('vinidemoraes2008@gmail.com', 'Dono / Fundador')
on conflict (email) do update
set label = excluded.label;

insert into public.user_subscriptions (
  user_id,
  plan_tier,
  status,
  provider,
  current_period_end,
  will_renew,
  updated_at
)
select
  id,
  'pro_lifetime',
  'active',
  'vip_lifetime',
  null,
  false,
  now()
from auth.users
where lower(email) = 'vinidemoraes2008@gmail.com'
on conflict (user_id) do update
set plan_tier = 'pro_lifetime',
    status = 'active',
    provider = 'vip_lifetime',
    current_period_end = null,
    will_renew = false,
    updated_at = now();
