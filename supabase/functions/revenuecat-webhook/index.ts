import { createClient } from 'npm:@supabase/supabase-js@2';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function constantTimeEquals(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const bufA = enc.encode(a);
  const bufB = enc.encode(b);
  if (bufA.length !== bufB.length) return false;
  let diff = 0;
  for (let i = 0; i < bufA.length; i += 1) {
    diff |= bufA[i] ^ bufB[i];
  }
  return diff === 0;
}

function inferPlanTier(
  productId: string | undefined,
  eventType: string
): 'free' | 'pro_quarterly' | 'pro_annual' | 'pro_monthly' {
  if (eventType === 'EXPIRATION') return 'free';
  const normalized = (productId ?? '').toLowerCase();
  if (
    normalized.includes('annual') ||
    normalized.includes('yearly') ||
    normalized.includes('anual') ||
    normalized.includes('12m')
  ) {
    return 'pro_annual';
  }
  if (
    normalized.includes('quarter') ||
    normalized.includes('trimestral') ||
    normalized.includes('3m') ||
    normalized.includes('3_month')
  ) {
    return 'pro_quarterly';
  }
  return 'pro_monthly';
}

function jsonResponse(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Método não permitido.' }, 405);
  }

  const expectedToken = Deno.env.get('REVENUECAT_WEBHOOK_AUTH_TOKEN') ?? '';
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  if (!expectedToken || !supabaseUrl || !supabaseServiceKey) {
    return jsonResponse({ error: 'Webhook não configurado.' }, 500);
  }

  const rawAuth = (req.headers.get('authorization') ?? '').trim();
  const providedToken = rawAuth.toLowerCase().startsWith('bearer ') ? rawAuth.slice(7).trim() : rawAuth;

  if (!providedToken || !constantTimeEquals(providedToken, expectedToken)) {
    return jsonResponse({ error: 'Não autorizado.' }, 401);
  }

  let payload: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonResponse({ error: 'Payload inválido.' }, 400);
    }
    payload = parsed as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'JSON inválido.' }, 400);
  }

  const event = (payload.event && typeof payload.event === 'object' ? payload.event : payload) as Record<
    string,
    unknown
  >;

  const eventId = typeof event.id === 'string' ? event.id.trim() : '';
  const eventType = typeof event.type === 'string' ? event.type.trim().toUpperCase() : '';
  const appUserId = typeof event.app_user_id === 'string' ? event.app_user_id.trim() : '';

  if (!eventId || !eventType) {
    return jsonResponse({ error: 'Evento sem id ou type.' }, 400);
  }

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { error: insertEventError } = await supabaseAdmin.from('billing_webhook_events').insert({
    event_id: eventId,
    provider: 'revenuecat',
    event_type: eventType,
    app_user_id: appUserId || null,
    payload: event,
  });

  if (insertEventError) {
    if ((insertEventError as { code?: string }).code === '23505') {
      return jsonResponse({ ok: true, duplicate: true }, 200);
    }
    return jsonResponse({ error: 'Falha ao registrar evento.' }, 500);
  }

  if (!UUID_REGEX.test(appUserId)) {
    return jsonResponse({ ok: true, ignored: 'app_user_id_not_uuid' }, 200);
  }

  const productId = typeof event.product_id === 'string' ? event.product_id : undefined;
  const periodType = typeof event.period_type === 'string' ? event.period_type.toUpperCase() : '';
  const expirationMs = typeof event.expiration_at_ms === 'number' ? event.expiration_at_ms : null;
  const currentPeriodEnd = expirationMs ? new Date(expirationMs).toISOString() : null;
  const originalTransactionId =
    typeof event.original_transaction_id === 'string' ? event.original_transaction_id : null;
  const entitlementIds = Array.isArray(event.entitlement_ids)
    ? event.entitlement_ids.filter((v): v is string => typeof v === 'string')
    : [];

  let status: string | null = null;
  let willRenew = false;
  let planTier: 'free' | 'pro_quarterly' | 'pro_annual' | 'pro_monthly' = inferPlanTier(
    productId,
    eventType
  );

  switch (eventType) {
    case 'INITIAL_PURCHASE':
    case 'RENEWAL':
    case 'PRODUCT_CHANGE':
    case 'UNCANCELLATION':
      status = periodType === 'TRIAL' ? 'trialing' : 'active';
      willRenew = true;
      break;
    case 'CANCELLATION':
      status = 'cancelled';
      willRenew = false;
      break;
    case 'BILLING_ISSUE':
      status = 'grace_period';
      willRenew = false;
      break;
    case 'EXPIRATION':
      planTier = 'free';
      status = 'expired';
      willRenew = false;
      break;
    default:
      return jsonResponse({ ok: true, ignored: eventType }, 200);
  }

  const { error: upsertError } = await supabaseAdmin.from('user_subscriptions').upsert(
    {
      user_id: appUserId,
      plan_tier: planTier,
      status,
      provider: 'google_play',
      product_id: productId ?? null,
      entitlement_id: entitlementIds[0] ?? null,
      original_transaction_id: originalTransactionId,
      current_period_end: currentPeriodEnd,
      will_renew: willRenew,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  if (upsertError) {
    return jsonResponse({ error: 'Falha ao atualizar assinatura.' }, 500);
  }

  return jsonResponse({ ok: true, planTier, status }, 200);
});
