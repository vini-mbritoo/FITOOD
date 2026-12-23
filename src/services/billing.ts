import { Capacitor } from '@capacitor/core';
import { getLocalDateKey } from '../utils/date';
import {
  REVENUECAT_ANDROID_KEY,
  SUPABASE_ANON_KEY,
  SUPABASE_URL,
  isCloudConfigured,
  isPlayBillingConfigured,
  supabase,
} from './supabaseClient';

export type QuotaResetTarget = 'meal_scan' | 'label_scan' | 'meal_plan' | 'all';

export type PlanTier = 'free' | 'pro_quarterly' | 'pro_annual' | 'pro_monthly' | 'pro_lifetime';

export type PaidPlanTier = 'pro_quarterly' | 'pro_annual';

export type SubscriptionStatus =
  | 'active'
  | 'trialing'
  | 'grace_period'
  | 'cancelled'
  | 'expired'
  | 'billing_issue';

export interface SubscriptionPlanSpec {
  id: PaidPlanTier;
  productId: string;
  titulo: string;
  eyebrow: string;
  priceLabel: string;
  billingDetail: string;
  badge?: string;
  periodMonths: number;
}

export const SUBSCRIPTION_PLANS: Record<PaidPlanTier, SubscriptionPlanSpec> = {
  pro_annual: {
    id: 'pro_annual',
    productId: 'fitood_pro_annual',
    titulo: 'Plano 12 meses',
    eyebrow: 'Anual',
    priceLabel: 'R$ 12,00/mês',
    billingDetail: 'R$ 144,00 cobrado anualmente',
    badge: 'Economize 55%',
    periodMonths: 12,
  },
  pro_quarterly: {
    id: 'pro_quarterly',
    productId: 'fitood_pro_quarterly',
    titulo: 'Plano 3 meses',
    eyebrow: 'Trimestral',
    priceLabel: 'R$ 80,00',
    billingDetail: 'a cada 3 meses (R$ 26,67/mês)',
    periodMonths: 3,
  },
};

export interface AccountSubscription {
  planTier: PlanTier;
  status: SubscriptionStatus;
  isPro: boolean;
  currentPeriodEnd: string | null;
  willRenew: boolean;
}

export interface QuotaStatus {
  mealScansUsed: number;
  mealScansLimit: number;
  mealScansRemaining: number;
  labelScansUsed: number;
  labelScansLimit: number;
  labelScansRemaining: number;
  plansUsed: number;
  plansLimit: number;
  plansRemaining: number;
  usageDate: string;
}

export const PLAN_LIMITS = {
  free: { mealScansPerDay: 2, labelScansPerDay: 1, plansPerDay: 0 },
  pro: { mealScansPerDay: 30, labelScansPerDay: 20, plansPerDay: 10 },
} as const;

export const DEFAULT_SUBSCRIPTION: AccountSubscription = {
  planTier: 'free',
  status: 'active',
  isPro: false,
  currentPeriodEnd: null,
  willRenew: false,
};

export function createDefaultQuota(isPro = false, usageDate = getLocalDateKey()): QuotaStatus {
  const limits = isPro ? PLAN_LIMITS.pro : PLAN_LIMITS.free;
  return {
    mealScansUsed: 0,
    mealScansLimit: limits.mealScansPerDay,
    mealScansRemaining: limits.mealScansPerDay,
    labelScansUsed: 0,
    labelScansLimit: limits.labelScansPerDay,
    labelScansRemaining: limits.labelScansPerDay,
    plansUsed: 0,
    plansLimit: limits.plansPerDay,
    plansRemaining: limits.plansPerDay,
    usageDate,
  };
}

function computeIsPro(
  planTier: PlanTier,
  status: SubscriptionStatus,
  currentPeriodEnd: string | null
): boolean {
  if (planTier === 'free') return false;
  const activeStatuses: SubscriptionStatus[] = ['active', 'trialing', 'grace_period'];
  if (activeStatuses.includes(status)) {
    if (!currentPeriodEnd) return true;
    return new Date(currentPeriodEnd).getTime() > Date.now();
  }
  if (status === 'cancelled' && currentPeriodEnd) {
    return new Date(currentPeriodEnd).getTime() > Date.now();
  }
  return false;
}

export function getBrazilDateKey(): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return formatter.format(new Date());
  } catch {
    return getLocalDateKey();
  }
}

export function formatPlanLabel(planTier: PlanTier): string {
  if (planTier === 'pro_lifetime') return 'FITOOD Pro Vitalício';
  if (planTier === 'pro_annual') return 'FITOOD Pro · 12 meses';
  if (planTier === 'pro_quarterly') return 'FITOOD Pro · 3 meses';
  if (planTier === 'pro_monthly') return 'FITOOD Pro Mensal';
  return 'Plano Grátis';
}

function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

let billingConfiguredForUser: string | null = null;

export async function initPlayBilling(userId?: string): Promise<void> {
  if (!isNativeAndroid() || !isPlayBillingConfigured) return;
  try {
    const { Purchases } = await import('@revenuecat/purchases-capacitor');
    if (billingConfiguredForUser === null) {
      await Purchases.configure({
        apiKey: REVENUECAT_ANDROID_KEY,
        appUserID: userId ?? undefined,
      });
      billingConfiguredForUser = userId ?? '';
    } else if (userId && billingConfiguredForUser !== userId) {
      await Purchases.logIn({ appUserID: userId });
      billingConfiguredForUser = userId;
    }
  } catch {
    return;
  }
}

export async function fetchSubscriptionAndQuota(userId: string): Promise<{
  subscription: AccountSubscription;
  quota: QuotaStatus;
}> {
  if (!isCloudConfigured || !supabase || !userId) {
    return {
      subscription: DEFAULT_SUBSCRIPTION,
      quota: createDefaultQuota(false),
    };
  }

  const todayBr = getBrazilDateKey();

  const [subRes, usageRes] = await Promise.all([
    supabase
      .from('user_subscriptions')
      .select('plan_tier, status, current_period_end, will_renew')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('ai_usage_daily')
      .select('scans_count, label_scans_count, plans_count, usage_date')
      .eq('user_id', userId)
      .eq('usage_date', todayBr)
      .maybeSingle(),
  ]);

  const rawSub = subRes.data as
    | {
        plan_tier?: string;
        status?: string;
        current_period_end?: string | null;
        will_renew?: boolean;
      }
    | null;

  const planTier: PlanTier =
    rawSub?.plan_tier === 'pro_lifetime' ||
    rawSub?.plan_tier === 'pro_annual' ||
    rawSub?.plan_tier === 'pro_quarterly' ||
    rawSub?.plan_tier === 'pro_monthly'
      ? rawSub.plan_tier
      : 'free';

  const status: SubscriptionStatus =
    rawSub?.status === 'trialing' ||
    rawSub?.status === 'grace_period' ||
    rawSub?.status === 'cancelled' ||
    rawSub?.status === 'expired' ||
    rawSub?.status === 'billing_issue'
      ? rawSub.status
      : 'active';

  const currentPeriodEnd = rawSub?.current_period_end ?? null;
  const isPro = computeIsPro(planTier, status, currentPeriodEnd);

  const subscription: AccountSubscription = {
    planTier,
    status,
    isPro,
    currentPeriodEnd,
    willRenew: Boolean(rawSub?.will_renew),
  };

  const limits = isPro ? PLAN_LIMITS.pro : PLAN_LIMITS.free;
  const rawUsage = usageRes.data as {
    scans_count?: number;
    label_scans_count?: number;
    plans_count?: number;
  } | null;

  const mealScansUsed = Math.max(0, Number(rawUsage?.scans_count ?? 0));
  const labelScansUsed = Math.max(0, Number(rawUsage?.label_scans_count ?? 0));
  const plansUsed = Math.max(0, Number(rawUsage?.plans_count ?? 0));

  return {
    subscription,
    quota: {
      mealScansUsed,
      mealScansLimit: limits.mealScansPerDay,
      mealScansRemaining: Math.max(0, limits.mealScansPerDay - mealScansUsed),
      labelScansUsed,
      labelScansLimit: limits.labelScansPerDay,
      labelScansRemaining: Math.max(0, limits.labelScansPerDay - labelScansUsed),
      plansUsed,
      plansLimit: limits.plansPerDay,
      plansRemaining: Math.max(0, limits.plansPerDay - plansUsed),
      usageDate: todayBr,
    },
  };
}

export interface PlayBillingActionResult {
  ok: boolean;
  message: string;
  purchased?: boolean;
}

export async function requestPlayStoreSubscription(
  plan: PaidPlanTier,
  userId?: string
): Promise<PlayBillingActionResult> {
  const spec = SUBSCRIPTION_PLANS[plan];

  if (!isPlayBillingConfigured) {
    return {
      ok: false,
      message: `O SDK de assinatura Google Play já está instalado no app (${spec.titulo} — ${spec.priceLabel}), mas ainda falta adicionar VITE_REVENUECAT_ANDROID_KEY e cadastrar os produtos no Play Console + RevenueCat.`,
    };
  }

  if (!isNativeAndroid()) {
    return {
      ok: false,
      message: `As assinaturas (${spec.titulo} — ${spec.priceLabel}) são concluídas diretamente no app Android pela Google Play Store.`,
    };
  }

  try {
    await initPlayBilling(userId);
    const { Purchases } = await import('@revenuecat/purchases-capacitor');
    const offerings = await Purchases.getOfferings();
    const current = offerings.current;
    if (!current || current.availablePackages.length === 0) {
      return {
        ok: false,
        message: 'Nenhum plano encontrado na Google Play Store ainda. Verifique a oferta ativa no RevenueCat.',
      };
    }

    const expectedType = plan === 'pro_annual' ? 'ANNUAL' : 'THREE_MONTH';
    const pkg =
      current.availablePackages.find(
        (p) =>
          p.product?.identifier?.includes(spec.productId) || p.packageType === expectedType
      ) ?? current.availablePackages[0];

    const purchaseResult = await Purchases.purchasePackage({ aPackage: pkg });
    const hasPro = Boolean(purchaseResult.customerInfo.entitlements.active?.pro);

    if (hasPro) {
      return {
        ok: true,
        purchased: true,
        message: `Assinatura ${spec.titulo} confirmada pela Google Play! Atualizando seu acesso...`,
      };
    }

    return {
      ok: false,
      message: 'Compra enviada para a Google Play. Aguarde alguns segundos e toque em Restaurar assinatura.',
    };
  } catch (err) {
    const cancelled =
      typeof err === 'object' &&
      err !== null &&
      ((err as { userCancelled?: boolean }).userCancelled === true ||
        String((err as { message?: string }).message ?? '').toLowerCase().includes('cancel'));
    if (cancelled) {
      return { ok: false, message: 'Assinatura cancelada antes da confirmação.' };
    }
    return {
      ok: false,
      message: 'Não foi possível concluir a assinatura na Google Play agora. Tente novamente em instantes.',
    };
  }
}

export async function restorePlayStorePurchases(userId?: string): Promise<{
  ok: boolean;
  message: string;
  subscription?: AccountSubscription;
  quota?: QuotaStatus;
}> {
  if (!isCloudConfigured || !userId) {
    return {
      ok: false,
      message: 'Entre na sua conta FITOOD para verificar assinaturas vinculadas.',
    };
  }

  if (isNativeAndroid() && isPlayBillingConfigured) {
    try {
      await initPlayBilling(userId);
      const { Purchases } = await import('@revenuecat/purchases-capacitor');
      await Purchases.restorePurchases();
    } catch {
      // Continua checando estado salvo no Supabase
    }
  }

  const refreshed = await fetchSubscriptionAndQuota(userId);
  return {
    ok: true,
    message: refreshed.subscription.isPro
      ? `Assinatura ativa encontrada: ${formatPlanLabel(refreshed.subscription.planTier)}.`
      : 'Nenhuma assinatura Pro ativa foi encontrada para esta conta até o momento.',
    subscription: refreshed.subscription,
    quota: refreshed.quota,
  };
}

export async function resetLifetimeQuota(
  accessToken: string,
  target: QuotaResetTarget
): Promise<{ ok: true; quota: QuotaStatus } | { ok: false; error: string }> {
  if (!isCloudConfigured || !SUPABASE_URL || !accessToken) {
    return { ok: false, error: 'Sessão indisponível para resetar limites.' };
  }

  try {
    const response = await fetch(`${SUPABASE_URL}/functions/v1/fitood-ai`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        apikey: SUPABASE_ANON_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        action: 'reset_quota',
        target,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      quota?: QuotaStatus;
    };

    if (!response.ok || !data.quota) {
      return {
        ok: false,
        error: data.error ?? 'Não foi possível resetar os limites agora.',
      };
    }

    return { ok: true, quota: data.quota };
  } catch {
    return { ok: false, error: 'Sem conexão com o servidor para resetar limites.' };
  }
}
