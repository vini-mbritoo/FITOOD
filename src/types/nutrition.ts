export interface MacroTotals {
  kcal: number;
  carboidratos_g: number;
  proteinas_g: number;
  gorduras_g: number;
  fibras_g: number;
}

export interface FoodNutrientPer100g {
  kcal: number;
  carboidratos_g: number;
  proteinas_g: number;
  gorduras_g: number;
  fibras_g: number;
}

export type FoodOrigin = 'taco' | 'ia' | 'manual';

export type FoodUnit = 'g' | 'ml';

export interface FoodItem {
  id: string;
  nome: string;
  gramas_estimadas: number;
  unidade?: FoodUnit;
  medida_caseira?: string;
  kcal: number;
  carboidratos_g: number;
  proteinas_g: number;
  gorduras_g: number;
  fibras_g: number;
  por100g: FoodNutrientPer100g;
  origem?: FoodOrigin;
}

export type MealType = 'cafe_da_manha' | 'almoco' | 'jantar' | 'lanche';

export type AiMode = 'mock' | 'proxy' | 'byok' | 'cloud';

export type ByokProvider = 'gemini' | 'openai';

export type ScanKind = 'meal' | 'nutrition_label';

export type ThemeMode = 'claro' | 'escuro' | 'sistema';

export interface MealEntry {
  id: string;
  date: string;
  time: string;
  tipo: MealType;
  itens: FoodItem[];
  totais: MacroTotals;
  thumbnailDataUrl?: string;
  aiMode: AiMode | 'manual';
  observacao?: string;
  createdAt: string;
  updatedAt: string;
}

export interface HydrationEntry {
  id: string;
  ml: number;
  time: string;
}

export interface HydrationDay {
  date: string;
  totalMl: number;
  registros: HydrationEntry[];
}

export type ActivityLevel = 'sedentario' | 'leve' | 'moderado' | 'intenso' | 'muito_intenso';

export type GoalObjective = 'emagrecer' | 'manter' | 'ganhar_massa';

export type Sex = 'feminino' | 'masculino';

export type MotivationId =
  | 'energia_disposicao'
  | 'estetica_autoestima'
  | 'saude_exames'
  | 'performance_treinos'
  | 'rotina_pratica'
  | 'meta_especifica';

export type TrainingPlace =
  | 'academia'
  | 'casa'
  | 'ar_livre'
  | 'funcional_lutas'
  | 'nao_treino';

export type TrainingTime = 'manha' | 'tarde' | 'noite' | 'varia';

export type DietaryRestriction =
  | 'sem_lactose'
  | 'sem_gluten'
  | 'vegetariano'
  | 'vegano'
  | 'sem_carne_vermelha'
  | 'sem_oleaginosas';

export type DietType =
  | 'onivora'
  | 'vegetariana'
  | 'vegana'
  | 'pescetariana'
  | 'low_carb'
  | 'cetogenica';

export type ExerciseIntensity = 'leve' | 'moderada' | 'intensa' | 'nao_se_aplica';

export type FoodAllergy =
  | 'ovo'
  | 'amendoim'
  | 'castanhas'
  | 'leite'
  | 'trigo'
  | 'soja'
  | 'peixe'
  | 'frutos_do_mar';

export type FoodIntolerance = 'lactose' | 'gluten' | 'frutose';

export type HealthCondition =
  | 'diabetes'
  | 'hipertensao'
  | 'colesterol_alto'
  | 'gastrite_refluxo'
  | 'doenca_celiaca'
  | 'hipotireoidismo'
  | 'doenca_renal'
  | 'sop';

export type CookingStyle = 'pratico' | 'marmita' | 'variado';

export type ActivityPersona = 'sedentaria' | 'intermediaria' | 'ativa' | 'muito_ativa';

export interface OnboardingProfile {
  completed: boolean;
  returningUser: boolean;
  nome: string;
  motivacao: MotivationId;
  motivacaoDetalhe: string;
  pesoMetaKg?: number;
  perfilAtividade: ActivityPersona;
  diasTreinoSemana: number;
  intensidadeTreino: ExerciseIntensity;
  localTreino: TrainingPlace;
  horarioTreino: TrainingTime;
  possuiDoenca: boolean;
  doencas: HealthCondition[];
  doencasOutras: string;
  tipoDieta: DietType;
  alergias: FoodAllergy[];
  alergiasOutras: string;
  intolerancias: FoodIntolerance[];
  intoleranciasOutras: string;
  alimentosEvitados: string;
  alimentosDesejados: string;
  refeicoesPorDia?: 3 | 4 | 5;
  restricoes: DietaryRestriction[];
  estiloCozinha: CookingStyle;
  preferenciasExtras: string;
  completedAt?: string;
}

export interface UserProfile {
  pesoKg: number;
  alturaCm: number;
  idade: number;
  sexo: Sex;
  atividade: ActivityLevel;
  objetivo: GoalObjective;
}

export interface DailyGoals {
  modo: 'automatico' | 'manual';
  kcal: number;
  carboidratos_g: number;
  proteinas_g: number;
  gorduras_g: number;
  fibras_g: number;
  aguaMl: number;
}

export interface AiConfig {
  mode: AiMode;
  proxyUrl: string;
  byokProvider: ByokProvider;
  byokConsentAccepted: boolean;
  byokPersistOnDevice: boolean;
}

export interface NutriVisionBackup {
  schemaVersion: 1;
  exportedAt: string;
  meals: MealEntry[];
  hydration: Record<string, HydrationDay>;
  profile: UserProfile;
  goals: DailyGoals;
  aiConfig: Omit<AiConfig, 'byokConsentAccepted'>;
}

export type AppTab = 'inicio' | 'cardapio' | 'camera' | 'historico' | 'ajustes';

export type MealPlanSlotId =
  | 'cafe_da_manha'
  | 'lanche_manha'
  | 'almoco'
  | 'lanche_tarde'
  | 'lanche'
  | 'jantar'
  | 'ceia'
  | 'refeicao_livre';

export interface MealPlanOption {
  id: string;
  titulo: string;
  dica?: string;
  substituicoes?: string[];
  itens: FoodItem[];
  totais: MacroTotals;
}

export interface MealPlanSection {
  id: MealPlanSlotId;
  titulo: string;
  subtitulo?: string;
  horarioSugerido?: string;
  metaKcal?: number;
  opcional?: boolean;
  dica?: string;
  opcoes?: MealPlanOption[];
  itens: FoodItem[];
  totais: MacroTotals;
}

export interface DailyMealPlan {
  id: string;
  generatedAt: string;
  aiMode: AiMode;
  objetivo: GoalObjective;
  tipoDieta?: DietType;
  includeSnack: boolean;
  preferences: string;
  observacao?: string;
  motivacaoResumo?: string;
  precaucoes?: string[];
  secoes: MealPlanSection[];
  totaisPlanejados: MacroTotals;
}

export interface TacoReferenceFood {
  id: string;
  nome: string;
  categoria: string;
  porcaoPadraoG: number;
  unidade?: FoodUnit;
  por100g: FoodNutrientPer100g;
}

export interface MockMealPreset {
  id: string;
  titulo: string;
  descricao: string;
  tipoSugerido: MealType;
  observacao: string;
  itens: Array<{
    nome: string;
    gramas_estimadas: number;
    kcal: number;
    carboidratos_g: number;
    proteinas_g: number;
    gorduras_g: number;
    fibras_g: number;
  }>;
}
