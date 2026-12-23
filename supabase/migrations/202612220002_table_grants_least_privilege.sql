grant usage on schema public to authenticated, service_role;

revoke all on table
  public.profiles,
  public.meals,
  public.hydration_logs,
  public.meal_plans,
  public.user_subscriptions,
  public.ai_usage_daily,
  public.billing_webhook_events,
  public.vip_emails
from anon;

grant select, insert, update, delete on table
  public.profiles,
  public.meals,
  public.hydration_logs,
  public.meal_plans,
  public.user_subscriptions,
  public.ai_usage_daily,
  public.billing_webhook_events,
  public.vip_emails
to service_role;

grant select, insert, update, delete on table
  public.profiles,
  public.meals
to authenticated;

grant select, insert, delete on table
  public.hydration_logs,
  public.meal_plans
to authenticated;

grant select on table
  public.user_subscriptions,
  public.ai_usage_daily
to authenticated;

revoke all on table
  public.billing_webhook_events,
  public.vip_emails
from authenticated;
