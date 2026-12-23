import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Crown,
  Download,
  FileText,
  LogOut,
  RotateCcw,
  Trash2,
  Upload,
  UserRound,
} from 'lucide-react';
import { ImcCard } from '../components/ImcCard';
import { PrivacyInfoModal } from '../components/PrivacyInfoModal';
import {
  formatPlanLabel,
  type AccountSubscription,
  type QuotaResetTarget,
  type QuotaStatus,
} from '../services/billing';
import { isCloudConfigured } from '../services/supabaseClient';
import type {
  ActivityLevel,
  DailyGoals,
  GoalObjective,
  Sex,
  ThemeMode,
  UserProfile,
} from '../types/nutrition';
import {
  ACTIVITY_LABELS,
  OBJECTIVE_LABELS,
  calculateMifflinStJeor,
  clampNumber,
  formatPtBrNumber,
} from '../utils/nutrition';

interface NumericFieldProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  integer?: boolean;
  onCommit: (nextValue: number) => void;
  className?: string;
}

function NumericField({
  id,
  label,
  value,
  min,
  max,
  integer = false,
  onCommit,
  className = 'min-h-[44px] w-full rounded-[10px] border border-hairline bg-elevated px-3 font-mono text-sm text-ink tabular-nums',
}: NumericFieldProps) {
  const [draft, setDraft] = useState(String(value));
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setDraft(String(value));
    }
  }, [value, isFocused]);

  const parsed = Number(draft.replace(',', '.'));
  const isOutOfRange =
    draft.trim() === '' || !Number.isFinite(parsed) || parsed < min || parsed > max;

  const handleChange = (raw: string) => {
    const allowed = integer ? /^[0-9]*$/ : /^[0-9]*[.,]?[0-9]*$/;
    if (!allowed.test(raw)) return;

    setDraft(raw);
    if (raw.trim() === '') return;

    const num = Number(raw.replace(',', '.'));
    if (Number.isFinite(num) && num >= min && num <= max) {
      onCommit(integer ? Math.round(num) : num);
    }
  };

  const handleBlur = () => {
    setIsFocused(false);
    const num = Number(draft.replace(',', '.'));
    const normalized =
      draft.trim() === '' || !Number.isFinite(num)
        ? value
        : clampNumber(integer ? Math.round(num) : num, min, max);
    onCommit(normalized);
    setDraft(String(normalized));
  };

  const hintId = `${id}-hint`;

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
        onFocus={() => setIsFocused(true)}
        onChange={(e) => handleChange(e.target.value)}
        onBlur={handleBlur}
        aria-invalid={isFocused && isOutOfRange ? true : undefined}
        aria-describedby={isFocused && isOutOfRange ? hintId : undefined}
        className={className}
      />
      {isFocused && isOutOfRange && (
        <p id={hintId} className="mt-1 font-mono text-[10px] text-warn-text">
          Use um valor entre {min} e {max}
        </p>
      )}
    </div>
  );
}

interface SettingsViewProps {
  profile: UserProfile;
  goals: DailyGoals;
  theme: ThemeMode;
  userEmail: string | null;
  subscription: AccountSubscription;
  quota: QuotaStatus;
  onOpenPaywall: () => void;
  onOpenAuth?: () => void;
  onRedoOnboarding: () => void;
  onResetQuota?: (target: QuotaResetTarget) => Promise<void>;
  isResettingQuota?: boolean;
  onSignOut: () => void;
  onDeleteAccount: () => Promise<void>;
  onUpdateTheme: (theme: ThemeMode) => void;
  onUpdateProfile: (profile: UserProfile, recomputeGoals: boolean) => void;
  onUpdateGoals: (goals: DailyGoals) => void;
  onExportBackup: () => void;
  onImportBackup: (rawText: string) => void;
  onClearAllData: () => void;
}

export function SettingsView({
  profile,
  goals,
  theme,
  userEmail,
  subscription,
  quota,
  onOpenPaywall,
  onOpenAuth,
  onRedoOnboarding,
  onResetQuota,
  isResettingQuota = false,
  onSignOut,
  onDeleteAccount,
  onUpdateTheme,
  onUpdateProfile,
  onUpdateGoals,
  onExportBackup,
  onImportBackup,
  onClearAllData,
}: SettingsViewProps) {
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);
  const [showBackupSection, setShowBackupSection] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);

  const mifflin = calculateMifflinStJeor(profile);

  const handleProfileChange = <K extends keyof UserProfile>(field: K, value: UserProfile[K]) => {
    const nextProfile = { ...profile, [field]: value };
    onUpdateProfile(nextProfile, goals.modo === 'automatico');
  };

  const handleGoalModeChange = (modo: 'automatico' | 'manual') => {
    if (modo === 'automatico') {
      onUpdateGoals({ modo: 'automatico', ...mifflin.goals });
    } else {
      onUpdateGoals({ ...goals, modo: 'manual' });
    }
  };

  const handleManualGoalChange = (
    field: keyof Omit<DailyGoals, 'modo'>,
    nextValue: number
  ) => {
    onUpdateGoals({
      ...goals,
      modo: 'manual',
      [field]: Math.round(nextValue),
    });
  };

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const text = await file.text();
    onImportBackup(text);
  };

  const handleConfirmDeleteAccount = async () => {
    setIsDeletingAccount(true);
    try {
      await onDeleteAccount();
      setConfirmDeleteAccount(false);
    } finally {
      setIsDeletingAccount(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-9">
      <header className="border-b border-hairline pb-5">
        <p className="editorial-label">Preferências</p>
        <h1 className="mt-1.5 font-serif text-[30px] font-medium leading-tight tracking-tight text-ink sm:text-[36px]">
          Ajustes
        </h1>
      </header>

      <section aria-labelledby="titulo-aparencia" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="titulo-aparencia" className="font-serif text-xl font-medium text-ink">
            Aparência
          </h2>
          <div
            className="flex gap-4 border-b border-hairline"
            role="radiogroup"
            aria-label="Tema do aplicativo"
          >
            {(
              [
                { id: 'claro', label: 'Claro' },
                { id: 'escuro', label: 'Escuro' },
                { id: 'sistema', label: 'Sistema' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={theme === opt.id}
                onClick={() => onUpdateTheme(opt.id)}
                className={`min-h-[36px] border-b-2 pb-1.5 text-xs transition-colors ${
                  theme === opt.id
                    ? 'border-brand font-semibold text-ink'
                    : 'border-transparent font-medium text-ink-secondary hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="titulo-metas" className="space-y-5 border-t border-hairline pt-7">
        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="titulo-metas" className="font-serif text-xl font-medium text-ink">
              Metas diárias
            </h2>
            <div
              className="flex gap-4 border-b border-hairline"
              role="radiogroup"
              aria-label="Modo de cálculo de metas"
            >
              <button
                type="button"
                role="radio"
                aria-checked={goals.modo === 'automatico'}
                onClick={() => handleGoalModeChange('automatico')}
                className={`min-h-[36px] border-b-2 pb-1.5 text-xs transition-colors ${
                  goals.modo === 'automatico'
                    ? 'border-brand font-semibold text-ink'
                    : 'border-transparent font-medium text-ink-secondary hover:text-ink'
                }`}
              >
                Automático
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={goals.modo === 'manual'}
                onClick={() => handleGoalModeChange('manual')}
                className={`min-h-[36px] border-b-2 pb-1.5 text-xs transition-colors ${
                  goals.modo === 'manual'
                    ? 'border-brand font-semibold text-ink'
                    : 'border-transparent font-medium text-ink-secondary hover:text-ink'
                }`}
              >
                Manual
              </button>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-ink-secondary">
            <strong>Automático</strong> calcula suas metas pelo seu peso, altura e objetivo.{' '}
            <strong>Manual</strong> permite digitar os números.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
          <NumericField
            id="perfil-peso"
            label="Peso (kg)"
            value={profile.pesoKg}
            min={30}
            max={300}
            onCommit={(val) => handleProfileChange('pesoKg', val)}
          />
          <NumericField
            id="perfil-altura"
            label="Altura (cm)"
            value={profile.alturaCm}
            min={120}
            max={230}
            integer
            onCommit={(val) => handleProfileChange('alturaCm', val)}
          />
          <div className="col-span-2 sm:col-span-1">
            <NumericField
              id="perfil-idade"
              label="Idade (anos)"
              value={profile.idade}
              min={14}
              max={110}
              integer
              onCommit={(val) => handleProfileChange('idade', val)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div>
            <label htmlFor="perfil-sexo" className="editorial-label mb-1.5 block">
              Sexo biológico
            </label>
            <select
              id="perfil-sexo"
              value={profile.sexo}
              onChange={(e) => handleProfileChange('sexo', e.target.value as Sex)}
              className="min-h-[44px] w-full rounded-[10px] border border-hairline bg-elevated px-3 text-sm text-ink"
            >
              <option value="feminino">Feminino</option>
              <option value="masculino">Masculino</option>
            </select>
          </div>
          <div>
            <label htmlFor="perfil-atividade" className="editorial-label mb-1.5 block">
              Nível de atividade
            </label>
            <select
              id="perfil-atividade"
              value={profile.atividade}
              onChange={(e) => handleProfileChange('atividade', e.target.value as ActivityLevel)}
              className="min-h-[44px] w-full rounded-[10px] border border-hairline bg-elevated px-3 text-sm text-ink"
            >
              {(Object.keys(ACTIVITY_LABELS) as ActivityLevel[]).map((level) => (
                <option key={level} value={level}>
                  {ACTIVITY_LABELS[level].label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="perfil-objetivo" className="editorial-label mb-1.5 block">
              Objetivo
            </label>
            <select
              id="perfil-objetivo"
              value={profile.objetivo}
              onChange={(e) => handleProfileChange('objetivo', e.target.value as GoalObjective)}
              className="min-h-[44px] w-full rounded-[10px] border border-hairline bg-elevated px-3 text-sm text-ink"
            >
              {(Object.keys(OBJECTIVE_LABELS) as GoalObjective[]).map((obj) => (
                <option key={obj} value={obj}>
                  {OBJECTIVE_LABELS[obj].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 border-y border-hairline py-4 font-mono tabular-nums">
          <div>
            <p className="editorial-label">Em repouso</p>
            <p className="mt-1 text-base font-medium text-ink">
              {formatPtBrNumber(mifflin.bmr, 0)} kcal
            </p>
          </div>
          <div className="border-l border-hairline pl-4">
            <p className="editorial-label">Gasto diário</p>
            <p className="mt-1 text-base font-medium text-ink">
              {formatPtBrNumber(mifflin.tdee, 0)} kcal
            </p>
          </div>
          <div className="border-l border-hairline pl-4">
            <p className="editorial-label">Meta ativa</p>
            <p className="mt-1 text-base font-semibold text-brand-ink">
              {formatPtBrNumber(goals.kcal, 0)} kcal
            </p>
          </div>
        </div>

        {mifflin.clampedMin && goals.modo === 'automatico' && (
          <p className="text-xs text-warn-text">
            A meta automática foi limitada ao piso de segurança ({mifflin.targetKcal} kcal/dia).
          </p>
        )}

        {goals.modo === 'manual' && (
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
            <NumericField
              id="meta-kcal"
              label="Calorias (kcal)"
              value={goals.kcal}
              min={800}
              max={10000}
              integer
              onCommit={(val) => handleManualGoalChange('kcal', val)}
              className="min-h-[42px] w-full rounded-[10px] border border-hairline bg-elevated px-3 font-mono text-sm tabular-nums"
            />
            <NumericField
              id="meta-carb"
              label="Carboidratos (g)"
              value={goals.carboidratos_g}
              min={20}
              max={1500}
              integer
              onCommit={(val) => handleManualGoalChange('carboidratos_g', val)}
              className="min-h-[42px] w-full rounded-[10px] border border-hairline bg-elevated px-3 font-mono text-sm tabular-nums"
            />
            <NumericField
              id="meta-prot"
              label="Proteínas (g)"
              value={goals.proteinas_g}
              min={20}
              max={600}
              integer
              onCommit={(val) => handleManualGoalChange('proteinas_g', val)}
              className="min-h-[42px] w-full rounded-[10px] border border-hairline bg-elevated px-3 font-mono text-sm tabular-nums"
            />
            <NumericField
              id="meta-fat"
              label="Gorduras (g)"
              value={goals.gorduras_g}
              min={15}
              max={400}
              integer
              onCommit={(val) => handleManualGoalChange('gorduras_g', val)}
              className="min-h-[42px] w-full rounded-[10px] border border-hairline bg-elevated px-3 font-mono text-sm tabular-nums"
            />
            <NumericField
              id="meta-fib"
              label="Fibras (g)"
              value={goals.fibras_g}
              min={5}
              max={150}
              integer
              onCommit={(val) => handleManualGoalChange('fibras_g', val)}
              className="min-h-[42px] w-full rounded-[10px] border border-hairline bg-elevated px-3 font-mono text-sm tabular-nums"
            />
            <NumericField
              id="meta-agua"
              label="Água (ml)"
              value={goals.aguaMl}
              min={500}
              max={8000}
              integer
              onCommit={(val) => handleManualGoalChange('aguaMl', val)}
              className="min-h-[42px] w-full rounded-[10px] border border-hairline bg-elevated px-3 font-mono text-sm tabular-nums"
            />
          </div>
        )}

        <ImcCard
          pesoKg={profile.pesoKg}
          alturaCm={profile.alturaCm}
          idade={profile.idade}
        />

        <div className="pt-1">
          <button
            type="button"
            onClick={onRedoOnboarding}
            className="inline-flex min-h-[42px] items-center justify-center rounded-[10px] border border-brand bg-brand-tint px-4 text-xs font-semibold text-brand-ink transition-colors hover:bg-well"
          >
            Refazer questionário inicial
          </button>
        </div>
      </section>

      <section aria-labelledby="titulo-conta" className="space-y-4 border-t border-hairline pt-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="titulo-conta" className="font-serif text-xl font-medium text-ink">
              Conta e Assinatura
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Gerencie seu plano FITOOD, acompanhe seu uso diário de IA e controle seus dados.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-medium ${
              subscription.isPro
                ? 'border-brand bg-brand-tint text-brand-ink'
                : 'border-hairline bg-well text-ink-secondary'
            }`}
          >
            {subscription.isPro && <Crown className="h-3.5 w-3.5" aria-hidden="true" />}
            {formatPlanLabel(subscription.planTier)}
          </span>
        </div>

        <div className="divide-y divide-hairline rounded-[12px] border border-hairline bg-elevated">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <UserRound className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />
              <div className="min-w-0">
                <p className="editorial-label">Conta conectada</p>
                <p className="truncate text-sm font-medium text-ink">
                  {userEmail ?? 'Modo local (aguardando vínculo Supabase)'}
                </p>
              </div>
            </div>

            {userEmail ? (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[8px] border border-hairline bg-paper px-3 text-xs font-semibold text-ink hover:bg-well"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sair
              </button>
            ) : (
              isCloudConfigured &&
              onOpenAuth && (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[8px] border border-brand bg-brand-tint px-3 text-xs font-semibold text-brand-ink hover:bg-well"
                >
                  Entrar / Criar conta
                </button>
              )
            )}
          </div>

          <div className="grid grid-cols-3 gap-3 px-4 py-3.5 font-mono tabular-nums">
            <div>
              <p className="editorial-label">Fotos comida</p>
              <p className="mt-1 text-xs font-semibold text-ink">
                {quota.mealScansUsed} de {quota.mealScansLimit}
              </p>
            </div>
            <div className="border-l border-hairline pl-3">
              <p className="editorial-label">Tabelas hoje</p>
              <p className="mt-1 text-xs font-semibold text-ink">
                {quota.labelScansUsed} de {quota.labelScansLimit}
              </p>
            </div>
            <div className="border-l border-hairline pl-3">
              <p className="editorial-label">Cardápio IA</p>
              <p className="mt-1 text-xs font-semibold text-ink">
                {subscription.isPro ? `${quota.plansUsed} de ${quota.plansLimit}` : 'Exclusivo Pro'}
              </p>
            </div>
          </div>
        </div>

        {subscription.planTier === 'pro_lifetime' && subscription.isPro ? (
          <div className="space-y-3 border-l-2 border-brand bg-brand-tint px-4 py-3.5 text-xs leading-relaxed text-brand-ink">
            <div className="flex items-start gap-2.5">
              <Crown className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>
                <strong>Acesso vitalício liberado</strong> — todas as funções Pro (fotos, tabelas
                nutricionais e cardápio personalizado com IA) estão ativas sem vencimento.
              </p>
            </div>
            {onResetQuota && (
              <div className="space-y-2 border-t border-brand/20 pt-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.07em] text-brand-ink">
                  Controles Pro Vitalício (resetar limites de hoje)
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isResettingQuota}
                    onClick={() => void onResetQuota('meal_scan')}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] border border-brand bg-elevated px-3 text-xs font-semibold text-brand-ink hover:bg-well disabled:opacity-55"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Resetar fotos
                  </button>
                  <button
                    type="button"
                    disabled={isResettingQuota}
                    onClick={() => void onResetQuota('label_scan')}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] border border-brand bg-elevated px-3 text-xs font-semibold text-brand-ink hover:bg-well disabled:opacity-55"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Resetar tabelas
                  </button>
                  <button
                    type="button"
                    disabled={isResettingQuota}
                    onClick={() => void onResetQuota('meal_plan')}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] border border-brand bg-elevated px-3 text-xs font-semibold text-brand-ink hover:bg-well disabled:opacity-55"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Resetar cardápios
                  </button>
                  <button
                    type="button"
                    disabled={isResettingQuota}
                    onClick={() => void onResetQuota('all')}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] bg-brand px-3 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-55"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Resetar todos os limites
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenPaywall}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[10px] bg-brand px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover"
            >
              <Crown className="h-4 w-4" aria-hidden="true" />
              {subscription.isPro ? 'Gerenciar FITOOD Pro' : 'Conhecer FITOOD Pro'}
            </button>
          </div>
        )}

        {userEmail && (
          <div className="pt-1">
            {confirmDeleteAccount ? (
              <div className="space-y-2.5 border-l-2 border-danger bg-danger-soft p-3.5">
                <div className="flex items-start gap-2 text-xs text-danger">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <p>
                    <strong>Exclusão definitiva:</strong> sua conta, refeições, hidratação e
                    cardápios serão apagados permanentemente da nuvem e deste aparelho (LGPD Art.
                    18). Assinaturas Google Play devem ser canceladas na própria Play Store.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    disabled={isDeletingAccount}
                    onClick={() => setConfirmDeleteAccount(false)}
                    className="min-h-[38px] rounded-[8px] border border-hairline bg-elevated px-3.5 text-xs font-semibold text-ink"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={isDeletingAccount}
                    onClick={() => void handleConfirmDeleteAccount()}
                    className="min-h-[38px] rounded-[8px] bg-danger-bg px-3.5 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    {isDeletingAccount ? 'Excluindo...' : 'Confirmar exclusão da conta'}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteAccount(true)}
                className="inline-flex min-h-[38px] items-center gap-2 text-xs font-semibold text-danger underline-offset-4 hover:underline"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Excluir conta e dados
              </button>
            )}
          </div>
        )}
      </section>

      <section aria-labelledby="titulo-backup" className="border-t border-hairline pt-6">
        <button
          type="button"
          aria-expanded={showBackupSection}
          onClick={() => setShowBackupSection((v) => !v)}
          className="flex min-h-[44px] w-full items-center justify-between gap-2 text-left"
        >
          <span id="titulo-backup" className="font-serif text-xl font-medium text-ink">
            Backup e dados locais
          </span>
          {showBackupSection ? (
            <ChevronUp className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
          )}
        </button>

        {showBackupSection && (
          <div className="mt-3 space-y-4">
            <p className="text-xs leading-relaxed text-ink-secondary">
              Exporte ou restaure uma cópia do seu diário alimentar e água em arquivo JSON.
            </p>

            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleImportFile(e)}
              className="sr-only"
              aria-label="Importar arquivo de backup JSON"
            />

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={onExportBackup}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[10px] border border-hairline bg-elevated px-4 text-sm font-semibold text-ink hover:bg-well"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Exportar backup JSON
              </button>
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[10px] border border-hairline bg-elevated px-4 text-sm font-semibold text-ink hover:bg-well"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                Importar backup JSON
              </button>
            </div>

            <div className="pt-1">
              {confirmClearAll ? (
                <div className="space-y-2.5 border-l-2 border-danger bg-danger-soft p-3.5">
                  <div className="flex items-start gap-2 text-xs text-danger">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <p>
                      Esta ação remove todas as refeições, registros de água e metas salvas neste
                      dispositivo. Não pode ser desfeita.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      className="min-h-[38px] rounded-[8px] border border-hairline bg-elevated px-3.5 text-xs font-semibold text-ink"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClearAllData();
                        setConfirmClearAll(false);
                      }}
                      className="min-h-[38px] rounded-[8px] bg-danger-bg px-3.5 text-xs font-semibold text-white"
                    >
                      Sim, apagar tudo
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="inline-flex min-h-[40px] items-center gap-2 text-xs font-semibold text-danger underline-offset-4 hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Apagar todos os dados locais
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      <footer className="space-y-3 border-t border-hairline pt-6 text-xs leading-relaxed text-ink-secondary">
        <p className="max-w-[62ch]">
          <strong className="text-ink">Aviso informativo:</strong> as estimativas nutricionais
          (Tabela TACO e análise por imagem) têm caráter educativo e de acompanhamento pessoal. Não
          substituem avaliação médica ou acompanhamento de nutricionista habilitado.
        </p>
        <button
          type="button"
          onClick={() => setIsPrivacyOpen(true)}
          className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-semibold text-brand-ink underline-offset-4 hover:underline"
        >
          <FileText className="h-4 w-4" aria-hidden="true" />
          Privacidade, Termos e Transparência de IA
        </button>
      </footer>

      <PrivacyInfoModal isOpen={isPrivacyOpen} onClose={() => setIsPrivacyOpen(false)} />
    </div>
  );
}
