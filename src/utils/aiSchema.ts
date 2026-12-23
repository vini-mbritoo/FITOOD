import type { FoodItem, FoodOrigin } from '../types/nutrition';
import { clampNumber, createFoodItemFromPer100g, generateId, inferFoodUnit, round1 } from './nutrition';

const MAX_FOOD_ITEMS = 20;
const MAX_NAME_LENGTH = 80;
const MAX_OBSERVATION_LENGTH = 260;

export function sanitizePlainText(raw: unknown, maxLength: number): string {
  if (typeof raw !== 'string') return '';
  const withoutTags = raw.replace(/<[^>]*>/g, ' ');
  const withoutControls = Array.from(withoutTags)
    .filter((char) => {
      const code = char.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join('');
  return withoutControls.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

function parseFiniteNonNegative(raw: unknown, min: number, max: number): number | null {
  if (typeof raw !== 'number' && typeof raw !== 'string') return null;
  const parsed = typeof raw === 'number' ? raw : Number(raw.replace(',', '.'));
  if (!Number.isFinite(parsed)) return null;
  return round1(clampNumber(parsed, min, max));
}

function extractJsonObjectFromText(text: string): unknown {
  const trimmed = text.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;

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

export type AiValidationResult =
  | { ok: true; items: FoodItem[]; observacao?: string }
  | { ok: false; error: string };

export function validateAiMealResponse(raw: unknown, origin: FoodOrigin = 'ia'): AiValidationResult {
  let payload: unknown = raw;

  if (typeof raw === 'string') {
    if (!raw.trim()) {
      return { ok: false, error: 'A análise retornou uma resposta vazia.' };
    }
    try {
      payload = extractJsonObjectFromText(raw);
    } catch {
      return {
        ok: false,
        error: 'Não foi possível interpretar o formato retornado pela análise. Tente novamente ou adicione manualmente.',
      };
    }
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, error: 'Resposta da análise fora do formato esperado.' };
  }

  const record = payload as Record<string, unknown>;
  const rawList = record.alimentos;

  if (!Array.isArray(rawList) || rawList.length === 0) {
    return {
      ok: false,
      error: 'Nenhum alimento foi identificado na imagem. Tire outra foto mais iluminada ou adicione manualmente.',
    };
  }

  const items: FoodItem[] = [];
  for (const entry of rawList.slice(0, MAX_FOOD_ITEMS)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const item = entry as Record<string, unknown>;

    const nome = sanitizePlainText(item.nome, MAX_NAME_LENGTH);
    if (!nome) continue;

    const gramas = parseFiniteNonNegative(item.gramas_estimadas, 1, 3000);
    const kcal = parseFiniteNonNegative(item.kcal, 0, 5000);
    const carb = parseFiniteNonNegative(item.carboidratos_g, 0, 1000);
    const prot = parseFiniteNonNegative(item.proteinas_g, 0, 500);
    const gord = parseFiniteNonNegative(item.gorduras_g, 0, 500);
    const fib = parseFiniteNonNegative(item.fibras_g ?? 0, 0, 300);

    if (gramas === null || kcal === null || carb === null || prot === null || gord === null || fib === null) {
      continue;
    }

    const factorTo100g = 100 / gramas;
    const medidaCaseira = sanitizePlainText(item.medida_caseira, 50) || undefined;
    items.push(
      createFoodItemFromPer100g(
        nome,
        gramas,
        {
          kcal: kcal * factorTo100g,
          carboidratos_g: carb * factorTo100g,
          proteinas_g: prot * factorTo100g,
          gorduras_g: gord * factorTo100g,
          fibras_g: fib * factorTo100g,
        },
        origin,
        generateId('food'),
        inferFoodUnit(nome, item.unidade),
        medidaCaseira
      )
    );
  }

  if (items.length === 0) {
    return {
      ok: false,
      error: 'Os itens retornados pela análise não passaram na validação nutricional. Adicione os alimentos manualmente.',
    };
  }

  const observacaoClean = sanitizePlainText(record.observacao, MAX_OBSERVATION_LENGTH);
  return {
    ok: true,
    items,
    observacao: observacaoClean || undefined,
  };
}
