import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Crown,
  Dumbbell,
  Flame,
  ShieldAlert,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { SUBSCRIPTION_PLANS } from '../services/billing';
import type {
  CookingStyle,
  DailyGoals,
  DietType,
  ExerciseIntensity,
  FoodAllergy,
  FoodIntolerance,
  GoalObjective,
  HealthCondition,
  MotivationId,
  OnboardingProfile,
  Sex,
  TrainingPlace,
  TrainingTime,
  UserProfile,
} from '../types/nutrition';
import {
  OBJECTIVE_LABELS,
  calculateImc,
  calculateMifflinStJeor,
  clampNumber,
  formatPtBrNumber,
} from '../utils/nutrition';
import {
  ALLERGY_LABELS,
  COOKING_STYLE_LABELS,
  DIET_TYPE_LABELS,
  EXERCISE_INTENSITY_LABELS,
  HEALTH_CONDITION_LABELS,
  INTOLERANCE_LABELS,
  MOTIVATION_LABELS,
  QUICK_DISLIKED_FOODS,
  QUICK_LIKED_FOODS,
  TRAINING_PLACE_LABELS,
  TRAINING_TIME_LABELS,
  buildDietAndRestrictionsSummary,
  buildHealthPrecautions,
  buildPersonalizedMotivationText,
  buildTrainingSummaryLabel,
  deriveLegacyRestrictions,
  derivePersonaFromFrequency,
  mapOnboardingToActivityLevel,
} from '../utils/onboarding';

const TOTAL_STEPS = 9;

interface OnboardingNumericInputProps {
  id: string;
  label: string;
  value: number | undefined;
  min: number;
  max: number;
  integer?: boolean;
  optional?: boolean;
  placeholder?: string;
  onCommit: (next: number | undefined) => void;
}

function OnboardingNumericInput({
  id,
  label,
  value,
  min,
  max,
  integer = false,
  optional = false,
  placeholder,
  onCommit,
}: OnboardingNumericInputProps) {
  const [draft, setDraft] = useState(value !== undefined ? String(value) : '');
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(value !== undefined ? String(value) : '');
    }
  }, [value, focused]);

  const handleChange = (raw: string) => {
    const allowed = integer ? /^[0-9]*$/ : /^[0-9]*[.,]?[0-9]*$/;
    if (!allowed.test(raw)) return;
    setDraft(raw);
    if (raw.trim() === '') {
      if (optional) onCommit(undefined);
      return;
    }
    const parsed = Number(raw.replace(',', '.'));
    if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
      onCommit(integer ? Math.round(parsed) : parsed);
    }
  };

  const handleBlur = () => {
    setFocused(false);
    if (draft.trim() === '') {
      if (optional) {
        onCommit(undefined);
        setDraft('');
      } else {
        setDraft(value !== undefined ? String(value) : '');
      }
      return;
    }
    const parsed = Number(draft.replace(',', '.'));
    if (!Number.isFinite(parsed)) {
      setDraft(value !== undefined ? String(value) : '');
      return;
    }
    const clamped = clampNumber(integer ? Math.round(parsed) : parsed, min, max);
    onCommit(clamped);
    setDraft(String(clamped));
  };

  return (
    <div>
      <label htmlFor={id} className="editorial-label mb-1.5 block">
        {label}
      </label>
      <input
        id={id}
        type="text"
        inputMode={integer ? 'numeric' : 'decimal'}
        value={draft}
        placeholder={placeholder}
        onFocus={() => setFocused(true)}
        onChange={(e) => handleChange(e.target.value)}
        onBlur={handleBlur}
        className="min-h-[46px] w-full rounded-[10px] border border-hairline bg-elevated px-3.5 font-mono text-sm text-ink tabular-nums placeholder:text-ink-secondary/60"
      />
    </div>
  );
}

interface OnboardingViewProps {
  initialProfile: UserProfile;
  initialOnboarding: OnboardingProfile;
  isEditingExisting?: boolean;
  isCloudMode?: boolean;
  isPro?: boolean;
  onComplete: (result: {
    profile: UserProfile;
    goals: DailyGoals;
    onboarding: OnboardingProfile;
    generateMealPlan: boolean;
  }) => void;
  onSkipReturning: () => void;
  onCancelEdit?: () => void;
  onOpenPaywall: () => void;
}

const DAY_OPTIONS = [
  { value: 0, label: 'Sedentário', detail: 'Não pratico atividade física' },
  { value: 2, label: '1–2 vezes', detail: 'Por semana' },
  { value: 4, label: '3–4 vezes', detail: 'Por semana' },
  { value: 6, label: '5–6 vezes', detail: 'Por semana' },
  { value: 7, label: 'Diariamente', detail: 'Todos os dias' },
];

function toggleCommaItem(current: string, item: string): string {
  const parts = current
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const lower = item.toLowerCase();
  const existsIdx = parts.findIndex((p) => p.toLowerCase() === lower);
  if (existsIdx >= 0) {
    parts.splice(existsIdx, 1);
  } else {
    parts.push(item);
  }
  return parts.join(', ');
}

function hasCommaItem(current: string, item: string): boolean {
  const lower = item.toLowerCase();
  return current
    .split(',')
    .map((p) => p.trim().toLowerCase())
    .includes(lower);
}

export function OnboardingView({
  initialProfile,
  initialOnboarding,
  isEditingExisting = false,
  isCloudMode = false,
  isPro = false,
  onComplete,
  onSkipReturning,
  onCancelEdit,
  onOpenPaywall,
}: OnboardingViewProps) {
  const [step, setStep] = useState(1);
  const [profile, setProfile] = useState<UserProfile>(initialProfile);
  const [onboarding, setOnboarding] = useState<OnboardingProfile>(initialOnboarding);

  const computedActivity = mapOnboardingToActivityLevel(
    onboarding.perfilAtividade,
    onboarding.diasTreinoSemana,
    onboarding.intensidadeTreino
  );
  const effectiveProfile: UserProfile = {
    ...profile,
    atividade: computedActivity,
  };
  const mifflin = calculateMifflinStJeor(effectiveProfile);
  const imc = calculateImc(effectiveProfile.pesoKg, effectiveProfile.alturaCm, effectiveProfile.idade);
  const motivationSummary = buildPersonalizedMotivationText(onboarding, effectiveProfile);
  const trainingSummary = buildTrainingSummaryLabel(onboarding);
  const dietSummary = buildDietAndRestrictionsSummary(onboarding);
  const precautions = buildHealthPrecautions(onboarding);

  const toggleCondition = (item: HealthCondition) => {
    setOnboarding((prev) => {
      const exists = prev.doencas.includes(item);
      return {
        ...prev,
        possuiDoenca: true,
        doencas: exists ? prev.doencas.filter((d) => d !== item) : [...prev.doencas, item],
      };
    });
  };

  const toggleAllergy = (item: FoodAllergy) => {
    setOnboarding((prev) => {
      const exists = prev.alergias.includes(item);
      return {
        ...prev,
        alergias: exists ? prev.alergias.filter((a) => a !== item) : [...prev.alergias, item],
      };
    });
  };

  const toggleIntolerance = (item: FoodIntolerance) => {
    setOnboarding((prev) => {
      const exists = prev.intolerancias.includes(item);
      return {
        ...prev,
        intolerancias: exists
          ? prev.intolerancias.filter((i) => i !== item)
          : [...prev.intolerancias, item],
      };
    });
  };

  const handleSelectFrequency = (days: number) => {
    setOnboarding((prev) => {
      const nextIntensity: ExerciseIntensity =
        days === 0
          ? 'nao_se_aplica'
          : prev.intensidadeTreino === 'nao_se_aplica'
            ? 'moderada'
            : prev.intensidadeTreino;
      const nextPlace: TrainingPlace =
        days === 0 ? 'nao_treino' : prev.localTreino === 'nao_treino' ? 'academia' : prev.localTreino;
      return {
        ...prev,
        diasTreinoSemana: days,
        intensidadeTreino: nextIntensity,
        localTreino: nextPlace,
        perfilAtividade: derivePersonaFromFrequency(days, nextIntensity),
      };
    });
  };

  const handleSelectIntensity = (intensity: ExerciseIntensity) => {
    setOnboarding((prev) => ({
      ...prev,
      intensidadeTreino: intensity,
      perfilAtividade: derivePersonaFromFrequency(prev.diasTreinoSemana, intensity),
    }));
  };

  const handleFinish = (generateMealPlan: boolean) => {
    const finalOnboarding: OnboardingProfile = {
      ...onboarding,
      possuiDoenca:
        onboarding.possuiDoenca &&
        (onboarding.doencas.length > 0 || onboarding.doencasOutras.trim().length > 0),
      restricoes: deriveLegacyRestrictions(onboarding),
      preferenciasExtras: onboarding.alimentosDesejados.trim() || onboarding.preferenciasExtras,
      completed: true,
      completedAt: new Date().toISOString(),
    };
    const finalGoals: DailyGoals = {
      modo: 'automatico',
      ...mifflin.goals,
    };
    onComplete({
      profile: effectiveProfile,
      goals: finalGoals,
      onboarding: finalOnboarding,
      generateMealPlan,
    });
  };

  const progressPercent = Math.round((step / TOTAL_STEPS) * 100);

  return (
    <div className="min-h-dvh bg-paper text-ink">
      <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-5 pt-safe pb-safe">
        <header className="space-y-3 border-b border-hairline py-5">
          <div className="flex items-center justify-between gap-3">
            <p className="font-serif text-xl font-medium tracking-tight text-ink">FITOOD</p>
            <div className="flex items-center gap-3">
              <span className="font-mono text-[11px] text-ink-secondary tabular-nums">
                Etapa {step} de {TOTAL_STEPS} · {progressPercent}%
              </span>
              {isEditingExisting && onCancelEdit && (
                <button
                  type="button"
                  onClick={onCancelEdit}
                  className="text-xs font-medium text-ink-secondary underline-offset-4 hover:text-ink hover:underline"
                >
                  Fechar
                </button>
              )}
            </div>
          </div>

          <div
            role="progressbar"
            aria-label="Progresso do questionário"
            aria-valuemin={1}
            aria-valuemax={TOTAL_STEPS}
            aria-valuenow={step}
            className="h-1.5 w-full overflow-hidden rounded-full bg-well"
          >
            <div
              className="h-full rounded-full bg-brand transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </header>

        <main className="flex-1 py-7 space-y-6">
          {step === 1 && (
            <section aria-labelledby="ob-step-1" className="space-y-6">
              <div>
                <p className="editorial-label">Boas-vindas</p>
                <h1
                  id="ob-step-1"
                  className="mt-1.5 font-serif text-[32px] font-medium leading-tight text-ink"
                >
                  Vamos montar o seu plano
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                  Responda em cerca de 2 minutos sobre sua saúde, dieta, alergias e gostos para
                  receber um cardápio completo com 6 refeições e 4 opções em cada horário.
                </p>
              </div>

              <div className="space-y-2.5" role="radiogroup" aria-label="Você já usou o FITOOD antes?">
                <p className="editorial-label">Você já entrou no FITOOD antes?</p>
                <button
                  type="button"
                  role="radio"
                  aria-checked={!onboarding.returningUser}
                  onClick={() => setOnboarding((prev) => ({ ...prev, returningUser: false }))}
                  className={`flex min-h-[58px] w-full items-center justify-between gap-3 rounded-[12px] border px-4 py-3 text-left transition-colors ${
                    !onboarding.returningUser
                      ? 'border-brand bg-brand-tint'
                      : 'border-hairline bg-elevated hover:bg-well'
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-ink">É minha primeira vez aqui</p>
                    <p className="text-xs text-ink-secondary">
                      Quero responder o questionário e personalizar meu cardápio
                    </p>
                  </div>
                  {!onboarding.returningUser && (
                    <Check className="h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={onboarding.returningUser}
                  onClick={() => setOnboarding((prev) => ({ ...prev, returningUser: true }))}
                  className={`flex min-h-[58px] w-full items-center justify-between gap-3 rounded-[12px] border px-4 py-3 text-left transition-colors ${
                    onboarding.returningUser
                      ? 'border-brand bg-brand-tint'
                      : 'border-hairline bg-elevated hover:bg-well'
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-ink">Já usei antes</p>
                    <p className="text-xs text-ink-secondary">
                      Quero pular direto para o diário ou revisar meus dados
                    </p>
                  </div>
                  {onboarding.returningUser && (
                    <Check className="h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" />
                  )}
                </button>
              </div>

              <div>
                <label htmlFor="ob-nome" className="editorial-label mb-1.5 block">
                  Como podemos te chamar? (opcional)
                </label>
                <input
                  id="ob-nome"
                  type="text"
                  maxLength={40}
                  value={onboarding.nome}
                  onChange={(e) => setOnboarding((prev) => ({ ...prev, nome: e.target.value }))}
                  placeholder="Ex.: Vinícius, Ana..."
                  className="min-h-[46px] w-full rounded-[10px] border border-hairline bg-elevated px-3.5 text-sm text-ink placeholder:text-ink-secondary/60"
                />
              </div>

              {!isEditingExisting && onboarding.returningUser && (
                <button
                  type="button"
                  onClick={onSkipReturning}
                  className="text-xs font-semibold text-brand-ink underline underline-offset-4"
                >
                  Ir direto para o aplicativo agora
                </button>
              )}
            </section>
          )}

          {step === 2 && (
            <section aria-labelledby="ob-step-2" className="space-y-6">
              <div>
                <p className="editorial-label">Dados de saúde</p>
                <h1
                  id="ob-step-2"
                  className="mt-1.5 font-serif text-[30px] font-medium leading-tight text-ink"
                >
                  Qual é a sua idade, peso e altura?
                </h1>
                <p className="mt-1.5 text-sm text-ink-secondary">
                  Essas medidas calculam seu IMC (OMS), sua necessidade hídrica e sua meta
                  energética pela equação Mifflin-St Jeor.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="ob-sexo" className="editorial-label mb-1.5 block">
                    Sexo biológico
                  </label>
                  <select
                    id="ob-sexo"
                    value={profile.sexo}
                    onChange={(e) =>
                      setProfile((prev) => ({ ...prev, sexo: e.target.value as Sex }))
                    }
                    className="min-h-[46px] w-full rounded-[10px] border border-hairline bg-elevated px-3 text-sm text-ink"
                  >
                    <option value="feminino">Feminino</option>
                    <option value="masculino">Masculino</option>
                  </select>
                </div>

                <OnboardingNumericInput
                  id="ob-idade"
                  label="Idade (anos)"
                  value={profile.idade}
                  min={14}
                  max={110}
                  integer
                  onCommit={(val) => {
                    if (val !== undefined) setProfile((prev) => ({ ...prev, idade: val }));
                  }}
                />

                <OnboardingNumericInput
                  id="ob-peso"
                  label="Peso atual (kg)"
                  value={profile.pesoKg}
                  min={30}
                  max={300}
                  onCommit={(val) => {
                    if (val !== undefined) setProfile((prev) => ({ ...prev, pesoKg: val }));
                  }}
                />

                <OnboardingNumericInput
                  id="ob-altura"
                  label="Altura (cm)"
                  value={profile.alturaCm}
                  min={120}
                  max={230}
                  integer
                  onCommit={(val) => {
                    if (val !== undefined) setProfile((prev) => ({ ...prev, alturaCm: val }));
                  }}
                />
              </div>

              <OnboardingNumericInput
                id="ob-peso-meta"
                label="Peso meta (kg, opcional)"
                value={onboarding.pesoMetaKg}
                min={30}
                max={300}
                optional
                placeholder="Ex.: 75"
                onCommit={(val) => setOnboarding((prev) => ({ ...prev, pesoMetaKg: val }))}
              />

              <div className="flex items-center justify-between border-y border-hairline py-3.5 font-mono text-xs tabular-nums">
                <span className="text-ink-secondary">IMC estimado (OMS)</span>
                <span className="font-semibold text-ink">
                  {formatPtBrNumber(imc.imc, 1)} · {imc.label}
                </span>
              </div>
            </section>
          )}

          {step === 3 && (
            <section aria-labelledby="ob-step-3" className="space-y-6">
              <div>
                <p className="editorial-label">Sobre sua saúde</p>
                <h1
                  id="ob-step-3"
                  className="mt-1.5 font-serif text-[30px] font-medium leading-tight text-ink"
                >
                  Você possui alguma doença ou condição de saúde?
                </h1>
                <p className="mt-1.5 text-sm text-ink-secondary">
                  Informação opcional (LGPD Art. 11). Quando informada, sinalizamos{' '}
                  <strong>Precauções</strong> educativas no seu cardápio.
                </p>
              </div>

              <div
                className="grid grid-cols-2 gap-3"
                role="radiogroup"
                aria-label="Possui alguma doença ou condição de saúde?"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={!onboarding.possuiDoenca}
                  onClick={() =>
                    setOnboarding((prev) => ({
                      ...prev,
                      possuiDoenca: false,
                      doencas: [],
                      doencasOutras: '',
                    }))
                  }
                  className={`flex min-h-[54px] items-center justify-center gap-2 rounded-[12px] border text-sm font-semibold transition-colors ${
                    !onboarding.possuiDoenca
                      ? 'border-brand bg-brand-tint text-brand-ink'
                      : 'border-hairline bg-elevated text-ink hover:bg-well'
                  }`}
                >
                  {!onboarding.possuiDoenca && <Check className="h-4 w-4" aria-hidden="true" />}
                  Não
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={onboarding.possuiDoenca}
                  onClick={() => setOnboarding((prev) => ({ ...prev, possuiDoenca: true }))}
                  className={`flex min-h-[54px] items-center justify-center gap-2 rounded-[12px] border text-sm font-semibold transition-colors ${
                    onboarding.possuiDoenca
                      ? 'border-brand bg-brand-tint text-brand-ink'
                      : 'border-hairline bg-elevated text-ink hover:bg-well'
                  }`}
                >
                  {onboarding.possuiDoenca && <Check className="h-4 w-4" aria-hidden="true" />}
                  Sim
                </button>
              </div>

              {onboarding.possuiDoenca && (
                <div className="space-y-5">
                  <div className="space-y-2.5">
                    <p className="editorial-label">Selecione as que se aplicam</p>
                    <div className="flex flex-wrap gap-2">
                      {(Object.keys(HEALTH_CONDITION_LABELS) as HealthCondition[]).map((cond) => {
                        const active = onboarding.doencas.includes(cond);
                        return (
                          <button
                            key={cond}
                            type="button"
                            aria-pressed={active}
                            onClick={() => toggleCondition(cond)}
                            className={`min-h-[42px] rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                              active
                                ? 'border-brand bg-brand text-white'
                                : 'border-hairline bg-elevated text-ink hover:bg-well'
                            }`}
                          >
                            {HEALTH_CONDITION_LABELS[cond]}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="ob-doencas-outras" className="editorial-label mb-1.5 block">
                      Outras doenças ou condições (opcional)
                    </label>
                    <textarea
                      id="ob-doencas-outras"
                      rows={2}
                      maxLength={180}
                      value={onboarding.doencasOutras}
                      onChange={(e) =>
                        setOnboarding((prev) => ({ ...prev, doencasOutras: e.target.value }))
                      }
                      placeholder="Liste outras condições separadas por vírgula..."
                      className="w-full rounded-[10px] border border-hairline bg-elevated px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-secondary/60"
                    />
                  </div>

                  <div
                    role="note"
                    className="flex items-start gap-2.5 border-l-2 border-warn-border bg-warn-bg px-3.5 py-3 text-xs leading-relaxed text-warn-text"
                  >
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <p>
                      As precauções exibidas pelo FITOOD têm caráter{' '}
                      <strong>exclusivamente educativo</strong> e não substituem avaliação médica
                      ou acompanhamento com nutricionista (CRN).
                    </p>
                  </div>
                </div>
              )}
            </section>
          )}

          {step === 4 && (
            <section aria-labelledby="ob-step-4" className="space-y-6">
              <div>
                <p className="editorial-label">Objetivo e motivação</p>
                <h1
                  id="ob-step-4"
                  className="mt-1.5 font-serif text-[30px] font-medium leading-tight text-ink"
                >
                  O que te move hoje?
                </h1>
                <p className="mt-1.5 text-sm text-ink-secondary">
                  Usamos seu objetivo e sua motivação para calibrar as metas, as calorias por
                  refeição e as dicas do cardápio.
                </p>
              </div>

              <div className="space-y-2.5" role="radiogroup" aria-label="Objetivo principal">
                <p className="editorial-label">Objetivo principal</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {(Object.keys(OBJECTIVE_LABELS) as GoalObjective[]).map((obj) => {
                    const active = profile.objetivo === obj;
                    return (
                      <button
                        key={obj}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setProfile((prev) => ({ ...prev, objetivo: obj }))}
                        className={`rounded-[12px] border p-3.5 text-left transition-colors ${
                          active
                            ? 'border-brand bg-brand-tint'
                            : 'border-hairline bg-elevated hover:bg-well'
                        }`}
                      >
                        <p className="text-sm font-semibold text-ink">
                          {OBJECTIVE_LABELS[obj].label}
                        </p>
                        <p className="mt-0.5 text-[11px] text-ink-secondary">
                          {OBJECTIVE_LABELS[obj].detail}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5" role="radiogroup" aria-label="Motivação principal">
                <p className="editorial-label">Qual é a sua principal motivação?</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(Object.keys(MOTIVATION_LABELS) as MotivationId[]).map((motId) => {
                    const active = onboarding.motivacao === motId;
                    return (
                      <button
                        key={motId}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setOnboarding((prev) => ({ ...prev, motivacao: motId }))}
                        className={`rounded-[12px] border p-3.5 text-left transition-colors ${
                          active
                            ? 'border-brand bg-brand-tint'
                            : 'border-hairline bg-elevated hover:bg-well'
                        }`}
                      >
                        <p className="text-sm font-semibold text-ink">
                          {MOTIVATION_LABELS[motId].label}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-snug text-ink-secondary">
                          {MOTIVATION_LABELS[motId].detail}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="ob-motivacao-detalhe" className="editorial-label mb-1.5 block">
                  Conte com suas palavras (opcional)
                </label>
                <textarea
                  id="ob-motivacao-detalhe"
                  rows={2}
                  maxLength={180}
                  value={onboarding.motivacaoDetalhe}
                  onChange={(e) =>
                    setOnboarding((prev) => ({ ...prev, motivacaoDetalhe: e.target.value }))
                  }
                  placeholder="Ex.: voltar a correr 5 km, ganhar massa até o verão, ter mais disposição no trabalho..."
                  className="w-full rounded-[10px] border border-hairline bg-elevated px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-secondary/60"
                />
              </div>
            </section>
          )}

          {step === 5 && (
            <section aria-labelledby="ob-step-5" className="space-y-6">
              <div>
                <p className="editorial-label">Atividade física e treinos</p>
                <h1
                  id="ob-step-5"
                  className="mt-1.5 font-serif text-[30px] font-medium leading-tight text-ink"
                >
                  Como é a sua rotina de movimento?
                </h1>
                <p className="mt-1.5 text-sm text-ink-secondary">
                  Frequência e intensidade ajustam automaticamente o seu gasto calórico diário.
                </p>
              </div>

              <div className="space-y-2" role="radiogroup" aria-label="Frequência de atividade física">
                <p className="editorial-label">Quantas vezes por semana você pratica atividade física?</p>
                <div className="space-y-2">
                  {DAY_OPTIONS.map((opt) => {
                    const active = onboarding.diasTreinoSemana === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => handleSelectFrequency(opt.value)}
                        className={`flex min-h-[54px] w-full items-center justify-between gap-3 rounded-[12px] border px-4 py-2.5 text-left transition-colors ${
                          active
                            ? 'border-brand bg-brand-tint'
                            : 'border-hairline bg-elevated hover:bg-well'
                        }`}
                      >
                        <div>
                          <p className="text-sm font-semibold text-ink">{opt.label}</p>
                          <p className="text-[11px] text-ink-secondary">{opt.detail}</p>
                        </div>
                        {active && (
                          <Check className="h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2" role="radiogroup" aria-label="Nível de intensidade">
                <p className="editorial-label">Qual a intensidade do exercício que você executa?</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(Object.keys(EXERCISE_INTENSITY_LABELS) as ExerciseIntensity[]).map((lvl) => {
                    const active = onboarding.intensidadeTreino === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => handleSelectIntensity(lvl)}
                        className={`rounded-[12px] border p-3.5 text-left transition-colors ${
                          active
                            ? 'border-brand bg-brand-tint'
                            : 'border-hairline bg-elevated hover:bg-well'
                        }`}
                      >
                        <p className="text-sm font-semibold text-ink">
                          {EXERCISE_INTENSITY_LABELS[lvl].label}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-snug text-ink-secondary">
                          {EXERCISE_INTENSITY_LABELS[lvl].detail}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2" role="radiogroup" aria-label="Onde você treina">
                <p className="editorial-label">Onde você costuma treinar?</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(Object.keys(TRAINING_PLACE_LABELS) as TrainingPlace[]).map((place) => {
                    const active = onboarding.localTreino === place;
                    return (
                      <button
                        key={place}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() =>
                          setOnboarding((prev) => ({ ...prev, localTreino: place }))
                        }
                        className={`flex items-start gap-2.5 rounded-[12px] border p-3 text-left transition-colors ${
                          active
                            ? 'border-brand bg-brand-tint'
                            : 'border-hairline bg-elevated hover:bg-well'
                        }`}
                      >
                        <Dumbbell
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            active ? 'text-brand-ink' : 'text-ink-secondary'
                          }`}
                          aria-hidden="true"
                        />
                        <div>
                          <p className="text-sm font-semibold text-ink">
                            {TRAINING_PLACE_LABELS[place].label}
                          </p>
                          <p className="text-[11px] text-ink-secondary">
                            {TRAINING_PLACE_LABELS[place].detail}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {onboarding.localTreino !== 'nao_treino' && onboarding.diasTreinoSemana > 0 && (
                <div className="space-y-2" role="radiogroup" aria-label="Horário habitual de treino">
                  <p className="editorial-label">Horário habitual de treino</p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(Object.keys(TRAINING_TIME_LABELS) as TrainingTime[]).map((slot) => {
                      const active = onboarding.horarioTreino === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() =>
                            setOnboarding((prev) => ({ ...prev, horarioTreino: slot }))
                          }
                          className={`min-h-[42px] rounded-[10px] border px-2 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-brand bg-brand-tint text-brand-ink'
                              : 'border-hairline bg-elevated text-ink-secondary hover:text-ink'
                          }`}
                        >
                          {TRAINING_TIME_LABELS[slot]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}

          {step === 6 && (
            <section aria-labelledby="ob-step-6" className="space-y-6">
              <div>
                <p className="editorial-label">Tipo de dieta</p>
                <h1
                  id="ob-step-6"
                  className="mt-1.5 font-serif text-[30px] font-medium leading-tight text-ink"
                >
                  Qual tipo de dieta você segue?
                </h1>
                <p className="mt-1.5 text-sm text-ink-secondary">
                  Todas as 6 refeições e as 4 opções de cada horário serão montadas respeitando seu
                  estilo alimentar.
                </p>
              </div>

              <div className="space-y-2.5" role="radiogroup" aria-label="Tipo de dieta">
                {(Object.keys(DIET_TYPE_LABELS) as DietType[]).map((diet) => {
                  const active = onboarding.tipoDieta === diet;
                  return (
                    <button
                      key={diet}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setOnboarding((prev) => ({ ...prev, tipoDieta: diet }))}
                      className={`flex min-h-[60px] w-full items-center justify-between gap-3 rounded-[12px] border px-4 py-3 text-left transition-colors ${
                        active
                          ? 'border-brand bg-brand-tint'
                          : 'border-hairline bg-elevated hover:bg-well'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-semibold text-ink">
                          {DIET_TYPE_LABELS[diet].label}
                        </p>
                        <p className="text-xs text-ink-secondary">
                          {DIET_TYPE_LABELS[diet].detail}
                        </p>
                      </div>
                      {active && (
                        <Check className="h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {step === 7 && (
            <section aria-labelledby="ob-step-7" className="space-y-7">
              <div>
                <p className="editorial-label">Segurança alimentar</p>
                <h1
                  id="ob-step-7"
                  className="mt-1.5 font-serif text-[30px] font-medium leading-tight text-ink"
                >
                  Alergias e intolerâncias
                </h1>
                <p className="mt-1.5 text-sm text-ink-secondary">
                  Selecione tudo o que devemos excluir do seu cardápio e sinalizar nas precauções.
                </p>
              </div>

              <div className="space-y-3">
                <p className="editorial-label">Alergias alimentares</p>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(ALLERGY_LABELS) as FoodAllergy[]).map((allergy) => {
                    const active = onboarding.alergias.includes(allergy);
                    return (
                      <button
                        key={allergy}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleAllergy(allergy)}
                        className={`min-h-[42px] rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-brand bg-brand text-white'
                            : 'border-hairline bg-elevated text-ink hover:bg-well'
                        }`}
                      >
                        {ALLERGY_LABELS[allergy]}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    aria-pressed={onboarding.alergias.length === 0 && !onboarding.alergiasOutras.trim()}
                    onClick={() =>
                      setOnboarding((prev) => ({ ...prev, alergias: [], alergiasOutras: '' }))
                    }
                    className={`min-h-[42px] rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                      onboarding.alergias.length === 0 && !onboarding.alergiasOutras.trim()
                        ? 'border-brand bg-brand-tint text-brand-ink'
                        : 'border-hairline bg-elevated text-ink-secondary hover:bg-well'
                    }`}
                  >
                    Não tenho alergias
                  </button>
                </div>
                <input
                  id="ob-alergias-outras"
                  type="text"
                  maxLength={120}
                  value={onboarding.alergiasOutras}
                  onChange={(e) =>
                    setOnboarding((prev) => ({ ...prev, alergiasOutras: e.target.value }))
                  }
                  placeholder="Outras alergias (opcional, ex.: gergelim, kiwi)"
                  className="min-h-[44px] w-full rounded-[10px] border border-hairline bg-elevated px-3.5 text-sm text-ink placeholder:text-ink-secondary/60"
                />
              </div>

              <div className="space-y-3 border-t border-hairline pt-6">
                <p className="editorial-label">Intolerâncias alimentares</p>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(INTOLERANCE_LABELS) as FoodIntolerance[]).map((intol) => {
                    const active = onboarding.intolerancias.includes(intol);
                    return (
                      <button
                        key={intol}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleIntolerance(intol)}
                        className={`min-h-[42px] rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-brand bg-brand text-white'
                            : 'border-hairline bg-elevated text-ink hover:bg-well'
                        }`}
                      >
                        {INTOLERANCE_LABELS[intol]}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    aria-pressed={
                      onboarding.intolerancias.length === 0 && !onboarding.intoleranciasOutras.trim()
                    }
                    onClick={() =>
                      setOnboarding((prev) => ({
                        ...prev,
                        intolerancias: [],
                        intoleranciasOutras: '',
                      }))
                    }
                    className={`min-h-[42px] rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                      onboarding.intolerancias.length === 0 && !onboarding.intoleranciasOutras.trim()
                        ? 'border-brand bg-brand-tint text-brand-ink'
                        : 'border-hairline bg-elevated text-ink-secondary hover:bg-well'
                    }`}
                  >
                    Não tenho intolerâncias
                  </button>
                </div>
                <input
                  id="ob-intolerancias-outras"
                  type="text"
                  maxLength={120}
                  value={onboarding.intoleranciasOutras}
                  onChange={(e) =>
                    setOnboarding((prev) => ({ ...prev, intoleranciasOutras: e.target.value }))
                  }
                  placeholder="Outras intolerâncias (opcional, ex.: sorbitol, histamina)"
                  className="min-h-[44px] w-full rounded-[10px] border border-hairline bg-elevated px-3.5 text-sm text-ink placeholder:text-ink-secondary/60"
                />
              </div>
            </section>
          )}

          {step === 8 && (
            <section aria-labelledby="ob-step-8" className="space-y-6">
              <div>
                <p className="editorial-label">Seus gostos</p>
                <h1
                  id="ob-step-8"
                  className="mt-1.5 font-serif text-[30px] font-medium leading-tight text-ink"
                >
                  O que você gosta e evita?
                </h1>
                <p className="mt-1.5 text-sm text-ink-secondary">
                  O FITOOD sempre monta o <strong>cardápio completo com 6 refeições</strong> (a
                  cada ~3 horas) e 4 opções em cada uma — você decide se quer seguir ou pular
                  qualquer horário.
                </p>
              </div>

              <div className="space-y-2.5">
                <label htmlFor="ob-evitados" className="editorial-label block">
                  Aversões — alimentos que você não deseja
                </label>
                <textarea
                  id="ob-evitados"
                  rows={2}
                  maxLength={220}
                  value={onboarding.alimentosEvitados}
                  onChange={(e) =>
                    setOnboarding((prev) => ({ ...prev, alimentosEvitados: e.target.value }))
                  }
                  placeholder="Separados por vírgula (ex.: brócolis, berinjela, cebola)"
                  className="w-full rounded-[10px] border border-hairline bg-elevated px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-secondary/60"
                />
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_DISLIKED_FOODS.map((food) => {
                    const active = hasCommaItem(onboarding.alimentosEvitados, food);
                    return (
                      <button
                        key={food}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setOnboarding((prev) => ({
                            ...prev,
                            alimentosEvitados: toggleCommaItem(prev.alimentosEvitados, food),
                          }))
                        }
                        className={`min-h-[34px] rounded-full border px-3 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-danger bg-danger-soft text-danger'
                            : 'border-hairline bg-elevated text-ink-secondary hover:text-ink'
                        }`}
                      >
                        {food}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5 border-t border-hairline pt-5">
                <label htmlFor="ob-desejados" className="editorial-label block">
                  Preferências — alimentos que você gosta e quer incluir
                </label>
                <textarea
                  id="ob-desejados"
                  rows={2}
                  maxLength={220}
                  value={onboarding.alimentosDesejados}
                  onChange={(e) =>
                    setOnboarding((prev) => ({ ...prev, alimentosDesejados: e.target.value }))
                  }
                  placeholder="Separados por vírgula (ex.: frango, arroz integral, batata-doce, cuscuz)"
                  className="w-full rounded-[10px] border border-hairline bg-elevated px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-secondary/60"
                />
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_LIKED_FOODS.map((food) => {
                    const active = hasCommaItem(onboarding.alimentosDesejados, food);
                    return (
                      <button
                        key={food}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setOnboarding((prev) => ({
                            ...prev,
                            alimentosDesejados: toggleCommaItem(prev.alimentosDesejados, food),
                          }))
                        }
                        className={`min-h-[34px] rounded-full border px-3 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-brand bg-brand-tint text-brand-ink'
                            : 'border-hairline bg-elevated text-ink-secondary hover:text-ink'
                        }`}
                      >
                        {food}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5 border-t border-hairline pt-5" role="radiogroup" aria-label="Estilo na cozinha">
                <p className="editorial-label">Qual estilo combina com sua semana?</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {(Object.keys(COOKING_STYLE_LABELS) as CookingStyle[]).map((style) => {
                    const active = onboarding.estiloCozinha === style;
                    return (
                      <button
                        key={style}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() =>
                          setOnboarding((prev) => ({ ...prev, estiloCozinha: style }))
                        }
                        className={`rounded-[12px] border p-3 text-left transition-colors ${
                          active
                            ? 'border-brand bg-brand-tint'
                            : 'border-hairline bg-elevated hover:bg-well'
                        }`}
                      >
                        <p className="text-sm font-semibold text-ink">
                          {COOKING_STYLE_LABELS[style].label}
                        </p>
                        <p className="mt-0.5 text-[11px] text-ink-secondary">
                          {COOKING_STYLE_LABELS[style].detail}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {step === 9 && (
            <section aria-labelledby="ob-step-9" className="space-y-6">
              <div>
                <p className="editorial-label">Tudo pronto</p>
                <h1
                  id="ob-step-9"
                  className="mt-1.5 font-serif text-[32px] font-medium leading-tight text-ink"
                >
                  {onboarding.nome.trim()
                    ? `Seu plano está pronto, ${onboarding.nome.trim()}`
                    : 'Seu plano personalizado está pronto'}
                </h1>
              </div>

              <div className="rounded-[14px] bg-hero p-5 text-ink-hero space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-hero-muted">
                    <Flame className="h-3.5 w-3.5 text-[#A2DFBB]" aria-hidden="true" />
                    Meta diária calculada
                  </span>
                  <span className="font-mono text-[11px] text-ink-hero-muted">
                    IMC {formatPtBrNumber(imc.imc, 1)} · {imc.label}
                  </span>
                </div>

                <p className="font-serif text-[42px] font-medium leading-none tracking-tight tabular-nums">
                  {formatPtBrNumber(mifflin.targetKcal, 0)}{' '}
                  <span className="font-mono text-sm text-ink-hero-muted">kcal / dia</span>
                </p>

                <div className="grid grid-cols-4 gap-2 border-t border-white/15 pt-3.5 font-mono text-xs tabular-nums">
                  <div>
                    <p className="text-[10px] uppercase text-ink-hero-muted">Carb</p>
                    <p className="mt-0.5 font-semibold">{mifflin.goals.carboidratos_g}g</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-ink-hero-muted">Prot</p>
                    <p className="mt-0.5 font-semibold text-[#A2DFBB]">
                      {mifflin.goals.proteinas_g}g
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-ink-hero-muted">Gord</p>
                    <p className="mt-0.5 font-semibold">{mifflin.goals.gorduras_g}g</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-ink-hero-muted">Água</p>
                    <p className="mt-0.5 font-semibold">
                      {formatPtBrNumber(mifflin.goals.aguaMl / 1000, 1)} L
                    </p>
                  </div>
                </div>
              </div>

              {precautions.length > 0 && (
                <div
                  role="note"
                  aria-label="Precauções de saúde e segurança alimentar"
                  className="space-y-2.5 border-l-2 border-warn-border bg-warn-bg px-4 py-3.5 text-warn-text"
                >
                  <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.08em]">
                    <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                    Precauções identificadas
                  </p>
                  <ul className="space-y-1.5 text-xs leading-relaxed">
                    {precautions.map((p) => (
                      <li key={p.titulo}>
                        <strong>{p.titulo}:</strong> {p.texto}
                      </li>
                    ))}
                  </ul>
                  <p className="border-t border-warn-border/40 pt-2 text-[11px] opacity-90">
                    Aviso educativo: estas orientações não substituem avaliação médica ou de
                    nutricionista (CRN).
                  </p>
                </div>
              )}

              <div className="space-y-2 border-l-2 border-brand bg-brand-tint px-4 py-3.5">
                <p className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-brand-ink">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Seu perfil alimentar
                </p>
                <p className="text-sm leading-relaxed text-ink">{motivationSummary}</p>
                <p className="font-mono text-[11px] text-ink-secondary">{trainingSummary}</p>
                <p className="font-mono text-[11px] text-brand-ink">{dietSummary}</p>
                {onboarding.alimentosDesejados.trim() && (
                  <p className="text-xs text-ink-secondary">
                    <strong className="text-ink">Preferências:</strong>{' '}
                    {onboarding.alimentosDesejados.trim()}
                  </p>
                )}
                {onboarding.alimentosEvitados.trim() && (
                  <p className="text-xs text-ink-secondary">
                    <strong className="text-ink">Evitar:</strong>{' '}
                    {onboarding.alimentosEvitados.trim()}
                  </p>
                )}
              </div>

              {!isPro && (
                <div className="rounded-[12px] border border-hairline bg-elevated p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                      <Crown className="h-4 w-4 text-brand-ink" aria-hidden="true" />
                      FITOOD Pro (opcional)
                    </span>
                    <button
                      type="button"
                      onClick={onOpenPaywall}
                      className="text-xs font-semibold text-brand-ink underline underline-offset-4"
                    >
                      Ver detalhes
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-[8px] border border-brand bg-brand-tint p-2.5">
                      <p className="font-mono text-[10px] uppercase text-brand-ink">
                        {SUBSCRIPTION_PLANS.pro_annual.titulo}
                      </p>
                      <p className="mt-0.5 font-semibold text-ink">
                        {SUBSCRIPTION_PLANS.pro_annual.priceLabel}
                      </p>
                      <p className="text-[10px] text-ink-secondary">
                        {SUBSCRIPTION_PLANS.pro_annual.billingDetail}
                      </p>
                    </div>
                    <div className="rounded-[8px] border border-hairline bg-paper p-2.5">
                      <p className="font-mono text-[10px] uppercase text-ink-secondary">
                        {SUBSCRIPTION_PLANS.pro_quarterly.titulo}
                      </p>
                      <p className="mt-0.5 font-semibold text-ink">
                        {SUBSCRIPTION_PLANS.pro_quarterly.priceLabel}
                      </p>
                      <p className="text-[10px] text-ink-secondary">
                        {SUBSCRIPTION_PLANS.pro_quarterly.billingDetail}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-2.5 pt-1">
                {isCloudMode && !isPro ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleFinish(false)}
                      className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-[10px] bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover"
                    >
                      Ir para o Início (Plano Grátis)
                    </button>
                    <button
                      type="button"
                      onClick={onOpenPaywall}
                      className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[10px] border border-brand bg-brand-tint px-4 text-sm font-semibold text-brand-ink hover:bg-well"
                    >
                      <Crown className="h-4 w-4" aria-hidden="true" />
                      Desbloquear Cardápio Completo (FITOOD Pro)
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleFinish(true)}
                      className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-[10px] bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover"
                    >
                      <Utensils className="h-4 w-4" aria-hidden="true" />
                      Montar meu cardápio completo
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFinish(false)}
                      className="min-h-[44px] w-full rounded-[10px] border border-hairline bg-elevated px-4 text-sm font-semibold text-ink hover:bg-well"
                    >
                      Ir direto para o diário
                    </button>
                  </>
                )}
              </div>
            </section>
          )}
        </main>

        {step < TOTAL_STEPS && (
          <footer className="flex items-center justify-between gap-3 border-t border-hairline py-4">
            <button
              type="button"
              disabled={step === 1}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="inline-flex min-h-[46px] items-center gap-1.5 rounded-[10px] border border-hairline bg-elevated px-4 text-sm font-semibold text-ink disabled:opacity-40"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Voltar
            </button>

            <button
              type="button"
              onClick={() => setStep((s) => Math.min(TOTAL_STEPS, s + 1))}
              className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-[10px] bg-brand px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover sm:flex-none"
            >
              Continuar
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </footer>
        )}
        {step === TOTAL_STEPS && (
          <footer className="border-t border-hairline py-3">
            <button
              type="button"
              onClick={() => setStep(TOTAL_STEPS - 1)}
              className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-semibold text-ink-secondary hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Ajustar respostas anteriores
            </button>
          </footer>
        )}
      </div>
    </div>
  );
}
