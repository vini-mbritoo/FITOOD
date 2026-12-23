import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Loader2 } from 'lucide-react';
import { BottomNav } from './components/BottomNav';
import { PaywallModal } from './components/PaywallModal';
import type { QuotaUpdatePayload } from './services/aiAnalyzer';
import {
  DEFAULT_SUBSCRIPTION,
  createDefaultQuota,
  fetchSubscriptionAndQuota,
  initPlayBilling,
  resetLifetimeQuota,
  type AccountSubscription,
  type QuotaResetTarget,
  type QuotaStatus,
} from './services/billing';
import {
  deleteCloudAccount,
  deleteHydrationFromCloud,
  deleteMealFromCloud,
  insertHydrationToCloud,
  pullCloudState,
  saveMealPlanToCloud,
  syncProfileToCloud,
  upsertMealToCloud,
} from './services/cloudSync';
import {
  DEFAULT_AI_CONFIG,
  DEFAULT_ONBOARDING_PROFILE,
  buildBackupJson,
  clearAllLocalData,
  loadAppState,
  parseAndValidateBackupJson,
  saveGoals,
  saveHydration,
  saveMealPlan,
  saveMeals,
  saveOnboarding,
  saveProfile,
  saveTheme,
} from './services/storage';
import { generateDailyMealPlan } from './services/mealPlanner';
import { isCloudConfigured, supabase } from './services/supabaseClient';
import type {
  AiConfig,
  AppTab,
  DailyGoals,
  DailyMealPlan,
  HydrationDay,
  MealEntry,
  MealPlanSection,
  MealType,
  OnboardingProfile,
  ThemeMode,
  UserProfile,
} from './types/nutrition';
import { getLocalDateKey, getLocalTimeString } from './utils/date';
import {
  DEFAULT_DAILY_GOALS,
  DEFAULT_USER_PROFILE,
  calculateMifflinStJeor,
  generateId,
  sumMacros,
} from './utils/nutrition';
import { AuthView } from './views/AuthView';
import { DashboardView } from './views/DashboardView';
import { HistoryView } from './views/HistoryView';
import { MealPlanView } from './views/MealPlanView';
import { OnboardingView } from './views/OnboardingView';
import { ScannerView } from './views/ScannerView';
import { SettingsView } from './views/SettingsView';

function resolveThemeMode(theme: ThemeMode): 'claro' | 'escuro' {
  if (theme === 'escuro') return 'escuro';
  if (theme === 'claro') return 'claro';
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro';
  }
  return 'claro';
}

export function App() {
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AppTab>('inicio');
  const [meals, setMeals] = useState<MealEntry[]>([]);
  const [hydration, setHydration] = useState<Record<string, HydrationDay>>({});
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_USER_PROFILE);
  const [goals, setGoals] = useState<DailyGoals>(DEFAULT_DAILY_GOALS);
  const [aiConfig, setAiConfig] = useState<AiConfig>(DEFAULT_AI_CONFIG);
  const [theme, setTheme] = useState<ThemeMode>('claro');
  const [systemPrefersDark, setSystemPrefersDark] = useState(false);
  const [mealPlan, setMealPlan] = useState<DailyMealPlan | null>(null);
  const [onboarding, setOnboarding] = useState<OnboardingProfile>(DEFAULT_ONBOARDING_PROFILE);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [byokApiKey, setByokApiKey] = useState('');
  const [editingMeal, setEditingMeal] = useState<MealEntry | null>(null);
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);

  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!isCloudConfigured);
  const [continueOffline, setContinueOffline] = useState(false);
  const [subscription, setSubscription] = useState<AccountSubscription>(DEFAULT_SUBSCRIPTION);
  const [quota, setQuota] = useState<QuotaStatus>(() => createDefaultQuota(false));
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [paywallReason, setPaywallReason] = useState<string | null>(null);
  const [isResettingQuota, setIsResettingQuota] = useState(false);

  const showNotice = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    setNotice({ text, tone });
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemPrefersDark(mq.matches);
    const handler = (event: MediaQueryListEvent) => setSystemPrefersDark(event.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolvedTheme: 'claro' | 'escuro' =
    theme === 'sistema' ? (systemPrefersDark ? 'escuro' : 'claro') : resolveThemeMode(theme);

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'escuro') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', resolvedTheme === 'escuro' ? '#131815' : '#F4F1EA');
    }
  }, [resolvedTheme]);

  useEffect(() => {
    let active = true;
    void loadAppState().then((loaded) => {
      if (!active) return;
      setMeals(loaded.meals);
      setHydration(loaded.hydration);
      setProfile(loaded.profile);
      setGoals(loaded.goals);
      setAiConfig(loaded.aiConfig);
      setTheme(loaded.theme);
      setMealPlan(loaded.mealPlan);
      setOnboarding(loaded.onboarding);
      setByokApiKey(loaded.byokApiKey);
      setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isCloudConfigured || !supabase) return;
    let active = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session ?? null);
      setAuthReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      if (nextSession) {
        setContinueOffline(false);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const userId = session?.user?.id ?? null;
  const accessToken = session?.access_token ?? undefined;

  useEffect(() => {
    if (!userId || !isCloudConfigured) {
      setSubscription(DEFAULT_SUBSCRIPTION);
      setQuota(createDefaultQuota(false));
      return;
    }

    let active = true;
    void initPlayBilling(userId);
    void Promise.all([pullCloudState(userId), fetchSubscriptionAndQuota(userId)]).then(
      ([snapshot, billing]) => {
        if (!active) return;
        if (snapshot.profile) {
          setProfile(snapshot.profile);
          void saveProfile(snapshot.profile);
        }
        if (snapshot.goals) {
          setGoals(snapshot.goals);
          void saveGoals(snapshot.goals);
        }
        if (snapshot.theme) {
          setTheme(snapshot.theme);
          void saveTheme(snapshot.theme);
        }
        if (snapshot.meals && snapshot.meals.length > 0) {
          setMeals(snapshot.meals);
          void saveMeals(snapshot.meals);
        }
        if (snapshot.hydration && Object.keys(snapshot.hydration).length > 0) {
          setHydration(snapshot.hydration);
          void saveHydration(snapshot.hydration);
        }
        if (snapshot.mealPlan) {
          setMealPlan(snapshot.mealPlan);
          void saveMealPlan(snapshot.mealPlan);
        }
        if (snapshot.onboarding) {
          setOnboarding(snapshot.onboarding);
          void saveOnboarding(snapshot.onboarding);
        }
        setSubscription(billing.subscription);
        setQuota(billing.quota);
      }
    );

    return () => {
      active = false;
    };
  }, [userId]);

  const effectiveAiMode = isCloudConfigured && session ? 'cloud' : aiConfig.mode;

  const todayKey = getLocalDateKey();
  const hydrationToday: HydrationDay = hydration[todayKey] ?? {
    date: todayKey,
    totalMl: 0,
    registros: [],
  };

  const applyQuotaUpdate = (
    fallbackKind: 'meal_scan' | 'label_scan' | 'meal_plan',
    payload: QuotaUpdatePayload
  ) => {
    const resolvedKind = payload.kind ?? fallbackKind;
    setQuota((prev) => {
      if (resolvedKind === 'label_scan') {
        return {
          ...prev,
          labelScansUsed: payload.used,
          labelScansLimit: payload.limit,
          labelScansRemaining: payload.remaining,
        };
      }
      if (resolvedKind === 'meal_plan') {
        return {
          ...prev,
          plansUsed: payload.used,
          plansLimit: payload.limit,
          plansRemaining: payload.remaining,
        };
      }
      return {
        ...prev,
        mealScansUsed: payload.used,
        mealScansLimit: payload.limit,
        mealScansRemaining: payload.remaining,
      };
    });
  };

  const isLifetimePro = subscription.isPro && subscription.planTier === 'pro_lifetime';

  const handleResetLifetimeQuota = async (target: QuotaResetTarget) => {
    if (!accessToken || !isLifetimePro) return;
    setIsResettingQuota(true);
    try {
      const result = await resetLifetimeQuota(accessToken, target);
      if (!result.ok) {
        showNotice(result.error, 'error');
        return;
      }
      setQuota(result.quota);
      const label =
        target === 'meal_scan'
          ? 'Limite de fotos de comida resetado!'
          : target === 'label_scan'
            ? 'Limite de tabelas nutricionais resetado!'
            : target === 'meal_plan'
              ? 'Limite de cardápios resetado!'
              : 'Todos os limites de hoje foram resetados!';
      showNotice(label);
    } finally {
      setIsResettingQuota(false);
    }
  };

  const handleOpenPaywall = (reason: string | null = null) => {
    setPaywallReason(reason);
    setPaywallOpen(true);
  };

  const handleUpdateTheme = (nextTheme: ThemeMode) => {
    setTheme(nextTheme);
    void saveTheme(nextTheme);
    if (userId) void syncProfileToCloud(userId, profile, goals, nextTheme, onboarding);
  };

  const handleToggleTheme = () => {
    handleUpdateTheme(resolvedTheme === 'escuro' ? 'claro' : 'escuro');
  };

  const handleSaveMeal = (meal: MealEntry) => {
    setMeals((prev) => {
      const exists = prev.some((m) => m.id === meal.id);
      const next = exists ? prev.map((m) => (m.id === meal.id ? meal : m)) : [meal, ...prev];
      void saveMeals(next);
      return next;
    });
    if (userId) void upsertMealToCloud(userId, meal);
    setEditingMeal(null);
    setActiveTab('inicio');
    showNotice(editingMeal ? 'Refeição atualizada.' : 'Refeição salva no diário.');
  };

  const handleSaveMealPlan = (plan: DailyMealPlan) => {
    setMealPlan(plan);
    void saveMealPlan(plan);
    if (userId) void saveMealPlanToCloud(userId, plan);
    showNotice('Cardápio gerado com sucesso.');
  };

  const handleLogPlannedMeal = (section: MealPlanSection, tipo: MealType) => {
    const now = new Date();
    const clonedItems = section.itens.map((item) => ({
      ...item,
      id: generateId('food'),
    }));
    const entry: MealEntry = {
      id: generateId('meal'),
      date: getLocalDateKey(now),
      time: getLocalTimeString(now),
      tipo,
      itens: clonedItems,
      totais: sumMacros(clonedItems),
      aiMode: mealPlan?.aiMode ?? effectiveAiMode,
      observacao: section.dica,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    setMeals((prev) => {
      const next = [entry, ...prev];
      void saveMeals(next);
      return next;
    });
    if (userId) void upsertMealToCloud(userId, entry);
    showNotice(`${section.titulo} registrado no diário.`);
  };

  const handleDeleteMeal = (mealId: string) => {
    setMeals((prev) => {
      const next = prev.filter((m) => m.id !== mealId);
      void saveMeals(next);
      return next;
    });
    if (userId) void deleteMealFromCloud(userId, mealId);
    if (editingMeal?.id === mealId) {
      setEditingMeal(null);
    }
    showNotice('Refeição removida.');
  };

  const handleEditMeal = (meal: MealEntry) => {
    setEditingMeal(meal);
    setActiveTab('camera');
  };

  const handleAddWater = (ml: number) => {
    const key = getLocalDateKey();
    const newEntry = { id: generateId('hyd'), ml, time: getLocalTimeString() };
    setHydration((prev) => {
      const current = prev[key] ?? { date: key, totalMl: 0, registros: [] };
      const nextRegistros = [...current.registros, newEntry];
      const next = {
        ...prev,
        [key]: {
          date: key,
          totalMl: nextRegistros.reduce((acc, r) => acc + r.ml, 0),
          registros: nextRegistros,
        },
      };
      void saveHydration(next);
      return next;
    });
    if (userId) void insertHydrationToCloud(userId, key, newEntry);
    showNotice(`+${ml} ml registrados.`);
  };

  const handleUndoWater = () => {
    const key = getLocalDateKey();
    let removedId: string | null = null;
    setHydration((prev) => {
      const current = prev[key];
      if (!current || current.registros.length === 0) return prev;
      removedId = current.registros[current.registros.length - 1].id;
      const nextRegistros = current.registros.slice(0, -1);
      const next = {
        ...prev,
        [key]: {
          date: key,
          totalMl: nextRegistros.reduce((acc, r) => acc + r.ml, 0),
          registros: nextRegistros,
        },
      };
      void saveHydration(next);
      return next;
    });
    if (userId && removedId) void deleteHydrationFromCloud(userId, removedId);
    showNotice('Último registro de água desfeito.');
  };

  const handleUpdateProfile = (nextProfile: UserProfile, recomputeGoals: boolean) => {
    setProfile(nextProfile);
    void saveProfile(nextProfile);
    let nextGoals = goals;
    if (recomputeGoals) {
      const computed = calculateMifflinStJeor(nextProfile);
      nextGoals = { modo: 'automatico', ...computed.goals };
      setGoals(nextGoals);
      void saveGoals(nextGoals);
    }
    if (userId) void syncProfileToCloud(userId, nextProfile, nextGoals, theme, onboarding);
  };

  const handleUpdateGoals = (nextGoals: DailyGoals) => {
    setGoals(nextGoals);
    void saveGoals(nextGoals);
    if (userId) void syncProfileToCloud(userId, profile, nextGoals, theme, onboarding);
  };

  const handleOnboardingComplete = async (payload: {
    profile: UserProfile;
    goals: DailyGoals;
    onboarding: OnboardingProfile;
    generateMealPlan: boolean;
  }) => {
    setProfile(payload.profile);
    setGoals(payload.goals);
    setOnboarding(payload.onboarding);
    setIsOnboardingOpen(false);
    void saveProfile(payload.profile);
    void saveGoals(payload.goals);
    void saveOnboarding(payload.onboarding);
    if (userId) {
      void syncProfileToCloud(userId, payload.profile, payload.goals, theme, payload.onboarding);
    }

    if (payload.generateMealPlan) {
      if (isCloudConfigured && Boolean(accessToken) && !subscription.isPro) {
        setActiveTab('cardapio');
        handleOpenPaywall('O Cardápio Personalizado com IA é exclusivo do FITOOD Pro.');
        return;
      }
      setActiveTab('cardapio');
      const result = await generateDailyMealPlan({
        goals: payload.goals,
        profile: payload.profile,
        includeSnack: true,
        preferences: payload.onboarding.preferenciasExtras,
        aiConfig: isCloudConfigured && accessToken ? { ...aiConfig, mode: 'cloud' } : aiConfig,
        byokApiKey,
        accessToken,
        onboarding: payload.onboarding,
      });
      if (result.ok) {
        setMealPlan(result.plan);
        void saveMealPlan(result.plan);
        if (userId) void saveMealPlanToCloud(userId, result.plan);
        if (result.quota) applyQuotaUpdate('meal_plan', result.quota);
        showNotice('Seu cardápio personalizado foi montado!');
      } else {
        if (result.code === 'QUOTA_EXCEEDED' || result.code === 'PRO_REQUIRED') {
          handleOpenPaywall(result.error);
        } else {
          showNotice(result.error, 'error');
        }
      }
      return;
    }

    setActiveTab('inicio');
    showNotice('Perfil personalizado salvo.');
  };

  const handleSkipOnboarding = () => {
    const skipped: OnboardingProfile = {
      ...onboarding,
      returningUser: true,
      completed: true,
      completedAt: new Date().toISOString(),
    };
    setOnboarding(skipped);
    setIsOnboardingOpen(false);
    void saveOnboarding(skipped);
    if (userId) void syncProfileToCloud(userId, profile, goals, theme, skipped);
  };

  const handleSignOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setContinueOffline(false);
    setSubscription(DEFAULT_SUBSCRIPTION);
    setQuota(createDefaultQuota(false));
    showNotice('Você saiu da sua conta.');
  };

  const handleDeleteAccount = async () => {
    if (!accessToken) {
      showNotice('Entre novamente antes de excluir sua conta.', 'error');
      return;
    }
    const result = await deleteCloudAccount(accessToken);
    if (!result.ok) {
      showNotice(result.error ?? 'Erro ao excluir conta.', 'error');
      return;
    }
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setMeals([]);
    setHydration({});
    setProfile(DEFAULT_USER_PROFILE);
    setGoals(DEFAULT_DAILY_GOALS);
    setAiConfig(DEFAULT_AI_CONFIG);
    setMealPlan(null);
    setOnboarding(DEFAULT_ONBOARDING_PROFILE);
    setIsOnboardingOpen(false);
    setByokApiKey('');
    setEditingMeal(null);
    setSubscription(DEFAULT_SUBSCRIPTION);
    setQuota(createDefaultQuota(false));
    await clearAllLocalData();
    showNotice('Conta e dados excluídos permanentemente.');
  };

  const handleExportBackup = () => {
    const json = buildBackupJson({ meals, hydration, profile, goals, aiConfig });
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fitood-backup-${getLocalDateKey()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    showNotice('Backup JSON exportado.');
  };

  const handleImportBackup = (rawText: string) => {
    const result = parseAndValidateBackupJson(rawText);
    if (!result.ok) {
      showNotice(result.error, 'error');
      return;
    }
    setMeals(result.data.meals);
    setHydration(result.data.hydration);
    setProfile(result.data.profile);
    setGoals(result.data.goals);
    void saveMeals(result.data.meals);
    void saveHydration(result.data.hydration);
    void saveProfile(result.data.profile);
    void saveGoals(result.data.goals);
    if (userId) {
      void syncProfileToCloud(userId, result.data.profile, result.data.goals, theme, onboarding);
    }
    showNotice(`Backup importado (${result.data.meals.length} refeições).`);
  };

  const handleClearAllData = () => {
    setMeals([]);
    setHydration({});
    setProfile(DEFAULT_USER_PROFILE);
    setGoals(DEFAULT_DAILY_GOALS);
    setAiConfig(DEFAULT_AI_CONFIG);
    setMealPlan(null);
    setOnboarding(DEFAULT_ONBOARDING_PROFILE);
    setIsOnboardingOpen(false);
    setByokApiKey('');
    setEditingMeal(null);
    void clearAllLocalData();
    showNotice('Todos os dados locais foram apagados.');
  };

  if (isLoading || !authReady) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-paper text-ink">
        <Loader2 className="h-6 w-6 animate-spin text-brand-ink" aria-hidden="true" />
        <p className="editorial-label mt-3">Carregando FITOOD...</p>
      </div>
    );
  }

  if (isCloudConfigured && !session && !continueOffline) {
    return <AuthView onContinueOffline={() => setContinueOffline(true)} />;
  }

  if (!onboarding.completed || isOnboardingOpen) {
    return (
      <>
        <OnboardingView
          initialProfile={profile}
          initialOnboarding={onboarding}
          isEditingExisting={onboarding.completed && isOnboardingOpen}
          isCloudMode={isCloudConfigured && Boolean(session)}
          isPro={subscription.isPro}
          onComplete={(payload) => void handleOnboardingComplete(payload)}
          onSkipReturning={handleSkipOnboarding}
          onCancelEdit={() => setIsOnboardingOpen(false)}
          onOpenPaywall={() => handleOpenPaywall(null)}
        />
        <PaywallModal
          isOpen={paywallOpen}
          onClose={() => setPaywallOpen(false)}
          userId={userId ?? undefined}
          currentPlanTier={subscription.planTier}
          quotaReason={paywallReason}
          onSubscriptionRefreshed={(nextSub, nextQuota) => {
            setSubscription(nextSub);
            setQuota(nextQuota);
          }}
        />
      </>
    );
  }

  return (
    <div className="min-h-dvh bg-paper text-ink lg:pl-60">
      <a href="#conteudo-principal" className="skip-link">
        Pular para o conteúdo principal
      </a>

      <main
        id="conteudo-principal"
        className="mx-auto w-full max-w-2xl px-4 pt-safe pb-nav-safe sm:px-6 lg:max-w-5xl lg:px-10 lg:py-9 lg:pb-12"
      >
        {notice && (
          <div
            role="status"
            aria-live="polite"
            className={`mb-6 border-l-2 px-4 py-2.5 text-sm font-medium ${
              notice.tone === 'error'
                ? 'border-danger bg-danger-soft text-danger'
                : 'border-brand bg-brand-tint text-brand-ink'
            }`}
          >
            {notice.text}
          </div>
        )}

        {activeTab === 'inicio' && (
          <DashboardView
            meals={meals}
            goals={goals}
            hydrationToday={hydrationToday}
            aiMode={effectiveAiMode}
            userName={onboarding.nome}
            resolvedTheme={resolvedTheme}
            onToggleTheme={handleToggleTheme}
            onOpenCamera={() => {
              setEditingMeal(null);
              setActiveTab('camera');
            }}
            onAddWater={handleAddWater}
            onUndoWater={handleUndoWater}
            onEditMeal={handleEditMeal}
            onDeleteMeal={handleDeleteMeal}
          />
        )}

        {activeTab === 'cardapio' && (
          <MealPlanView
            goals={goals}
            profile={profile}
            onboarding={onboarding}
            aiConfig={aiConfig}
            byokApiKey={byokApiKey}
            accessToken={accessToken}
            isPro={subscription.isPro}
            isLifetimePro={isLifetimePro}
            isResettingQuota={isResettingQuota}
            onResetQuota={() => handleResetLifetimeQuota('meal_plan')}
            quota={quota}
            onQuotaUpdated={(q) => applyQuotaUpdate('meal_plan', q)}
            onQuotaExceeded={(reason) => handleOpenPaywall(reason)}
            onOpenPaywall={(reason) => handleOpenPaywall(reason ?? null)}
            onEditOnboarding={() => setIsOnboardingOpen(true)}
            mealPlan={mealPlan}
            onSaveMealPlan={handleSaveMealPlan}
            onLogPlannedMeal={handleLogPlannedMeal}
          />
        )}

        {activeTab === 'camera' && (
          <ScannerView
            aiConfig={aiConfig}
            byokApiKey={byokApiKey}
            accessToken={accessToken}
            isLifetimePro={isLifetimePro}
            isResettingQuota={isResettingQuota}
            onResetQuota={(target) => handleResetLifetimeQuota(target)}
            quota={quota}
            onQuotaUpdated={(q) => applyQuotaUpdate(q.kind ?? 'meal_scan', q)}
            onQuotaExceeded={(reason) => handleOpenPaywall(reason)}
            editingMeal={editingMeal}
            onCancelEdit={() => {
              setEditingMeal(null);
              setActiveTab('inicio');
            }}
            onSaveMeal={handleSaveMeal}
          />
        )}

        {activeTab === 'historico' && (
          <HistoryView
            meals={meals}
            hydration={hydration}
            onEditMeal={handleEditMeal}
            onDeleteMeal={handleDeleteMeal}
          />
        )}

        {activeTab === 'ajustes' && (
          <SettingsView
            profile={profile}
            goals={goals}
            theme={theme}
            userEmail={session?.user?.email ?? null}
            subscription={subscription}
            quota={quota}
            onOpenPaywall={() => handleOpenPaywall(null)}
            onOpenAuth={() => setContinueOffline(false)}
            onRedoOnboarding={() => setIsOnboardingOpen(true)}
            onResetQuota={isLifetimePro ? handleResetLifetimeQuota : undefined}
            isResettingQuota={isResettingQuota}
            onSignOut={() => void handleSignOut()}
            onDeleteAccount={handleDeleteAccount}
            onUpdateTheme={handleUpdateTheme}
            onUpdateProfile={handleUpdateProfile}
            onUpdateGoals={handleUpdateGoals}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onClearAllData={handleClearAllData}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        aiMode={effectiveAiMode}
        resolvedTheme={resolvedTheme}
        onToggleTheme={handleToggleTheme}
        onSelectTab={(tab) => {
          if (tab !== 'camera') {
            setEditingMeal(null);
          }
          setActiveTab(tab);
        }}
      />

      <PaywallModal
        isOpen={paywallOpen}
        onClose={() => setPaywallOpen(false)}
        userId={userId ?? undefined}
        currentPlanTier={subscription.planTier}
        quotaReason={paywallReason}
        onSubscriptionRefreshed={(nextSub, nextQuota) => {
          setSubscription(nextSub);
          setQuota(nextQuota);
        }}
      />
    </div>
  );
}

export default App;
