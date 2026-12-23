import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Crown,
  Droplets,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { QuotaUpdatePayload } from '../services/aiAnalyzer';
import type { QuotaStatus } from '../services/billing';
import { generateDailyMealPlan } from '../services/mealPlanner';
import { isCloudConfigured } from '../services/supabaseClient';
import type {
  AiConfig,
  DailyGoals,
  DailyMealPlan,
  MealPlanOption,
  MealPlanSection,
  MealType,
  OnboardingProfile,
  UserProfile,
} from '../types/nutrition';
import {
  formatPtBrNumber,
  inferFoodUnit,
  resolveHouseholdMeasure,
  sumMacros,
} from '../utils/nutrition';
import {
  DIET_TYPE_LABELS,
  buildHealthPrecautions,
  buildPersonalizedMotivationText,
} from '../utils/onboarding';

interface MealPlanViewProps {
  goals: DailyGoals;
  profile: UserProfile;
  onboarding: OnboardingProfile;
  aiConfig: AiConfig;
  byokApiKey: string;
  accessToken?: string;
  isPro?: boolean;
  isLifetimePro?: boolean;
  isResettingQuota?: boolean;
  onResetQuota?: () => Promise<void>;
  quota?: QuotaStatus;
  onQuotaUpdated?: (quota: QuotaUpdatePayload) => void;
  onQuotaExceeded?: (reason: string) => void;
  onOpenPaywall?: (reason?: string) => void;
  onEditOnboarding: () => void;
  mealPlan: DailyMealPlan | null;
  onSaveMealPlan: (plan: DailyMealPlan) => void;
  onLogPlannedMeal: (section: MealPlanSection, tipo: MealType) => void;
}

const SECTION_TO_MEAL_TYPE: Partial<Record<MealPlanSection['id'], MealType>> = {
  cafe_da_manha: 'cafe_da_manha',
  lanche_manha: 'lanche',
  almoco: 'almoco',
  lanche_tarde: 'lanche',
  lanche: 'lanche',
  jantar: 'jantar',
  ceia: 'lanche',
};

const GENERATION_STEPS = [
  'Lendo seu perfil e preferências',
  'Calculando metas e medidas caseiras',
  'Aplicando alergias e precauções',
  'Montando as 6 refeições com 4 opções',
];

function getSectionOptions(section: MealPlanSection): MealPlanOption[] {
  if (section.opcoes && section.opcoes.length > 0) return section.opcoes;
  return [
    {
      id: `${section.id}-opt-1`,
      titulo: 'Opção 1',
      dica: section.dica,
      itens: section.itens,
      totais: section.totais,
    },
  ];
}

export function MealPlanView({
  goals,
  profile,
  onboarding,
  aiConfig,
  byokApiKey,
  accessToken,
  isPro = false,
  isLifetimePro = false,
  isResettingQuota = false,
  onResetQuota,
  quota,
  onQuotaUpdated,
  onQuotaExceeded,
  onOpenPaywall,
  onEditOnboarding,
  mealPlan,
  onSaveMealPlan,
  onLogPlannedMeal,
}: MealPlanViewProps) {
  const [preferences, setPreferences] = useState<string>(
    mealPlan?.preferences ?? onboarding.preferenciasExtras ?? ''
  );
  const [showExtraInput, setShowExtraInput] = useState(false);
  const [variationIndex, setVariationIndex] = useState<number>(0);
  const [isGenerating, setIsGenerating] = useState(false);
  const [genStep, setGenStep] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loggedKey, setLoggedKey] = useState<string | null>(null);

  const [selectedOptionBySlot, setSelectedOptionBySlot] = useState<Record<string, number>>({});
  const [skippedSlots, setSkippedSlots] = useState<Record<string, boolean>>({});
  const [expandedSlots, setExpandedSlots] = useState<Record<string, boolean>>({
    cafe_da_manha: true,
  });
  const [openSubsByOption, setOpenSubsByOption] = useState<Record<string, boolean>>({});

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!mealPlan?.id) return;
    setSelectedOptionBySlot({});
    setSkippedSlots({});
    setOpenSubsByOption({});
    setExpandedSlots({ cafe_da_manha: true });
  }, [mealPlan?.id]);

  useEffect(() => {
    if (!isGenerating) {
      setGenStep(0);
      return;
    }
    const timer = setInterval(() => {
      setGenStep((prev) => Math.min(GENERATION_STEPS.length - 1, prev + 1));
    }, 3500);
    return () => clearInterval(timer);
  }, [isGenerating]);

  const handleGenerate = async (nextVariation = variationIndex) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsGenerating(true);
    setGenStep(0);
    setErrorMessage(null);
    setLoggedKey(null);

    const result = await generateDailyMealPlan({
      goals,
      profile,
      includeSnack: true,
      preferences,
      aiConfig: isCloudConfigured && accessToken ? { ...aiConfig, mode: 'cloud' } : aiConfig,
      byokApiKey,
      accessToken,
      onboarding,
      variationIndex: nextVariation,
      signal: controller.signal,
    });

    if (controller.signal.aborted) return;

    setIsGenerating(false);
    if (!result.ok) {
      if (result.quota && onQuotaUpdated) {
        onQuotaUpdated(result.quota);
      }
      if ((result.code === 'QUOTA_EXCEEDED' || result.code === 'PRO_REQUIRED') && onQuotaExceeded) {
        onQuotaExceeded(result.error);
      }
      setErrorMessage(result.error);
      return;
    }

    if (result.quota && onQuotaUpdated) {
      onQuotaUpdated(result.quota);
    }
    onSaveMealPlan(result.plan);
    setVariationIndex(nextVariation + 1);
  };

  const handleLogOption = (section: MealPlanSection, option: MealPlanOption, optionIdx: number) => {
    const tipo = SECTION_TO_MEAL_TYPE[section.id];
    if (!tipo) return;
    const resolvedSection: MealPlanSection = {
      ...section,
      titulo:
        getSectionOptions(section).length > 1
          ? `${section.titulo} (${option.titulo})`
          : section.titulo,
      dica: option.dica ?? section.dica,
      itens: option.itens,
      totais: option.totais,
    };
    onLogPlannedMeal(resolvedSection, tipo);
    const key = `${section.id}-${optionIdx}`;
    setLoggedKey(key);
    setTimeout(() => {
      setLoggedKey((current) => (current === key ? null : current));
    }, 2500);
  };

  const toggleExpanded = (slotId: string) => {
    setExpandedSlots((prev) => ({ ...prev, [slotId]: !prev[slotId] }));
  };

  const toggleSkipped = (slotId: string) => {
    setSkippedSlots((prev) => ({ ...prev, [slotId]: !prev[slotId] }));
  };

  const toggleSubs = (optionId: string) => {
    setOpenSubsByOption((prev) => ({ ...prev, [optionId]: !prev[optionId] }));
  };

  const mainSections = useMemo(
    () => (mealPlan?.secoes ?? []).filter((s) => s.id !== 'refeicao_livre'),
    [mealPlan]
  );

  const allExpanded =
    mainSections.length > 0 && mainSections.every((s) => Boolean(expandedSlots[s.id]));

  const toggleExpandAll = () => {
    if (allExpanded) {
      setExpandedSlots({});
    } else {
      const next: Record<string, boolean> = {};
      for (const s of mainSections) next[s.id] = true;
      setExpandedSlots(next);
    }
  };

  const dynamicTotals = useMemo(() => {
    if (!mealPlan) return null;
    const activeItems = mainSections
      .filter((s) => !skippedSlots[s.id])
      .flatMap((s) => {
        const opts = getSectionOptions(s);
        const idx = Math.min(opts.length - 1, selectedOptionBySlot[s.id] ?? 0);
        return opts[idx].itens;
      });
    return sumMacros(activeItems);
  }, [mealPlan, mainSections, skippedSlots, selectedOptionBySlot]);

  const activeMealsCount = useMemo(
    () => mainSections.filter((s) => !skippedSlots[s.id]).length,
    [mainSections, skippedSlots]
  );

  const combinedPrecautions = useMemo(() => {
    const local = buildHealthPrecautions(onboarding).map((p) => ({
      key: `local-${p.titulo}`,
      titulo: p.titulo,
      texto: p.texto,
    }));
    const seen = new Set(local.map((l) => `${l.titulo}: ${l.texto}`.toLowerCase()));
    const extras: Array<{ key: string; titulo?: string; texto: string }> = [];
    for (const p of mealPlan?.precaucoes ?? []) {
      const clean = p.trim();
      if (!clean) continue;
      if (seen.has(clean.toLowerCase())) continue;
      if (local.some((l) => clean.toLowerCase().startsWith(l.titulo.toLowerCase()))) continue;
      seen.add(clean.toLowerCase());
      extras.push({ key: `ai-${extras.length}`, texto: clean });
    }
    return [...local, ...extras];
  }, [onboarding, mealPlan?.precaucoes]);

  const dietLabel = DIET_TYPE_LABELS[mealPlan?.tipoDieta ?? onboarding.tipoDieta ?? 'onivora'].label;
  const usingCloudAi = isCloudConfigured && Boolean(accessToken);
  const mealPlanLockedForFree = usingCloudAi && !isPro;

  return (
    <div className="max-w-3xl space-y-6">
      <header className="space-y-2 border-b border-hairline pb-4">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="font-serif text-[30px] font-medium leading-tight tracking-tight text-ink sm:text-[34px]">
            Cardápio
          </h1>
          <button
            type="button"
            onClick={onEditOnboarding}
            className="shrink-0 text-xs font-semibold text-brand-ink underline-offset-4 hover:underline"
          >
            Atualizar perfil
          </button>
        </div>
        <p className="text-xs text-ink-secondary">
          Meta{' '}
          <strong className="font-mono text-ink tabular-nums">
            {formatPtBrNumber(goals.kcal, 0)} kcal
          </strong>{' '}
          · Dieta <strong className="text-ink">{dietLabel}</strong> ·{' '}
          <span className="inline-flex items-center gap-1 text-ink">
            <Droplets className="h-3 w-3 text-water" aria-hidden="true" />
            {formatPtBrNumber(goals.aguaMl / 1000, 1)} L/dia
          </span>
        </p>
        <p className="text-xs leading-relaxed text-ink-secondary">
          {buildPersonalizedMotivationText(onboarding, profile)}
        </p>
      </header>

      {combinedPrecautions.length > 0 && (
        <section
          aria-label="Precauções de saúde e segurança alimentar"
          className="space-y-1.5 border-l-2 border-warn-border bg-warn-bg px-3.5 py-2.5 text-warn-text"
        >
          <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em]">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Precauções
          </p>
          <ul className="space-y-1 text-xs leading-snug">
            {combinedPrecautions.map((item) => (
              <li key={item.key}>
                {item.titulo ? (
                  <>
                    <strong>{item.titulo}:</strong> {item.texto}
                  </>
                ) : (
                  item.texto
                )}
              </li>
            ))}
          </ul>
          <p className="text-[11px] opacity-85">
            Orientação educativa — não substitui médico ou nutricionista (CRN).
          </p>
        </section>
      )}

      {mealPlanLockedForFree ? (
        <section
          aria-labelledby="titulo-cardapio-pro"
          className="space-y-4 rounded-[14px] border border-brand bg-elevated p-5"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full border border-brand bg-brand-tint px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-brand-ink">
            <Crown className="h-3.5 w-3.5" aria-hidden="true" />
            Exclusivo FITOOD Pro
          </span>
          <div className="space-y-1.5">
            <h2 id="titulo-cardapio-pro" className="font-serif text-2xl font-medium text-ink">
              Cardápio completo com IA
            </h2>
            <p className="text-sm text-ink-secondary">
              6 refeições com 4 opções em medidas caseiras (sem precisar de balança), respeitando
              sua dieta, alergias e gostos.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onOpenPaywall?.('O Cardápio Personalizado com IA é exclusivo do FITOOD Pro.')
            }
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[10px] bg-brand px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover"
          >
            <Crown className="h-4 w-4" aria-hidden="true" />
            Desbloquear Cardápio com FITOOD Pro
          </button>
        </section>
      ) : (
        <>
          <section aria-label="Ações do cardápio" className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => void handleGenerate(variationIndex)}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[10px] bg-brand px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Criando menu...
                  </>
                ) : mealPlan ? (
                  <>
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Gerar novo cardápio
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    Gerar cardápio completo
                  </>
                )}
              </button>

              {isGenerating ? (
                <button
                  type="button"
                  onClick={() => {
                    abortRef.current?.abort();
                    setIsGenerating(false);
                  }}
                  className="min-h-[46px] rounded-[10px] border border-hairline bg-elevated px-4 text-xs font-semibold text-ink-secondary hover:text-ink"
                >
                  Cancelar
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowExtraInput((v) => !v)}
                  className="inline-flex min-h-[42px] items-center gap-1 rounded-[10px] border border-hairline bg-elevated px-3.5 text-xs font-medium text-ink-secondary hover:text-ink"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {showExtraInput ? 'Ocultar pedido' : 'Pedido extra'}
                </button>
              )}
            </div>

            {showExtraInput && (
              <div>
                <label htmlFor="pref-cardapio" className="sr-only">
                  Pedido extra para hoje
                </label>
                <input
                  id="pref-cardapio"
                  type="text"
                  maxLength={160}
                  value={preferences}
                  onChange={(e) => setPreferences(e.target.value)}
                  placeholder="Ex.: mais prático hoje, jantar bem leve..."
                  className="min-h-[42px] w-full rounded-[10px] border border-hairline bg-elevated px-3 text-sm text-ink placeholder:text-ink-secondary/70"
                />
              </div>
            )}

            {usingCloudAi && quota ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono text-[11px] text-ink-secondary tabular-nums">
                  {quota.plansRemaining} de {quota.plansLimit} cardápios restantes hoje
                </span>
                {isLifetimePro && onResetQuota && quota.plansUsed > 0 && (
                  <button
                    type="button"
                    disabled={isResettingQuota}
                    onClick={() => void onResetQuota()}
                    className="inline-flex min-h-[28px] items-center gap-1 rounded-[6px] border border-brand bg-brand-tint px-2 text-[11px] font-semibold text-brand-ink hover:bg-well disabled:opacity-55"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Resetar limite
                  </button>
                )}
              </div>
            ) : aiConfig.mode === 'mock' ? (
              <p className="text-[11px] text-ink-secondary">
                Modo local (Tabela TACO) · medidas caseiras automáticas para facilitar sem balança.
              </p>
            ) : null}
          </section>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 border-l-2 border-danger bg-danger-soft px-4 py-3 text-sm text-danger"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>{errorMessage}</p>
            </div>
          )}

          {isGenerating && (
            <section
              aria-live="polite"
              aria-label="Criando seu menu"
              className="space-y-3 rounded-[14px] border border-hairline bg-elevated p-5"
            >
              <h2 className="font-serif text-xl font-medium text-ink">Criando seu menu</h2>
              <ol className="space-y-2">
                {GENERATION_STEPS.map((label, idx) => {
                  const done = idx < genStep;
                  const active = idx === genStep;
                  return (
                    <li
                      key={label}
                      className={`flex items-center gap-2.5 text-xs ${
                        done
                          ? 'font-medium text-brand-ink'
                          : active
                            ? 'font-semibold text-ink'
                            : 'text-ink-secondary/70'
                      }`}
                    >
                      {done ? (
                        <Check className="h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" />
                      ) : active ? (
                        <Loader2
                          className="h-4 w-4 shrink-0 animate-spin text-brand-ink"
                          aria-hidden="true"
                        />
                      ) : (
                        <span
                          className="h-4 w-4 shrink-0 rounded-full border border-hairline"
                          aria-hidden="true"
                        />
                      )}
                      <span>{label}</span>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}

          {!mealPlan && !isGenerating ? (
            <div className="border-t border-hairline py-8">
              <p className="font-serif text-xl font-medium text-ink">Nenhum cardápio ainda</p>
              <p className="mt-1 max-w-[46ch] text-sm text-ink-secondary">
                Toque em <strong>Gerar cardápio completo</strong> para receber 6 refeições com 4
                opções e medidas caseiras fáceis de seguir.
              </p>
            </div>
          ) : mealPlan && dynamicTotals ? (
            <div className="space-y-5">
              <section
                aria-label="Total planejado do cardápio"
                className="rounded-[14px] bg-hero p-4 text-ink-hero sm:p-5"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-2">
                    <span className="font-serif text-[34px] font-medium leading-none tracking-tight tabular-nums">
                      {formatPtBrNumber(dynamicTotals.kcal, 0)}
                    </span>
                    <span className="font-mono text-xs text-ink-hero-muted tabular-nums">
                      / {formatPtBrNumber(goals.kcal, 0)} kcal
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-ink-hero-muted tabular-nums">
                    {activeMealsCount}/{mainSections.length} refeições
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-white/15 pt-3 font-mono text-xs tabular-nums">
                  <span>Carb {formatPtBrNumber(dynamicTotals.carboidratos_g, 0)}g</span>
                  <span className="text-[#A2DFBB]">
                    Prot {formatPtBrNumber(dynamicTotals.proteinas_g, 0)}g
                  </span>
                  <span>Gord {formatPtBrNumber(dynamicTotals.gorduras_g, 0)}g</span>
                  {dynamicTotals.fibras_g > 0 && (
                    <span>Fibr {formatPtBrNumber(dynamicTotals.fibras_g, 0)}g</span>
                  )}
                </div>
              </section>

              <div className="flex items-center justify-between gap-2 px-0.5 text-xs">
                <span className="text-ink-secondary">
                  Toque em uma refeição para ver opções e medidas.
                </span>
                {mainSections.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleExpandAll}
                    className="shrink-0 font-semibold text-brand-ink underline-offset-4 hover:underline"
                  >
                    {allExpanded ? 'Recolher' : 'Expandir todas'}
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {mealPlan.secoes.map((section) => {
                  const isFreeMeal = section.id === 'refeicao_livre';
                  const isSkipped = Boolean(skippedSlots[section.id]);
                  const isExpanded = isFreeMeal || Boolean(expandedSlots[section.id]);
                  const options = isFreeMeal ? [] : getSectionOptions(section);
                  const activeOptionIdx =
                    options.length > 0
                      ? Math.min(options.length - 1, selectedOptionBySlot[section.id] ?? 0)
                      : 0;
                  const activeOption = options[activeOptionIdx];
                  const isLogged = loggedKey === `${section.id}-${activeOptionIdx}`;
                  const subsOpen = activeOption ? Boolean(openSubsByOption[activeOption.id]) : false;

                  return (
                    <section
                      key={section.id}
                      aria-labelledby={`secao-${section.id}`}
                      className={`overflow-hidden rounded-[12px] border bg-elevated transition-colors ${
                        isSkipped ? 'border-hairline/60 opacity-70' : 'border-hairline'
                      }`}
                    >
                      {isFreeMeal ? (
                        <div className="flex items-baseline justify-between gap-2 px-4 py-3.5">
                          <div>
                            <h2
                              id={`secao-${section.id}`}
                              className="font-serif text-lg font-medium text-ink"
                            >
                              {section.titulo}
                            </h2>
                            <p className="text-xs text-ink-secondary">
                              Opções leves para qualquer hora do dia
                            </p>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => toggleExpanded(section.id)}
                          className="flex min-h-[58px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-well/50"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-baseline gap-2">
                              <h2
                                id={`secao-${section.id}`}
                                className={`font-serif text-[19px] font-medium ${
                                  isSkipped ? 'line-through text-ink-secondary' : 'text-ink'
                                }`}
                              >
                                {section.titulo}
                              </h2>
                              {section.horarioSugerido && (
                                <span className="font-mono text-[11px] text-ink-secondary tabular-nums">
                                  {section.horarioSugerido}
                                </span>
                              )}
                              {isSkipped && (
                                <span className="rounded-full bg-well px-2 py-0.5 font-mono text-[10px] uppercase text-ink-secondary">
                                  Pulada hoje
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            {!isSkipped && activeOption && (
                              <span className="font-mono text-xs font-medium text-ink tabular-nums">
                                ~{formatPtBrNumber(activeOption.totais.kcal, 0)} kcal
                              </span>
                            )}
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
                            )}
                          </div>
                        </button>
                      )}

                      {isExpanded && (
                        <div className="space-y-3.5 border-t border-hairline px-4 py-3.5">
                          {isFreeMeal ? (
                            <ul className="divide-y divide-hairline/70">
                              {section.itens.map((item) => {
                                const unit = item.unidade ?? inferFoodUnit(item.nome);
                                const measure = resolveHouseholdMeasure(item);
                                return (
                                  <li
                                    key={item.id}
                                    className="flex items-start justify-between gap-3 py-2 text-sm"
                                  >
                                    <div className="min-w-0 flex-1">
                                      <p className="font-medium text-ink">{item.nome}</p>
                                      <p className="text-xs text-brand-ink">
                                        {measure}{' '}
                                        <span className="font-mono text-[11px] text-ink-secondary tabular-nums">
                                          · {formatPtBrNumber(item.gramas_estimadas, 0)} {unit}
                                        </span>
                                      </p>
                                    </div>
                                    <span className="shrink-0 font-mono text-xs text-ink-secondary tabular-nums">
                                      {formatPtBrNumber(item.kcal, 0)} kcal
                                    </span>
                                  </li>
                                );
                              })}
                            </ul>
                          ) : activeOption ? (
                            <>
                              {options.length > 1 && (
                                <div
                                  role="tablist"
                                  aria-label={`Opções para ${section.titulo}`}
                                  className="flex flex-wrap gap-1.5"
                                >
                                  {options.map((opt, idx) => {
                                    const selected = idx === activeOptionIdx;
                                    return (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={selected}
                                        onClick={() =>
                                          setSelectedOptionBySlot((prev) => ({
                                            ...prev,
                                            [section.id]: idx,
                                          }))
                                        }
                                        className={`min-h-[34px] rounded-full border px-3 text-xs font-semibold transition-colors ${
                                          selected
                                            ? 'border-brand bg-brand text-white'
                                            : 'border-hairline bg-paper text-ink-secondary hover:text-ink'
                                        }`}
                                      >
                                        {opt.titulo}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}

                              <ul className="divide-y divide-hairline/70">
                                {activeOption.itens.map((item) => {
                                  const unit = item.unidade ?? inferFoodUnit(item.nome);
                                  const measure = resolveHouseholdMeasure(item);
                                  return (
                                    <li
                                      key={item.id}
                                      className="flex items-start justify-between gap-3 py-2.5 text-sm"
                                    >
                                      <div className="min-w-0 flex-1">
                                        <p className="font-medium text-ink">{item.nome}</p>
                                        <p className="mt-0.5 text-xs font-medium text-brand-ink">
                                          {measure}{' '}
                                          <span className="font-mono text-[11px] font-normal text-ink-secondary tabular-nums">
                                            · {formatPtBrNumber(item.gramas_estimadas, 0)} {unit}
                                          </span>
                                        </p>
                                      </div>
                                      <span className="shrink-0 font-mono text-xs text-ink-secondary tabular-nums">
                                        {formatPtBrNumber(item.kcal, 0)} kcal
                                      </span>
                                    </li>
                                  );
                                })}
                              </ul>

                              {activeOption.dica && (
                                <p className="text-xs text-ink-secondary">{activeOption.dica}</p>
                              )}

                              {activeOption.substituicoes && activeOption.substituicoes.length > 0 && (
                                <div>
                                  <button
                                    type="button"
                                    aria-expanded={subsOpen}
                                    onClick={() => toggleSubs(activeOption.id)}
                                    className="inline-flex min-h-[32px] items-center gap-1 text-xs font-semibold text-ink-secondary underline-offset-4 hover:text-ink hover:underline"
                                  >
                                    {subsOpen
                                      ? 'Ocultar substituições'
                                      : `Ver substituições (${activeOption.substituicoes.length})`}
                                    {subsOpen ? (
                                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                                    ) : (
                                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                                    )}
                                  </button>
                                  {subsOpen && (
                                    <ul className="mt-2 space-y-1 rounded-[10px] border border-hairline bg-paper px-3 py-2.5 text-xs text-ink-secondary">
                                      {activeOption.substituicoes.map((sub, sIdx) => (
                                        <li
                                          key={`${activeOption.id}-sub-${sIdx}`}
                                          className="flex items-start gap-1.5"
                                        >
                                          <ArrowRight
                                            className="mt-0.5 h-3 w-3 shrink-0 text-brand-ink"
                                            aria-hidden="true"
                                          />
                                          <span>{sub}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              )}

                              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline/70 pt-3">
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums">
                                  <span className="text-macro-carb">
                                    C {formatPtBrNumber(activeOption.totais.carboidratos_g, 0)}g
                                  </span>
                                  <span className="text-macro-protein">
                                    P {formatPtBrNumber(activeOption.totais.proteinas_g, 0)}g
                                  </span>
                                  <span className="text-macro-fat">
                                    G {formatPtBrNumber(activeOption.totais.gorduras_g, 0)}g
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => toggleSkipped(section.id)}
                                    className="min-h-[36px] rounded-[8px] border border-hairline bg-paper px-2.5 text-[11px] font-medium text-ink-secondary hover:text-ink"
                                  >
                                    {isSkipped ? 'Reativar refeição' : 'Pular hoje'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSkipped}
                                    onClick={() =>
                                      handleLogOption(section, activeOption, activeOptionIdx)
                                    }
                                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] border px-3 text-xs font-semibold transition-colors disabled:opacity-45 ${
                                      isLogged
                                        ? 'border-brand bg-brand-tint text-brand-ink'
                                        : 'border-brand bg-brand text-white hover:bg-brand-hover'
                                    }`}
                                  >
                                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                    {isLogged
                                      ? 'Registrado'
                                      : options.length > 1
                                        ? `Registrar ${activeOption.titulo} no diário`
                                        : 'Registrar no diário'}
                                  </button>
                                </div>
                              </div>
                            </>
                          ) : null}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
