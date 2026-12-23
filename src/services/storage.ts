import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import type {
  AiConfig,
  DailyGoals,
  DailyMealPlan,
  FoodItem,
  FoodOrigin,
  HydrationDay,
  MealEntry,
  NutriVisionBackup,
  OnboardingProfile,
  ThemeMode,
  UserProfile,
} from '../types/nutrition';
import {
  DEFAULT_DAILY_GOALS,
  DEFAULT_USER_PROFILE,
  clampNumber,
  generateId,
  inferFoodUnit,
  round1,
  sumMacros,
} from '../utils/nutrition';
import { sanitizePlainText } from '../utils/aiSchema';
import { normalizeOnboardingProfile } from '../utils/onboarding';

const STORAGE_KEYS = {
  meals: 'nutrivision_v1_meals',
  hydration: 'nutrivision_v1_hydration',
  profile: 'nutrivision_v1_profile',
  goals: 'nutrivision_v1_goals',
  aiConfig: 'nutrivision_v1_ai_config',
  theme: 'nutrivision_v1_theme',
  mealPlan: 'nutrivision_v1_meal_plan',
  onboarding: 'nutrivision_v1_onboarding',
  byokDeviceKey: 'nutrivision_v1_byok_key',
  byokSessionKey: 'nutrivision_byok_session_key',
} as const;

export const DEFAULT_ONBOARDING_PROFILE: OnboardingProfile = {
  completed: false,
  returningUser: false,
  nome: '',
  motivacao: 'energia_disposicao',
  motivacaoDetalhe: '',
  perfilAtividade: 'intermediaria',
  diasTreinoSemana: 3,
  intensidadeTreino: 'moderada',
  localTreino: 'academia',
  horarioTreino: 'tarde',
  possuiDoenca: false,
  doencas: [],
  doencasOutras: '',
  tipoDieta: 'onivora',
  alergias: [],
  alergiasOutras: '',
  intolerancias: [],
  intoleranciasOutras: '',
  alimentosEvitados: '',
  alimentosDesejados: '',
  restricoes: [],
  estiloCozinha: 'pratico',
  preferenciasExtras: '',
};

export const DEFAULT_AI_CONFIG: AiConfig = {
  mode: 'mock',
  proxyUrl: (import.meta.env.VITE_DEFAULT_PROXY_URL as string | undefined) ?? '',
  byokProvider: 'gemini',
  byokConsentAccepted: false,
  byokPersistOnDevice: false,
};

function isNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

async function getRawItem(key: string): Promise<string | null> {
  if (isNative()) {
    const result = await Preferences.get({ key });
    return result.value;
  }
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

async function setRawItem(key: string, value: string): Promise<void> {
  if (isNative()) {
    await Preferences.set({ key, value });
    return;
  }
  window.localStorage.setItem(key, value);
}

async function removeRawItem(key: string): Promise<void> {
  if (isNative()) {
    await Preferences.remove({ key });
    return;
  }
  try {
    window.localStorage.removeItem(key);
  } catch {
    return;
  }
}

function safeParseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export interface PersistedAppState {
  meals: MealEntry[];
  hydration: Record<string, HydrationDay>;
  profile: UserProfile;
  goals: DailyGoals;
  aiConfig: AiConfig;
  theme: ThemeMode;
  mealPlan: DailyMealPlan | null;
  onboarding: OnboardingProfile;
  byokApiKey: string;
}

export async function loadAppState(): Promise<PersistedAppState> {
  const [
    rawMeals,
    rawHydration,
    rawProfile,
    rawGoals,
    rawAiConfig,
    rawTheme,
    rawMealPlan,
    rawOnboarding,
    rawDeviceKey,
  ] = await Promise.all([
    getRawItem(STORAGE_KEYS.meals),
    getRawItem(STORAGE_KEYS.hydration),
    getRawItem(STORAGE_KEYS.profile),
    getRawItem(STORAGE_KEYS.goals),
    getRawItem(STORAGE_KEYS.aiConfig),
    getRawItem(STORAGE_KEYS.theme),
    getRawItem(STORAGE_KEYS.mealPlan),
    getRawItem(STORAGE_KEYS.onboarding),
    getRawItem(STORAGE_KEYS.byokDeviceKey),
  ]);

  let sessionKey = '';
  try {
    sessionKey = window.sessionStorage.getItem(STORAGE_KEYS.byokSessionKey) ?? '';
  } catch {
    sessionKey = '';
  }

  const parsedAiConfig = safeParseJson<Partial<AiConfig>>(rawAiConfig, {});
  const aiConfig: AiConfig = {
    mode:
      parsedAiConfig.mode === 'cloud' ||
      parsedAiConfig.mode === 'proxy' ||
      parsedAiConfig.mode === 'byok'
        ? parsedAiConfig.mode
        : 'mock',
    proxyUrl: typeof parsedAiConfig.proxyUrl === 'string' ? parsedAiConfig.proxyUrl : DEFAULT_AI_CONFIG.proxyUrl,
    byokProvider: parsedAiConfig.byokProvider === 'openai' ? 'openai' : 'gemini',
    byokConsentAccepted: Boolean(parsedAiConfig.byokConsentAccepted),
    byokPersistOnDevice: Boolean(parsedAiConfig.byokPersistOnDevice),
  };

  const theme: ThemeMode =
    rawTheme === 'escuro' || rawTheme === 'sistema' ? rawTheme : 'claro';

  const parsedOnboarding = safeParseJson<Partial<OnboardingProfile>>(rawOnboarding, {});
  const onboarding: OnboardingProfile = normalizeOnboardingProfile(
    DEFAULT_ONBOARDING_PROFILE,
    parsedOnboarding
  );

  return {
    meals: safeParseJson<MealEntry[]>(rawMeals, []),
    hydration: safeParseJson<Record<string, HydrationDay>>(rawHydration, {}),
    profile: { ...DEFAULT_USER_PROFILE, ...safeParseJson<Partial<UserProfile>>(rawProfile, {}) },
    goals: { ...DEFAULT_DAILY_GOALS, ...safeParseJson<Partial<DailyGoals>>(rawGoals, {}) },
    aiConfig,
    theme,
    mealPlan: safeParseJson<DailyMealPlan | null>(rawMealPlan, null),
    onboarding,
    byokApiKey: sessionKey || (aiConfig.byokPersistOnDevice ? rawDeviceKey ?? '' : ''),
  };
}

export async function saveOnboarding(onboarding: OnboardingProfile): Promise<void> {
  await setRawItem(STORAGE_KEYS.onboarding, JSON.stringify(onboarding));
}

export async function saveTheme(theme: ThemeMode): Promise<void> {
  await setRawItem(STORAGE_KEYS.theme, theme);
}

export async function saveMealPlan(mealPlan: DailyMealPlan | null): Promise<void> {
  if (!mealPlan) {
    await removeRawItem(STORAGE_KEYS.mealPlan);
    return;
  }
  await setRawItem(STORAGE_KEYS.mealPlan, JSON.stringify(mealPlan));
}

export async function saveMeals(meals: MealEntry[]): Promise<void> {
  await setRawItem(STORAGE_KEYS.meals, JSON.stringify(meals));
}

export async function saveHydration(hydration: Record<string, HydrationDay>): Promise<void> {
  await setRawItem(STORAGE_KEYS.hydration, JSON.stringify(hydration));
}

export async function saveProfile(profile: UserProfile): Promise<void> {
  await setRawItem(STORAGE_KEYS.profile, JSON.stringify(profile));
}

export async function saveGoals(goals: DailyGoals): Promise<void> {
  await setRawItem(STORAGE_KEYS.goals, JSON.stringify(goals));
}

export async function saveAiConfig(aiConfig: AiConfig): Promise<void> {
  await setRawItem(STORAGE_KEYS.aiConfig, JSON.stringify(aiConfig));
  if (!aiConfig.byokPersistOnDevice) {
    await removeRawItem(STORAGE_KEYS.byokDeviceKey);
  }
}

export async function saveByokApiKey(key: string, persistOnDevice: boolean): Promise<void> {
  const cleanKey = key.trim();
  try {
    if (cleanKey) {
      window.sessionStorage.setItem(STORAGE_KEYS.byokSessionKey, cleanKey);
    } else {
      window.sessionStorage.removeItem(STORAGE_KEYS.byokSessionKey);
    }
  } catch {
    void 0;
  }

  if (persistOnDevice && cleanKey) {
    await setRawItem(STORAGE_KEYS.byokDeviceKey, cleanKey);
  } else {
    await removeRawItem(STORAGE_KEYS.byokDeviceKey);
  }
}

export async function clearByokApiKey(): Promise<void> {
  try {
    window.sessionStorage.removeItem(STORAGE_KEYS.byokSessionKey);
  } catch {
    void 0;
  }
  await removeRawItem(STORAGE_KEYS.byokDeviceKey);
}

export function buildBackupJson(
  state: Omit<PersistedAppState, 'byokApiKey' | 'theme' | 'mealPlan' | 'onboarding'>
): string {
  const backup: NutriVisionBackup = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    meals: state.meals,
    hydration: state.hydration,
    profile: state.profile,
    goals: state.goals,
    aiConfig: {
      mode: state.aiConfig.mode === 'byok' ? 'mock' : state.aiConfig.mode,
      proxyUrl: state.aiConfig.proxyUrl,
      byokProvider: state.aiConfig.byokProvider,
      byokPersistOnDevice: false,
    },
  };
  return JSON.stringify(backup, null, 2);
}

export type BackupParseResult =
  | {
      ok: true;
      data: {
        meals: MealEntry[];
        hydration: Record<string, HydrationDay>;
        profile: UserProfile;
        goals: DailyGoals;
      };
    }
  | { ok: false; error: string };

const VALID_MEAL_TYPES = new Set(['cafe_da_manha', 'almoco', 'jantar', 'lanche']);
const VALID_ACTIVITY = new Set(['sedentario', 'leve', 'moderado', 'intenso', 'muito_intenso']);
const VALID_OBJECTIVE = new Set(['emagrecer', 'manter', 'ganhar_massa']);

function isSafeThumbnailUrl(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined;
  if (
    url.startsWith('data:image/jpeg;base64,') ||
    url.startsWith('data:image/png;base64,') ||
    url.startsWith('data:image/webp;base64,')
  ) {
    return url.length <= 500_000 ? url : undefined;
  }
  return undefined;
}

export function parseAndValidateBackupJson(rawText: string): BackupParseResult {
  if (!rawText || rawText.length > 15 * 1024 * 1024) {
    return { ok: false, error: 'Arquivo de backup vazio ou grande demais.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Arquivo JSON inválido ou corrompido.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Estrutura de backup não reconhecida.' };
  }

  const root = parsed as Record<string, unknown>;
  if (root.schemaVersion !== 1 || !Array.isArray(root.meals)) {
    return { ok: false, error: 'Versão de backup incompatível com este aplicativo.' };
  }

  const sanitizedMeals: MealEntry[] = [];
  for (const rawMeal of root.meals.slice(0, 1000)) {
    if (!rawMeal || typeof rawMeal !== 'object' || Array.isArray(rawMeal)) continue;
    const m = rawMeal as Record<string, unknown>;
    if (typeof m.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(m.date)) continue;
    if (!Array.isArray(m.itens) || m.itens.length === 0) continue;

    const itens = m.itens
      .slice(0, 30)
      .map((rawItem) => {
        if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) return null;
        const i = rawItem as Record<string, unknown>;
        const nome = sanitizePlainText(i.nome, 80);
        if (!nome) return null;
        const gramas = round1(clampNumber(Number(i.gramas_estimadas), 0, 3000));
        const kcal = round1(clampNumber(Number(i.kcal), 0, 5000));
        const carboidratos_g = round1(clampNumber(Number(i.carboidratos_g), 0, 1000));
        const proteinas_g = round1(clampNumber(Number(i.proteinas_g), 0, 500));
        const gorduras_g = round1(clampNumber(Number(i.gorduras_g), 0, 500));
        const fibras_g = round1(clampNumber(Number(i.fibras_g ?? 0), 0, 300));
        const factor = gramas > 0 ? 100 / gramas : 0;

        const rawPer100 = i.por100g as Record<string, unknown> | undefined;
        const por100g = rawPer100 && typeof rawPer100 === 'object'
          ? {
              kcal: clampNumber(Number(rawPer100.kcal), 0, 1000),
              carboidratos_g: clampNumber(Number(rawPer100.carboidratos_g), 0, 100),
              proteinas_g: clampNumber(Number(rawPer100.proteinas_g), 0, 100),
              gorduras_g: clampNumber(Number(rawPer100.gorduras_g), 0, 100),
              fibras_g: clampNumber(Number(rawPer100.fibras_g ?? 0), 0, 100),
            }
          : {
              kcal: kcal * factor,
              carboidratos_g: carboidratos_g * factor,
              proteinas_g: proteinas_g * factor,
              gorduras_g: gorduras_g * factor,
              fibras_g: fibras_g * factor,
            };

        const origem: FoodOrigin =
          i.origem === 'ia' || i.origem === 'manual' ? i.origem : 'taco';

        return {
          id: typeof i.id === 'string' && i.id ? sanitizePlainText(i.id, 40) : generateId('food'),
          nome,
          gramas_estimadas: gramas,
          unidade: inferFoodUnit(nome, i.unidade),
          kcal,
          carboidratos_g,
          proteinas_g,
          gorduras_g,
          fibras_g,
          por100g,
          origem,
        } satisfies FoodItem;
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    if (itens.length === 0) continue;

    sanitizedMeals.push({
      id: typeof m.id === 'string' && m.id ? sanitizePlainText(m.id, 40) : generateId('meal'),
      date: m.date,
      time: typeof m.time === 'string' && /^\d{2}:\d{2}$/.test(m.time) ? m.time : '12:00',
      tipo: VALID_MEAL_TYPES.has(String(m.tipo)) ? (m.tipo as MealEntry['tipo']) : 'almoco',
      itens,
      totais: sumMacros(itens),
      thumbnailDataUrl: isSafeThumbnailUrl(m.thumbnailDataUrl),
      aiMode:
        m.aiMode === 'cloud' || m.aiMode === 'proxy' || m.aiMode === 'byok' || m.aiMode === 'manual'
          ? m.aiMode
          : 'mock',
      observacao: sanitizePlainText(m.observacao, 260) || undefined,
      createdAt: typeof m.createdAt === 'string' ? m.createdAt : new Date().toISOString(),
      updatedAt: typeof m.updatedAt === 'string' ? m.updatedAt : new Date().toISOString(),
    });
  }

  const sanitizedHydration: Record<string, HydrationDay> = {};
  if (root.hydration && typeof root.hydration === 'object' && !Array.isArray(root.hydration)) {
    for (const [dateKey, value] of Object.entries(root.hydration as Record<string, unknown>)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !value || typeof value !== 'object') continue;
      const day = value as Record<string, unknown>;
      const rawRegistros = Array.isArray(day.registros) ? day.registros : [];
      const registros = rawRegistros
        .slice(0, 100)
        .map((r) => {
          if (!r || typeof r !== 'object') return null;
          const rec = r as Record<string, unknown>;
          const ml = Math.round(clampNumber(Number(rec.ml), 10, 5000));
          return {
            id: typeof rec.id === 'string' ? sanitizePlainText(rec.id, 40) : generateId('hyd'),
            ml,
            time: typeof rec.time === 'string' && /^\d{2}:\d{2}$/.test(rec.time) ? rec.time : '12:00',
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
      sanitizedHydration[dateKey] = {
        date: dateKey,
        totalMl: registros.reduce((acc, r) => acc + r.ml, 0),
        registros,
      };
    }
  }

  const rawProfile = (root.profile && typeof root.profile === 'object'
    ? root.profile
    : {}) as Record<string, unknown>;
  const profile: UserProfile = {
    pesoKg: clampNumber(Number(rawProfile.pesoKg ?? DEFAULT_USER_PROFILE.pesoKg), 30, 300),
    alturaCm: clampNumber(Number(rawProfile.alturaCm ?? DEFAULT_USER_PROFILE.alturaCm), 120, 230),
    idade: Math.round(clampNumber(Number(rawProfile.idade ?? DEFAULT_USER_PROFILE.idade), 14, 110)),
    sexo: rawProfile.sexo === 'feminino' ? 'feminino' : 'masculino',
    atividade: VALID_ACTIVITY.has(String(rawProfile.atividade))
      ? (rawProfile.atividade as UserProfile['atividade'])
      : DEFAULT_USER_PROFILE.atividade,
    objetivo: VALID_OBJECTIVE.has(String(rawProfile.objetivo))
      ? (rawProfile.objetivo as UserProfile['objetivo'])
      : DEFAULT_USER_PROFILE.objetivo,
  };

  const rawGoals = (root.goals && typeof root.goals === 'object'
    ? root.goals
    : {}) as Record<string, unknown>;
  const goals: DailyGoals = {
    modo: rawGoals.modo === 'manual' ? 'manual' : 'automatico',
    kcal: Math.round(clampNumber(Number(rawGoals.kcal ?? DEFAULT_DAILY_GOALS.kcal), 800, 10000)),
    carboidratos_g: Math.round(clampNumber(Number(rawGoals.carboidratos_g ?? DEFAULT_DAILY_GOALS.carboidratos_g), 20, 1500)),
    proteinas_g: Math.round(clampNumber(Number(rawGoals.proteinas_g ?? DEFAULT_DAILY_GOALS.proteinas_g), 20, 600)),
    gorduras_g: Math.round(clampNumber(Number(rawGoals.gorduras_g ?? DEFAULT_DAILY_GOALS.gorduras_g), 15, 400)),
    fibras_g: Math.round(clampNumber(Number(rawGoals.fibras_g ?? DEFAULT_DAILY_GOALS.fibras_g), 5, 150)),
    aguaMl: Math.round(clampNumber(Number(rawGoals.aguaMl ?? DEFAULT_DAILY_GOALS.aguaMl), 500, 8000)),
  };

  return {
    ok: true,
    data: { meals: sanitizedMeals, hydration: sanitizedHydration, profile, goals },
  };
}

export async function clearAllLocalData(): Promise<void> {
  await Promise.all([
    removeRawItem(STORAGE_KEYS.meals),
    removeRawItem(STORAGE_KEYS.hydration),
    removeRawItem(STORAGE_KEYS.profile),
    removeRawItem(STORAGE_KEYS.goals),
    removeRawItem(STORAGE_KEYS.aiConfig),
    removeRawItem(STORAGE_KEYS.mealPlan),
    removeRawItem(STORAGE_KEYS.onboarding),
    clearByokApiKey(),
  ]);
}
