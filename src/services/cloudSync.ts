import type {
  DailyGoals,
  DailyMealPlan,
  HydrationDay,
  HydrationEntry,
  MealEntry,
  OnboardingProfile,
  ThemeMode,
  UserProfile,
} from '../types/nutrition';
import { DEFAULT_DAILY_GOALS, DEFAULT_USER_PROFILE } from '../utils/nutrition';
import { normalizeOnboardingProfile } from '../utils/onboarding';
import { DEFAULT_ONBOARDING_PROFILE } from './storage';
import { SUPABASE_ANON_KEY, SUPABASE_URL, isCloudConfigured, supabase } from './supabaseClient';

export interface CloudSnapshot {
  profile: UserProfile | null;
  goals: DailyGoals | null;
  theme: ThemeMode | null;
  onboarding: OnboardingProfile | null;
  meals: MealEntry[] | null;
  hydration: Record<string, HydrationDay> | null;
  mealPlan: DailyMealPlan | null;
}

export async function pullCloudState(userId: string): Promise<CloudSnapshot> {
  if (!isCloudConfigured || !supabase || !userId) {
    return {
      profile: null,
      goals: null,
      theme: null,
      onboarding: null,
      meals: null,
      hydration: null,
      mealPlan: null,
    };
  }

  const [profileRes, mealsRes, hydrationRes, planRes] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase
      .from('meals')
      .select('*')
      .eq('user_id', userId)
      .order('meal_date', { ascending: false })
      .order('meal_time', { ascending: false })
      .limit(300),
    supabase
      .from('hydration_logs')
      .select('*')
      .eq('user_id', userId)
      .order('log_date', { ascending: false })
      .limit(500),
    supabase
      .from('meal_plans')
      .select('*')
      .eq('user_id', userId)
      .order('generated_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  let profile: UserProfile | null = null;
  let goals: DailyGoals | null = null;
  let theme: ThemeMode | null = null;
  let onboarding: OnboardingProfile | null = null;

  if (profileRes.data) {
    const p = profileRes.data as Record<string, unknown>;
    profile = {
      pesoKg: Number(p.peso_kg ?? DEFAULT_USER_PROFILE.pesoKg),
      alturaCm: Number(p.altura_cm ?? DEFAULT_USER_PROFILE.alturaCm),
      idade: Number(p.idade ?? DEFAULT_USER_PROFILE.idade),
      sexo: p.sexo === 'masculino' ? 'masculino' : 'feminino',
      atividade: (p.atividade as UserProfile['atividade']) ?? DEFAULT_USER_PROFILE.atividade,
      objetivo: (p.objetivo as UserProfile['objetivo']) ?? DEFAULT_USER_PROFILE.objetivo,
    };
    goals = {
      modo: p.goals_modo === 'manual' ? 'manual' : 'automatico',
      kcal: Number(p.goals_kcal ?? DEFAULT_DAILY_GOALS.kcal),
      carboidratos_g: Number(p.goals_carboidratos_g ?? DEFAULT_DAILY_GOALS.carboidratos_g),
      proteinas_g: Number(p.goals_proteinas_g ?? DEFAULT_DAILY_GOALS.proteinas_g),
      gorduras_g: Number(p.goals_gorduras_g ?? DEFAULT_DAILY_GOALS.gorduras_g),
      fibras_g: Number(p.goals_fibras_g ?? DEFAULT_DAILY_GOALS.fibras_g),
      aguaMl: Number(p.goals_agua_ml ?? DEFAULT_DAILY_GOALS.aguaMl),
    };
    theme = p.theme === 'escuro' || p.theme === 'sistema' ? p.theme : 'claro';

    if (p.onboarding_data && typeof p.onboarding_data === 'object' && !Array.isArray(p.onboarding_data)) {
      const rawOb = p.onboarding_data as Partial<OnboardingProfile>;
      onboarding = normalizeOnboardingProfile(DEFAULT_ONBOARDING_PROFILE, {
        ...rawOb,
        completed: Boolean(p.onboarding_completed ?? rawOb.completed),
      });
    }
  }

  let meals: MealEntry[] | null = null;
  if (Array.isArray(mealsRes.data)) {
    meals = mealsRes.data.map((row) => {
      const m = row as Record<string, unknown>;
      return {
        id: String(m.id),
        date: String(m.meal_date),
        time: String(m.meal_time),
        tipo: m.tipo as MealEntry['tipo'],
        itens: Array.isArray(m.itens) ? (m.itens as MealEntry['itens']) : [],
        totais: (m.totais as MealEntry['totais']) ?? {
          kcal: 0,
          carboidratos_g: 0,
          proteinas_g: 0,
          gorduras_g: 0,
          fibras_g: 0,
        },
        thumbnailDataUrl: typeof m.thumbnail_data_url === 'string' ? m.thumbnail_data_url : undefined,
        aiMode: (m.ai_mode as MealEntry['aiMode']) ?? 'cloud',
        observacao: typeof m.observacao === 'string' ? m.observacao : undefined,
        createdAt: String(m.created_at ?? new Date().toISOString()),
        updatedAt: String(m.updated_at ?? new Date().toISOString()),
      };
    });
  }

  let hydration: Record<string, HydrationDay> | null = null;
  if (Array.isArray(hydrationRes.data)) {
    const map: Record<string, HydrationDay> = {};
    for (const row of hydrationRes.data) {
      const r = row as Record<string, unknown>;
      const date = String(r.log_date);
      const entry: HydrationEntry = {
        id: String(r.id),
        ml: Number(r.ml ?? 0),
        time: String(r.log_time ?? '12:00'),
      };
      if (!map[date]) {
        map[date] = { date, totalMl: 0, registros: [] };
      }
      map[date].registros.push(entry);
    }
    for (const day of Object.values(map)) {
      day.registros.sort((a, b) => a.time.localeCompare(b.time));
      day.totalMl = day.registros.reduce((acc, item) => acc + item.ml, 0);
    }
    hydration = map;
  }

  let mealPlan: DailyMealPlan | null = null;
  if (planRes.data) {
    const pl = planRes.data as Record<string, unknown>;
    mealPlan = {
      id: String(pl.id),
      generatedAt: String(pl.generated_at ?? new Date().toISOString()),
      aiMode: (pl.ai_mode as DailyMealPlan['aiMode']) ?? 'cloud',
      objetivo: (pl.objetivo as DailyMealPlan['objetivo']) ?? 'manter',
      includeSnack: Boolean(pl.include_snack ?? true),
      preferences: String(pl.preferences ?? ''),
      observacao: typeof pl.observacao === 'string' ? pl.observacao : undefined,
      secoes: Array.isArray(pl.secoes) ? (pl.secoes as DailyMealPlan['secoes']) : [],
      totaisPlanejados: (pl.totais_planejados as DailyMealPlan['totaisPlanejados']) ?? {
        kcal: 0,
        carboidratos_g: 0,
        proteinas_g: 0,
        gorduras_g: 0,
        fibras_g: 0,
      },
    };
  }

  return { profile, goals, theme, onboarding, meals, hydration, mealPlan };
}

export async function syncProfileToCloud(
  userId: string,
  profile: UserProfile,
  goals: DailyGoals,
  theme: ThemeMode,
  onboarding?: OnboardingProfile
): Promise<void> {
  if (!isCloudConfigured || !supabase || !userId) return;
  try {
    await supabase.from('profiles').upsert(
      {
        id: userId,
        peso_kg: profile.pesoKg,
        altura_cm: profile.alturaCm,
        idade: profile.idade,
        sexo: profile.sexo,
        atividade: profile.atividade,
        objetivo: profile.objetivo,
        goals_modo: goals.modo,
        goals_kcal: goals.kcal,
        goals_carboidratos_g: goals.carboidratos_g,
        goals_proteinas_g: goals.proteinas_g,
        goals_gorduras_g: goals.gorduras_g,
        goals_fibras_g: goals.fibras_g,
        goals_agua_ml: goals.aguaMl,
        theme,
        ...(onboarding
          ? {
              onboarding_completed: onboarding.completed,
              onboarding_data: onboarding,
            }
          : {}),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
  } catch {
    return;
  }
}

export async function upsertMealToCloud(userId: string, meal: MealEntry): Promise<void> {
  if (!isCloudConfigured || !supabase || !userId) return;
  try {
    await supabase.from('meals').upsert(
      {
        user_id: userId,
        id: meal.id,
        meal_date: meal.date,
        meal_time: meal.time,
        tipo: meal.tipo,
        itens: meal.itens,
        totais: meal.totais,
        thumbnail_data_url: meal.thumbnailDataUrl ?? null,
        ai_mode: meal.aiMode,
        observacao: meal.observacao ?? null,
        created_at: meal.createdAt,
        updated_at: meal.updatedAt,
      },
      { onConflict: 'user_id,id' }
    );
  } catch {
    return;
  }
}

export async function deleteMealFromCloud(userId: string, mealId: string): Promise<void> {
  if (!isCloudConfigured || !supabase || !userId) return;
  try {
    await supabase.from('meals').delete().eq('user_id', userId).eq('id', mealId);
  } catch {
    return;
  }
}

export async function insertHydrationToCloud(
  userId: string,
  date: string,
  entry: HydrationEntry
): Promise<void> {
  if (!isCloudConfigured || !supabase || !userId) return;
  try {
    await supabase.from('hydration_logs').insert({
      user_id: userId,
      id: entry.id,
      log_date: date,
      log_time: entry.time,
      ml: entry.ml,
    });
  } catch {
    return;
  }
}

export async function deleteHydrationFromCloud(userId: string, entryId: string): Promise<void> {
  if (!isCloudConfigured || !supabase || !userId) return;
  try {
    await supabase.from('hydration_logs').delete().eq('user_id', userId).eq('id', entryId);
  } catch {
    return;
  }
}

export async function saveMealPlanToCloud(userId: string, plan: DailyMealPlan): Promise<void> {
  if (!isCloudConfigured || !supabase || !userId) return;
  try {
    await supabase.from('meal_plans').upsert(
      {
        user_id: userId,
        id: plan.id,
        generated_at: plan.generatedAt,
        ai_mode: plan.aiMode,
        objetivo: plan.objetivo,
        include_snack: plan.includeSnack,
        preferences: plan.preferences,
        observacao: plan.observacao ?? null,
        secoes: plan.secoes,
        totais_planejados: plan.totaisPlanejados,
      },
      { onConflict: 'user_id,id' }
    );
  } catch {
    return;
  }
}

export async function deleteCloudAccount(accessToken: string): Promise<{ ok: boolean; error?: string }> {
  if (!isCloudConfigured || !SUPABASE_URL || !accessToken) {
    return { ok: false, error: 'Sessão de nuvem indisponível para exclusão.' };
  }

  try {
    const response = await fetch(`${SUPABASE_URL}/functions/v1/delete-account`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        apikey: SUPABASE_ANON_KEY,
        'Content-Type': 'application/json',
      },
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      return {
        ok: false,
        error: body.error ?? 'Não foi possível excluir sua conta agora. Tente novamente.',
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Sem conexão com o servidor para excluir a conta.' };
  }
}
