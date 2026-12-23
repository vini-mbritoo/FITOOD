import { TACO_FOODS } from '../data/tacoFoods';
import type {
  AiConfig,
  DailyGoals,
  DailyMealPlan,
  DietType,
  FoodAllergy,
  FoodIntolerance,
  OnboardingProfile,
  UserProfile,
} from '../types/nutrition';
import {
  OBJECTIVE_LABELS,
  createFoodItemFromPer100g,
  estimateHouseholdMeasure,
  round1,
} from '../utils/nutrition';
import { validateMealPlanResponse } from '../utils/mealPlanSchema';
import { sanitizePlainText } from '../utils/aiSchema';
import {
  ALLERGY_LABELS,
  COOKING_STYLE_LABELS,
  DIET_TYPE_LABELS,
  HEALTH_CONDITION_LABELS,
  INTOLERANCE_LABELS,
  TRAINING_PLACE_LABELS,
  TRAINING_TIME_LABELS,
  buildHealthPrecautions,
  buildPersonalizedMotivationText,
} from '../utils/onboarding';
import { validateProxyUrl, type QuotaUpdatePayload } from './aiAnalyzer';
import { SUPABASE_ANON_KEY, SUPABASE_URL, isCloudConfigured } from './supabaseClient';

const REQUEST_TIMEOUT_MS = 65_000;

export const MEAL_PLAN_SYSTEM_PROMPT = [
  'Você é um nutricionista brasileiro especialista em refeições acessíveis baseadas na Tabela TACO.',
  'Monte SEMPRE um cardápio diário completo com 6 refeições a cada ~3 horas (cafe_da_manha, lanche_manha, almoco, lanche_tarde, jantar, ceia) + refeicao_livre.',
  'Para CADA uma das 6 refeições, inclua EXATAMENTE 4 opções distintas em "opcoes", todas aproximadas à meta calórica daquela refeição, com 2 a 4 alimentos brasileiros práticos, 2 a 3 substituições curtas e uma dica curta.',
  'Respeite ESTRITAMENTE tipo de dieta, alergias, intolerâncias e alimentos evitados (NUNCA inclua nenhum deles). Priorize os alimentos desejados.',
  'Responda EXCLUSIVAMENTE com um objeto JSON válido neste formato exato:',
  '{"observacao":"string curta","precaucoes":["string"],"secoes":{"cafe_da_manha":{"metaKcal":number,"opcoes":[{"titulo":"Opção 1","dica":"string","substituicoes":["A → B (medida)"],"alimentos":[{"nome":"string","gramas_estimadas":number,"unidade":"g"|"ml","medida_caseira":"string curta ex.: 4 colheres de sopa","kcal":number,"carboidratos_g":number,"proteinas_g":number,"gorduras_g":number,"fibras_g":number}]}]},"lanche_manha":{...},"almoco":{...},"lanche_tarde":{...},"jantar":{...},"ceia":{...},"refeicao_livre":{"dica":"string","alimentos":[...]}}}',
  'Sempre preencha "medida_caseira" de forma simples para quem não tem balança (ex.: "1 concha média", "1 filé médio", "2 ovos", "1 copo americano", "3 colheres de sopa"). Em refeicao_livre inclua 4 a 5 opções bem leves (baixas calorias) para qualquer hora. Use "ml" para bebidas/líquidos e "g" para sólidos.',
].join(' ');

type MainSlotKey =
  | 'cafe_da_manha'
  | 'lanche_manha'
  | 'almoco'
  | 'lanche_tarde'
  | 'jantar'
  | 'ceia';

interface SlotTemplateItem {
  tacoId: string;
  shareRatio: number;
  minG: number;
  maxG: number;
}

interface SlotOptionTemplate {
  dica: string;
  items: SlotTemplateItem[];
}

const SLOT_SHARES: Record<MainSlotKey, number> = {
  cafe_da_manha: 0.2,
  lanche_manha: 0.08,
  almoco: 0.32,
  lanche_tarde: 0.14,
  jantar: 0.21,
  ceia: 0.05,
};

const SLOT_OPTIONS: Record<MainSlotKey, SlotOptionTemplate[]> = {
  cafe_da_manha: [
    {
      dica: 'Prepare a tapioca sem manteiga extra e acompanhe com café ou chá sem açúcar.',
      items: [
        { tacoId: 'tapioca-goma', shareRatio: 0.5, minG: 50, maxG: 120 },
        { tacoId: 'ovo-mexido', shareRatio: 0.32, minG: 60, maxG: 150 },
        { tacoId: 'banana-prata', shareRatio: 0.18, minG: 60, maxG: 120 },
      ],
    },
    {
      dica: 'Pode trocar o pão francês por versão integral para mais fibras.',
      items: [
        { tacoId: 'pao-frances', shareRatio: 0.38, minG: 40, maxG: 80 },
        { tacoId: 'ovo-cozido', shareRatio: 0.32, minG: 50, maxG: 150 },
        { tacoId: 'queijo-minas-frescal', shareRatio: 0.18, minG: 25, maxG: 55 },
        { tacoId: 'cafe-com-leite', shareRatio: 0.12, minG: 150, maxG: 220 },
      ],
    },
    {
      dica: 'Cuscuz cozido no vapor com canela na fruta dá saciedade duradoura.',
      items: [
        { tacoId: 'cuscuz-milho-cozido', shareRatio: 0.42, minG: 80, maxG: 180 },
        { tacoId: 'ovo-mexido', shareRatio: 0.38, minG: 60, maxG: 150 },
        { tacoId: 'mamao-papaia', shareRatio: 0.2, minG: 100, maxG: 180 },
      ],
    },
    {
      dica: 'Boa opção doce e prática para manhãs corridas.',
      items: [
        { tacoId: 'iogurte-natural', shareRatio: 0.34, minG: 120, maxG: 220 },
        { tacoId: 'aveia-flocos', shareRatio: 0.38, minG: 20, maxG: 55 },
        { tacoId: 'morango-fresco', shareRatio: 0.14, minG: 80, maxG: 150 },
        { tacoId: 'castanha-para', shareRatio: 0.14, minG: 10, maxG: 25 },
      ],
    },
  ],
  lanche_manha: [
    {
      dica: 'Porção leve para segurar a fome até o almoço.',
      items: [
        { tacoId: 'maca-fuji', shareRatio: 0.55, minG: 90, maxG: 160 },
        { tacoId: 'castanha-para', shareRatio: 0.45, minG: 10, maxG: 20 },
      ],
    },
    {
      dica: 'Frutas vermelhas com sementes oferecem fibras e gorduras boas.',
      items: [
        { tacoId: 'morango-fresco', shareRatio: 0.42, minG: 80, maxG: 140 },
        { tacoId: 'semente-abobora', shareRatio: 0.48, minG: 10, maxG: 25 },
        { tacoId: 'cha-verde', shareRatio: 0.1, minG: 150, maxG: 200 },
      ],
    },
    {
      dica: 'Opção proteica rápida para quem treina pela manhã.',
      items: [
        { tacoId: 'ovo-cozido', shareRatio: 0.65, minG: 50, maxG: 100 },
        { tacoId: 'pepino-cru', shareRatio: 0.25, minG: 60, maxG: 100 },
        { tacoId: 'cha-verde', shareRatio: 0.1, minG: 150, maxG: 200 },
      ],
    },
    {
      dica: 'Lanche prático para levar na bolsa ou mochila.',
      items: [
        { tacoId: 'iogurte-desnatado', shareRatio: 0.6, minG: 120, maxG: 180 },
        { tacoId: 'morango-fresco', shareRatio: 0.4, minG: 70, maxG: 120 },
      ],
    },
  ],
  almoco: [
    {
      dica: 'Tempere a salada com limão e ervas; controle o azeite com colher.',
      items: [
        { tacoId: 'arroz-branco-cozido', shareRatio: 0.36, minG: 90, maxG: 250 },
        { tacoId: 'feijao-carioca-cozido', shareRatio: 0.15, minG: 70, maxG: 170 },
        { tacoId: 'frango-peito-grelhado', shareRatio: 0.36, minG: 100, maxG: 220 },
        { tacoId: 'salada-verde', shareRatio: 0.04, minG: 60, maxG: 120 },
        { tacoId: 'azeite-oliva', shareRatio: 0.09, minG: 5, maxG: 12 },
      ],
    },
    {
      dica: 'Batata-doce e patinho rendem bem em marmitas da semana.',
      items: [
        { tacoId: 'batata-doce-cozida', shareRatio: 0.35, minG: 110, maxG: 280 },
        { tacoId: 'patinho-bovino-grelhado', shareRatio: 0.44, minG: 90, maxG: 200 },
        { tacoId: 'brocolis-cozido', shareRatio: 0.07, minG: 70, maxG: 150 },
        { tacoId: 'tomate-cru', shareRatio: 0.05, minG: 60, maxG: 120 },
        { tacoId: 'azeite-oliva', shareRatio: 0.09, minG: 5, maxG: 12 },
      ],
    },
    {
      dica: 'Mandioca cozida varia o carboidrato com ótimo sabor regional.',
      items: [
        { tacoId: 'mandioca-cozida', shareRatio: 0.36, minG: 80, maxG: 210 },
        { tacoId: 'feijao-preto-cozido', shareRatio: 0.16, minG: 70, maxG: 160 },
        { tacoId: 'tilapia-grelhada', shareRatio: 0.38, minG: 110, maxG: 240 },
        { tacoId: 'abobrinha-cozida', shareRatio: 0.04, minG: 70, maxG: 140 },
        { tacoId: 'azeite-oliva', shareRatio: 0.06, minG: 5, maxG: 10 },
      ],
    },
    {
      dica: 'Combinação rica em fibras e proteínas para a tarde produtiva.',
      items: [
        { tacoId: 'arroz-integral-cozido', shareRatio: 0.34, minG: 100, maxG: 260 },
        { tacoId: 'grao-de-bico-cozido', shareRatio: 0.18, minG: 70, maxG: 160 },
        { tacoId: 'salmao-grelhado', shareRatio: 0.4, minG: 90, maxG: 190 },
        { tacoId: 'salada-verde', shareRatio: 0.04, minG: 60, maxG: 120 },
        { tacoId: 'tomate-cru', shareRatio: 0.04, minG: 60, maxG: 120 },
      ],
    },
  ],
  lanche_tarde: [
    {
      dica: 'Ótima opção prática para segurar a fome até o jantar.',
      items: [
        { tacoId: 'iogurte-natural', shareRatio: 0.35, minG: 120, maxG: 220 },
        { tacoId: 'aveia-flocos', shareRatio: 0.38, minG: 20, maxG: 50 },
        { tacoId: 'mamao-papaia', shareRatio: 0.27, minG: 100, maxG: 200 },
      ],
    },
    {
      dica: 'Fruta com gordura boa oferece saciedade imediata.',
      items: [
        { tacoId: 'maca-fuji', shareRatio: 0.45, minG: 100, maxG: 180 },
        { tacoId: 'pasta-amendoim', shareRatio: 0.55, minG: 12, maxG: 30 },
      ],
    },
    {
      dica: 'Boa opção de pré-treino leve e fácil de digerir.',
      items: [
        { tacoId: 'banana-prata', shareRatio: 0.48, minG: 70, maxG: 130 },
        { tacoId: 'aveia-flocos', shareRatio: 0.52, minG: 20, maxG: 45 },
      ],
    },
    {
      dica: 'Alternativa salgada simples para variar os lanches da tarde.',
      items: [
        { tacoId: 'abacate', shareRatio: 0.48, minG: 45, maxG: 100 },
        { tacoId: 'ovo-cozido', shareRatio: 0.4, minG: 50, maxG: 100 },
        { tacoId: 'tomate-cru', shareRatio: 0.12, minG: 60, maxG: 120 },
      ],
    },
  ],
  jantar: [
    {
      dica: 'Cuscuz no vapor com proteína leve facilita a digestão à noite.',
      items: [
        { tacoId: 'cuscuz-milho-cozido', shareRatio: 0.34, minG: 80, maxG: 220 },
        { tacoId: 'tilapia-grelhada', shareRatio: 0.42, minG: 100, maxG: 230 },
        { tacoId: 'queijo-minas-frescal', shareRatio: 0.16, minG: 25, maxG: 60 },
        { tacoId: 'abobrinha-cozida', shareRatio: 0.08, minG: 70, maxG: 150 },
      ],
    },
    {
      dica: 'Arroz integral com feijão preto garante fibras antes de dormir.',
      items: [
        { tacoId: 'arroz-integral-cozido', shareRatio: 0.34, minG: 80, maxG: 210 },
        { tacoId: 'feijao-preto-cozido', shareRatio: 0.18, minG: 70, maxG: 160 },
        { tacoId: 'frango-peito-grelhado', shareRatio: 0.42, minG: 100, maxG: 210 },
        { tacoId: 'salada-verde', shareRatio: 0.06, minG: 60, maxG: 120 },
      ],
    },
    {
      dica: 'Abacate em pequena porção aumenta a saciedade noturna.',
      items: [
        { tacoId: 'batata-doce-cozida', shareRatio: 0.32, minG: 90, maxG: 220 },
        { tacoId: 'frango-peito-grelhado', shareRatio: 0.44, minG: 100, maxG: 210 },
        { tacoId: 'abacate', shareRatio: 0.18, minG: 40, maxG: 90 },
        { tacoId: 'tomate-cru', shareRatio: 0.06, minG: 60, maxG: 120 },
      ],
    },
    {
      dica: 'Prato rápido de grelha com legumes para noites corridas.',
      items: [
        { tacoId: 'patinho-bovino-grelhado', shareRatio: 0.42, minG: 90, maxG: 190 },
        { tacoId: 'salada-verde', shareRatio: 0.06, minG: 60, maxG: 120 },
        { tacoId: 'brocolis-cozido', shareRatio: 0.12, minG: 80, maxG: 160 },
        { tacoId: 'arroz-branco-cozido', shareRatio: 0.4, minG: 80, maxG: 200 },
      ],
    },
  ],
  ceia: [
    {
      dica: 'Ceia leve opcional — pule se estiver satisfeito após o jantar.',
      items: [
        { tacoId: 'semente-abobora', shareRatio: 0.5, minG: 10, maxG: 20 },
        { tacoId: 'morango-fresco', shareRatio: 0.4, minG: 60, maxG: 120 },
        { tacoId: 'cha-verde', shareRatio: 0.1, minG: 150, maxG: 200 },
      ],
    },
    {
      dica: 'Poucas calorias e boa saciedade antes de dormir.',
      items: [
        { tacoId: 'castanha-para', shareRatio: 0.55, minG: 8, maxG: 15 },
        { tacoId: 'tomate-cru', shareRatio: 0.35, minG: 60, maxG: 100 },
        { tacoId: 'cha-verde', shareRatio: 0.1, minG: 150, maxG: 200 },
      ],
    },
    {
      dica: 'Iogurte leve ajuda na proteína noturna sem pesar no estômago.',
      items: [
        { tacoId: 'iogurte-desnatado', shareRatio: 0.65, minG: 100, maxG: 160 },
        { tacoId: 'morango-fresco', shareRatio: 0.35, minG: 50, maxG: 90 },
      ],
    },
    {
      dica: 'Abacate em pequena quantidade prolonga a saciedade durante a noite.',
      items: [
        { tacoId: 'abacate', shareRatio: 0.7, minG: 35, maxG: 70 },
        { tacoId: 'pepino-cru', shareRatio: 0.3, minG: 60, maxG: 100 },
      ],
    },
  ],
};

const FREE_MEAL_ITEMS = [
  {
    nome: 'Salada verde (alface e rúcula)',
    gramas_estimadas: 100,
    medida_caseira: '1 prato raso',
    kcal: 15,
    carboidratos_g: 2.5,
    proteinas_g: 1.6,
    gorduras_g: 0.2,
    fibras_g: 1.8,
  },
  {
    nome: 'Tomate cru / tomate-cereja',
    gramas_estimadas: 100,
    medida_caseira: '1 tomate médio',
    kcal: 15,
    carboidratos_g: 3.1,
    proteinas_g: 1.1,
    gorduras_g: 0.2,
    fibras_g: 1.2,
  },
  {
    nome: 'Pepino fatiado com limão',
    gramas_estimadas: 100,
    medida_caseira: '4 colheres de sopa',
    kcal: 12,
    carboidratos_g: 2.5,
    proteinas_g: 0.6,
    gorduras_g: 0.1,
    fibras_g: 0.8,
  },
  {
    nome: 'Morangos frescos',
    gramas_estimadas: 100,
    medida_caseira: '1 xícara (7 a 8 unid.)',
    kcal: 30,
    carboidratos_g: 6.8,
    proteinas_g: 0.9,
    gorduras_g: 0.3,
    fibras_g: 1.7,
  },
  {
    nome: 'Chá ou café sem açúcar',
    gramas_estimadas: 200,
    unidade: 'ml' as const,
    medida_caseira: '1 xícara',
    kcal: 2,
    carboidratos_g: 0.4,
    proteinas_g: 0.1,
    gorduras_g: 0,
    fibras_g: 0,
  },
];

const SUBSTITUTION_MAP: Record<string, string[]> = {
  'arroz-branco-cozido': ['arroz-integral-cozido', 'batata-doce-cozida', 'mandioca-cozida'],
  'arroz-integral-cozido': ['arroz-branco-cozido', 'batata-doce-cozida', 'cuscuz-milho-cozido'],
  'batata-doce-cozida': ['mandioca-cozida', 'arroz-integral-cozido'],
  'mandioca-cozida': ['batata-doce-cozida', 'arroz-branco-cozido'],
  'feijao-carioca-cozido': ['feijao-preto-cozido', 'lentilha-cozida', 'grao-de-bico-cozido'],
  'feijao-preto-cozido': ['feijao-carioca-cozido', 'lentilha-cozida'],
  'grao-de-bico-cozido': ['lentilha-cozida', 'feijao-carioca-cozido'],
  'frango-peito-grelhado': ['tilapia-grelhada', 'patinho-bovino-grelhado', 'ovo-cozido'],
  'patinho-bovino-grelhado': ['frango-peito-grelhado', 'tilapia-grelhada'],
  'tilapia-grelhada': ['frango-peito-grelhado', 'salmao-grelhado', 'ovo-cozido'],
  'salmao-grelhado': ['tilapia-grelhada', 'frango-peito-grelhado'],
  'ovo-cozido': ['ovo-mexido', 'tofu-firme', 'queijo-minas-frescal'],
  'ovo-mexido': ['ovo-cozido', 'tofu-firme'],
  'tapioca-goma': ['cuscuz-milho-cozido', 'pao-frances'],
  'cuscuz-milho-cozido': ['tapioca-goma', 'batata-doce-cozida'],
  'pao-frances': ['tapioca-goma', 'cuscuz-milho-cozido'],
  'banana-prata': ['maca-fuji', 'mamao-papaia', 'morango-fresco'],
  'maca-fuji': ['banana-prata', 'morango-fresco', 'mamao-papaia'],
  'mamao-papaia': ['morango-fresco', 'banana-prata'],
  'morango-fresco': ['maca-fuji', 'mamao-papaia'],
  'iogurte-natural': ['iogurte-desnatado', 'leite-soja-sem-acucar'],
  'iogurte-desnatado': ['iogurte-natural', 'leite-soja-sem-acucar'],
  'brocolis-cozido': ['abobrinha-cozida', 'salada-verde', 'tomate-cru'],
  'abobrinha-cozida': ['brocolis-cozido', 'pepino-cru', 'tomate-cru'],
  'castanha-para': ['semente-abobora', 'abacate'],
  'semente-abobora': ['castanha-para', 'abacate'],
  'pasta-amendoim': ['abacate', 'semente-abobora'],
  'abacate': ['semente-abobora', 'castanha-para'],
  'pepino-cru': ['tomate-cru', 'salada-verde'],
  'tomate-cru': ['pepino-cru', 'salada-verde'],
  'tofu-firme': ['grao-de-bico-cozido', 'lentilha-cozida'],
};

const MEAT_IDS = new Set(['frango-peito-grelhado', 'patinho-bovino-grelhado']);
const FISH_IDS = new Set(['tilapia-grelhada', 'salmao-grelhado']);
const EGG_IDS = new Set(['ovo-cozido', 'ovo-mexido']);
const DAIRY_IDS = new Set(['queijo-minas-frescal', 'requeijao-cremoso', 'iogurte-natural', 'iogurte-desnatado', 'cafe-com-leite']);
const GLUTEN_IDS = new Set(['pao-frances', 'aveia-flocos']);
const SOY_IDS = new Set(['tofu-firme', 'leite-soja-sem-acucar']);
const NUT_IDS = new Set(['castanha-para']);
const PEANUT_IDS = new Set(['pasta-amendoim']);
const HIGH_CARB_IDS = new Set([
  'arroz-branco-cozido',
  'arroz-integral-cozido',
  'batata-doce-cozida',
  'mandioca-cozida',
  'tapioca-goma',
  'pao-frances',
  'cuscuz-milho-cozido',
  'banana-prata',
  'mamao-papaia',
  'maca-fuji',
  'aveia-flocos',
]);

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function parseDislikedTerms(onboarding?: OnboardingProfile): string[] {
  if (!onboarding?.alimentosEvitados) return [];
  return onboarding.alimentosEvitados
    .split(',')
    .map((t) => normalizeText(t))
    .filter((t) => t.length >= 3);
}

function isFoodForbidden(
  foodId: string,
  onboarding: OnboardingProfile | undefined,
  dislikedTerms: string[]
): boolean {
  const food = TACO_FOODS.find((f) => f.id === foodId);
  if (!food) return true;

  const diet: DietType = onboarding?.tipoDieta ?? 'onivora';
  const alergias = new Set<FoodAllergy>(onboarding?.alergias ?? []);
  const intolerancias = new Set<FoodIntolerance>(onboarding?.intolerancias ?? []);
  const legacy = new Set(onboarding?.restricoes ?? []);

  const isVegan = diet === 'vegana' || legacy.has('vegano');
  const isVegetarian = diet === 'vegetariana' || legacy.has('vegetariano') || isVegan;
  const isPescetarian = diet === 'pescetariana';

  if ((isVegan || isVegetarian) && (MEAT_IDS.has(foodId) || FISH_IDS.has(foodId))) return true;
  if (isPescetarian && MEAT_IDS.has(foodId)) return true;
  if (isVegan && (EGG_IDS.has(foodId) || DAIRY_IDS.has(foodId))) return true;

  if (alergias.has('ovo') && EGG_IDS.has(foodId)) return true;
  if (alergias.has('peixe') && FISH_IDS.has(foodId)) return true;
  if (alergias.has('soja') && SOY_IDS.has(foodId)) return true;
  if ((alergias.has('leite') || intolerancias.has('lactose') || legacy.has('sem_lactose')) && DAIRY_IDS.has(foodId)) {
    return true;
  }
  if ((alergias.has('trigo') || intolerancias.has('gluten') || legacy.has('sem_gluten') || onboarding?.doencas?.includes('doenca_celiaca')) && GLUTEN_IDS.has(foodId)) {
    return true;
  }
  if ((alergias.has('amendoim') || legacy.has('sem_oleaginosas')) && PEANUT_IDS.has(foodId)) {
    return true;
  }
  if ((alergias.has('castanhas') || legacy.has('sem_oleaginosas')) && NUT_IDS.has(foodId)) {
    return true;
  }
  if (intolerancias.has('frutose') && (foodId === 'maca-fuji' || foodId === 'mamao-papaia')) {
    return true;
  }
  if (legacy.has('sem_carne_vermelha') && foodId === 'patinho-bovino-grelhado') {
    return true;
  }

  const normName = normalizeText(food.nome);
  if (dislikedTerms.some((term) => normName.includes(term))) return true;

  return false;
}

function pickSafeSubstitute(
  originalId: string,
  slotKey: MainSlotKey,
  onboarding: OnboardingProfile | undefined,
  dislikedTerms: string[],
  usedIds: Set<string>
): string {
  const diet: DietType = onboarding?.tipoDieta ?? 'onivora';
  const lowCarbOrKeto = diet === 'low_carb' || diet === 'cetogenica';

  const candidates: string[] = [];

  if (lowCarbOrKeto && HIGH_CARB_IDS.has(originalId)) {
    if (slotKey === 'cafe_da_manha') candidates.push('abacate', 'ovo-mexido', 'semente-abobora');
    else candidates.push('brocolis-cozido', 'abobrinha-cozida', 'abacate', 'salada-verde', 'pepino-cru', 'tomate-cru');
  }

  if (MEAT_IDS.has(originalId) || FISH_IDS.has(originalId)) {
    candidates.push('tilapia-grelhada', 'frango-peito-grelhado', 'ovo-cozido', 'grao-de-bico-cozido', 'lentilha-cozida', 'tofu-firme');
  } else if (EGG_IDS.has(originalId)) {
    candidates.push('tofu-firme', 'grao-de-bico-cozido', 'queijo-minas-frescal', 'abacate', 'semente-abobora');
  } else if (DAIRY_IDS.has(originalId)) {
    candidates.push('leite-soja-sem-acucar', 'semente-abobora', 'abacate', 'morango-fresco', 'cha-verde');
  } else if (GLUTEN_IDS.has(originalId)) {
    candidates.push('tapioca-goma', 'cuscuz-milho-cozido', 'batata-doce-cozida', 'semente-abobora');
  } else if (NUT_IDS.has(originalId) || PEANUT_IDS.has(originalId)) {
    candidates.push('semente-abobora', 'abacate', 'morango-fresco');
  } else if (originalId === 'brocolis-cozido' || originalId === 'abobrinha-cozida') {
    candidates.push('abobrinha-cozida', 'salada-verde', 'tomate-cru', 'pepino-cru');
  } else {
    candidates.push('salada-verde', 'tomate-cru', 'pepino-cru', 'semente-abobora', 'morango-fresco', 'abacate');
  }

  candidates.push('morango-fresco', 'abacate', 'salada-verde', 'tomate-cru', 'pepino-cru', 'semente-abobora', 'cha-verde', 'lentilha-cozida');

  for (const id of candidates) {
    if (usedIds.has(id)) continue;
    if (!isFoodForbidden(id, onboarding, dislikedTerms)) return id;
  }
  return 'salada-verde';
}

function adaptSlotTip(baseTip: string, slotKey: MainSlotKey, onboarding?: OnboardingProfile): string {
  if (!onboarding) return baseTip;
  const parts = [baseTip];

  if (
    slotKey === 'lanche_tarde' &&
    onboarding.localTreino !== 'nao_treino' &&
    onboarding.diasTreinoSemana > 0
  ) {
    const place = TRAINING_PLACE_LABELS[onboarding.localTreino].label.toLowerCase();
    const timeLabel = TRAINING_TIME_LABELS[onboarding.horarioTreino].toLowerCase();
    parts.push(`Apoio para seus ${onboarding.diasTreinoSemana}x/sem (${place}, ${timeLabel}).`);
  } else if (slotKey === 'almoco' && onboarding.estiloCozinha === 'marmita') {
    parts.push('Ótimo para porcionar em marmitas da semana.');
  } else if (slotKey === 'jantar' && onboarding.estiloCozinha === 'pratico') {
    parts.push('Preparo rápido em grelha ou vapor.');
  }

  return parts.join(' ');
}

function buildScaledOption(
  optionTemplate: SlotOptionTemplate,
  optionNumber: number,
  targetKcal: number,
  slotKey: MainSlotKey,
  onboarding: OnboardingProfile | undefined,
  dislikedTerms: string[]
) {
  const usedIds = new Set<string>();
  const resolvedPairs: Array<{ id: string; gramas: number; nome: string }> = [];
  const lowCarbOrKeto =
    onboarding?.tipoDieta === 'low_carb' || onboarding?.tipoDieta === 'cetogenica';

  const alimentos = optionTemplate.items
    .map((entry) => {
      let resolvedId = entry.tacoId;
      const shouldSwapForDiet = lowCarbOrKeto && HIGH_CARB_IDS.has(resolvedId);
      if (
        shouldSwapForDiet ||
        isFoodForbidden(resolvedId, onboarding, dislikedTerms) ||
        usedIds.has(resolvedId)
      ) {
        resolvedId = pickSafeSubstitute(resolvedId, slotKey, onboarding, dislikedTerms, usedIds);
      }
      usedIds.add(resolvedId);

      const food = TACO_FOODS.find((f) => f.id === resolvedId);
      if (!food || food.por100g.kcal <= 0) return null;

      const kcalForItem = targetKcal * entry.shareRatio;
      const rawGrams = (kcalForItem / food.por100g.kcal) * 100;
      const minG = food.id === 'azeite-oliva' ? 5 : food.id === 'castanha-para' || food.id === 'semente-abobora' ? 10 : entry.minG;
      const maxG = food.id === 'azeite-oliva' ? 15 : food.id === 'castanha-para' || food.id === 'semente-abobora' ? 30 : Math.max(entry.maxG, food.porcaoPadraoG * 2);
      const roundedGrams = Math.round(Math.min(maxG, Math.max(minG, rawGrams)) / 5) * 5;
      const safeGrams = Math.max(5, roundedGrams);

      const built = createFoodItemFromPer100g(food.nome, safeGrams, food.por100g, 'taco');
      resolvedPairs.push({ id: food.id, gramas: built.gramas_estimadas, nome: built.nome });

      return {
        nome: built.nome,
        gramas_estimadas: built.gramas_estimadas,
        unidade: food.unidade,
        medida_caseira: estimateHouseholdMeasure(food.nome, built.gramas_estimadas, food.unidade),
        kcal: round1(built.kcal),
        carboidratos_g: round1(built.carboidratos_g),
        proteinas_g: round1(built.proteinas_g),
        gorduras_g: round1(built.gorduras_g),
        fibras_g: round1(built.fibras_g),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const substituicoes: string[] = [];
  for (const item of resolvedPairs.slice(0, 3)) {
    const subs = SUBSTITUTION_MAP[item.id] ?? [];
    const safeSubId = subs.find(
      (sid) =>
        sid !== item.id &&
        !usedIds.has(sid) &&
        !isFoodForbidden(sid, onboarding, dislikedTerms) &&
        !(lowCarbOrKeto && HIGH_CARB_IDS.has(sid))
    );
    if (safeSubId) {
      const subFood = TACO_FOODS.find((f) => f.id === safeSubId);
      if (subFood) {
        const unit = subFood.unidade ?? 'g';
        substituicoes.push(`${item.nome} → ${subFood.nome} (${subFood.porcaoPadraoG}${unit})`);
      }
    }
  }

  return {
    titulo: `Opção ${optionNumber}`,
    dica: adaptSlotTip(optionTemplate.dica, slotKey, onboarding),
    substituicoes,
    alimentos,
  };
}

function waitAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Cancelado', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Cancelado', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function createCombinedSignal(externalSignal?: AbortSignal): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(new DOMException('timeout', 'AbortError')),
    REQUEST_TIMEOUT_MS
  );
  const onExternalAbort = () => controller.abort(externalSignal?.reason ?? new Error('cancelled'));

  if (externalSignal) {
    if (externalSignal.aborted) onExternalAbort();
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timeoutId);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    },
  };
}

export interface GenerateMealPlanParams {
  goals: DailyGoals;
  profile: UserProfile;
  includeSnack?: boolean;
  preferences: string;
  aiConfig: AiConfig;
  byokApiKey?: string;
  accessToken?: string;
  onboarding?: OnboardingProfile;
  variationIndex?: number;
  signal?: AbortSignal;
}

export type GenerateMealPlanResult =
  | { ok: true; plan: DailyMealPlan; isSimulation: boolean; quota?: QuotaUpdatePayload }
  | {
      ok: false;
      error: string;
      code?: 'QUOTA_EXCEEDED' | 'PRO_REQUIRED' | 'UNAUTHORIZED' | 'NETWORK' | 'GENERIC';
      quota?: QuotaUpdatePayload;
    };

export async function generateDailyMealPlan(
  params: GenerateMealPlanParams
): Promise<GenerateMealPlanResult> {
  const {
    goals,
    profile,
    preferences,
    aiConfig,
    byokApiKey,
    accessToken,
    onboarding,
    variationIndex = 0,
    signal,
  } = params;

  const cleanPrefs = sanitizePlainText(preferences, 160);
  const motivacaoResumo = onboarding ? buildPersonalizedMotivationText(onboarding, profile) : undefined;
  const localPrecaucoes = onboarding
    ? buildHealthPrecautions(onboarding).map((p) => `${p.titulo}: ${p.texto}`)
    : [];

  if ((aiConfig.mode === 'cloud' || isCloudConfigured) && accessToken && SUPABASE_URL) {
    const { signal: combinedSignal, cleanup } = createCombinedSignal(signal);
    try {
      const response = await fetch(`${SUPABASE_URL}/functions/v1/fitood-ai`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          apikey: SUPABASE_ANON_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'meal_plan',
          goals,
          objetivo: profile.objetivo,
          includeSnack: true,
          preferences: cleanPrefs,
          variationIndex,
          onboarding: onboarding
            ? {
                nome: onboarding.nome,
                motivacao: onboarding.motivacao,
                motivacaoDetalhe: onboarding.motivacaoDetalhe,
                perfilAtividade: onboarding.perfilAtividade,
                diasTreinoSemana: onboarding.diasTreinoSemana,
                intensidadeTreino: onboarding.intensidadeTreino,
                localTreino: onboarding.localTreino,
                horarioTreino: onboarding.horarioTreino,
                estiloCozinha: onboarding.estiloCozinha,
                possuiDoenca: onboarding.possuiDoenca,
                doencas: onboarding.doencas,
                doencasOutras: onboarding.doencasOutras,
                tipoDieta: onboarding.tipoDieta,
                alergias: onboarding.alergias,
                alergiasOutras: onboarding.alergiasOutras,
                intolerancias: onboarding.intolerancias,
                intoleranciasOutras: onboarding.intoleranciasOutras,
                alimentosEvitados: onboarding.alimentosEvitados,
                alimentosDesejados: onboarding.alimentosDesejados,
                restricoes: onboarding.restricoes,
              }
            : undefined,
        }),
        signal: combinedSignal,
      });

      const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;

      if (response.status === 402 && (data.code === 'QUOTA_EXCEEDED' || data.code === 'PRO_REQUIRED')) {
        return {
          ok: false,
          code: data.code,
          error:
            typeof data.error === 'string'
              ? data.error
              : 'O Cardápio Personalizado com IA é exclusivo do FITOOD Pro.',
          quota: {
            kind: 'meal_plan',
            used: Number(data.used ?? 0),
            limit: Number(data.limit ?? 0),
            remaining: 0,
            planTier: String(data.planTier ?? 'free'),
          },
        };
      }

      if (response.status === 401) {
        return {
          ok: false,
          code: 'UNAUTHORIZED',
          error: 'Sua sessão expirou. Entre novamente para gerar seu cardápio com IA.',
        };
      }

      if (!response.ok) {
        return {
          ok: false,
          code: 'GENERIC',
          error:
            typeof data.error === 'string'
              ? data.error
              : 'Não foi possível gerar o cardápio agora. Tente novamente.',
        };
      }

      const validated = validateMealPlanResponse(data, {
        aiMode: 'cloud',
        objetivo: profile.objetivo,
        tipoDieta: onboarding?.tipoDieta,
        includeSnack: true,
        preferences: cleanPrefs,
        motivacaoResumo,
        precaucoes: localPrecaucoes,
      });
      if (!validated.ok) return { ok: false, code: 'GENERIC', error: validated.error };
      return {
        ok: true,
        plan: validated.plan,
        isSimulation: false,
        quota: data.quota as QuotaUpdatePayload | undefined,
      };
    } catch (err) {
      if (signal?.aborted) return { ok: false, code: 'GENERIC', error: 'Geração cancelada.' };
      if (err instanceof Error && err.name === 'AbortError') {
        return { ok: false, code: 'NETWORK', error: 'Tempo limite excedido ao gerar cardápio.' };
      }
      return {
        ok: false,
        code: 'NETWORK',
        error: 'Sem conexão com o servidor FITOOD para gerar o cardápio.',
      };
    } finally {
      cleanup();
    }
  }

  if (aiConfig.mode === 'mock') {
    try {
      await waitAbortable(320, signal);
    } catch {
      return { ok: false, error: 'Geração de cardápio cancelada.' };
    }

    const dislikedTerms = parseDislikedTerms(onboarding);
    const offset = Math.abs(variationIndex) % 4;
    const dietLabel = DIET_TYPE_LABELS[onboarding?.tipoDieta ?? 'onivora'].label;

    const buildSlot = (slotKey: MainSlotKey) => {
      const targetKcal = Math.round(goals.kcal * SLOT_SHARES[slotKey]);
      const baseOptions = SLOT_OPTIONS[slotKey];
      const rotated = baseOptions.map((_, i) => baseOptions[(i + offset) % baseOptions.length]);
      return {
        metaKcal: targetKcal,
        opcoes: rotated.map((opt, idx) =>
          buildScaledOption(opt, idx + 1, targetKcal, slotKey, onboarding, dislikedTerms)
        ),
      };
    };

    const allergyList = (onboarding?.alergias ?? []).map((a) => ALLERGY_LABELS[a]);
    const intoleranceList = (onboarding?.intolerancias ?? []).map((i) => INTOLERANCE_LABELS[i]);
    const notes: string[] = [
      `Plano completo (6 refeições · 4 opções cada) para ~${goals.kcal} kcal/dia.`,
      `Dieta: ${dietLabel}.`,
    ];
    if (allergyList.length > 0) notes.push(`Sem alergênicos: ${allergyList.join(', ')}.`);
    if (intoleranceList.length > 0) notes.push(`Intolerâncias respeitadas: ${intoleranceList.join(', ')}.`);
    if (onboarding?.estiloCozinha) {
      notes.push(`Estilo: ${COOKING_STYLE_LABELS[onboarding.estiloCozinha].label}.`);
    }
    if (onboarding?.alimentosDesejados?.trim()) {
      notes.push(`Preferências consideradas: ${onboarding.alimentosDesejados.trim()}.`);
    }
    if (cleanPrefs) notes.push(`Obs.: "${cleanPrefs}".`);

    const rawMockPayload = {
      observacao: notes.join(' '),
      tipoDieta: onboarding?.tipoDieta ?? 'onivora',
      precaucoes: localPrecaucoes,
      secoes: {
        cafe_da_manha: buildSlot('cafe_da_manha'),
        lanche_manha: buildSlot('lanche_manha'),
        almoco: buildSlot('almoco'),
        lanche_tarde: buildSlot('lanche_tarde'),
        jantar: buildSlot('jantar'),
        ceia: buildSlot('ceia'),
        refeicao_livre: {
          dica: 'Use quando bater vontade de beliscar — impacto calórico muito baixo.',
          alimentos: FREE_MEAL_ITEMS,
        },
      },
    };

    const validated = validateMealPlanResponse(rawMockPayload, {
      aiMode: 'mock',
      objetivo: profile.objetivo,
      tipoDieta: onboarding?.tipoDieta,
      includeSnack: true,
      preferences: cleanPrefs,
      motivacaoResumo,
      precaucoes: localPrecaucoes,
      origin: 'taco',
    });

    if (!validated.ok) return { ok: false, error: validated.error };
    return { ok: true, plan: validated.plan, isSimulation: true };
  }

  const userContextPrompt = [
    `Meta diária: ${goals.kcal} kcal (${goals.carboidratos_g}g carboidratos, ${goals.proteinas_g}g proteínas, ${goals.gorduras_g}g gorduras, ${goals.fibras_g}g fibras).`,
    `Objetivo: ${OBJECTIVE_LABELS[profile.objetivo].label}.`,
    onboarding?.tipoDieta ? `Dieta: ${DIET_TYPE_LABELS[onboarding.tipoDieta].label}.` : '',
    onboarding?.alergias?.length
      ? `ALERGIAS (PROIBIDO): ${onboarding.alergias.map((a) => ALLERGY_LABELS[a]).join(', ')}.`
      : '',
    onboarding?.intolerancias?.length
      ? `INTOLERÂNCIAS (EVITAR): ${onboarding.intolerancias.map((i) => INTOLERANCE_LABELS[i]).join(', ')}.`
      : '',
    onboarding?.possuiDoenca && onboarding.doencas.length > 0
      ? `CONDIÇÕES DE SAÚDE (sinalize em precaucoes): ${onboarding.doencas.map((d) => HEALTH_CONDITION_LABELS[d]).join(', ')}.`
      : '',
    onboarding?.alimentosEvitados ? `Aversões (não usar): ${onboarding.alimentosEvitados}.` : '',
    onboarding?.alimentosDesejados ? `Preferências (priorizar): ${onboarding.alimentosDesejados}.` : '',
    motivacaoResumo ? `Contexto da pessoa: ${motivacaoResumo}` : '',
    cleanPrefs ? `Preferências extras: ${cleanPrefs}` : '',
    `Variação #${variationIndex + 1}: gere 6 refeições com EXATAMENTE 4 opções distintas cada.`,
  ]
    .filter(Boolean)
    .join(' ');

  if (aiConfig.mode === 'proxy') {
    const check = validateProxyUrl(aiConfig.proxyUrl);
    if (!check.valid) return { ok: false, error: check.error };

    const { signal: combinedSignal, cleanup } = createCombinedSignal(signal);
    try {
      const response = await fetch(check.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'meal_plan',
          goals,
          objetivo: profile.objetivo,
          includeSnack: true,
          preferences: cleanPrefs,
          variationIndex,
          onboarding,
          locale: 'pt-BR',
        }),
        signal: combinedSignal,
      });

      if (!response.ok) {
        return {
          ok: false,
          error:
            response.status === 429
              ? 'Limite temporário atingido. Aguarde alguns instantes e tente novamente.'
              : 'Não foi possível gerar o cardápio pelo servidor agora.',
        };
      }

      const data: unknown = await response.json();
      const validated = validateMealPlanResponse(data, {
        aiMode: 'proxy',
        objetivo: profile.objetivo,
        tipoDieta: onboarding?.tipoDieta,
        includeSnack: true,
        preferences: cleanPrefs,
        motivacaoResumo,
        precaucoes: localPrecaucoes,
      });
      if (!validated.ok) return { ok: false, error: validated.error };
      return { ok: true, plan: validated.plan, isSimulation: false };
    } catch (err) {
      if (signal?.aborted) return { ok: false, error: 'Geração cancelada.' };
      if (err instanceof Error && err.name === 'AbortError') {
        return { ok: false, error: 'Tempo limite excedido ao gerar cardápio.' };
      }
      return {
        ok: false,
        error: 'Sem conexão com o endpoint proxy configurado para gerar o cardápio.',
      };
    } finally {
      cleanup();
    }
  }

  if (!aiConfig.byokConsentAccepted) {
    return {
      ok: false,
      error: 'Confirme o aviso de risco do modo BYOK nos Ajustes antes de gerar cardápio com IA.',
    };
  }
  const cleanKey = (byokApiKey ?? '').trim();
  if (!cleanKey) {
    return {
      ok: false,
      error: 'Informe sua chave de API nos Ajustes para gerar o cardápio com IA.',
    };
  }

  const { signal: combinedSignal, cleanup } = createCombinedSignal(signal);
  try {
    if (aiConfig.byokProvider === 'gemini') {
      const response = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': cleanKey,
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${MEAL_PLAN_SYSTEM_PROMPT}\n\n${userContextPrompt}` }] }],
            generationConfig: {
              temperature: 0.6,
              maxOutputTokens: 8192,
              responseMimeType: 'application/json',
            },
          }),
          signal: combinedSignal,
        }
      );

      if (!response.ok) {
        return {
          ok: false,
          error:
            response.status === 401 || response.status === 403
              ? 'Chave de API recusada. Verifique sua chave em Ajustes.'
              : 'Falha ao gerar cardápio com o Gemini.',
        };
      }

      const data = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      const validated = validateMealPlanResponse(text, {
        aiMode: 'byok',
        objetivo: profile.objetivo,
        tipoDieta: onboarding?.tipoDieta,
        includeSnack: true,
        preferences: cleanPrefs,
        motivacaoResumo,
        precaucoes: localPrecaucoes,
      });
      if (!validated.ok) return { ok: false, error: validated.error };
      return { ok: true, plan: validated.plan, isSimulation: false };
    }

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cleanKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0.6,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: MEAL_PLAN_SYSTEM_PROMPT },
          { role: 'user', content: userContextPrompt },
        ],
      }),
      signal: combinedSignal,
    });

    if (!response.ok) {
      return {
        ok: false,
        error:
          response.status === 401 || response.status === 403
            ? 'Chave de API recusada. Verifique sua chave em Ajustes.'
            : 'Falha ao gerar cardápio com a OpenAI.',
      };
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content ?? '';
    const validated = validateMealPlanResponse(text, {
      aiMode: 'byok',
      objetivo: profile.objetivo,
      tipoDieta: onboarding?.tipoDieta,
      includeSnack: true,
      preferences: cleanPrefs,
      motivacaoResumo,
      precaucoes: localPrecaucoes,
    });
    if (!validated.ok) return { ok: false, error: validated.error };
    return { ok: true, plan: validated.plan, isSimulation: false };
  } catch (err) {
    if (signal?.aborted) return { ok: false, error: 'Geração cancelada.' };
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, error: 'Tempo limite excedido ao consultar o provedor de IA.' };
    }
    return { ok: false, error: 'Erro de rede ao conectar ao provedor de IA.' };
  } finally {
    cleanup();
  }
}
