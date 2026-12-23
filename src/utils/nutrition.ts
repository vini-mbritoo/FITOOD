import type {
  ActivityLevel,
  DailyGoals,
  FoodItem,
  FoodNutrientPer100g,
  FoodOrigin,
  FoodUnit,
  GoalObjective,
  MacroTotals,
  MealEntry,
  UserProfile,
} from '../types/nutrition';

export const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentario: 1.2,
  leve: 1.375,
  moderado: 1.55,
  intenso: 1.725,
  muito_intenso: 1.9,
};

export const ACTIVITY_LABELS: Record<ActivityLevel, { label: string; detail: string }> = {
  sedentario: { label: 'Sedentário', detail: 'Pouco ou nenhum exercício semanal' },
  leve: { label: 'Leve', detail: 'Exercício leve 1–3 dias/semana' },
  moderado: { label: 'Moderado', detail: 'Exercício moderado 3–5 dias/semana' },
  intenso: { label: 'Intenso', detail: 'Treino intenso 6–7 dias/semana' },
  muito_intenso: { label: 'Muito intenso', detail: 'Rotina física pesada ou 2x/dia' },
};

export const OBJECTIVE_MULTIPLIERS: Record<GoalObjective, number> = {
  emagrecer: 0.85,
  manter: 1.0,
  ganhar_massa: 1.12,
};

export const OBJECTIVE_LABELS: Record<GoalObjective, { label: string; detail: string }> = {
  emagrecer: { label: 'Reduzir gordura', detail: 'Déficit moderado (-15%)' },
  manter: { label: 'Manter peso', detail: 'Equilíbrio calórico' },
  ganhar_massa: { label: 'Ganhar massa', detail: 'Superávit leve (+12%)' },
};

export const DEFAULT_USER_PROFILE: UserProfile = {
  pesoKg: 72,
  alturaCm: 172,
  idade: 30,
  sexo: 'masculino',
  atividade: 'moderado',
  objetivo: 'manter',
};

export function round1(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10) / 10;
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function generateId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}

export interface MifflinCalculationResult {
  bmr: number;
  tdee: number;
  targetKcal: number;
  clampedMin: boolean;
  goals: Omit<DailyGoals, 'modo'>;
}

export function calculateMifflinStJeor(profile: UserProfile): MifflinCalculationResult {
  const peso = clampNumber(profile.pesoKg, 30, 300);
  const altura = clampNumber(profile.alturaCm, 120, 230);
  const idade = clampNumber(profile.idade, 14, 110);

  const sexOffset = profile.sexo === 'masculino' ? 5 : -161;
  const bmr = Math.round(10 * peso + 6.25 * altura - 5 * idade + sexOffset);
  const tdee = Math.round(bmr * ACTIVITY_MULTIPLIERS[profile.atividade]);

  const rawTarget = Math.round(tdee * OBJECTIVE_MULTIPLIERS[profile.objetivo]);
  const safeMinKcal = profile.sexo === 'masculino' ? 1500 : 1200;
  const clampedMin = rawTarget < safeMinKcal;
  const targetKcal = Math.max(safeMinKcal, rawTarget);

  const proteinas_g = Math.round(peso * 1.8);
  const gorduras_g = Math.round((targetKcal * 0.25) / 9);
  const remainingKcalForCarb = Math.max(0, targetKcal - proteinas_g * 4 - gorduras_g * 9);
  const carboidratos_g = Math.round(remainingKcalForCarb / 4);
  const fibras_g = profile.sexo === 'masculino' ? 35 : 28;
  const aguaMl = Math.round(clampNumber(peso * 35, 1500, 4500) / 50) * 50;

  return {
    bmr,
    tdee,
    targetKcal,
    clampedMin,
    goals: {
      kcal: targetKcal,
      carboidratos_g,
      proteinas_g,
      gorduras_g,
      fibras_g,
      aguaMl,
    },
  };
}

export const DEFAULT_DAILY_GOALS: DailyGoals = {
  modo: 'automatico',
  ...calculateMifflinStJeor(DEFAULT_USER_PROFILE).goals,
};

const LIQUID_KEYWORDS_REGEX =
  /\b(cerveja|chopp|chope|vinho|suco|refrigerante|refri|cafe|cha|leite|bebida|vitamina|shake|smoothie|agua|energetico|isotonico|caldo|sopa|kombucha|achocolatado|caipirinha|drink|whisky|vodka|gin|espumante|cidra|mate|guarana|coca|pepsi|fanta|sprite)\b/;

export function inferFoodUnit(nome: string, explicitUnit?: unknown): FoodUnit {
  if (explicitUnit === 'ml') return 'ml';
  if (explicitUnit === 'g') return 'g';
  const normalized = nome
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return LIQUID_KEYWORDS_REGEX.test(normalized) ? 'ml' : 'g';
}

function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? `1 ${singular}` : `${count} ${plural}`;
}

export function estimateHouseholdMeasure(
  nome: string,
  amount: number,
  explicitUnit?: FoodUnit
): string {
  const safeAmount = Math.max(1, Number.isFinite(amount) ? amount : 1);
  const unit = inferFoodUnit(nome, explicitUnit);
  const n = nome
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (/\b(azeite|oleo|manteiga)\b/.test(n)) {
    if (safeAmount <= 7) return '1 colher de chá';
    if (safeAmount <= 14) return '1 colher de sopa';
    return pluralize(Math.max(2, Math.round(safeAmount / 10)), 'colher de sopa', 'colheres de sopa');
  }

  if (unit === 'ml') {
    if (/\b(cafe|cha|mate)\b/.test(n)) {
      if (safeAmount <= 120) return '1 xícara pequena';
      if (safeAmount <= 220) return '1 xícara';
      if (safeAmount <= 340) return '1 caneca grande';
      return pluralize(Math.max(2, Math.round(safeAmount / 200)), 'xícara', 'xícaras');
    }
    if (safeAmount <= 60) {
      return pluralize(Math.max(1, Math.round(safeAmount / 15)), 'colher de sopa', 'colheres de sopa');
    }
    if (safeAmount <= 220) return '1 copo americano';
    if (safeAmount <= 320) return '1 copo grande';
    if (safeAmount <= 380) return '1 lata (ou copo grande)';
    return pluralize(Math.max(2, Math.round(safeAmount / 200)), 'copo', 'copos');
  }

  if (/\b(ovo|ovos|omelete)\b/.test(n)) {
    return pluralize(Math.max(1, Math.round(safeAmount / 50)), 'ovo', 'ovos');
  }

  if (/\b(arroz|cuscuz|quinoa|farofa)\b/.test(n)) {
    return pluralize(Math.max(1, Math.round(safeAmount / 28)), 'colher de sopa', 'colheres de sopa');
  }

  if (/\b(feijao|lentilha|grao-de-bico|grao de bico)\b/.test(n)) {
    if (safeAmount < 65) {
      return pluralize(Math.max(1, Math.round(safeAmount / 25)), 'colher de sopa', 'colheres de sopa');
    }
    if (safeAmount <= 115) return '1 concha média';
    if (safeAmount <= 160) return '1,5 concha';
    return pluralize(Math.max(2, Math.round(safeAmount / 100)), 'concha', 'conchas');
  }

  if (/\b(frango|carne|patinho|peixe|tilapia|salmao|lombo|bife|alcatra|atum|sardinha)\b/.test(n)) {
    if (safeAmount < 85) return '1 filé pequeno';
    if (safeAmount <= 145) return '1 filé médio (palma da mão)';
    if (safeAmount <= 195) return '1 filé grande';
    return '2 filés médios';
  }

  if (/\btofu\b/.test(n)) {
    return pluralize(Math.max(1, Math.round(safeAmount / 35)), 'fatia média', 'fatias médias');
  }

  if (/\bpao frances\b/.test(n)) {
    if (safeAmount < 35) return '1/2 pão francês';
    if (safeAmount <= 70) return '1 pão francês';
    return pluralize(Math.max(2, Math.round(safeAmount / 50)), 'pão francês', 'pães franceses');
  }

  if (/\b(pao|torrada|wrap)\b/.test(n)) {
    return pluralize(Math.max(1, Math.round(safeAmount / 25)), 'fatia', 'fatias');
  }

  if (/\b(tapioca|goma)\b/.test(n)) {
    return `${pluralize(Math.max(1, Math.round(safeAmount / 20)), 'colher de sopa', 'colheres de sopa')} de goma`;
  }

  if (/\b(batata|mandioca|aipim|macaxeira|inhame)\b/.test(n)) {
    return pluralize(Math.max(1, Math.round(safeAmount / 55)), 'pedaço médio', 'pedaços médios');
  }

  if (/\b(aveia|granola|semente|chia|linhaca)\b/.test(n)) {
    return pluralize(Math.max(1, Math.round(safeAmount / 15)), 'colher de sopa', 'colheres de sopa');
  }

  if (/\b(pasta de amendoim|requeijao|cream cheese)\b/.test(n)) {
    if (safeAmount <= 8) return '1 colher de chá';
    return pluralize(Math.max(1, Math.round(safeAmount / 15)), 'colher de sopa', 'colheres de sopa');
  }

  if (/\b(queijo|mucarela|mussarela|minas|cottage|ricota)\b/.test(n)) {
    return pluralize(Math.max(1, Math.round(safeAmount / 28)), 'fatia média', 'fatias médias');
  }

  if (/\biogurte\b/.test(n)) {
    if (safeAmount < 110) return '1/2 pote';
    if (safeAmount <= 200) return '1 pote';
    return '1 pote grande';
  }

  if (/\bbanana\b/.test(n)) {
    if (safeAmount < 70) return '1 unidade pequena';
    if (safeAmount <= 100) return '1 unidade média';
    if (safeAmount <= 135) return '1 unidade grande';
    return pluralize(Math.max(2, Math.round(safeAmount / 85)), 'unidade', 'unidades');
  }

  if (/\b(maca|pera|laranja)\b/.test(n)) {
    if (safeAmount < 105) return '1 unidade pequena';
    if (safeAmount <= 155) return '1 unidade média';
    return '1 unidade grande';
  }

  if (/\b(mamao|melao|melancia)\b/.test(n)) {
    return pluralize(Math.max(1, Math.round(safeAmount / 120)), 'fatia média', 'fatias médias');
  }

  if (/\babacate\b/.test(n)) {
    if (safeAmount <= 85) {
      return pluralize(Math.max(1, Math.round(safeAmount / 25)), 'colher de sopa', 'colheres de sopa');
    }
    return '1/2 abacate pequeno';
  }

  if (/\b(morango|frutas vermelhas|uva|tomate-cereja|tomate cereja)\b/.test(n)) {
    if (safeAmount <= 70) return '5 a 6 unidades';
    if (safeAmount <= 120) return '1 xícara (7 a 8 unid.)';
    return '1,5 xícara';
  }

  if (/\b(salada|alface|rucula|espinafre)\b/.test(n)) {
    if (safeAmount <= 80) return '1 prato de sobremesa';
    return '1 prato raso';
  }

  if (/\b(brocolis|couve-flor|couve flor)\b/.test(n)) {
    return pluralize(Math.max(2, Math.round(safeAmount / 22)), 'florete', 'floretes');
  }

  if (/\btomate\b/.test(n)) {
    if (safeAmount < 75) return '4 rodelas (ou 1/2 tomate)';
    if (safeAmount <= 120) return '1 tomate médio';
    return '2 tomates pequenos';
  }

  if (/\b(pepino|abobrinha|cenoura|berinjela|legumes)\b/.test(n)) {
    return pluralize(Math.max(1, Math.round(safeAmount / 25)), 'colher de sopa', 'colheres de sopa');
  }

  if (/\b(castanha|amendoa|noz|nozes|azeitona)\b/.test(n)) {
    return pluralize(Math.max(1, Math.round(safeAmount / 5)), 'unidade', 'unidades');
  }

  if (safeAmount <= 120) {
    return pluralize(Math.max(1, Math.round(safeAmount / 25)), 'colher de sopa', 'colheres de sopa');
  }
  if (safeAmount <= 200) return '1 porção média';
  return '1 porção grande';
}

export function resolveHouseholdMeasure(
  item: Pick<FoodItem, 'nome' | 'gramas_estimadas' | 'unidade' | 'medida_caseira'>
): string {
  if (item.medida_caseira && item.medida_caseira.trim().length > 0) {
    return item.medida_caseira.trim();
  }
  return estimateHouseholdMeasure(item.nome, item.gramas_estimadas, item.unidade);
}

export function createFoodItemFromPer100g(
  nome: string,
  gramas: number,
  por100g: FoodNutrientPer100g,
  origem: FoodOrigin = 'taco',
  id: string = generateId('food'),
  unidade?: FoodUnit,
  medidaCaseira?: string
): FoodItem {
  const safeGrams = round1(clampNumber(gramas, 0, 3000));
  const factor = safeGrams / 100;
  const resolvedUnit = inferFoodUnit(nome, unidade);

  return {
    id,
    nome,
    gramas_estimadas: safeGrams,
    unidade: resolvedUnit,
    ...(medidaCaseira?.trim() ? { medida_caseira: medidaCaseira.trim() } : {}),
    kcal: round1(por100g.kcal * factor),
    carboidratos_g: round1(por100g.carboidratos_g * factor),
    proteinas_g: round1(por100g.proteinas_g * factor),
    gorduras_g: round1(por100g.gorduras_g * factor),
    fibras_g: round1(por100g.fibras_g * factor),
    por100g: {
      kcal: Math.max(0, por100g.kcal),
      carboidratos_g: Math.max(0, por100g.carboidratos_g),
      proteinas_g: Math.max(0, por100g.proteinas_g),
      gorduras_g: Math.max(0, por100g.gorduras_g),
      fibras_g: Math.max(0, por100g.fibras_g),
    },
    origem,
  };
}

export function scaleFoodItem(item: FoodItem, newGrams: number): FoodItem {
  return createFoodItemFromPer100g(
    item.nome,
    newGrams,
    item.por100g,
    item.origem ?? 'manual',
    item.id,
    item.unidade ?? inferFoodUnit(item.nome)
  );
}

export function sumMacros(items: FoodItem[]): MacroTotals {
  const totals = items.reduce<MacroTotals>(
    (acc, item) => ({
      kcal: acc.kcal + (Number.isFinite(item.kcal) ? item.kcal : 0),
      carboidratos_g: acc.carboidratos_g + (Number.isFinite(item.carboidratos_g) ? item.carboidratos_g : 0),
      proteinas_g: acc.proteinas_g + (Number.isFinite(item.proteinas_g) ? item.proteinas_g : 0),
      gorduras_g: acc.gorduras_g + (Number.isFinite(item.gorduras_g) ? item.gorduras_g : 0),
      fibras_g: acc.fibras_g + (Number.isFinite(item.fibras_g) ? item.fibras_g : 0),
    }),
    { kcal: 0, carboidratos_g: 0, proteinas_g: 0, gorduras_g: 0, fibras_g: 0 }
  );

  return {
    kcal: Math.round(totals.kcal),
    carboidratos_g: round1(totals.carboidratos_g),
    proteinas_g: round1(totals.proteinas_g),
    gorduras_g: round1(totals.gorduras_g),
    fibras_g: round1(totals.fibras_g),
  };
}

export function sumMealsForDate(meals: MealEntry[], dateKey: string): MacroTotals {
  const dayMeals = meals.filter((meal) => meal.date === dateKey);
  const allItems = dayMeals.flatMap((meal) => meal.itens);
  return sumMacros(allItems);
}

export function formatPtBrNumber(value: number, maxDecimals = 1): string {
  return new Intl.NumberFormat('pt-BR', {
    maximumFractionDigits: maxDecimals,
    minimumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);
}

export type ImcCategoryId =
  | 'abaixo'
  | 'adequado'
  | 'sobrepeso'
  | 'obesidade_1'
  | 'obesidade_2'
  | 'obesidade_3';

export type ImcTone = 'info' | 'healthy' | 'warn' | 'danger';

export interface ImcBand {
  id: ImcCategoryId;
  label: string;
  rangeLabel: string;
  min: number;
  max: number;
  tone: ImcTone;
}

export const IMC_TABLE: ImcBand[] = [
  { id: 'abaixo', label: 'Abaixo do peso', rangeLabel: 'Menor que 18,5', min: 0, max: 18.5, tone: 'info' },
  { id: 'adequado', label: 'Peso adequado', rangeLabel: '18,5 – 24,9', min: 18.5, max: 25, tone: 'healthy' },
  { id: 'sobrepeso', label: 'Sobrepeso', rangeLabel: '25,0 – 29,9', min: 25, max: 30, tone: 'warn' },
  { id: 'obesidade_1', label: 'Obesidade grau I', rangeLabel: '30,0 – 34,9', min: 30, max: 35, tone: 'danger' },
  { id: 'obesidade_2', label: 'Obesidade grau II', rangeLabel: '35,0 – 39,9', min: 35, max: 40, tone: 'danger' },
  { id: 'obesidade_3', label: 'Obesidade grau III', rangeLabel: '40,0 ou mais', min: 40, max: Infinity, tone: 'danger' },
];

export interface ImcResult {
  imc: number;
  category: ImcCategoryId;
  label: string;
  rangeLabel: string;
  tone: ImcTone;
  pesoMinSaudavelKg: number;
  pesoMaxSaudavelKg: number;
  markerPercent: number;
  ageNote?: string;
}

export function calculateImc(pesoKg: number, alturaCm: number, idade?: number): ImcResult {
  const peso = clampNumber(pesoKg, 30, 300);
  const alturaM = clampNumber(alturaCm, 120, 230) / 100;
  const h2 = alturaM * alturaM;
  const imc = round1(peso / h2);

  const band = IMC_TABLE.find((b) => imc < b.max) ?? IMC_TABLE[IMC_TABLE.length - 1];
  const pesoMinSaudavelKg = round1(18.5 * h2);
  const pesoMaxSaudavelKg = round1(24.9 * h2);
  const markerPercent = Math.round(((clampNumber(imc, 15, 42) - 15) / (42 - 15)) * 100);

  let ageNote: string | undefined;
  if (typeof idade === 'number' && Number.isFinite(idade)) {
    if (idade < 18) {
      ageNote =
        'Para menores de 18 anos, a avaliação oficial usa curvas de percentil IMC-para-idade (OMS/Ministério da Saúde) acompanhadas por pediatra ou nutricionista.';
    } else if (idade >= 60) {
      ageNote =
        'Para pessoas com 60 anos ou mais, referências clínicas costumam adotar faixas específicas de corte (ex.: Lipschitz).';
    }
  }

  return {
    imc,
    category: band.id,
    label: band.label,
    rangeLabel: band.rangeLabel,
    tone: band.tone,
    pesoMinSaudavelKg,
    pesoMaxSaudavelKg,
    markerPercent,
    ageNote,
  };
}
