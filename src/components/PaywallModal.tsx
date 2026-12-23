import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, ShieldCheck, X } from 'lucide-react';
import {
  PLAN_LIMITS,
  SUBSCRIPTION_PLANS,
  requestPlayStoreSubscription,
  restorePlayStorePurchases,
  type AccountSubscription,
  type PaidPlanTier,
  type QuotaStatus,
} from '../services/billing';

interface PaywallModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId?: string;
  currentPlanTier?: AccountSubscription['planTier'];
  quotaReason?: string | null;
  onSubscriptionRefreshed?: (subscription: AccountSubscription, quota: QuotaStatus) => void;
}

export function PaywallModal({
  isOpen,
  onClose,
  userId,
  currentPlanTier = 'free',
  quotaReason,
  onSubscriptionRefreshed,
}: PaywallModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<PaidPlanTier>('pro_annual');
  const [isProcessing, setIsProcessing] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'info' | 'success'; text: string } | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const timer = setTimeout(() => closeButtonRef.current?.focus(), 40);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      clearTimeout(timer);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubscribe = async () => {
    setIsProcessing(true);
    setFeedback(null);
    const result = await requestPlayStoreSubscription(selectedPlan, userId);
    setIsProcessing(false);
    setFeedback({ tone: result.ok ? 'success' : 'info', text: result.message });
  };

  const handleRestore = async () => {
    setIsProcessing(true);
    setFeedback(null);
    const result = await restorePlayStorePurchases(userId);
    setIsProcessing(false);
    if (result.subscription && result.quota && onSubscriptionRefreshed) {
      onSubscriptionRefreshed(result.subscription, result.quota);
    }
    setFeedback({ tone: result.ok ? 'success' : 'info', text: result.message });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1A211C]/60 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-paywall-fitood"
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[16px] border border-hairline bg-elevated sm:rounded-[14px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-hairline px-5 py-4">
          <div>
            <p className="editorial-label">Assinatura Google Play</p>
            <h2 id="titulo-paywall-fitood" className="mt-1 font-serif text-2xl font-medium text-ink">
              FITOOD Pro
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Fechar planos FITOOD Pro"
            className="flex h-10 w-10 items-center justify-center rounded-[10px] text-ink-secondary hover:bg-well hover:text-ink"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {quotaReason && (
            <div
              role="note"
              className="border-l-2 border-warn-border bg-warn-bg px-3.5 py-2.5 text-xs leading-relaxed text-warn-text"
            >
              {quotaReason}
            </div>
          )}

          <div className="divide-y divide-hairline border-y border-hairline text-sm">
            <div className="grid grid-cols-3 items-center py-2.5 text-[11px] font-mono uppercase tracking-[0.06em] text-ink-secondary">
              <span>Recurso</span>
              <span className="text-center">Grátis</span>
              <span className="text-center font-semibold text-brand-ink">Pro</span>
            </div>
            <div className="grid grid-cols-3 items-center py-3">
              <span className="text-ink">Fotos de comida / dia</span>
              <span className="text-center font-mono text-xs text-ink-secondary tabular-nums">
                {PLAN_LIMITS.free.mealScansPerDay}
              </span>
              <span className="text-center font-mono text-xs font-semibold text-brand-ink tabular-nums">
                {PLAN_LIMITS.pro.mealScansPerDay}
              </span>
            </div>
            <div className="grid grid-cols-3 items-center py-3">
              <span className="text-ink">Tabelas nutricionais / dia</span>
              <span className="text-center font-mono text-xs text-ink-secondary tabular-nums">
                {PLAN_LIMITS.free.labelScansPerDay}
              </span>
              <span className="text-center font-mono text-xs font-semibold text-brand-ink tabular-nums">
                {PLAN_LIMITS.pro.labelScansPerDay}
              </span>
            </div>
            <div className="grid grid-cols-3 items-center py-3">
              <span className="text-ink">Cardápio personalizado IA</span>
              <span className="text-center font-mono text-[11px] text-ink-secondary">
                Exclusivo Pro
              </span>
              <span className="text-center font-mono text-xs font-semibold text-brand-ink tabular-nums">
                {PLAN_LIMITS.pro.plansPerDay}/dia
              </span>
            </div>
            <div className="grid grid-cols-3 items-center py-3">
              <span className="text-ink">Registro manual e TACO</span>
              <span className="text-center font-mono text-[11px] text-brand-ink">Ilimitado</span>
              <span className="text-center font-mono text-[11px] font-semibold text-brand-ink">
                Ilimitado
              </span>
            </div>
            <div className="grid grid-cols-3 items-center py-3">
              <span className="text-ink">Sincronização na nuvem</span>
              <span className="flex justify-center text-brand-ink">
                <Check className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="flex justify-center text-brand-ink">
                <Check className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
          </div>

          <div
            role="radiogroup"
            aria-label="Escolha o ciclo da assinatura"
            className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
          >
            {(['pro_annual', 'pro_quarterly'] as const).map((planKey) => {
              const plan = SUBSCRIPTION_PLANS[planKey];
              const active = selectedPlan === planKey;
              return (
                <button
                  key={planKey}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSelectedPlan(planKey)}
                  className={`relative rounded-[12px] border p-3.5 text-left transition-colors ${
                    active
                      ? 'border-brand bg-brand-tint'
                      : 'border-hairline bg-paper hover:bg-well'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p
                      className={`font-mono text-[10px] uppercase tracking-[0.08em] ${
                        active ? 'text-brand-ink' : 'text-ink-secondary'
                      }`}
                    >
                      {plan.eyebrow}
                    </p>
                    {plan.badge && (
                      <span className="rounded-full bg-brand px-2 py-0.5 font-mono text-[9px] font-semibold uppercase text-white">
                        {plan.badge}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 font-serif text-lg font-medium text-ink">{plan.titulo}</p>
                  <p className="mt-1 font-mono text-base font-semibold text-ink tabular-nums">
                    {plan.priceLabel}
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-secondary">{plan.billingDetail}</p>
                </button>
              );
            })}
          </div>

          {feedback && (
            <div
              role="status"
              aria-live="polite"
              className={`border-l-2 px-3.5 py-2.5 text-xs leading-relaxed ${
                feedback.tone === 'success'
                  ? 'border-brand bg-brand-tint text-brand-ink'
                  : 'border-hairline bg-well text-ink-secondary'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <p className="flex items-start gap-2 text-[11px] leading-relaxed text-ink-secondary">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" />
            <span>
              Cobrança e renovação processadas exclusivamente pela Google Play Store. Você pode
              cancelar a qualquer momento nas configurações da sua conta Google Play.
            </span>
          </p>
        </div>

        <div className="space-y-2 border-t border-hairline px-5 py-4">
          <button
            type="button"
            disabled={isProcessing || currentPlanTier === selectedPlan}
            onClick={() => void handleSubscribe()}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[10px] bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60"
          >
            {isProcessing && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {currentPlanTier === selectedPlan
              ? 'Este já é o seu plano'
              : 'Assinar pela Google Play'}
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={() => void handleRestore()}
            className="min-h-[40px] w-full text-xs font-semibold text-brand-ink underline-offset-4 hover:underline disabled:opacity-60"
          >
            Restaurar assinatura
          </button>
        </div>
      </div>
    </div>
  );
}
