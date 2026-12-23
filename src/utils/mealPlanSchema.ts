import type {
  AiMode,
  DietType,
  FoodOrigin,
  GoalObjective,
  MealPlanOption,
  MealPlanSection,
  MealPlanSlotId,
} from '../types/nutrition';
import { sanitizePlainText, validateAiMealResponse } from './aiSchema';
import { generateId, sumMacros } from './nutrition';

const SLOT_META: Record<
  MealPlanSlotId,
  { titulo: string; subtitulo?: string; horarioSugerido: string; opcional?: boolean }
> = {
  cafe_da_manha: {
    titulo: 'Café da Manhã',
    subtitulo: 'Energia equilibrada para começar o dia',
    horarioSugerido: '07:00',
  },
  lanche_manha: {
    titulo: 'Lanche da Manhã',
    subtitulo: 'Opcional para manter energia e evitar fome exagerada no almoço',
    horarioSugerido: '10:00',
    opcional: true,
  },
  almoco: {
    titulo: 'Almoço',
    subtitulo: 'Base principal com proteína, fibra e carboidrato',
    horarioSugerido: '13:00',
  },
  lanche_tarde: {
    titulo: 'Lanche da Tarde',
    subtitulo: 'Opcional para manter a saciedade ou apoiar seu treino',
    horarioSugerido: '16:00',
    opcional: true,
  },
  lanche: {
    titulo: 'Lanche da Tarde',
    subtitulo: 'Opcional para manter a saciedade até o jantar',
    horarioSugerido: '16:00',
    opcional: true,
  },
  jantar: {
    titulo: 'Jantar',
    subtitulo: 'Refeição completa e leve para fechar a meta',
    horarioSugerido: '19:00',
  },
  ceia: {
    titulo: 'Ceia',
    subtitulo: 'Opcional leve antes de dormir — pule se não sentir fome',
    horarioSugerido: '22:00',
    opcional: true,
  },
  refeicao_livre: {
    titulo: 'Refeição Livre',
    subtitulo: 'Alimentos leves para qualquer hora, sem pesar na meta',
    horarioSugerido: 'Qualquer hora',
  },
};

const SLOT_ORDER: MealPlanSlotId[] = [
  'cafe_da_manha',
  'lanche_manha',
  'almoco',
  'lanche_tarde',
  'lanche',
  'jantar',
  'ceia',
  'refeicao_livre',
];

const VALID_DIETS = new Set<DietType>([
  'onivora',
  'vegetariana',
  'vegana',
  'pescetariana',
  'low_carb',
  'cetogenica',
]);

function extractJsonFromText(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error('JSON inválido');
  }
}

export type MealPlanValidationResult =
  | { ok: true; plan: DailyMealPlan }
  | { ok: false; error: string };

import type { DailyMealPlan } from '../types/nutrition';

function sanitizeSubstituicoes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 6)
    .map((item) => sanitizePlainText(item, 120))
    .filter(Boolean);
}

export function validateMealPlanResponse(
  raw: unknown,
  meta: {
    aiMode: AiMode;
    objetivo: GoalObjective;
    tipoDieta?: DietType;
    includeSnack?: boolean;
    preferences: string;
    motivacaoResumo?: string;
    precaucoes?: string[];
    origin?: FoodOrigin;
  }
): MealPlanValidationResult {
  let payload: unknown = raw;
  if (typeof raw === 'string') {
    if (!raw.trim()) {
      return { ok: false, error: 'O assistente retornou um cardápio vazio.' };
    }
    try {
      payload = extractJsonFromText(raw);
    } catch {
      return {
        ok: false,
        error: 'Não foi possível ler o cardápio retornado pela IA. Tente gerar novamente.',
      };
    }
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, error: 'Resposta do cardápio fora do formato esperado.' };
  }

  const root = payload as Record<string, unknown>;
  const rawSections =
    root.secoes && typeof root.secoes === 'object' && !Array.isArray(root.secoes)
      ? (root.secoes as Record<string, unknown>)
      : root;

  const hasNewAfternoonSnack =
    rawSections.lanche_tarde &&
    typeof rawSections.lanche_tarde === 'object' &&
    !Array.isArray(rawSections.lanche_tarde);

  const origin = meta.origin ?? (meta.aiMode === 'mock' ? 'taco' : 'ia');
  const sections: MealPlanSection[] = [];

  for (const slotId of SLOT_ORDER) {
    if (slotId === 'lanche' && hasNewAfternoonSnack) continue;
    if (slotId === 'lanche' && meta.includeSnack === false) continue;

    const rawSlot = rawSections[slotId];
    if (!rawSlot || typeof rawSlot !== 'object' || Array.isArray(rawSlot)) continue;

    const slotRecord = rawSlot as Record<string, unknown>;
    const slotMeta = SLOT_META[slotId];
    const slotDica = sanitizePlainText(slotRecord.dica, 180) || undefined;

    const opcoes: MealPlanOption[] = [];

    if (slotId !== 'refeicao_livre' && Array.isArray(slotRecord.opcoes)) {
      slotRecord.opcoes.slice(0, 4).forEach((rawOpt, idx) => {
        if (!rawOpt || typeof rawOpt !== 'object' || Array.isArray(rawOpt)) return;
        const optRec = rawOpt as Record<string, unknown>;
        const list = Array.isArray(optRec.alimentos)
          ? optRec.alimentos
          : Array.isArray(optRec.itens)
            ? optRec.itens
            : [];
        const validated = validateAiMealResponse({ alimentos: list }, origin);
        if (!validated.ok) return;

        const titulo = sanitizePlainText(optRec.titulo, 50) || `Opção ${idx + 1}`;
        const dica = sanitizePlainText(optRec.dica, 160) || slotDica;
        const substituicoes = sanitizeSubstituicoes(optRec.substituicoes);

        opcoes.push({
          id: `${slotId}-opt-${idx + 1}`,
          titulo,
          dica,
          substituicoes: substituicoes.length > 0 ? substituicoes : undefined,
          itens: validated.items,
          totais: sumMacros(validated.items),
        });
      });
    }

    if (opcoes.length === 0) {
      const alimentosList = Array.isArray(slotRecord.alimentos)
        ? slotRecord.alimentos
        : Array.isArray(slotRecord.itens)
          ? slotRecord.itens
          : [];
      const validated = validateAiMealResponse({ alimentos: alimentosList }, origin);
      if (!validated.ok) continue;

      const substituicoes = sanitizeSubstituicoes(slotRecord.substituicoes);
      opcoes.push({
        id: `${slotId}-opt-1`,
        titulo: 'Opção 1',
        dica: slotDica,
        substituicoes: substituicoes.length > 0 ? substituicoes : undefined,
        itens: validated.items,
        totais: sumMacros(validated.items),
      });
    }

    const primary = opcoes[0];
    const parsedMetaKcal = Number(slotRecord.metaKcal);
    const metaKcal =
      slotId === 'refeicao_livre'
        ? undefined
        : Number.isFinite(parsedMetaKcal) && parsedMetaKcal > 0
          ? Math.round(parsedMetaKcal)
          : Math.round(primary.totais.kcal);

    sections.push({
      id: slotId,
      titulo: slotMeta.titulo,
      subtitulo: slotMeta.subtitulo,
      horarioSugerido: sanitizePlainText(slotRecord.horarioSugerido, 24) || slotMeta.horarioSugerido,
      metaKcal,
      opcional: slotMeta.opcional,
      dica: primary.dica ?? slotDica,
      opcoes: slotId === 'refeicao_livre' ? undefined : opcoes,
      itens: primary.itens,
      totais: primary.totais,
    });
  }

  const mainSections = sections.filter((s) => s.id !== 'refeicao_livre');
  if (mainSections.length === 0) {
    return {
      ok: false,
      error: 'O cardápio retornado não trouxe refeições válidas. Tente gerar novamente.',
    };
  }

  const totaisPlanejados = sumMacros(mainSections.flatMap((s) => s.itens));

  const precautionSet = new Set<string>();
  const rawPrecaucoes = Array.isArray(root.precaucoes) ? root.precaucoes : [];
  for (const p of [...(meta.precaucoes ?? []), ...rawPrecaucoes]) {
    const clean = sanitizePlainText(p, 220);
    if (clean) precautionSet.add(clean);
    if (precautionSet.size >= 8) break;
  }

  const resolvedDiet: DietType | undefined =
    typeof root.tipoDieta === 'string' && VALID_DIETS.has(root.tipoDieta as DietType)
      ? (root.tipoDieta as DietType)
      : meta.tipoDieta;

  return {
    ok: true,
    plan: {
      id: generateId('plan'),
      generatedAt: new Date().toISOString(),
      aiMode: meta.aiMode,
      objetivo: meta.objetivo,
      tipoDieta: resolvedDiet,
      includeSnack: meta.includeSnack ?? true,
      preferences: sanitizePlainText(meta.preferences, 160),
      observacao: sanitizePlainText(root.observacao, 260) || undefined,
      motivacaoResumo: sanitizePlainText(meta.motivacaoResumo, 260) || undefined,
      precaucoes: precautionSet.size > 0 ? Array.from(precautionSet) : undefined,
      secoes: sections,
      totaisPlanejados,
    },
  };
}
